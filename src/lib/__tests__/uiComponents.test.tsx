// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AnalyticsDashboard } from '../../components/AnalyticsDashboard';
import { AskAiView } from '../../components/AskAiView';
import { PsychReportView } from '../../components/PsychReportView';
import { UploadScreen } from '../../components/UploadScreen';
import { computeChatTelemetry } from '../analytics';
import { prepareAnalyzePayload } from '../apiClient';
import { DEMO_GROUP_CHAT, DEMO_ONE_ON_ONE_CHAT } from '../demoChats';
import {
  DEMO_GROUP_SOURCE_NAME,
  DEMO_ONE_ON_ONE_SOURCE_NAME,
  getStaticDemoReport,
} from '../demoReports';
import { buildStratifiedSampleBundle } from '../sampler';
import { parseWhatsAppChat } from '../whatsappParser';
import type { ProcessedChatState } from '../../types/chat';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

afterEach(() => {
  cleanup();
});

function buildProcessedDemo(raw: string, name: string): ProcessedChatState {
  const parsed = parseWhatsAppChat(raw);
  const telemetry = computeChatTelemetry(parsed.messages, parsed.stats);
  const sampledBundle = buildStratifiedSampleBundle(parsed.messages, telemetry);
  return {
    sourceName: name,
    parseStats: parsed.stats,
    telemetry,
    messagesCount: parsed.messages.length,
    sampledBundle,
    loadedAt: Date.now(),
  };
}

describe('UI Components integration', () => {
  it('renders UploadScreen with both instant Hinglish demo buttons', () => {
    const onOne = vi.fn();
    const onGroup = vi.fn();

    render(
      <UploadScreen
        isProcessing={false}
        progressStage={null}
        progressPct={0}
        error={null}
        currentChat={null}
        onUploadFile={vi.fn()}
        onLoadDemoOneOnOne={onOne}
        onLoadDemoGroup={onGroup}
        onGoToAnalytics={vi.fn()}
      />
    );

    const btn1 = screen.getByRole('button', { name: /1-on-1 Demo/i });
    const btn2 = screen.getByRole('button', { name: /Group Demo/i });

    fireEvent.click(btn1);
    fireEvent.click(btn2);

    expect(onOne).toHaveBeenCalledTimes(1);
    expect(onGroup).toHaveBeenCalledTimes(1);
  });

  it('renders 1-on-1 and Group AnalyticsDashboard widgets including Archetypes and Pairwise Matrix', () => {
    const oneChat = buildProcessedDemo(DEMO_ONE_ON_ONE_CHAT, 'Demo_1on1.txt');
    const { unmount } = render(
      <AnalyticsDashboard telemetry={oneChat.telemetry} parseStats={oneChat.parseStats} />
    );

    expect(screen.getByText(/1-on-1 Mode/i)).toBeTruthy();
    expect(screen.getByText(/Monthly Volume & Reply Latency/i)).toBeTruthy();
    expect(screen.getByText(/Month-wise Average Reply Time/i)).toBeTruthy();
    expect(screen.getByText(/Top 5 Longest Silence Gaps/i)).toBeTruthy();
    expect(screen.getByText(/7×24 Day-of-Week × Hour Activity Heatmap/i)).toBeTruthy();
    unmount();

    const groupChat = buildProcessedDemo(DEMO_GROUP_CHAT, 'Demo_Group.txt');
    render(
      <AnalyticsDashboard telemetry={groupChat.telemetry} parseStats={groupChat.parseStats} />
    );

    expect(screen.getByText(/Group Chat Mode/i)).toBeTruthy();
    expect(screen.getByText(/Group Archetypes/i)).toBeTruthy();
    expect(screen.getByText(/Pairwise Reply Affinity Matrix/i)).toBeTruthy();
    expect(screen.getByText(/Silent Lurkers/i)).toBeTruthy();
  });

  it('anonymizes outbound PsychReportView payload by default and toggles real names', () => {
    const oneChat = buildProcessedDemo(DEMO_ONE_ON_ONE_CHAT, 'Demo_1on1.txt');
    const onToggle = vi.fn();

    render(
      <PsychReportView
        chat={oneChat}
        anonymize={true}
        onToggleAnonymize={onToggle}
        relationshipContext="Situationship / Complicated"
        onChangeContext={vi.fn()}
        tone="balanced"
        onChangeTone={vi.fn()}
        reportMarkdown="## 1. Executive Verdict"
        onReportChange={vi.fn()}
        onRequirePasscode={vi.fn()}
      />
    );

    expect(screen.getByText(/Aarav → Person A/)).toBeTruthy();
    expect(screen.getByText(/Meera → Person B/)).toBeTruthy();
    const ctxSelect = screen.getByLabelText(/Context/i) as HTMLSelectElement;
    expect(ctxSelect.options.length).toBeGreaterThanOrEqual(5);
    expect(ctxSelect.options.length).toBeLessThanOrEqual(7);
    expect(screen.getByRole('button', { name: /Download Markdown/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Print \/ Save PDF/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Inspect Payload/i })).toBeNull();

    const prepared = prepareAnalyzePayload(oneChat, 'Situationship / Complicated', 'balanced', true);
    const serialized = JSON.stringify(prepared.payload);
    expect(serialized).toContain('Person A');
    expect(serialized).not.toContain('Aarav');
  });

  it('renders mode-specific AskAiView starter chips for 1-on-1 and Group chats', () => {
    const oneChat = buildProcessedDemo(DEMO_ONE_ON_ONE_CHAT, 'Demo_1on1.txt');
    const { unmount } = render(
      <AskAiView
        chat={oneChat}
        anonymize={true}
        onToggleAnonymize={vi.fn()}
        relationshipContext="Situationship / Complicated"
        messages={[]}
        onMessagesChange={vi.fn()}
        onRequirePasscode={vi.fn()}
      />
    );
    expect(screen.getByText(/Who takes more effort and who is toxic\?/i)).toBeTruthy();
    const oneStarterButtons = screen
      .getAllByRole('button')
      .filter((btn) => btn.textContent?.trim().endsWith('?'));
    expect(oneStarterButtons.length).toBeGreaterThanOrEqual(10);
    unmount();

    const groupChat = buildProcessedDemo(DEMO_GROUP_CHAT, 'Demo_Group.txt');
    render(
      <AskAiView
        chat={groupChat}
        anonymize={true}
        onToggleAnonymize={vi.fn()}
        relationshipContext="Friend Circle"
        messages={[]}
        onMessagesChange={vi.fn()}
        onRequirePasscode={vi.fn()}
      />
    );
    expect(screen.getByText(/Who secretly dislikes whom in this group\?/i)).toBeTruthy();
    const groupStarterButtons = screen
      .getAllByRole('button')
      .filter((btn) => btn.textContent?.trim().endsWith('?'));
    expect(groupStarterButtons.length).toBeGreaterThanOrEqual(10);
  });

  it('serves static cached demo reports without network calls and wraps mobile Ask AI quotes/tables safely', async () => {
    expect(
      getStaticDemoReport(DEMO_ONE_ON_ONE_SOURCE_NAME, 'balanced', 'Situationship / Complicated')
    ).toContain('Bond Health Score: 52 / 100');
    expect(
      getStaticDemoReport(DEMO_ONE_ON_ONE_SOURCE_NAME, 'brutal', 'Situationship / Complicated')
    ).toContain('Bond Health Score: 44 / 100');
    expect(getStaticDemoReport(DEMO_GROUP_SOURCE_NAME, 'balanced', 'Friend Circle')).toContain(
      'Group Health Score: 76 / 100'
    );
    expect(getStaticDemoReport(DEMO_GROUP_SOURCE_NAME, 'brutal', 'Friend Circle')).toContain(
      'Group Health Score: 67 / 100'
    );
    expect(getStaticDemoReport('RealUserChat.txt', 'balanced', 'Romantic / Dating')).toBeNull();

    const oneChat = buildProcessedDemo(DEMO_ONE_ON_ONE_CHAT, DEMO_ONE_ON_ONE_SOURCE_NAME);
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const onReportChange = vi.fn();

    render(
      <PsychReportView
        chat={oneChat}
        anonymize={true}
        onToggleAnonymize={vi.fn()}
        relationshipContext="Situationship / Complicated"
        onChangeContext={vi.fn()}
        tone="balanced"
        onChangeTone={vi.fn()}
        reportMarkdown=""
        onReportChange={onReportChange}
        onRequirePasscode={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Generate Report/i }));
    await vi.waitFor(() => {
      const lastCall = onReportChange.mock.calls.at(-1)?.[0] as string | undefined;
      expect(lastCall).toContain('Suggested Boundary Prompts');
    });
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();

    const { container } = render(
      <AskAiView
        chat={oneChat}
        anonymize={true}
        onToggleAnonymize={vi.fn()}
        relationshipContext="Situationship / Complicated"
        messages={[
          {
            id: 'u_1',
            role: 'user',
            content: 'Show breakdown',
          },
          {
            id: 'a_1',
            role: 'assistant',
            content:
              'Quote: `[2026-03-08 18:10] Meera: "Chup kar yaar"`\n\n| Metric | Aarav | Meera |\n| --- | --- | --- |\n| Initiations | 31 | 12 |',
          },
        ]}
        onMessagesChange={vi.fn()}
        onRequirePasscode={vi.fn()}
      />
    );
    expect(container.querySelector('.overflow-x-auto table')).toBeTruthy();
  });
});
