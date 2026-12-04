import { describe, expect, it } from 'vitest';
import {
  runTaskQueue,
  TaskCancelledError,
  TaskTimeoutError
} from '../../src/core/taskQueue';

describe('runTaskQueue', () => {
  it('preserves input order while bounding concurrency', async () => {
    let active = 0;
    let maxActive = 0;

    const results = await runTaskQueue([1, 2, 3, 4, 5, 6], {
      concurrency: 2,
      timeoutMs: 1000,
      maxRetries: 0,
      worker: async (item) => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await new Promise((r) => setTimeout(r, (7 - item) * 10));
        active -= 1;
        return item * 10;
      }
    });

    expect(maxActive).toBeLessThanOrEqual(2);
    expect(results).toEqual([10, 20, 30, 40, 50, 60]);
  });

  it('retries failed tasks up to maxRetries', async () => {
    let attempts = 0;
    const results = await runTaskQueue(['a'], {
      concurrency: 1,
      timeoutMs: 500,
      maxRetries: 2,
      retryDelayMs: 10,
      worker: async (item) => {
        attempts += 1;
        if (attempts < 3) {
          throw new Error('transient');
        }
        return `${item}-ok`;
      }
    });

    expect(attempts).toBe(3);
    expect(results).toEqual(['a-ok']);
  });

  it('throws TaskTimeoutError when a task exceeds timeoutMs', async () => {
    await expect(
      runTaskQueue(['slow'], {
        concurrency: 1,
        timeoutMs: 25,
        maxRetries: 0,
        worker: async (_item, signal) =>
          new Promise((_resolve, reject) => {
            signal.addEventListener('abort', () => reject(new Error('aborted')));
          })
      })
    ).rejects.toBeInstanceOf(TaskTimeoutError);
  });

  it('cancels immediately on AbortSignal', async () => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 15);

    await expect(
      runTaskQueue([1, 2, 3, 4], {
        concurrency: 1,
        timeoutMs: 1000,
        maxRetries: 0,
        signal: controller.signal,
        worker: async (item) => {
          await new Promise((r) => setTimeout(r, 50));
          return item;
        }
      })
    ).rejects.toBeInstanceOf(TaskCancelledError);
  });
});
