import type { AnalyzeRequestPayload } from '../src/types/chat.js';
import {
  AI_RETRY_WAIT_MESSAGE,
  createGroqTextStream,
  getConfiguredModel,
  GroqApiError,
} from './_lib/groq.js';
import {
  enforcePasscodeGate,
  isAccessCodeValid,
  isPasscodeConfigured,
  jsonError,
  readValidatedJsonBody,
} from './_lib/guardrails.js';
import { buildAnalyzeSystemPrompt } from './_lib/prompts.js';
import {
  compactTelemetryForPrompt,
  estimateTokens,
  truncateCompactText,
} from './_lib/promptBudget.js';

const ANALYZE_MAX_OUTPUT_TOKENS = 3200;
const ANALYZE_MAX_INPUT_TOKENS = 4200;

const BUCKET_SHORT_CODE: Record<string, string> = {
  baseline_opening: 'O',
  peak_activity_week: 'P',
  conflict_cluster: 'C',
  silence_context: 'S',
  recent_messages: 'R',
};

function excerptPriority(buckets: string[]): number {
  if (buckets.includes('conflict_cluster')) return 0;
  if (buckets.includes('silence_context')) return 1;
  if (buckets.includes('recent_messages')) return 2;
  if (buckets.includes('peak_activity_week')) return 3;
  return 4;
}

function formatAnalyzeUserPrompt(
  payload: AnalyzeRequestPayload,
  systemInstruction: string
): string {
  const compactTelemetry = compactTelemetryForPrompt(payload.telemetry);
  const telemetryJson = JSON.stringify(compactTelemetry);

  const headerPrefix = `ANALYZE THIS WHATSAPP CHAT USING THE STRICT EVIDENCE RULE.\n\n### TELEMETRY (JSON)\n\`\`\`json\n${telemetryJson}\n\`\`\`\n\n### STRATIFIED CHAT EXCERPTS`;

  const remainingTokens = Math.max(
    600,
    ANALYZE_MAX_INPUT_TOKENS - estimateTokens(systemInstruction) - estimateTokens(headerPrefix) - 60
  );

  // Rank excerpts by diagnostic signal, select within token budget, then restore chronological order
  const ranked = payload.excerpts.map((e, idx) => ({ e, idx }));
  ranked.sort((a, b) => {
    const prioDiff = excerptPriority(a.e.buckets) - excerptPriority(b.e.buckets);
    return prioDiff !== 0 ? prioDiff : a.idx - b.idx;
  });

  const chosen: Array<{ idx: number; line: string }> = [];
  let usedTokens = 0;
  let lastSeenNote = '';

  for (const item of ranked) {
    const e = item.e;
    const rawNote = e.contextNote ? truncateCompactText(e.contextNote, 36) : '';
    const note = rawNote && rawNote !== lastSeenNote ? `|${rawNote}` : '';
    if (rawNote) lastSeenNote = rawNote;
    const bucketTag = e.buckets.map((b) => BUCKET_SHORT_CODE[b] ?? b).join('');
    const cleanText = truncateCompactText(e.text, 190);
    const line = `[${e.timeLabel}] ${e.sender} (${bucketTag}${note}): ${cleanText}`;
    const lineTokens = estimateTokens(line) + 1;

    if (usedTokens + lineTokens > remainingTokens && chosen.length >= 12) {
      continue;
    }
    chosen.push({ idx: item.idx, line });
    usedTokens += lineTokens;
  }

  chosen.sort((a, b) => a.idx - b.idx);
  const formattedExcerpts = chosen.map((c) => c.line).join('\n');

  return `${headerPrefix} (Tags: O=Opening, P=Peak/Warmth, C=Conflict, S=Silence-Break, R=Recent; ${chosen.length} messages)\n${formattedExcerpts}`;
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

    if (!process.env.GROQ_API_KEY?.trim()) {
      return jsonError(
        503,
        'GROQ_API_KEY is not configured on the server. Add it in .env.local or Vercel Environment Variables.',
        'MISSING_API_KEY'
      );
    }

    const mode = body.telemetry.mode === 'group' ? 'group' : 'one_on_one';
    const tone = body.tone === 'brutal' ? 'brutal' : 'balanced';
    const relationshipContext = body.relationshipContext || (mode === 'group' ? 'Friend Circle' : 'Close Friendship');

    const systemInstruction = buildAnalyzeSystemPrompt(mode, relationshipContext, tone);
    const userPrompt = formatAnalyzeUserPrompt(body, systemInstruction);

    try {
      const stream = await createGroqTextStream({
        systemInstruction,
        userPrompt,
        temperature: tone === 'brutal' ? 0.65 : 0.5,
        maxOutputTokens: ANALYZE_MAX_OUTPUT_TOKENS,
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
      if (err instanceof GroqApiError) {
        return jsonError(err.status, err.message, 'GROQ_ERROR');
      }
      return jsonError(502, AI_RETRY_WAIT_MESSAGE, 'GROQ_ERROR');
    }
  },
};
