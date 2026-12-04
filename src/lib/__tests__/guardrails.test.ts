import { afterEach, describe, expect, it, vi } from 'vitest';
import analyzeHandler from '../../../api/analyze';
import chatHandler from '../../../api/chat';
import {
  enforcePasscodeGate,
  MAX_PAYLOAD_BYTES,
  readValidatedJsonBody,
} from '../../../api/_lib/guardrails';

function makeOkSseResponse() {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"OK"}}]}\n'));
        controller.enqueue(encoder.encode('data: [DONE]\n'));
        controller.close();
      },
    }),
    { status: 200 }
  );
}

describe('API guardrails', () => {
  const originalAccessCode = process.env.APP_ACCESS_CODE;
  const originalApiKey = process.env.OPENROUTER_API_KEY;
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalAccessCode === undefined) {
      delete process.env.APP_ACCESS_CODE;
    } else {
      process.env.APP_ACCESS_CODE = originalAccessCode;
    }
    if (originalApiKey === undefined) {
      delete process.env.OPENROUTER_API_KEY;
    } else {
      process.env.OPENROUTER_API_KEY = originalApiKey;
    }
  });

  it('rejects request bodies larger than 180 KB with HTTP 413', async () => {
    const oversized = JSON.stringify({ data: 'x'.repeat(MAX_PAYLOAD_BYTES + 500) });
    const req = new Request('https://example.com/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: oversized,
    });

    const result = await readValidatedJsonBody(req);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(413);
    }
  });

  it('enforces optional APP_ACCESS_CODE passcode gate when set and allows open access when unset', () => {
    delete process.env.APP_ACCESS_CODE;
    const openReq = new Request('https://example.com/api/analyze', { method: 'POST' });
    expect(enforcePasscodeGate(openReq)).toBeNull();

    process.env.APP_ACCESS_CODE = 'dosti2026';
    const missingCodeReq = new Request('https://example.com/api/analyze', { method: 'POST' });
    const denied = enforcePasscodeGate(missingCodeReq);
    expect(denied?.status).toBe(401);

    const validCodeReq = new Request('https://example.com/api/analyze', {
      method: 'POST',
      headers: { 'x-access-code': 'dosti2026' },
    });
    expect(enforcePasscodeGate(validCodeReq)).toBeNull();
  });

  it('allows unlimited consecutive analyze and chat requests from the same IP with no 429 rate limiting', async () => {
    delete process.env.APP_ACCESS_CODE;
    process.env.OPENROUTER_API_KEY = 'sk-or-test';
    globalThis.fetch = vi.fn().mockImplementation(() => Promise.resolve(makeOkSseResponse())) as unknown as typeof fetch;

    for (let i = 0; i < 8; i++) {
      const res = await analyzeHandler.fetch(
        new Request('https://example.com/api/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.10' },
          body: JSON.stringify({
            telemetry: { mode: 'one_on_one', participants: [] },
            excerpts: [{ id: 1, timeLabel: '2026-01-01 10:00', sender: 'Person A', text: 'Hi', buckets: ['baseline_opening'] }],
          }),
        })
      );
      expect(res.status).toBe(200);
    }

    for (let i = 0; i < 25; i++) {
      const res = await chatHandler.fetch(
        new Request('https://example.com/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.10' },
          body: JSON.stringify({
            question: 'Question?',
            mode: 'one_on_one',
            telemetrySummary: { mode: 'one_on_one', participants: [] },
            relevantMessages: [],
            history: [],
          }),
        })
      );
      expect(res.status).toBe(200);
    }
  });

  it('handles /api/analyze GET status probe and rejects wrong methods on /api/chat', async () => {
    process.env.APP_ACCESS_CODE = 'secret42';
    const getUnauth = new Request('https://example.com/api/analyze', { method: 'GET' });
    const res1 = await analyzeHandler.fetch(getUnauth);
    expect(res1.status).toBe(200);
    expect(await res1.json()).toMatchObject({ passcodeRequired: true, unlocked: false });

    const getAuth = new Request('https://example.com/api/analyze', {
      method: 'GET',
      headers: { 'x-access-code': 'secret42' },
    });
    const res2 = await analyzeHandler.fetch(getAuth);
    expect(await res2.json()).toMatchObject({ passcodeRequired: true, unlocked: true });

    const getChat = new Request('https://example.com/api/chat', { method: 'GET' });
    const res3 = await chatHandler.fetch(getChat);
    expect(res3.status).toBe(405);
  });
});
