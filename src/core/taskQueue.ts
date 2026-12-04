export class TaskCancelledError extends Error {
  constructor(message = '下载任务已取消') {
    super(message);
    this.name = 'TaskCancelledError';
  }
}

export class TaskTimeoutError extends Error {
  constructor(message = '请求超时') {
    super(message);
    this.name = 'TaskTimeoutError';
  }
}

export interface QueueOptions<T, R> {
  concurrency: number;
  timeoutMs: number;
  maxRetries: number;
  retryDelayMs?: number;
  signal?: AbortSignal;
  worker: (item: T, signal: AbortSignal) => Promise<R>;
  onItemComplete?: (index: number, result: R, total: number) => void;
}

/**
 * Executes an ordered list of tasks with bounded concurrency,
 * per-attempt timeout, exponential backoff retry, and cooperative cancellation.
 * Results are always returned in the original input order.
 */
export async function runTaskQueue<T, R>(
  items: readonly T[],
  options: QueueOptions<T, R>
): Promise<R[]> {
  const {
    concurrency,
    timeoutMs,
    maxRetries,
    retryDelayMs = 400,
    signal,
    worker,
    onItemComplete
  } = options;

  if (signal?.aborted) {
    throw new TaskCancelledError();
  }

  const total = items.length;
  const results = new Array<R>(total);
  let nextIndex = 0;

  const runWithRetry = async (item: T): Promise<R> => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      if (signal?.aborted) {
        throw new TaskCancelledError();
      }

      const attemptController = new AbortController();
      const onParentAbort = () => attemptController.abort(signal?.reason);
      signal?.addEventListener('abort', onParentAbort, { once: true });

      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        attemptController.abort();
      }, timeoutMs);

      try {
        return await worker(item, attemptController.signal);
      } catch (err) {
        if (signal?.aborted) {
          throw new TaskCancelledError();
        }
        lastError = timedOut ? new TaskTimeoutError(`任务超时 (${timeoutMs}ms)`) : err;
        if (attempt < maxRetries) {
          const backoff = retryDelayMs * Math.pow(2, attempt);
          await sleep(backoff, signal);
        }
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onParentAbort);
      }
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  };

  const workerCount = Math.max(1, Math.min(concurrency, total));
  const runners = Array.from({ length: workerCount }, async () => {
    while (true) {
      if (signal?.aborted) {
        throw new TaskCancelledError();
      }
      const current = nextIndex++;
      if (current >= total) {
        return;
      }
      const result = await runWithRetry(items[current]);
      results[current] = result;
      onItemComplete?.(current, result, total);
    }
  });

  await Promise.all(runners);
  return results;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new TaskCancelledError());
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new TaskCancelledError());
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}
