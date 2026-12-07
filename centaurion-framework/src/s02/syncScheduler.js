'use strict';

/**
 * syncScheduler.js - s02 Terra wearable sandbox client
 *
 * A tiny, dependency-free scheduler for deciding when per-user/per-provider
 * wearable data sync jobs are "due" to run. This is purely additive and
 * self-contained: it does not touch any existing s02 module or test file.
 */

function createScheduler() {
  const jobs = new Map();

  function assertKnown(id) {
    if (!jobs.has(id)) {
      throw new Error(`Unknown job: ${id}`);
    }
  }

  function registerJob(id, opts = {}) {
    if (typeof id !== 'string' || id.length === 0) {
      throw new Error('Job id must be a non-empty string');
    }
    if (jobs.has(id)) {
      throw new Error(`Job already registered: ${id}`);
    }
    const intervalMs = Number(opts.intervalMs);
    if (!Number.isFinite(intervalMs) || intervalMs <= 0) {
      throw new Error('intervalMs must be a positive finite number');
    }
    const job = {
      id,
      intervalMs,
      userId: opts.userId || null,
      provider: opts.provider || null,
      lastRunAt: typeof opts.lastRunAt === 'number' ? opts.lastRunAt : null,
      paused: false,
      runCount: 0
    };
    jobs.set(id, job);
    return { ...job };
  }

  function removeJob(id) {
    assertKnown(id);
    jobs.delete(id);
    return true;
  }

  function pause(id) {
    assertKnown(id);
    jobs.get(id).paused = true;
    return { ...jobs.get(id) };
  }

  function resume(id) {
    assertKnown(id);
    jobs.get(id).paused = false;
    return { ...jobs.get(id) };
  }

  function isDue(id, now = Date.now()) {
    assertKnown(id);
    const job = jobs.get(id);
    if (job.paused) return false;
    if (job.lastRunAt === null) return true;
    return now - job.lastRunAt >= job.intervalMs;
  }

  function getDueJobs(now = Date.now()) {
    const due = [];
    for (const id of jobs.keys()) {
      if (isDue(id, now)) {
        due.push({ ...jobs.get(id) });
      }
    }
    return due;
  }

  function recordRun(id, now = Date.now()) {
    assertKnown(id);
    const job = jobs.get(id);
    job.lastRunAt = now;
    job.runCount += 1;
    return { ...job };
  }

  function getJob(id) {
    assertKnown(id);
    return { ...jobs.get(id) };
  }

  function listJobs() {
    return Array.from(jobs.values()).map((j) => ({ ...j }));
  }

  function nextRunAt(id) {
    assertKnown(id);
    const job = jobs.get(id);
    if (job.paused) return null;
    if (job.lastRunAt === null) return null;
    return job.lastRunAt + job.intervalMs;
  }

  return {
    registerJob,
    removeJob,
    pause,
    resume,
    isDue,
    getDueJobs,
    recordRun,
    getJob,
    listJobs,
    nextRunAt
  };
}

module.exports = { createScheduler };

