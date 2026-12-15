'use strict';

/**
 * Sleep quality scoring helpers for the Terra wearable sandbox client.
 *
 * Pure, dependency-free utilities to turn a raw sleep session reading into
 * a 0-100 quality score plus a qualitative grade, and a SleepTracker to
 * aggregate per-user sessions over time.
 */

const REQUIRED_FIELDS = [
  'durationMinutes',
  'efficiencyPercent',
  'interruptions',
  'remMinutes',
  'deepMinutes',
];

const WEIGHTS = {
  duration: 0.3,
  efficiency: 0.3,
  interruption: 0.15,
  rem: 0.15,
  deep: 0.1,
};

const TARGET_DURATION_MIN = 480; // 8 hours
const TARGET_REM_MIN = 90;
const TARGET_DEEP_MIN = 70;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function validateSession(session) {
  if (!session || typeof session !== 'object') {
    throw new TypeError('session must be an object');
  }
  for (const field of REQUIRED_FIELDS) {
    const value = session[field];
    if (typeof value !== 'number' || Number.isNaN(value)) {
      throw new TypeError(`session.${field} must be a number`);
    }
  }
  if (session.durationMinutes < 0) {
    throw new RangeError('durationMinutes must be >= 0');
  }
  if (session.efficiencyPercent < 0 || session.efficiencyPercent > 100) {
    throw new RangeError('efficiencyPercent must be between 0 and 100');
  }
  if (session.interruptions < 0) {
    throw new RangeError('interruptions must be >= 0');
  }
  if (session.remMinutes < 0) {
    throw new RangeError('remMinutes must be >= 0');
  }
  if (session.deepMinutes < 0) {
    throw new RangeError('deepMinutes must be >= 0');
  }
}

function classifyScore(score) {
  if (typeof score !== 'number' || Number.isNaN(score)) {
    throw new TypeError('score must be a number');
  }
  if (score >= 90) return 'excellent';
  if (score >= 75) return 'good';
  if (score >= 60) return 'fair';
  return 'poor';
}

function scoreSleepSession(session) {
  validateSession(session);

  const durationScore = clamp(
    (session.durationMinutes / TARGET_DURATION_MIN) * 100,
    0,
    100
  );
  const efficiencyScore = clamp(session.efficiencyPercent, 0, 100);
  const interruptionScore = clamp(100 - session.interruptions * 10, 0, 100);
  const remScore = clamp((session.remMinutes / TARGET_REM_MIN) * 100, 0, 100);
  const deepScore = clamp((session.deepMinutes / TARGET_DEEP_MIN) * 100, 0, 100);

  const weighted =
    durationScore * WEIGHTS.duration +
    efficiencyScore * WEIGHTS.efficiency +
    interruptionScore * WEIGHTS.interruption +
    remScore * WEIGHTS.rem +
    deepScore * WEIGHTS.deep;

  const score = Math.round(weighted);

  return {
    score,
    grade: classifyScore(score),
    components: {
      durationScore,
      efficiencyScore,
      interruptionScore,
      remScore,
      deepScore,
    },
  };
}

function toEpochDays(dateStr) {
  const ms = Date.parse(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(ms)) {
    throw new TypeError(`invalid date string: ${dateStr}`);
  }
  return ms / 86400000;
}

class SleepTracker {
  constructor() {
    this._byUser = new Map();
  }

  addSession(userId, dateStr, session) {
    if (!userId) throw new TypeError('userId is required');
    const result = scoreSleepSession(session);
    const record = {
      date: dateStr,
      session,
      score: result.score,
      grade: result.grade,
      components: result.components,
    };
    if (!this._byUser.has(userId)) {
      this._byUser.set(userId, []);
    }
    const list = this._byUser.get(userId);
    list.push(record);
    list.sort((a, b) => toEpochDays(a.date) - toEpochDays(b.date));
    return record;
  }

  getSessions(userId) {
    const list = this._byUser.get(userId);
    return list ? list.slice() : [];
  }

  getAverageScore(userId) {
    const list = this._byUser.get(userId);
    if (!list || list.length === 0) return 0;
    const sum = list.reduce((acc, r) => acc + r.score, 0);
    return Math.round((sum / list.length) * 100) / 100;
  }

  getWeeklySummary(userId, weekStartDateStr) {
    const list = this._byUser.get(userId) || [];
    const startDays = toEpochDays(weekStartDateStr);
    const inWindow = list.filter((r) => {
      const diff = toEpochDays(r.date) - startDays;
      return diff >= 0 && diff < 7;
    });
    if (inWindow.length === 0) {
      return {
        sessionCount: 0,
        averageScore: 0,
        averageDuration: 0,
        grade: 'poor',
      };
    }
    const sessionCount = inWindow.length;
    const totalScore = inWindow.reduce((acc, r) => acc + r.score, 0);
    const totalDuration = inWindow.reduce(
      (acc, r) => acc + r.session.durationMinutes,
      0
    );
    const averageScore = Math.round((totalScore / sessionCount) * 100) / 100;
    const averageDuration =
      Math.round((totalDuration / sessionCount) * 100) / 100;
    return {
      sessionCount,
      averageScore,
      averageDuration,
      grade: classifyScore(averageScore),
    };
  }
}

module.exports = {
  scoreSleepSession,
  classifyScore,
  validateSession,
  SleepTracker,
};

