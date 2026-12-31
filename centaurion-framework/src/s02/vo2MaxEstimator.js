'use strict';

/**
 * vo2MaxEstimator - estimates cardiorespiratory fitness (VO2 max) from
 * resting and maximum heart rate using the Uth-Sorensen-Overgaard-Pedersen
 * non-exercise estimation formula, classifies the result into a fitness
 * category, and aggregates readings over time via VO2Tracker.
 */

function isFiniteNumber(n) {
  return typeof n === 'number' && Number.isFinite(n);
}

function estimateVO2Max(restingHR, maxHR) {
  if (!isFiniteNumber(restingHR) || !isFiniteNumber(maxHR)) {
    throw new TypeError('restingHR and maxHR must be finite numbers');
  }
  if (restingHR <= 0) {
    throw new RangeError('restingHR must be positive');
  }
  if (maxHR <= 0) {
    throw new RangeError('maxHR must be positive');
  }
  if (maxHR <= restingHR) {
    throw new RangeError('maxHR must be greater than restingHR');
  }
  const vo2max = 15.3 * (maxHR / restingHR);
  return Math.round(vo2max * 10) / 10;
}

const CATEGORY_THRESHOLDS = [
  { max: 30, label: 'Low' },
  { max: 40, label: 'Fair' },
  { max: 50, label: 'Good' },
  { max: 60, label: 'Excellent' },
  { max: Infinity, label: 'Superior' }
];

function classifyVO2Max(vo2max) {
  if (!isFiniteNumber(vo2max)) {
    throw new TypeError('vo2max must be a finite number');
  }
  if (vo2max < 0) {
    throw new RangeError('vo2max must not be negative');
  }
  for (const tier of CATEGORY_THRESHOLDS) {
    if (vo2max < tier.max) {
      return tier.label;
    }
  }
  return 'Superior';
}

class VO2Tracker {
  constructor() {
    this._readings = [];
  }

  addReading({ date, restingHR, maxHR } = {}) {
    if (!date) {
      throw new TypeError('date is required');
    }
    const vo2max = estimateVO2Max(restingHR, maxHR);
    const category = classifyVO2Max(vo2max);
    const record = { date, restingHR, maxHR, vo2max, category };
    this._readings.push(record);
    return record;
  }

  getReadings() {
    return this._readings.slice();
  }

  getLatest() {
    if (this._readings.length === 0) return null;
    return this._readings[this._readings.length - 1];
  }

  getAverage() {
    if (this._readings.length === 0) return 0;
    const total = this._readings.reduce((sum, r) => sum + r.vo2max, 0);
    return Math.round((total / this._readings.length) * 10) / 10;
  }

  getBest() {
    if (this._readings.length === 0) return null;
    return this._readings.reduce((best, r) => (r.vo2max > best.vo2max ? r : best), this._readings[0]);
  }

  getTrend() {
    if (this._readings.length < 2) return 'insufficient-data';
    const first = this._readings[0].vo2max;
    const last = this._readings[this._readings.length - 1].vo2max;
    const diff = last - first;
    if (Math.abs(diff) < 0.5) return 'stable';
    return diff > 0 ? 'improving' : 'declining';
  }

  summary() {
    return {
      count: this._readings.length,
      average: this.getAverage(),
      best: this.getBest(),
      latest: this.getLatest(),
      trend: this.getTrend()
    };
  }
}

module.exports = {
  estimateVO2Max,
  classifyVO2Max,
  VO2Tracker,
  CATEGORY_THRESHOLDS
};

