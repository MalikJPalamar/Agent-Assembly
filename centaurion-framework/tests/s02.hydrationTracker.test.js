'use strict';

const { HydrationStore, toMl, dateKey } = require('../src/s02/hydrationTracker');

describe('s02 hydrationTracker: toMl', () => {
  test('ml passthrough', () => {
    expect(toMl(500, 'ml')).toBe(500);
  });

  test('defaults to ml when unit omitted', () => {
    expect(toMl(250)).toBe(250);
  });

  test('liter conversions', () => {
    expect(toMl(1, 'l')).toBe(1000);
    expect(toMl(1.5, 'liter')).toBe(1500);
    expect(toMl(0.5, 'litre')).toBe(500);
  });

  test('oz conversion is approximately correct', () => {
    expect(toMl(1, 'oz')).toBeCloseTo(29.5735, 4);
    expect(toMl(8, 'floz')).toBeCloseTo(236.588, 2);
  });

  test('cup conversion', () => {
    expect(toMl(1, 'cup')).toBeCloseTo(236.588, 3);
  });

  test('is case-insensitive for unit', () => {
    expect(toMl(1, 'L')).toBe(1000);
    expect(toMl(1, 'OZ')).toBeCloseTo(29.5735, 4);
  });

  test('throws on unsupported unit', () => {
    expect(() => toMl(1, 'gallon')).toThrow('Unsupported unit');
  });

  test('throws on non-number amount', () => {
    expect(() => toMl('abc', 'ml')).toThrow(TypeError);
    expect(() => toMl(NaN, 'ml')).toThrow(TypeError);
  });

  test('throws on negative amount', () => {
    expect(() => toMl(-1, 'ml')).toThrow(RangeError);
  });
});

describe('s02 hydrationTracker: dateKey', () => {
  test('extracts YYYY-MM-DD from ISO timestamp', () => {
    expect(dateKey('2026-01-05T10:30:00.000Z')).toBe('2026-01-05');
  });

  test('accepts epoch millis', () => {
    expect(dateKey(0)).toBe('1970-01-01');
  });

  test('throws on invalid timestamp', () => {
    expect(() => dateKey('not-a-date')).toThrow(TypeError);
  });
});

describe('s02 hydrationTracker: HydrationStore basics', () => {
  let store;

  beforeEach(() => {
    store = new HydrationStore();
  });

  test('addLog requires userId', () => {
    expect(() => store.addLog(undefined, { amount: 100 })).toThrow(TypeError);
  });

  test('addLog stores a normalized entry in ml', () => {
    const entry = store.addLog('u1', { amount: 1, unit: 'l', timestamp: '2026-02-01T08:00:00.000Z' });
    expect(entry).toEqual({
      amountMl: 1000,
      timestamp: '2026-02-01T08:00:00.000Z',
      dateKey: '2026-02-01',
    });
  });

  test('addLog defaults timestamp to now when omitted', () => {
    const before = Date.now();
    const entry = store.addLog('u1', { amount: 200 });
    const after = Date.now();
    const ts = new Date(entry.timestamp).getTime();
    expect(ts).toBeGreaterThanOrEqual(before);
    expect(ts).toBeLessThanOrEqual(after);
  });

  test('getLogs returns a defensive copy', () => {
    store.addLog('u1', { amount: 100, timestamp: '2026-02-01T08:00:00.000Z' });
    const logs = store.getLogs('u1');
    logs.push({ amountMl: 9999 });
    expect(store.getLogs('u1')).toHaveLength(1);
  });

  test('getLogs returns empty array for unknown user', () => {
    expect(store.getLogs('ghost')).toEqual([]);
  });

  test('getDailyTotal sums entries for the given date only', () => {
    store.addLog('u1', { amount: 300, timestamp: '2026-02-01T07:00:00.000Z' });
    store.addLog('u1', { amount: 200, timestamp: '2026-02-01T19:00:00.000Z' });
    store.addLog('u1', { amount: 500, timestamp: '2026-02-02T07:00:00.000Z' });
    expect(store.getDailyTotal('u1', '2026-02-01')).toBe(500);
    expect(store.getDailyTotal('u1', '2026-02-02')).toBe(500);
    expect(store.getDailyTotal('u1', '2026-02-03')).toBe(0);
  });

  test('reset clears logs for a user only', () => {
    store.addLog('u1', { amount: 100, timestamp: '2026-02-01T07:00:00.000Z' });
    store.addLog('u2', { amount: 100, timestamp: '2026-02-01T07:00:00.000Z' });
    store.reset('u1');
    expect(store.getLogs('u1')).toEqual([]);
    expect(store.getLogs('u2')).toHaveLength(1);
  });
});

describe('s02 hydrationTracker: goals and progress', () => {
  let store;

  beforeEach(() => {
    store = new HydrationStore();
  });

  test('setDailyGoal validates positive numeric goal', () => {
    expect(() => store.setDailyGoal('u1', 0)).toThrow(RangeError);
    expect(() => store.setDailyGoal('u1', -5)).toThrow(RangeError);
    expect(() => store.setDailyGoal('u1', 'x')).toThrow(RangeError);
    expect(() => store.setDailyGoal(undefined, 2000)).toThrow(TypeError);
  });

  test('getDailyGoal returns null when unset', () => {
    expect(store.getDailyGoal('u1')).toBeNull();
  });

  test('getGoalProgress without a goal reports goal:null and met:false', () => {
    store.addLog('u1', { amount: 1000, timestamp: '2026-02-01T07:00:00.000Z' });
    const progress = store.getGoalProgress('u1', '2026-02-01');
    expect(progress).toEqual({ total: 1000, goal: null, percent: null, met: false });
  });

  test('getGoalProgress computes percent and met flag', () => {
    store.setDailyGoal('u1', 2000);
    store.addLog('u1', { amount: 1500, timestamp: '2026-02-01T07:00:00.000Z' });
    const progress = store.getGoalProgress('u1', '2026-02-01');
    expect(progress.total).toBe(1500);
    expect(progress.goal).toBe(2000);
    expect(progress.percent).toBe(75);
    expect(progress.met).toBe(false);
  });

  test('getGoalProgress reports met true when total meets or exceeds goal', () => {
    store.setDailyGoal('u1', 2000);
    store.addLog('u1', { amount: 2500, timestamp: '2026-02-01T07:00:00.000Z' });
    const progress = store.getGoalProgress('u1', '2026-02-01');
    expect(progress.met).toBe(true);
    expect(progress.percent).toBe(125);
  });
});

describe('s02 hydrationTracker: weekly summary', () => {
  let store;

  beforeEach(() => {
    store = new HydrationStore();
  });

  test('returns 7 consecutive days ending at endDateStr, in order', () => {
    const summary = store.getWeeklySummary('u1', '2026-02-07');
    expect(summary).toHaveLength(7);
    expect(summary[0].date).toBe('2026-02-01');
    expect(summary[6].date).toBe('2026-02-07');
  });

  test('aggregates totals per day correctly within the week', () => {
    store.addLog('u1', { amount: 400, timestamp: '2026-02-03T06:00:00.000Z' });
    store.addLog('u1', { amount: 100, timestamp: '2026-02-03T18:00:00.000Z' });
    store.addLog('u1', { amount: 700, timestamp: '2026-02-05T06:00:00.000Z' });
    const summary = store.getWeeklySummary('u1', '2026-02-07');
    const byDate = Object.fromEntries(summary.map((d) => [d.date, d.total]));
    expect(byDate['2026-02-03']).toBe(500);
    expect(byDate['2026-02-05']).toBe(700);
    expect(byDate['2026-02-01']).toBe(0);
  });

  test('throws on invalid endDateStr', () => {
    expect(() => store.getWeeklySummary('u1', 'not-a-date')).toThrow(TypeError);
  });
});

