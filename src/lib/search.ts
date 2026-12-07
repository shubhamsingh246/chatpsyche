import type { ParsedMessage, RetrievedMessageContext } from '../types/chat';

const TOKEN_REGEX = /[\p{L}\p{M}\p{N}']+/gu;

const MONTH_ALIASES: Record<string, string> = {
  jan: '01',
  january: '01',
  feb: '02',
  february: '02',
  mar: '03',
  march: '03',
  apr: '04',
  april: '04',
  may: '05',
  jun: '06',
  june: '06',
  jul: '07',
  july: '07',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  dec: '12',
  december: '12',
};

const CONFLICT_QUERY_TERMS = new Set([
  'toxic',
  'fight',
  'argument',
  'argue',
  'conflict',
  'angry',
  'mad',
  'upset',
  'rude',
  'gaslight',
  'manipulate',
  'guilt',
  'ladai',
  'jhagda',
  'bakwas',
  'chup',
  'dislike',
  'hate',
  'red',
  'flag',
  'flags',
]);

const APOLOGY_QUERY_TERMS = new Set([
  'sorry',
  'apology',
  'apologize',
  'maaf',
  'galti',
  'repair',
  'forgive',
]);

const AFFECTION_QUERY_TERMS = new Set([
  'love',
  'affection',
  'care',
  'pyar',
  'pyaar',
  'miss',
  'effort',
  'sweet',
  'green',
  'thank',
  'thanks',
]);

export interface LocalSearchIndex {
  totalDocs: number;
  postings: Map<string, number[]>;
  monthToIndices: Map<string, number[]>;
  monthNumToIndices: Map<string, number[]>;
  senderToIndices: Map<string, number[]>;
  participants: string[];
}

function tokenizeQueryOrDoc(text: string): string[] {
  const matches = text.toLowerCase().match(TOKEN_REGEX) ?? [];
  const out: string[] = [];
  for (const tok of matches) {
    const cleaned = tok.replace(/^'+|'+$/g, '');
    if (cleaned.length >= 2 || /[\u0900-\u097F]/.test(cleaned)) {
      out.push(cleaned);
    }
  }
  return out;
}

/**
 * Builds an in-memory inverted TF-IDF + participant + month index inside the Web Worker.
 */
export function buildSearchIndex(
  messages: ParsedMessage[],
  onProgress?: (pct: number) => void
): LocalSearchIndex {
  const postings = new Map<string, number[]>();
  const monthToIndices = new Map<string, number[]>();
  const monthNumToIndices = new Map<string, number[]>();
  const senderToIndices = new Map<string, number[]>();
  const participantSet = new Set<string>();

  for (let i = 0; i < messages.length; i++) {
    if (onProgress && i % 5000 === 0) {
      onProgress(Math.round((i / Math.max(1, messages.length)) * 100));
    }

    const msg = messages[i];
    participantSet.add(msg.sender);

    const senderKey = msg.sender.toLowerCase();
    let sList = senderToIndices.get(senderKey);
    if (!sList) {
      sList = [];
      senderToIndices.set(senderKey, sList);
    }
    sList.push(i);

    let mList = monthToIndices.get(msg.isoMonth);
    if (!mList) {
      mList = [];
      monthToIndices.set(msg.isoMonth, mList);
    }
    mList.push(i);

    const mm = msg.isoMonth.slice(5, 7);
    let mnList = monthNumToIndices.get(mm);
    if (!mnList) {
      mnList = [];
      monthNumToIndices.set(mm, mnList);
    }
    mnList.push(i);

    if (msg.isMedia || msg.isDeleted) continue;

    // Index text + sender tokens uniquely per message
    const seen = new Set(tokenizeQueryOrDoc(`${msg.sender} ${msg.text}`));
    for (const token of seen) {
      let list = postings.get(token);
      if (!list) {
        list = [];
        postings.set(token, list);
      }
      list.push(i);
    }
  }

  onProgress?.(100);

  return {
    totalDocs: messages.length,
    postings,
    monthToIndices,
    monthNumToIndices,
    senderToIndices,
    participants: Array.from(participantSet),
  };
}

/**
 * Retrieves up to `limit` (default 180) chronologically ordered relevant message contexts
 * matching TF-IDF keywords, participant names, dates/months, and psychological intent signals.
 */
export function retrieveRelevantContexts(
  query: string,
  messages: ParsedMessage[],
  index: LocalSearchIndex,
  limit = 180
): RetrievedMessageContext[] {
  if (messages.length === 0) return [];
  if (messages.length <= limit) {
    return messages.map((m) => ({
      id: m.id,
      timeLabel: m.timeLabel,
      sender: m.sender,
      text: m.text.slice(0, 400),
      score: 1,
    }));
  }

  const lowerQuery = query.toLowerCase();
  const queryTokens = Array.from(new Set(tokenizeQueryOrDoc(query)));
  const scores = new Map<number, number>();

  const addScore = (idx: number, delta: number) => {
    scores.set(idx, (scores.get(idx) ?? 0) + delta);
  };

  // 1. TF-IDF keyword matching across posting lists
  const N = Math.max(1, index.totalDocs);
  for (const token of queryTokens) {
    const list = index.postings.get(token);
    if (!list || list.length === 0) continue;
    const idf = Math.log(1 + N / (1 + list.length));
    for (const idx of list) {
      addScore(idx, idf);
    }
  }

  // 2. Participant name detection (boost sender messages + mentions)
  for (const participant of index.participants) {
    const pLower = participant.toLowerCase();
    const firstToken = pLower.split(/\s+/)[0];
    const matched =
      lowerQuery.includes(pLower) ||
      (firstToken.length >= 3 && queryTokens.includes(firstToken));

    if (matched) {
      const sIndices = index.senderToIndices.get(pLower) ?? [];
      const boostPerMsg = Math.min(2.2, 60 / Math.max(10, sIndices.length));
      // Sample evenly if sender has tens of thousands of messages
      const step = Math.max(1, Math.floor(sIndices.length / 250));
      for (let k = 0; k < sIndices.length; k += step) {
        addScore(sIndices[k], boostPerMsg);
      }
    }
  }

  // 3. Month / Date / Recency detection
  const yyyyMmMatches = lowerQuery.match(/\b20\d{2}-\d{2}\b/g) ?? [];
  for (const ym of yyyyMmMatches) {
    const list = index.monthToIndices.get(ym) ?? [];
    const step = Math.max(1, Math.floor(list.length / 120));
    for (let k = 0; k < list.length; k += step) {
      addScore(list[k], 3.0);
    }
  }

  for (const tok of queryTokens) {
    const mm = MONTH_ALIASES[tok];
    if (mm) {
      const list = index.monthNumToIndices.get(mm) ?? [];
      const step = Math.max(1, Math.floor(list.length / 120));
      for (let k = 0; k < list.length; k += step) {
        addScore(list[k], 2.5);
      }
    }
  }

  // Temporal phrases ("vibe change", "recently", "beginning", "start")
  if (/\b(vibe|shift|change|changed|trend|recently|lately|now|abhi|end)\b/i.test(lowerQuery)) {
    const tailStart = Math.max(0, messages.length - 40);
    for (let i = tailStart; i < messages.length; i++) {
      addScore(i, 1.4);
    }
    const headEnd = Math.min(messages.length, 25);
    for (let i = 0; i < headEnd; i++) {
      addScore(i, 1.1);
    }
  }

  // 4. Psychological intent cues
  const wantsConflict = queryTokens.some((t) => CONFLICT_QUERY_TERMS.has(t));
  const wantsApology = queryTokens.some((t) => APOLOGY_QUERY_TERMS.has(t));
  const wantsAffection = queryTokens.some((t) => AFFECTION_QUERY_TERMS.has(t));

  if (wantsConflict || wantsApology || wantsAffection) {
    for (let i = 0; i < messages.length; i++) {
      const m = messages[i];
      if (wantsConflict && m.conflictHits > 0) addScore(i, m.conflictHits * 3.2);
      if (wantsApology && m.apologyHits > 0) addScore(i, m.apologyHits * 2.5);
      if (wantsAffection && m.affectionHits > 0) addScore(i, m.affectionHits * 2.2);
    }
  }

  // 5. Fallback if broad open-ended question had sparse hits
  if (scores.size < Math.min(120, limit)) {
    const step = Math.max(1, Math.floor(messages.length / 95));
    for (let i = 0; i < messages.length; i += step) {
      addScore(i, 0.35);
    }
    for (let i = Math.max(0, messages.length - 40); i < messages.length; i++) {
      addScore(i, 0.65);
    }
  }

  const ranked = Array.from(scores.entries())
    .sort((a, b) => b[1] - a[1] || a[0] - b[0]);

  const selectedIndices = new Set<number>();
  const finalScores = new Map<number, number>();

  for (const [idx, score] of ranked) {
    if (selectedIndices.size >= limit) break;
    selectedIndices.add(idx);
    finalScores.set(idx, score);

    // Include +/-1 adjacent message for conversational flow on high-signal hits
    if (score >= 2.0 && selectedIndices.size < limit && idx - 1 >= 0) {
      selectedIndices.add(idx - 1);
      if (!finalScores.has(idx - 1)) finalScores.set(idx - 1, score * 0.5);
    }
    if (score >= 2.0 && selectedIndices.size < limit && idx + 1 < messages.length) {
      selectedIndices.add(idx + 1);
      if (!finalScores.has(idx + 1)) finalScores.set(idx + 1, score * 0.5);
    }
  }

  return Array.from(selectedIndices)
    .sort((a, b) => a - b)
    .slice(0, limit)
    .map((idx) => {
      const m = messages[idx];
      return {
        id: m.id,
        timeLabel: m.timeLabel,
        sender: m.sender,
        text: m.text.length > 420 ? `${m.text.slice(0, 419)}…` : m.text,
        score: Math.round((finalScores.get(idx) ?? 0) * 100) / 100,
      };
    });
}
