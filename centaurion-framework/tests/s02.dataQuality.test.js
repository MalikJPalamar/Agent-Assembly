'use strict';

const {
  normalizeTimestamp,
  sortByTimestamp,
  dedupeReadings,
  detectOutliers,
  computeCompleteness,
  aggregateByHour,
} = require('../src/s02/dataQuality');

describe('s02 dataQuality - normalizeTimestamp', () => {
  test('accepts a Date instance', () => {
    const d = new Date('2024-01-01T00:00:00.000Z');
    expect(normalizeTimestamp(d)).toBe('2024-01-01T00:00:00.000Z');
  });

  test('accepts a numeric epoch ms value', () => {
    const ms = Date.UTC(2024, 0, 1, 12, 30, 0);
    expect(normalizeTimestamp(ms)).toBe('2024-01-01T12:30:00.000Z');
  });

  test('accepts an ISO string', () => {
    expect(normalizeTimestamp('2024-06-15T08:00:00.000Z')).toBe(
      '2024-06-15T08:00:00.000Z'
    );
  });

  test('throws TypeError on unsupported input type', () => {
    expect(() => normalizeTimestamp(null)).toThrow(TypeError);
    expect(() => normalizeTimestamp(undefined)).toThrow(TypeError);
    expect(() => normalizeTimestamp({})).toThrow(TypeError);
  });

  test('throws TypeError on invalid date string', () => {
    expect(() => normalizeTimestamp('not-a-date')).toThrow(TypeError);
  });
});

describe('s02 dataQuality - sortByTimestamp', () => {
  test('sorts readings ascending without mutating input', () => {
    const input = [
      { timestamp: '2024-01-01T02:00:00.000Z', value: 2 },
      { timestamp: '2024-01-01T00:00:00.000Z', value: 0 },
      { timestamp: '2024-01-01T01:00:00.000Z', value: 1 },
    ];
    const originalCopy = input.map((r) => ({ ...r }));
    const sorted = sortByTimestamp(input);
    expect(sorted.map((r) => r.value)).toEqual([0, 1, 2]);
    expect(input).toEqual(originalCopy);
  });

  test('throws TypeError if not given an array', () => {
    expect(() => sortByTimestamp('nope')).toThrow(TypeError);
  });
});

describe('s02 dataQuality - dedupeReadings', () => {
  test('keeps the last reading for duplicate timestamps and sorts ascending', () => {
    const input = [
      { timestamp: '2024-01-01T00:00:00.000Z', value: 'first' },
      { timestamp: '2024-01-01T01:00:00.000Z', value: 'middle' },
      { timestamp: '2024-01-01T00:00:00.000Z', value: 'second' },
    ];
    const result = dedupeReadings(input);
    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({ timestamp: '2024-01-01T00:00:00.000Z', value: 'second' });
    expect(result[1]).toEqual({ timestamp: '2024-01-01T01:00:00.000Z', value: 'middle' });
  });

  test('normalizes heterogeneous timestamp formats before deduping', () => {
    const ms = Date.UTC(2024, 0, 1, 0, 0, 0);
    const input = [
      { timestamp: ms, value: 'ms' },
      { timestamp: '2024-01-01T00:00:00.000Z', value: 'iso' },
    ];
    const result = dedupeReadings(input);
    expect(result).toHaveLength(1);
    expect(result[0].value).toBe('iso');
  });

  test('throws TypeError if not given an array', () => {
    expect(() => dedupeReadings(42)).toThrow(TypeError);
  });
});

describe('s02 dataQuality - detectOutliers', () => {
  const readings = [
    { timestamp: '2024-01-01T00:00:00.000Z', heartRate: 60 },
    { timestamp: '2024-01-01T00:01:00.000Z', heartRate: 220 },
    { timestamp: '2024-01-01T00:02:00.000Z', heartRate: -5 },
    { timestamp: '2024-01-01T00:03:00.000Z', heartRate: 'bad' },
    { timestamp: '2024-01-01T00:04:00.000Z', heartRate: 100 },
  ];

  test('splits readings into valid and outliers based on bounds', () => {
    const { valid, outliers } = detectOutliers(readings, 'heartRate', { min: 30, max: 200 });
    expect(valid).toHaveLength(2);
    expect(valid.map((r) => r.heartRate)).toEqual([60, 100]);
    expect(outliers).toHaveLength(3);
  });

  test('defaults to unbounded min/max when omitted', () => {
    const { valid, outliers } = detectOutliers(readings, 'heartRate', {});
    // only the non-numeric value should be an outlier
    expect(outliers).toHaveLength(1);
    expect(valid).toHaveLength(4);
  });

  test('throws RangeError when min > max', () => {
    expect(() => detectOutliers(readings, 'heartRate', { min: 100, max: 50 })).toThrow(RangeError);
  });

  test('throws TypeError for invalid field argument', () => {
    expect(() => detectOutliers(readings, '', {})).toThrow(TypeError);
  });

  test('throws TypeError if readings is not an array', () => {
    expect(() => detectOutliers('nope', 'heartRate', {})).toThrow(TypeError);
  });
});

describe('s02 dataQuality - computeCompleteness', () => {
  test('returns ratio between 0 and 1', () => {
    expect(computeCompleteness(5, 10)).toBe(0.5);
    expect(computeCompleteness(10, 10)).toBe(1);
    expect(computeCompleteness(0, 10)).toBe(0);
  });

  test('clamps ratio above 1 down to 1', () => {
    expect(computeCompleteness(15, 10)).toBe(1);
  });

  test('throws RangeError for negative actualCount', () => {
    expect(() => computeCompleteness(-1, 10)).toThrow(RangeError);
  });

  test('throws RangeError for non-positive expectedCount', () => {
    expect(() => computeCompleteness(5, 0)).toThrow(RangeError);
    expect(() => computeCompleteness(5, -3)).toThrow(RangeError);
  });
});

describe('s02 dataQuality - aggregateByHour', () => {
  test('averages field values grouped by hour, sorted ascending', () => {
    const readings = [
      { timestamp: '2024-01-01T00:10:00.000Z', steps: 100 },
      { timestamp: '2024-01-01T00:50:00.000Z', steps: 200 },
      { timestamp: '2024-01-01T01:05:00.000Z', steps: 50 },
    ];
    const result = aggregateByHour(readings, 'steps');
    expect(result).toEqual([
      { hour: '2024-01-01T00:00:00.000Z', average: 150, count: 2 },
      { hour: '2024-01-01T01:00:00.000Z', average: 50, count: 1 },
    ]);
  });

  test('throws TypeError when a field value is non-numeric', () => {
    const readings = [{ timestamp: '2024-01-01T00:00:00.000Z', steps: 'oops' }];
    expect(() => aggregateByHour(readings, 'steps')).toThrow(TypeError);
  });

  test('throws TypeError for invalid field argument', () => {
    expect(() => aggregateByHour([], undefined)).toThrow(TypeError);
  });

  test('throws TypeError if readings is not an array', () => {
    expect(() => aggregateByHour(null, 'steps')).toThrow(TypeError);
  });

  test('returns empty array for empty readings input', () => {
    expect(aggregateByHour([], 'steps')).toEqual([]);
  });
});

