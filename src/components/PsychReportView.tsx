import { useMemo, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertTriangle,
  BrainCircuit,
  Download,
  Eye,
  EyeOff,
  Flame,
  Info,
  Printer,
  ShieldCheck,
  Sparkles,
  Square,
} from 'lucide-react';
import {
  ApiRequestError,
  prepareAnalyzePayload,
  streamPsychologicalReport,
} from '../lib/apiClient';
import type {
  AnalysisTone,
  GroupContext,
  OneOnOneContext,
  ProcessedChatState,
  RelationshipContext,
} from '../types/chat';

interface PsychReportViewProps {
  chat: ProcessedChatState;
  anonymize: boolean;
  onToggleAnonymize: (val: boolean) => void;
  relationshipContext: RelationshipContext;
  onChangeContext: (ctx: RelationshipContext) => void;
  tone: AnalysisTone;
  onChangeTone: (tone: AnalysisTone) => void;
  reportMarkdown: string;
  onReportChange: (md: string) => void;
  onRequirePasscode: () => void;
}

const ONE_ON_ONE_CONTEXTS: OneOnOneContext[] = [
  'Romantic / Dating',
  'Situationship / Complicated',
  'Close Friendship',
  'Family',
  'Work / Other',
];

const GROUP_CONTEXTS: GroupContext[] = [
  'Friend Circle',
  'Family Group',
  'College / Hostel Gang',
  'Work / Team Group',
  'Other Group',
];

export function PsychReportView({
  chat,
  anonymize,
  onToggleAnonymize,
  relationshipContext,
  onChangeContext,
  tone,
  onChangeTone,
  reportMarkdown,
  onReportChange,
  onRequirePasscode,
}: PsychReportViewProps) {
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPayloadPreview, setShowPayloadPreview] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const contextOptions =
    chat.telemetry.mode === 'group' ? GROUP_CONTEXTS : ONE_ON_ONE_CONTEXTS;

  const payloadPreview = useMemo(() => {
    return prepareAnalyzePayload(chat, relationshipContext, tone, anonymize);
  }, [chat, relationshipContext, tone, anonymize]);

  const handleGenerate = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsStreaming(true);
    setError(null);
    onReportChange('');

    try {
      await streamPsychologicalReport({
        chat,
        relationshipContext,
        tone,
        anonymize,
        signal: controller.signal,
        onChunk: (displayText) => {
          onReportChange(displayText);
        },
      });
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      if (err instanceof ApiRequestError && err.status === 401) {
        onRequirePasscode();
      }
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to generate psychological report.'
      );
    } finally {
      setIsStreaming(false);
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
  };

  const handleDownloadMarkdown = () => {
    if (!reportMarkdown) return;
    const header = `# ChatPsyche Psychological Analysis Report\n\n- **Source:** ${chat.sourceName}\n- **Mode:** ${chat.telemetry.mode === 'group' ? 'Group Chat' : '1-on-1 Chat'}\n- **Context:** ${relationshipContext}\n- **Tone:** ${tone === 'brutal' ? 'Brutally Honest / No Sugarcoating' : 'Balanced Clinical'}\n- **Date Range:** ${chat.telemetry.overview.startDate} to ${chat.telemetry.overview.endDate} (${chat.messagesCount.toLocaleString()} messages)\n\n> **Disclaimer:** ChatPsyche provides AI-assisted behavioral and communication pattern analysis for reflection and educational purposes only. It is not a substitute for licensed clinical therapy, medical advice, or professional diagnosis.\n\n---\n\n`;
    const blob = new Blob([header + reportMarkdown], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = chat.sourceName.replace(/[^\w.-]+/g, '_');
    a.href = url;
    a.download = `chatpsyche-report-${safeName}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const payloadKb = (payloadPreview.byteSize / 1024).toFixed(1);

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      {/* Non-clinical Disclaimer Banner */}
      <div className="flex items-start gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/10 p-4 text-xs text-amber-100">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
        <p className="leading-relaxed">
          <strong>Educational &amp; Reflective Insight Only:</strong> ChatPsyche evaluates
          observable communication patterns in English, Hindi, and Hinglish using your local
          statistics and sampled excerpts. It does not provide clinical mental health diagnoses
          or replace a licensed therapist.
        </p>
      </div>

      {/* Pre-Analysis Configuration Panel */}
      <section className="no-print rounded-2xl border border-slate-800/80 bg-slate-900/75 p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="flex items-center gap-2 text-lg font-bold text-white">
              <BrainCircuit className="h-5 w-5 text-emerald-400" />
              Deep Psychological Report Engine
            </h1>
            <p className="mt-0.5 text-xs text-slate-400">
              Combines full behavioral telemetry + {chat.sampledBundle.excerpts.length}{' '}
              stratified chat excerpts (opening, peak week, conflict clusters, silence gaps &amp; recent).
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-xl bg-slate-950/70 px-3 py-2 text-xs ring-1 ring-slate-800">
            <ShieldCheck
              className={`h-4 w-4 ${anonymize ? 'text-emerald-400' : 'text-slate-500'}`}
            />
            <span className="text-slate-300">Payload:</span>
            <span
              className={`font-semibold ${
                payloadPreview.byteSize > 175 * 1024 ? 'text-rose-400' : 'text-emerald-300'
              }`}
            >
              {payloadKb} KB / 180 KB
            </span>
          </div>
        </div>

        <div className="mt-5 grid gap-5 md:grid-cols-2">
          {/* Relationship Context */}
          <div>
            <label
              htmlFor="relationship-context"
              className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-400"
            >
              Relationship Context ({chat.telemetry.mode === 'group' ? 'Group' : '1-on-1'})
            </label>
            <select
              id="relationship-context"
              value={relationshipContext}
              onChange={(e) => onChangeContext(e.target.value as RelationshipContext)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
            >
              {contextOptions.map((ctx) => (
                <option key={ctx} value={ctx}>
                  {ctx}
                </option>
              ))}
            </select>
          </div>

          {/* Tone Selector */}
          <div>
            <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Analysis Tone
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onChangeTone('balanced')}
                className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold ring-1 transition ${
                  tone === 'balanced'
                    ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/40'
                    : 'bg-slate-950 text-slate-300 ring-slate-800 hover:bg-slate-800'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Balanced Clinical
              </button>
              <button
                type="button"
                onClick={() => onChangeTone('brutal')}
                className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold ring-1 transition ${
                  tone === 'brutal'
                    ? 'bg-rose-500/15 text-rose-300 ring-rose-500/40'
                    : 'bg-slate-950 text-slate-300 ring-slate-800 hover:bg-slate-800'
                }`}
              >
                <Flame className="h-3.5 w-3.5" />
                Brutally Honest
              </button>
            </div>
          </div>
        </div>

        {/* Privacy Anonymizer Toggle & Controls */}
        <div className="mt-5 flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <label className="relative inline-flex cursor-pointer items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={anonymize}
                  onChange={(e) => onToggleAnonymize(e.target.checked)}
                  className="peer sr-only"
                />
                <div className="h-5 w-9 rounded-full bg-slate-700 transition peer-checked:bg-emerald-500 after:absolute after:top-0.5 after:left-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-all peer-checked:after:translate-x-4" />
                <span className="text-sm font-semibold text-white">
                  Privacy Anonymizer {anonymize ? '(ON — Recommended)' : '(OFF)'}
                </span>
              </label>
            </div>
            <p className="text-xs text-slate-400">
              {anonymize
                ? 'Real names, phone numbers & emails are replaced locally with Person A, Person B… before API call, then restored only in your browser.'
                : 'Real participant names from this chat will be sent to the AI endpoint.'}
            </p>
            {anonymize && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {Object.entries(payloadPreview.mapping.realToAlias)
                  .slice(0, 6)
                  .map(([real, alias]) => (
                    <span
                      key={real}
                      className="rounded-md bg-slate-900 px-2 py-0.5 text-[11px] text-emerald-300 ring-1 ring-slate-800"
                    >
                      {real} → {alias}
                    </span>
                  ))}
              </div>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowPayloadPreview((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 ring-1 ring-slate-700 hover:bg-slate-700"
            >
              {showPayloadPreview ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  Hide Payload
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  Inspect Payload
                </>
              )}
            </button>

            {isStreaming ? (
              <button
                type="button"
                onClick={handleStop}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-400"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop Streaming
              </button>
            ) : (
              <button
                type="button"
                onClick={handleGenerate}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-950/50 transition hover:bg-emerald-400"
              >
                <BrainCircuit className="h-4 w-4" />
                {reportMarkdown ? 'Regenerate Report' : 'Generate Psychological Report'}
              </button>
            )}
          </div>
        </div>

        {/* Inspect Payload Drawer */}
        {showPayloadPreview && (
          <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950 p-4">
            <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
              <span>
                Exact outbound JSON preview ({payloadKb} KB, {payloadPreview.payload.excerpts.length}{' '}
                sampled excerpts)
              </span>
              <span className="text-emerald-400">
                {anonymize ? 'Zero real PII included' : 'Anonymizer disabled'}
              </span>
            </div>
            <pre className="max-h-64 overflow-auto rounded-lg bg-slate-900 p-3 text-[11px] leading-relaxed text-slate-300">
              {JSON.stringify(payloadPreview.payload, null, 2).slice(0, 12000)}
              {JSON.stringify(payloadPreview.payload, null, 2).length > 12000
                ? '\n... (truncated preview)'
                : ''}
            </pre>
          </div>
        )}
      </section>

      {error && (
        <div className="no-print flex items-start gap-2.5 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <div>
            <p className="font-semibold">Unable to generate report</p>
            <p className="mt-0.5 text-xs text-rose-200/90">{error}</p>
          </div>
        </div>
      )}

      {/* Report Output */}
      {(reportMarkdown || isStreaming) && (
        <section className="print-container rounded-2xl border border-slate-800/80 bg-slate-900/75 p-6 sm:p-8">
          <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-medium text-emerald-300">
                {relationshipContext}
              </span>
              <span className="rounded-full bg-slate-800 px-2.5 py-0.5 font-medium text-slate-300">
                {tone === 'brutal' ? 'Brutally Honest' : 'Balanced Clinical'}
              </span>
              {isStreaming && (
                <span className="animate-pulse text-emerald-400">
                  Streaming grounded insights...
                </span>
              )}
            </div>

            {!isStreaming && reportMarkdown && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleDownloadMarkdown}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 ring-1 ring-slate-700 hover:bg-slate-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Markdown (.md)
                </button>
                <button
                  type="button"
                  onClick={handlePrintPdf}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/35 hover:bg-emerald-500/25"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print / Save PDF
                </button>
              </div>
            )}
          </div>

          <div className="hidden pb-4 print:block">
            <h1 className="text-2xl font-bold text-slate-900">
              ChatPsyche Psychological Report — {chat.sourceName}
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              {relationshipContext} • {chat.telemetry.overview.startDate} to{' '}
              {chat.telemetry.overview.endDate} • {chat.messagesCount.toLocaleString()} messages
            </p>
          </div>

          <article className="psych-prose max-w-none">
            <Markdown remarkPlugins={[remarkGfm]}>
              {reportMarkdown || '*Analyzing behavioral telemetry and excerpts...*'}
            </Markdown>
          </article>
        </section>
      )}
    </div>
  );
}
