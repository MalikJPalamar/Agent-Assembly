'use strict';

/**
 * s02 - Terra wearable sandbox client
 * Additive module: sessionSegmentation
 *
 * Groups a list of timestamped wearable readings into contiguous "sessions"
 * based on a maximum allowed gap between consecutive readings. Useful for
 * turning a raw stream of heart-rate / step / sleep samples into discrete
 * activity or wear sessions for downstream reporting.
 */

function toTimestamp(reading) {
  if (reading === null || typeof reading !== 'object') {
    throw new TypeError('reading must be an object with a timestamp field');
  }
  const t = reading.timestamp;
  if (t instanceof Date) {
    const ms = t.getTime();
    if (Number.isNaN(ms)) throw new TypeError('invalid Date timestamp');
    return ms;
  }
  if (typeof t === 'number') {
    if (!Number.isFinite(t)) throw new TypeError('invalid numeric timestamp');
    return t;
  }
  if (typeof t === 'string') {
    const ms = new Date(t).getTime();
    if (Number.isNaN(ms)) throw new TypeError('invalid timestamp string');
    return ms;
  }
  throw new TypeError('timestamp must be a Date, number, or ISO string');
}

function buildSession(readings) {
  const start = toTimestamp(readings[0]);
  const end = toTimestamp(readings[readings.length - 1]);
  return {
    start,
    end,
    durationMs: end - start,
    count: readings.length,
    readings: readings.slice(),
  };
}

const DEFAULT_GAP_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Segments readings into sessions. Readings separated by more than `gapMs`
 * are placed into different sessions. Input does not need to be pre-sorted.
 */
function segmentSessions(readings, gapMs = DEFAULT_GAP_MS) {
  if (!Array.isArray(readings)) {
    throw new TypeError('readings must be an array');
  }
  if (typeof gapMs !== 'number' || Number.isNaN(gapMs)) {
    throw new TypeError('gapMs must be a number');
  }
  if (readings.length === 0) return [];

  const sorted = readings.slice().sort((a, b) => toTimestamp(a) - toTimestamp(b));

  const sessions = [];
  let current = [sorted[0]];

  for (let i = 1; i < sorted.length; i += 1) {
    const prevTs = toTimestamp(sorted[i - 1]);
    const curTs = toTimestamp(sorted[i]);
    const diff = curTs - prevTs;
    if (diff <= gapMs) {
      current.push(sorted[i]);
    } else {
      sessions.push(buildSession(current));
      current = [sorted[i]];
    }
  }
  sessions.push(buildSession(current));
  return sessions;
}

/**
 * Merges sessions whose [start, end] windows overlap or touch. Sessions must
 * have start/end/count/readings fields as produced by segmentSessions.
 */
function mergeOverlappingSessions(sessions) {
  if (!Array.isArray(sessions)) {
    throw new TypeError('sessions must be an array');
  }
  if (sessions.length === 0) return [];

  const sorted = sessions.slice().sort((a, b) => a.start - b.start);
  const merged = [
    {
      start: sorted[0].start,
      end: sorted[0].end,
      durationMs: sorted[0].end - sorted[0].start,
      count: sorted[0].count,
      readings: (sorted[0].readings || []).slice(),
    },
  ];

  for (let i = 1; i < sorted.length; i += 1) {
    const last = merged[merged.length - 1];
    const s = sorted[i];
    if (s.start <= last.end) {
      last.end = Math.max(last.end, s.end);
      last.durationMs = last.end - last.start;
      last.count += s.count;
      last.readings = last.readings.concat(s.readings || []);
    } else {
      merged.push({
        start: s.start,
        end: s.end,
        durationMs: s.end - s.start,
        count: s.count,
        readings: (s.readings || []).slice(),
      });
    }
  }

  return merged;
}

/**
 * Produces aggregate statistics across a list of sessions.
 */
function summarizeSessions(sessions) {
  if (!Array.isArray(sessions)) {
    throw new TypeError('sessions must be an array');
  }
  if (sessions.length === 0) {
    return {
      totalSessions: 0,
      totalDurationMs: 0,
      avgDurationMs: 0,
      longestSessionMs: 0,
      totalReadings: 0,
    };
  }

  let totalDurationMs = 0;
  let longestSessionMs = 0;
  let totalReadings = 0;

  for (const s of sessions) {
    totalDurationMs += s.durationMs;
    totalReadings += s.count;
    if (s.durationMs > longestSessionMs) longestSessionMs = s.durationMs;
  }

  return {
    totalSessions: sessions.length,
    totalDurationMs,
    avgDurationMs: totalDurationMs / sessions.length,
    longestSessionMs,
    totalReadings,
  };
}

module.exports = {
  DEFAULT_GAP_MS,
  toTimestamp,
  segmentSessions,
  mergeOverlappingSessions,
  summarizeSessions,
};

