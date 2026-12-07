import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Award,
  Calendar,
  Clock,
  Flame,
  Heart,
  Image as ImageIcon,
  Link2,
  MessageCircle,
  Moon,
  Network,
  Scale,
  ShieldAlert,
  Smile,
  Trash2,
  UserMinus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  LabelList,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatDurationMs } from '../lib/analytics';
import { chatWorkerClient } from '../lib/workerClient';
import type {
  ChatTelemetry,
  GroupArchetypeId,
  ParseStats,
  SignalKind,
  SignalMessageEvidence,
} from '../types/chat';

interface AnalyticsDashboardProps {
  telemetry: ChatTelemetry;
  parseStats: ParseStats;
  onFetchSignalMessages?: (
    sender: string,
    signal: SignalKind
  ) => Promise<SignalMessageEvidence[]>;
}

const SIGNAL_ORDER: SignalKind[] = ['apology', 'affection', 'conflict'];

const SIGNAL_META: Record<
  SignalKind,
  {
    label: string;
    color: string;
    badgeClass: string;
    highlightClass: string;
    countField: 'apologyCount' | 'affectionCount' | 'conflictCount';
  }
> = {
  apology: {
    label: 'Apologies',
    color: '#2563EB',
    badgeClass: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]',
    highlightClass: 'bg-[#DBEAFE] text-[#1E3A8A]',
    countField: 'apologyCount',
  },
  affection: {
    label: 'Affection',
    color: '#175943',
    badgeClass: 'border-[#CBE0D6] bg-[#E8F2ED] text-[#114433]',
    highlightClass: 'bg-[#D1FAE5] text-[#065F46]',
    countField: 'affectionCount',
  },
  conflict: {
    label: 'Conflict',
    color: '#DC2626',
    badgeClass: 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]',
    highlightClass: 'bg-[#FEE2E2] text-[#991B1B]',
    countField: 'conflictCount',
  },
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderHighlightedSignalText(
  text: string,
  matchedPhrases: string[],
  highlightClass: string
) {
  if (matchedPhrases.length === 0) return text;
  const pattern = [...matchedPhrases]
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join('|');
  const regex = new RegExp(`(${pattern})`, 'giu');
  const parts = text.split(regex);
  return parts.map((part, idx) => {
    const isHit = matchedPhrases.some(
      (phrase) => phrase.toLowerCase() === part.toLowerCase()
    );
    if (!isHit) return part;
    return (
      <mark key={idx} className={`rounded px-1 py-0.5 font-semibold ${highlightClass}`}>
        {part}
      </mark>
    );
  });
}

interface ChartTooltipEntry {
  name?: string;
  value?: number | string | null;
  color?: string;
  dataKey?: string | number;
  payload?: Record<string, string | number | null>;
}

function MonthlyVolumeTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: ChartTooltipEntry[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  const totalMessages = typeof row?.totalMessages === 'number' ? row.totalMessages : null;
  const medianReply =
    typeof row?.medianReplyMinutes === 'number' ? row.medianReplyMinutes : null;

  return (
    <div className="rounded-[10px] border border-[#D8D4C9] bg-[#FCFBF8] px-3 py-2.5 text-xs text-[#161614] shadow-[0_8px_24px_-10px_rgba(22,22,20,0.14)]">
      <p className="font-semibold text-[#161614]">{label}</p>
      {totalMessages !== null && (
        <p className="mt-1 mb-1.5 flex items-center justify-between gap-4 border-b border-[#ECE9E0] pb-1 font-medium text-[#114433]">
          <span>Total Messages</span>
          <span className="font-mono font-semibold tabular-nums">
            {totalMessages.toLocaleString()}
          </span>
        </p>
      )}
      <div className="space-y-1">
        {payload
          .filter((item) => item.dataKey !== 'totalMessages' && item.dataKey !== 'medianReplyMinutes')
          .map((item) => (
            <div key={String(item.dataKey)} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-[#525049]">
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: item.color ?? '#175943' }}
                />
                {item.name}
              </span>
              <span className="font-mono font-medium tabular-nums">
                {typeof item.value === 'number' ? item.value.toLocaleString() : '0'}
              </span>
            </div>
          ))}
        <div className="mt-1 flex items-center justify-between gap-4 border-t border-[#ECE9E0] pt-1 text-[#B45309]">
          <span>Median Reply</span>
          <span className="font-mono font-medium tabular-nums">{formatMinutes(medianReply)}</span>
        </div>
      </div>
    </div>
  );
}

function AvgReplyTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: ChartTooltipEntry[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-[10px] border border-[#D8D4C9] bg-[#FCFBF8] px-3 py-2.5 text-xs text-[#161614] shadow-[0_8px_24px_-10px_rgba(22,22,20,0.14)]">
      <p className="mb-1.5 border-b border-[#ECE9E0] pb-1 font-semibold text-[#161614]">{label}</p>
      <div className="space-y-1">
        {payload.map((item) => (
          <div key={String(item.dataKey)} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-[#525049]">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: item.color ?? '#161614' }}
              />
              {item.name}
            </span>
            <span className="font-mono font-medium tabular-nums">
              {formatMinutes(typeof item.value === 'number' ? item.value : null)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const PARTICIPANT_COLORS = [
  '#175943',
  '#2563EB',
  '#D97706',
  '#BE185D',
  '#0D9488',
  '#6D28D9',
  '#DC2626',
  '#4B5563',
];

function formatMinutes(minutes: number | null): string {
  if (minutes === null) return '—';
  if (minutes < 1) return '< 1m';
  return formatDurationMs(minutes * 60_000);
}

function ArchetypeIcon({ id }: { id: GroupArchetypeId }) {
  switch (id) {
    case 'most_active_driver':
      return <Flame className="h-4 w-4 text-[#175943]" />;
    case 'silent_lurker':
      return <UserMinus className="h-4 w-4 text-[#525049]" />;
    case 'night_owl':
      return <Moon className="h-4 w-4 text-[#4338CA]" />;
    case 'paragraph_writer':
      return <MessageCircle className="h-4 w-4 text-[#0F766E]" />;
    case 'emoji_spammer':
      return <Smile className="h-4 w-4 text-[#B45309]" />;
    case 'conversation_killer':
      return <ShieldAlert className="h-4 w-4 text-[#B91C1C]" />;
  }
}

export function AnalyticsDashboard({
  telemetry,
  parseStats,
  onFetchSignalMessages,
}: AnalyticsDashboardProps) {
  const { overview, participants, heatmap, monthlyTrends, longestSilences, groupExtras } =
    telemetry;

  const [selectedWordParticipant, setSelectedWordParticipant] = useState<string>(
    participants[0]?.name ?? ''
  );
  const [signalPopup, setSignalPopup] = useState<{
    sender: string;
    signal: SignalKind;
    totalHits: number;
    messages: SignalMessageEvidence[];
    loading: boolean;
    error: string | null;
  } | null>(null);
  const signalReqIdRef = useRef(0);

  useEffect(() => {
    if (!signalPopup) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSignalPopup(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [signalPopup]);

  const handleOpenSignalPopup = async (sender: string, signal: SignalKind) => {
    const reqId = ++signalReqIdRef.current;
    const participantStat = participants.find((p) => p.name === sender);
    const totalHits = participantStat ? participantStat[SIGNAL_META[signal].countField] : 0;

    setSignalPopup({
      sender,
      signal,
      totalHits,
      messages: [],
      loading: true,
      error: null,
    });

    if (totalHits === 0) {
      setSignalPopup({
        sender,
        signal,
        totalHits: 0,
        messages: [],
        loading: false,
        error: null,
      });
      return;
    }

    try {
      const fetcher =
        onFetchSignalMessages ??
        ((name: string, kind: SignalKind) => chatWorkerClient.getSignalMessages(name, kind));
      const items = await fetcher(sender, signal);
      if (signalReqIdRef.current !== reqId) return;
      setSignalPopup({
        sender,
        signal,
        totalHits,
        messages: items,
        loading: false,
        error: null,
      });
    } catch {
      if (signalReqIdRef.current !== reqId) return;
      setSignalPopup({
        sender,
        signal,
        totalHits,
        messages: [],
        loading: false,
        error: 'Unable to load matched messages for this chat right now.',
      });
    }
  };

  const activeWordParticipant =
    participants.find((p) => p.name === selectedWordParticipant) ?? participants[0];

  const maxHeatmapVal = useMemo(() => {
    let max = 0;
    for (const row of heatmap) {
      for (const val of row) {
        if (val > max) max = val;
      }
    }
    return Math.max(1, max);
  }, [heatmap]);

  const topChartParticipants = useMemo(
    () => participants.slice(0, 4).map((p) => p.name),
    [participants]
  );

  const monthlyChartData = useMemo(() => {
    return monthlyTrends.map((point) => {
      const row: Record<string, string | number | null> = {
        label: point.label,
        totalMessages: point.totalMessages,
        medianReplyMinutes: point.medianReplyMinutes,
      };
      for (const name of topChartParticipants) {
        row[name] = point.perSenderCounts[name] ?? 0;
      }
      return row;
    });
  }, [monthlyTrends, topChartParticipants]);

  const monthlyAvgReplyData = useMemo(() => {
    return monthlyTrends.map((point) => {
      const row: Record<string, string | number | null> = {
        label: point.label,
        avgReplyMinutes: point.avgReplyMinutes ?? null,
      };
      for (const name of topChartParticipants) {
        row[name] = point.perSenderAvgReplyMinutes?.[name] ?? null;
      }
      return row;
    });
  }, [monthlyTrends, topChartParticipants]);

  const signalsChartData = useMemo(() => {
    return participants.slice(0, 8).map((p) => ({
      fullName: p.name,
      name: p.name.length > 14 ? `${p.name.slice(0, 13)}…` : p.name,
      Apologies: p.apologyCount,
      Affection: p.affectionCount,
      Conflict: p.conflictCount,
    }));
  }, [participants]);

  return (
    <div className="animate-view-enter space-y-8 px-4 py-8 sm:px-6">
      {/* Compact Metadata Strip */}
      <div className="paper-sheet flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-semibold ${
              telemetry.mode === 'group'
                ? 'border-[#C7D2FE] bg-[#EEF2FF] text-[#3730A3]'
                : 'border-[#CBE0D6] bg-[#E8F2ED] text-[#114433]'
            }`}
          >
            {telemetry.mode === 'group' ? (
              <Users className="h-3.5 w-3.5" />
            ) : (
              <Heart className="h-3.5 w-3.5" />
            )}
            {telemetry.mode === 'group'
              ? `Group Chat Mode (${overview.participantCount})`
              : '1-on-1 Mode'}
          </span>

          <span className="rounded-md border border-[#DCD8CC] bg-[#F7F5EF] px-2 py-1 font-mono text-[11px] text-[#525049]">
            {parseStats.detectedFormat.toUpperCase()} · {parseStats.dateOrder}
          </span>

          {parseStats.detectedLanguages.length > 0 && (
            <span className="rounded-md border border-[#DCD8CC] bg-[#F7F5EF] px-2 py-1 text-[11px] font-medium text-[#525049]">
              {parseStats.detectedLanguages
                .map((l) =>
                  l === 'hi_devanagari' ? 'Hindi' : l === 'hinglish' ? 'Hinglish' : 'English'
                )
                .join(' + ')}
            </span>
          )}
        </div>

        <span className="font-mono text-[11px] tabular-nums text-[#737067]">
          {parseStats.systemNoticesSkipped.toLocaleString()} system notices filtered
        </span>
      </div>

      {/* 1. Overview KPI Strip (Ruled Paper Grid) */}
      <section className="paper-sheet grid grid-cols-2 divide-x divide-y divide-[#DCD8CC] overflow-hidden rounded-2xl sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0">
        <KpiCell
          icon={<MessageCircle className="h-3.5 w-3.5 text-[#175943]" />}
          label="Messages"
          value={overview.totalMessages.toLocaleString()}
          sub={`${overview.totalWords.toLocaleString()} words`}
        />
        <KpiCell
          icon={<Calendar className="h-3.5 w-3.5 text-[#2563EB]" />}
          label="Span"
          value={`${overview.spanDays}d`}
          sub={`${overview.startDate} → ${overview.endDate}`}
        />
        <KpiCell
          icon={<Activity className="h-3.5 w-3.5 text-[#6D28D9]" />}
          label="Active Days"
          value={overview.activeDays.toLocaleString()}
          sub={`${Math.round((overview.activeDays / overview.spanDays) * 100)}% of span`}
        />
        <KpiCell
          icon={<ImageIcon className="h-3.5 w-3.5 text-[#D97706]" />}
          label="Media"
          value={overview.mediaCount.toLocaleString()}
          sub="Attachments"
        />
        <KpiCell
          icon={<Trash2 className="h-3.5 w-3.5 text-[#B91C1C]" />}
          label="Deleted"
          value={overview.deletedCount.toLocaleString()}
          sub="Recalled"
        />
        <KpiCell
          icon={<Link2 className="h-3.5 w-3.5 text-[#0D9488]" />}
          label="Links"
          value={overview.linksShared.toLocaleString()}
          sub={`${overview.totalInitiations} restarts`}
        />
      </section>

      {/* 2. Effort & Responsiveness */}
      <section className="space-y-4 border-t border-[#DCD8CC] pt-6">
        <h2 className="font-display flex items-center gap-2 text-lg font-semibold tracking-tight text-[#161614]">
          <Scale className="h-4 w-4 text-[#175943]" />
          Effort &amp; Responsiveness
        </h2>

        <div
          className={`grid gap-4 ${
            participants.length <= 2 ? 'md:grid-cols-2' : 'md:grid-cols-2 xl:grid-cols-3'
          }`}
        >
          {participants.map((p, idx) => {
            const accent = PARTICIPANT_COLORS[idx % PARTICIPANT_COLORS.length];
            return (
              <div key={p.name} className="paper-sheet rounded-2xl p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: accent }}
                    />
                    <h3 className="font-display text-base font-semibold text-[#161614]">
                      {p.name}
                    </h3>
                  </div>
                  <span className="rounded-md border border-[#DCD8CC] bg-[#F7F5EF] px-2 py-0.5 font-mono text-xs font-medium tabular-nums text-[#161614]">
                    {p.messageSharePct}%
                  </span>
                </div>

                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#ECE9E0]">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.min(100, p.messageSharePct)}%`,
                      backgroundColor: accent,
                    }}
                  />
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-3">
                  <MiniStat
                    label="Msgs / Words"
                    value={`${p.messageCount.toLocaleString()} / ${p.wordCount.toLocaleString()}`}
                  />
                  <MiniStat
                    label="Starters (>6h)"
                    value={`${p.initiationCount} (${p.initiationSharePct}%)`}
                  />
                  <MiniStat
                    label="Median Reply"
                    value={formatMinutes(p.medianReplyMinutes)}
                  />
                  <MiniStat
                    label="Bursts (3+)"
                    value={`${p.burstCount}${p.maxBurstLength >= 3 ? ` (max ${p.maxBurstLength})` : ''}`}
                  />
                  <MiniStat
                    label="Words / Msg"
                    value={`${p.avgWordsPerMessage}`}
                  />
                  <MiniStat
                    label="Questions"
                    value={`${p.questionCount} (${p.questionRatioPct}%)`}
                  />
                </div>

                {p.topEmojis.length > 0 && (
                  <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-[#DCD8CC] pt-3">
                    {p.topEmojis.map((em) => (
                      <span
                        key={em.emoji}
                        className="inline-flex items-center gap-1 rounded-md border border-[#DCD8CC] bg-[#F7F5EF] px-2 py-0.5 text-xs text-[#161614]"
                      >
                        <span>{em.emoji}</span>
                        <span className="font-mono text-[11px] tabular-nums text-[#525049]">
                          {em.count}
                        </span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Group Chat Extra Widgets */}
      {telemetry.mode === 'group' && groupExtras && (
        <section className="space-y-6 border-t border-[#DCD8CC] pt-6">
          <div className="space-y-3">
            <h2 className="font-display flex items-center gap-2 text-lg font-semibold tracking-tight text-[#161614]">
              <Award className="h-4 w-4 text-[#175943]" />
              Group Archetypes
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {groupExtras.archetypes.map((arch) => (
                <div key={arch.id} className="paper-sheet rounded-xl p-4">
                  <div className="flex items-center gap-2">
                    <ArchetypeIcon id={arch.id} />
                    <h3 className="font-display text-sm font-semibold text-[#161614]">
                      {arch.title}
                    </h3>
                  </div>
                  <p className="mt-1 text-xs text-[#525049]">{arch.description}</p>
                  <div className="mt-3 space-y-1.5">
                    {arch.members.length === 0 ? (
                      <span className="inline-block rounded-md bg-[#ECE9E0] px-2 py-1 text-xs text-[#737067]">
                        None
                      </span>
                    ) : (
                      arch.members.map((m) => (
                        <div
                          key={m.name}
                          className="flex items-center justify-between rounded-lg border border-[#DCD8CC] bg-[#F7F5EF] px-2.5 py-1.5 text-xs"
                        >
                          <span className="font-medium text-[#161614]">{m.name}</span>
                          <span className="font-mono tabular-nums text-[#525049]">
                            {m.metricLabel}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Participant Leaderboard */}
          <div className="paper-sheet rounded-2xl p-5">
            <h3 className="font-display mb-4 flex items-center gap-2 border-b border-[#DCD8CC] pb-3 text-base font-semibold text-[#161614]">
              <Users className="h-4 w-4 text-[#175943]" />
              Leaderboard
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[#DCD8CC] text-[#525049]">
                    <th className="py-2 pr-3 font-medium">#</th>
                    <th className="py-2 pr-3 font-medium">Member</th>
                    <th className="py-2 pr-3 font-medium">Share</th>
                    <th className="py-2 pr-3 font-medium">Messages</th>
                    <th className="py-2 pr-3 font-medium">Words</th>
                    <th className="py-2 pr-3 font-medium">Starters</th>
                    <th className="py-2 pr-3 font-medium">Bursts</th>
                    <th className="py-2 pr-3 font-medium">Reply</th>
                    <th className="py-2 font-medium">Kills (&gt;6h)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECE9E0] font-mono tabular-nums">
                  {participants.map((p, idx) => (
                    <tr key={p.name} className="text-[#161614]">
                      <td className="py-2.5 pr-3 text-[#737067]">{idx + 1}</td>
                      <td className="font-sans py-2.5 pr-3 font-semibold text-[#161614]">
                        {p.name}
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-[#ECE9E0]">
                            <div
                              className="h-full rounded-full bg-[#175943]"
                              style={{ width: `${Math.min(100, p.messageSharePct)}%` }}
                            />
                          </div>
                          <span>{p.messageSharePct}%</span>
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">{p.messageCount.toLocaleString()}</td>
                      <td className="py-2.5 pr-3">{p.wordCount.toLocaleString()}</td>
                      <td className="py-2.5 pr-3">
                        {p.initiationCount} ({p.initiationSharePct}%)
                      </td>
                      <td className="py-2.5 pr-3">{p.burstCount}</td>
                      <td className="py-2.5 pr-3">{formatMinutes(p.medianReplyMinutes)}</td>
                      <td className="py-2.5">{p.conversationKillerCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pairwise Reply Affinity Matrix */}
          <div className="paper-sheet rounded-2xl p-5">
            <div className="mb-4 flex flex-col justify-between gap-2 border-b border-[#DCD8CC] pb-3 sm:flex-row sm:items-center">
              <div>
                <h3 className="font-display flex items-center gap-2 text-base font-semibold text-[#161614]">
                  <Network className="h-4 w-4 text-[#175943]" />
                  Pairwise Reply Affinity Matrix
                </h3>
                <p className="text-xs text-[#525049]">
                  Row replies directly after column.
                </p>
              </div>
              {groupExtras.pairwiseAffinity.topPairs.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {groupExtras.pairwiseAffinity.topPairs.slice(0, 3).map((pair) => (
                    <span
                      key={`${pair.from}-${pair.to}`}
                      className="rounded-md border border-[#CBE0D6] bg-[#E8F2ED] px-2.5 py-1 text-[11px] font-medium text-[#114433]"
                    >
                      {pair.from} ↔ {pair.to} ({pair.mutualCount})
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr>
                    <th className="p-2 text-left text-[#525049]">Row ↓ / Col →</th>
                    {groupExtras.pairwiseAffinity.participants.map((col) => (
                      <th key={col} className="p-2 text-center font-medium text-[#525049]">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {groupExtras.pairwiseAffinity.participants.map((row) => (
                    <tr key={row} className="border-t border-[#DCD8CC]">
                      <td className="p-2 font-semibold text-[#161614]">{row}</td>
                      {groupExtras.pairwiseAffinity.participants.map((col) => {
                        if (row === col) {
                          return (
                            <td
                              key={col}
                              className="bg-[#F3F1EC] p-2 text-center text-[#9C998F]"
                            >
                              —
                            </td>
                          );
                        }
                        const count = groupExtras.pairwiseAffinity.counts[row]?.[col] ?? 0;
                        const pct = groupExtras.pairwiseAffinity.percentages[row]?.[col] ?? 0;
                        const alpha = Math.min(0.85, Math.max(0.08, pct / 60));
                        const darkText = count === 0 || alpha < 0.48;
                        return (
                          <td
                            key={col}
                            title={`${row} replied directly after ${col} ${count} times (${pct}%)`}
                            className={`border border-[#DCD8CC] p-2 text-center font-mono tabular-nums ${
                              darkText ? 'text-[#161614]' : 'text-white'
                            }`}
                            style={{
                              backgroundColor:
                                count > 0 ? `rgba(23, 89, 67, ${alpha})` : '#FAF9F6',
                            }}
                          >
                            <div className="font-semibold">{count}</div>
                            <div className="text-[10px] opacity-80">{pct}%</div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* 4. Monthly Volume + Reply-Latency Trend */}
      <section className="paper-sheet rounded-2xl p-5">
        <h2 className="font-display mb-4 flex items-center gap-2 border-b border-[#DCD8CC] pb-3 text-base font-semibold text-[#161614]">
          <Clock className="h-4 w-4 text-[#175943]" />
          Monthly Volume &amp; Reply Latency
        </h2>

        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={monthlyChartData} margin={{ top: 24, right: 16, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E1D6" />
              <XAxis dataKey="label" stroke="#525049" fontSize={12} />
              <YAxis yAxisId="left" stroke="#525049" fontSize={12} />
              <YAxis
                yAxisId="right"
                orientation="right"
                stroke="#B45309"
                fontSize={12}
                unit="m"
              />
              <Tooltip content={<MonthlyVolumeTooltip />} />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              {topChartParticipants.map((name, idx) => (
                <Bar
                  key={name}
                  yAxisId="left"
                  dataKey={name}
                  stackId="volume"
                  fill={PARTICIPANT_COLORS[idx % PARTICIPANT_COLORS.length]}
                  radius={
                    idx === topChartParticipants.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]
                  }
                />
              ))}
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="totalMessages"
                stroke="transparent"
                strokeWidth={0}
                dot={false}
                activeDot={false}
                legendType="none"
                isAnimationActive={false}
              >
                <LabelList
                  dataKey="totalMessages"
                  position="top"
                  offset={8}
                  fill="#161614"
                  fontSize={11}
                  fontWeight={600}
                />
              </Line>
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="medianReplyMinutes"
                name="Median Reply (min)"
                stroke="#D97706"
                strokeWidth={2}
                dot={{ r: 3.5, fill: '#D97706' }}
                connectNulls
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* 4b. Month-wise Average Reply Time */}
      <section className="paper-sheet rounded-2xl p-5">
        <h2 className="font-display mb-4 flex items-center gap-2 border-b border-[#DCD8CC] pb-3 text-base font-semibold text-[#161614]">
          <Clock className="h-4 w-4 text-[#2563EB]" />
          Month-wise Average Reply Time
        </h2>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={monthlyAvgReplyData} margin={{ top: 10, right: 16, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E1D6" />
              <XAxis dataKey="label" stroke="#525049" fontSize={12} />
              <YAxis stroke="#525049" fontSize={12} unit="m" />
              <Tooltip content={<AvgReplyTooltip />} />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              {topChartParticipants.map((name, idx) => (
                <Bar
                  key={name}
                  dataKey={name}
                  name={`${name} Avg`}
                  fill={PARTICIPANT_COLORS[idx % PARTICIPANT_COLORS.length]}
                  radius={[4, 4, 0, 0]}
                />
              ))}
              <Line
                type="monotone"
                dataKey="avgReplyMinutes"
                name="Overall Avg (min)"
                stroke="#161614"
                strokeWidth={2.5}
                dot={{ r: 3.5, fill: '#161614' }}
                connectNulls
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* 5. 7x24 Activity Heatmap */}
      <section className="paper-sheet rounded-2xl p-5">
        <div className="mb-4 flex flex-col justify-between gap-2 border-b border-[#DCD8CC] pb-3 sm:flex-row sm:items-center">
          <h2 className="font-display flex items-center gap-2 text-base font-semibold text-[#161614]">
            <Zap className="h-4 w-4 text-[#B45309]" />
            7×24 Day-of-Week × Hour Activity Heatmap
          </h2>
          <div className="flex items-center gap-1.5 text-[11px] text-[#525049]">
            <span>Less</span>
            <span className="h-3 w-3 rounded bg-[#ECE9E0]" />
            <span className="h-3 w-3 rounded bg-[#DCECE5]" />
            <span className="h-3 w-3 rounded bg-[#A7D3C2]" />
            <span className="h-3 w-3 rounded bg-[#4A9B7E]" />
            <span className="h-3 w-3 rounded bg-[#175943]" />
            <span>Peak</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <div className="min-w-[680px]">
            <div className="mb-1 grid grid-cols-[44px_repeat(24,minmax(0,1fr))] gap-1 text-center font-mono text-[10px] text-[#737067]">
              <div />
              {Array.from({ length: 24 }, (_, hr) => (
                <div key={hr}>{String(hr).padStart(2, '0')}</div>
              ))}
            </div>
            <div className="space-y-1">
              {heatmap.map((row, dayIdx) => (
                <div
                  key={DAY_LABELS[dayIdx]}
                  className="grid grid-cols-[44px_repeat(24,minmax(0,1fr))] items-center gap-1"
                >
                  <div className="text-xs font-medium text-[#525049]">
                    {DAY_LABELS[dayIdx]}
                  </div>
                  {row.map((val, hourIdx) => {
                    const intensity = val / maxHeatmapVal;
                    const bgClass =
                      val === 0
                        ? 'bg-[#ECE9E0] text-transparent'
                        : intensity < 0.25
                          ? 'bg-[#DCECE5] text-[#114433]'
                          : intensity < 0.5
                            ? 'bg-[#A7D3C2] text-[#114433]'
                            : intensity < 0.8
                              ? 'bg-[#4A9B7E] text-white'
                              : 'bg-[#175943] text-white';
                    return (
                      <div
                        key={hourIdx}
                        title={`${DAY_LABELS[dayIdx]} ${String(hourIdx).padStart(2, '0')}:00 — ${val} messages`}
                        className={`flex h-6 items-center justify-center rounded font-mono text-[10px] font-medium tabular-nums transition hover:ring-2 hover:ring-[#161614]/40 ${bgClass}`}
                      >
                        {val > 0 ? val : ''}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 6. Signals + Top Meaningful Words */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="paper-sheet rounded-2xl p-5">
          <h2 className="font-display mb-4 border-b border-[#DCD8CC] pb-3 text-base font-semibold text-[#161614]">
            Apologies, Affection &amp; Conflict
          </h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={signalsChartData} margin={{ top: 5, right: 12, left: -12, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E1D6" />
                <XAxis dataKey="name" stroke="#525049" fontSize={12} />
                <YAxis stroke="#525049" fontSize={12} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FCFBF8',
                    border: '1px solid #D8D4C9',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#161614',
                    boxShadow: '0 8px 24px -10px rgba(22, 22, 20, 0.14)',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="Apologies"
                  fill="#2563EB"
                  radius={[4, 4, 0, 0]}
                  cursor="pointer"
                  minPointSize={(val) => (typeof val === 'number' && val > 0 ? 6 : 0)}
                  onClick={(barItem) => {
                    const sender = (barItem?.payload as { fullName?: string } | undefined)?.fullName;
                    if (sender) void handleOpenSignalPopup(sender, 'apology');
                  }}
                />
                <Bar
                  dataKey="Affection"
                  fill="#175943"
                  radius={[4, 4, 0, 0]}
                  cursor="pointer"
                  minPointSize={(val) => (typeof val === 'number' && val > 0 ? 6 : 0)}
                  onClick={(barItem) => {
                    const sender = (barItem?.payload as { fullName?: string } | undefined)?.fullName;
                    if (sender) void handleOpenSignalPopup(sender, 'affection');
                  }}
                />
                <Bar
                  dataKey="Conflict"
                  fill="#DC2626"
                  radius={[4, 4, 0, 0]}
                  cursor="pointer"
                  minPointSize={(val) => (typeof val === 'number' && val > 0 ? 6 : 0)}
                  onClick={(barItem) => {
                    const sender = (barItem?.payload as { fullName?: string } | undefined)?.fullName;
                    if (sender) void handleOpenSignalPopup(sender, 'conflict');
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          {signalPopup && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`${signalPopup.sender} ${SIGNAL_META[signalPopup.signal].label} messages`}
              className="fixed inset-0 z-50 flex items-center justify-center bg-[#161614]/20 p-4 backdrop-blur-[1px]"
              onClick={() => setSignalPopup(null)}
            >
              <div
                className="w-full max-w-lg rounded-2xl border border-[#C6C1B3] bg-[#FCFBF8] shadow-[0_22px_54px_-14px_rgba(22,22,20,0.32)]"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-3 border-b border-[#DCD8CC] px-4 py-3.5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                          SIGNAL_META[signalPopup.signal].badgeClass
                        }`}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: SIGNAL_META[signalPopup.signal].color }}
                        />
                        {SIGNAL_META[signalPopup.signal].label}
                      </span>
                      <h3 className="font-display text-base font-semibold text-[#161614]">
                        {signalPopup.sender}
                      </h3>
                    </div>
                    <p className="mt-1 text-xs text-[#525049]">
                      {signalPopup.loading
                        ? `Loading matched messages for ${signalPopup.totalHits} counted hits…`
                        : `${signalPopup.totalHits} counted hits across ${signalPopup.messages.length} messages`}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Close signal messages popup"
                    onClick={() => setSignalPopup(null)}
                    className="cursor-pointer rounded-lg border border-[#DCD8CC] bg-[#F7F5EF] p-1.5 text-[#525049] transition hover:border-[#161614] hover:text-[#161614]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5 border-b border-[#ECE9E0] bg-[#F7F5EF] px-4 py-2">
                  {SIGNAL_ORDER.map((kind) => {
                    const meta = SIGNAL_META[kind];
                    const senderStat = participants.find((p) => p.name === signalPopup.sender);
                    const count = senderStat ? senderStat[meta.countField] : 0;
                    const active = signalPopup.signal === kind;
                    return (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => void handleOpenSignalPopup(signalPopup.sender, kind)}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                          active
                            ? 'border border-[#C6C1B3] bg-[#FCFBF8] text-[#161614] shadow-xs'
                            : 'text-[#525049] hover:text-[#161614]'
                        }`}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: meta.color }}
                        />
                        {meta.label} ({count})
                      </button>
                    );
                  })}
                </div>

                <div className="max-h-80 overflow-y-auto p-4">
                  {signalPopup.loading ? (
                    <p className="py-8 text-center text-xs text-[#737067]">
                      Collecting matching messages…
                    </p>
                  ) : signalPopup.error ? (
                    <p className="py-6 text-center text-xs text-[#B91C1C]">
                      {signalPopup.error}
                    </p>
                  ) : signalPopup.messages.length === 0 ? (
                    <p className="py-8 text-center text-xs text-[#737067]">
                      No {SIGNAL_META[signalPopup.signal].label.toLowerCase()} messages matched for{' '}
                      {signalPopup.sender}.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {signalPopup.messages.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-xl border border-[#DCD8CC] bg-[#F7F5EF] px-3.5 py-2.5 text-xs"
                        >
                          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-[11px] text-[#737067]">
                              [{item.timeLabel}]
                            </span>
                            <span className="font-mono text-[11px] font-semibold text-[#525049]">
                              {item.hits} {item.hits === 1 ? 'hit' : 'hits'}
                            </span>
                          </div>
                          <p className="whitespace-pre-wrap leading-relaxed text-[#161614]">
                            {renderHighlightedSignalText(
                              item.text,
                              item.matchedPhrases,
                              SIGNAL_META[signalPopup.signal].highlightClass
                            )}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="paper-sheet rounded-2xl p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#DCD8CC] pb-3">
            <h2 className="font-display text-base font-semibold text-[#161614]">
              Top Words
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {participants.slice(0, 8).map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => setSelectedWordParticipant(p.name)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    activeWordParticipant?.name === p.name
                      ? 'bg-[#175943] text-white'
                      : 'border border-[#DCD8CC] bg-[#F7F5EF] text-[#525049] hover:text-[#161614]'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          {activeWordParticipant && activeWordParticipant.topWords.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {activeWordParticipant.topWords.map((item, idx) => (
                <span
                  key={item.word}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs ${
                    idx < 3
                      ? 'border-[#CBE0D6] bg-[#E8F2ED] text-[#114433]'
                      : 'border-[#DCD8CC] bg-[#F7F5EF] text-[#161614]'
                  }`}
                >
                  <span className="font-medium">{item.word}</span>
                  <span className="font-mono text-[11px] tabular-nums text-[#525049]">
                    {item.count}
                  </span>
                </span>
              ))}
            </div>
          ) : (
            <p className="mt-6 text-xs text-[#737067]">No top words recorded.</p>
          )}
        </div>
      </section>

      {/* 7. Top 5 Longest Silence Gaps */}
      <section className="paper-sheet rounded-2xl p-5">
        <h2 className="font-display mb-4 border-b border-[#DCD8CC] pb-3 text-base font-semibold text-[#161614]">
          Top 5 Longest Silence Gaps
        </h2>

        {longestSilences.length === 0 ? (
          <p className="text-xs text-[#737067]">Not enough timestamps to compute silence gaps.</p>
        ) : (
          <div className="space-y-2.5">
            {longestSilences.map((gap) => (
              <div
                key={gap.rank}
                className="flex flex-col justify-between gap-3 rounded-xl border border-[#DCD8CC] bg-[#F7F5EF] p-4 lg:flex-row lg:items-center"
              >
                <div className="flex items-start gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#FCD34D] bg-[#FEF3C7] font-mono text-xs font-semibold tabular-nums text-[#92400E]">
                    #{gap.rank}
                  </span>
                  <div className="space-y-1 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#B45309]">
                        {gap.durationLabel}
                      </span>
                      <span className="text-[#C6C1B3]">·</span>
                      <span className="font-mono tabular-nums text-[#525049]">
                        {gap.startIso} → {gap.endIso}
                      </span>
                    </div>
                    <p className="text-[#525049]">
                      Last: <strong className="text-[#161614]">{gap.lastSender}</strong> —{' '}
                      <span className="italic">&ldquo;{gap.previewBefore}&rdquo;</span>
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-[#CBE0D6] bg-[#E8F2ED] px-3 py-2 text-xs lg:max-w-sm">
                  <span className="font-semibold text-[#114433]">
                    {gap.brokenBy}:
                  </span>{' '}
                  <span className="text-[#161614]">&ldquo;{gap.previewAfter}&rdquo;</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function KpiCell({
  icon,
  label,
  value,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="bg-[#FCFBF8] p-4">
      <div className="flex items-center gap-1.5 text-xs text-[#525049]">
        {icon}
        <span>{label}</span>
      </div>
      <div className="mt-2 font-mono text-xl font-semibold tracking-tight tabular-nums text-[#161614]">
        {value}
      </div>
      <div className="mt-0.5 truncate font-mono text-[11px] text-[#737067]">{sub}</div>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-[#DCD8CC] bg-[#F7F5EF] px-2.5 py-2">
      <div className="text-[11px] text-[#525049]">{label}</div>
      <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#161614]">
        {value}
      </div>
    </div>
  );
}
