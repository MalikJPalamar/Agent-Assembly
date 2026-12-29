'use strict';

/**
 * stepCounter.js
 * Daily step count classification, goal progress, and aggregation
 * for the Terra wearable sandbox client (s02).
 */

const LEVEL_THRESHOLDS = [
  { max: 5000, level: 'sedentary' },
  { max: 7500, level: 'low_active' },
  { max: 10000, level: 'somewhat_active' },
  { max: 12500, level: 'active' },
  { max: Infinity, level: 'highly_active' },
];

function classifyActivityLevel(steps) {
  if (typeof steps !== 'number' || Number.isNaN(steps) || !Number.isFinite(steps)) {
    throw new TypeError('steps must be a finite number');
  }
  if (steps < 0) {
    throw new RangeError('steps cannot be negative');
  }
  for (const { max, level } of LEVEL_THRESHOLDS) {
    if (steps < max) return level;
  }
  return 'highly_active';
}

function computeStepGoalProgress(steps, goal) {
  if (typeof steps !== 'number' || typeof goal !== 'number') {
    throw new TypeError('steps and goal must be numbers');
  }
  if (steps < 0) throw new RangeError('steps cannot be negative');
  if (goal <= 0) throw new RangeError('goal must be positive');
  const raw = (steps / goal) * 100;
  const clamped = Math.max(0, Math.min(100, raw));
  return Math.round(clamped * 100) / 100;
}

function metGoal(steps, goal) {
  return computeStepGoalProgress(steps, goal) >= 100;
}

class StepTracker {
  constructor() {
    this._entries = [];
  }

  addEntry(date, steps) {
    if (!date || typeof date !== 'string') {
      throw new TypeError('date must be a string');
    }
    if (typeof steps !== 'number' || Number.isNaN(steps) || steps < 0) {
      throw new TypeError('steps must be a non-negative number');
    }
    this._entries.push({ date, steps });
    return this;
  }

  get entries() {
    return this._entries.slice();
  }

  totalSteps() {
    return this._entries.reduce((sum, e) => sum + e.steps, 0);
  }

  averageSteps() {
    if (this._entries.length === 0) return 0;
    return Math.round((this.totalSteps() / this._entries.length) * 100) / 100;
  }

  daysMeetingGoal(goal) {
    return this._entries.filter((e) => metGoal(e.steps, goal)).length;
  }

  bestDay() {
    if (this._entries.length === 0) return null;
    return this._entries.reduce((best, e) => (e.steps > best.steps ? e : best), this._entries[0]);
  }

  summary(goal) {
    return {
      totalEntries: this._entries.length,
      totalSteps: this.totalSteps(),
      averageSteps: this.averageSteps(),
      daysMeetingGoal: goal !== undefined ? this.daysMeetingGoal(goal) : null,
      bestDay: this.bestDay(),
      levelBreakdown: this._entries.reduce((acc, e) => {
        const level = classifyActivityLevel(e.steps);
        acc[level] = (acc[level] || 0) + 1;
        return acc;
      }, {}),
    };
  }
}

module.exports = {
  classifyActivityLevel,
  computeStepGoalProgress,
  metGoal,
  StepTracker,
};

