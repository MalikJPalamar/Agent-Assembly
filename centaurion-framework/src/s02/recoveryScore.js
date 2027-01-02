'use strict';

/**
 * recoveryScore module
 * Computes a daily recovery score (0-100) from sleep quality, training load
 * ratio (ACWR) and resting heart rate deviation from baseline, classifies
 * the result, and tracks a time series of recovery entries.
 */

function computeRecoveryScore({ sleepScore, acwr, restingHR, baselineHR } = {}) {
  if (typeof sleepScore !== 'number' || Number.isNaN(sleepScore) || sleepScore < 0 || sleepScore > 100) {
    throw new Error('sleepScore must be a number between 0 and 100');
  }
  if (typeof acwr !== 'number' || Number.isNaN(acwr) || acwr < 0) {
    throw new Error('acwr must be a non-negative number');
  }
  if (typeof restingHR !== 'number' || Number.isNaN(restingHR) || restingHR <= 0) {
    throw new Error('restingHR must be a positive number');
  }
  if (typeof baselineHR !== 'number' || Number.isNaN(baselineHR) || baselineHR <= 0) {
    throw new Error('baselineHR must be a positive number');
  }

  // Sleep contributes up to 40 points directly.
  const sleepComponent = sleepScore * 0.4;

  // Training load (ACWR) contributes up to 35 points; penalize deviation
  // outside the commonly cited 'sweet spot' range of 0.8-1.3.
  let acwrPenalty = 0;
  if (acwr < 0.8) {
    acwrPenalty = (0.8 - acwr) * 50;
  } else if (acwr > 1.3) {
    acwrPenalty = (acwr - 1.3) * 80;
  }
  const acwrComponent = Math.max(0, 35 - acwrPenalty);

  // Resting HR contributes up to 25 points; penalize elevation above baseline.
  const hrDeviationPct = ((restingHR - baselineHR) / baselineHR) * 100;
  const hrPenalty = hrDeviationPct > 0 ? hrDeviationPct * 3 : 0;
  const hrComponent = Math.max(0, 25 - hrPenalty);

  const raw = sleepComponent + acwrComponent + hrComponent;
  const bounded = Math.max(0, Math.min(100, raw));
  return Math.round(bounded * 100) / 100;
}

function classifyRecovery(score) {
  if (typeof score !== 'number' || Number.isNaN(score) || score < 0 || score > 100) {
    throw new Error('score must be a number between 0 and 100');
  }
  if (score >= 80) return 'full';
  if (score >= 60) return 'good';
  if (score >= 40) return 'moderate';
  if (score >= 20) return 'low';
  return 'poor';
}

class RecoveryTracker {
  constructor() {
    this.entries = [];
  }

  addEntry(date, metrics) {
    if (!date) {
      throw new Error('date is required');
    }
    const score = computeRecoveryScore(metrics);
    const classification = classifyRecovery(score);
    const entry = { date, score, classification, metrics: { ...metrics } };
    this.entries.push(entry);
    return entry;
  }

  getEntry(date) {
    return this.entries.find((e) => e.date === date) || null;
  }

  getAverageScore() {
    if (this.entries.length === 0) return 0;
    const sum = this.entries.reduce((acc, e) => acc + e.score, 0);
    return Math.round((sum / this.entries.length) * 100) / 100;
  }

  getTrend() {
    if (this.entries.length < 2) return 'insufficient-data';
    const first = this.entries[0].score;
    const last = this.entries[this.entries.length - 1].score;
    const diff = last - first;
    if (diff > 5) return 'improving';
    if (diff < -5) return 'declining';
    return 'stable';
  }

  getEntriesByClassification(classification) {
    return this.entries.filter((e) => e.classification === classification);
  }

  getSummary() {
    return {
      count: this.entries.length,
      averageScore: this.getAverageScore(),
      trend: this.getTrend(),
      latestClassification: this.entries.length
        ? this.entries[this.entries.length - 1].classification
        : null,
    };
  }

  clear() {
    this.entries = [];
  }
}

module.exports = {
  computeRecoveryScore,
  classifyRecovery,
  RecoveryTracker,
};

