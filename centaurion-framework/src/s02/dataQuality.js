'use strict';

/**
 * s02 dataQuality - pure helpers for cleaning/validating wearable sensor
 * readings prior to ingestion. Self-contained, no dependencies on other
 * src/s02 modules to avoid drift risk with unseen existing files.
 *
 * A "reading" is a plain object expected to carry at least a `timestamp`
 * field (Date | number(ms) | ISO string) plus arbitrary numeric fields.
 */

function normalizeTimestamp(input) {
  let d;
  if (input instanceof Date) {
    d = input;
  } else if (typeof input === 'number') {
    d = new Date(input);
  } else if (typeof input === 'string') {
    d = new Date(input);
  } else {
    throw new TypeError('normalizeTimestamp: unsupported input type');
  }
  if (isNaN(d.getTime())) {
    throw new TypeError('normalizeTimestamp: invalid timestamp value');
  }
  return d.toISOString();
}

function assertReadingsArray(readings, fnName) {
  if (!Array.isArray(readings)) {
    throw new TypeError(`${fnName}: readings must be an array`);
  }
}

function sortByTimestamp(readings) {
  assertReadingsArray(readings, 'sortByTimestamp');
  return readings
    .slice()
    .sort((a, b) => new Date(normalizeTimestamp(a.timestamp)) - new Date(normalizeTimestamp(b.timestamp)));
}

function dedupeReadings(readings) {
  assertReadingsArray(readings, 'dedupeReadings');
  const byTimestamp = new Map();
  for (const r of readings) {
    const key = normalizeTimestamp(r.timestamp);
    byTimestamp.set(key, { ...r, timestamp: key });
  }
  return Array.from(byTimestamp.values()).sort(
    (a, b) => new Date(a.timestamp) - new Date(b.timestamp)
  );
}

function detectOutliers(readings, field, bounds = {}) {
  assertReadingsArray(readings, 'detectOutliers');
  if (typeof field !== 'string' || field.length === 0) {
    throw new TypeError('detectOutliers: field must be a non-empty string');
  }
  const min = typeof bounds.min === 'number' ? bounds.min : -Infinity;
  const max = typeof bounds.max === 'number' ? bounds.max : Infinity;
  if (min > max) {
    throw new RangeError('detectOutliers: min must be <= max');
  }
  const valid = [];
  const outliers = [];
  for (const r of readings) {
    const value = r[field];
    const isFiniteNumber = typeof value === 'number' && Number.isFinite(value);
    if (!isFiniteNumber || value < min || value > max) {
      outliers.push(r);
    } else {
      valid.push(r);
    }
  }
  return { valid, outliers };
}

function computeCompleteness(actualCount, expectedCount) {
  if (typeof actualCount !== 'number' || actualCount < 0) {
    throw new RangeError('computeCompleteness: actualCount must be a non-negative number');
  }
  if (typeof expectedCount !== 'number' || expectedCount <= 0) {
    throw new RangeError('computeCompleteness: expectedCount must be a positive number');
  }
  const ratio = actualCount / expectedCount;
  return Math.max(0, Math.min(1, ratio));
}

function aggregateByHour(readings, field) {
  assertReadingsArray(readings, 'aggregateByHour');
  if (typeof field !== 'string' || field.length === 0) {
    throw new TypeError('aggregateByHour: field must be a non-empty string');
  }
  const buckets = new Map();
  for (const r of readings) {
    const value = r[field];
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new TypeError('aggregateByHour: encountered non-numeric field value');
    }
    const iso = normalizeTimestamp(r.timestamp);
    const hour = iso.slice(0, 13) + ':00:00.000Z';
    if (!buckets.has(hour)) {
      buckets.set(hour, { sum: 0, count: 0 });
    }
    const b = buckets.get(hour);
    b.sum += value;
    b.count += 1;
  }
  return Array.from(buckets.entries())
    .map(([hour, { sum, count }]) => ({ hour, average: sum / count, count }))
    .sort((a, b) => new Date(a.hour) - new Date(b.hour));
}

module.exports = {
  normalizeTimestamp,
  sortByTimestamp,
  dedupeReadings,
  detectOutliers,
  computeCompleteness,
  aggregateByHour,
};

