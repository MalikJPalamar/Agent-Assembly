'use strict';

/**
 * caloriesEstimator - MET-based calorie estimation and per-user tracking.
 *
 * Formula: calories = (MET * 3.5 * weightKg / 200) * durationMinutes
 * This is the standard ACSM metabolic equation scaled to kcal/min.
 */

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function validatePositiveNumber(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} must be a positive number`);
  }
}

function estimateCalories({ met, weightKg, durationMinutes }) {
  validatePositiveNumber(met, 'met');
  validatePositiveNumber(weightKg, 'weightKg');
  validatePositiveNumber(durationMinutes, 'durationMinutes');
  const calories = (met * 3.5 * weightKg) / 200 * durationMinutes;
  return round2(calories);
}

function classifyIntensity(met) {
  validatePositiveNumber(met, 'met');
  if (met < 3) return 'light';
  if (met < 6) return 'moderate';
  return 'vigorous';
}

class CalorieTracker {
  constructor() {
    this._entries = new Map();
  }

  logActivity(userId, activity) {
    if (typeof userId !== 'string' || userId.length === 0) {
      throw new Error('userId must be a non-empty string');
    }
    if (!activity || typeof activity !== 'object') {
      throw new Error('activity must be an object');
    }
    const { met, weightKg, durationMinutes } = activity;
    const calories = estimateCalories({ met, weightKg, durationMinutes });
    const intensity = classifyIntensity(met);
    const timestamp = activity.timestamp || new Date().toISOString();

    const entry = {
      met,
      weightKg,
      durationMinutes,
      timestamp,
      calories,
      intensity,
    };

    if (!this._entries.has(userId)) {
      this._entries.set(userId, []);
    }
    this._entries.get(userId).push(entry);
    return { ...entry };
  }

  getUserEntries(userId) {
    const list = this._entries.get(userId) || [];
    return list.map((e) => ({ ...e }));
  }

  getDailyTotal(userId, dateStr) {
    if (typeof dateStr !== 'string' || dateStr.length === 0) {
      throw new Error('dateStr must be a non-empty string');
    }
    const list = this._entries.get(userId) || [];
    const total = list
      .filter((e) => typeof e.timestamp === 'string' && e.timestamp.startsWith(dateStr))
      .reduce((sum, e) => sum + e.calories, 0);
    return round2(total);
  }

  getSummary(userId) {
    const list = this._entries.get(userId) || [];
    const byIntensity = { light: 0, moderate: 0, vigorous: 0 };
    let totalCalories = 0;
    let totalMinutes = 0;

    for (const e of list) {
      totalCalories += e.calories;
      totalMinutes += e.durationMinutes;
      byIntensity[e.intensity] += 1;
    }

    return {
      entryCount: list.length,
      totalCalories: round2(totalCalories),
      totalMinutes,
      byIntensity,
    };
  }

  getTopActivity(userId) {
    const list = this._entries.get(userId) || [];
    if (list.length === 0) return null;
    return list.reduce((best, e) => (e.calories > best.calories ? e : best), list[0]);
  }

  clearUser(userId) {
    this._entries.delete(userId);
  }
}

module.exports = {
  estimateCalories,
  classifyIntensity,
  CalorieTracker,
};

