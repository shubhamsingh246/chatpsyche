import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { extractChatTextFromBuffer, parseWhatsAppChat } from '../whatsappParser';

describe('whatsappParser', () => {
  it('parses Android 12h & 24h formats with slash/dash dates, invisible markers, and multiline messages', () => {
    const sample = `\ufeff\u200e14/02/2026, 9:05\u202fpm - Messages and calls are end-to-end encrypted. No one outside of this chat, not even WhatsApp, can read or listen to them.
14/02/2026, 9:06\u202fpm - Aarav: Hey Meera!
How was your day?
14-02-2026, 21:10 - Meera: Good yaar! Just tired 😊
14/02/26, 21:12 - Aarav: <Media omitted>
14/02/26, 21:15 - Meera: \u200eThis message was deleted
14/02/26, 21:16 - Aarav changed the group description`;

    const result = parseWhatsAppChat(sample);
    expect(result.stats.detectedFormat).toBe('android');
    expect(result.stats.dateOrder).toBe('DMY');
    expect(result.stats.systemNoticesSkipped).toBe(2);
    expect(result.stats.mediaCount).toBe(1);
    expect(result.stats.deletedCount).toBe(1);
    expect(result.messages).toHaveLength(4);

    expect(result.messages[0].sender).toBe('Aarav');
    expect(result.messages[0].text).toBe('Hey Meera!\nHow was your day?');
    expect(result.messages[0].timeLabel).toBe('2026-02-14 21:06');

    expect(result.messages[1].emojis).toEqual(['😊']);
    expect(result.messages[2].isMedia).toBe(true);
    expect(result.messages[3].isDeleted).toBe(true);
  });

  it('parses iOS bracketed timestamps with seconds and preserves Devanagari Hindi & Hinglish', () => {
    const iosChat = `[22/03/26, 10:15:42 AM] Riya: \u200eMessages and calls are end-to-end encrypted.
[22/03/26, 10:16:05 AM] Riya: नमस्ते! क्या कर रहे हो आज? 🙏
[22/03/26, 10:18:19 AM] Kabir: Bas kaam chal raha hai yaar, माफ़ करना late reply के लिए 😅`;

    const result = parseWhatsAppChat(iosChat);
    expect(result.stats.detectedFormat).toBe('ios');
    expect(result.stats.detectedLanguages).toContain('hi_devanagari');
    expect(result.stats.detectedLanguages).toContain('hinglish');
    expect(result.messages).toHaveLength(2);

    expect(result.messages[0].text).toContain('नमस्ते');
    expect(result.messages[0].hasQuestion).toBe(true);
    expect(result.messages[0].emojis).toEqual(['🙏']);

    expect(result.messages[1].apologyHits).toBeGreaterThanOrEqual(1);
    expect(result.messages[1].wordCount).toBeGreaterThan(5);
  });

  it('extracts _chat.txt cleanly from a WhatsApp .zip archive', async () => {
    const zip = new JSZip();
    zip.file('IMG-001.jpg', 'binary-placeholder');
    zip.file(
      '_chat.txt',
      '[01/05/26, 08:30:00 AM] Priya: Good morning!\n[01/05/26, 08:31:00 AM] Dev: Morning!'
    );

    const uint8 = await zip.generateAsync({ type: 'uint8array' });
    const ab = uint8.buffer.slice(
      uint8.byteOffset,
      uint8.byteOffset + uint8.byteLength
    ) as ArrayBuffer;

    const extracted = await extractChatTextFromBuffer(ab, 'WhatsApp Chat.zip');
    expect(extracted.extractedFileName).toBe('_chat.txt');
    const parsed = parseWhatsAppChat(extracted.text);
    expect(parsed.messages).toHaveLength(2);
    expect(parsed.messages[0].sender).toBe('Priya');
  });
});
