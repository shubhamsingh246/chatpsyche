import { useMemo, useState } from 'react';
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
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatDurationMs } from '../lib/analytics';
import type { ChatTelemetry, GroupArchetypeId, ParseStats } from '../types/chat';

interface AnalyticsDashboardProps {
  telemetry: ChatTelemetry;
  parseStats: ParseStats;
}

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const PARTICIPANT_COLORS = [
  '#10b981', // emerald
  '#8b5cf6', // violet
  '#f59e0b', // amber
  '#06b6d4', // cyan
  '#f43f5e', // rose
  '#84cc16', // lime
  '#ec4899', // pink
  '#60a5fa', // blue
];

function formatMinutes(minutes: number | null): string {
  if (minutes === null) return '—';
  if (minutes < 1) return '< 1m';
  return formatDurationMs(minutes * 60_000);
}

function ArchetypeIcon({ id }: { id: GroupArchetypeId }) {
  switch (id) {
    case 'most_active_driver':
      return <Flame className="h-4 w-4 text-emerald-400" />;
    case 'silent_lurker':
      return <UserMinus className="h-4 w-4 text-slate-400" />;
    case 'night_owl':
      return <Moon className="h-4 w-4 text-indigo-400" />;
    case 'paragraph_writer':
      return <MessageCircle className="h-4 w-4 text-cyan-400" />;
    case 'emoji_spammer':
      return <Smile className="h-4 w-4 text-amber-400" />;
    case 'conversation_killer':
      return <ShieldAlert className="h-4 w-4 text-rose-400" />;
  }
}

export function AnalyticsDashboard({
  telemetry,
  parseStats,
}: AnalyticsDashboardProps) {
  const { overview, participants, heatmap, monthlyTrends, longestSilences, groupExtras } =
    telemetry;

  const [selectedWordParticipant, setSelectedWordParticipant] = useState<string>(
    participants[0]?.name ?? ''
  );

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

  const signalsChartData = useMemo(() => {
    return participants.slice(0, 8).map((p) => ({
      name: p.name.length > 14 ? `${p.name.slice(0, 13)}…` : p.name,
      Apologies: p.apologyCount,
      Affection: p.affectionCount,
      Conflict: p.conflictCount,
    }));
  }, [participants]);

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
      {/* Mode Header Banner */}
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 ${
                telemetry.mode === 'group'
                  ? 'bg-violet-500/15 text-violet-300 ring-violet-500/30'
                  : 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30'
              }`}
            >
              {telemetry.mode === 'group' ? (
                <Users className="h-3.5 w-3.5" />
              ) : (
                <Heart className="h-3.5 w-3.5" />
              )}
              {telemetry.mode === 'group'
                ? `Group Chat Mode (${overview.participantCount} active members)`
                : '1-on-1 Mode (2 participants)'}
            </span>

            <span className="rounded-full bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-300">
              Format: {parseStats.detectedFormat.toUpperCase()} ({parseStats.dateOrder})
            </span>

            {parseStats.detectedLanguages.length > 0 && (
              <span className="rounded-full bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-300">
                Lang:{' '}
                {parseStats.detectedLanguages
                  .map((l) =>
                    l === 'hi_devanagari' ? 'Hindi (Devanagari)' : l === 'hinglish' ? 'Hinglish' : 'English'
                  )
                  .join(' + ')}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400">
            Filtered {parseStats.systemNoticesSkipped.toLocaleString()} WhatsApp system notices.
            Reply latency excludes gaps &gt;12 hours so overnight sleep doesn&apos;t skew responsiveness.
          </p>
        </div>
      </section>

      {/* 1. Overview KPIs */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <KpiCard
          icon={<MessageCircle className="h-4 w-4 text-emerald-400" />}
          label="Total Messages"
          value={overview.totalMessages.toLocaleString()}
          sub={`${overview.totalWords.toLocaleString()} words`}
        />
        <KpiCard
          icon={<Calendar className="h-4 w-4 text-cyan-400" />}
          label="Date Span"
          value={`${overview.spanDays} days`}
          sub={`${overview.startDate} → ${overview.endDate}`}
        />
        <KpiCard
          icon={<Activity className="h-4 w-4 text-violet-400" />}
          label="Active Days"
          value={overview.activeDays.toLocaleString()}
          sub={`${Math.round((overview.activeDays / overview.spanDays) * 100)}% of days`}
        />
        <KpiCard
          icon={<ImageIcon className="h-4 w-4 text-amber-400" />}
          label="Media Shared"
          value={overview.mediaCount.toLocaleString()}
          sub="Omitted attachments"
        />
        <KpiCard
          icon={<Trash2 className="h-4 w-4 text-rose-400" />}
          label="Deleted Msgs"
          value={overview.deletedCount.toLocaleString()}
          sub="Recalled messages"
        />
        <KpiCard
          icon={<Link2 className="h-4 w-4 text-sky-400" />}
          label="Links Shared"
          value={overview.linksShared.toLocaleString()}
          sub={`${overview.totalInitiations} >6h restarts`}
        />
      </section>

      {/* 2. Effort & Responsiveness Cards per Participant */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-white">
            <Scale className="h-5 w-5 text-emerald-400" />
            Effort, Initiation &amp; Responsiveness Breakdown
          </h2>
          <span className="text-xs text-slate-400">
            Starters = first message after &gt;6h silence • Bursts = 3+ consecutive texts
          </span>
        </div>

        <div
          className={`grid gap-4 ${
            participants.length <= 2 ? 'md:grid-cols-2' : 'md:grid-cols-2 xl:grid-cols-3'
          }`}
        >
          {participants.map((p, idx) => {
            const accent = PARTICIPANT_COLORS[idx % PARTICIPANT_COLORS.length];
            return (
              <div
                key={p.name}
                className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: accent }}
                    />
                    <h3 className="text-base font-semibold text-white">{p.name}</h3>
                  </div>
                  <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-semibold text-slate-200">
                    {p.messageSharePct}% share
                  </span>
                </div>

                {/* Progress bar */}
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.min(100, p.messageSharePct)}%`,
                      backgroundColor: accent,
                    }}
                  />
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                  <MiniStat
                    label="Messages / Words"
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
                    label="3+ Text Bursts"
                    value={`${p.burstCount}${p.maxBurstLength >= 3 ? ` (max ${p.maxBurstLength})` : ''}`}
                  />
                  <MiniStat
                    label="Avg Words / Msg"
                    value={`${p.avgWordsPerMessage}`}
                  />
                  <MiniStat
                    label="Questions Asked"
                    value={`${p.questionCount} (${p.questionRatioPct}%)`}
                  />
                </div>

                {p.topEmojis.length > 0 && (
                  <div className="mt-4 border-t border-slate-800/80 pt-3">
                    <p className="mb-1.5 text-[11px] font-medium text-slate-400">
                      Top Emojis ({p.emojiCount} total)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {p.topEmojis.map((em) => (
                        <span
                          key={em.emoji}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-800/80 px-2 py-0.5 text-xs text-slate-200"
                        >
                          <span>{em.emoji}</span>
                          <span className="text-[11px] text-slate-400">{em.count}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Group Chat Extra Widgets */}
      {telemetry.mode === 'group' && groupExtras && (
        <section className="space-y-6">
          {/* Group Archetypes */}
          <div className="space-y-4">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-white">
              <Award className="h-5 w-5 text-violet-400" />
              Group Archetypes (Mathematically Tagged)
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {groupExtras.archetypes.map((arch) => (
                <div
                  key={arch.id}
                  className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-4"
                >
                  <div className="flex items-center gap-2">
                    <ArchetypeIcon id={arch.id} />
                    <h3 className="text-sm font-semibold text-white">{arch.title}</h3>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{arch.description}</p>
                  <div className="mt-3 space-y-1.5">
                    {arch.members.length === 0 ? (
                      <span className="inline-block rounded-lg bg-slate-800/70 px-2.5 py-1 text-xs text-slate-400">
                        None detected
                      </span>
                    ) : (
                      arch.members.map((m) => (
                        <div
                          key={m.name}
                          className="flex items-center justify-between rounded-xl bg-slate-950/70 px-3 py-1.5 text-xs ring-1 ring-slate-800"
                        >
                          <span className="font-semibold text-slate-100">{m.name}</span>
                          <span className="text-slate-400">{m.metricLabel}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Participant Leaderboard */}
          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5">
            <h3 className="mb-4 flex items-center gap-2 text-base font-semibold text-white">
              <Users className="h-4 w-4 text-violet-400" />
              Participant Leaderboard &amp; Activity Share
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-3 font-medium">#</th>
                    <th className="py-2 pr-3 font-medium">Participant</th>
                    <th className="py-2 pr-3 font-medium">Share</th>
                    <th className="py-2 pr-3 font-medium">Messages</th>
                    <th className="py-2 pr-3 font-medium">Words</th>
                    <th className="py-2 pr-3 font-medium">Initiations</th>
                    <th className="py-2 pr-3 font-medium">Bursts (3+)</th>
                    <th className="py-2 pr-3 font-medium">Median Reply</th>
                    <th className="py-2 font-medium">Kill Count (&gt;6h)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {participants.map((p, idx) => (
                    <tr key={p.name} className="text-slate-200">
                      <td className="py-2.5 pr-3 text-slate-500">{idx + 1}</td>
                      <td className="py-2.5 pr-3 font-semibold text-white">{p.name}</td>
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-800">
                            <div
                              className="h-full rounded-full bg-violet-400"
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
          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5">
            <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <h3 className="flex items-center gap-2 text-base font-semibold text-white">
                  <Network className="h-4 w-4 text-cyan-400" />
                  Pairwise Reply Affinity Matrix (Clique Detector)
                </h3>
                <p className="text-xs text-slate-400">
                  Row = person replying immediately after Column person (% of row&apos;s direct replies).
                </p>
              </div>
              {groupExtras.pairwiseAffinity.topPairs.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {groupExtras.pairwiseAffinity.topPairs.slice(0, 3).map((pair) => (
                    <span
                      key={`${pair.from}-${pair.to}`}
                      className="rounded-lg bg-cyan-500/10 px-2.5 py-1 text-[11px] font-medium text-cyan-300 ring-1 ring-cyan-500/25"
                    >
                      {pair.from} ↔ {pair.to} ({pair.mutualCount} swaps)
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr>
                    <th className="p-2 text-left text-slate-400">Responder ↓ / After →</th>
                    {groupExtras.pairwiseAffinity.participants.map((col) => (
                      <th key={col} className="p-2 text-center font-medium text-slate-300">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {groupExtras.pairwiseAffinity.participants.map((row) => (
                    <tr key={row} className="border-t border-slate-800/70">
                      <td className="p-2 font-semibold text-white">{row}</td>
                      {groupExtras.pairwiseAffinity.participants.map((col) => {
                        if (row === col) {
                          return (
                            <td
                              key={col}
                              className="bg-slate-950/60 p-2 text-center text-slate-600"
                            >
                              —
                            </td>
                          );
                        }
                        const count = groupExtras.pairwiseAffinity.counts[row]?.[col] ?? 0;
                        const pct = groupExtras.pairwiseAffinity.percentages[row]?.[col] ?? 0;
                        const alpha = Math.min(0.75, Math.max(0.06, pct / 65));
                        return (
                          <td
                            key={col}
                            title={`${row} replied directly after ${col} ${count} times (${pct}%)`}
                            className="border border-slate-900 p-2 text-center"
                            style={{
                              backgroundColor:
                                count > 0 ? `rgba(6, 182, 212, ${alpha})` : 'rgba(15, 23, 42, 0.4)',
                            }}
                          >
                            <div className="font-semibold text-white">{count}</div>
                            <div className="text-[10px] text-slate-200/80">{pct}%</div>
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

      {/* 4. Monthly Volume + Reply-Latency Trend Chart */}
      <section className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5">
        <div className="mb-4">
          <h2 className="flex items-center gap-2 text-base font-semibold text-white">
            <Clock className="h-4 w-4 text-emerald-400" />
            Monthly Message Volume &amp; Median Reply-Latency Trend
          </h2>
          <p className="text-xs text-slate-400">
            Bars show message volume per participant; amber line tracks overall median reply time (minutes).
          </p>
        </div>

        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={monthlyChartData} margin={{ top: 10, right: 16, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="label" stroke="#94a3b8" fontSize={12} />
              <YAxis yAxisId="left" stroke="#94a3b8" fontSize={12} />
              <YAxis
                yAxisId="right"
                orientation="right"
                stroke="#f59e0b"
                fontSize={12}
                unit="m"
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  border: '1px solid #334155',
                  borderRadius: '12px',
                  fontSize: '12px',
                  color: '#f8fafc',
                }}
              />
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
                yAxisId="right"
                type="monotone"
                dataKey="medianReplyMinutes"
                name="Median Reply (min)"
                stroke="#f59e0b"
                strokeWidth={2.5}
                dot={{ r: 4, fill: '#f59e0b' }}
                connectNulls
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* 5. 7x24 Activity Heatmap */}
      <section className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5">
        <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <Zap className="h-4 w-4 text-amber-400" />
              7×24 Day-of-Week × Hour Activity Heatmap
            </h2>
            <p className="text-xs text-slate-400">
              Hover any cell to inspect exact activity volume by weekday and hour.
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <span>Less</span>
            <span className="h-3 w-3 rounded bg-slate-800" />
            <span className="h-3 w-3 rounded bg-emerald-900" />
            <span className="h-3 w-3 rounded bg-emerald-700" />
            <span className="h-3 w-3 rounded bg-emerald-500" />
            <span className="h-3 w-3 rounded bg-emerald-300" />
            <span>Peak</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <div className="min-w-[680px]">
            <div className="mb-1 grid grid-cols-[44px_repeat(24,minmax(0,1fr))] gap-1 text-center text-[10px] text-slate-500">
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
                  <div className="text-xs font-medium text-slate-400">
                    {DAY_LABELS[dayIdx]}
                  </div>
                  {row.map((val, hourIdx) => {
                    const intensity = val / maxHeatmapVal;
                    const bgClass =
                      val === 0
                        ? 'bg-slate-800/50'
                        : intensity < 0.25
                          ? 'bg-emerald-950/90 ring-1 ring-emerald-800/50'
                          : intensity < 0.5
                            ? 'bg-emerald-800/80'
                            : intensity < 0.8
                              ? 'bg-emerald-600/90'
                              : 'bg-emerald-400 text-slate-950';
                    return (
                      <div
                        key={hourIdx}
                        title={`${DAY_LABELS[dayIdx]} ${String(hourIdx).padStart(2, '0')}:00 — ${val} messages`}
                        className={`flex h-6 items-center justify-center rounded text-[10px] font-medium transition hover:ring-2 hover:ring-white/60 ${bgClass}`}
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

      {/* 6. Communication Signals: Apology vs Affection vs Conflict + Top 20 Meaningful Words */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5">
          <h2 className="mb-1 text-base font-semibold text-white">
            Apology / Repair vs. Affection vs. Conflict Signals
          </h2>
          <p className="mb-4 text-xs text-slate-400">
            English + Hinglish + Devanagari emotional keyword frequencies per participant.
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={signalsChartData} margin={{ top: 5, right: 12, left: -12, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#f8fafc',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="Apologies" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Affection" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Conflict" fill="#f43f5e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-white">
                Top 20 Meaningful Words
              </h2>
              <p className="text-xs text-slate-400">
                English &amp; Hinglish stop-words filtered out cleanly.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {participants.slice(0, 8).map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => setSelectedWordParticipant(p.name)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    activeWordParticipant?.name === p.name
                      ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          {activeWordParticipant && activeWordParticipant.topWords.length > 0 ? (
            <div className="flex flex-wrap gap-2 pt-2">
              {activeWordParticipant.topWords.map((item, idx) => (
                <span
                  key={item.word}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs ring-1 ${
                    idx < 3
                      ? 'bg-emerald-500/15 text-emerald-200 ring-emerald-500/30'
                      : 'bg-slate-800/80 text-slate-200 ring-slate-700/80'
                  }`}
                >
                  <span className="font-medium">{item.word}</span>
                  <span className="text-[11px] text-slate-400">{item.count}</span>
                </span>
              ))}
            </div>
          ) : (
            <p className="mt-6 text-xs text-slate-400">No non-stop-words recorded.</p>
          )}
        </div>
      </section>

      {/* 7. Top 5 Longest Silence Gaps */}
      <section className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-5">
        <h2 className="mb-1 text-base font-semibold text-white">
          Top 5 Longest Silence Gaps
        </h2>
        <p className="mb-4 text-xs text-slate-400">
          Longest dead periods in the chat, showing who left the last message and who broke the silence.
        </p>

        {longestSilences.length === 0 ? (
          <p className="text-xs text-slate-400">Not enough timestamps to compute silence gaps.</p>
        ) : (
          <div className="space-y-3">
            {longestSilences.map((gap) => (
              <div
                key={gap.rank}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4 lg:flex-row lg:items-center"
              >
                <div className="flex items-start gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-xs font-bold text-amber-300 ring-1 ring-amber-500/30">
                    #{gap.rank}
                  </span>
                  <div className="space-y-1 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-amber-300">
                        {gap.durationLabel} silence
                      </span>
                      <span className="text-slate-500">•</span>
                      <span className="text-slate-300">
                        {gap.startIso} → {gap.endIso}
                      </span>
                    </div>
                    <p className="text-slate-400">
                      Last text by <strong className="text-slate-200">{gap.lastSender}</strong>:{' '}
                      <span className="italic text-slate-400">&ldquo;{gap.previewBefore}&rdquo;</span>
                    </p>
                  </div>
                </div>

                <div className="rounded-xl bg-emerald-500/10 px-3 py-2 text-xs ring-1 ring-emerald-500/25 lg:max-w-sm">
                  <span className="font-medium text-emerald-300">
                    Broken by {gap.brokenBy}:
                  </span>{' '}
                  <span className="text-slate-200">&ldquo;{gap.previewAfter}&rdquo;</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function KpiCard({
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
    <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-4">
      <div className="flex items-center gap-2 text-xs text-slate-400">
        {icon}
        <span>{label}</span>
      </div>
      <div className="mt-2 text-xl font-bold tracking-tight text-white">{value}</div>
      <div className="mt-0.5 truncate text-[11px] text-slate-400">{sub}</div>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-950/60 px-3 py-2 ring-1 ring-slate-800/80">
      <div className="text-[11px] text-slate-400">{label}</div>
      <div className="mt-0.5 font-semibold text-slate-100">{value}</div>
    </div>
  );
}
