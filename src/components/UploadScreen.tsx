import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HeartHandshake,
  UploadCloud,
  Users,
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
  extracting: 'Extracting archive...',
  parsing: 'Parsing messages...',
  analyzing: 'Computing metrics...',
  indexing: 'Building search index...',
  sampling: 'Preparing summary...',
  done: 'Done',
};

const MINI_HEATMAP_LEVELS = [
  0, 1, 2, 1, 0, 2, 3, 2,
  1, 2, 3, 4, 2, 1, 1, 0,
  0, 1, 1, 2, 3, 4, 3, 1,
  1, 0, 2, 3, 2, 4, 4, 2,
];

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
  const [showGuide, setShowGuide] = useState(false);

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
    <div className="animate-view-enter px-4 py-10 sm:px-6 sm:py-14">
      <div className="grid gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:items-start lg:gap-12">
        {/* Left: Primary Upload Action */}
        <div className="space-y-7">
          <div className="space-y-2.5">
            <h1 className="font-display text-3xl leading-[1.08] font-semibold tracking-tight text-[#161614] sm:text-[2.6rem]">
              Understand your chats, privately.
            </h1>
            <p className="max-w-xl text-sm leading-[1.8] text-[#525049] sm:text-base">
              WhatsApp chat analytics and psychological insight —
              <span className="mt-1.5 block">
                <mark className="box-decoration-clone rounded-md border border-[#CBE0D6] bg-[#E8F2ED] px-1.5 py-0.5 font-semibold text-[#114433]">
                  processed locally in your browser. Your chat file is never uploaded, stored, or shared anywhere.
                </mark>
              </span>
            </p>
          </div>

          {/* Layered Paper Dropzone */}
          <div className="relative">
            <div
              aria-hidden="true"
              className="absolute inset-0 translate-x-1.5 translate-y-1.5 rounded-2xl border border-[#DCD8CC] bg-[#F7F5EF]"
            />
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
                  e.preventDefault();
                  inputRef.current?.click();
                }
              }}
              className={`paper-ruled relative flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-12 text-center transition ${
                isDragging
                  ? 'border-[#175943] bg-[#E8F2ED]'
                  : 'border-[#B6B1A3] bg-[#FCFBF8] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_8px_22px_-14px_rgba(22,22,20,0.14)] hover:border-[#175943]'
              } ${isProcessing ? 'pointer-events-none opacity-80' : ''}`}
            >
              {/* Corner registration brackets */}
              <span aria-hidden="true" className="pointer-events-none absolute top-3 left-3 h-2.5 w-2.5 border-t border-l border-[#A59F8F]" />
              <span aria-hidden="true" className="pointer-events-none absolute top-3 right-3 h-2.5 w-2.5 border-t border-r border-[#A59F8F]" />
              <span aria-hidden="true" className="pointer-events-none absolute bottom-3 left-3 h-2.5 w-2.5 border-b border-l border-[#A59F8F]" />
              <span aria-hidden="true" className="pointer-events-none absolute right-3 bottom-3 h-2.5 w-2.5 border-r border-b border-[#A59F8F]" />

              <input
                ref={inputRef}
                type="file"
                accept=".txt,.zip"
                onChange={onInputChange}
                className="hidden"
              />

              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#D8D4C9] bg-[#F3F1EC] text-[#175943] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]">
                <UploadCloud className="h-5 w-5" />
              </div>

              <p className="mt-4 text-sm font-semibold text-[#161614] sm:text-base">
                Drop WhatsApp export or click to upload
              </p>
              <p className="mt-1 font-mono text-xs text-[#525049]">
                .txt or .zip · never leaves your device
              </p>

              {isProcessing && progressStage && (
                <div className="mt-6 w-full max-w-sm space-y-2">
                  <div className="flex items-center justify-between text-xs font-medium text-[#114433]">
                    <span>{STAGE_LABELS[progressStage]}</span>
                    <span className="font-mono tabular-nums">{progressPct}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#DCD8CC]">
                    <div
                      className="h-full rounded-full bg-[#175943] transition-all duration-200"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {currentChat && !isProcessing && (
            <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-[#CBE0D6] bg-[#E8F2ED] p-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-[#175943]" />
                <div className="text-sm">
                  <p className="font-semibold text-[#161614]">{currentChat.sourceName}</p>
                  <p className="font-mono text-xs tabular-nums text-[#114433]">
                    {currentChat.messagesCount.toLocaleString()} msgs ·{' '}
                    {currentChat.telemetry.overview.participantCount} members ·{' '}
                    {currentChat.telemetry.overview.startDate} to {currentChat.telemetry.overview.endDate}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onGoToAnalytics}
                className="cursor-pointer rounded-lg bg-[#175943] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#114433]"
              >
                Open Analytics →
              </button>
            </div>
          )}

          {/* Minimal Demo Triggers & Export Guide */}
          <div className="flex flex-col justify-between gap-4 border-t border-[#DCD8CC] pt-5 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-medium text-[#525049]">Try demo:</span>
              <button
                type="button"
                disabled={isProcessing}
                onClick={onLoadDemoOneOnOne}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#C6C1B3] bg-[#FCFBF8] px-3 py-1.5 text-xs font-medium text-[#161614] shadow-[0_1px_0_rgba(22,22,20,0.05)] transition hover:border-[#175943] disabled:opacity-50"
              >
                <HeartHandshake className="h-3.5 w-3.5 text-[#175943]" />
                1-on-1 Demo
              </button>
              <button
                type="button"
                disabled={isProcessing}
                onClick={onLoadDemoGroup}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#C6C1B3] bg-[#FCFBF8] px-3 py-1.5 text-xs font-medium text-[#161614] shadow-[0_1px_0_rgba(22,22,20,0.05)] transition hover:border-[#175943] disabled:opacity-50"
              >
                <Users className="h-3.5 w-3.5 text-[#175943]" />
                Group Demo
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide((prev) => !prev)}
              aria-expanded={showGuide}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[#525049] transition hover:text-[#161614]"
            >
              How to export
              {showGuide ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          </div>

          {showGuide && (
            <div className="paper-sheet grid gap-4 rounded-xl p-4 text-xs text-[#525049] sm:grid-cols-3">
              <div>
                <p className="font-semibold text-[#161614]">Android</p>
                <p className="mt-1">Chat → ⋮ → More → Export chat → Without media</p>
              </div>
              <div>
                <p className="font-semibold text-[#161614]">iPhone</p>
                <p className="mt-1">Chat name → Export Chat → Without Media</p>
              </div>
              <div>
                <p className="font-semibold text-[#161614]">Privacy</p>
                <p className="mt-1">Names &amp; numbers masked locally before AI calls.</p>
              </div>
            </div>
          )}
        </div>

        {/* Right: Archival Ledger Specimen Plate */}
        <aside aria-hidden="true" className="relative hidden lg:mt-4 lg:block">
          <div className="absolute inset-0 translate-x-2 translate-y-2 rounded-2xl border border-[#DCD8CC] bg-[#F7F5EF]" />
          <div className="paper-sheet relative overflow-hidden rounded-2xl">
            {/* Specimen Plate Header */}
            <div className="flex items-center justify-between border-b border-[#DCD8CC] bg-[#F7F5EF] px-4 py-2.5">
              <span className="font-mono text-[10px] font-medium tracking-[0.12em] text-[#525049] uppercase">
                Sample Ledger · Cadence Plate
              </span>
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#175943]" />
                <span className="h-2 w-2 rounded-full bg-[#B45309]" />
                <span className="h-2 w-2 rounded-full bg-[#161614]" />
              </div>
            </div>

            {/* Ruled Vector Cadence Diagram */}
            <div className="paper-ruled space-y-5 p-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between font-mono text-[10px] text-[#737067]">
                  <span>REPLY RHYTHM</span>
                  <span className="text-[#B45309]">14h gap</span>
                </div>
                <svg
                  viewBox="0 0 320 96"
                  className="h-24 w-full overflow-visible"
                  fill="none"
                >
                  {/* Baseline rules */}
                  <line x1="0" y1="24" x2="320" y2="24" stroke="#E5E1D6" strokeDasharray="3 3" />
                  <line x1="0" y1="52" x2="320" y2="52" stroke="#E5E1D6" strokeDasharray="3 3" />
                  <line x1="0" y1="80" x2="320" y2="80" stroke="#DCD8CC" />

                  {/* Silence window marker */}
                  <rect x="176" y="10" width="44" height="70" fill="rgba(180, 83, 9, 0.08)" />
                  <line x1="176" y1="10" x2="176" y2="80" stroke="#B45309" strokeOpacity="0.45" strokeDasharray="2 2" />
                  <line x1="220" y1="10" x2="220" y2="80" stroke="#B45309" strokeOpacity="0.45" strokeDasharray="2 2" />

                  {/* Participant A cadence line */}
                  <path
                    d="M 4 64 C 24 62, 34 30, 56 32 C 78 34, 88 54, 112 40 C 132 28, 152 18, 176 74 L 220 74 C 236 30, 256 26, 276 42 C 292 54, 304 28, 316 24"
                    stroke="#175943"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  {/* Participant B cadence line */}
                  <path
                    d="M 4 70 C 26 68, 44 48, 66 44 C 92 40, 108 66, 134 52 C 150 44, 162 56, 176 76 L 220 76 C 244 58, 264 46, 286 52 C 300 56, 308 42, 316 38"
                    stroke="#B45309"
                    strokeWidth="1.5"
                    strokeDasharray="4 3"
                    strokeLinecap="round"
                  />
                  <circle cx="220" cy="74" r="3" fill="#175943" />
                  <circle cx="56" cy="32" r="2.5" fill="#175943" />
                </svg>
              </div>

              {/* Mini Activity Matrix */}
              <div className="space-y-2 border-t border-[#DCD8CC] pt-4">
                <div className="flex items-center justify-between font-mono text-[10px] text-[#737067]">
                  <span>WEEKLY DENSITY</span>
                  <span>MON — THU</span>
                </div>
                <div className="grid grid-cols-8 gap-1.5">
                  {MINI_HEATMAP_LEVELS.map((lvl, idx) => {
                    const cls =
                      lvl === 0
                        ? 'bg-[#ECE9E0]'
                        : lvl === 1
                          ? 'bg-[#DCECE5]'
                          : lvl === 2
                            ? 'bg-[#A7D3C2]'
                            : lvl === 3
                              ? 'bg-[#4A9B7E]'
                              : 'bg-[#175943]';
                    return <div key={idx} className={`h-3.5 rounded-[3px] ${cls}`} />;
                  })}
                </div>
              </div>

              {/* Signal Balance Parameter */}
              <div className="space-y-2 border-t border-[#DCD8CC] pt-4">
                <div className="flex items-center justify-between font-mono text-[10px] text-[#737067]">
                  <span>SIGNAL BALANCE</span>
                  <span>TONE MIX</span>
                </div>
                <div className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-[#ECE9E0]">
                  <div className="h-full bg-[#175943]" style={{ width: '62%' }} />
                  <div className="h-full bg-[#2563EB]" style={{ width: '24%' }} />
                  <div className="h-full bg-[#B45309]" style={{ width: '14%' }} />
                </div>
                <div className="flex items-center justify-between font-mono text-[10px] text-[#525049]">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#175943]" />
                    62 warmth
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#2563EB]" />
                    24 repair
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#B45309]" />
                    14 friction
                  </span>
                </div>
              </div>
            </div>

            {/* Specimen Footer Strip */}
            <div className="grid grid-cols-3 divide-x divide-[#DCD8CC] border-t border-[#DCD8CC] bg-[#F7F5EF] font-mono text-[11px]">
              <div className="px-3 py-2.5">
                <div className="text-[10px] text-[#737067]">EFFORT</div>
                <div className="font-semibold text-[#161614]">54 / 46</div>
              </div>
              <div className="px-3 py-2.5">
                <div className="text-[10px] text-[#737067]">REPLY</div>
                <div className="font-semibold text-[#161614]">4m med</div>
              </div>
              <div className="px-3 py-2.5">
                <div className="text-[10px] text-[#737067]">PRIVACY</div>
                <div className="font-semibold text-[#175943]">PII Masked</div>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
