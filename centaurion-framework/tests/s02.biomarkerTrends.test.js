'use strict';

const {
  mean,
  stdDev,
  linearRegressionSlope,
  movingAverage,
  detectTrend,
  detectAnomalies,
  TrendAnalyzer,
} = require('../src/s02/biomarkerTrends');

describe('s02 biomarkerTrends - basic stats', () => {
  test('mean of empty array is 0', () => {
    expect(mean([])).toBe(0);
  });

  test('mean computes simple average', () => {
    expect(mean([1, 2, 3, 4])).toBe(2.5);
  });

  test('stdDev of empty array is 0', () => {
    expect(stdDev([])).toBe(0);
  });

  test('stdDev of constant values is 0', () => {
    expect(stdDev([5, 5, 5, 5])).toBe(0);
  });

  test('stdDev computes population standard deviation', () => {
    // values 2,4,4,4,5,5,7,9 -> mean 5, variance 4, stddev 2
    expect(stdDev([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2, 5);
  });
});

describe('s02 biomarkerTrends - linearRegressionSlope', () => {
  test('slope is 0 for fewer than two points', () => {
    expect(linearRegressionSlope([])).toBe(0);
    expect(linearRegressionSlope([5])).toBe(0);
  });

  test('slope is 0 for constant values', () => {
    expect(linearRegressionSlope([3, 3, 3, 3])).toBe(0);
  });

  test('slope is positive for strictly increasing values', () => {
    const slope = linearRegressionSlope([1, 2, 3, 4, 5]);
    expect(slope).toBeCloseTo(1, 5);
  });

  test('slope is negative for strictly decreasing values', () => {
    const slope = linearRegressionSlope([10, 8, 6, 4, 2]);
    expect(slope).toBeCloseTo(-2, 5);
  });
});

describe('s02 biomarkerTrends - movingAverage', () => {
  test('returns empty array for non-array input', () => {
    expect(movingAverage(null, 3)).toEqual([]);
  });

  test('window of 1 returns the original values', () => {
    expect(movingAverage([1, 2, 3], 1)).toEqual([1, 2, 3]);
  });

  test('computes trailing moving average with partial windows at start', () => {
    const result = movingAverage([2, 4, 6, 8], 2);
    // i0: [2] -> 2
    // i1: [2,4] -> 3
    // i2: [4,6] -> 5
    // i3: [6,8] -> 7
    expect(result).toEqual([2, 3, 5, 7]);
  });

  test('invalid window size defaults to 1', () => {
    expect(movingAverage([5, 10], 0)).toEqual([5, 10]);
    expect(movingAverage([5, 10], -3)).toEqual([5, 10]);
  });
});

describe('s02 biomarkerTrends - detectTrend', () => {
  test('stable for fewer than two values', () => {
    expect(detectTrend([])).toBe('stable');
    expect(detectTrend([42])).toBe('stable');
  });

  test('stable for flat series', () => {
    expect(detectTrend([10, 10, 10, 10])).toBe('stable');
  });

  test('increasing for upward series beyond threshold', () => {
    expect(detectTrend([1, 2, 3, 4, 5])).toBe('increasing');
  });

  test('decreasing for downward series beyond threshold', () => {
    expect(detectTrend([9, 7, 5, 3, 1])).toBe('decreasing');
  });

  test('respects custom threshold to stay stable on small slope', () => {
    // slope here is 0.5; with a high threshold it should read as stable
    expect(detectTrend([1, 1.5, 2, 2.5], { threshold: 1 })).toBe('stable');
  });
});

describe('s02 biomarkerTrends - detectAnomalies', () => {
  test('returns empty array for empty input', () => {
    expect(detectAnomalies([])).toEqual([]);
  });

  test('returns empty array when stdDev is 0', () => {
    expect(detectAnomalies([5, 5, 5, 5])).toEqual([]);
  });

  test('flags values far outside normal range', () => {
    const values = [50, 52, 51, 49, 50, 150];
    const idxs = detectAnomalies(values, { stdDevMultiplier: 2 });
    expect(idxs).toContain(5);
  });

  test('custom multiplier changes sensitivity', () => {
    const values = [10, 11, 9, 10, 20];
    const loose = detectAnomalies(values, { stdDevMultiplier: 5 });
    const strict = detectAnomalies(values, { stdDevMultiplier: 0.5 });
    expect(loose.length).toBeLessThanOrEqual(strict.length);
  });
});

describe('s02 biomarkerTrends - TrendAnalyzer', () => {
  const readings = [
    { timestamp: '2024-01-01T03:00:00Z', value: 60 },
    { timestamp: '2024-01-01T01:00:00Z', value: 58 },
    { timestamp: '2024-01-01T02:00:00Z', value: 59 },
    { timestamp: '2024-01-01T04:00:00Z', value: 61 },
  ];

  test('constructor sorts readings by timestamp ascending', () => {
    const analyzer = new TrendAnalyzer(readings);
    expect(analyzer.values()).toEqual([58, 59, 60, 61]);
  });

  test('throws for non-array input', () => {
    expect(() => new TrendAnalyzer('not-an-array')).toThrow(TypeError);
  });

  test('summary returns count/mean/stdDev/min/max', () => {
    const analyzer = new TrendAnalyzer(readings);
    const summary = analyzer.summary();
    expect(summary.count).toBe(4);
    expect(summary.min).toBe(58);
    expect(summary.max).toBe(61);
    expect(summary.mean).toBeCloseTo(59.5, 5);
  });

  test('summary handles empty readings', () => {
    const analyzer = new TrendAnalyzer([]);
    expect(analyzer.summary()).toEqual({ count: 0, mean: 0, stdDev: 0, min: null, max: null });
  });

  test('trend reports increasing for rising readings', () => {
    const analyzer = new TrendAnalyzer(readings);
    expect(analyzer.trend()).toBe('increasing');
  });

  test('anomalies returns original reading objects at outlier indices', () => {
    const spiky = [
      { timestamp: '2024-01-01T00:00:00Z', value: 60 },
      { timestamp: '2024-01-01T01:00:00Z', value: 61 },
      { timestamp: '2024-01-01T02:00:00Z', value: 59 },
      { timestamp: '2024-01-01T03:00:00Z', value: 200 },
    ];
    const analyzer = new TrendAnalyzer(spiky);
    const anomalies = analyzer.anomalies({ stdDevMultiplier: 1.5 });
    expect(anomalies.length).toBe(1);
    expect(anomalies[0].value).toBe(200);
  });

  test('movingAverage delegates to module-level helper', () => {
    const analyzer = new TrendAnalyzer(readings);
    expect(analyzer.movingAverage(2)).toEqual(movingAverage([58, 59, 60, 61], 2));
  });
});

