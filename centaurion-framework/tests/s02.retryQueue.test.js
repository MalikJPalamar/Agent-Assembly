'use strict';

const { createRetryQueue } = require('../src/s02/retryQueue');

describe('s02 retryQueue', () => {
  test('enqueue returns incrementing numeric ids', () => {
    const q = createRetryQueue();
    const id1 = q.enqueue({ a: 1 });
    const id2 = q.enqueue({ a: 2 });
    expect(typeof id1).toBe('number');
    expect(id2).toBe(id1 + 1);
  });

  test('enqueue throws on undefined payload', () => {
    const q = createRetryQueue();
    expect(() => q.enqueue(undefined)).toThrow(TypeError);
  });

  test('size reflects number of jobs in queue', () => {
    const q = createRetryQueue();
    expect(q.size()).toBe(0);
    q.enqueue({ x: 1 });
    q.enqueue({ x: 2 });
    expect(q.size()).toBe(2);
  });

  test('listPending returns jobs sorted by id with pending status', () => {
    const q = createRetryQueue();
    const id1 = q.enqueue('one');
    const id2 = q.enqueue('two');
    const pending = q.listPending();
    expect(pending.map((j) => j.id)).toEqual([id1, id2]);
    expect(pending.every((j) => j.status === 'pending')).toBe(true);
  });

  test('process marks successful jobs as completed and removes from queue', () => {
    const q = createRetryQueue();
    q.enqueue('payload-1');
    const results = q.process(() => true);
    expect(results).toHaveLength(1);
    expect(results[0].status).toBe('completed');
    expect(q.size()).toBe(0);
    expect(q.getCompleted()).toHaveLength(1);
    expect(q.getCompleted()[0].payload).toBe('payload-1');
  });

  test('process throws if handler is not a function', () => {
    const q = createRetryQueue();
    q.enqueue('x');
    expect(() => q.process(null)).toThrow(TypeError);
  });

  test('failed attempt moves job to retrying status with future nextAttemptAt', () => {
    let now = 1000;
    const q = createRetryQueue({ clock: () => now, backoffMs: (attempt) => attempt * 500 });
    q.enqueue('retry-me');
    const results = q.process(() => false);
    expect(results[0].status).toBe('retrying');
    expect(results[0].nextAttemptAt).toBe(now + 500);
    // not ready yet since clock has not advanced
    expect(q.listPending()).toHaveLength(0);
  });

  test('job becomes ready again once clock passes nextAttemptAt', () => {
    let now = 0;
    const q = createRetryQueue({ clock: () => now, backoffMs: () => 100, maxAttempts: 5 });
    q.enqueue('delayed');
    q.process(() => false);
    expect(q.listPending()).toHaveLength(0);
    now = 150;
    expect(q.listPending()).toHaveLength(1);
  });

  test('job moves to dead letter after maxAttempts consecutive failures', () => {
    let now = 0;
    const q = createRetryQueue({ clock: () => now, backoffMs: () => 10, maxAttempts: 3 });
    q.enqueue('always-fails');

    q.process(() => false);
    now += 10;
    q.process(() => false);
    now += 10;
    const results = q.process(() => false);

    expect(results[0].status).toBe('failed');
    expect(q.size()).toBe(0);
    const dead = q.getDeadLetter();
    expect(dead).toHaveLength(1);
    expect(dead[0].attempts).toBe(3);
    expect(dead[0].payload).toBe('always-fails');
  });

  test('handler throwing an error is treated as failure and lastError captured', () => {
    let now = 0;
    const q = createRetryQueue({ clock: () => now, backoffMs: () => 0, maxAttempts: 1 });
    q.enqueue('boom');
    q.process(() => {
      throw new Error('kaboom');
    });
    const dead = q.getDeadLetter();
    expect(dead).toHaveLength(1);
    expect(dead[0].lastError).toBe('kaboom');
  });

  test('getStats reports accurate pending/retrying/completed/failed counts', () => {
    let now = 0;
    const q = createRetryQueue({ clock: () => now, backoffMs: () => 5, maxAttempts: 2 });
    q.enqueue('p1'); // will succeed
    q.enqueue('p2'); // will fail then succeed
    q.enqueue('p3'); // will fail to dead letter

    const first = q.process((payload) => payload === 'p1');
    expect(first.filter((r) => r.status === 'completed')).toHaveLength(1);
    expect(first.filter((r) => r.status === 'retrying')).toHaveLength(2);

    now += 5;
    const second = q.process((payload) => payload === 'p2');
    expect(second.find((r) => r.status === 'completed')).toBeDefined();
    expect(second.find((r) => r.status === 'failed')).toBeDefined();

    const stats = q.getStats();
    expect(stats.pending).toBe(0);
    expect(stats.retrying).toBe(0);
    expect(stats.completed).toBe(2);
    expect(stats.failed).toBe(1);
  });

  test('custom backoffMs function controls delay growth', () => {
    let now = 0;
    const calls = [];
    const backoffMs = (attempt) => {
      calls.push(attempt);
      return attempt * 1000;
    };
    const q = createRetryQueue({ clock: () => now, backoffMs, maxAttempts: 4 });
    q.enqueue('watch-backoff');
    q.process(() => false);
    expect(calls).toEqual([1]);
    now += 1000;
    q.process(() => false);
    expect(calls).toEqual([1, 2]);
  });

  test('default backoffMs is exponential when not provided', () => {
    let now = 0;
    const q = createRetryQueue({ clock: () => now, maxAttempts: 5 });
    q.enqueue('exp-backoff');
    const r1 = q.process(() => false);
    expect(r1[0].nextAttemptAt).toBe(now + 200); // 2^1 * 100
    now += 200;
    const r2 = q.process(() => false);
    expect(r2[0].nextAttemptAt).toBe(now + 400); // 2^2 * 100
  });

  test('getCompleted and getDeadLetter return copies not live references', () => {
    const q = createRetryQueue({ maxAttempts: 1 });
    q.enqueue('done');
    q.process(() => true);
    const completedList = q.getCompleted();
    completedList[0].payload = 'mutated';
    expect(q.getCompleted()[0].payload).toBe('done');
  });

  test('process with no pending jobs returns empty results array', () => {
    const q = createRetryQueue();
    expect(q.process(() => true)).toEqual([]);
  });

  test('multiple enqueues preserve independent payloads through processing', () => {
    const q = createRetryQueue();
    q.enqueue({ id: 'a' });
    q.enqueue({ id: 'b' });
    q.enqueue({ id: 'c' });
    const results = q.process(() => true);
    expect(results).toHaveLength(3);
    expect(q.getCompleted().map((j) => j.payload.id).sort()).toEqual(['a', 'b', 'c']);
  });
});

