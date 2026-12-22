'use strict';

const {
  estimateCalories,
  classifyIntensity,
  CalorieTracker,
} = require('../src/s02/caloriesEstimator');

describe('s02 caloriesEstimator - estimateCalories', () => {
  test('computes calories using MET formula', () => {
    expect(estimateCalories({ met: 5, weightKg: 70, durationMinutes: 30 })).toBeCloseTo(183.75, 2);
  });

  test('computes calories for a different activity', () => {
    expect(estimateCalories({ met: 3, weightKg: 60, durationMinutes: 45 })).toBeCloseTo(141.75, 2);
  });

  test('rounds to 2 decimal places', () => {
    const result = estimateCalories({ met: 4.3, weightKg: 68.2, durationMinutes: 22 });
    expect(Number.isInteger(result * 100)).toBe(true);
  });

  test('throws when met is zero or negative', () => {
    expect(() => estimateCalories({ met: 0, weightKg: 70, durationMinutes: 30 })).toThrow();
    expect(() => estimateCalories({ met: -2, weightKg: 70, durationMinutes: 30 })).toThrow();
  });

  test('throws when weightKg is zero or negative', () => {
    expect(() => estimateCalories({ met: 5, weightKg: 0, durationMinutes: 30 })).toThrow();
    expect(() => estimateCalories({ met: 5, weightKg: -10, durationMinutes: 30 })).toThrow();
  });

  test('throws when durationMinutes is zero or negative', () => {
    expect(() => estimateCalories({ met: 5, weightKg: 70, durationMinutes: 0 })).toThrow();
    expect(() => estimateCalories({ met: 5, weightKg: 70, durationMinutes: -5 })).toThrow();
  });

  test('throws when met is not a number', () => {
    expect(() => estimateCalories({ met: 'five', weightKg: 70, durationMinutes: 30 })).toThrow();
  });
});

describe('s02 caloriesEstimator - classifyIntensity', () => {
  test('classifies light activity below 3 MET', () => {
    expect(classifyIntensity(1.5)).toBe('light');
    expect(classifyIntensity(2.99)).toBe('light');
  });

  test('classifies moderate activity between 3 and 6 MET', () => {
    expect(classifyIntensity(3)).toBe('moderate');
    expect(classifyIntensity(4.5)).toBe('moderate');
    expect(classifyIntensity(5.99)).toBe('moderate');
  });

  test('classifies vigorous activity at or above 6 MET', () => {
    expect(classifyIntensity(6)).toBe('vigorous');
    expect(classifyIntensity(10)).toBe('vigorous');
  });

  test('throws for invalid met value', () => {
    expect(() => classifyIntensity(0)).toThrow();
    expect(() => classifyIntensity(-1)).toThrow();
  });
});

describe('s02 caloriesEstimator - CalorieTracker', () => {
  let tracker;

  beforeEach(() => {
    tracker = new CalorieTracker();
  });

  test('logs an activity and returns computed entry', () => {
    const entry = tracker.logActivity('user-1', {
      met: 5,
      weightKg: 70,
      durationMinutes: 30,
      timestamp: '2024-01-01T08:00:00.000Z',
    });
    expect(entry.calories).toBeCloseTo(183.75, 2);
    expect(entry.intensity).toBe('moderate');
    expect(entry.timestamp).toBe('2024-01-01T08:00:00.000Z');
  });

  test('assigns a default timestamp when none provided', () => {
    const entry = tracker.logActivity('user-1', { met: 2, weightKg: 60, durationMinutes: 20 });
    expect(typeof entry.timestamp).toBe('string');
    expect(entry.timestamp.length).toBeGreaterThan(0);
  });

  test('throws for invalid userId', () => {
    expect(() => tracker.logActivity('', { met: 5, weightKg: 70, durationMinutes: 30 })).toThrow();
    expect(() => tracker.logActivity(null, { met: 5, weightKg: 70, durationMinutes: 30 })).toThrow();
  });

  test('throws for missing activity object', () => {
    expect(() => tracker.logActivity('user-1', null)).toThrow();
  });

  test('propagates validation errors from estimateCalories', () => {
    expect(() => tracker.logActivity('user-1', { met: 0, weightKg: 70, durationMinutes: 30 })).toThrow();
  });

  test('getUserEntries returns empty array for unknown user', () => {
    expect(tracker.getUserEntries('ghost')).toEqual([]);
  });

  test('getUserEntries returns copies, not internal references', () => {
    tracker.logActivity('user-1', { met: 4, weightKg: 65, durationMinutes: 25 });
    const entries = tracker.getUserEntries('user-1');
    entries[0].calories = 999999;
    const entriesAgain = tracker.getUserEntries('user-1');
    expect(entriesAgain[0].calories).not.toBe(999999);
  });

  test('isolates entries between different users', () => {
    tracker.logActivity('user-1', { met: 4, weightKg: 65, durationMinutes: 25 });
    tracker.logActivity('user-2', { met: 7, weightKg: 80, durationMinutes: 40 });
    expect(tracker.getUserEntries('user-1')).toHaveLength(1);
    expect(tracker.getUserEntries('user-2')).toHaveLength(1);
  });

  test('getDailyTotal sums calories only for the given date', () => {
    tracker.logActivity('user-1', {
      met: 5, weightKg: 70, durationMinutes: 30, timestamp: '2024-02-01T06:00:00.000Z',
    });
    tracker.logActivity('user-1', {
      met: 3, weightKg: 70, durationMinutes: 20, timestamp: '2024-02-01T18:00:00.000Z',
    });
    tracker.logActivity('user-1', {
      met: 8, weightKg: 70, durationMinutes: 15, timestamp: '2024-02-02T09:00:00.000Z',
    });

    const total = tracker.getDailyTotal('user-1', '2024-02-01');
    const expected = estimateCalories({ met: 5, weightKg: 70, durationMinutes: 30 })
      + estimateCalories({ met: 3, weightKg: 70, durationMinutes: 20 });
    expect(total).toBeCloseTo(expected, 2);
  });

  test('getDailyTotal returns 0 when no entries match the date', () => {
    tracker.logActivity('user-1', {
      met: 5, weightKg: 70, durationMinutes: 30, timestamp: '2024-02-01T06:00:00.000Z',
    });
    expect(tracker.getDailyTotal('user-1', '2099-01-01')).toBe(0);
  });

  test('getDailyTotal throws for invalid dateStr', () => {
    expect(() => tracker.getDailyTotal('user-1', '')).toThrow();
  });

  test('getSummary aggregates totals and intensity breakdown', () => {
    tracker.logActivity('user-1', { met: 2, weightKg: 60, durationMinutes: 30 }); // light
    tracker.logActivity('user-1', { met: 4, weightKg: 60, durationMinutes: 20 }); // moderate
    tracker.logActivity('user-1', { met: 7, weightKg: 60, durationMinutes: 10 }); // vigorous

    const summary = tracker.getSummary('user-1');
    expect(summary.entryCount).toBe(3);
    expect(summary.totalMinutes).toBe(60);
    expect(summary.byIntensity).toEqual({ light: 1, moderate: 1, vigorous: 1 });

    const expectedTotal = estimateCalories({ met: 2, weightKg: 60, durationMinutes: 30 })
      + estimateCalories({ met: 4, weightKg: 60, durationMinutes: 20 })
      + estimateCalories({ met: 7, weightKg: 60, durationMinutes: 10 });
    expect(summary.totalCalories).toBeCloseTo(expectedTotal, 2);
  });

  test('getSummary returns zeroed structure for unknown user', () => {
    const summary = tracker.getSummary('nobody');
    expect(summary).toEqual({
      entryCount: 0,
      totalCalories: 0,
      totalMinutes: 0,
      byIntensity: { light: 0, moderate: 0, vigorous: 0 },
    });
  });

  test('getTopActivity returns the highest-calorie entry', () => {
    tracker.logActivity('user-1', { met: 2, weightKg: 60, durationMinutes: 10, timestamp: 'a' });
    tracker.logActivity('user-1', { met: 9, weightKg: 90, durationMinutes: 60, timestamp: 'b' });
    tracker.logActivity('user-1', { met: 3, weightKg: 60, durationMinutes: 15, timestamp: 'c' });

    const top = tracker.getTopActivity('user-1');
    expect(top.timestamp).toBe('b');
  });

  test('getTopActivity returns null for user with no entries', () => {
    expect(tracker.getTopActivity('nobody')).toBeNull();
  });

  test('clearUser removes all entries for a user', () => {
    tracker.logActivity('user-1', { met: 4, weightKg: 60, durationMinutes: 20 });
    tracker.clearUser('user-1');
    expect(tracker.getUserEntries('user-1')).toEqual([]);
    expect(tracker.getSummary('user-1').entryCount).toBe(0);
  });
});

