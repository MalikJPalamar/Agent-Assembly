'use strict';

const { createScheduler } = require('../src/s02/syncScheduler');

describe('s02 syncScheduler', () => {
  test('registerJob returns job with defaults and throws on duplicate', () => {
    const sched = createScheduler();
    const job = sched.registerJob('job1', { intervalMs: 1000, userId: 'u1', provider: 'fitbit' });
    expect(job.id).toBe('job1');
    expect(job.intervalMs).toBe(1000);
    expect(job.userId).toBe('u1');
    expect(job.provider).toBe('fitbit');
    expect(job.lastRunAt).toBeNull();
    expect(job.paused).toBe(false);
    expect(job.runCount).toBe(0);

    expect(() => sched.registerJob('job1', { intervalMs: 2000 })).toThrow(/already registered/);
  });

  test('registerJob validates id and intervalMs', () => {
    const sched = createScheduler();
    expect(() => sched.registerJob('', { intervalMs: 1000 })).toThrow(/non-empty string/);
    expect(() => sched.registerJob('x', { intervalMs: 0 })).toThrow(/positive finite/);
    expect(() => sched.registerJob('x', { intervalMs: -5 })).toThrow(/positive finite/);
    expect(() => sched.registerJob('x', { intervalMs: NaN })).toThrow(/positive finite/);
  });

  test('isDue is true for a never-run job and false before interval elapses', () => {
    const sched = createScheduler();
    sched.registerJob('job1', { intervalMs: 1000 });
    expect(sched.isDue('job1', 0)).toBe(true);

    sched.recordRun('job1', 1000);
    expect(sched.isDue('job1', 1500)).toBe(false);
    expect(sched.isDue('job1', 2000)).toBe(true);
  });

  test('isDue and other operations throw for unknown job ids', () => {
    const sched = createScheduler();
    expect(() => sched.isDue('missing')).toThrow(/Unknown job/);
    expect(() => sched.recordRun('missing')).toThrow(/Unknown job/);
    expect(() => sched.pause('missing')).toThrow(/Unknown job/);
    expect(() => sched.resume('missing')).toThrow(/Unknown job/);
    expect(() => sched.removeJob('missing')).toThrow(/Unknown job/);
    expect(() => sched.getJob('missing')).toThrow(/Unknown job/);
    expect(() => sched.nextRunAt('missing')).toThrow(/Unknown job/);
  });

  test('getDueJobs returns only jobs that are due, excluding paused ones', () => {
    const sched = createScheduler();
    sched.registerJob('a', { intervalMs: 1000 });
    sched.registerJob('b', { intervalMs: 1000 });
    sched.registerJob('c', { intervalMs: 1000 });

    sched.recordRun('a', 0);
    sched.recordRun('b', 0);
    sched.pause('c');

    const due = sched.getDueJobs(1000);
    const ids = due.map((j) => j.id).sort();
    expect(ids).toEqual(['a', 'b']);
  });

  test('pause excludes a job from due jobs and resume re-includes it', () => {
    const sched = createScheduler();
    sched.registerJob('a', { intervalMs: 100 });
    expect(sched.isDue('a', 0)).toBe(true);

    sched.pause('a');
    expect(sched.isDue('a', 0)).toBe(false);

    sched.resume('a');
    expect(sched.isDue('a', 0)).toBe(true);
  });

  test('recordRun updates lastRunAt and increments runCount', () => {
    const sched = createScheduler();
    sched.registerJob('a', { intervalMs: 100 });
    const r1 = sched.recordRun('a', 10);
    expect(r1.lastRunAt).toBe(10);
    expect(r1.runCount).toBe(1);

    const r2 = sched.recordRun('a', 20);
    expect(r2.lastRunAt).toBe(20);
    expect(r2.runCount).toBe(2);
  });

  test('removeJob removes the job so subsequent operations throw', () => {
    const sched = createScheduler();
    sched.registerJob('a', { intervalMs: 100 });
    expect(sched.removeJob('a')).toBe(true);
    expect(() => sched.getJob('a')).toThrow(/Unknown job/);
  });

  test('listJobs returns all registered jobs as copies', () => {
    const sched = createScheduler();
    sched.registerJob('a', { intervalMs: 100 });
    sched.registerJob('b', { intervalMs: 200 });
    const list = sched.listJobs();
    expect(list).toHaveLength(2);
    const ids = list.map((j) => j.id).sort();
    expect(ids).toEqual(['a', 'b']);

    // mutating returned copy should not affect internal state
    list[0].paused = true;
    const fresh = sched.listJobs();
    expect(fresh.every((j) => j.paused === false)).toBe(true);
  });

  test('nextRunAt returns null for never-run or paused jobs, else lastRunAt + interval', () => {
    const sched = createScheduler();
    sched.registerJob('a', { intervalMs: 500 });
    expect(sched.nextRunAt('a')).toBeNull();

    sched.recordRun('a', 1000);
    expect(sched.nextRunAt('a')).toBe(1500);

    sched.pause('a');
    expect(sched.nextRunAt('a')).toBeNull();
  });

  test('getJob and listJobs return defensive copies not linked to internal state', () => {
    const sched = createScheduler();
    sched.registerJob('a', { intervalMs: 100, userId: 'u1' });
    const copy = sched.getJob('a');
    copy.userId = 'hacked';
    const fresh = sched.getJob('a');
    expect(fresh.userId).toBe('u1');
  });
});

