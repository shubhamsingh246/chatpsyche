import {
  BarChart3,
  BrainCircuit,
  Lock,
  MessageSquareText,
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
  { id: 'analytics', label: 'Analytics', icon: BarChart3, requiresChat: true },
  { id: 'report', label: 'Report', icon: BrainCircuit, requiresChat: true },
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
    <header className="no-print sticky top-0 z-40 border-b border-[#DCD8CC] bg-[#F3F1EC]/92 backdrop-blur-md">
      <div className="relative mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:border-x sm:border-[#DCD8CC]/80 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        {/* Corner registration ticks on desktop rails */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-[5px] -left-[5px] hidden font-mono text-[10px] leading-none text-[#A59F8F] select-none sm:block"
        >
          +
        </span>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-[5px] -bottom-[5px] hidden font-mono text-[10px] leading-none text-[#A59F8F] select-none sm:block"
        >
          +
        </span>

        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onTabChange('upload')}
            className="flex cursor-pointer items-center gap-2.5 text-left transition-opacity hover:opacity-80"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#114433] bg-[#175943] text-white shadow-[0_1px_0_rgba(22,22,20,0.18)]">
              <BrainCircuit className="h-4 w-4" />
            </span>
            <span className="font-display text-lg font-semibold tracking-tight text-[#161614]">
              ChatPsyche
            </span>
          </button>

          {passcodeRequired && (
            <button
              type="button"
              onClick={onOpenPasscodeModal}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition lg:hidden ${
                passcodeUnlocked
                  ? 'border-[#CBE0D6] bg-[#E8F2ED] text-[#114433]'
                  : 'border-[#FCD34D] bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A]'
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
                  Unlock
                </>
              )}
            </button>
          )}
        </div>

        <nav
          aria-label="Primary navigation"
          className="grid grid-cols-4 gap-1 rounded-xl border border-[#DCD8CC] bg-[#ECE9E0] p-1 sm:flex sm:items-center"
        >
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
                className={`inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium whitespace-nowrap transition sm:gap-1.5 sm:px-3 sm:text-sm ${
                  isActive
                    ? 'border border-[#C6C1B3] bg-[#FCFBF8] text-[#161614] shadow-[0_1px_2px_rgba(22,22,20,0.06)]'
                    : disabled
                      ? 'cursor-not-allowed text-[#9C998F]'
                      : 'text-[#525049] hover:text-[#161614]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {(hasChat && chatMode) || passcodeRequired ? (
          <div className="hidden items-center gap-2 lg:flex">
            {hasChat && chatMode && (
              <div className="flex items-center gap-2 rounded-lg border border-[#D8D4C9] bg-[#FCFBF8] px-2.5 py-1.5 text-xs text-[#525049]">
                {chatMode === 'group' ? (
                  <Users className="h-3.5 w-3.5 text-[#175943]" />
                ) : (
                  <UserCheck className="h-3.5 w-3.5 text-[#175943]" />
                )}
                <span className="max-w-[130px] truncate font-medium text-[#161614]">
                  {sourceName}
                </span>
                <span className="text-[#C6C1B3]">·</span>
                <span className="font-mono tabular-nums text-[#525049]">
                  {messageCount?.toLocaleString()}
                </span>
              </div>
            )}

            {passcodeRequired && (
              <button
                type="button"
                onClick={onOpenPasscodeModal}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  passcodeUnlocked
                    ? 'border-[#CBE0D6] bg-[#E8F2ED] text-[#114433]'
                    : 'border-[#FCD34D] bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A]'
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
                    Passcode
                  </>
                )}
              </button>
            )}
          </div>
        ) : null}
      </div>
    </header>
  );
}
