'use strict';

/**
 * biomarkerTrends.js
 * Additive, self-contained s02 module: trend analysis helpers for
 * wearable biomarker time series (heart rate, HRV, steps, etc).
 *
 * No dependencies on other src/s02 files to keep this change isolated.
 */

function mean(values) {
  if (!Array.isArray(values) || values.length === 0) return 0;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return sum / values.length;
}

function stdDev(values) {
  if (!Array.isArray(values) || values.length === 0) return 0;
  const m = mean(values);
  const variance = values.reduce((acc, v) => acc + (v - m) * (v - m), 0) / values.length;
  return Math.sqrt(variance);
}

function linearRegressionSlope(values) {
  if (!Array.isArray(values) || values.length < 2) return 0;
  const n = values.length;
  const xs = values.map((_, i) => i);
  const xMean = mean(xs);
  const yMean = mean(values);
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - xMean;
    num += dx * (values[i] - yMean);
    den += dx * dx;
  }
  if (den === 0) return 0;
  return num / den;
}

function movingAverage(values, windowSize) {
  if (!Array.isArray(values)) return [];
  const w = Number.isInteger(windowSize) && windowSize > 0 ? windowSize : 1;
  return values.map((_, i) => {
    const start = Math.max(0, i - w + 1);
    const slice = values.slice(start, i + 1);
    return mean(slice);
  });
}

function detectTrend(values, options = {}) {
  const threshold = typeof options.threshold === 'number' ? options.threshold : 0.01;
  if (!Array.isArray(values) || values.length < 2) return 'stable';
  const slope = linearRegressionSlope(values);
  if (slope > threshold) return 'increasing';
  if (slope < -threshold) return 'decreasing';
  return 'stable';
}

function detectAnomalies(values, options = {}) {
  const multiplier = typeof options.stdDevMultiplier === 'number' ? options.stdDevMultiplier : 2;
  if (!Array.isArray(values) || values.length === 0) return [];
  const m = mean(values);
  const sd = stdDev(values);
  if (sd === 0) return [];
  const indices = [];
  values.forEach((v, i) => {
    if (Math.abs(v - m) > multiplier * sd) indices.push(i);
  });
  return indices;
}

class TrendAnalyzer {
  constructor(readings = []) {
    if (!Array.isArray(readings)) throw new TypeError('readings must be an array');
    this.readings = readings.slice().sort((a, b) => {
      const ta = a && a.timestamp ? new Date(a.timestamp).getTime() : 0;
      const tb = b && b.timestamp ? new Date(b.timestamp).getTime() : 0;
      return ta - tb;
    });
  }

  values() {
    return this.readings.map((r) => r.value);
  }

  summary() {
    const vals = this.values();
    if (vals.length === 0) {
      return { count: 0, mean: 0, stdDev: 0, min: null, max: null };
    }
    return {
      count: vals.length,
      mean: mean(vals),
      stdDev: stdDev(vals),
      min: Math.min(...vals),
      max: Math.max(...vals),
    };
  }

  trend(options) {
    return detectTrend(this.values(), options);
  }

  anomalies(options) {
    const vals = this.values();
    const idxs = detectAnomalies(vals, options);
    return idxs.map((i) => this.readings[i]);
  }

  movingAverage(windowSize) {
    return movingAverage(this.values(), windowSize);
  }
}

module.exports = {
  mean,
  stdDev,
  linearRegressionSlope,
  movingAverage,
  detectTrend,
  detectAnomalies,
  TrendAnalyzer,
};

