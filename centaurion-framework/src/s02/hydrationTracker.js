'use strict';

/**
 * hydrationTracker.js
 * Tracks water/fluid intake logs per user, daily totals, goal progress,
 * and weekly summaries. Pure, dependency-free, additive module for s02.
 */

const ML_PER_UNIT = {
  ml: 1,
  l: 1000,
  liter: 1000,
  litre: 1000,
  oz: 29.5735,
  floz: 29.5735,
  'fl oz': 29.5735,
  cup: 236.588,
};

function toMl(amount, unit = 'ml') {
  if (typeof amount !== 'number' || Number.isNaN(amount)) {
    throw new TypeError('amount must be a finite number');
  }
  if (amount < 0) {
    throw new RangeError('amount must be non-negative');
  }
  const key = String(unit || 'ml').toLowerCase();
  const factor = ML_PER_UNIT[key];
  if (factor === undefined) {
    throw new Error(`Unsupported unit: ${unit}`);
  }
  return amount * factor;
}

function dateKey(timestamp) {
  const d = new Date(timestamp);
  if (Number.isNaN(d.getTime())) {
    throw new TypeError('invalid timestamp');
  }
  return d.toISOString().slice(0, 10);
}

class HydrationStore {
  constructor() {
    this.logs = new Map(); // userId -> [{amountMl, timestamp, dateKey}]
    this.goals = new Map(); // userId -> goalMl
  }

  setDailyGoal(userId, goalMl) {
    if (!userId) throw new TypeError('userId required');
    if (typeof goalMl !== 'number' || !(goalMl > 0)) {
      throw new RangeError('goalMl must be a positive number');
    }
    this.goals.set(userId, goalMl);
    return goalMl;
  }

  getDailyGoal(userId) {
    return this.goals.has(userId) ? this.goals.get(userId) : null;
  }

  addLog(userId, { amount, unit = 'ml', timestamp } = {}) {
    if (!userId) throw new TypeError('userId required');
    const amountMl = toMl(amount, unit);
    const ts = timestamp || new Date().toISOString();
    const key = dateKey(ts);
    const entry = { amountMl, timestamp: ts, dateKey: key };
    if (!this.logs.has(userId)) this.logs.set(userId, []);
    this.logs.get(userId).push(entry);
    return entry;
  }

  getLogs(userId) {
    return (this.logs.get(userId) || []).slice();
  }

  getDailyTotal(userId, dateStr) {
    const logs = this.logs.get(userId) || [];
    return logs
      .filter((l) => l.dateKey === dateStr)
      .reduce((sum, l) => sum + l.amountMl, 0);
  }

  getGoalProgress(userId, dateStr) {
    const goal = this.getDailyGoal(userId);
    const total = this.getDailyTotal(userId, dateStr);
    if (goal === null) {
      return { total, goal: null, percent: null, met: false };
    }
    const percent = Math.round((total / goal) * 1000) / 10;
    return { total, goal, percent, met: total >= goal };
  }

  getWeeklySummary(userId, endDateStr) {
    const end = new Date(`${endDateStr}T00:00:00.000Z`);
    if (Number.isNaN(end.getTime())) {
      throw new TypeError('invalid endDateStr');
    }
    const days = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(end.getTime() - i * 86400000);
      const key = d.toISOString().slice(0, 10);
      days.push({ date: key, total: this.getDailyTotal(userId, key) });
    }
    return days;
  }

  reset(userId) {
    this.logs.delete(userId);
  }
}

module.exports = { HydrationStore, toMl, dateKey, ML_PER_UNIT };

