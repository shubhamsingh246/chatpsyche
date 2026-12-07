import type {
  AnalysisTone,
  AnalyzeRequestPayload,
  AnonymizationMapping,
  ChatHistoryTurn,
  ChatQARequestPayload,
  ProcessedChatState,
  RelationshipContext,
  RetrievedMessageContext,
} from '../types/chat';
import {
  anonymizeExcerpts,
  anonymizeRetrievedContexts,
  anonymizeTelemetry,
  anonymizeText,
  createAnonymizationMapping,
  deanonymizeText,
} from './anonymizer';

const ACCESS_CODE_STORAGE_KEY = 'chatpsyche_access_code';
const MAX_QA_PAYLOAD_BYTES = 56 * 1024;

export class ApiRequestError extends Error {
  status: number;
  code?: string;
  retryAfterSeconds?: number;

  constructor(
    message: string,
    status: number,
    code?: string,
    retryAfterSeconds?: number
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function getStoredAccessCode(): string {
  try {
    return sessionStorage.getItem(ACCESS_CODE_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setStoredAccessCode(code: string): void {
  try {
    if (code.trim()) {
      sessionStorage.setItem(ACCESS_CODE_STORAGE_KEY, code.trim());
    } else {
      sessionStorage.removeItem(ACCESS_CODE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage unavailability
  }
}

export async function checkAccessGateStatus(
  accessCode?: string
): Promise<{ passcodeRequired: boolean; unlocked: boolean; model?: string }> {
  const headers: Record<string, string> = {};
  const code = accessCode ?? getStoredAccessCode();
  if (code) headers['x-access-code'] = code;

  const res = await fetch('/api/analyze', {
    method: 'GET',
    headers,
  });

  if (!res.ok) {
    return { passcodeRequired: false, unlocked: true };
  }
  return (await res.json()) as {
    passcodeRequired: boolean;
    unlocked: boolean;
    model?: string;
  };
}

function buildHeaders(accessCode?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const code = (accessCode ?? getStoredAccessCode()).trim();
  if (code) {
    headers['x-access-code'] = code;
  }
  return headers;
}

async function parseErrorResponse(res: Response): Promise<ApiRequestError> {
  try {
    const body = (await res.json()) as {
      error?: string;
      code?: string;
      retryAfterSeconds?: number;
    };
    return new ApiRequestError(
      body.error || `Request failed with status ${res.status}`,
      res.status,
      body.code,
      body.retryAfterSeconds
    );
  } catch {
    return new ApiRequestError(
      `Request failed with status ${res.status}`,
      res.status
    );
  }
}

export function prepareAnalyzePayload(
  chat: ProcessedChatState,
  relationshipContext: RelationshipContext,
  tone: AnalysisTone,
  anonymize: boolean
): { payload: AnalyzeRequestPayload; mapping: AnonymizationMapping; byteSize: number } {
  const participantNames = chat.telemetry.participants.map((p) => p.name);
  const mapping = createAnonymizationMapping(participantNames, anonymize);

  const telemetry = anonymize
    ? anonymizeTelemetry(chat.sampledBundle.telemetry, mapping)
    : chat.sampledBundle.telemetry;

  const excerpts = anonymize
    ? anonymizeExcerpts(chat.sampledBundle.excerpts, mapping)
    : chat.sampledBundle.excerpts;

  const payload: AnalyzeRequestPayload = {
    relationshipContext,
    tone,
    anonymized: anonymize,
    telemetry,
    excerpts,
  };

  const byteSize = new TextEncoder().encode(JSON.stringify(payload)).byteLength;
  return { payload, mapping, byteSize };
}

export async function streamPsychologicalReport(options: {
  chat: ProcessedChatState;
  relationshipContext: RelationshipContext;
  tone: AnalysisTone;
  anonymize: boolean;
  accessCode?: string;
  signal?: AbortSignal;
  onChunk: (fullDeAnonymizedText: string, rawAnonymizedText: string) => void;
}): Promise<{ reportText: string; rawText: string; mapping: AnonymizationMapping }> {
  const { payload, mapping } = prepareAnalyzePayload(
    options.chat,
    options.relationshipContext,
    options.tone,
    options.anonymize
  );

  const res = await fetch('/api/analyze', {
    method: 'POST',
    headers: buildHeaders(options.accessCode),
    body: JSON.stringify(payload),
    signal: options.signal,
  });

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }

  if (!res.body) {
    throw new ApiRequestError('No response stream received from server.', 500);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let rawText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      rawText += decoder.decode(value, { stream: true });
      const display = options.anonymize
        ? deanonymizeText(rawText, mapping)
        : rawText;
      options.onChunk(display, rawText);
    }
  }
  rawText += decoder.decode();
  const finalDisplay = options.anonymize
    ? deanonymizeText(rawText, mapping)
    : rawText;
  options.onChunk(finalDisplay, rawText);

  return { reportText: finalDisplay, rawText, mapping };
}

export function prepareChatQAPayload(options: {
  chat: ProcessedChatState;
  question: string;
  relevantMessages: RetrievedMessageContext[];
  history: ChatHistoryTurn[];
  relationshipContext?: RelationshipContext;
  anonymize: boolean;
}): { payload: ChatQARequestPayload; mapping: AnonymizationMapping; byteSize: number } {
  const participantNames = options.chat.telemetry.participants.map((p) => p.name);
  const mapping = createAnonymizationMapping(participantNames, options.anonymize);

  const telemetrySummary = options.anonymize
    ? anonymizeTelemetry(options.chat.sampledBundle.telemetry, mapping)
    : options.chat.sampledBundle.telemetry;

  let relevantMessages = options.anonymize
    ? anonymizeRetrievedContexts(options.relevantMessages, mapping)
    : options.relevantMessages;

  const question = options.anonymize
    ? anonymizeText(options.question, mapping)
    : options.question;

  let history = options.history.slice(-4).map((turn) => ({
    role: turn.role,
    content: options.anonymize ? anonymizeText(turn.content, mapping) : turn.content,
  }));

  const buildPayload = (): ChatQARequestPayload => ({
    question,
    mode: options.chat.telemetry.mode,
    relationshipContext: options.relationshipContext,
    anonymized: options.anonymize,
    telemetrySummary,
    relevantMessages,
    history,
  });

  let payload = buildPayload();
  let byteSize = new TextEncoder().encode(JSON.stringify(payload)).byteLength;

  // Enforce compact < 36 KB ceiling to stay comfortably under Groq Free Tier TPM limits
  if (byteSize > MAX_QA_PAYLOAD_BYTES && history.length > 2) {
    history = history.slice(-2);
    payload = buildPayload();
    byteSize = new TextEncoder().encode(JSON.stringify(payload)).byteLength;
  }

  while (byteSize > MAX_QA_PAYLOAD_BYTES && relevantMessages.length > 20) {
    // Drop lowest-relevance messages first so both early/recent high-signal context stay intact
    const sortedByScore = relevantMessages
      .map((item, idx) => ({ item, idx }))
      .sort((a, b) => b.item.score - a.item.score || a.idx - b.idx);
    const keepCount = Math.max(20, relevantMessages.length - 15);
    relevantMessages = sortedByScore
      .slice(0, keepCount)
      .sort((a, b) => a.idx - b.idx)
      .map((entry) => entry.item);
    payload = buildPayload();
    byteSize = new TextEncoder().encode(JSON.stringify(payload)).byteLength;
  }

  return { payload, mapping, byteSize };
}

export async function streamChatQA(options: {
  chat: ProcessedChatState;
  question: string;
  relevantMessages: RetrievedMessageContext[];
  history: ChatHistoryTurn[];
  relationshipContext?: RelationshipContext;
  anonymize: boolean;
  accessCode?: string;
  signal?: AbortSignal;
  onChunk: (fullDeAnonymizedText: string) => void;
}): Promise<string> {
  const { payload, mapping } = prepareChatQAPayload(options);

  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: buildHeaders(options.accessCode),
    body: JSON.stringify(payload),
    signal: options.signal,
  });

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }

  if (!res.body) {
    throw new ApiRequestError('No response stream received from server.', 500);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let rawText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      rawText += decoder.decode(value, { stream: true });
      const display = options.anonymize
        ? deanonymizeText(rawText, mapping)
        : rawText;
      options.onChunk(display);
    }
  }
  rawText += decoder.decode();
  const finalDisplay = options.anonymize
    ? deanonymizeText(rawText, mapping)
    : rawText;
  options.onChunk(finalDisplay);

  return finalDisplay;
}
