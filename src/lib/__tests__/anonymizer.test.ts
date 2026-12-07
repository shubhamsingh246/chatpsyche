import { describe, expect, it } from 'vitest';
import { computeChatTelemetry } from '../analytics';
import {
  anonymizeExcerpts,
  anonymizeTelemetry,
  anonymizeText,
  createAnonymizationMapping,
  deanonymizeText,
} from '../anonymizer';
import { buildStratifiedSampleBundle } from '../sampler';
import { parseWhatsAppChat } from '../whatsappParser';

describe('anonymizer', () => {
  it('deterministically masks names, phone numbers, and emails and restores aliases locally', () => {
    const raw = `10/03/26, 8:00 pm - Aarav Sharma: Call me on +91 98765 43210 or email aarav@example.com
10/03/26, 8:05 pm - Meera Joshi: Got it Aarav! My backup is 9123456789`;

    const parsed = parseWhatsAppChat(raw);
    const telemetry = computeChatTelemetry(parsed.messages, parsed.stats);
    const bundle = buildStratifiedSampleBundle(parsed.messages, telemetry);
    const mapping = createAnonymizationMapping(
      telemetry.participants.map((p) => p.name),
      true
    );

    const anonText = anonymizeText(
      'Aarav Sharma called Meera Joshi at +91 98765 43210 and aarav@example.com',
      mapping
    );
    expect(anonText).not.toContain('Aarav');
    expect(anonText).not.toContain('Meera');
    expect(anonText).not.toContain('98765');
    expect(anonText).not.toContain('aarav@example.com');
    expect(anonText).toContain('[PHONE]');
    expect(anonText).toContain('[EMAIL]');

    const anonTelemetry = anonymizeTelemetry(telemetry, mapping);
    expect(anonTelemetry.participants.map((p) => p.name)).toEqual(['Person A', 'Person B']);
    expect(JSON.stringify(anonTelemetry.monthlyTrends)).not.toContain('Aarav');
    expect(JSON.stringify(anonTelemetry.monthlyTrends)).not.toContain('Meera');

    const anonExcerpts = anonymizeExcerpts(bundle.excerpts, mapping);
    expect(JSON.stringify(anonExcerpts)).not.toContain('Aarav');
    expect(JSON.stringify(anonExcerpts)).not.toContain('Meera');

    const restored = deanonymizeText(
      'Person A initiates more often while Person B replies slowly.',
      mapping
    );
    expect(restored).toContain('Aarav Sharma');
    expect(restored).toContain('Meera Joshi');
  });
});
