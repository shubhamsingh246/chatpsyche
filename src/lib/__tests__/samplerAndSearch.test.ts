import { describe, expect, it } from 'vitest';
import { computeChatTelemetry } from '../analytics';
import { DEMO_ONE_ON_ONE_CHAT } from '../demoChats';
import { buildStratifiedSampleBundle } from '../sampler';
import { buildSearchIndex, retrieveRelevantContexts } from '../search';
import { parseWhatsAppChat } from '../whatsappParser';

describe('sampler and local search retriever', () => {
  it('builds a deduplicated stratified evidence bundle well below 180 KB', () => {
    const parsed = parseWhatsAppChat(DEMO_ONE_ON_ONE_CHAT);
    const telemetry = computeChatTelemetry(parsed.messages, parsed.stats);
    const bundle = buildStratifiedSampleBundle(parsed.messages, telemetry);

    expect(bundle.excerpts.length).toBeGreaterThan(20);
    expect(bundle.estimatedBytes).toBeLessThan(165 * 1024);
    expect(bundle.bucketCounts.baseline_opening).toBeGreaterThan(0);
    expect(bundle.bucketCounts.recent_messages).toBeGreaterThan(0);
    expect(bundle.bucketCounts.conflict_cluster).toBeGreaterThan(0);
  });

  it('retrieves relevant messages by TF-IDF keyword, participant name, and month', () => {
    const parsed = parseWhatsAppChat(DEMO_ONE_ON_ONE_CHAT);
    const index = buildSearchIndex(parsed.messages);

    const marchFight = retrieveRelevantContexts(
      'What happened in March when Meera got angry?',
      parsed.messages,
      index,
      90
    );
    expect(marchFight.length).toBeGreaterThan(0);
    expect(marchFight.length).toBeLessThanOrEqual(90);
    expect(marchFight.some((m) => m.timeLabel.startsWith('2026-03'))).toBe(true);
    expect(marchFight.some((m) => /chup|bakwas|guilt/i.test(m.text))).toBe(true);

    const fullChatContext = retrieveRelevantContexts(
      'Give me full picture of the relationship',
      parsed.messages,
      index,
      180
    );
    expect(fullChatContext.length).toBe(parsed.messages.length);
  });
});
