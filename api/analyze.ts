import type { AnalyzeRequestPayload } from '../src/types/chat.js';
import {
  createOpenRouterTextStream,
  getConfiguredModel,
  OpenRouterError,
} from './_lib/gemini.js';
import {
  enforcePasscodeGate,
  isAccessCodeValid,
  isPasscodeConfigured,
  jsonError,
  readValidatedJsonBody,
} from './_lib/guardrails.js';
import { buildAnalyzeSystemPrompt } from './_lib/prompts.js';

function formatAnalyzeUserPrompt(payload: AnalyzeRequestPayload): string {
  const compactTelemetry = {
    mode: payload.telemetry.mode,
    overview: payload.telemetry.overview,
    participants: (payload.telemetry.participants ?? []).map((p) => ({
      name: p.name,
      messageCount: p.messageCount,
      messageSharePct: p.messageSharePct,
      wordCount: p.wordCount,
      avgWordsPerMessage: p.avgWordsPerMessage,
      initiationCount: p.initiationCount,
      initiationSharePct: p.initiationSharePct,
      burstCount: p.burstCount,
      maxBurstLength: p.maxBurstLength,
      questionRatioPct: p.questionRatioPct,
      medianReplyMinutes: p.medianReplyMinutes,
      apologyCount: p.apologyCount,
      affectionCount: p.affectionCount,
      conflictCount: p.conflictCount,
      nightSharePct: p.nightSharePct,
      emojisPerMessage: p.emojisPerMessage,
      conversationKillerCount: p.conversationKillerCount,
      topWords: (p.topWords ?? []).slice(0, 12),
      topEmojis: (p.topEmojis ?? []).slice(0, 8),
    })),
    monthlyTrends: payload.telemetry.monthlyTrends,
    longestSilences: payload.telemetry.longestSilences,
    groupExtras: payload.telemetry.groupExtras,
  };

  const formattedExcerpts = payload.excerpts
    .map((e) => {
      const note = e.contextNote ? ` {${e.contextNote}}` : '';
      const bucketTag = e.buckets.join(',');
      return `[${e.timeLabel}] ${e.sender} [${bucketTag}${note}]: ${e.text}`;
    })
    .join('\n');

  return `ANALYZE THIS WHATSAPP CHAT USING THE STRICT EVIDENCE RULE.

### CALCULATED BEHAVIORAL TELEMETRY (JSON)
\`\`\`json
${JSON.stringify(compactTelemetry, null, 2)}
\`\`\`

### STRATIFIED CHAT EXCERPTS (${payload.excerpts.length} deduplicated messages)
${formattedExcerpts}`;
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method === 'GET') {
      const passcodeRequired = isPasscodeConfigured();
      const unlocked = isAccessCodeValid(request.headers.get('x-access-code'));
      return new Response(
        JSON.stringify({
          passcodeRequired,
          unlocked,
          model: getConfiguredModel(),
        }),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
          },
        }
      );
    }

    if (request.method !== 'POST') {
      return jsonError(405, 'Method not allowed. Use POST.', 'METHOD_NOT_ALLOWED');
    }

    const parsed = await readValidatedJsonBody<AnalyzeRequestPayload>(request);
    if (!parsed.ok) return parsed.response;

    const authError = enforcePasscodeGate(request);
    if (authError) return authError;

    const body = parsed.data;
    if (
      !body ||
      !body.telemetry ||
      !Array.isArray(body.excerpts) ||
      body.excerpts.length === 0
    ) {
      return jsonError(
        400,
        'Missing telemetry or sampled excerpts in request payload.',
        'INVALID_PAYLOAD'
      );
    }

    if (!process.env.OPENROUTER_API_KEY?.trim()) {
      return jsonError(
        503,
        'OPENROUTER_API_KEY is not configured on the server. Add it in .env.local or Vercel Environment Variables.',
        'MISSING_API_KEY'
      );
    }

    const mode = body.telemetry.mode === 'group' ? 'group' : 'one_on_one';
    const tone = body.tone === 'brutal' ? 'brutal' : 'balanced';
    const relationshipContext = body.relationshipContext || (mode === 'group' ? 'Friend Circle' : 'Close Friendship');

    const systemInstruction = buildAnalyzeSystemPrompt(mode, relationshipContext, tone);
    const userPrompt = formatAnalyzeUserPrompt(body);

    try {
      const stream = await createOpenRouterTextStream({
        systemInstruction,
        userPrompt,
        temperature: tone === 'brutal' ? 0.65 : 0.5,
        maxOutputTokens: 4096,
        abortSignal: request.signal,
      });

      return new Response(stream, {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    } catch (err) {
      if (err instanceof OpenRouterError) {
        return jsonError(err.status, err.message, 'OPENROUTER_ERROR');
      }
      return jsonError(
        502,
        err instanceof Error ? err.message : 'Failed to generate psychological report.',
        'OPENROUTER_ERROR'
      );
    }
  },
};
