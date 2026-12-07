import type { ChatTelemetry } from '../../src/types/chat.js';

export function estimateTokens(text: string): number {
  let ascii = 0;
  let nonAscii = 0;
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) < 128) ascii++;
    else nonAscii++;
  }
  return Math.ceil(ascii / 3.5 + nonAscii / 1.2);
}

export function truncateCompactText(text: string, maxChars: number): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxChars) return normalized;
  return `${normalized.slice(0, Math.max(0, maxChars - 1))}…`;
}

export function compactTelemetryForPrompt(telemetry: ChatTelemetry) {
  const participants = (telemetry.participants ?? []).slice(0, 10).map((p) => ({
    name: p.name,
    msgCount: p.messageCount,
    sharePct: p.messageSharePct,
    avgWords: p.avgWordsPerMessage,
    initiations: p.initiationCount,
    initSharePct: p.initiationSharePct,
    bursts: p.burstCount,
    maxBurst: p.maxBurstLength,
    qRatioPct: p.questionRatioPct,
    medianReplyMin: p.medianReplyMinutes,
    apologies: p.apologyCount,
    affections: p.affectionCount,
    conflicts: p.conflictCount,
    nightPct: p.nightSharePct,
    emojisPerMsg: p.emojisPerMessage,
    killers: p.conversationKillerCount,
    topWords: (p.topWords ?? []).slice(0, 6).map((w) => `${w.word}:${w.count}`),
    topEmojis: (p.topEmojis ?? []).slice(0, 4).map((e) => `${e.emoji}:${e.count}`),
  }));

  const rawTrends = telemetry.monthlyTrends ?? [];
  const selectedTrends =
    rawTrends.length <= 8
      ? rawTrends
      : [...rawTrends.slice(0, 2), ...rawTrends.slice(-6)];

  const monthlyTrends = selectedTrends.map((m) => ({
    month: m.month,
    total: m.totalMessages,
    medianReplyMin: m.medianReplyMinutes,
    ...(m.avgReplyMinutes != null ? { avgReplyMin: m.avgReplyMinutes } : {}),
    perSender: m.perSenderCounts,
  }));

  const longestSilences = (telemetry.longestSilences ?? []).slice(0, 3).map((s) => ({
    rank: s.rank,
    duration: s.durationLabel,
    from: s.startIso,
    to: s.endIso,
    lastSender: s.lastSender,
    brokenBy: s.brokenBy,
  }));

  const groupExtras = telemetry.groupExtras
    ? {
        archetypes: (telemetry.groupExtras.archetypes ?? []).map((a) => ({
          id: a.id,
          title: a.title,
          members: a.members.slice(0, 5),
        })),
        topPairs: (telemetry.groupExtras.pairwiseAffinity?.topPairs ?? [])
          .slice(0, 8)
          .map((pair) => ({
            from: pair.from,
            to: pair.to,
            count: pair.count,
            mutual: pair.mutualCount,
          })),
      }
    : undefined;

  return {
    mode: telemetry.mode,
    overview: {
      totalMessages: telemetry.overview?.totalMessages,
      totalWords: telemetry.overview?.totalWords,
      activeDays: telemetry.overview?.activeDays,
      startDate: telemetry.overview?.startDate,
      endDate: telemetry.overview?.endDate,
      spanDays: telemetry.overview?.spanDays,
      participantCount: telemetry.overview?.participantCount,
      totalInitiations: telemetry.overview?.totalInitiations,
    },
    participants,
    monthlyTrends,
    longestSilences,
    ...(groupExtras ? { groupExtras } : {}),
  };
}
