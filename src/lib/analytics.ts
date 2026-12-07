import type {
  ChatMode,
  ChatTelemetry,
  GroupArchetype,
  MonthlyTrendPoint,
  PairwiseAffinityPair,
  PairwiseReplyMatrix,
  ParsedMessage,
  ParseStats,
  ParticipantStats,
  SignalKind,
  SignalMessageEvidence,
  SilenceGap,
} from '../types/chat';
import { extractSignalEvidence } from './lexicons';
import { tokenizeMeaningfulWords } from './whatsappParser';

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDurationMs(ms: number): string {
  const totalMinutes = Math.max(0, Math.round(ms / 60000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0 || days > 0) parts.push(`${hours}h`);
  parts.push(`${minutes}m`);
  return parts.join(' ');
}

function formatMonthLabel(isoMonth: string): string {
  const [y, m] = isoMonth.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || m < 1 || m > 12) return isoMonth;
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const raw =
    sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  return Math.round(raw * 10) / 10;
}

function computeAverage(values: number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return Math.round((sum / values.length) * 10) / 10;
}

const SIGNAL_HIT_FIELD_MAP: Record<
  SignalKind,
  'apologyHits' | 'affectionHits' | 'conflictHits'
> = {
  apology: 'apologyHits',
  affection: 'affectionHits',
  conflict: 'conflictHits',
};

/**
 * Returns individual messages for a participant that contributed to Apologies, Affection, or Conflict counts.
 */
export function collectSignalMessagesForSender(
  messages: ParsedMessage[],
  sender: string,
  signal: SignalKind,
  limit = 500
): SignalMessageEvidence[] {
  const hitField = SIGNAL_HIT_FIELD_MAP[signal];
  const matched: SignalMessageEvidence[] = [];

  for (const msg of messages) {
    if (msg.sender !== sender || msg[hitField] <= 0) continue;
    const evidence = extractSignalEvidence(msg.text, signal);
    matched.push({
      id: msg.id,
      timeLabel: msg.timeLabel,
      sender: msg.sender,
      text: msg.text,
      hits: evidence.hits || msg[hitField],
      matchedPhrases: evidence.matchedPhrases,
    });
  }

  return matched.length > limit ? matched.slice(-limit) : matched;
}

function truncatePreview(text: string, maxLen = 70): string {
  const singleLine = text.replace(/\s+/g, ' ').trim();
  if (singleLine.length <= maxLen) return singleLine;
  return `${singleLine.slice(0, maxLen - 1)}…`;
}

interface SenderAccumulator {
  messageCount: number;
  textMessageCount: number;
  wordCount: number;
  mediaCount: number;
  deletedCount: number;
  linkCount: number;
  initiationCount: number;
  burstCount: number;
  maxBurstLength: number;
  questionCount: number;
  replyLatenciesMin: number[];
  apologyCount: number;
  affectionCount: number;
  conflictCount: number;
  nightMessageCount: number;
  emojiCount: number;
  conversationKillerCount: number;
  wordFreq: Map<string, number>;
  emojiFreq: Map<string, number>;
}

function createAccumulator(): SenderAccumulator {
  return {
    messageCount: 0,
    textMessageCount: 0,
    wordCount: 0,
    mediaCount: 0,
    deletedCount: 0,
    linkCount: 0,
    initiationCount: 0,
    burstCount: 0,
    maxBurstLength: 0,
    questionCount: 0,
    replyLatenciesMin: [],
    apologyCount: 0,
    affectionCount: 0,
    conflictCount: 0,
    nightMessageCount: 0,
    emojiCount: 0,
    conversationKillerCount: 0,
    wordFreq: new Map(),
    emojiFreq: new Map(),
  };
}

/**
 * Computes full dual-mode (1-on-1 vs Group) behavioral telemetry entirely in-browser.
 */
export function computeChatTelemetry(
  messages: ParsedMessage[],
  parseStats: ParseStats,
  onProgress?: (pct: number) => void
): ChatTelemetry {
  if (messages.length === 0) {
    throw new Error('No valid WhatsApp messages were found in this file.');
  }

  const heatmap: number[][] = Array.from({ length: 7 }, () => Array(24).fill(0));
  const activeDaysSet = new Set<string>();
  const senderMap = new Map<string, SenderAccumulator>();

  const monthlyMap = new Map<
    string,
    {
      totalMessages: number;
      perSenderCounts: Record<string, number>;
      allLatencies: number[];
      perSenderLatencies: Record<string, number[]>;
    }
  >();

  const pairwiseCounts: Record<string, Record<string, number>> = {};
  const silenceCandidates: SilenceGap[] = [];

  let totalWords = 0;
  let totalMedia = 0;
  let totalDeleted = 0;
  let totalLinks = 0;
  let totalInitiations = 0;

  let runSender = '';
  let runLength = 0;

  const getAcc = (sender: string): SenderAccumulator => {
    let acc = senderMap.get(sender);
    if (!acc) {
      acc = createAccumulator();
      senderMap.set(sender, acc);
    }
    return acc;
  };

  for (let i = 0; i < messages.length; i++) {
    if (onProgress && i % 4000 === 0) {
      onProgress(Math.round((i / messages.length) * 85));
    }

    const msg = messages[i];
    const acc = getAcc(msg.sender);

    acc.messageCount += 1;
    if (msg.isMedia) {
      acc.mediaCount += 1;
      totalMedia += 1;
    } else if (msg.isDeleted) {
      acc.deletedCount += 1;
      totalDeleted += 1;
    } else {
      acc.textMessageCount += 1;
      acc.wordCount += msg.wordCount;
      totalWords += msg.wordCount;

      const { meaningfulWords } = tokenizeMeaningfulWords(msg.text);
      for (const word of meaningfulWords) {
        acc.wordFreq.set(word, (acc.wordFreq.get(word) ?? 0) + 1);
      }

      for (const emoji of msg.emojis) {
        acc.emojiCount += 1;
        acc.emojiFreq.set(emoji, (acc.emojiFreq.get(emoji) ?? 0) + 1);
      }
    }

    acc.linkCount += msg.urlCount;
    totalLinks += msg.urlCount;
    if (msg.hasQuestion) acc.questionCount += 1;
    acc.apologyCount += msg.apologyHits;
    acc.affectionCount += msg.affectionHits;
    acc.conflictCount += msg.conflictHits;

    activeDaysSet.add(msg.isoDate);

    // Heatmap (UTC wall-clock matches parsed local time directly)
    const d = new Date(msg.timestampMs);
    const dayIdx = (d.getUTCDay() + 6) % 7; // 0=Mon .. 6=Sun
    const hourIdx = d.getUTCHours();
    heatmap[dayIdx][hourIdx] += 1;

    if (hourIdx >= 0 && hourIdx < 5) {
      acc.nightMessageCount += 1;
    }

    // Monthly bucket
    let monthEntry = monthlyMap.get(msg.isoMonth);
    if (!monthEntry) {
      monthEntry = {
        totalMessages: 0,
        perSenderCounts: {},
        allLatencies: [],
        perSenderLatencies: {},
      };
      monthlyMap.set(msg.isoMonth, monthEntry);
    }
    monthEntry.totalMessages += 1;
    monthEntry.perSenderCounts[msg.sender] = (monthEntry.perSenderCounts[msg.sender] ?? 0) + 1;

    // Consecutive bursts (3+ messages without reply)
    if (msg.sender === runSender) {
      runLength += 1;
    } else {
      if (runSender && runLength >= 3) {
        const prevAcc = getAcc(runSender);
        prevAcc.burstCount += 1;
        if (runLength > prevAcc.maxBurstLength) {
          prevAcc.maxBurstLength = runLength;
        }
      }
      runSender = msg.sender;
      runLength = 1;
    }

    // Speaker transitions, initiation after >6h, reply latency <=12h, pairwise affinity
    if (i > 0) {
      const prev = messages[i - 1];
      const gapMs = msg.timestampMs - prev.timestampMs;

      if (gapMs > SIX_HOURS_MS) {
        acc.initiationCount += 1;
        totalInitiations += 1;

        const prevAcc = getAcc(prev.sender);
        prevAcc.conversationKillerCount += 1;

        silenceCandidates.push({
          rank: 0,
          durationMs: gapMs,
          durationLabel: formatDurationMs(gapMs),
          startIso: prev.timeLabel,
          endIso: msg.timeLabel,
          lastSender: prev.sender,
          brokenBy: msg.sender,
          beforeMessageId: prev.id,
          afterMessageId: msg.id,
          previewBefore: truncatePreview(prev.text),
          previewAfter: truncatePreview(msg.text),
        });
      }

      if (prev.sender !== msg.sender) {
        // Pairwise reply affinity
        if (!pairwiseCounts[msg.sender]) pairwiseCounts[msg.sender] = {};
        pairwiseCounts[msg.sender][prev.sender] =
          (pairwiseCounts[msg.sender][prev.sender] ?? 0) + 1;

        // Reply latency excluding gaps > 12h so overnight sleep doesn't skew
        if (gapMs >= 0 && gapMs <= TWELVE_HOURS_MS) {
          const latencyMin = Math.round((gapMs / 60000) * 10) / 10;
          acc.replyLatenciesMin.push(latencyMin);
          monthEntry.allLatencies.push(latencyMin);
          if (!monthEntry.perSenderLatencies[msg.sender]) {
            monthEntry.perSenderLatencies[msg.sender] = [];
          }
          monthEntry.perSenderLatencies[msg.sender].push(latencyMin);
        }
      }
    }
  }

  // Flush final burst run
  if (runSender && runLength >= 3) {
    const lastAcc = getAcc(runSender);
    lastAcc.burstCount += 1;
    if (runLength > lastAcc.maxBurstLength) {
      lastAcc.maxBurstLength = runLength;
    }
  }

  // Fallback silence candidates if chat had no >6h gaps (still surface longest 5 pauses)
  if (silenceCandidates.length < 5 && messages.length > 1) {
    const seenPairs = new Set(silenceCandidates.map((s) => `${s.beforeMessageId}-${s.afterMessageId}`));
    const extraGaps: SilenceGap[] = [];
    for (let i = 1; i < messages.length; i++) {
      const prev = messages[i - 1];
      const curr = messages[i];
      const key = `${prev.id}-${curr.id}`;
      if (seenPairs.has(key)) continue;
      const gapMs = curr.timestampMs - prev.timestampMs;
      if (gapMs <= 0) continue;
      extraGaps.push({
        rank: 0,
        durationMs: gapMs,
        durationLabel: formatDurationMs(gapMs),
        startIso: prev.timeLabel,
        endIso: curr.timeLabel,
        lastSender: prev.sender,
        brokenBy: curr.sender,
        beforeMessageId: prev.id,
        afterMessageId: curr.id,
        previewBefore: truncatePreview(prev.text),
        previewAfter: truncatePreview(curr.text),
      });
    }
    extraGaps.sort((a, b) => b.durationMs - a.durationMs);
    silenceCandidates.push(...extraGaps.slice(0, 5 - silenceCandidates.length));
  }

  const longestSilences = silenceCandidates
    .sort((a, b) => b.durationMs - a.durationMs)
    .slice(0, 5)
    .map((gap, idx) => ({ ...gap, rank: idx + 1 }));

  const totalMessages = messages.length;
  const participants: ParticipantStats[] = Array.from(senderMap.entries())
    .map(([name, acc]) => {
      const topWords = Array.from(acc.wordFreq.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 20)
        .map(([word, count]) => ({ word, count }));

      const topEmojis = Array.from(acc.emojiFreq.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([emoji, count]) => ({ emoji, count }));

      const avgWordsPerMessage =
        acc.textMessageCount > 0
          ? Math.round((acc.wordCount / acc.textMessageCount) * 10) / 10
          : 0;

      const questionRatioPct =
        acc.textMessageCount > 0
          ? Math.round((acc.questionCount / acc.textMessageCount) * 1000) / 10
          : 0;

      const messageSharePct =
        totalMessages > 0 ? Math.round((acc.messageCount / totalMessages) * 1000) / 10 : 0;

      const initiationSharePct =
        totalInitiations > 0
          ? Math.round((acc.initiationCount / totalInitiations) * 1000) / 10
          : 0;

      const nightSharePct =
        acc.messageCount > 0
          ? Math.round((acc.nightMessageCount / acc.messageCount) * 1000) / 10
          : 0;

      const emojisPerMessage =
        acc.textMessageCount > 0
          ? Math.round((acc.emojiCount / acc.textMessageCount) * 100) / 100
          : 0;

      return {
        name,
        messageCount: acc.messageCount,
        messageSharePct,
        wordCount: acc.wordCount,
        avgWordsPerMessage,
        mediaCount: acc.mediaCount,
        deletedCount: acc.deletedCount,
        linkCount: acc.linkCount,
        initiationCount: acc.initiationCount,
        initiationSharePct,
        burstCount: acc.burstCount,
        maxBurstLength: acc.maxBurstLength,
        questionCount: acc.questionCount,
        questionRatioPct,
        medianReplyMinutes: computeMedian(acc.replyLatenciesMin),
        replySampleCount: acc.replyLatenciesMin.length,
        apologyCount: acc.apologyCount,
        affectionCount: acc.affectionCount,
        conflictCount: acc.conflictCount,
        nightMessageCount: acc.nightMessageCount,
        nightSharePct,
        emojiCount: acc.emojiCount,
        emojisPerMessage,
        conversationKillerCount: acc.conversationKillerCount,
        topWords,
        topEmojis,
      };
    })
    .sort((a, b) => b.messageCount - a.messageCount || a.name.localeCompare(b.name));

  const mode: ChatMode = participants.length >= 3 ? 'group' : 'one_on_one';

  const monthlyTrends: MonthlyTrendPoint[] = Array.from(monthlyMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, data]) => {
      const perSenderMedianReplyMinutes: Record<string, number | null> = {};
      const perSenderAvgReplyMinutes: Record<string, number | null> = {};
      for (const p of participants) {
        const latencies = data.perSenderLatencies[p.name] ?? [];
        perSenderMedianReplyMinutes[p.name] = computeMedian(latencies);
        perSenderAvgReplyMinutes[p.name] = computeAverage(latencies);
      }

      return {
        month,
        label: formatMonthLabel(month),
        totalMessages: data.totalMessages,
        perSenderCounts: data.perSenderCounts,
        medianReplyMinutes: computeMedian(data.allLatencies),
        avgReplyMinutes: computeAverage(data.allLatencies),
        perSenderMedianReplyMinutes,
        perSenderAvgReplyMinutes,
      };
    });

  const firstMsg = messages[0];
  const lastMsg = messages[messages.length - 1];
  const spanDays = Math.max(
    1,
    Math.ceil((lastMsg.timestampMs - firstMsg.timestampMs) / ONE_DAY_MS) + 1
  );

  let groupExtras: ChatTelemetry['groupExtras'];
  if (mode === 'group') {
    groupExtras = {
      archetypes: computeGroupArchetypes(participants),
      pairwiseAffinity: computePairwiseReplyMatrix(participants, pairwiseCounts),
    };
  }

  onProgress?.(100);

  return {
    mode,
    overview: {
      totalMessages,
      totalWords,
      activeDays: activeDaysSet.size,
      startDate: firstMsg.isoDate,
      endDate: lastMsg.isoDate,
      spanDays,
      mediaCount: totalMedia,
      deletedCount: totalDeleted,
      linksShared: totalLinks,
      systemNoticesSkipped: parseStats.systemNoticesSkipped,
      totalInitiations,
      participantCount: participants.length,
    },
    participants,
    heatmap,
    monthlyTrends,
    longestSilences,
    groupExtras,
  };
}

function computeGroupArchetypes(participants: ParticipantStats[]): GroupArchetype[] {
  if (participants.length === 0) return [];

  const driver = participants[0];

  const silentLurkers = participants
    .filter((p) => p.messageSharePct < 3)
    .map((p) => ({
      name: p.name,
      metricLabel: `${p.messageSharePct}% share (${p.messageCount} msgs)`,
    }));

  const nightCandidates = [...participants].sort(
    (a, b) =>
      b.nightSharePct - a.nightSharePct || b.nightMessageCount - a.nightMessageCount
  );
  const nightOwl =
    nightCandidates.find((p) => p.nightMessageCount >= 3) ??
    nightCandidates.find((p) => p.nightMessageCount > 0);

  const paragraphWriter = [...participants].sort(
    (a, b) => b.avgWordsPerMessage - a.avgWordsPerMessage
  )[0];

  const emojiSpammer = [...participants]
    .filter((p) => p.emojiCount > 0)
    .sort((a, b) => b.emojisPerMessage - a.emojisPerMessage)[0];

  const killerCandidates = [...participants]
    .filter((p) => p.conversationKillerCount > 0)
    .sort((a, b) => b.conversationKillerCount - a.conversationKillerCount);
  const conversationKiller = killerCandidates[0];

  return [
    {
      id: 'most_active_driver',
      title: 'Most Active Driver',
      description: 'Carries the highest overall share of group messages.',
      members: [
        {
          name: driver.name,
          metricLabel: `${driver.messageSharePct}% of chat (${driver.messageCount} msgs)`,
        },
      ],
    },
    {
      id: 'silent_lurker',
      title: 'Silent Lurkers',
      description: 'Members contributing less than 3% of total group messages.',
      members: silentLurkers,
    },
    {
      id: 'night_owl',
      title: 'Night Owl',
      description: 'Highest share of activity between 12:00 AM and 5:00 AM.',
      members: nightOwl
        ? [
            {
              name: nightOwl.name,
              metricLabel: `${nightOwl.nightSharePct}% late-night (${nightOwl.nightMessageCount} msgs)`,
            },
          ]
        : [],
    },
    {
      id: 'paragraph_writer',
      title: 'Paragraph Writer',
      description: 'Highest average word count per text message.',
      members: paragraphWriter
        ? [
            {
              name: paragraphWriter.name,
              metricLabel: `${paragraphWriter.avgWordsPerMessage} words/msg`,
            },
          ]
        : [],
    },
    {
      id: 'emoji_spammer',
      title: 'Emoji Spammer',
      description: 'Highest emoji density per text message.',
      members: emojiSpammer
        ? [
            {
              name: emojiSpammer.name,
              metricLabel: `${emojiSpammer.emojisPerMessage} emojis/msg`,
            },
          ]
        : [],
    },
    {
      id: 'conversation_killer',
      title: 'Conversation Killer',
      description: 'Most often sends the final message right before a >6h silence.',
      members: conversationKiller
        ? [
            {
              name: conversationKiller.name,
              metricLabel: `${conversationKiller.conversationKillerCount} thread-ending msgs`,
            },
          ]
        : [],
    },
  ];
}

function computePairwiseReplyMatrix(
  participants: ParticipantStats[],
  rawCounts: Record<string, Record<string, number>>
): PairwiseReplyMatrix {
  const topMembers = participants.slice(0, 10).map((p) => p.name);
  const counts: Record<string, Record<string, number>> = {};
  const percentages: Record<string, Record<string, number>> = {};

  for (const responder of topMembers) {
    counts[responder] = {};
    percentages[responder] = {};
    let rowTotal = 0;

    for (const target of topMembers) {
      if (responder === target) {
        counts[responder][target] = 0;
        continue;
      }
      const val = rawCounts[responder]?.[target] ?? 0;
      counts[responder][target] = val;
      rowTotal += val;
    }

    for (const target of topMembers) {
      percentages[responder][target] =
        rowTotal > 0 ? Math.round((counts[responder][target] / rowTotal) * 1000) / 10 : 0;
    }
  }

  const topPairs: PairwiseAffinityPair[] = [];
  for (let i = 0; i < topMembers.length; i++) {
    for (let j = i + 1; j < topMembers.length; j++) {
      const a = topMembers[i];
      const b = topMembers[j];
      const aToB = counts[a]?.[b] ?? 0;
      const bToA = counts[b]?.[a] ?? 0;
      const mutualCount = aToB + bToA;
      if (mutualCount > 0) {
        topPairs.push({
          from: a,
          to: b,
          count: Math.max(aToB, bToA),
          mutualCount,
        });
      }
    }
  }

  topPairs.sort((x, y) => y.mutualCount - x.mutualCount);

  return {
    participants: topMembers,
    counts,
    percentages,
    topPairs: topPairs.slice(0, 6),
  };
}
