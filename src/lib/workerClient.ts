import type {
  ProcessedChatState,
  RetrievedMessageContext,
  SignalKind,
  SignalMessageEvidence,
  WorkerProgressStage,
} from '../types/chat';
import type { WorkerInboundMessage, WorkerOutboundMessage } from '../workers/chatProcessor.worker';

type PendingRequest = {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  onProgress?: (stage: WorkerProgressStage, progress: number) => void;
};

class ChatWorkerClient {
  private worker: Worker | null = null;
  private pending = new Map<string, PendingRequest>();
  private seq = 0;

  private ensureWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(
        new URL('../workers/chatProcessor.worker.ts', import.meta.url),
        { type: 'module' }
      );
      this.worker.onmessage = (event: MessageEvent<WorkerOutboundMessage>) => {
        const msg = event.data;
        const entry = this.pending.get(msg.id);
        if (!entry) return;

        if (msg.type === 'PROGRESS') {
          entry.onProgress?.(msg.stage, msg.progress);
          return;
        }

        this.pending.delete(msg.id);
        if (msg.type === 'ERROR') {
          entry.reject(new Error(msg.error));
        } else if (msg.type === 'PROCESSED') {
          entry.resolve({
            ...msg.result,
            loadedAt: Date.now(),
          } satisfies ProcessedChatState);
        } else if (msg.type === 'SEARCH_RESULT') {
          entry.resolve(msg.contexts);
        } else if (msg.type === 'SIGNAL_MESSAGES_RESULT') {
          entry.resolve(msg.messages);
        }
      };
      this.worker.onerror = (err) => {
        const message = err.message || 'Chat processing worker encountered an error.';
        for (const [, entry] of this.pending) {
          entry.reject(new Error(message));
        }
        this.pending.clear();
      };
    }
    return this.worker;
  }

  private call<T>(
    message: Omit<WorkerInboundMessage, 'id'> & { payload: unknown },
    transferables: Transferable[] = [],
    onProgress?: (stage: WorkerProgressStage, progress: number) => void
  ): Promise<T> {
    const worker = this.ensureWorker();
    const id = `req_${++this.seq}_${Date.now()}`;

    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, {
        resolve: resolve as (v: unknown) => void,
        reject,
        onProgress,
      });
      worker.postMessage({ id, ...message } as WorkerInboundMessage, transferables);
    });
  }

  async processFile(
    file: File,
    onProgress?: (stage: WorkerProgressStage, progress: number) => void
  ): Promise<ProcessedChatState> {
    const buffer = await file.arrayBuffer();
    return this.call<ProcessedChatState>(
      {
        type: 'PROCESS_BUFFER',
        payload: { buffer, fileName: file.name },
      },
      [buffer],
      onProgress
    );
  }

  processRawText(
    rawText: string,
    sourceName: string,
    onProgress?: (stage: WorkerProgressStage, progress: number) => void
  ): Promise<ProcessedChatState> {
    return this.call<ProcessedChatState>(
      {
        type: 'PROCESS_TEXT',
        payload: { rawText, sourceName },
      },
      [],
      onProgress
    );
  }

  searchMessages(query: string, limit = 180): Promise<RetrievedMessageContext[]> {
    return this.call<RetrievedMessageContext[]>({
      type: 'SEARCH',
      payload: { query, limit },
    });
  }

  getSignalMessages(
    sender: string,
    signal: SignalKind,
    limit = 500
  ): Promise<SignalMessageEvidence[]> {
    return this.call<SignalMessageEvidence[]>({
      type: 'GET_SIGNAL_MESSAGES',
      payload: { sender, signal, limit },
    });
  }
}

export const chatWorkerClient = new ChatWorkerClient();
