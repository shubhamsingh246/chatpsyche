import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  CheckCircle2,
  FileArchive,
  FileText,
  Lock,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  Users,
  HeartHandshake,
  AlertCircle,
} from 'lucide-react';
import type { ProcessedChatState, WorkerProgressStage } from '../types/chat';

interface UploadScreenProps {
  isProcessing: boolean;
  progressStage: WorkerProgressStage | null;
  progressPct: number;
  error: string | null;
  currentChat: ProcessedChatState | null;
  onUploadFile: (file: File) => void;
  onLoadDemoOneOnOne: () => void;
  onLoadDemoGroup: () => void;
  onGoToAnalytics: () => void;
}

const STAGE_LABELS: Record<WorkerProgressStage, string> = {
  extracting: 'Extracting .zip archive locally...',
  parsing: 'Parsing messages, Devanagari & Hinglish tokens...',
  analyzing: 'Computing behavioral metrics & silence gaps...',
  indexing: 'Building local TF-IDF search index...',
  sampling: 'Selecting stratified psychological evidence...',
  done: 'Complete!',
};

export function UploadScreen({
  isProcessing,
  progressStage,
  progressPct,
  error,
  currentChat,
  onUploadFile,
  onLoadDemoOneOnOne,
  onLoadDemoGroup,
  onGoToAnalytics,
}: UploadScreenProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.txt') && !lower.endsWith('.zip')) {
      return;
    }
    onUploadFile(file);
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  const onInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    handleFiles(e.target.files);
    e.target.value = '';
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-800/80 bg-gradient-to-br from-slate-900 via-slate-900/95 to-emerald-950/30 p-6 sm:p-10">
        <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-violet-500/10 blur-3xl" />

        <div className="relative z-10 max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300 ring-1 ring-emerald-500/25">
            <Lock className="h-3.5 w-3.5" />
            Privacy-First Browser Engine • Zero Chat Storage
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Decode the real psychology behind your WhatsApp chats.
          </h1>
          <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
            Upload any WhatsApp <code className="rounded bg-slate-800 px-1.5 py-0.5 text-emerald-300">.txt</code> or{' '}
            <code className="rounded bg-slate-800 px-1.5 py-0.5 text-emerald-300">.zip</code> export
            (English, Hindi Devanagari, or Hinglish). All parsing, search indexing, statistics,
            and name anonymization run <strong>100% locally in your browser</strong> via a
            Web Worker—your raw chat never hits a database.
          </p>
        </div>

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={onDrop}
          onClick={() => !isProcessing && inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !isProcessing) {
              inputRef.current?.click();
            }
          }}
          className={`relative z-10 mt-8 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition ${
            isDragging
              ? 'border-emerald-400 bg-emerald-500/10'
              : 'border-slate-700 bg-slate-950/60 hover:border-emerald-500/50 hover:bg-slate-900/80'
          } ${isProcessing ? 'pointer-events-none opacity-80' : ''}`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".txt,.zip"
            onChange={onInputChange}
            className="hidden"
          />

          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
            <UploadCloud className="h-7 w-7" />
          </div>

          <p className="mt-4 text-base font-semibold text-white">
            Drop your WhatsApp export here, or click to browse
          </p>
          <p className="mt-1.5 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1">
              <FileText className="h-3.5 w-3.5 text-slate-300" />
              WhatsApp .txt
            </span>
            <span>•</span>
            <span className="inline-flex items-center gap-1">
              <FileArchive className="h-3.5 w-3.5 text-slate-300" />
              WhatsApp .zip (auto-extracted)
            </span>
            <span>•</span>
            <span>Handles 100k+ messages smoothly</span>
          </p>

          {isProcessing && progressStage && (
            <div className="mt-6 w-full max-w-md space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-emerald-300">
                <span>{STAGE_LABELS[progressStage]}</span>
                <span>{progressPct}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="relative z-10 mt-4 flex items-start gap-2.5 rounded-xl bg-rose-500/10 px-4 py-3 text-sm text-rose-300 ring-1 ring-rose-500/30">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {currentChat && !isProcessing && (
          <div className="relative z-10 mt-5 flex flex-col items-start justify-between gap-3 rounded-2xl bg-emerald-500/10 p-4 ring-1 ring-emerald-500/30 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
              <div className="text-sm">
                <p className="font-semibold text-white">
                  Loaded: {currentChat.sourceName}
                </p>
                <p className="text-xs text-emerald-200/80">
                  {currentChat.messagesCount.toLocaleString()} messages •{' '}
                  {currentChat.telemetry.overview.participantCount} participants (
                  {currentChat.telemetry.mode === 'group' ? 'Group Mode' : '1-on-1 Mode'}) •{' '}
                  {currentChat.telemetry.overview.startDate} to{' '}
                  {currentChat.telemetry.overview.endDate}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onGoToAnalytics}
              className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
            >
              Open Data Analytics →
            </button>
          </div>
        )}

        {/* Instant Demo Section */}
        <div className="relative z-10 mt-8 border-t border-slate-800/80 pt-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                <Sparkles className="h-4 w-4 text-amber-400" />
                Try Instant Hinglish Demos (No Upload Needed)
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Test both 1-on-1 situationship dynamics and 5-person group cliques right away.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={isProcessing}
                onClick={onLoadDemoOneOnOne}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-100 ring-1 ring-slate-700 transition hover:bg-slate-700/80 hover:ring-emerald-500/40 disabled:opacity-50"
              >
                <HeartHandshake className="h-4 w-4 text-rose-400" />
                Load Demo 1-on-1 Chat (Hinglish)
              </button>
              <button
                type="button"
                disabled={isProcessing}
                onClick={onLoadDemoGroup}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-100 ring-1 ring-slate-700 transition hover:bg-slate-700/80 hover:ring-violet-500/40 disabled:opacity-50"
              >
                <Users className="h-4 w-4 text-violet-400" />
                Load Demo Group Chat (Hinglish)
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Instructions & Privacy Cards */}
      <section className="grid gap-5 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5">
          <h3 className="text-sm font-semibold text-white">Export on Android</h3>
          <ol className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-400">
            <li>1. Open the WhatsApp chat or group.</li>
            <li>2. Tap the three dots (⋮) → <strong>More</strong> → <strong>Export chat</strong>.</li>
            <li>3. Choose <strong>Without media</strong> (exports a fast <code>.txt</code> or <code>.zip</code>).</li>
          </ol>
        </div>

        <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5">
          <h3 className="text-sm font-semibold text-white">Export on iPhone (iOS)</h3>
          <ol className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-400">
            <li>1. Open the chat and tap the contact/group name at the top.</li>
            <li>2. Scroll down and tap <strong>Export Chat</strong>.</li>
            <li>3. Select <strong>Without Media</strong> and save the <code>.zip</code> file.</li>
          </ol>
        </div>

        <div className="rounded-2xl border border-emerald-500/20 bg-emerald-950/15 p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
            <ShieldCheck className="h-4 w-4" />
            How Privacy Anonymization Works
          </h3>
          <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
            When you request an AI Psychological Report or Q&amp;A, only compact telemetry and
            stratified snippets (&le;180 KB) are sent. Real names, phone numbers, and emails are
            masked locally to <code>Person A</code>, <code>Person B</code>… before leaving your
            device, then restored only in your browser.
          </p>
        </div>
      </section>
    </div>
  );
}
