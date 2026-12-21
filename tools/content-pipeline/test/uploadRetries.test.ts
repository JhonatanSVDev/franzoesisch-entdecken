import { describe, expect, it } from 'vitest';
import { UPLOAD_RETRY_DELAYS_MS, withRetries } from '../src/publishContent';

describe('withRetries (R2 uploads survive a passing 502)', () => {
  it('retries after a failure and returns the first success, waiting the given delays', async () => {
    const waitedDelaysMs: number[] = [];
    let attemptCount = 0;
    const result = await withRetries(
      async () => {
        attemptCount += 1;
        if (attemptCount < 3) throw new Error('502: Bad Gateway');
        return 'subido';
      },
      [5, 7, 9],
      async (delayMs) => void waitedDelaysMs.push(delayMs),
    );
    expect(result).toBe('subido');
    expect(attemptCount).toBe(3);
    expect(waitedDelaysMs).toEqual([5, 7]);
  });

  it('throws the last error once every attempt failed', async () => {
    let attemptCount = 0;
    await expect(
      withRetries(
        async () => {
          attemptCount += 1;
          throw new Error(`fallo ${attemptCount}`);
        },
        [1, 1],
        async () => undefined,
      ),
    ).rejects.toThrow('fallo 3');
    expect(attemptCount).toBe(3);
  });

  it('does not wait at all when the first attempt works', async () => {
    const waitedDelaysMs: number[] = [];
    await withRetries(async () => 'ok', UPLOAD_RETRY_DELAYS_MS, async (delayMs) => void waitedDelaysMs.push(delayMs));
    expect(waitedDelaysMs).toEqual([]);
    expect(UPLOAD_RETRY_DELAYS_MS.length).toBeGreaterThanOrEqual(3);
  });
});
