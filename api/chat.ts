import type { ChatQARequestPayload } from '../src/types/chat.js';
import {
  AI_RETRY_WAIT_MESSAGE,
  createGroqTextStream,
  GroqApiError,
} from './_lib/groq.js';
import {
  enforcePasscodeGate,
  jsonError,
  readValidatedJsonBody,
} from './_lib/guardrails.js';
import { buildChatQASystemPrompt } from './_lib/prompts.js';
import {
  compactTelemetryForPrompt,
  estimateTokens,
  truncateCompactText,
} from './_lib/promptBudget.js';

const CHAT_MAX_OUTPUT_TOKENS = 1700;
const CHAT_MAX_INPUT_TOKENS = 5200;

function formatChatQAPrompt(
  payload: ChatQARequestPayload,
  systemInstruction: string
): string {
  const compactTelemetry = compactTelemetryForPrompt(payload.telemetrySummary);
  const telemetryJson = JSON.stringify(compactTelemetry);

  const recentHistory = (payload.history ?? [])
    .slice(-4)
    .map((turn) => `${turn.role === 'user' ? 'User' : 'Analyst'}: ${truncateCompactText(turn.content, 400)}`)
    .join('\n\n');

  const questionBlock = `### USER'S QUESTION\n${payload.question.trim()}`;
  const historyBlock = recentHistory ? `### PREVIOUS Q&A TURNS\n${recentHistory}\n\n` : '';
  const basePrompt = `### TELEMETRY (JSON)\n\`\`\`json\n${telemetryJson}\n\`\`\`\n\n`;

  const remainingTokens = Math.max(
    500,
    CHAT_MAX_INPUT_TOKENS -
      estimateTokens(systemInstruction) -
      estimateTokens(basePrompt) -
      estimateTokens(historyBlock) -
      estimateTokens(questionBlock) -
      80
  );

  const candidates = payload.relevantMessages
    .slice(0, 180)
    .map((m, idx) => ({ m, idx }));
  candidates.sort((a, b) => b.m.score - a.m.score || a.idx - b.idx);

  const chosen: Array<{ idx: number; line: string }> = [];
  let usedTokens = 0;
  for (const item of candidates) {
    const line = `[${item.m.timeLabel}] ${item.m.sender}: ${truncateCompactText(item.m.text, 200)}`;
    const lineTokens = estimateTokens(line) + 1;
    if (usedTokens + lineTokens > remainingTokens && chosen.length >= 12) {
      continue;
    }
    chosen.push({ idx: item.idx, line });
    usedTokens += lineTokens;
  }

  chosen.sort((a, b) => a.idx - b.idx);
  const retrievedBlock = chosen.map((c) => c.line).join('\n');

  return `${basePrompt}### RELEVANT LOCAL CHAT MESSAGES (${chosen.length} messages)\n${
    retrievedBlock || '(No matching messages retrieved)'
  }\n\n${historyBlock}${questionBlock}`;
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

    if (!process.env.GROQ_API_KEY?.trim()) {
      return jsonError(
        503,
        'GROQ_API_KEY is not configured on the server. Add it in .env.local or Vercel Environment Variables.',
        'MISSING_API_KEY'
      );
    }

    const mode = body.mode === 'group' ? 'group' : 'one_on_one';
    const systemInstruction = buildChatQASystemPrompt(mode, body.relationshipContext);
    const userPrompt = formatChatQAPrompt(body, systemInstruction);

    try {
      const stream = await createGroqTextStream({
        systemInstruction,
        userPrompt,
        temperature: 0.45,
        maxOutputTokens: CHAT_MAX_OUTPUT_TOKENS,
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
