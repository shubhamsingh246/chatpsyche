import { useState, type FormEvent } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Info,
  MessageSquareText,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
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
  'Are there signs of breadcrumbing, avoidance, or guilt-tripping?',
  'How do apologies and conflict repair work between us?',
];

const GROUP_STARTERS = [
  'Who secretly dislikes whom in this group?',
  'Who is the glue vs. the dominator in this group?',
  'What cliques exist and is anyone getting excluded?',
  'When did group conflict peak and who ended conversations?',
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
      const retrieved = await chatWorkerClient.searchMessages(question, 90);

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
      }
      setError(
        err instanceof Error ? err.message : 'Unable to answer your question right now.'
      );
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
    <div className="mx-auto flex max-w-5xl flex-col gap-5 px-4 py-8 sm:px-6">
      {/* Header & Grounding Strip */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800/80 bg-slate-900/75 p-5 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold text-white">
            <MessageSquareText className="h-5 w-5 text-emerald-400" />
            Ask Anything — Local Evidence Q&amp;A
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Ask in English or Hinglish. Your browser retrieves up to 90 relevant messages locally
            via TF-IDF + date/participant search before querying the AI analyst.
          </p>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-slate-950/70 px-3 py-2 text-xs ring-1 ring-slate-800">
          <input
            type="checkbox"
            checked={anonymize}
            onChange={(e) => onToggleAnonymize(e.target.checked)}
            className="h-3.5 w-3.5 accent-emerald-500"
          />
          <ShieldCheck
            className={`h-4 w-4 ${anonymize ? 'text-emerald-400' : 'text-slate-500'}`}
          />
          <span className="font-medium text-slate-200">
            Anonymizer {anonymize ? 'ON' : 'OFF'}
          </span>
        </label>
      </div>

      {/* Starter Chips */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
          <Sparkles className="h-3.5 w-3.5 text-amber-400" />
          <span>Suggested questions for {chat.telemetry.mode === 'group' ? 'Group Chat' : '1-on-1 Chat'}:</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {starters.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={isLoading}
              onClick={() => void askQuestion(chip)}
              className="rounded-xl border border-slate-700/80 bg-slate-900/80 px-3 py-1.5 text-xs text-slate-200 transition hover:border-emerald-500/40 hover:bg-slate-800 disabled:opacity-50"
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      {/* Conversation Thread */}
      <div className="min-h-[340px] space-y-4 rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4 sm:p-6">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-400 ring-1 ring-emerald-500/25">
              <Search className="h-5 w-5" />
            </div>
            <p className="mt-3 text-sm font-medium text-white">
              Ask any question about {chat.sourceName}
            </p>
            <p className="mt-1 max-w-md text-xs text-slate-400">
              Try asking about specific months (e.g. &ldquo;What happened in March?&rdquo;),
              specific participants, apology sincerity, or why a silence gap occurred.
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`max-w-3xl rounded-2xl px-4 py-3 text-sm ${
                  msg.role === 'user'
                    ? 'bg-emerald-500/15 text-emerald-50 ring-1 ring-emerald-500/30'
                    : 'w-full border border-slate-800 bg-slate-950/75 text-slate-200'
                }`}
              >
                {msg.role === 'user' ? (
                  <p>{msg.content}</p>
                ) : (
                  <div className="space-y-3">
                    {msg.retrievedContexts && (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2 text-[11px] text-slate-400">
                        <span className="inline-flex items-center gap-1.5 text-emerald-300">
                          <Search className="h-3 w-3" />
                          Grounded in {msg.retrievedContexts.length} locally retrieved messages + telemetry
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleEvidence(msg.id)}
                          className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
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
                      <div className="max-h-48 overflow-y-auto rounded-xl bg-slate-900/90 p-3 text-[11px] text-slate-300 ring-1 ring-slate-800">
                        {msg.retrievedContexts.map((ctx) => (
                          <div key={ctx.id} className="border-b border-slate-800/50 py-1 last:border-none">
                            <span className="text-slate-500">[{ctx.timeLabel}]</span>{' '}
                            <strong className="text-emerald-300">{ctx.sender}:</strong>{' '}
                            <span>{ctx.text}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    <article className="psych-prose max-w-none text-sm">
                      <Markdown remarkPlugins={[remarkGfm]}>
                        {msg.content || '*Searching local chat evidence and analyzing...*'}
                      </Markdown>
                    </article>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* Input Bar */}
      <form onSubmit={handleSubmit} className="flex gap-2.5">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={isLoading}
          placeholder="Ask in English or Hinglish (e.g. 'March mein fight kyu hui thi?')..."
          className="flex-1 rounded-2xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 focus:outline-none disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={isLoading || !input.trim()}
          className="inline-flex items-center gap-2 rounded-2xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          <span className="hidden sm:inline">{isLoading ? 'Thinking...' : 'Ask'}</span>
        </button>
      </form>

      <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
        <Info className="h-3.5 w-3.5 shrink-0" />
        Non-clinical behavioral reflection based strictly on your chat telemetry and retrieved excerpts.
      </p>
    </div>
  );
}
