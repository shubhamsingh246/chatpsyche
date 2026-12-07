import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BrainCircuit,
  Download,
  Flame,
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
import { getStaticDemoReport, streamStaticReportText } from '../lib/demoReports';
import { SafeMarkdown } from './MarkdownContent';
import {
  GROUP_CONTEXTS,
  ONE_ON_ONE_CONTEXTS,
  type AnalysisTone,
  type ProcessedChatState,
  type RelationshipContext,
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
      const staticDemoReport = getStaticDemoReport(
        chat.sourceName,
        tone,
        relationshipContext
      );
      if (staticDemoReport) {
        await streamStaticReportText(staticDemoReport, {
          signal: controller.signal,
          onChunk: (displayText) => {
            onReportChange(displayText);
          },
        });
        return;
      }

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
        setError(err.message);
        return;
      }
      setError('Please wait for 60 seconds before you request another report.');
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
    const header = `# ChatPsyche Report — ${chat.sourceName}\n\n- **Context:** ${relationshipContext}\n- **Tone:** ${tone === 'brutal' ? 'Brutally Honest' : 'Balanced Clinical'}\n- **Range:** ${chat.telemetry.overview.startDate} to ${chat.telemetry.overview.endDate} (${chat.messagesCount.toLocaleString()} messages)\n\n---\n\n`;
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
    <div className="animate-view-enter mx-auto min-w-0 max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      {/* Configuration Sheet */}
      <section className="no-print paper-sheet rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-3 border-b border-[#DCD8CC] pb-4 sm:flex-row sm:items-center">
          <h1 className="font-display flex items-center gap-2 text-xl font-semibold tracking-tight text-[#161614]">
            <BrainCircuit className="h-5 w-5 text-[#175943]" />
            Psychological Report
          </h1>

          <div className="inline-flex items-center gap-2 rounded-lg border border-[#DCD8CC] bg-[#F7F5EF] px-2.5 py-1 font-mono text-xs tabular-nums text-[#525049]">
            <span>{chat.sampledBundle.excerpts.length} excerpts</span>
            <span className="text-[#C6C1B3]">·</span>
            <span className={payloadPreview.byteSize > 40 * 1024 ? 'text-[#B45309]' : 'text-[#114433]'}>
              {payloadKb} KB
            </span>
          </div>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div>
            <label
              htmlFor="relationship-context"
              className="mb-1.5 block text-xs font-medium text-[#525049]"
            >
              Context ({chat.telemetry.mode === 'group' ? 'Group' : '1-on-1'})
            </label>
            <select
              id="relationship-context"
              value={relationshipContext}
              onChange={(e) => onChangeContext(e.target.value as RelationshipContext)}
              className="w-full rounded-xl border border-[#C6C1B3] bg-[#F7F5EF] px-3.5 py-2.5 text-sm text-[#161614] focus:border-[#175943] focus:bg-white focus:outline-none"
            >
              {contextOptions.map((ctx) => (
                <option key={ctx} value={ctx}>
                  {ctx}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-[#525049]">
              Tone
            </span>
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#DCD8CC] bg-[#ECE9E0] p-1">
              <button
                type="button"
                onClick={() => onChangeTone('balanced')}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  tone === 'balanced'
                    ? 'border border-[#C6C1B3] bg-[#FCFBF8] text-[#175943] shadow-[0_1px_2px_rgba(22,22,20,0.06)]'
                    : 'text-[#525049] hover:text-[#161614]'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Balanced
              </button>
              <button
                type="button"
                onClick={() => onChangeTone('brutal')}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  tone === 'brutal'
                    ? 'border border-[#FECACA] bg-[#FCFBF8] text-[#B91C1C] shadow-[0_1px_2px_rgba(22,22,20,0.06)]'
                    : 'text-[#525049] hover:text-[#161614]'
                }`}
              >
                <Flame className="h-3.5 w-3.5" />
                Brutal
              </button>
            </div>
          </div>
        </div>

        {/* Anonymizer & Actions */}
        <div className="mt-5 flex flex-col justify-between gap-4 rounded-xl border border-[#DCD8CC] bg-[#F7F5EF] p-4 sm:flex-row sm:items-center">
          <div className="space-y-1.5">
            <label className="relative inline-flex cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={anonymize}
                onChange={(e) => onToggleAnonymize(e.target.checked)}
                className="peer sr-only"
              />
              <div className="h-5 w-9 rounded-full bg-[#C6C1B3] transition peer-checked:bg-[#175943] after:absolute after:top-0.5 after:left-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-all peer-checked:after:translate-x-4" />
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#161614]">
                <ShieldCheck className={`h-4 w-4 ${anonymize ? 'text-[#175943]' : 'text-[#737067]'}`} />
                Anonymizer {anonymize ? 'ON' : 'OFF'}
              </span>
            </label>
            <p className="text-xs text-[#525049]">
              {anonymize
                ? 'Names, numbers & emails masked locally before API calls.'
                : 'Real participant names sent to the AI endpoint.'}
            </p>
            {anonymize && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {Object.entries(payloadPreview.mapping.realToAlias)
                  .slice(0, 6)
                  .map(([real, alias]) => (
                    <span
                      key={real}
                      className="rounded-md border border-[#CBE0D6] bg-[#E8F2ED] px-2 py-0.5 text-[11px] font-medium text-[#114433]"
                    >
                      {real} → {alias}
                    </span>
                  ))}
              </div>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {isStreaming ? (
              <button
                type="button"
                onClick={handleStop}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#B91C1C] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#991B1B]"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop
              </button>
            ) : (
              <button
                type="button"
                onClick={handleGenerate}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#175943] px-4 py-2 text-sm font-semibold text-white shadow-[0_1px_0_rgba(22,22,20,0.2)] transition hover:bg-[#114433]"
              >
                <BrainCircuit className="h-4 w-4" />
                {reportMarkdown ? 'Regenerate' : 'Generate Report'}
              </button>
            )}
          </div>
        </div>
      </section>

      {error && (
        <div className="no-print flex items-start gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Unable to generate report</p>
            <p className="mt-0.5 text-xs">{error}</p>
          </div>
        </div>
      )}

      {/* Layered Paper Dossier Output */}
      {(reportMarkdown || isStreaming) && (
        <div className="relative">
          <div
            aria-hidden="true"
            className="no-print absolute inset-0 translate-x-1.5 translate-y-1.5 rounded-2xl border border-[#DCD8CC] bg-[#F7F5EF]"
          />
          <section className="print-container paper-sheet relative min-w-0 overflow-hidden rounded-2xl p-5 sm:p-10">
            {/* Corner ticks */}
            <span aria-hidden="true" className="no-print pointer-events-none absolute top-3 left-3 h-2.5 w-2.5 border-t border-l border-[#C6C1B3]" />
            <span aria-hidden="true" className="no-print pointer-events-none absolute right-3 bottom-3 h-2.5 w-2.5 border-r border-b border-[#C6C1B3]" />

            <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#DCD8CC] pb-4">
              <div className="flex items-center gap-2 text-xs">
                <span className="rounded-md border border-[#CBE0D6] bg-[#E8F2ED] px-2.5 py-1 font-medium text-[#114433]">
                  {relationshipContext}
                </span>
                <span className="rounded-md border border-[#DCD8CC] bg-[#F7F5EF] px-2.5 py-1 font-medium text-[#525049]">
                  {tone === 'brutal' ? 'Brutal' : 'Balanced'}
                </span>
                {isStreaming && (
                  <span className="animate-pulse font-medium text-[#175943]">
                    Generating...
                  </span>
                )}
              </div>

              {!isStreaming && reportMarkdown && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadMarkdown}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#C6C1B3] bg-[#FCFBF8] px-3 py-1.5 text-xs font-medium text-[#161614] hover:border-[#175943]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Markdown
                  </button>
                  <button
                    type="button"
                    onClick={handlePrintPdf}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#175943] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#114433]"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print / Save PDF
                  </button>
                </div>
              )}
            </div>

            <div className="hidden pb-4 print:block">
              <h1 className="font-display text-2xl font-bold text-[#161614]">
                ChatPsyche Report — {chat.sourceName}
              </h1>
              <p className="mt-1 font-mono text-xs text-[#525049]">
                {relationshipContext} · {chat.telemetry.overview.startDate} to{' '}
                {chat.telemetry.overview.endDate} · {chat.messagesCount.toLocaleString()} msgs
              </p>
            </div>

            <article className="psych-prose mx-auto min-w-0 max-w-[70ch]">
              <SafeMarkdown
                content={reportMarkdown || '*Analyzing telemetry and excerpts...*'}
              />
            </article>
          </section>
        </div>
      )}

      <p className="no-print text-center text-[11px] text-[#737067]">
        Reflective pattern analysis only — not clinical advice.
      </p>
    </div>
  );
}
