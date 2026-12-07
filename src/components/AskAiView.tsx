import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  MessageSquareText,
  Search,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { SafeMarkdown } from './MarkdownContent';
import { ApiRequestError, streamChatQA } from '../lib/apiClient';
import { chatWorkerClient } from '../lib/workerClient';
import type {
  ChatHistoryTurn,
  ProcessedChatState,
  RelationshipContext,
  RetrievedMessageContext,
} from '../types/chat';

export interface AskAiMessageItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  retrievedContexts?: RetrievedMessageContext[];
}

interface AskAiViewProps {
  chat: ProcessedChatState;
  anonymize: boolean;
  onToggleAnonymize: (val: boolean) => void;
  relationshipContext: RelationshipContext;
  messages: AskAiMessageItem[];
  onMessagesChange: (updater: (prev: AskAiMessageItem[]) => AskAiMessageItem[]) => void;
  onRequirePasscode: () => void;
}

const ONE_ON_ONE_STARTERS = [
  'Who takes more effort and who is toxic?',
  'When did the vibe change?',
  'Are there signs of breadcrumbing or avoidance?',
  'How do apologies work between us?',
  'Who shows genuine affection and what are our green flags?',
  'What attachment styles do each of us show in this chat?',
  'What causes our longest silence gaps and who breaks them?',
  'Who double-texts or chases more vs. leaving dry replies?',
  'Are there Gottman red flags like defensiveness, criticism, or stonewalling?',
  'How do late-night vs. daytime conversations differ between us?',
  'Who holds the power in plan-making and emotional vulnerability?',
  'What blunt reality check and next steps should I take from this chat?',
];

const GROUP_STARTERS = [
  'Who secretly dislikes whom in this group?',
  'Who is the glue vs. the dominator?',
  'What cliques exist here?',
  'When did group conflict peak?',
  'How do apologies and post-fight repair happen in this group?',
  'Who brings warmth, humor, and genuine support to the chat?',
  'Who are the silent lurkers vs. conversation killers before long silences?',
  'Are certain members being ignored, sidelined, or ganged up on?',
  'How did monthly participation and reply speed evolve over time?',
  'Who dominates late-night chats vs. daytime planning?',
  'Who sends long paragraphs or double-texts without getting replies?',
  'What unfiltered reality check would make this group healthier?',
];

export function AskAiView({
  chat,
  anonymize,
  onToggleAnonymize,
  relationshipContext,
  messages,
  onMessagesChange,
  onRequirePasscode,
}: AskAiViewProps) {
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedEvidenceIds, setExpandedEvidenceIds] = useState<Record<string, boolean>>({});

  const starters =
    chat.telemetry.mode === 'group' ? GROUP_STARTERS : ONE_ON_ONE_STARTERS;

  const askQuestion = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || isLoading) return;

    setIsLoading(true);
    setError(null);
    setInput('');

    const userMsgId = `u_${Date.now()}`;
    const assistantMsgId = `a_${Date.now() + 1}`;

    const historyBefore: ChatHistoryTurn[] = messages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    try {
      const retrieved = await chatWorkerClient.searchMessages(question, 180);

      onMessagesChange((prev) => [
        ...prev,
        { id: userMsgId, role: 'user', content: question },
        {
          id: assistantMsgId,
          role: 'assistant',
          content: '',
          retrievedContexts: retrieved,
        },
      ]);

      await streamChatQA({
        chat,
        question,
        relevantMessages: retrieved,
        history: historyBefore,
        relationshipContext,
        anonymize,
        onChunk: (displayText) => {
          onMessagesChange((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId ? { ...m, content: displayText } : m
            )
          );
        },
      });
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 401) {
        onRequirePasscode();
        setError(err.message);
      } else {
        setError('Please wait for 60 seconds before requesting another response.');
      }
      onMessagesChange((prev) =>
        prev.filter((m) => !(m.id === assistantMsgId && !m.content))
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void askQuestion(input);
  };

  const toggleEvidence = (id: string) => {
    setExpandedEvidenceIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="animate-view-enter mx-auto flex min-w-0 max-w-4xl flex-col gap-5 px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCD8CC] pb-4">
        <h1 className="font-display flex items-center gap-2 text-xl font-semibold tracking-tight text-[#161614]">
          <MessageSquareText className="h-5 w-5 text-[#175943]" />
          Ask AI
        </h1>

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#D8D4C9] bg-[#FCFBF8] px-3 py-1.5 text-xs">
          <input
            type="checkbox"
            checked={anonymize}
            onChange={(e) => onToggleAnonymize(e.target.checked)}
            className="h-3.5 w-3.5 accent-[#175943]"
          />
          <ShieldCheck
            className={`h-3.5 w-3.5 ${anonymize ? 'text-[#175943]' : 'text-[#737067]'}`}
          />
          <span className="font-medium text-[#161614]">
            Anonymizer {anonymize ? 'ON' : 'OFF'}
          </span>
        </label>
      </div>

      {/* Starter Chips */}
      <div className="flex flex-wrap gap-2">
        {starters.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={isLoading}
            onClick={() => void askQuestion(chip)}
            className="cursor-pointer rounded-lg border border-[#D8D4C9] bg-[#FCFBF8] px-3 py-1.5 text-xs font-medium text-[#525049] shadow-[0_1px_0_rgba(22,22,20,0.04)] transition hover:border-[#175943] hover:text-[#161614] disabled:opacity-50"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Ruled Paper Conversation Sheet */}
      <div className="paper-sheet paper-ruled min-h-[340px] min-w-0 space-y-4 overflow-hidden rounded-2xl p-4 sm:p-6">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#D8D4C9] bg-[#F7F5EF] text-[#175943]">
              <Search className="h-4 w-4" />
            </div>
            <p className="mt-3 text-sm font-semibold text-[#161614]">
              Ask anything about {chat.sourceName}
            </p>
            <p className="mt-1 text-xs text-[#525049]">
              Try &ldquo;What happened in March?&rdquo; or &ldquo;Who initiates more?&rdquo;
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex min-w-0 flex-col ${
                msg.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`min-w-0 max-w-full overflow-hidden rounded-2xl px-4 py-3 text-sm ${
                  msg.role === 'user'
                    ? 'border border-[#CBE0D6] bg-[#E8F2ED] text-[#114433] sm:max-w-3xl'
                    : 'w-full border border-[#DCD8CC] bg-[#FCFBF8] text-[#161614] sm:max-w-3xl'
                }`}
              >
                {msg.role === 'user' ? (
                  <p className="break-words [overflow-wrap:anywhere]">{msg.content}</p>
                ) : (
                  <div className="min-w-0 space-y-3">
                    {msg.retrievedContexts && (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCD8CC] pb-2 text-[11px] text-[#525049]">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[#114433]">
                          <Search className="h-3 w-3 shrink-0" />
                          {msg.retrievedContexts.length >= chat.messagesCount
                            ? `Full chat (${msg.retrievedContexts.length} messages) + telemetry`
                            : `${msg.retrievedContexts.length} matched messages + telemetry`}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleEvidence(msg.id)}
                          className="inline-flex cursor-pointer items-center gap-1 font-medium text-[#525049] hover:text-[#161614]"
                        >
                          {expandedEvidenceIds[msg.id] ? (
                            <>
                              Hide Context <ChevronUp className="h-3 w-3" />
                            </>
                          ) : (
                            <>
                              Inspect Context <ChevronDown className="h-3 w-3" />
                            </>
                          )}
                        </button>
                      </div>
                    )}

                    {msg.retrievedContexts && expandedEvidenceIds[msg.id] && (
                      <div className="max-h-48 overflow-x-hidden overflow-y-auto rounded-lg border border-[#DCD8CC] bg-[#F7F5EF] p-3 text-[11px] text-[#2C2C27] break-words [overflow-wrap:anywhere]">
                        {msg.retrievedContexts.map((ctx) => (
                          <div
                            key={ctx.id}
                            className="border-b border-[#DCD8CC]/60 py-1.5 last:border-none"
                          >
                            <span className="font-mono text-[#737067]">[{ctx.timeLabel}]</span>{' '}
                            <strong className="text-[#114433]">{ctx.sender}:</strong>{' '}
                            <span>{ctx.text}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    <article className="psych-prose w-full min-w-0 max-w-none text-sm">
                      <SafeMarkdown
                        content={msg.content || '*Searching evidence and analyzing...*'}
                      />
                    </article>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs text-[#991B1B]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span className="min-w-0 break-words">{error}</span>
        </div>
      )}

      {/* Input Bar */}
      <form onSubmit={handleSubmit} className="flex min-w-0 gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={isLoading}
          placeholder="Ask in English or Hinglish..."
          className="min-w-0 flex-1 rounded-xl border border-[#C6C1B3] bg-[#FCFBF8] px-4 py-3 text-sm text-[#161614] placeholder-[#737067] focus:border-[#175943] focus:outline-none disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={isLoading || !input.trim()}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-[#175943] px-5 py-3 text-sm font-semibold text-white shadow-[0_1px_0_rgba(22,22,20,0.2)] transition hover:bg-[#114433] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          <span className="hidden sm:inline">{isLoading ? 'Thinking...' : 'Ask'}</span>
        </button>
      </form>
    </div>
  );
}
