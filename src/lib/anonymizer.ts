import type {
  AnonymizationMapping,
  ChatTelemetry,
  ParticipantStats,
  RetrievedMessageContext,
  SampledExcerpt,
} from '../types/chat';

const EMAIL_REGEX = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const PHONE_CANDIDATE_REGEX = /(?<!\d)(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,5}\)?[\s.-]?){1,3}\d{3,6}(?!\d)/g;
const ISO_DATE_LIKE_REGEX = /^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/;

function indexToAliasSuffix(index: number): string {
  let n = index;
  let result = '';
  while (n >= 0) {
    result = String.fromCharCode(65 + (n % 26)) + result;
    n = Math.floor(n / 26) - 1;
  }
  return `Person ${result}`;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function createAnonymizationMapping(
  participantNames: string[],
  enabled = true
): AnonymizationMapping {
  const realToAlias: Record<string, string> = {};
  const aliasToReal: Record<string, string> = {};

  participantNames.forEach((name, idx) => {
    const alias = indexToAliasSuffix(idx);
    realToAlias[name] = alias;
    aliasToReal[alias] = name;
  });

  return {
    enabled,
    realToAlias,
    aliasToReal,
  };
}

function maskPhones(input: string): string {
  return input.replace(PHONE_CANDIDATE_REGEX, (match) => {
    const trimmed = match.trim();
    if (ISO_DATE_LIKE_REGEX.test(trimmed)) return match;
    // Skip regular DD/MM/YYYY or DD-MM-YYYY dates
    if (/^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}$/.test(trimmed)) return match;
    const digitsOnly = trimmed.replace(/\D/g, '');
    if (digitsOnly.length >= 8 && digitsOnly.length <= 15) {
      return '[PHONE]';
    }
    return match;
  });
}

function buildNameReplacements(
  mapping: AnonymizationMapping
): Array<{ pattern: RegExp; alias: string }> {
  const entries = Object.entries(mapping.realToAlias);
  if (entries.length === 0) return [];

  // Track unambiguous first-name tokens (>= 3 chars) so mentions like "Hey Aarav" are also masked
  const firstTokenCounts = new Map<string, number>();
  for (const [real] of entries) {
    const first = real.trim().split(/\s+/)[0];
    if (first && first.length >= 3) {
      const lower = first.toLowerCase();
      firstTokenCounts.set(lower, (firstTokenCounts.get(lower) ?? 0) + 1);
    }
  }

  const pairs: Array<{ needle: string; alias: string }> = [];
  for (const [real, alias] of entries) {
    pairs.push({ needle: real, alias });
    const first = real.trim().split(/\s+/)[0];
    if (
      first &&
      first.length >= 3 &&
      first.toLowerCase() !== real.toLowerCase() &&
      firstTokenCounts.get(first.toLowerCase()) === 1
    ) {
      pairs.push({ needle: first, alias });
    }
  }

  pairs.sort((a, b) => b.needle.length - a.needle.length);

  return pairs.map(({ needle, alias }) => ({
    pattern: new RegExp(
      `(?<![\\p{L}\\p{M}\\p{N}])${escapeRegex(needle)}(?![\\p{L}\\p{M}\\p{N}])`,
      'giu'
    ),
    alias,
  }));
}

export function anonymizeText(
  text: string,
  mapping: AnonymizationMapping,
  compiledPatterns?: Array<{ pattern: RegExp; alias: string }>
): string {
  if (!mapping.enabled || !text) return text;

  let out = text.replace(EMAIL_REGEX, '[EMAIL]');
  out = maskPhones(out);

  const patterns = compiledPatterns ?? buildNameReplacements(mapping);
  for (const { pattern, alias } of patterns) {
    out = out.replace(pattern, alias);
  }
  return out;
}

export function deanonymizeText(text: string, mapping: AnonymizationMapping): string {
  if (!mapping.enabled || !text) return text;

  const aliases = Object.entries(mapping.aliasToReal).sort(
    (a, b) => b[0].length - a[0].length
  );

  let out = text;
  for (const [alias, real] of aliases) {
    const regex = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${escapeRegex(alias)}(?![\\p{L}\\p{M}\\p{N}])`, 'g');
    out = out.replace(regex, real);
  }
  return out;
}

function remapSenderKey(sender: string, mapping: AnonymizationMapping): string {
  if (!mapping.enabled) return sender;
  return mapping.realToAlias[sender] ?? anonymizeText(sender, mapping);
}

export function anonymizeTelemetry(
  telemetry: ChatTelemetry,
  mapping: AnonymizationMapping
): ChatTelemetry {
  if (!mapping.enabled) return telemetry;
  const compiled = buildNameReplacements(mapping);

  const participants: ParticipantStats[] = telemetry.participants.map((p) => ({
    ...p,
    name: remapSenderKey(p.name, mapping),
    topWords: p.topWords.map((w) => ({
      word: anonymizeText(w.word, mapping, compiled),
      count: w.count,
    })),
  }));

  const monthlyTrends = telemetry.monthlyTrends.map((point) => {
    const perSenderCounts: Record<string, number> = {};
    for (const [k, v] of Object.entries(point.perSenderCounts)) {
      perSenderCounts[remapSenderKey(k, mapping)] = v;
    }

    const perSenderMedianReplyMinutes: Record<string, number | null> = {};
    for (const [k, v] of Object.entries(point.perSenderMedianReplyMinutes)) {
      perSenderMedianReplyMinutes[remapSenderKey(k, mapping)] = v;
    }

    const perSenderAvgReplyMinutes: Record<string, number | null> | undefined =
      point.perSenderAvgReplyMinutes ? {} : undefined;
    if (point.perSenderAvgReplyMinutes && perSenderAvgReplyMinutes) {
      for (const [k, v] of Object.entries(point.perSenderAvgReplyMinutes)) {
        perSenderAvgReplyMinutes[remapSenderKey(k, mapping)] = v;
      }
    }

    return {
      ...point,
      perSenderCounts,
      perSenderMedianReplyMinutes,
      ...(perSenderAvgReplyMinutes ? { perSenderAvgReplyMinutes } : {}),
    };
  });

  const longestSilences = telemetry.longestSilences.map((gap) => ({
    ...gap,
    lastSender: remapSenderKey(gap.lastSender, mapping),
    brokenBy: remapSenderKey(gap.brokenBy, mapping),
    previewBefore: anonymizeText(gap.previewBefore, mapping, compiled),
    previewAfter: anonymizeText(gap.previewAfter, mapping, compiled),
  }));

  let groupExtras = telemetry.groupExtras;
  if (groupExtras) {
    const archetypes = groupExtras.archetypes.map((arch) => ({
      ...arch,
      members: arch.members.map((m) => ({
        ...m,
        name: remapSenderKey(m.name, mapping),
      })),
    }));

    const origMatrix = groupExtras.pairwiseAffinity;
    const remappedParticipants = origMatrix.participants.map((p) =>
      remapSenderKey(p, mapping)
    );
    const counts: Record<string, Record<string, number>> = {};
    const percentages: Record<string, Record<string, number>> = {};

    for (const [rKey, cols] of Object.entries(origMatrix.counts)) {
      const rAlias = remapSenderKey(rKey, mapping);
      counts[rAlias] = {};
      for (const [cKey, val] of Object.entries(cols)) {
        counts[rAlias][remapSenderKey(cKey, mapping)] = val;
      }
    }

    for (const [rKey, cols] of Object.entries(origMatrix.percentages)) {
      const rAlias = remapSenderKey(rKey, mapping);
      percentages[rAlias] = {};
      for (const [cKey, val] of Object.entries(cols)) {
        percentages[rAlias][remapSenderKey(cKey, mapping)] = val;
      }
    }

    const topPairs = origMatrix.topPairs.map((pair) => ({
      ...pair,
      from: remapSenderKey(pair.from, mapping),
      to: remapSenderKey(pair.to, mapping),
    }));

    groupExtras = {
      archetypes,
      pairwiseAffinity: {
        participants: remappedParticipants,
        counts,
        percentages,
        topPairs,
      },
    };
  }

  return {
    ...telemetry,
    participants,
    monthlyTrends,
    longestSilences,
    groupExtras,
  };
}

export function anonymizeExcerpts(
  excerpts: SampledExcerpt[],
  mapping: AnonymizationMapping
): SampledExcerpt[] {
  if (!mapping.enabled) return excerpts;
  const compiled = buildNameReplacements(mapping);

  return excerpts.map((item) => ({
    ...item,
    sender: remapSenderKey(item.sender, mapping),
    text: anonymizeText(item.text, mapping, compiled),
    contextNote: item.contextNote
      ? anonymizeText(item.contextNote, mapping, compiled)
      : undefined,
  }));
}

export function anonymizeRetrievedContexts(
  contexts: RetrievedMessageContext[],
  mapping: AnonymizationMapping
): RetrievedMessageContext[] {
  if (!mapping.enabled) return contexts;
  const compiled = buildNameReplacements(mapping);

  return contexts.map((item) => ({
    ...item,
    sender: remapSenderKey(item.sender, mapping),
    text: anonymizeText(item.text, mapping, compiled),
  }));
}
