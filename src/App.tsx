import { useEffect, useState } from 'react';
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
        'Demo_1on1_Hinglish.txt',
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
        'Demo_Group_Hinglish.txt',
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
    <div className="min-h-screen bg-[#070a11] text-slate-100">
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

      <main className="pb-16">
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

      <PasscodeModal
        isOpen={passcodeModalOpen}
        onClose={() => setPasscodeModalOpen(false)}
        onUnlock={handleUnlockPasscode}
        initialCode={getStoredAccessCode()}
      />
    </div>
  );
}

export default App;
