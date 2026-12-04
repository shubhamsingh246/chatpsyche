const OPENROUTER_ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';
export const DEFAULT_OPENROUTER_MODEL = 'openrouter/free';
const HTTP_REFERER = 'https://chatpsyche.vercel.app';
const X_TITLE = 'ChatPsyche';

export function getConfiguredModel(): string {
  const configured = process.env.OPENROUTER_MODEL?.trim();
  return configured && configured.length > 0 ? configured : DEFAULT_OPENROUTER_MODEL;
}

export class OpenRouterError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'OpenRouterError';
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
    if (obj.metadata && typeof obj.metadata === 'object') {
      const meta = obj.metadata as Record<string, unknown>;
      const fromRaw = tryExtractNestedMessage(meta.raw, depth + 1);
      if (fromRaw) return fromRaw;
    }
    if (obj.error) {
      const fromErr = tryExtractNestedMessage(obj.error, depth + 1);
      if (fromErr) return fromErr;
    }
    if (typeof obj.message === 'string' && obj.message.trim()) {
      const msg = obj.message.trim();
      if (msg.toLowerCase() === 'provider returned error') {
        return null;
      }
      return msg;
    }
    if (typeof obj.detail === 'string' && obj.detail.trim()) {
      return obj.detail.trim();
    }
  }

  return null;
}

/**
 * Extracts a clean, human-readable error message from OpenRouter error payloads
 * without exposing raw nested JSON blobs.
 */
export function formatOpenRouterErrorMessage(status: number, rawBody: string): string {
  let extracted: string | null = null;

  if (rawBody && rawBody.trim()) {
    try {
      const parsed = JSON.parse(rawBody) as unknown;
      extracted = tryExtractNestedMessage(parsed);
      if (!extracted && typeof parsed === 'object' && parsed !== null) {
        const fallbackMsg = (parsed as { error?: { message?: unknown } }).error?.message;
        if (typeof fallbackMsg === 'string' && fallbackMsg.trim()) {
          extracted = fallbackMsg.trim();
        }
      }
    } catch {
      const plain = rawBody.trim();
      if (!plain.startsWith('{') && !plain.startsWith('<')) {
        extracted = plain.slice(0, 240);
      }
    }
  }

  if (status === 401) {
    return 'Invalid OpenRouter API key. Please check OPENROUTER_API_KEY on the server.';
  }
  if (status === 402) {
    return 'OpenRouter account credits are insufficient for the selected model.';
  }
  if (status === 429) {
    return extracted
      ? `AI provider rate limit reached: ${extracted}`
      : 'AI provider is currently rate-limited. Please wait a moment and try again.';
  }
  if (status === 502 || status === 503 || status === 504) {
    return extracted
      ? `AI provider temporarily unavailable: ${extracted}`
      : 'AI provider is temporarily unavailable. Please try again in a moment.';
  }

  if (extracted) {
    return extracted;
  }

  return `AI service returned an unexpected error (HTTP ${status}). Please try again.`;
}

function isProviderUnavailableFailure(status: number, rawBody: string): boolean {
  if (status === 429 || status === 502 || status === 503) {
    return true;
  }
  const lower = rawBody.toLowerCase();
  return (
    lower.includes('provider unavailable') ||
    lower.includes('no endpoints found') ||
    lower.includes('no allowed providers') ||
    lower.includes('temporarily unavailable') ||
    lower.includes('overloaded') ||
    lower.includes('provider returned error')
  );
}

async function requestOpenRouterCompletion(options: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  userPrompt: string;
  temperature: number;
  maxOutputTokens: number;
  abortSignal?: AbortSignal;
}): Promise<Response> {
  return fetch(OPENROUTER_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${options.apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': HTTP_REFERER,
      'X-Title': X_TITLE,
    },
    body: JSON.stringify({
      model: options.model,
      stream: true,
      temperature: options.temperature,
      max_tokens: options.maxOutputTokens,
      messages: [
        { role: 'system', content: options.systemInstruction },
        { role: 'user', content: options.userPrompt },
      ],
    }),
    signal: options.abortSignal,
  });
}

function extractDeltaText(parsed: unknown): string {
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
 * Parses an OpenRouter SSE `ReadableStream<Uint8Array>` into plain UTF-8 text chunks.
 */
export function transformOpenRouterSseToTextStream(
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
        // Ignore SSE comments such as ": OPENROUTER PROCESSING"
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
            choices?: Array<{ finish_reason?: string | null; delta?: { content?: unknown } }>;
          };

          if (parsed.error) {
            const msg = formatOpenRouterErrorMessage(502, JSON.stringify(parsed));
            controller.enqueue(encoder.encode(`\n\n> **Error:** ${msg}\n`));
            finished = true;
            return;
          }

          const delta = extractDeltaText(parsed);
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
      } catch (err) {
        if (!abortSignal?.aborted) {
          const msg =
            err instanceof Error
              ? err.message
              : 'Connection interrupted while streaming response.';
          controller.enqueue(encoder.encode(`\n\n> **Error:** ${msg}\n`));
        }
      } finally {
        await reader.cancel().catch(() => {});
        controller.close();
      }
    },
  });
}

/**
 * Calls OpenRouter's streaming chat completions API with automatic fallback to
 * `openrouter/free` if a custom model fails with 429, 502, 503, or provider unavailable.
 */
export async function createOpenRouterTextStream(options: {
  systemInstruction: string;
  userPrompt: string;
  temperature?: number;
  maxOutputTokens?: number;
  abortSignal?: AbortSignal;
}): Promise<ReadableStream<Uint8Array>> {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    throw new OpenRouterError(
      'OPENROUTER_API_KEY is not configured on the server.',
      503
    );
  }

  const configuredModel = getConfiguredModel();
  const temperature = options.temperature ?? 0.55;
  const maxOutputTokens = options.maxOutputTokens ?? 4096;

  let response: Response;
  try {
    response = await requestOpenRouterCompletion({
      apiKey,
      model: configuredModel,
      systemInstruction: options.systemInstruction,
      userPrompt: options.userPrompt,
      temperature,
      maxOutputTokens,
      abortSignal: options.abortSignal,
    });
  } catch {
    throw new OpenRouterError(
      'Unable to reach OpenRouter API. Please check network connectivity and try again.',
      502
    );
  }

  if (!response.ok) {
    const errorBody = await response.text().catch(() => '');

    if (
      configuredModel !== DEFAULT_OPENROUTER_MODEL &&
      isProviderUnavailableFailure(response.status, errorBody)
    ) {
      let fallbackResponse: Response;
      try {
        fallbackResponse = await requestOpenRouterCompletion({
          apiKey,
          model: DEFAULT_OPENROUTER_MODEL,
          systemInstruction: options.systemInstruction,
          userPrompt: options.userPrompt,
          temperature,
          maxOutputTokens,
          abortSignal: options.abortSignal,
        });
      } catch {
        throw new OpenRouterError(
          'Primary model was unavailable and fallback to openrouter/free failed due to a network error.',
          502
        );
      }

      if (!fallbackResponse.ok) {
        const fallbackBody = await fallbackResponse.text().catch(() => '');
        const cleanMsg = formatOpenRouterErrorMessage(
          fallbackResponse.status,
          fallbackBody
        );
        const mappedStatus =
          fallbackResponse.status === 401 ? 502 : fallbackResponse.status;
        throw new OpenRouterError(cleanMsg, mappedStatus);
      }

      if (!fallbackResponse.body) {
        throw new OpenRouterError(
          'OpenRouter returned an empty stream response.',
          502
        );
      }

      return transformOpenRouterSseToTextStream(
        fallbackResponse.body,
        options.abortSignal
      );
    }

    const cleanMsg = formatOpenRouterErrorMessage(response.status, errorBody);
    // Avoid returning HTTP 401 for upstream key issues so the client passcode gate isn't triggered erroneously
    const mappedStatus = response.status === 401 ? 502 : response.status;
    throw new OpenRouterError(cleanMsg, mappedStatus);
  }

  if (!response.body) {
    throw new OpenRouterError('OpenRouter returned an empty stream response.', 502);
  }

  return transformOpenRouterSseToTextStream(response.body, options.abortSignal);
}
