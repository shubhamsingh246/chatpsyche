import type {
  ChatTelemetry,
  ExcerptBucket,
  ParsedMessage,
  SampledEvidenceBundle,
  SampledExcerpt,
} from '../types/chat';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const TARGET_MAX_BUNDLE_BYTES = 30 * 1024; // Compact budget tailored for Groq Free Tier (8,000 TPM)

function utf8ByteSize(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength;
}

function truncateExcerptText(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars - 1)}…`;
}

function pickEvenly<T>(items: T[], maxCount: number): T[] {
  if (items.length <= maxCount) return items;
  if (maxCount <= 0) return [];
  if (maxCount === 1) return [items[0]];

  const picked: T[] = [];
  const step = (items.length - 1) / (maxCount - 1);
  for (let i = 0; i < maxCount; i++) {
    picked.push(items[Math.round(i * step)]);
  }
  return picked;
}

/**
 * Finds the 7-day rolling window with highest message volume and samples up to `targetCount` messages.
 */
function samplePeakActivityWeek(messages: ParsedMessage[], targetCount = 70): ParsedMessage[] {
  if (messages.length <= targetCount) return messages;

  let left = 0;
  let bestStart = 0;
  let bestEnd = 0;
  let bestLen = 0;

  for (let right = 0; right < messages.length; right++) {
    while (messages[right].timestampMs - messages[left].timestampMs > SEVEN_DAYS_MS) {
      left++;
    }
    const len = right - left + 1;
    if (len > bestLen) {
      bestLen = len;
      bestStart = left;
      bestEnd = right;
    }
  }

  const windowSlice = messages.slice(bestStart, bestEnd + 1);
  return pickEvenly(windowSlice, targetCount);
}

/**
 * Scores non-overlapping tension windows by conflict/apology density, exclamation/caps intensity,
 * and bursts, picking the top 3 clusters totaling up to `totalBudget` (30) messages.
 */
function sampleConflictClusters(
  messages: ParsedMessage[],
  totalBudget = 30
): Array<{ msg: ParsedMessage; note: string }> {
  if (messages.length === 0) return [];

  const clusterSize = Math.min(12, Math.max(6, Math.floor(totalBudget / 3)));
  if (messages.length <= totalBudget) {
    const tagged = messages.filter((m) => m.conflictHits > 0 || m.apologyHits > 0);
    if (tagged.length === 0) return [];
  }

  const windowLen = Math.min(clusterSize, messages.length);
  const step = Math.max(1, Math.floor(windowLen / 3));

  interface ScoredWindow {
    start: number;
    end: number;
    score: number;
  }

  const candidates: ScoredWindow[] = [];
  for (let start = 0; start < messages.length; start += step) {
    const end = Math.min(messages.length - 1, start + windowLen - 1);
    let score = 0;
    let tensionHits = 0;

    for (let j = start; j <= end; j++) {
      const m = messages[j];
      if (m.conflictHits > 0) {
        score += m.conflictHits * 6;
        tensionHits += m.conflictHits;
      }
      if (m.apologyHits > 0) {
        score += m.apologyHits * 2.5;
        tensionHits += m.apologyHits;
      }
      if (m.text.includes('!')) {
        score += 0.5;
      }
      if (m.text.length > 10 && m.text === m.text.toUpperCase() && /[A-Z]/.test(m.text)) {
        score += 1.5;
      }
    }

    if (tensionHits > 0) {
      candidates.push({ start, end, score });
    }
    if (end === messages.length - 1) break;
  }

  candidates.sort((a, b) => b.score - a.score);

  const selected: ScoredWindow[] = [];
  for (const cand of candidates) {
    const overlaps = selected.some(
      (s) => !(cand.end < s.start || cand.start > s.end)
    );
    if (!overlaps) {
      selected.push(cand);
      if (selected.length === 3) break;
    }
  }

  selected.sort((a, b) => a.start - b.start);

  const result: Array<{ msg: ParsedMessage; note: string }> = [];
  let remaining = totalBudget;

  selected.forEach((win, idx) => {
    const slice = messages.slice(win.start, win.end + 1);
    const take = idx === selected.length - 1 ? remaining : Math.min(slice.length, Math.ceil(totalBudget / selected.length));
    remaining = Math.max(0, remaining - take);
    for (const msg of slice.slice(0, take)) {
      result.push({
        msg,
        note: `Conflict/tension cluster #${idx + 1}`,
      });
    }
  });

  return result;
}

/**
 * Pulls up to 4 pre-silence and 4 post-silence messages around the top 3 longest silences (24 msgs max).
 */
function sampleSilenceContexts(
  messages: ParsedMessage[],
  telemetry: ChatTelemetry
): Array<{ msg: ParsedMessage; note: string }> {
  if (messages.length === 0 || telemetry.longestSilences.length === 0) return [];

  const idToIndex = new Map<number, number>();
  for (let i = 0; i < messages.length; i++) {
    idToIndex.set(messages[i].id, i);
  }

  const out: Array<{ msg: ParsedMessage; note: string }> = [];
  const top3 = telemetry.longestSilences.slice(0, 3);

  for (const gap of top3) {
    const beforeIdx = idToIndex.get(gap.beforeMessageId);
    const afterIdx = idToIndex.get(gap.afterMessageId);

    if (beforeIdx !== undefined) {
      const start = Math.max(0, beforeIdx - 3);
      for (let i = start; i <= beforeIdx; i++) {
        out.push({
          msg: messages[i],
          note:
            i === beforeIdx
              ? `Last message before ${gap.durationLabel} silence (#${gap.rank})`
              : `Pre-silence context (#${gap.rank}, ${gap.durationLabel})`,
        });
      }
    }

    if (afterIdx !== undefined) {
      const end = Math.min(messages.length - 1, afterIdx + 3);
      for (let i = afterIdx; i <= end; i++) {
        out.push({
          msg: messages[i],
          note:
            i === afterIdx
              ? `Broke ${gap.durationLabel} silence (#${gap.rank})`
              : `Post-silence context (#${gap.rank}, ${gap.durationLabel})`,
        });
      }
    }
  }

  return out;
}

function compactTelemetryForPayload(telemetry: ChatTelemetry, topWordCap = 8): ChatTelemetry {
  const participants = telemetry.participants.slice(0, 15).map((p) => ({
    ...p,
    topWords: p.topWords.slice(0, topWordCap),
    topEmojis: p.topEmojis.slice(0, 4),
  }));

  return {
    ...telemetry,
    heatmap: [],
    participants,
    monthlyTrends: telemetry.monthlyTrends.slice(-8),
    longestSilences: telemetry.longestSilences.slice(0, 3),
  };
}

/**
 * Builds a stratified, deduplicated evidence bundle combining full telemetry
 * with representative opening, peak, conflict, silence, and recent excerpts.
 */
export function buildStratifiedSampleBundle(
  messages: ParsedMessage[],
  telemetry: ChatTelemetry
): SampledEvidenceBundle {
  const excerptMap = new Map<
    number,
    { msg: ParsedMessage; buckets: Set<ExcerptBucket>; contextNote?: string }
  >();

  const addEntry = (msg: ParsedMessage, bucket: ExcerptBucket, note?: string) => {
    const existing = excerptMap.get(msg.id);
    if (existing) {
      existing.buckets.add(bucket);
      if (note && !existing.contextNote) {
        existing.contextNote = note;
      }
      return;
    }
    excerptMap.set(msg.id, {
      msg,
      buckets: new Set([bucket]),
      contextNote: note,
    });
  };

  // 1. Baseline opening (15)
  for (const m of messages.slice(0, 15)) {
    addEntry(m, 'baseline_opening');
  }

  // 2. Peak activity week (18) + high-warmth/affection moments (16)
  for (const m of samplePeakActivityWeek(messages, 18)) {
    addEntry(m, 'peak_activity_week');
  }

  const warmthMsgs = messages
    .map((m, idx) => ({ m, idx }))
    .filter(({ m }) => m.affectionHits > 0)
    .sort((a, b) => b.m.affectionHits - a.m.affectionHits || a.idx - b.idx);
  for (const { m, idx } of pickEvenly(warmthMsgs, 14)) {
    addEntry(m, 'peak_activity_week', 'Warmth / affection moment');
    if (idx + 1 < messages.length) {
      addEntry(messages[idx + 1], 'peak_activity_week');
    }
  }

  // 3. Top 3 automated conflict/tension clusters (36)
  for (const item of sampleConflictClusters(messages, 36)) {
    addEntry(item.msg, 'conflict_cluster', item.note);
  }

  // 4. Pre/post around top 3 longest silences (24)
  for (const item of sampleSilenceContexts(messages, telemetry)) {
    addEntry(item.msg, 'silence_context', item.note);
  }

  // 5. Most recent messages (40)
  for (const m of messages.slice(-40)) {
    addEntry(m, 'recent_messages');
  }

  // For concise/medium chats (<= 155 messages), bridge remaining middle gaps so the full arc is visible
  if (messages.length <= 155) {
    for (const m of messages) {
      if (!excerptMap.has(m.id)) {
        addEntry(m, 'peak_activity_week');
      }
    }
  }

  const bucketCounts: Record<ExcerptBucket, number> = {
    baseline_opening: 0,
    peak_activity_week: 0,
    conflict_cluster: 0,
    silence_context: 0,
    recent_messages: 0,
  };

  let excerpts: SampledExcerpt[] = Array.from(excerptMap.values())
    .sort((a, b) => a.msg.id - b.msg.id)
    .map((entry) => {
      const buckets = Array.from(entry.buckets);
      for (const b of buckets) {
        bucketCounts[b] += 1;
      }
      return {
        id: entry.msg.id,
        timeLabel: entry.msg.timeLabel,
        sender: entry.msg.sender,
        text: truncateExcerptText(entry.msg.text, 200),
        buckets,
        contextNote: entry.contextNote,
      };
    });

  let payloadTelemetry = compactTelemetryForPayload(telemetry, 8);
  let bytes = utf8ByteSize({ telemetry: payloadTelemetry, excerpts });

  // Progressive shrinking if an extremely large chat or verbose messages exceed budget
  if (bytes > TARGET_MAX_BUNDLE_BYTES) {
    excerpts = excerpts.map((e) => ({
      ...e,
      text: truncateExcerptText(e.text, 140),
    }));
    payloadTelemetry = compactTelemetryForPayload(telemetry, 6);
    bytes = utf8ByteSize({ telemetry: payloadTelemetry, excerpts });
  }

  if (bytes > TARGET_MAX_BUNDLE_BYTES) {
    // Drop non-conflict/non-silence middle excerpts gradually until safely under target cap
    while (bytes > TARGET_MAX_BUNDLE_BYTES && excerpts.length > 30) {
      const dropIdx = excerpts.findIndex(
        (e) =>
          !e.buckets.includes('conflict_cluster') &&
          !e.buckets.includes('silence_context') &&
          !e.buckets.includes('recent_messages')
      );
      if (dropIdx >= 0) {
        excerpts.splice(dropIdx, 1);
      } else {
        excerpts.splice(Math.floor(excerpts.length / 2), 1);
      }
      bytes = utf8ByteSize({ telemetry: payloadTelemetry, excerpts });
    }
  }

  return {
    telemetry: payloadTelemetry,
    excerpts,
    bucketCounts,
    estimatedBytes: bytes,
  };
}
