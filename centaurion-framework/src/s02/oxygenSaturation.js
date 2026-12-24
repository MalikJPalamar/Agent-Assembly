'use strict';

/**
 * Classify a SpO2 (blood oxygen saturation) percentage reading.
 * - 'normal': value >= 95
 * - 'low': 90 <= value < 95
 * - 'critical': value < 90
 *
 * Throws TypeError for non-numeric/NaN input, RangeError for out-of-range input.
 */
function classifySpO2(value) {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    throw new TypeError('value must be a finite number');
  }
  if (value < 0 || value > 100) {
    throw new RangeError('value must be between 0 and 100');
  }
  if (value >= 95) return 'normal';
  if (value >= 90) return 'low';
  return 'critical';
}

class SpO2Tracker {
  constructor() {
    this.readings = new Map();
  }

  addReading(userId, reading) {
    if (!userId) {
      throw new Error('userId is required');
    }
    if (!reading || typeof reading.value !== 'number') {
      throw new Error('reading.value (number) is required');
    }
    const classification = classifySpO2(reading.value);
    const entry = {
      timestamp: reading.timestamp || new Date().toISOString(),
      value: reading.value,
      classification,
    };
    if (!this.readings.has(userId)) {
      this.readings.set(userId, []);
    }
    this.readings.get(userId).push(entry);
    return entry;
  }

  getReadings(userId) {
    return this.readings.get(userId) || [];
  }

  getLatest(userId) {
    const list = this.getReadings(userId);
    if (list.length === 0) return null;
    return list[list.length - 1];
  }

  getSummary(userId) {
    const list = this.getReadings(userId);
    if (list.length === 0) {
      return { count: 0, average: null, min: null, max: null, lowCount: 0, criticalCount: 0 };
    }
    const values = list.map((r) => r.value);
    const sum = values.reduce((a, b) => a + b, 0);
    const average = Math.round((sum / values.length) * 100) / 100;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const lowCount = list.filter((r) => r.classification === 'low').length;
    const criticalCount = list.filter((r) => r.classification === 'critical').length;
    return { count: list.length, average, min, max, lowCount, criticalCount };
  }

  clear(userId) {
    this.readings.delete(userId);
  }
}

module.exports = { classifySpO2, SpO2Tracker };

