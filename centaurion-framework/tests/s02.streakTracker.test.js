'use strict';

const {
  StreakStore,
  isValidDateStr,
  addDays,
  toEpochDay,
} = require('../src/s02/streakTracker');

describe('s02 streakTracker helpers', () => {
  test('isValidDateStr accepts well-formed calendar dates', () => {
    expect(isValidDateStr('2024-01-01')).toBe(true);
    expect(isValidDateStr('2024-12-31')).toBe(true);
  });

  test('isValidDateStr rejects malformed or impossible dates', () => {
    expect(isValidDateStr('2024-13-01')).toBe(false);
    expect(isValidDateStr('2024-02-30')).toBe(false);
    expect(isValidDateStr('not-a-date')).toBe(false);
    expect(isValidDateStr(20240101)).toBe(false);
  });

  test('addDays moves forward and backward across month/year boundaries', () => {
    expect(addDays('2024-01-01', 1)).toBe('2024-01-02');
    expect(addDays('2024-01-01', -1)).toBe('2023-12-31');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29'); // leap year
    expect(addDays('2024-12-31', 1)).toBe('2025-01-01');
  });

  test('toEpochDay is monotonically increasing and throws on invalid input', () => {
    expect(toEpochDay('2024-01-02')).toBe(toEpochDay('2024-01-01') + 1);
    expect(() => toEpochDay('bad')).toThrow(/invalid date/);
  });
});

describe('s02 StreakStore', () => {
  test('recordDay stores and getRecord retrieves a value', () => {
    const store = new StreakStore();
    const result = store.recordDay('u1', '2024-01-01', true);
    expect(result).toEqual({ userId: 'u1', date: '2024-01-01', completed: true });
    expect(store.getRecord('u1', '2024-01-01')).toBe(true);
  });

  test('recordDay defaults completed to true', () => {
    const store = new StreakStore();
    store.recordDay('u1', '2024-01-01');
    expect(store.getRecord('u1', '2024-01-01')).toBe(true);
  });

  test('recordDay overwrites an existing day', () => {
    const store = new StreakStore();
    store.recordDay('u1', '2024-01-01', true);
    store.recordDay('u1', '2024-01-01', false);
    expect(store.getRecord('u1', '2024-01-01')).toBe(false);
  });

  test('recordDay validates userId, date, and completed type', () => {
    const store = new StreakStore();
    expect(() => store.recordDay(undefined, '2024-01-01', true)).toThrow(/userId/);
    expect(() => store.recordDay('u1', '2024-99-99', true)).toThrow(/invalid date/);
    expect(() => store.recordDay('u1', '2024-01-01', 'yes')).toThrow(/boolean/);
  });

  test('getRecord returns undefined for unknown user or unknown date', () => {
    const store = new StreakStore();
    store.recordDay('u1', '2024-01-01', true);
    expect(store.getRecord('unknown', '2024-01-01')).toBeUndefined();
    expect(store.getRecord('u1', '2024-05-05')).toBeUndefined();
  });

  test('getHistory returns entries sorted ascending by date', () => {
    const store = new StreakStore();
    store.recordDay('u1', '2024-01-03', true);
    store.recordDay('u1', '2024-01-01', true);
    store.recordDay('u1', '2024-01-02', false);
    expect(store.getHistory('u1')).toEqual([
      { date: '2024-01-01', completed: true },
      { date: '2024-01-02', completed: false },
      { date: '2024-01-03', completed: true },
    ]);
  });

  test('getHistory returns empty array for a user with no records', () => {
    const store = new StreakStore();
    expect(store.getHistory('ghost')).toEqual([]);
  });

  test('getCurrentStreak counts consecutive completed days ending at the latest record', () => {
    const store = new StreakStore();
    store.recordDay('u1', '2024-01-01', true);
    store.recordDay('u1', '2024-01-02', true);
    store.recordDay('u1', '2024-01-03', true);
    expect(store.getCurrentStreak('u1')).toBe(3);
  });

  test('getCurrentStreak is 0 when the most recent record is not completed', () => {
    const store = new StreakStore();
    store.recordDay('u1', '2024-01-01', true);
    store.recordDay('u1', '2024-01-02', true);
    store.recordDay('u1', '2024-01-03', false);
    expect(store.getCurrentStreak('u1')).toBe(0);
  });

  test('getCurrentStreak accepts an explicit asOfDateStr', () => {
    const store = new StreakStore();
    store.recordDay('u1', '2024-01-01', true);
    store.recordDay('u1', '2024-01-02', true);
    store.recordDay('u1', '2024-01-03', false);
    expect(store.getCurrentStreak('u1', '2024-01-02')).toBe(2);
  });

  test('getCurrentStreak returns 0 for a date with no record (gap treated as broken streak)', () => {
    const store = new StreakStore();
    store.recordDay('u1', '2024-01-01', true);
    expect(store.getCurrentStreak('u1', '2024-01-05')).toBe(0);
  });

  test('getCurrentStreak returns 0 for a user with no history', () => {
    const store = new StreakStore();
    expect(store.getCurrentStreak('nobody')).toBe(0);
  });

  test('getCurrentStreak throws on invalid asOfDateStr', () => {
    const store = new StreakStore();
    store.recordDay('u1', '2024-01-01', true);
    expect(() => store.getCurrentStreak('u1', 'bad-date')).toThrow(/invalid date/);
  });

  test('getLongestStreak finds the longest run of consecutive completed days', () => {
    const store = new StreakStore();
    store.recordDay('u1', '2024-01-01', true);
    store.recordDay('u1', '2024-01-02', true);
    store.recordDay('u1', '2024-01-03', true);
    store.recordDay('u1', '2024-01-04', false);
    store.recordDay('u1', '2024-01-05', true);
    store.recordDay('u1', '2024-01-06', true);
    expect(store.getLongestStreak('u1')).toBe(3);
  });

  test('getLongestStreak returns 0 when no days are completed', () => {
    const store = new StreakStore();
    store.recordDay('u1', '2024-01-01', false);
    store.recordDay('u1', '2024-01-02', false);
    expect(store.getLongestStreak('u1')).toBe(0);
  });

  test('getLongestStreak returns 0 for an unknown user', () => {
    const store = new StreakStore();
    expect(store.getLongestStreak('ghost')).toBe(0);
  });

  test('getWeeklySummary counts completed days and computes a rounded completion rate', () => {
    const store = new StreakStore();
    store.recordDay('u1', '2024-01-01', true);
    store.recordDay('u1', '2024-01-02', true);
    store.recordDay('u1', '2024-01-03', true);
    store.recordDay('u1', '2024-01-04', false);
    const summary = store.getWeeklySummary('u1', '2024-01-01');
    expect(summary.daysCompleted).toBe(3);
    expect(summary.totalDays).toBe(7);
    expect(summary.completionRate).toBe(0.43);
    expect(summary.days).toHaveLength(7);
    expect(summary.days[0]).toEqual({ date: '2024-01-01', completed: true });
    expect(summary.days[6]).toEqual({ date: '2024-01-07', completed: false });
  });

  test('getWeeklySummary throws on an invalid weekStartDateStr', () => {
    const store = new StreakStore();
    expect(() => store.getWeeklySummary('u1', 'nope')).toThrow(/invalid date/);
  });

  test('reset clears a user\'s history without affecting other users', () => {
    const store = new StreakStore();
    store.recordDay('u1', '2024-01-01', true);
    store.recordDay('u2', '2024-01-01', true);
    store.reset('u1');
    expect(store.getHistory('u1')).toEqual([]);
    expect(store.getCurrentStreak('u1')).toBe(0);
    expect(store.getHistory('u2')).toHaveLength(1);
  });

  test('multiple users are tracked independently', () => {
    const store = new StreakStore();
    store.recordDay('alice', '2024-01-01', true);
    store.recordDay('alice', '2024-01-02', true);
    store.recordDay('bob', '2024-01-01', false);
    expect(store.getCurrentStreak('alice')).toBe(2);
    expect(store.getCurrentStreak('bob')).toBe(0);
  });
});

