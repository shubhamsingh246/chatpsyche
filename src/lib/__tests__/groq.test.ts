import { afterEach, describe, expect, it, vi } from 'vitest';
import analyzeHandler from '../../../api/analyze';
import chatHandler from '../../../api/chat';
import {
  createGroqTextStream,
  DEFAULT_GROQ_MODEL,
  formatGroqErrorMessage,
  getConfiguredModel,
  GroqApiError,
} from '../../../api/_lib/groq';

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

describe('Groq backend integration', () => {
  const origKey = process.env.GROQ_API_KEY;
  const origModel = process.env.GROQ_MODEL;
  const origFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = origFetch;
    if (origKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = origKey;
    if (origModel === undefined) delete process.env.GROQ_MODEL;
    else process.env.GROQ_MODEL = origModel;
  });

  it('defaults GROQ_MODEL to openai/gpt-oss-120b and reads custom models when set', () => {
    delete process.env.GROQ_MODEL;
    expect(getConfiguredModel()).toBe(DEFAULT_GROQ_MODEL);
    expect(DEFAULT_GROQ_MODEL).toBe('openai/gpt-oss-120b');

    process.env.GROQ_MODEL = 'llama-3.3-70b-versatile';
    expect(getConfiguredModel()).toBe('llama-3.3-70b-versatile');
  });

  it('checks GROQ_API_KEY in /api/analyze and /api/chat returning 503 when missing', async () => {
    delete process.env.GROQ_API_KEY;
    delete process.env.GROQ_MODEL;

    const getRes = await analyzeHandler.fetch(
      new Request('https://example.com/api/analyze', { method: 'GET' })
    );
    expect(getRes.status).toBe(200);
    expect(await getRes.json()).toMatchObject({ model: 'openai/gpt-oss-120b' });

    const analyzeRes = await analyzeHandler.fetch(
      new Request('https://example.com/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          telemetry: { mode: 'one_on_one', participants: [] },
          excerpts: [
            {
              id: 1,
              timeLabel: '2026-01-01 10:00',
              sender: 'Person A',
              text: 'Hi',
              buckets: ['baseline_opening'],
            },
          ],
        }),
      })
    );
    expect(analyzeRes.status).toBe(503);
    const analyzeErr = (await analyzeRes.json()) as { error: string };
    expect(analyzeErr.error).toContain('GROQ_API_KEY');

    const chatRes = await chatHandler.fetch(
      new Request('https://example.com/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: 'Who tries harder?',
          mode: 'one_on_one',
          telemetrySummary: { mode: 'one_on_one', participants: [] },
          relevantMessages: [],
          history: [],
        }),
      })
    );
    expect(chatRes.status).toBe(503);
    const chatErr = (await chatRes.json()) as { error: string };
    expect(chatErr.error).toContain('GROQ_API_KEY');
  });

  it('sends Groq auth headers, ignores delta.reasoning, and parses split SSE chunks & [DONE]', async () => {
    process.env.GROQ_API_KEY = 'gsk_test_key';
    delete process.env.GROQ_MODEL;

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        makeSseStream([
          ': keepalive\n\n',
          'data: {"choices":[{"delta":{"reasoning":"internal thought..."}}]}\n',
          'data: {"choices":[{"delta":{"content":"Bond "}}]}\n',
          'data: {"choices":[{"delta":{"content":"Health "}}]}\ndata: {"choices":[{"delta":{"conte',
          'nt":"Score: 81"}}]}\n',
          'data: {"choices":[{"delta":{"content":" 🙏"}}]}\n\n',
          'data: [DONE]\n',
        ]),
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
      )
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const stream = await createGroqTextStream({
      systemInstruction: 'Be concise.',
      userPrompt: 'Analyze chat.',
    });

    const text = await readAllText(stream);
    expect(text).toBe('Bond Health Score: 81 🙏');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect(init.headers).toMatchObject({
      Authorization: 'Bearer gsk_test_key',
      'Content-Type': 'application/json',
    });
    const parsedBody = JSON.parse(String(init.body)) as {
      model: string;
      stream: boolean;
      max_completion_tokens: number;
      messages: Array<{ role: string; content: string }>;
    };
    expect(parsedBody.model).toBe('openai/gpt-oss-120b');
    expect(parsedBody.stream).toBe(true);
    expect(parsedBody.max_completion_tokens).toBe(8192);
    expect(parsedBody.messages).toHaveLength(2);
  });

  it.each([
    [429, '{"error":{"message":"Rate limit reached"}}'],
    [502, '{"error":{"message":"Bad gateway"}}'],
    [503, '{"error":{"message":"Service unavailable"}}'],
    [404, '{"error":{"message":"model_not_found: custom/model"}}'],
  ])(
    'automatically retries once with openai/gpt-oss-120b when custom model fails (%i)',
    async (statusCode, errorBody) => {
      process.env.GROQ_API_KEY = 'gsk_test_key';
      process.env.GROQ_MODEL = 'custom/other-model';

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

      const stream = await createGroqTextStream({
        systemInstruction: 'System',
        userPrompt: 'Prompt',
      });

      expect(await readAllText(stream)).toBe('Fallback worked');
      expect(fetchMock).toHaveBeenCalledTimes(2);

      const firstBody = JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body));
      const secondBody = JSON.parse(String((fetchMock.mock.calls[1][1] as RequestInit).body));
      expect(firstBody.model).toBe('custom/other-model');
      expect(secondBody.model).toBe('openai/gpt-oss-120b');
    }
  );

  it('returns clean human-readable errors instead of raw nested JSON', async () => {
    process.env.GROQ_API_KEY = 'gsk_test_key';
    process.env.GROQ_MODEL = 'openai/gpt-oss-120b';

    const nestedPayload = JSON.stringify({
      error: {
        message: 'Upstream capacity reached for openai/gpt-oss-120b',
        type: 'server_error',
        code: 'service_unavailable',
      },
    });

    const human = formatGroqErrorMessage(503, nestedPayload);
    expect(human).toContain('Upstream capacity reached for openai/gpt-oss-120b');
    expect(human).not.toContain('{');

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(nestedPayload, { status: 503 })
    ) as unknown as typeof fetch;

    await expect(
      createGroqTextStream({
        systemInstruction: 'System',
        userPrompt: 'Prompt',
      })
    ).rejects.toThrowError(GroqApiError);
  });
});
