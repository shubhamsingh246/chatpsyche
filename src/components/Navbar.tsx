import {
  BarChart3,
  BrainCircuit,
  Lock,
  MessageSquareText,
  ShieldCheck,
  Unlock,
  UploadCloud,
  Users,
  UserCheck,
} from 'lucide-react';
import type { ChatMode } from '../types/chat';

export type AppTab = 'upload' | 'analytics' | 'report' | 'ask';

interface NavbarProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  hasChat: boolean;
  chatMode?: ChatMode;
  sourceName?: string;
  messageCount?: number;
  passcodeRequired: boolean;
  passcodeUnlocked: boolean;
  onOpenPasscodeModal: () => void;
}

const TABS: Array<{
  id: AppTab;
  label: string;
  icon: typeof UploadCloud;
  requiresChat: boolean;
}> = [
  { id: 'upload', label: 'Upload', icon: UploadCloud, requiresChat: false },
  { id: 'analytics', label: 'Data Analytics', icon: BarChart3, requiresChat: true },
  { id: 'report', label: 'Psychological Report', icon: BrainCircuit, requiresChat: true },
  { id: 'ask', label: 'Ask AI', icon: MessageSquareText, requiresChat: true },
];

export function Navbar({
  activeTab,
  onTabChange,
  hasChat,
  chatMode,
  sourceName,
  messageCount,
  passcodeRequired,
  passcodeUnlocked,
  onOpenPasscodeModal,
}: NavbarProps) {
  return (
    <header className="no-print sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onTabChange('upload')}
            className="flex items-center gap-3 text-left transition hover:opacity-90"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500/20 via-teal-500/20 to-violet-500/20 ring-1 ring-emerald-400/30">
              <BrainCircuit className="h-5 w-5 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold tracking-tight text-white">
                  ChatPsyche
                </span>
                <span className="hidden items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300 ring-1 ring-emerald-500/25 sm:inline-flex">
                  <ShieldCheck className="h-3 w-3" />
                  100% Local Processing
                </span>
              </div>
              <p className="text-xs text-slate-400">
                WhatsApp Behavioral Analytics &amp; Psychological Insights
              </p>
            </div>
          </button>

          {passcodeRequired && (
            <button
              type="button"
              onClick={onOpenPasscodeModal}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium ring-1 transition lg:hidden ${
                passcodeUnlocked
                  ? 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/30'
                  : 'bg-amber-500/10 text-amber-300 ring-amber-500/30 hover:bg-amber-500/20'
              }`}
            >
              {passcodeUnlocked ? (
                <>
                  <Unlock className="h-3.5 w-3.5" />
                  Unlocked
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  Unlock AI
                </>
              )}
            </button>
          )}
        </div>

        <nav className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const disabled = tab.requiresChat && !hasChat;
            const isActive = activeTab === tab.id;

            return (
              <button
                key={tab.id}
                type="button"
                disabled={disabled}
                onClick={() => onTabChange(tab.id)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                  isActive
                    ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40 shadow-sm shadow-emerald-950/50'
                    : disabled
                      ? 'cursor-not-allowed text-slate-600'
                      : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2.5 lg:flex">
          {hasChat && chatMode && (
            <div className="flex items-center gap-2 rounded-xl bg-slate-900/90 px-3 py-1.5 text-xs text-slate-300 ring-1 ring-slate-800">
              {chatMode === 'group' ? (
                <Users className="h-3.5 w-3.5 text-violet-400" />
              ) : (
                <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
              )}
              <span className="max-w-[140px] truncate font-medium text-slate-200">
                {sourceName}
              </span>
              <span className="text-slate-500">•</span>
              <span className="text-slate-400">
                {messageCount?.toLocaleString()} msgs
              </span>
            </div>
          )}

          {passcodeRequired && (
            <button
              type="button"
              onClick={onOpenPasscodeModal}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium ring-1 transition ${
                passcodeUnlocked
                  ? 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/30 hover:bg-emerald-500/15'
                  : 'bg-amber-500/10 text-amber-300 ring-amber-500/30 hover:bg-amber-500/20'
              }`}
            >
              {passcodeUnlocked ? (
                <>
                  <Unlock className="h-3.5 w-3.5" />
                  Access Unlocked
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  Passcode Required
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
