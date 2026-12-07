import { collectSignalMessagesForSender, computeChatTelemetry } from '../lib/analytics';
import { buildStratifiedSampleBundle } from '../lib/sampler';
import { buildSearchIndex, retrieveRelevantContexts, type LocalSearchIndex } from '../lib/search';
import { extractChatTextFromBuffer, parseWhatsAppChat } from '../lib/whatsappParser';
import type { ParsedMessage, SignalKind, WorkerProgressStage } from '../types/chat';

export type WorkerInboundMessage =
  | {
      id: string;
      type: 'PROCESS_BUFFER';
      payload: { buffer: ArrayBuffer; fileName: string };
    }
  | {
      id: string;
      type: 'PROCESS_TEXT';
      payload: { rawText: string; sourceName: string };
    }
  | {
      id: string;
      type: 'SEARCH';
      payload: { query: string; limit?: number };
    }
  | {
      id: string;
      type: 'GET_SIGNAL_MESSAGES';
      payload: { sender: string; signal: SignalKind; limit?: number };
    };

export type WorkerOutboundMessage =
  | {
      id: string;
      type: 'PROGRESS';
      stage: WorkerProgressStage;
      progress: number;
    }
  | {
      id: string;
      type: 'PROCESSED';
      result: {
        sourceName: string;
        parseStats: ReturnType<typeof parseWhatsAppChat>['stats'];
        telemetry: ReturnType<typeof computeChatTelemetry>;
        messagesCount: number;
        sampledBundle: ReturnType<typeof buildStratifiedSampleBundle>;
      };
    }
  | {
      id: string;
      type: 'SEARCH_RESULT';
      contexts: ReturnType<typeof retrieveRelevantContexts>;
    }
  | {
      id: string;
      type: 'SIGNAL_MESSAGES_RESULT';
      messages: ReturnType<typeof collectSignalMessagesForSender>;
    }
  | {
      id: string;
      type: 'ERROR';
      error: string;
    };

let cachedMessages: ParsedMessage[] = [];
let cachedIndex: LocalSearchIndex | null = null;

function postProgress(id: string, stage: WorkerProgressStage, progress: number) {
  const msg: WorkerOutboundMessage = { id, type: 'PROGRESS', stage, progress };
  self.postMessage(msg);
}

function runPipeline(id: string, rawText: string, sourceName: string) {
  postProgress(id, 'parsing', 10);
  const parseResult = parseWhatsAppChat(rawText, (pct) => {
    postProgress(id, 'parsing', Math.max(10, Math.round(pct * 0.45)));
  });

  if (parseResult.messages.length === 0) {
    throw new Error(
      'Could not find any valid WhatsApp messages. Please make sure you exported the chat as a .txt or .zip file from WhatsApp.'
    );
  }

  postProgress(id, 'analyzing', 55);
  const telemetry = computeChatTelemetry(parseResult.messages, parseResult.stats, (pct) => {
    postProgress(id, 'analyzing', 55 + Math.round(pct * 0.2));
  });

  postProgress(id, 'indexing', 75);
  const index = buildSearchIndex(parseResult.messages, (pct) => {
    postProgress(id, 'indexing', 75 + Math.round(pct * 0.15));
  });

  postProgress(id, 'sampling', 92);
  const sampledBundle = buildStratifiedSampleBundle(parseResult.messages, telemetry);

  cachedMessages = parseResult.messages;
  cachedIndex = index;

  postProgress(id, 'done', 100);

  const response: WorkerOutboundMessage = {
    id,
    type: 'PROCESSED',
    result: {
      sourceName,
      parseStats: parseResult.stats,
      telemetry,
      messagesCount: parseResult.messages.length,
      sampledBundle,
    },
  };
  self.postMessage(response);
}

self.onmessage = async (event: MessageEvent<WorkerInboundMessage>) => {
  const msg = event.data;
  try {
    if (msg.type === 'PROCESS_BUFFER') {
      postProgress(msg.id, 'extracting', 4);
      const { text, extractedFileName } = await extractChatTextFromBuffer(
        msg.payload.buffer,
        msg.payload.fileName
      );
      runPipeline(msg.id, text, extractedFileName || msg.payload.fileName);
    } else if (msg.type === 'PROCESS_TEXT') {
      runPipeline(msg.id, msg.payload.rawText, msg.payload.sourceName);
    } else if (msg.type === 'SEARCH') {
      if (!cachedIndex || cachedMessages.length === 0) {
        throw new Error('No chat is currently loaded in local memory.');
      }
      const contexts = retrieveRelevantContexts(
        msg.payload.query,
        cachedMessages,
        cachedIndex,
        msg.payload.limit ?? 90
      );
      const response: WorkerOutboundMessage = {
        id: msg.id,
        type: 'SEARCH_RESULT',
        contexts,
      };
      self.postMessage(response);
    } else if (msg.type === 'GET_SIGNAL_MESSAGES') {
      if (cachedMessages.length === 0) {
        throw new Error('No chat is currently loaded in local memory.');
      }
      const messages = collectSignalMessagesForSender(
        cachedMessages,
        msg.payload.sender,
        msg.payload.signal,
        msg.payload.limit ?? 500
      );
      const response: WorkerOutboundMessage = {
        id: msg.id,
        type: 'SIGNAL_MESSAGES_RESULT',
        messages,
      };
      self.postMessage(response);
    }
  } catch (err) {
    const errorMsg: WorkerOutboundMessage = {
      id: msg.id,
      type: 'ERROR',
      error: err instanceof Error ? err.message : 'Unexpected processing error',
    };
    self.postMessage(errorMsg);
  }
};
