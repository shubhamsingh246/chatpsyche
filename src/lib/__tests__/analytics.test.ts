import { describe, expect, it } from 'vitest';
import { collectSignalMessagesForSender, computeChatTelemetry } from '../analytics';
import { DEMO_GROUP_CHAT, DEMO_ONE_ON_ONE_CHAT } from '../demoChats';
import { buildStratifiedSampleBundle } from '../sampler';
import { buildSearchIndex, retrieveRelevantContexts } from '../search';
import { parseWhatsAppChat } from '../whatsappParser';

describe('analytics engine', () => {
  it('computes 1-on-1 effort, bursts, reply latency excluding >12h gaps, and silence gaps accurately', () => {
    const raw = `01/02/26, 10:00 am - Aarav: Hey! Kaise ho?
01/02/26, 10:10 am - Meera: Good! Thank you for asking
01/02/26, 10:12 am - Aarav: Awesome
01/02/26, 10:13 am - Aarav: Suno ek kaam tha
01/02/26, 10:14 am - Aarav: Free ho shaam ko?
01/02/26, 10:44 am - Meera: Sorry busy hu aaj
03/02/26, 9:00 am - Aarav: Hey! Back after a break`;

    const parsed = parseWhatsAppChat(raw);
    const telemetry = computeChatTelemetry(parsed.messages, parsed.stats);

    expect(telemetry.mode).toBe('one_on_one');
    expect(telemetry.overview.totalMessages).toBe(7);
    expect(telemetry.overview.totalInitiations).toBe(1); // >6h gap from Feb 1 10:44 to Feb 3 09:00

    const aarav = telemetry.participants.find((p) => p.name === 'Aarav')!;
    const meera = telemetry.participants.find((p) => p.name === 'Meera')!;

    expect(aarav.burstCount).toBe(1);
    expect(aarav.maxBurstLength).toBe(3);
    expect(aarav.initiationCount).toBe(1);

    // Aarav reply latency: 10:10 -> 10:12 = 2m; Feb 3 46h gap (>12h) is excluded!
    expect(aarav.medianReplyMinutes).toBe(2);
    // Meera reply latencies: 10m and 30m -> median 20m, avg 20m; overall avg (10+2+30)/3 = 14m
    expect(meera.medianReplyMinutes).toBe(20);
    expect(meera.conversationKillerCount).toBe(1);
    expect(telemetry.monthlyTrends[0].medianReplyMinutes).toBe(10);
    expect(telemetry.monthlyTrends[0].avgReplyMinutes).toBe(14);
    expect(telemetry.monthlyTrends[0].perSenderAvgReplyMinutes?.Meera).toBe(20);

    const meeraApologies = collectSignalMessagesForSender(parsed.messages, 'Meera', 'apology');
    expect(meeraApologies).toHaveLength(1);
    expect(meeraApologies[0].text).toContain('Sorry');
    expect(meeraApologies[0].matchedPhrases.some((w) => w.toLowerCase() === 'sorry')).toBe(true);

    expect(telemetry.longestSilences[0].lastSender).toBe('Meera');
    expect(telemetry.longestSilences[0].brokenBy).toBe('Aarav');
  });

  it('detects Group Chat Mode, Silent Lurkers, Archetypes, and Pairwise Reply Affinity for demo chats', () => {
    const parsedGroup = parseWhatsAppChat(DEMO_GROUP_CHAT);
    const groupTelemetry = computeChatTelemetry(parsedGroup.messages, parsedGroup.stats);

    expect(groupTelemetry.mode).toBe('group');
    expect(groupTelemetry.overview.participantCount).toBe(5);
    expect(groupTelemetry.groupExtras).toBeDefined();

    const archetypes = groupTelemetry.groupExtras!.archetypes;
    const lurkerArch = archetypes.find((a) => a.id === 'silent_lurker')!;
    expect(lurkerArch.members.some((m) => m.name === 'Dev')).toBe(true);

    const matrix = groupTelemetry.groupExtras!.pairwiseAffinity;
    expect(matrix.topPairs.length).toBeGreaterThan(0);

    const parsedOneOnOne = parseWhatsAppChat(DEMO_ONE_ON_ONE_CHAT);
    const oneTelemetry = computeChatTelemetry(
      parsedOneOnOne.messages,
      parsedOneOnOne.stats
    );
    expect(oneTelemetry.mode).toBe('one_on_one');
    expect(oneTelemetry.monthlyTrends.length).toBeGreaterThanOrEqual(4);
    expect(oneTelemetry.longestSilences.length).toBe(5);
  });

  it('handles 100,000 messages cleanly across parse, telemetry, search index, and stratified sampling', () => {
    const lines: string[] = [];
    for (let i = 0; i < 100_000; i++) {
      const day = String((i % 28) + 1).padStart(2, '0');
      const month = String(((Math.floor(i / 28) % 6) + 1)).padStart(2, '0');
      const hour = String((i * 7) % 24).padStart(2, '0');
      const min = String(i % 60).padStart(2, '0');
      const sender = i % 2 === 0 ? 'Aarav' : 'Meera';
      const body =
        i % 500 === 0
          ? 'Sorry yaar bakwas mat kar please?'
          : `Message number ${i} sab theek hai ${i % 3 === 0 ? '😂' : ''}`;
      lines.push(`${day}/${month}/26, ${hour}:${min} - ${sender}: ${body}`);
    }

    const raw100k = lines.join('\n');
    const parsed = parseWhatsAppChat(raw100k);
    expect(parsed.messages).toHaveLength(100_000);

    const telemetry = computeChatTelemetry(parsed.messages, parsed.stats);
    expect(telemetry.overview.totalMessages).toBe(100_000);

    const index = buildSearchIndex(parsed.messages);
    const results = retrieveRelevantContexts('bakwas sorry', parsed.messages, index, 90);
    expect(results.length).toBeLessThanOrEqual(90);
    expect(results.length).toBeGreaterThan(0);

    const bundle = buildStratifiedSampleBundle(parsed.messages, telemetry);
    expect(bundle.estimatedBytes).toBeLessThan(180 * 1024);
  }, 20000);
});
