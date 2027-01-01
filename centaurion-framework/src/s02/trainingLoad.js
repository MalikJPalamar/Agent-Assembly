'use strict';

/**
 * trainingLoad.js - Acute:Chronic Workload Ratio (ACWR) style training load
 * tracking for wearable workout sessions. Pure, self-contained, no deps.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseDayKey(dayKey) {
  if (typeof dayKey !== 'string' || !DAY_KEY_RE.test(dayKey)) {
    throw new TypeError('dayKey must be a string in YYYY-MM-DD format');
  }
  const d = new Date(`${dayKey}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) {
    throw new TypeError(`invalid dayKey: ${dayKey}`);
  }
  return d;
}

function dayKeyFromDate(date) {
  return date.toISOString().slice(0, 10);
}

function toDayKey(dateInput) {
  if (dateInput instanceof Date) {
    if (Number.isNaN(dateInput.getTime())) {
      throw new TypeError('invalid Date provided');
    }
    return dayKeyFromDate(new Date(Date.UTC(
      dateInput.getUTCFullYear(),
      dateInput.getUTCMonth(),
      dateInput.getUTCDate()
    )));
  }
  if (typeof dateInput === 'string' && DAY_KEY_RE.test(dateInput)) {
    parseDayKey(dateInput); // validation
    return dateInput;
  }
  if (typeof dateInput === 'string') {
    const parsed = new Date(dateInput);
    if (Number.isNaN(parsed.getTime())) {
      throw new TypeError(`cannot parse date string: ${dateInput}`);
    }
    return toDayKey(parsed);
  }
  throw new TypeError('date must be a Date or string');
}

function addDays(dayKey, n) {
  const d = parseDayKey(dayKey);
  const shifted = new Date(d.getTime() + n * DAY_MS);
  return dayKeyFromDate(shifted);
}

function getDaysInRange(endDayKey, days) {
  if (!Number.isInteger(days) || days <= 0) {
    throw new RangeError('days must be a positive integer');
  }
  const out = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    out.push(addDays(endDayKey, -i));
  }
  return out;
}

function computeSessionLoad(session) {
  if (!session || typeof session !== 'object') {
    throw new TypeError('session must be an object');
  }
  const { durationMinutes, rpe } = session;
  if (typeof durationMinutes !== 'number' || !Number.isFinite(durationMinutes) || durationMinutes <= 0) {
    throw new TypeError('durationMinutes must be a positive finite number');
  }
  if (typeof rpe !== 'number' || !Number.isFinite(rpe) || rpe < 1 || rpe > 10) {
    throw new RangeError('rpe must be a number between 1 and 10');
  }
  return durationMinutes * rpe;
}

function classifyLoad(load) {
  if (typeof load !== 'number' || !Number.isFinite(load) || load < 0) {
    throw new TypeError('load must be a non-negative finite number');
  }
  if (load < 150) return 'light';
  if (load < 300) return 'moderate';
  if (load < 500) return 'high';
  return 'very-high';
}

function classifyRisk(acwr) {
  if (acwr === null || acwr === undefined) return 'insufficient-data';
  if (typeof acwr !== 'number' || !Number.isFinite(acwr) || acwr < 0) {
    throw new TypeError('acwr must be a non-negative finite number or null');
  }
  if (acwr < 0.8) return 'undertraining';
  if (acwr <= 1.3) return 'optimal';
  if (acwr <= 1.5) return 'caution';
  return 'high-risk';
}

class TrainingLoadTracker {
  constructor() {
    this.sessions = [];
  }

  addSession(date, session) {
    const dayKey = toDayKey(date);
    const load = computeSessionLoad(session);
    this.sessions.push({ dayKey, load });
    return load;
  }

  dailyLoad(dateInput) {
    const dayKey = toDayKey(dateInput);
    return this.sessions
      .filter((s) => s.dayKey === dayKey)
      .reduce((sum, s) => sum + s.load, 0);
  }

  sessionCount(dateInput) {
    const dayKey = toDayKey(dateInput);
    return this.sessions.filter((s) => s.dayKey === dayKey).length;
  }

  averageLoadOverWindow(dateInput, days) {
    const endDayKey = toDayKey(dateInput);
    const window = getDaysInRange(endDayKey, days);
    const total = window.reduce((sum, dk) => sum + this.dailyLoad(dk), 0);
    return total / days;
  }

  acuteLoad(dateInput) {
    return this.averageLoadOverWindow(dateInput, 7);
  }

  chronicLoad(dateInput) {
    return this.averageLoadOverWindow(dateInput, 28);
  }

  acwr(dateInput) {
    const chronic = this.chronicLoad(dateInput);
    if (chronic === 0) return null;
    const acute = this.acuteLoad(dateInput);
    return acute / chronic;
  }

  riskLevel(dateInput) {
    return classifyRisk(this.acwr(dateInput));
  }

  weeklySummary(dateInput) {
    const endDayKey = toDayKey(dateInput);
    const window = getDaysInRange(endDayKey, 7);
    const totalLoad = window.reduce((sum, dk) => sum + this.dailyLoad(dk), 0);
    const sessionsCount = window.reduce((sum, dk) => sum + this.sessionCount(dk), 0);
    return {
      startDay: window[0],
      endDay: window[window.length - 1],
      totalLoad,
      averageDailyLoad: totalLoad / 7,
      sessionsCount,
    };
  }
}

module.exports = {
  toDayKey,
  addDays,
  getDaysInRange,
  computeSessionLoad,
  classifyLoad,
  classifyRisk,
  TrainingLoadTracker,
};

