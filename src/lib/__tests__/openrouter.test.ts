import { afterEach, describe, expect, it, vi } from 'vitest';
import analyzeHandler from '../../../api/analyze';
import chatHandler from '../../../api/chat';
import {
  createOpenRouterTextStream,
  DEFAULT_OPENROUTER_MODEL,
  formatOpenRouterErrorMessage,
  getConfiguredModel,
  OpenRouterError,
} from '../../../api/_lib/gemini';

function makeSseStream(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
}

async function readAllText(stream: ReadableStream<Uint8Array>): Promise<string> {
  const reader = stream.getReader();
  const decoder = new TextDecoder('utf-8');
  let out = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) out += decoder.decode(value, { stream: true });
  }
  out += decoder.decode();
  return out;
}

describe('OpenRouter backend integration', () => {
  const origKey = process.env.OPENROUTER_API_KEY;
  const origModel = process.env.OPENROUTER_MODEL;
  const origFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = origFetch;
    if (origKey === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = origKey;
    if (origModel === undefined) delete process.env.OPENROUTER_MODEL;
    else process.env.OPENROUTER_MODEL = origModel;
  });

  it('defaults OPENROUTER_MODEL to openrouter/free and reads custom models when set', () => {
    delete process.env.OPENROUTER_MODEL;
    expect(getConfiguredModel()).toBe(DEFAULT_OPENROUTER_MODEL);

    process.env.OPENROUTER_MODEL = 'anthropic/claude-3.5-sonnet';
    expect(getConfiguredModel()).toBe('anthropic/claude-3.5-sonnet');
  });

  it('checks OPENROUTER_API_KEY in /api/analyze and /api/chat returning 503 when missing', async () => {
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.OPENROUTER_MODEL;

    const getRes = await analyzeHandler.fetch(
      new Request('https://example.com/api/analyze', { method: 'GET' })
    );
    expect(getRes.status).toBe(200);
    expect(await getRes.json()).toMatchObject({ model: 'openrouter/free' });

    const analyzeRes = await analyzeHandler.fetch(
      new Request('https://example.com/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          telemetry: { mode: 'one_on_one' },
          excerpts: [{ id: 1, timeLabel: '2026-01-01 10:00', sender: 'Person A', text: 'Hi', buckets: ['baseline_opening'] }],
        }),
      })
    );
    expect(analyzeRes.status).toBe(503);
    const analyzeErr = (await analyzeRes.json()) as { error: string };
    expect(analyzeErr.error).toContain('OPENROUTER_API_KEY');

    const chatRes = await chatHandler.fetch(
      new Request('https://example.com/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: 'Who tries harder?',
          mode: 'one_on_one',
          telemetrySummary: { mode: 'one_on_one' },
          relevantMessages: [],
          history: [],
        }),
      })
    );
    expect(chatRes.status).toBe(503);
    const chatErr = (await chatRes.json()) as { error: string };
    expect(chatErr.error).toContain('OPENROUTER_API_KEY');
  });

  it('sends OpenRouter headers and parses split SSE chunks, comments, and [DONE]', async () => {
    process.env.OPENROUTER_API_KEY = 'sk-or-test-key';
    delete process.env.OPENROUTER_MODEL;

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        makeSseStream([
          ': OPENROUTER PROCESSING\n\n',
          'data: {"choices":[{"delta":{"content":"Bond "}}]}\n',
          'data: {"choices":[{"delta":{"content":"Health "}}]}\ndata: {"choices":[{"delta":{"conte',
          'nt":"Score: 78"}}]}\n',
          ': OPENROUTER PROCESSING\n',
          'data: {"choices":[{"delta":{"content":" 🙏"}}]}\n\n',
          'data: [DONE]\n',
        ]),
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
      )
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const stream = await createOpenRouterTextStream({
      systemInstruction: 'Be concise.',
      userPrompt: 'Analyze chat.',
    });

    const text = await readAllText(stream);
    expect(text).toBe('Bond Health Score: 78 🙏');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(init.headers).toMatchObject({
      Authorization: 'Bearer sk-or-test-key',
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://chatpsyche.vercel.app',
      'X-Title': 'ChatPsyche',
    });
    const parsedBody = JSON.parse(String(init.body)) as {
      model: string;
      stream: boolean;
      messages: Array<{ role: string; content: string }>;
    };
    expect(parsedBody.model).toBe('openrouter/free');
    expect(parsedBody.stream).toBe(true);
    expect(parsedBody.messages).toHaveLength(2);
  });

  it.each([
    [429, '{"error":{"message":"Rate limit exceeded"}}'],
    [502, '{"error":{"message":"Bad gateway"}}'],
    [503, '{"error":{"message":"Service unavailable"}}'],
    [404, '{"error":{"message":"No endpoints found for custom/model — provider unavailable"}}'],
  ])(
    'automatically retries once with openrouter/free when custom model fails (%i)',
    async (statusCode, errorBody) => {
      process.env.OPENROUTER_API_KEY = 'sk-or-test-key';
      process.env.OPENROUTER_MODEL = 'custom/premium-model';

      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(new Response(errorBody, { status: statusCode }))
        .mockResolvedValueOnce(
          new Response(
            makeSseStream([
              'data: {"choices":[{"delta":{"content":"Fallback worked"}}]}\n',
              'data: [DONE]\n',
            ]),
            { status: 200 }
          )
        );
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const stream = await createOpenRouterTextStream({
        systemInstruction: 'System',
        userPrompt: 'Prompt',
      });

      expect(await readAllText(stream)).toBe('Fallback worked');
      expect(fetchMock).toHaveBeenCalledTimes(2);

      const firstBody = JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body));
      const secondBody = JSON.parse(String((fetchMock.mock.calls[1][1] as RequestInit).body));
      expect(firstBody.model).toBe('custom/premium-model');
      expect(secondBody.model).toBe('openrouter/free');
    }
  );

  it('returns clean human-readable errors instead of raw nested JSON', async () => {
    process.env.OPENROUTER_API_KEY = 'sk-or-test-key';
    process.env.OPENROUTER_MODEL = 'openrouter/free';

    const nestedPayload = JSON.stringify({
      error: {
        message: 'Provider returned error',
        code: 502,
        metadata: {
          raw: JSON.stringify({
            error: { message: 'Upstream model capacity reached' },
          }),
        },
      },
    });

    const human = formatOpenRouterErrorMessage(502, nestedPayload);
    expect(human).toContain('Upstream model capacity reached');
    expect(human).not.toContain('{');
    expect(human).not.toContain('metadata');

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(nestedPayload, { status: 502 })
    ) as unknown as typeof fetch;

    await expect(
      createOpenRouterTextStream({
        systemInstruction: 'System',
        userPrompt: 'Prompt',
      })
    ).rejects.toThrowError(OpenRouterError);
  });
});
