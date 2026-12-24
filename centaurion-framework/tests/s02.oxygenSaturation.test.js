'use strict';

const { classifySpO2, SpO2Tracker } = require('../src/s02/oxygenSaturation');

describe('classifySpO2', () => {
  test('classifies normal readings', () => {
    expect(classifySpO2(95)).toBe('normal');
    expect(classifySpO2(99)).toBe('normal');
    expect(classifySpO2(100)).toBe('normal');
  });

  test('classifies low readings', () => {
    expect(classifySpO2(94)).toBe('low');
    expect(classifySpO2(90)).toBe('low');
  });

  test('classifies critical readings', () => {
    expect(classifySpO2(89)).toBe('critical');
    expect(classifySpO2(0)).toBe('critical');
  });

  test('throws TypeError for non-numeric input', () => {
    expect(() => classifySpO2('95')).toThrow(TypeError);
    expect(() => classifySpO2(undefined)).toThrow(TypeError);
    expect(() => classifySpO2(NaN)).toThrow(TypeError);
  });

  test('throws RangeError for out-of-range input', () => {
    expect(() => classifySpO2(-1)).toThrow(RangeError);
    expect(() => classifySpO2(101)).toThrow(RangeError);
  });
});

describe('SpO2Tracker', () => {
  let tracker;

  beforeEach(() => {
    tracker = new SpO2Tracker();
  });

  test('addReading requires userId', () => {
    expect(() => tracker.addReading(null, { value: 96 })).toThrow(/userId/);
  });

  test('addReading requires numeric value', () => {
    expect(() => tracker.addReading('u1', {})).toThrow(/value/);
    expect(() => tracker.addReading('u1', { value: '96' })).toThrow(/value/);
  });

  test('addReading returns classified entry with timestamp default', () => {
    const entry = tracker.addReading('u1', { value: 97 });
    expect(entry.value).toBe(97);
    expect(entry.classification).toBe('normal');
    expect(typeof entry.timestamp).toBe('string');
  });

  test('addReading preserves explicit timestamp', () => {
    const entry = tracker.addReading('u1', { value: 92, timestamp: '2024-01-01T00:00:00.000Z' });
    expect(entry.timestamp).toBe('2024-01-01T00:00:00.000Z');
    expect(entry.classification).toBe('low');
  });

  test('getReadings returns empty array for unknown user', () => {
    expect(tracker.getReadings('ghost')).toEqual([]);
  });

  test('getLatest returns null when no readings', () => {
    expect(tracker.getLatest('ghost')).toBeNull();
  });

  test('getLatest returns the most recently added reading', () => {
    tracker.addReading('u1', { value: 96 });
    const second = tracker.addReading('u1', { value: 91 });
    expect(tracker.getLatest('u1')).toEqual(second);
  });

  test('getSummary returns zeroed defaults for unknown user', () => {
    expect(tracker.getSummary('ghost')).toEqual({
      count: 0,
      average: null,
      min: null,
      max: null,
      lowCount: 0,
      criticalCount: 0,
    });
  });

  test('getSummary aggregates multiple readings correctly', () => {
    tracker.addReading('u1', { value: 98 });
    tracker.addReading('u1', { value: 92 });
    tracker.addReading('u1', { value: 85 });
    const summary = tracker.getSummary('u1');
    expect(summary.count).toBe(3);
    expect(summary.average).toBeCloseTo((98 + 92 + 85) / 3, 2);
    expect(summary.min).toBe(85);
    expect(summary.max).toBe(98);
    expect(summary.lowCount).toBe(1);
    expect(summary.criticalCount).toBe(1);
  });

  test('tracks separate users independently', () => {
    tracker.addReading('u1', { value: 99 });
    tracker.addReading('u2', { value: 88 });
    expect(tracker.getReadings('u1')).toHaveLength(1);
    expect(tracker.getReadings('u2')).toHaveLength(1);
    expect(tracker.getSummary('u1').criticalCount).toBe(0);
    expect(tracker.getSummary('u2').criticalCount).toBe(1);
  });

  test('clear removes all readings for a user', () => {
    tracker.addReading('u1', { value: 96 });
    tracker.clear('u1');
    expect(tracker.getReadings('u1')).toEqual([]);
    expect(tracker.getLatest('u1')).toBeNull();
  });
});

