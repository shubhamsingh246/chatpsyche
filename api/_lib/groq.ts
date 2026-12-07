const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
export const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-120b';
export const DEFAULT_MAX_COMPLETION_TOKENS = 2400;

export function getConfiguredModel(): string {
  const configured = process.env.GROQ_MODEL?.trim();
  return configured && configured.length > 0 ? configured : DEFAULT_GROQ_MODEL;
}

export class GroqApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'GroqApiError';
    this.status = status;
  }
}

function tryExtractNestedMessage(raw: unknown, depth = 0): string | null {
  if (depth > 8 || raw == null) return null;

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        return tryExtractNestedMessage(JSON.parse(trimmed), depth + 1);
      } catch {
        return null;
      }
    }
    return trimmed;
  }

  if (typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (obj.error) {
      const fromErr = tryExtractNestedMessage(obj.error, depth + 1);
      if (fromErr) return fromErr;
    }
    if (typeof obj.message === 'string' && obj.message.trim()) {
      return obj.message.trim();
    }
    if (typeof obj.detail === 'string' && obj.detail.trim()) {
      return obj.detail.trim();
    }
  }

  return null;
}

/**
 * Extracts a clean, human-readable error message from Groq error payloads
 * without leaking raw nested JSON blobs.
 */
export const AI_RETRY_WAIT_MESSAGE =
  'Please wait for 60 seconds before you request another report.';

export function formatGroqErrorMessage(status: number, rawBody: string): string {
  void status;
  if (rawBody && rawBody.trim()) {
    try {
      // Inspect upstream JSON structure without exposing AI provider details to clients.
      tryExtractNestedMessage(JSON.parse(rawBody) as unknown);
    } catch {
      // Ignore unparseable bodies and keep the safe user-facing wait message.
    }
  }

  return AI_RETRY_WAIT_MESSAGE;
}

function isTransientOrUnavailableFailure(status: number, rawBody: string): boolean {
  if (status === 429 || status === 502 || status === 503) {
    return true;
  }
  const lower = rawBody.toLowerCase();
  return (
    lower.includes('model_not_found') ||
    lower.includes('service unavailable') ||
    lower.includes('overloaded') ||
    lower.includes('temporarily unavailable') ||
    lower.includes('decommissioned')
  );
}

async function requestGroqCompletion(options: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  userPrompt: string;
  temperature: number;
  maxCompletionTokens: number;
  abortSignal?: AbortSignal;
}): Promise<Response> {
  const body: Record<string, unknown> = {
    model: options.model,
    stream: true,
    temperature: options.temperature,
    max_completion_tokens: options.maxCompletionTokens,
    messages: [
      { role: 'system', content: options.systemInstruction },
      { role: 'user', content: options.userPrompt },
    ],
  };

  if (options.model.startsWith('openai/gpt-oss')) {
    body.reasoning_effort = 'low';
  }

  return fetch(GROQ_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${options.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: options.abortSignal,
  });
}

function extractDeltaContent(parsed: unknown): string {
  if (!parsed || typeof parsed !== 'object') return '';
  const choices = (parsed as { choices?: Array<{ delta?: { content?: unknown } }> }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return '';
  const content = choices[0]?.delta?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) =>
        part && typeof part === 'object' && 'text' in part && typeof part.text === 'string'
          ? part.text
          : ''
      )
      .join('');
  }
  return '';
}

/**
 * Parses a Groq SSE `ReadableStream<Uint8Array>` into plain UTF-8 text chunks.
 * Only emits `choices[0].delta.content` (excluding reasoning-only delta fields).
 */
export function transformGroqSseToTextStream(
  sseBody: ReadableStream<Uint8Array>,
  abortSignal?: AbortSignal
): ReadableStream<Uint8Array> {
  const decoder = new TextDecoder('utf-8');
  const encoder = new TextEncoder();

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = sseBody.getReader();
      let buffer = '';
      let finished = false;

      const processLine = (rawLine: string) => {
        const line = rawLine.trim();
        if (!line) return;
        if (line.startsWith(':')) return;
        if (!line.startsWith('data:')) return;

        const payload = line.slice(5).trim();
        if (!payload) return;
        if (payload === '[DONE]') {
          finished = true;
          return;
        }

        try {
          const parsed = JSON.parse(payload) as {
            error?: unknown;
            choices?: Array<{ delta?: { content?: unknown } }>;
          };

          if (parsed.error) {
            const msg = formatGroqErrorMessage(502, JSON.stringify(parsed));
            controller.enqueue(encoder.encode(`\n\n> **Error:** ${msg}\n`));
            finished = true;
            return;
          }

          const delta = extractDeltaContent(parsed);
          if (delta.length > 0) {
            controller.enqueue(encoder.encode(delta));
          }
        } catch {
          // Ignore malformed/partial SSE JSON lines gracefully
        }
      };

      try {
        while (!finished) {
          if (abortSignal?.aborted) break;
          const { done, value } = await reader.read();
          if (done) break;
          if (!value) continue;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? '';

          for (const line of lines) {
            processLine(line);
            if (finished) break;
          }
        }

        if (!finished && !abortSignal?.aborted) {
          buffer += decoder.decode();
          if (buffer.trim()) {
            for (const line of buffer.split(/\r?\n/)) {
              processLine(line);
              if (finished) break;
            }
          }
        }
      } catch {
        if (!abortSignal?.aborted) {
          controller.enqueue(encoder.encode(`\n\n> **Error:** ${AI_RETRY_WAIT_MESSAGE}\n`));
        }
      } finally {
        await reader.cancel().catch(() => {});
        controller.close();
      }
    },
  });
}

/**
 * Calls Groq's OpenAI-compatible streaming API (`openai/gpt-oss-120b` by default),
 * retrying once with `openai/gpt-oss-120b` if a custom `GROQ_MODEL` fails transiently.
 */
export async function createGroqTextStream(options: {
  systemInstruction: string;
  userPrompt: string;
  temperature?: number;
  maxOutputTokens?: number;
  abortSignal?: AbortSignal;
}): Promise<ReadableStream<Uint8Array>> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    throw new GroqApiError('GROQ_API_KEY is not configured on the server.', 503);
  }

  const configuredModel = getConfiguredModel();
  const temperature = options.temperature ?? 0.55;
  const maxCompletionTokens = options.maxOutputTokens ?? DEFAULT_MAX_COMPLETION_TOKENS;

  let response: Response;
  try {
    response = await requestGroqCompletion({
      apiKey,
      model: configuredModel,
      systemInstruction: options.systemInstruction,
      userPrompt: options.userPrompt,
      temperature,
      maxCompletionTokens,
      abortSignal: options.abortSignal,
    });
  } catch {
    throw new GroqApiError(AI_RETRY_WAIT_MESSAGE, 502);
  }

  if (!response.ok) {
    const errorBody = await response.text().catch(() => '');

    if (
      configuredModel !== DEFAULT_GROQ_MODEL &&
      isTransientOrUnavailableFailure(response.status, errorBody)
    ) {
      let fallbackResponse: Response;
      try {
        fallbackResponse = await requestGroqCompletion({
          apiKey,
          model: DEFAULT_GROQ_MODEL,
          systemInstruction: options.systemInstruction,
          userPrompt: options.userPrompt,
          temperature,
          maxCompletionTokens,
          abortSignal: options.abortSignal,
        });
      } catch {
        throw new GroqApiError(AI_RETRY_WAIT_MESSAGE, 502);
      }

      if (!fallbackResponse.ok) {
        const fallbackBody = await fallbackResponse.text().catch(() => '');
        const cleanMsg = formatGroqErrorMessage(fallbackResponse.status, fallbackBody);
        const mappedStatus = fallbackResponse.status === 401 ? 502 : fallbackResponse.status;
        throw new GroqApiError(cleanMsg, mappedStatus);
      }

      if (!fallbackResponse.body) {
        throw new GroqApiError(AI_RETRY_WAIT_MESSAGE, 502);
      }

      return transformGroqSseToTextStream(fallbackResponse.body, options.abortSignal);
    }

    const cleanMsg = formatGroqErrorMessage(response.status, errorBody);
    // Avoid returning HTTP 401 for upstream API key errors so the client passcode gate isn't triggered erroneously
    const mappedStatus = response.status === 401 ? 502 : response.status;
    throw new GroqApiError(cleanMsg, mappedStatus);
  }

  if (!response.body) {
    throw new GroqApiError(AI_RETRY_WAIT_MESSAGE, 502);
  }

  return transformGroqSseToTextStream(response.body, options.abortSignal);
}
