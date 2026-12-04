import type { ChatQARequestPayload } from '../src/types/chat.js';
import { createOpenRouterTextStream, OpenRouterError } from './_lib/gemini.js';
import {
  enforcePasscodeGate,
  jsonError,
  readValidatedJsonBody,
} from './_lib/guardrails.js';
import { buildChatQASystemPrompt } from './_lib/prompts.js';

function formatChatQAPrompt(payload: ChatQARequestPayload): string {
  const telemetry = payload.telemetrySummary;
  const compactTelemetry = {
    mode: telemetry.mode,
    overview: telemetry.overview,
    participants: (telemetry.participants ?? []).slice(0, 15).map((p) => ({
      name: p.name,
      messageSharePct: p.messageSharePct,
      messageCount: p.messageCount,
      avgWordsPerMessage: p.avgWordsPerMessage,
      initiationCount: p.initiationCount,
      initiationSharePct: p.initiationSharePct,
      burstCount: p.burstCount,
      questionRatioPct: p.questionRatioPct,
      medianReplyMinutes: p.medianReplyMinutes,
      apologyCount: p.apologyCount,
      affectionCount: p.affectionCount,
      conflictCount: p.conflictCount,
      conversationKillerCount: p.conversationKillerCount,
    })),
    monthlyTrends: telemetry.monthlyTrends,
    longestSilences: telemetry.longestSilences,
    groupExtras: telemetry.groupExtras,
  };

  const recentHistory = (payload.history ?? [])
    .slice(-8)
    .map((turn) => `${turn.role === 'user' ? 'User' : 'Analyst'}: ${turn.content}`)
    .join('\n\n');

  const retrievedBlock = payload.relevantMessages
    .slice(0, 90)
    .map((m) => `[${m.timeLabel}] ${m.sender}: ${m.text}`)
    .join('\n');

  return `### STATISTICAL TELEMETRY SUMMARY
\`\`\`json
${JSON.stringify(compactTelemetry, null, 2)}
\`\`\`

### TOP ${Math.min(90, payload.relevantMessages.length)} RELEVANT LOCAL CHAT MESSAGES
${retrievedBlock || '(No matching messages retrieved)'}

${recentHistory ? `### PREVIOUS Q&A TURNS\n${recentHistory}\n\n` : ''}### USER'S QUESTION
${payload.question.trim()}`;
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'POST') {
      return jsonError(405, 'Method not allowed. Use POST.', 'METHOD_NOT_ALLOWED');
    }

    const parsed = await readValidatedJsonBody<ChatQARequestPayload>(request);
    if (!parsed.ok) return parsed.response;

    const authError = enforcePasscodeGate(request);
    if (authError) return authError;

    const body = parsed.data;
    if (
      !body ||
      typeof body.question !== 'string' ||
      body.question.trim().length === 0 ||
      !body.telemetrySummary ||
      !Array.isArray(body.relevantMessages)
    ) {
      return jsonError(
        400,
        'Question, telemetrySummary, and relevantMessages are required.',
        'INVALID_PAYLOAD'
      );
    }

    if (body.question.trim().length > 1000) {
      return jsonError(400, 'Question is too long (max 1000 characters).', 'QUESTION_TOO_LONG');
    }

    if (!process.env.OPENROUTER_API_KEY?.trim()) {
      return jsonError(
        503,
        'OPENROUTER_API_KEY is not configured on the server. Add it in .env.local or Vercel Environment Variables.',
        'MISSING_API_KEY'
      );
    }

    const mode = body.mode === 'group' ? 'group' : 'one_on_one';
    const systemInstruction = buildChatQASystemPrompt(mode, body.relationshipContext);
    const userPrompt = formatChatQAPrompt(body);

    try {
      const stream = await createOpenRouterTextStream({
        systemInstruction,
        userPrompt,
        temperature: 0.45,
        maxOutputTokens: 2048,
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
        err instanceof Error ? err.message : 'Failed to stream chat response.',
        'OPENROUTER_ERROR'
      );
    }
  },
};
