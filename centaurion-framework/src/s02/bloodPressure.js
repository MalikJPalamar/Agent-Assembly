'use strict';

function isFiniteNumber(n) {
  return typeof n === 'number' && Number.isFinite(n);
}

function classifyBP(systolic, diastolic) {
  if (!isFiniteNumber(systolic) || !isFiniteNumber(diastolic)) {
    throw new TypeError('systolic and diastolic must be finite numbers');
  }
  if (systolic <= 0 || diastolic <= 0) {
    throw new RangeError('systolic and diastolic must be positive');
  }
  if (systolic < 90 || diastolic < 60) return 'low';
  if (systolic >= 180 || diastolic >= 120) return 'crisis';
  if (systolic >= 140 || diastolic >= 90) return 'stage2';
  if (systolic >= 130 || diastolic >= 80) return 'stage1';
  if (systolic >= 120 && diastolic < 80) return 'elevated';
  return 'normal';
}

const CATEGORIES = ['low', 'normal', 'elevated', 'stage1', 'stage2', 'crisis'];

class BPTracker {
  constructor() {
    this._readings = [];
  }

  addReading(reading) {
    if (!reading || typeof reading !== 'object') {
      throw new TypeError('reading must be an object');
    }
    const { systolic, diastolic } = reading;
    const category = classifyBP(systolic, diastolic);
    const timestamp = reading.timestamp === undefined ? this._readings.length : reading.timestamp;
    const entry = { systolic, diastolic, timestamp, category };
    this._readings.push(entry);
    return entry;
  }

  getReadings() {
    return this._readings.slice();
  }

  getLatest() {
    if (this._readings.length === 0) return null;
    return this._readings[this._readings.length - 1];
  }

  getAverage() {
    if (this._readings.length === 0) return { systolic: 0, diastolic: 0 };
    const sum = this._readings.reduce(
      (acc, r) => {
        acc.systolic += r.systolic;
        acc.diastolic += r.diastolic;
        return acc;
      },
      { systolic: 0, diastolic: 0 }
    );
    const n = this._readings.length;
    return {
      systolic: Math.round((sum.systolic / n) * 10) / 10,
      diastolic: Math.round((sum.diastolic / n) * 10) / 10,
    };
  }

  getCategoryCounts() {
    const counts = {};
    for (const c of CATEGORIES) counts[c] = 0;
    for (const r of this._readings) {
      counts[r.category] = (counts[r.category] || 0) + 1;
    }
    return counts;
  }

  getTrend() {
    const n = this._readings.length;
    if (n < 2) return 'stable';
    const mid = Math.floor(n / 2);
    const firstHalf = this._readings.slice(0, mid);
    const secondHalf = this._readings.slice(mid);
    const avg = (arr) => arr.reduce((s, r) => s + r.systolic, 0) / arr.length;
    const firstAvg = avg(firstHalf);
    const secondAvg = avg(secondHalf);
    const diff = secondAvg - firstAvg;
    if (diff > 2) return 'increasing';
    if (diff < -2) return 'decreasing';
    return 'stable';
  }

  getSummary() {
    return {
      count: this._readings.length,
      average: this.getAverage(),
      categoryCounts: this.getCategoryCounts(),
      trend: this.getTrend(),
      latest: this.getLatest(),
    };
  }

  clear() {
    this._readings = [];
  }
}

module.exports = { classifyBP, CATEGORIES, BPTracker };

