'use strict';

/**
 * In-memory retry queue for Terra webhook/event delivery.
 * Pure, deterministic (clock injectable), no runtime deps beyond Node builtins.
 */

function createRetryQueue(options = {}) {
  const maxAttempts = Number.isInteger(options.maxAttempts) && options.maxAttempts > 0
    ? options.maxAttempts
    : 3;
  const backoffMs = typeof options.backoffMs === 'function'
    ? options.backoffMs
    : (attempt) => Math.pow(2, attempt) * 100;
  const clock = typeof options.clock === 'function' ? options.clock : () => Date.now();

  let nextId = 1;
  const jobs = new Map(); // id -> job
  const completed = [];
  const deadLetter = [];

  function enqueue(payload) {
    if (payload === undefined) {
      throw new TypeError('payload is required');
    }
    const id = nextId++;
    const job = {
      id,
      payload,
      attempts: 0,
      status: 'pending',
      nextAttemptAt: clock(),
      lastError: null,
    };
    jobs.set(id, job);
    return id;
  }

  function size() {
    return jobs.size;
  }

  function listPending() {
    const now = clock();
    return Array.from(jobs.values())
      .filter((j) => (j.status === 'pending' || j.status === 'retrying') && j.nextAttemptAt <= now)
      .sort((a, b) => a.id - b.id)
      .map((j) => ({ ...j }));
  }

  function process(handler) {
    if (typeof handler !== 'function') {
      throw new TypeError('handler must be a function');
    }
    const results = [];
    const now = clock();
    const ready = Array.from(jobs.values())
      .filter((j) => (j.status === 'pending' || j.status === 'retrying') && j.nextAttemptAt <= now)
      .sort((a, b) => a.id - b.id);

    for (const job of ready) {
      let success = false;
      let error = null;
      try {
        success = !!handler(job.payload);
      } catch (err) {
        success = false;
        error = err;
      }
      if (success) {
        job.status = 'completed';
        job.lastError = null;
        jobs.delete(job.id);
        completed.push(job);
        results.push({ id: job.id, status: 'completed' });
      } else {
        job.attempts += 1;
        job.lastError = error ? (error.message || String(error)) : 'handler returned falsy';
        if (job.attempts >= maxAttempts) {
          job.status = 'failed';
          jobs.delete(job.id);
          deadLetter.push(job);
          results.push({ id: job.id, status: 'failed' });
        } else {
          job.status = 'retrying';
          job.nextAttemptAt = clock() + backoffMs(job.attempts);
          results.push({ id: job.id, status: 'retrying', nextAttemptAt: job.nextAttemptAt });
        }
      }
    }
    return results;
  }

  function getDeadLetter() {
    return deadLetter.map((j) => ({ ...j }));
  }

  function getCompleted() {
    return completed.map((j) => ({ ...j }));
  }

  function getStats() {
    let pending = 0;
    let retrying = 0;
    for (const j of jobs.values()) {
      if (j.status === 'pending') pending++;
      else if (j.status === 'retrying') retrying++;
    }
    return {
      pending,
      retrying,
      completed: completed.length,
      failed: deadLetter.length,
    };
  }

  return {
    enqueue,
    size,
    listPending,
    process,
    getDeadLetter,
    getCompleted,
    getStats,
  };
}

module.exports = { createRetryQueue };

