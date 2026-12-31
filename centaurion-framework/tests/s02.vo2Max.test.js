'use strict';

const {
  estimateVO2Max,
  classifyVO2Max,
  VO2Tracker
} = require('../src/s02/vo2MaxEstimator');

describe('s02 vo2MaxEstimator - estimateVO2Max', () => {
  test('computes vo2max using Uth-Sorensen-Overgaard-Pedersen formula', () => {
    const result = estimateVO2Max(60, 180);
    expect(result).toBeCloseTo(45.9, 1);
  });

  test('rounds to one decimal place', () => {
    const result = estimateVO2Max(55, 190);
    expect(Number.isInteger(result * 10)).toBe(true);
  });

  test('throws TypeError for non-numeric inputs', () => {
    expect(() => estimateVO2Max('60', 180)).toThrow(TypeError);
    expect(() => estimateVO2Max(60, null)).toThrow(TypeError);
    expect(() => estimateVO2Max(NaN, 180)).toThrow(TypeError);
  });

  test('throws RangeError for non-positive restingHR', () => {
    expect(() => estimateVO2Max(0, 180)).toThrow(RangeError);
    expect(() => estimateVO2Max(-5, 180)).toThrow(RangeError);
  });

  test('throws RangeError for non-positive maxHR', () => {
    expect(() => estimateVO2Max(60, 0)).toThrow(RangeError);
    expect(() => estimateVO2Max(60, -10)).toThrow(RangeError);
  });

  test('throws RangeError when maxHR <= restingHR', () => {
    expect(() => estimateVO2Max(180, 180)).toThrow(RangeError);
    expect(() => estimateVO2Max(190, 180)).toThrow(RangeError);
  });
});

describe('s02 vo2MaxEstimator - classifyVO2Max', () => {
  test('classifies Low for values below 30', () => {
    expect(classifyVO2Max(0)).toBe('Low');
    expect(classifyVO2Max(29.9)).toBe('Low');
  });

  test('classifies Fair for 30-39.9', () => {
    expect(classifyVO2Max(30)).toBe('Fair');
    expect(classifyVO2Max(39.9)).toBe('Fair');
  });

  test('classifies Good for 40-49.9', () => {
    expect(classifyVO2Max(40)).toBe('Good');
    expect(classifyVO2Max(49.9)).toBe('Good');
  });

  test('classifies Excellent for 50-59.9', () => {
    expect(classifyVO2Max(50)).toBe('Excellent');
    expect(classifyVO2Max(59.9)).toBe('Excellent');
  });

  test('classifies Superior for 60 and above', () => {
    expect(classifyVO2Max(60)).toBe('Superior');
    expect(classifyVO2Max(90)).toBe('Superior');
  });

  test('throws TypeError for non-numeric vo2max', () => {
    expect(() => classifyVO2Max('40')).toThrow(TypeError);
    expect(() => classifyVO2Max(undefined)).toThrow(TypeError);
  });

  test('throws RangeError for negative vo2max', () => {
    expect(() => classifyVO2Max(-1)).toThrow(RangeError);
  });
});

describe('s02 vo2MaxEstimator - VO2Tracker', () => {
  test('starts empty', () => {
    const tracker = new VO2Tracker();
    expect(tracker.getReadings()).toEqual([]);
    expect(tracker.getLatest()).toBeNull();
    expect(tracker.getAverage()).toBe(0);
    expect(tracker.getBest()).toBeNull();
    expect(tracker.getTrend()).toBe('insufficient-data');
  });

  test('addReading computes and stores vo2max + category', () => {
    const tracker = new VO2Tracker();
    const record = tracker.addReading({ date: '2026-01-01', restingHR: 60, maxHR: 180 });
    expect(record.vo2max).toBeCloseTo(45.9, 1);
    expect(record.category).toBe('Good');
    expect(tracker.getReadings()).toHaveLength(1);
  });

  test('addReading requires a date', () => {
    const tracker = new VO2Tracker();
    expect(() => tracker.addReading({ restingHR: 60, maxHR: 180 })).toThrow(TypeError);
  });

  test('addReading propagates estimation errors', () => {
    const tracker = new VO2Tracker();
    expect(() => tracker.addReading({ date: '2026-01-01', restingHR: 180, maxHR: 60 })).toThrow(RangeError);
  });

  test('getLatest returns the most recently added reading', () => {
    const tracker = new VO2Tracker();
    tracker.addReading({ date: '2026-01-01', restingHR: 65, maxHR: 170 });
    const second = tracker.addReading({ date: '2026-01-02', restingHR: 60, maxHR: 185 });
    expect(tracker.getLatest()).toEqual(second);
  });

  test('getAverage computes rounded mean of vo2max values', () => {
    const tracker = new VO2Tracker();
    tracker.addReading({ date: '2026-01-01', restingHR: 60, maxHR: 180 });
    tracker.addReading({ date: '2026-01-02', restingHR: 60, maxHR: 180 });
    expect(tracker.getAverage()).toBeCloseTo(45.9, 1);
  });

  test('getBest returns the reading with highest vo2max', () => {
    const tracker = new VO2Tracker();
    tracker.addReading({ date: '2026-01-01', restingHR: 65, maxHR: 170 });
    const better = tracker.addReading({ date: '2026-01-02', restingHR: 50, maxHR: 190 });
    expect(tracker.getBest()).toEqual(better);
  });

  test('getTrend reports improving when fitness increases over time', () => {
    const tracker = new VO2Tracker();
    tracker.addReading({ date: '2026-01-01', restingHR: 70, maxHR: 170 });
    tracker.addReading({ date: '2026-01-15', restingHR: 55, maxHR: 185 });
    expect(tracker.getTrend()).toBe('improving');
  });

  test('getTrend reports declining when fitness decreases over time', () => {
    const tracker = new VO2Tracker();
    tracker.addReading({ date: '2026-01-01', restingHR: 50, maxHR: 190 });
    tracker.addReading({ date: '2026-01-15', restingHR: 70, maxHR: 170 });
    expect(tracker.getTrend()).toBe('declining');
  });

  test('getTrend reports stable when fitness barely changes', () => {
    const tracker = new VO2Tracker();
    tracker.addReading({ date: '2026-01-01', restingHR: 60, maxHR: 180 });
    tracker.addReading({ date: '2026-01-15', restingHR: 60, maxHR: 180 });
    expect(tracker.getTrend()).toBe('stable');
  });

  test('summary aggregates count, average, best, latest, and trend', () => {
    const tracker = new VO2Tracker();
    tracker.addReading({ date: '2026-01-01', restingHR: 70, maxHR: 170 });
    tracker.addReading({ date: '2026-01-15', restingHR: 55, maxHR: 185 });
    const summary = tracker.summary();
    expect(summary.count).toBe(2);
    expect(summary.average).toBeGreaterThan(0);
    expect(summary.best).toEqual(tracker.getBest());
    expect(summary.latest).toEqual(tracker.getLatest());
    expect(summary.trend).toBe('improving');
  });
});

