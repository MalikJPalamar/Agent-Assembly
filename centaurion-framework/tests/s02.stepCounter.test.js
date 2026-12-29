'use strict';

const {
  classifyActivityLevel,
  computeStepGoalProgress,
  metGoal,
  StepTracker,
} = require('../src/s02/stepCounter');

describe('s02 stepCounter - classifyActivityLevel', () => {
  test('classifies sedentary at 0 steps', () => {
    expect(classifyActivityLevel(0)).toBe('sedentary');
  });

  test('classifies sedentary just under 5000', () => {
    expect(classifyActivityLevel(4999)).toBe('sedentary');
  });

  test('classifies low_active at boundary 5000', () => {
    expect(classifyActivityLevel(5000)).toBe('low_active');
  });

  test('classifies low_active just under 7500', () => {
    expect(classifyActivityLevel(7499)).toBe('low_active');
  });

  test('classifies somewhat_active at boundary 7500', () => {
    expect(classifyActivityLevel(7500)).toBe('somewhat_active');
  });

  test('classifies somewhat_active just under 10000', () => {
    expect(classifyActivityLevel(9999)).toBe('somewhat_active');
  });

  test('classifies active at boundary 10000', () => {
    expect(classifyActivityLevel(10000)).toBe('active');
  });

  test('classifies active just under 12500', () => {
    expect(classifyActivityLevel(12499)).toBe('active');
  });

  test('classifies highly_active at boundary 12500', () => {
    expect(classifyActivityLevel(12500)).toBe('highly_active');
  });

  test('classifies highly_active well above threshold', () => {
    expect(classifyActivityLevel(25000)).toBe('highly_active');
  });

  test('throws on negative steps', () => {
    expect(() => classifyActivityLevel(-1)).toThrow(RangeError);
  });

  test('throws on non-number input', () => {
    expect(() => classifyActivityLevel('5000')).toThrow(TypeError);
  });

  test('throws on NaN', () => {
    expect(() => classifyActivityLevel(NaN)).toThrow(TypeError);
  });

  test('throws on Infinity', () => {
    expect(() => classifyActivityLevel(Infinity)).toThrow(TypeError);
  });
});

describe('s02 stepCounter - computeStepGoalProgress', () => {
  test('computes 0% with zero steps', () => {
    expect(computeStepGoalProgress(0, 10000)).toBe(0);
  });

  test('computes 50% at half goal', () => {
    expect(computeStepGoalProgress(5000, 10000)).toBe(50);
  });

  test('computes 100% exactly at goal', () => {
    expect(computeStepGoalProgress(10000, 10000)).toBe(100);
  });

  test('clamps above 100% when exceeding goal', () => {
    expect(computeStepGoalProgress(20000, 10000)).toBe(100);
  });

  test('rounds to two decimal places', () => {
    expect(computeStepGoalProgress(3333, 10000)).toBe(33.33);
  });

  test('throws when goal is zero', () => {
    expect(() => computeStepGoalProgress(100, 0)).toThrow(RangeError);
  });

  test('throws when goal is negative', () => {
    expect(() => computeStepGoalProgress(100, -5)).toThrow(RangeError);
  });

  test('throws when steps is negative', () => {
    expect(() => computeStepGoalProgress(-10, 1000)).toThrow(RangeError);
  });

  test('throws on non-number inputs', () => {
    expect(() => computeStepGoalProgress('100', 1000)).toThrow(TypeError);
    expect(() => computeStepGoalProgress(100, '1000')).toThrow(TypeError);
  });
});

describe('s02 stepCounter - metGoal', () => {
  test('returns false below goal', () => {
    expect(metGoal(5000, 10000)).toBe(false);
  });

  test('returns true exactly at goal', () => {
    expect(metGoal(10000, 10000)).toBe(true);
  });

  test('returns true above goal', () => {
    expect(metGoal(15000, 10000)).toBe(true);
  });
});

describe('s02 stepCounter - StepTracker', () => {
  test('starts with empty entries', () => {
    const tracker = new StepTracker();
    expect(tracker.entries).toEqual([]);
    expect(tracker.totalSteps()).toBe(0);
    expect(tracker.averageSteps()).toBe(0);
  });

  test('addEntry appends entries and returns this for chaining', () => {
    const tracker = new StepTracker();
    const result = tracker.addEntry('2024-01-01', 5000).addEntry('2024-01-02', 8000);
    expect(result).toBe(tracker);
    expect(tracker.entries).toEqual([
      { date: '2024-01-01', steps: 5000 },
      { date: '2024-01-02', steps: 8000 },
    ]);
  });

  test('entries getter returns a copy, not internal reference', () => {
    const tracker = new StepTracker();
    tracker.addEntry('2024-01-01', 5000);
    const snapshot = tracker.entries;
    snapshot.push({ date: 'fake', steps: 1 });
    expect(tracker.entries.length).toBe(1);
  });

  test('totalSteps sums all entries', () => {
    const tracker = new StepTracker();
    tracker.addEntry('d1', 1000).addEntry('d2', 2000).addEntry('d3', 3000);
    expect(tracker.totalSteps()).toBe(6000);
  });

  test('averageSteps computes mean rounded to 2 decimals', () => {
    const tracker = new StepTracker();
    tracker.addEntry('d1', 1000).addEntry('d2', 2000).addEntry('d3', 1000);
    expect(tracker.averageSteps()).toBe(1333.33);
  });

  test('daysMeetingGoal counts days at or above goal', () => {
    const tracker = new StepTracker();
    tracker.addEntry('d1', 5000).addEntry('d2', 10000).addEntry('d3', 15000);
    expect(tracker.daysMeetingGoal(10000)).toBe(2);
  });

  test('bestDay returns null when no entries', () => {
    const tracker = new StepTracker();
    expect(tracker.bestDay()).toBeNull();
  });

  test('bestDay returns entry with highest steps', () => {
    const tracker = new StepTracker();
    tracker.addEntry('d1', 3000).addEntry('d2', 9000).addEntry('d3', 5000);
    expect(tracker.bestDay()).toEqual({ date: 'd2', steps: 9000 });
  });

  test('summary aggregates all metrics including levelBreakdown', () => {
    const tracker = new StepTracker();
    tracker.addEntry('d1', 2000); // sedentary
    tracker.addEntry('d2', 6000); // low_active
    tracker.addEntry('d3', 11000); // active
    tracker.addEntry('d4', 13000); // highly_active
    const summary = tracker.summary(10000);
    expect(summary.totalEntries).toBe(4);
    expect(summary.totalSteps).toBe(32000);
    expect(summary.averageSteps).toBe(8000);
    expect(summary.daysMeetingGoal).toBe(2);
    expect(summary.bestDay).toEqual({ date: 'd4', steps: 13000 });
    expect(summary.levelBreakdown).toEqual({
      sedentary: 1,
      low_active: 1,
      active: 1,
      highly_active: 1,
    });
  });

  test('summary with no goal argument sets daysMeetingGoal to null', () => {
    const tracker = new StepTracker();
    tracker.addEntry('d1', 5000);
    const summary = tracker.summary();
    expect(summary.daysMeetingGoal).toBeNull();
  });

  test('addEntry throws on invalid date', () => {
    const tracker = new StepTracker();
    expect(() => tracker.addEntry(null, 1000)).toThrow(TypeError);
    expect(() => tracker.addEntry(42, 1000)).toThrow(TypeError);
  });

  test('addEntry throws on invalid steps', () => {
    const tracker = new StepTracker();
    expect(() => tracker.addEntry('2024-01-01', -5)).toThrow(TypeError);
    expect(() => tracker.addEntry('2024-01-01', 'abc')).toThrow(TypeError);
    expect(() => tracker.addEntry('2024-01-01', NaN)).toThrow(TypeError);
  });
});

