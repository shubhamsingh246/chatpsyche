export type ChatFormat = 'android' | 'ios' | 'unknown';
export type ChatMode = 'one_on_one' | 'group';

export const ONE_ON_ONE_CONTEXTS = [
  'Romantic / Dating',
  'Situationship / Complicated',
  'Ex-Partner / Post-Breakup',
  'Close Friendship',
  'Family',
  'Work / Professional',
  'Other',
] as const;

export const GROUP_CONTEXTS = [
  'Friend Circle',
  'College / Hostel Gang',
  'Family Group',
  'Work / Team Group',
  'Community / Hobby Group',
  'Other Group',
] as const;

export type OneOnOneContext = (typeof ONE_ON_ONE_CONTEXTS)[number];

export type GroupContext = (typeof GROUP_CONTEXTS)[number];

export type RelationshipContext = OneOnOneContext | GroupContext;
export type AnalysisTone = 'balanced' | 'brutal';
export type SignalKind = 'apology' | 'affection' | 'conflict';

export interface SignalMessageEvidence {
  id: number;
  timeLabel: string;
  sender: string;
  text: string;
  hits: number;
  matchedPhrases: string[];
}

export interface ParsedMessage {
  id: number;
  timestampMs: number;
  isoDate: string; // YYYY-MM-DD
  isoMonth: string; // YYYY-MM
  timeLabel: string; // YYYY-MM-DD HH:mm
  sender: string;
  text: string;
  isMedia: boolean;
  isDeleted: boolean;
  wordCount: number;
  emojis: string[];
  urlCount: number;
  hasQuestion: boolean;
  apologyHits: number;
  affectionHits: number;
  conflictHits: number;
}

export interface ParseStats {
  totalRawLines: number;
  parsedMessageCount: number;
  systemNoticesSkipped: number;
  mediaCount: number;
  deletedCount: number;
  detectedFormat: ChatFormat;
  dateOrder: 'DMY' | 'MDY';
  detectedLanguages: Array<'en' | 'hi_devanagari' | 'hinglish'>;
}

export interface ParseResult {
  messages: ParsedMessage[];
  stats: ParseStats;
}

export interface WordCount {
  word: string;
  count: number;
}

export interface EmojiCount {
  emoji: string;
  count: number;
}

export interface ParticipantStats {
  name: string;
  messageCount: number;
  messageSharePct: number;
  wordCount: number;
  avgWordsPerMessage: number;
  mediaCount: number;
  deletedCount: number;
  linkCount: number;
  initiationCount: number;
  initiationSharePct: number;
  burstCount: number;
  maxBurstLength: number;
  questionCount: number;
  questionRatioPct: number;
  medianReplyMinutes: number | null;
  replySampleCount: number;
  apologyCount: number;
  affectionCount: number;
  conflictCount: number;
  nightMessageCount: number;
  nightSharePct: number;
  emojiCount: number;
  emojisPerMessage: number;
  conversationKillerCount: number;
  topWords: WordCount[];
  topEmojis: EmojiCount[];
}

export interface MonthlyTrendPoint {
  month: string; // YYYY-MM
  label: string; // e.g., Jan 2026
  totalMessages: number;
  perSenderCounts: Record<string, number>;
  medianReplyMinutes: number | null;
  avgReplyMinutes?: number | null;
  perSenderMedianReplyMinutes: Record<string, number | null>;
  perSenderAvgReplyMinutes?: Record<string, number | null>;
}

export interface SilenceGap {
  rank: number;
  durationMs: number;
  durationLabel: string;
  startIso: string;
  endIso: string;
  lastSender: string;
  brokenBy: string;
  beforeMessageId: number;
  afterMessageId: number;
  previewBefore: string;
  previewAfter: string;
}

export type GroupArchetypeId =
  | 'most_active_driver'
  | 'silent_lurker'
  | 'night_owl'
  | 'paragraph_writer'
  | 'emoji_spammer'
  | 'conversation_killer';

export interface GroupArchetype {
  id: GroupArchetypeId;
  title: string;
  description: string;
  members: Array<{
    name: string;
    metricLabel: string;
  }>;
}

export interface PairwiseAffinityPair {
  from: string;
  to: string;
  count: number;
  mutualCount: number;
}

export interface PairwiseReplyMatrix {
  participants: string[];
  counts: Record<string, Record<string, number>>;
  percentages: Record<string, Record<string, number>>;
  topPairs: PairwiseAffinityPair[];
}

export interface ChatTelemetry {
  mode: ChatMode;
  overview: {
    totalMessages: number;
    totalWords: number;
    activeDays: number;
    startDate: string;
    endDate: string;
    spanDays: number;
    mediaCount: number;
    deletedCount: number;
    linksShared: number;
    systemNoticesSkipped: number;
    totalInitiations: number;
    participantCount: number;
  };
  participants: ParticipantStats[];
  /** 7 rows (0=Mon .. 6=Sun) x 24 columns (0..23 hours) */
  heatmap: number[][];
  monthlyTrends: MonthlyTrendPoint[];
  longestSilences: SilenceGap[];
  groupExtras?: {
    archetypes: GroupArchetype[];
    pairwiseAffinity: PairwiseReplyMatrix;
  };
}

export type ExcerptBucket =
  | 'baseline_opening'
  | 'peak_activity_week'
  | 'conflict_cluster'
  | 'silence_context'
  | 'recent_messages';

export interface SampledExcerpt {
  id: number;
  timeLabel: string;
  sender: string;
  text: string;
  buckets: ExcerptBucket[];
  contextNote?: string;
}

export interface SampledEvidenceBundle {
  telemetry: ChatTelemetry;
  excerpts: SampledExcerpt[];
  bucketCounts: Record<ExcerptBucket, number>;
  estimatedBytes: number;
}

export interface AnonymizationMapping {
  enabled: boolean;
  realToAlias: Record<string, string>;
  aliasToReal: Record<string, string>;
}

export interface AnalyzeRequestPayload {
  relationshipContext: RelationshipContext;
  tone: AnalysisTone;
  anonymized: boolean;
  telemetry: ChatTelemetry;
  excerpts: SampledExcerpt[];
}

export interface ChatHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface RetrievedMessageContext {
  id: number;
  timeLabel: string;
  sender: string;
  text: string;
  score: number;
}

export interface ChatQARequestPayload {
  question: string;
  mode: ChatMode;
  relationshipContext?: RelationshipContext;
  anonymized: boolean;
  telemetrySummary: ChatTelemetry;
  relevantMessages: RetrievedMessageContext[];
  history: ChatHistoryTurn[];
}

export type WorkerProgressStage =
  | 'extracting'
  | 'parsing'
  | 'analyzing'
  | 'indexing'
  | 'sampling'
  | 'done';

export interface ProcessedChatState {
  sourceName: string;
  parseStats: ParseStats;
  telemetry: ChatTelemetry;
  messagesCount: number;
  sampledBundle: SampledEvidenceBundle;
  loadedAt: number;
}
