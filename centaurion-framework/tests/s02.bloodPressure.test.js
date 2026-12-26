'use strict';

const { classifyBP, CATEGORIES, BPTracker } = require('../src/s02/bloodPressure');

describe('s02 bloodPressure - classifyBP', () => {
  test('throws on non-number systolic', () => {
    expect(() => classifyBP('120', 80)).toThrow(TypeError);
  });

  test('throws on non-number diastolic', () => {
    expect(() => classifyBP(120, null)).toThrow(TypeError);
  });

  test('throws on NaN input', () => {
    expect(() => classifyBP(NaN, 80)).toThrow(TypeError);
  });

  test('throws on zero or negative systolic', () => {
    expect(() => classifyBP(0, 80)).toThrow(RangeError);
  });

  test('throws on zero or negative diastolic', () => {
    expect(() => classifyBP(120, -5)).toThrow(RangeError);
  });

  test('classifies low when systolic below 90', () => {
    expect(classifyBP(85, 55)).toBe('low');
  });

  test('classifies low when diastolic below 60', () => {
    expect(classifyBP(110, 58)).toBe('low');
  });

  test('classifies normal within healthy range', () => {
    expect(classifyBP(115, 75)).toBe('normal');
  });

  test('classifies normal at upper boundary', () => {
    expect(classifyBP(119, 79)).toBe('normal');
  });

  test('classifies elevated when systolic 120-129 and diastolic below 80', () => {
    expect(classifyBP(125, 70)).toBe('elevated');
  });

  test('classifies elevated at lower boundary', () => {
    expect(classifyBP(120, 79)).toBe('elevated');
  });

  test('classifies stage1 when systolic 130-139', () => {
    expect(classifyBP(132, 78)).toBe('stage1');
  });

  test('classifies stage1 when diastolic 80-89 and systolic below 130', () => {
    expect(classifyBP(125, 82)).toBe('stage1');
  });

  test('classifies stage2 when systolic 140-179', () => {
    expect(classifyBP(145, 85)).toBe('stage2');
  });

  test('classifies stage2 when diastolic 90-119', () => {
    expect(classifyBP(135, 95)).toBe('stage2');
  });

  test('classifies crisis when systolic >= 180', () => {
    expect(classifyBP(185, 100)).toBe('crisis');
  });

  test('classifies crisis when diastolic >= 120', () => {
    expect(classifyBP(150, 125)).toBe('crisis');
  });

  test('CATEGORIES exposes all known category names', () => {
    expect(CATEGORIES).toEqual(['low', 'normal', 'elevated', 'stage1', 'stage2', 'crisis']);
  });
});

describe('s02 bloodPressure - BPTracker', () => {
  test('addReading throws for null reading', () => {
    const tracker = new BPTracker();
    expect(() => tracker.addReading(null)).toThrow(TypeError);
  });

  test('addReading throws for non-object reading', () => {
    const tracker = new BPTracker();
    expect(() => tracker.addReading('bad')).toThrow(TypeError);
  });

  test('addReading throws for invalid readings fields', () => {
    const tracker = new BPTracker();
    expect(() => tracker.addReading({ systolic: 'x', diastolic: 80 })).toThrow(TypeError);
  });

  test('addReading returns entry including computed category', () => {
    const tracker = new BPTracker();
    const entry = tracker.addReading({ systolic: 185, diastolic: 100 });
    expect(entry.category).toBe('crisis');
    expect(entry.systolic).toBe(185);
    expect(entry.diastolic).toBe(100);
  });

  test('addReading assigns default timestamp based on insertion index', () => {
    const tracker = new BPTracker();
    const e1 = tracker.addReading({ systolic: 115, diastolic: 75 });
    const e2 = tracker.addReading({ systolic: 116, diastolic: 76 });
    expect(e1.timestamp).toBe(0);
    expect(e2.timestamp).toBe(1);
  });

  test('addReading preserves explicit timestamp', () => {
    const tracker = new BPTracker();
    const entry = tracker.addReading({ systolic: 115, diastolic: 75, timestamp: 9999 });
    expect(entry.timestamp).toBe(9999);
  });

  test('getReadings returns a defensive copy', () => {
    const tracker = new BPTracker();
    tracker.addReading({ systolic: 115, diastolic: 75 });
    const readings = tracker.getReadings();
    readings.push({ systolic: 999, diastolic: 999, timestamp: 1, category: 'crisis' });
    expect(tracker.getReadings().length).toBe(1);
  });

  test('getLatest returns null when no readings exist', () => {
    const tracker = new BPTracker();
    expect(tracker.getLatest()).toBeNull();
  });

  test('getLatest returns the most recently added reading', () => {
    const tracker = new BPTracker();
    tracker.addReading({ systolic: 115, diastolic: 75 });
    const last = tracker.addReading({ systolic: 125, diastolic: 82 });
    expect(tracker.getLatest()).toEqual(last);
  });

  test('getAverage returns zeros when no readings exist', () => {
    const tracker = new BPTracker();
    expect(tracker.getAverage()).toEqual({ systolic: 0, diastolic: 0 });
  });

  test('getAverage computes exact averages', () => {
    const tracker = new BPTracker();
    tracker.addReading({ systolic: 120, diastolic: 80 });
    tracker.addReading({ systolic: 130, diastolic: 85 });
    tracker.addReading({ systolic: 140, diastolic: 90 });
    expect(tracker.getAverage()).toEqual({ systolic: 130, diastolic: 85 });
  });

  test('getAverage rounds to one decimal place', () => {
    const tracker = new BPTracker();
    tracker.addReading({ systolic: 100, diastolic: 60 });
    tracker.addReading({ systolic: 101, diastolic: 61 });
    tracker.addReading({ systolic: 101, diastolic: 61 });
    expect(tracker.getAverage()).toEqual({ systolic: 100.7, diastolic: 60.7 });
  });

  test('getCategoryCounts initializes all categories to zero when empty', () => {
    const tracker = new BPTracker();
    expect(tracker.getCategoryCounts()).toEqual({
      low: 0,
      normal: 0,
      elevated: 0,
      stage1: 0,
      stage2: 0,
      crisis: 0,
    });
  });

  test('getCategoryCounts tallies each category correctly', () => {
    const tracker = new BPTracker();
    tracker.addReading({ systolic: 85, diastolic: 55 }); // low
    tracker.addReading({ systolic: 115, diastolic: 75 }); // normal
    tracker.addReading({ systolic: 125, diastolic: 70 }); // elevated
    tracker.addReading({ systolic: 132, diastolic: 78 }); // stage1
    tracker.addReading({ systolic: 145, diastolic: 85 }); // stage2
    tracker.addReading({ systolic: 185, diastolic: 100 }); // crisis
    expect(tracker.getCategoryCounts()).toEqual({
      low: 1,
      normal: 1,
      elevated: 1,
      stage1: 1,
      stage2: 1,
      crisis: 1,
    });
  });

  test('getTrend returns stable when fewer than two readings', () => {
    const tracker = new BPTracker();
    expect(tracker.getTrend()).toBe('stable');
    tracker.addReading({ systolic: 115, diastolic: 75 });
    expect(tracker.getTrend()).toBe('stable');
  });

  test('getTrend detects increasing systolic trend', () => {
    const tracker = new BPTracker();
    [110, 112, 115, 125, 130, 135].forEach((s) => {
      tracker.addReading({ systolic: s, diastolic: 70 });
    });
    expect(tracker.getTrend()).toBe('increasing');
  });

  test('getTrend detects decreasing systolic trend', () => {
    const tracker = new BPTracker();
    [135, 130, 125, 115, 112, 110].forEach((s) => {
      tracker.addReading({ systolic: s, diastolic: 70 });
    });
    expect(tracker.getTrend()).toBe('decreasing');
  });

  test('getTrend reports stable for minor fluctuations', () => {
    const tracker = new BPTracker();
    [120, 121, 119, 120, 121, 119].forEach((s) => {
      tracker.addReading({ systolic: s, diastolic: 75 });
    });
    expect(tracker.getTrend()).toBe('stable');
  });

  test('getSummary returns a complete snapshot', () => {
    const tracker = new BPTracker();
    tracker.addReading({ systolic: 115, diastolic: 75 });
    tracker.addReading({ systolic: 185, diastolic: 100 });
    const summary = tracker.getSummary();
    expect(summary.count).toBe(2);
    expect(summary.average).toEqual({ systolic: 150, diastolic: 87.5 });
    expect(summary.categoryCounts.crisis).toBe(1);
    expect(summary.categoryCounts.normal).toBe(1);
    expect(summary.latest.category).toBe('crisis');
    expect(['increasing', 'decreasing', 'stable']).toContain(summary.trend);
  });

  test('clear resets all tracked readings', () => {
    const tracker = new BPTracker();
    tracker.addReading({ systolic: 115, diastolic: 75 });
    tracker.clear();
    expect(tracker.getReadings()).toEqual([]);
    expect(tracker.getLatest()).toBeNull();
    expect(tracker.getAverage()).toEqual({ systolic: 0, diastolic: 0 });
  });
});

