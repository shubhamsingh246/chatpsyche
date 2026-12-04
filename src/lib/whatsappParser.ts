import JSZip from 'jszip';
import type { ChatFormat, ParsedMessage, ParseResult } from '../types/chat';
import { countLexiconHits, QUESTION_WORDS, STOP_WORDS } from './lexicons';

const INVISIBLE_LINE_MARKERS_REGEX = /[\u200e\u200f\ufeff\u202a-\u202e\u2066-\u2069]/g;
const NBSP_SPACE_REGEX = /[\u202f\u00a0]/g;

// Android: 12/04/24, 9:41 pm - Aarav: Message  OR  12-04-2024, 21:41 - Aarav: Message
const ANDROID_LINE_REGEX =
  /^(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[aApP]\.?[mM]\.?)?)\s*[-–]\s*(.+)$/;

// iOS: [12/04/24, 9:41:05 PM] Aarav: Message  OR  [12-04-2024, 21:41] Aarav: Message
const IOS_LINE_REGEX =
  /^\[(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[aApP]\.?[mM]\.?)?)\]\s*(.+)$/;

const URL_REGEX = /(?:https?:\/\/|www\.)[^\s<>"{}|\\^`[\]]+/gi;
const WORD_TOKEN_REGEX = /[\p{L}\p{M}\p{N}'’_-]+/gu;
const DEVANAGARI_REGEX = /[\u0900-\u097F]/;
const EXTENDED_PICTOGRAPHIC_REGEX = /\p{Extended_Pictographic}/u;

const MEDIA_PATTERNS: RegExp[] = [
  /^<media omitted>$/i,
  /^image omitted$/i,
  /^video omitted$/i,
  /^audio omitted$/i,
  /^sticker omitted$/i,
  /^gif omitted$/i,
  /^document omitted$/i,
  /^contact card omitted$/i,
  /^location omitted$/i,
  /^<attached:\s*.+>$/i,
  /^.+\(file attached\)$/i,
];

const DELETED_PATTERNS: RegExp[] = [
  /^this message was deleted\.?$/i,
  /^you deleted this message\.?$/i,
  /^this message was deleted by admin\.?$/i,
];

const SYSTEM_CONTENT_PATTERNS: RegExp[] = [
  /messages and calls are end-to-end encrypted/i,
  /end-to-end encrypted\./i,
  /your security code with .* changed/i,
  /security code changed/i,
  /waiting for this message/i,
  /\bcreated group\b/i,
  /\bcreated this group\b/i,
  /\bjoined using this group'?s invite link\b/i,
  /\bjoined via invite link\b/i,
  /\bchanged the subject\b/i,
  /\bchanged this group'?s icon\b/i,
  /\bdeleted this group'?s icon\b/i,
  /\bchanged the group description\b/i,
  /\bturned on disappearing messages\b/i,
  /\bturned off disappearing messages\b/i,
  /\bchanged the message timer\b/i,
  /\bchanged their phone number\b/i,
  /\byou were added\b/i,
  /\bpinned a message\b/i,
  /\bunpinned a message\b/i,
  /\bmissed voice call\b/i,
  /\bmissed video call\b/i,
  /\badded\b.*\bto the group\b/i,
  /^.+\s+(?:added|removed)\s+.+$/i,
  /^.+\s+left$/i,
  /^you\s+(?:added|removed|left)\b/i,
];

const graphemeSegmenter =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter('en', { granularity: 'grapheme' })
    : null;

/**
 * Strips WhatsApp directional/BOM markers and normalizes non-breaking spaces in header parsing.
 */
export function cleanWhatsAppLine(line: string): string {
  return line
    .replace(INVISIBLE_LINE_MARKERS_REGEX, '')
    .replace(NBSP_SPACE_REGEX, ' ');
}

/**
 * Extracts raw chat text from a `.txt` or `.zip` WhatsApp export entirely in memory.
 */
export async function extractChatTextFromBuffer(
  buffer: ArrayBuffer,
  fileName: string
): Promise<{ text: string; extractedFileName: string }> {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.zip')) {
    const zip = await JSZip.loadAsync(buffer);
    const txtEntries: JSZip.JSZipObject[] = [];

    zip.forEach((relativePath, entry) => {
      if (entry.dir) return;
      if (relativePath.startsWith('__MACOSX/') || relativePath.split('/').pop()?.startsWith('.')) {
        return;
      }
      if (relativePath.toLowerCase().endsWith('.txt')) {
        txtEntries.push(entry);
      }
    });

    if (txtEntries.length === 0) {
      throw new Error('No .txt chat file was found inside the uploaded .zip archive.');
    }

    // Prefer standard WhatsApp export names (_chat.txt or WhatsApp Chat*.txt), otherwise largest .txt
    let chosen =
      txtEntries.find((e) => /(?:^|\/)_chat\.txt$/i.test(e.name)) ??
      txtEntries.find((e) => /(?:^|\/)whatsapp chat.*\.txt$/i.test(e.name));

    if (!chosen) {
      let bestLen = -1;
      for (const candidate of txtEntries) {
        const content = await candidate.async('string');
        if (content.length > bestLen) {
          bestLen = content.length;
          chosen = candidate;
        }
      }
    }

    const chosenEntry = chosen ?? txtEntries[0];
    const text = await chosenEntry.async('string');
    return { text, extractedFileName: chosenEntry.name };
  }

  const decoder = new TextDecoder('utf-8');
  return {
    text: decoder.decode(buffer),
    extractedFileName: fileName,
  };
}

export function extractEmojis(text: string): string[] {
  if (!text) return [];
  const emojis: string[] = [];

  if (graphemeSegmenter) {
    for (const seg of graphemeSegmenter.segment(text)) {
      const g = seg.segment;
      if (EXTENDED_PICTOGRAPHIC_REGEX.test(g)) {
        emojis.push(g);
      }
    }
    return emojis;
  }

  const matches = text.match(/\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*/gu);
  return matches ?? [];
}

export function tokenizeMeaningfulWords(text: string): {
  allWords: string[];
  meaningfulWords: string[];
} {
  if (!text) return { allWords: [], meaningfulWords: [] };

  const withoutUrls = text.replace(URL_REGEX, ' ');
  const rawTokens = withoutUrls.match(WORD_TOKEN_REGEX) ?? [];

  const allWords: string[] = [];
  const meaningfulWords: string[] = [];

  for (const raw of rawTokens) {
    const cleaned = raw.replace(/^['’_-]+|['’_-]+$/g, '');
    if (!cleaned) continue;

    // Skip pure numeric tokens
    if (/^\d+$/.test(cleaned)) continue;

    const normalized = cleaned.toLowerCase();
    allWords.push(normalized);

    if (normalized.length < 2 && !DEVANAGARI_REGEX.test(normalized)) {
      continue;
    }
    if (!STOP_WORDS.has(normalized)) {
      meaningfulWords.push(normalized);
    }
  }

  return { allWords, meaningfulWords };
}

function detectDateOrder(rawHeaders: Array<{ dateStr: string }>): 'DMY' | 'MDY' {
  for (const item of rawHeaders) {
    const parts = item.dateStr.split(/[/-]/).map((n) => parseInt(n, 10));
    if (parts.length !== 3) continue;
    const [p1, p2] = parts;
    if (p1 > 12) return 'DMY';
    if (p2 > 12) return 'MDY';
  }
  return 'DMY';
}

function parseTimestamp(
  dateStr: string,
  timeStr: string,
  dateOrder: 'DMY' | 'MDY'
): { timestampMs: number; isoDate: string; isoMonth: string; timeLabel: string } | null {
  const dateParts = dateStr.split(/[/-]/).map((n) => parseInt(n, 10));
  if (dateParts.length !== 3 || dateParts.some(Number.isNaN)) return null;

  const day = dateOrder === 'DMY' ? dateParts[0] : dateParts[1];
  const month = dateOrder === 'DMY' ? dateParts[1] : dateParts[0];
  let year = dateParts[2];

  if (year < 100) {
    year = year < 70 ? 2000 + year : 1900 + year;
  }

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const timeMatch = timeStr
    .trim()
    .match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*([aApP])\.?[mM]\.?)?$/);
  if (!timeMatch) return null;

  let hour = parseInt(timeMatch[1], 10);
  const minute = parseInt(timeMatch[2], 10);
  const second = timeMatch[3] ? parseInt(timeMatch[3], 10) : 0;
  const meridiem = timeMatch[4]?.toLowerCase();

  if (meridiem === 'p' && hour < 12) {
    hour += 12;
  } else if (meridiem === 'a' && hour === 12) {
    hour = 0;
  }

  if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59) {
    return null;
  }

  // Keep relative durations and wall-clock hour/day completely deterministic across timezones
  const timestampMs = Date.UTC(year, month - 1, day, hour, minute, second);
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const isoDate = `${year}-${pad2(month)}-${pad2(day)}`;
  const isoMonth = `${year}-${pad2(month)}`;
  const timeLabel = `${isoDate} ${pad2(hour)}:${pad2(minute)}`;

  return { timestampMs, isoDate, isoMonth, timeLabel };
}

function isMediaMessage(body: string): boolean {
  const trimmed = cleanWhatsAppLine(body).trim();
  return MEDIA_PATTERNS.some((pattern) => pattern.test(trimmed));
}

function isDeletedMessage(body: string): boolean {
  const trimmed = cleanWhatsAppLine(body).trim();
  return DELETED_PATTERNS.some((pattern) => pattern.test(trimmed));
}

function splitSenderAndBody(rest: string): { sender: string; body: string } | null {
  const colonIdx = rest.indexOf(': ');
  if (colonIdx <= 0) {
    // Handle edge case of empty message ending in `Name:`
    if (rest.endsWith(':') && rest.length > 1) {
      const candidate = rest.slice(0, -1).trim();
      if (!SYSTEM_CONTENT_PATTERNS.some((p) => p.test(rest))) {
        return { sender: candidate, body: '' };
      }
    }
    return null;
  }

  const candidateSender = rest.slice(0, colonIdx).trim();
  const body = rest.slice(colonIdx + 2);

  // Guard against system notices containing URLs or descriptions with `: `
  if (
    candidateSender.length > 60 ||
    SYSTEM_CONTENT_PATTERNS.some((p) => p.test(candidateSender)) ||
    /^messages and calls are end-to-end encrypted/i.test(rest)
  ) {
    return null;
  }

  return { sender: candidateSender, body };
}

function hasQuestionSignal(text: string, allWords: string[]): boolean {
  if (text.includes('?')) return true;
  return allWords.some((word) => QUESTION_WORDS.has(word));
}

interface RawEntry {
  dateStr: string;
  timeStr: string;
  sender: string;
  lines: string[];
}

/**
 * Parses a raw WhatsApp `.txt` export (Android or iOS) into structured messages.
 */
export function parseWhatsAppChat(
  rawText: string,
  onProgress?: (pct: number) => void
): ParseResult {
  const normalizedText = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawLines = normalizedText.split('\n');
  const totalRawLines = rawLines.length;

  let androidHits = 0;
  let iosHits = 0;
  let systemNoticesSkipped = 0;

  const entries: RawEntry[] = [];
  const headerDatesForDetection: Array<{ dateStr: string }> = [];

  for (let i = 0; i < totalRawLines; i++) {
    if (onProgress && i % 5000 === 0) {
      onProgress(Math.min(75, Math.round((i / Math.max(1, totalRawLines)) * 75)));
    }

    const line = cleanWhatsAppLine(rawLines[i]);
    if (!line.trim()) {
      // Preserve intentional blank lines inside multi-line messages only when active
      if (entries.length > 0 && entries[entries.length - 1].lines.length > 0) {
        entries[entries.length - 1].lines.push('');
      }
      continue;
    }

    let match = line.match(IOS_LINE_REGEX);
    let matchedFormat: ChatFormat = 'ios';

    if (!match) {
      match = line.match(ANDROID_LINE_REGEX);
      matchedFormat = 'android';
    }

    if (match) {
      if (matchedFormat === 'ios') iosHits++;
      else androidHits++;

      const dateStr = match[1];
      const timeStr = match[2];
      const rest = match[3].trim();

      // Check standalone system messages without `Sender: Body`
      const split = splitSenderAndBody(rest);
      if (!split) {
        systemNoticesSkipped++;
        continue;
      }

      // Some WhatsApp exports put system notices like `Aarav: ‎Missed voice call`
      if (SYSTEM_CONTENT_PATTERNS.some((p) => p.test(split.body.trim())) && split.body.trim().length < 90) {
        systemNoticesSkipped++;
        continue;
      }

      headerDatesForDetection.push({ dateStr });
      entries.push({
        dateStr,
        timeStr,
        sender: split.sender,
        lines: [split.body],
      });
    } else if (entries.length > 0) {
      entries[entries.length - 1].lines.push(line);
    }
  }

  const detectedFormat: ChatFormat =
    androidHits === 0 && iosHits === 0
      ? 'unknown'
      : iosHits >= androidHits
        ? 'ios'
        : 'android';

  const dateOrder = detectDateOrder(headerDatesForDetection);

  const messages: ParsedMessage[] = [];
  let mediaCount = 0;
  let deletedCount = 0;
  let hasEnglish = false;
  let hasDevanagari = false;
  let hasHinglish = false;

  const hinglishProbe = new Set([
    'hai',
    'hain',
    'kya',
    'nahi',
    'nhi',
    'toh',
    'yaar',
    'bhai',
    'acha',
    'accha',
    'haan',
    'kar',
    'mein',
    'main',
    'tum',
    'kaise',
    'kyu',
    'kyun',
    'theek',
  ]);

  for (let i = 0; i < entries.length; i++) {
    if (onProgress && i % 3000 === 0) {
      onProgress(75 + Math.round((i / Math.max(1, entries.length)) * 25));
    }

    const entry = entries[i];
    const ts = parseTimestamp(entry.dateStr, entry.timeStr, dateOrder);
    if (!ts) continue;

    // Trim trailing empty lines appended inside multiline accumulation
    while (entry.lines.length > 1 && entry.lines[entry.lines.length - 1] === '') {
      entry.lines.pop();
    }

    const text = entry.lines.join('\n').trim();
    if (!text) continue;

    const isMedia = isMediaMessage(text);
    const isDeleted = !isMedia && isDeletedMessage(text);

    if (isMedia) mediaCount++;
    if (isDeleted) deletedCount++;

    const urlMatches = text.match(URL_REGEX);
    const urlCount = urlMatches ? urlMatches.length : 0;

    const emojis = isMedia || isDeleted ? [] : extractEmojis(text);
    const { allWords } = isMedia || isDeleted ? { allWords: [] } : tokenizeMeaningfulWords(text);
    const wordCount = allWords.length;

    if (!isMedia && !isDeleted) {
      if (DEVANAGARI_REGEX.test(text)) hasDevanagari = true;
      if (/[a-zA-Z]/.test(text)) hasEnglish = true;
      if (!hasHinglish && allWords.some((w) => hinglishProbe.has(w))) {
        hasHinglish = true;
      }
    }

    const hasQuestion = isMedia || isDeleted ? false : hasQuestionSignal(text, allWords);
    const { apologyHits, affectionHits, conflictHits } =
      isMedia || isDeleted
        ? { apologyHits: 0, affectionHits: 0, conflictHits: 0 }
        : countLexiconHits(text);

    messages.push({
      id: messages.length + 1,
      timestampMs: ts.timestampMs,
      isoDate: ts.isoDate,
      isoMonth: ts.isoMonth,
      timeLabel: ts.timeLabel,
      sender: entry.sender,
      text,
      isMedia,
      isDeleted,
      wordCount,
      emojis,
      urlCount,
      hasQuestion,
      apologyHits,
      affectionHits,
      conflictHits,
    });
  }

  // Sort chronologically if exported blocks are slightly out of order
  messages.sort((a, b) => a.timestampMs - b.timestampMs);
  for (let i = 0; i < messages.length; i++) {
    messages[i].id = i + 1;
  }

  const detectedLanguages: Array<'en' | 'hi_devanagari' | 'hinglish'> = [];
  if (hasEnglish) detectedLanguages.push('en');
  if (hasDevanagari) detectedLanguages.push('hi_devanagari');
  if (hasHinglish) detectedLanguages.push('hinglish');

  onProgress?.(100);

  return {
    messages,
    stats: {
      totalRawLines,
      parsedMessageCount: messages.length,
      systemNoticesSkipped,
      mediaCount,
      deletedCount,
      detectedFormat,
      dateOrder,
      detectedLanguages,
    },
  };
}
