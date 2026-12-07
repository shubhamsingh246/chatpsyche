import { afterEach, describe, expect, it, vi } from 'vitest';
import analyzeHandler from '../../../api/analyze';
import chatHandler from '../../../api/chat';
import {
  createGroqTextStream,
  DEFAULT_GROQ_MODEL,
  DEFAULT_MAX_COMPLETION_TOKENS,
  formatGroqErrorMessage,
  getConfiguredModel,
  GroqApiError,
} from '../../../api/_lib/groq';
import { estimateTokens } from '../../../api/_lib/promptBudget';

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
      reasoning_effort?: string;
      messages: Array<{ role: string; content: string }>;
    };
    expect(parsedBody.model).toBe('openai/gpt-oss-120b');
    expect(parsedBody.stream).toBe(true);
    expect(parsedBody.max_completion_tokens).toBe(DEFAULT_MAX_COMPLETION_TOKENS);
    expect(parsedBody.reasoning_effort).toBe('low');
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
      expect(firstBody.reasoning_effort).toBeUndefined();
      expect(secondBody.model).toBe('openai/gpt-oss-120b');
      expect(secondBody.reasoning_effort).toBe('low');
    }
  );

  it('returns the 60-second wait message instead of raw Groq/AI errors on 429, 413, 503, or network errors', async () => {
    process.env.GROQ_API_KEY = 'gsk_test_key';
    process.env.GROQ_MODEL = 'openai/gpt-oss-120b';

    const rateLimitPayload = JSON.stringify({
      error: {
        message:
          'Rate limit reached for model `openai/gpt-oss-120b` in organization `org_01m4p3dn1meph9v5y0wvjewnfa` service tier `on_demand` on tokens per minute (TPM): Limit 8000, Used 5616, Requested 7051. Please try again in 35.0025s. Need more tokens? Upgrade to Dev Tier today at https://console.groq.com/settings/billing',
        type: 'tokens',
        code: 'rate_limit_exceeded',
      },
    });

    const nestedPayload = JSON.stringify({
      error: {
        message: 'Upstream capacity reached for openai/gpt-oss-120b',
        type: 'server_error',
        code: 'service_unavailable',
      },
    });

    for (const [status, body] of [
      [429, rateLimitPayload],
      [413, nestedPayload],
      [503, nestedPayload],
    ] as const) {
      const msg = formatGroqErrorMessage(status, body);
      expect(msg).toBe('Please wait for 60 seconds before you request another report.');
      expect(msg).not.toContain('Groq');
      expect(msg).not.toContain('openai/gpt-oss-120b');
      expect(msg).not.toContain('org_');
      expect(msg).not.toContain('console.groq.com');
      expect(msg).not.toContain('{');
    }

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(rateLimitPayload, { status: 429 })
    ) as unknown as typeof fetch;

    const rateLimitError = await createGroqTextStream({
      systemInstruction: 'System',
      userPrompt: 'Prompt',
    }).catch((err: unknown) => err);
    expect(rateLimitError).toBeInstanceOf(GroqApiError);
    expect((rateLimitError as GroqApiError).status).toBe(429);
    expect((rateLimitError as GroqApiError).message).toBe(
      'Please wait for 60 seconds before you request another report.'
    );

    globalThis.fetch = vi
      .fn()
      .mockRejectedValue(new Error('ECONNREFUSED')) as unknown as typeof fetch;

    const networkError = await createGroqTextStream({
      systemInstruction: 'System',
      userPrompt: 'Prompt',
    }).catch((err: unknown) => err);
    expect(networkError).toBeInstanceOf(GroqApiError);
    expect((networkError as GroqApiError).status).toBe(502);
    expect((networkError as GroqApiError).message).toBe(
      'Please wait for 60 seconds before you request another report.'
    );
  });

  it('keeps /api/analyze and /api/chat prompts + completion reservation safely under 8,000 TPM', async () => {
    process.env.GROQ_API_KEY = 'gsk_test_key';
    delete process.env.GROQ_MODEL;

    const capturedBodies: Array<{
      max_completion_tokens: number;
      messages: Array<{ role: string; content: string }>;
    }> = [];

    globalThis.fetch = vi.fn().mockImplementation((_url: string, init: RequestInit) => {
      capturedBodies.push(JSON.parse(String(init.body)));
      return Promise.resolve(
        new Response(
          makeSseStream(['data: {"choices":[{"delta":{"content":"OK"}}]}\n', 'data: [DONE]\n']),
          { status: 200 }
        )
      );
    }) as unknown as typeof fetch;

    const oversizedExcerpts = Array.from({ length: 300 }, (_, i) => ({
      id: i + 1,
      timeLabel: `2026-05-${String((i % 28) + 1).padStart(2, '0')} 21:00`,
      sender: `Person ${String.fromCharCode(65 + (i % 4))}`,
      text: 'This is a long Hinglish group message with enough words to blow past the free tier TPM limit if not trimmed carefully. '.repeat(2),
      buckets: [i % 3 === 0 ? 'conflict_cluster' : 'recent_messages'],
    }));

    const bigTelemetry = {
      mode: 'group',
      overview: {
        totalMessages: 50000,
        totalWords: 450000,
        activeDays: 400,
        startDate: '2025-01-01',
        endDate: '2026-06-01',
        spanDays: 516,
        participantCount: 4,
        totalInitiations: 900,
      },
      participants: Array.from({ length: 4 }, (_, i) => ({
        name: `Person ${String.fromCharCode(65 + i)}`,
        messageCount: 12500,
        messageSharePct: 25,
        avgWordsPerMessage: 9,
        initiationCount: 225,
        initiationSharePct: 25,
        burstCount: 80,
        maxBurstLength: 6,
        questionRatioPct: 18,
        medianReplyMinutes: 12,
        apologyCount: 10,
        affectionCount: 15,
        conflictCount: 20,
        nightSharePct: 30,
        emojisPerMessage: 0.4,
        conversationKillerCount: 14,
        topWords: Array.from({ length: 15 }, (__, w) => ({ word: `word${w}`, count: 50 - w })),
        topEmojis: Array.from({ length: 10 }, (__, e) => ({ emoji: '😂', count: 30 - e })),
      })),
      monthlyTrends: Array.from({ length: 18 }, (_, m) => ({
        month: `2025-${String((m % 12) + 1).padStart(2, '0')}`,
        label: 'Month',
        totalMessages: 2500,
        perSenderCounts: { 'Person A': 700, 'Person B': 600, 'Person C': 600, 'Person D': 600 },
        medianReplyMinutes: 10,
        perSenderMedianReplyMinutes: { 'Person A': 8, 'Person B': 12 },
      })),
      longestSilences: [],
    };

    const analyzeRes = await analyzeHandler.fetch(
      new Request('https://example.com/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          relationshipContext: 'Friend Circle',
          tone: 'balanced',
          telemetry: bigTelemetry,
          excerpts: oversizedExcerpts,
        }),
      })
    );
    expect(analyzeRes.status).toBe(200);
    await analyzeRes.text();

    const analyzeReq = capturedBodies[0];
    const analyzeInputTokens =
      estimateTokens(analyzeReq.messages[0].content) +
      estimateTokens(analyzeReq.messages[1].content);
    expect(analyzeInputTokens + analyzeReq.max_completion_tokens).toBeLessThanOrEqual(7500);

    const chatRes = await chatHandler.fetch(
      new Request('https://example.com/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: 'Who is dominating this group?',
          mode: 'group',
          relationshipContext: 'Friend Circle',
          telemetrySummary: bigTelemetry,
          relevantMessages: oversizedExcerpts.slice(0, 60).map((e) => ({ ...e, score: 1 })),
          history: [],
        }),
      })
    );
    expect(chatRes.status).toBe(200);
    await chatRes.text();

    const chatReq = capturedBodies[1];
    const chatInputTokens =
      estimateTokens(chatReq.messages[0].content) +
      estimateTokens(chatReq.messages[1].content);
    expect(chatInputTokens + chatReq.max_completion_tokens).toBeLessThanOrEqual(7000);
  });
});
