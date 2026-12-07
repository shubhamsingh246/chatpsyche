import { useEffect, useState } from 'react';
import { Coffee } from 'lucide-react';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { AskAiView, type AskAiMessageItem } from './components/AskAiView';
import { Navbar, type AppTab } from './components/Navbar';
import { PasscodeModal } from './components/PasscodeModal';
import { PsychReportView } from './components/PsychReportView';
import { UploadScreen } from './components/UploadScreen';
import {
  checkAccessGateStatus,
  getStoredAccessCode,
  setStoredAccessCode,
} from './lib/apiClient';
import { DEMO_GROUP_CHAT, DEMO_ONE_ON_ONE_CHAT } from './lib/demoChats';
import { DEMO_GROUP_SOURCE_NAME, DEMO_ONE_ON_ONE_SOURCE_NAME } from './lib/demoReports';
import { chatWorkerClient } from './lib/workerClient';
import type {
  AnalysisTone,
  ProcessedChatState,
  RelationshipContext,
  WorkerProgressStage,
} from './types/chat';

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('upload');
  const [chatState, setChatState] = useState<ProcessedChatState | null>(null);

  const [isProcessing, setIsProcessing] = useState(false);
  const [progressStage, setProgressStage] = useState<WorkerProgressStage | null>(null);
  const [progressPct, setProgressPct] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Psychological report & Q&A state
  const [anonymize, setAnonymize] = useState(true);
  const [relationshipContext, setRelationshipContext] =
    useState<RelationshipContext>('Situationship / Complicated');
  const [tone, setTone] = useState<AnalysisTone>('balanced');
  const [reportMarkdown, setReportMarkdown] = useState('');
  const [qaMessages, setQaMessages] = useState<AskAiMessageItem[]>([]);

  // Optional Passcode Gate state
  const [passcodeRequired, setPasscodeRequired] = useState(false);
  const [passcodeUnlocked, setPasscodeUnlocked] = useState(true);
  const [passcodeModalOpen, setPasscodeModalOpen] = useState(false);

  useEffect(() => {
    void checkAccessGateStatus()
      .then((status) => {
        setPasscodeRequired(status.passcodeRequired);
        setPasscodeUnlocked(status.unlocked);
      })
      .catch(() => {
        // Ignore transient offline probe errors
      });
  }, []);

  const handleChatLoaded = (processed: ProcessedChatState, defaultCtx?: RelationshipContext) => {
    setChatState(processed);
    setReportMarkdown('');
    setQaMessages([]);
    if (defaultCtx) {
      setRelationshipContext(defaultCtx);
    } else if (processed.telemetry.mode === 'group') {
      setRelationshipContext('Friend Circle');
    } else {
      setRelationshipContext('Romantic / Dating');
    }
    setActiveTab('analytics');
  };

  const handleUploadFile = async (file: File) => {
    setIsProcessing(true);
    setUploadError(null);
    setProgressStage('extracting');
    setProgressPct(2);

    try {
      const result = await chatWorkerClient.processFile(file, (stage, pct) => {
        setProgressStage(stage);
        setProgressPct(pct);
      });
      handleChatLoaded(result);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Failed to process uploaded chat file.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleLoadDemoOneOnOne = async () => {
    setIsProcessing(true);
    setUploadError(null);
    setProgressStage('parsing');
    setProgressPct(10);

    try {
      const result = await chatWorkerClient.processRawText(
        DEMO_ONE_ON_ONE_CHAT,
        DEMO_ONE_ON_ONE_SOURCE_NAME,
        (stage, pct) => {
          setProgressStage(stage);
          setProgressPct(pct);
        }
      );
      handleChatLoaded(result, 'Situationship / Complicated');
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Failed to load demo 1-on-1 chat.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleLoadDemoGroup = async () => {
    setIsProcessing(true);
    setUploadError(null);
    setProgressStage('parsing');
    setProgressPct(10);

    try {
      const result = await chatWorkerClient.processRawText(
        DEMO_GROUP_CHAT,
        DEMO_GROUP_SOURCE_NAME,
        (stage, pct) => {
          setProgressStage(stage);
          setProgressPct(pct);
        }
      );
      handleChatLoaded(result, 'Friend Circle');
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Failed to load demo group chat.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUnlockPasscode = async (code: string): Promise<boolean> => {
    const status = await checkAccessGateStatus(code);
    if (status.unlocked) {
      setStoredAccessCode(code);
      setPasscodeUnlocked(true);
      setPasscodeRequired(status.passcodeRequired);
      return true;
    }
    return false;
  };

  return (
    <div className="paper-canvas relative min-h-screen overflow-x-clip text-[#161614]">
      <div
        aria-hidden="true"
        className="paper-grain pointer-events-none fixed inset-0 z-0 opacity-[0.04]"
      />
      <div className="relative z-10 flex min-h-screen min-w-0 flex-col">
        <Navbar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        hasChat={Boolean(chatState)}
        chatMode={chatState?.telemetry.mode}
        sourceName={chatState?.sourceName}
        messageCount={chatState?.messagesCount}
        passcodeRequired={passcodeRequired}
        passcodeUnlocked={passcodeUnlocked}
        onOpenPasscodeModal={() => setPasscodeModalOpen(true)}
      />

      <main className="mx-auto w-full max-w-6xl min-w-0 flex-1 pb-10 sm:border-x sm:border-[#DCD8CC]/80">
        {activeTab === 'upload' && (
          <UploadScreen
            isProcessing={isProcessing}
            progressStage={progressStage}
            progressPct={progressPct}
            error={uploadError}
            currentChat={chatState}
            onUploadFile={handleUploadFile}
            onLoadDemoOneOnOne={handleLoadDemoOneOnOne}
            onLoadDemoGroup={handleLoadDemoGroup}
            onGoToAnalytics={() => setActiveTab('analytics')}
          />
        )}

        {activeTab === 'analytics' && chatState && (
          <AnalyticsDashboard
            telemetry={chatState.telemetry}
            parseStats={chatState.parseStats}
          />
        )}

        {activeTab === 'report' && chatState && (
          <PsychReportView
            chat={chatState}
            anonymize={anonymize}
            onToggleAnonymize={setAnonymize}
            relationshipContext={relationshipContext}
            onChangeContext={setRelationshipContext}
            tone={tone}
            onChangeTone={setTone}
            reportMarkdown={reportMarkdown}
            onReportChange={setReportMarkdown}
            onRequirePasscode={() => {
              setPasscodeRequired(true);
              setPasscodeUnlocked(false);
              setPasscodeModalOpen(true);
            }}
          />
        )}

        {activeTab === 'ask' && chatState && (
          <AskAiView
            chat={chatState}
            anonymize={anonymize}
            onToggleAnonymize={setAnonymize}
            relationshipContext={relationshipContext}
            messages={qaMessages}
            onMessagesChange={setQaMessages}
            onRequirePasscode={() => {
              setPasscodeRequired(true);
              setPasscodeUnlocked(false);
              setPasscodeModalOpen(true);
            }}
          />
        )}
      </main>

      <footer className="no-print sticky bottom-0 z-40 border-t border-[#DCD8CC] bg-[#F3F1EC]/92 shadow-[0_-4px_16px_-10px_rgba(22,22,20,0.08)] backdrop-blur-md">
        <div className="relative mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:border-x sm:border-[#DCD8CC]/80 sm:px-6 sm:py-3">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-[5px] -left-[5px] hidden font-mono text-[10px] leading-none text-[#A59F8F] select-none sm:block"
          >
            +
          </span>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-[5px] -right-[5px] hidden font-mono text-[10px] leading-none text-[#A59F8F] select-none sm:block"
          >
            +
          </span>
          <p className="text-xs leading-snug text-[#525049]">
            <span className="hidden sm:inline">
              Built solo with care to keep your story private. If it helped you today, support my work.
            </span>
            <span className="sm:hidden">
              Kept your story private. Helped you today?
            </span>
          </p>
          <a
            href="https://buymeatea.in/shubhamsingh246"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#C6C1B3] bg-gradient-to-b from-[#FFFFFF] to-[#F3EFE4] px-3 py-1.5 text-xs font-semibold text-[#161614] shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_3px_0_#B3AD9E,0_6px_12px_-3px_rgba(22,22,20,0.16)] transition duration-150 hover:-translate-y-0.5 hover:border-[#175943] hover:text-[#114433] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_4px_0_#175943,0_8px_14px_-4px_rgba(23,89,67,0.22)] active:translate-y-px active:shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_1px_0_#B3AD9E]"
          >
            <Coffee className="h-3.5 w-3.5 text-[#B45309]" />
            Buy me a Tea ❤️
          </a>
        </div>
      </footer>

      <PasscodeModal
        isOpen={passcodeModalOpen}
        onClose={() => setPasscodeModalOpen(false)}
        onUnlock={handleUnlockPasscode}
        initialCode={getStoredAccessCode()}
      />
      </div>
    </div>
  );
}

export default App;
