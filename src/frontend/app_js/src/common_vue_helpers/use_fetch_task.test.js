import { describe, it, expect, vi } from 'vitest';

import useFetchTask from './use_fetch_task.js';

describe('useFetchTask', () => {
  it('stores the result, forwards args, and marks the task as run', async () => {
    const run = vi.fn(async () => ({ ok: true }));
    const task = useFetchTask(run);

    expect(task.notReady.value).toBe(true);

    const result = await task.execute('a', 'b');

    expect(run).toHaveBeenCalledWith('a', 'b');
    expect(result).toEqual({ ok: true });
    expect(task.data.value).toEqual({ ok: true });
    expect(task.isBusy.value).toBe(false);
    expect(task.hasRun.value).toBe(true);
    expect(task.notReady.value).toBe(false);
  });

  it('captures the error, rethrows, and leaves the task out of the notReady state', async () => {
    const run = vi.fn(async () => { throw new Error('boom'); });
    const task = useFetchTask(run);

    await expect(task.execute()).rejects.toThrow('boom');

    expect(task.error.value).toBeInstanceOf(Error);
    expect(task.error.value.message).toBe('boom');
    expect(task.hasRun.value).toBe(false);
    expect(task.notReady.value).toBe(false); // error state, not "still querying"
  });

  it('reset clears back to the initial state', async () => {
    const run = vi.fn(async () => 42);
    const task = useFetchTask(run);
    await task.execute();

    task.reset();

    expect(task.data.value).toBeUndefined();
    expect(task.error.value).toBe('');
    expect(task.hasRun.value).toBe(false);
    expect(task.notReady.value).toBe(true);
  });

  it('treats a falsy/empty result as a successful run', async () => {
    const task = useFetchTask(async () => '');
    await task.execute();

    expect(task.data.value).toBe('');
    expect(task.hasRun.value).toBe(true);
    expect(task.notReady.value).toBe(false);
  });
});
