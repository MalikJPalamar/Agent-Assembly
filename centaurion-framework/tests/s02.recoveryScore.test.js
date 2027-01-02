'use strict';

const {
  computeRecoveryScore,
  classifyRecovery,
  RecoveryTracker,
} = require('../src/s02/recoveryScore');

describe('s02 recoveryScore module', () => {
  describe('computeRecoveryScore', () => {
    test('returns a near-maximal score for excellent sleep, ideal ACWR, and normal HR', () => {
      const score = computeRecoveryScore({
        sleepScore: 100,
        acwr: 1.0,
        restingHR: 50,
        baselineHR: 50,
      });
      expect(score).toBeGreaterThan(90);
      expect(score).toBeLessThanOrEqual(100);
    });

    test('penalizes overtraining (high ACWR) heavily', () => {
      const normal = computeRecoveryScore({
        sleepScore: 80,
        acwr: 1.0,
        restingHR: 50,
        baselineHR: 50,
      });
      const overtrained = computeRecoveryScore({
        sleepScore: 80,
        acwr: 2.0,
        restingHR: 50,
        baselineHR: 50,
      });
      expect(overtrained).toBeLessThan(normal);
    });

    test('penalizes undertraining (low ACWR) mildly', () => {
      const normal = computeRecoveryScore({
        sleepScore: 80,
        acwr: 1.0,
        restingHR: 50,
        baselineHR: 50,
      });
      const undertrained = computeRecoveryScore({
        sleepScore: 80,
        acwr: 0.3,
        restingHR: 50,
        baselineHR: 50,
      });
      expect(undertrained).toBeLessThan(normal);
    });

    test('penalizes elevated resting heart rate relative to baseline', () => {
      const normal = computeRecoveryScore({
        sleepScore: 80,
        acwr: 1.0,
        restingHR: 50,
        baselineHR: 50,
      });
      const elevated = computeRecoveryScore({
        sleepScore: 80,
        acwr: 1.0,
        restingHR: 65,
        baselineHR: 50,
      });
      expect(elevated).toBeLessThan(normal);
    });

    test('does not reward resting HR below baseline beyond full HR component', () => {
      const belowBaseline = computeRecoveryScore({
        sleepScore: 80,
        acwr: 1.0,
        restingHR: 40,
        baselineHR: 50,
      });
      const atBaseline = computeRecoveryScore({
        sleepScore: 80,
        acwr: 1.0,
        restingHR: 50,
        baselineHR: 50,
      });
      expect(belowBaseline).toBe(atBaseline);
    });

    test('never returns a value below 0', () => {
      const score = computeRecoveryScore({
        sleepScore: 0,
        acwr: 3.0,
        restingHR: 120,
        baselineHR: 50,
      });
      expect(score).toBeGreaterThanOrEqual(0);
    });

    test('never returns a value above 100', () => {
      const score = computeRecoveryScore({
        sleepScore: 100,
        acwr: 1.0,
        restingHR: 30,
        baselineHR: 50,
      });
      expect(score).toBeLessThanOrEqual(100);
    });

    test('throws when sleepScore is missing or out of range', () => {
      expect(() =>
        computeRecoveryScore({ acwr: 1.0, restingHR: 50, baselineHR: 50 })
      ).toThrow();
      expect(() =>
        computeRecoveryScore({
          sleepScore: 150,
          acwr: 1.0,
          restingHR: 50,
          baselineHR: 50,
        })
      ).toThrow();
      expect(() =>
        computeRecoveryScore({
          sleepScore: -5,
          acwr: 1.0,
          restingHR: 50,
          baselineHR: 50,
        })
      ).toThrow();
    });

    test('throws when acwr is missing or negative', () => {
      expect(() =>
        computeRecoveryScore({ sleepScore: 80, restingHR: 50, baselineHR: 50 })
      ).toThrow();
      expect(() =>
        computeRecoveryScore({
          sleepScore: 80,
          acwr: -1,
          restingHR: 50,
          baselineHR: 50,
        })
      ).toThrow();
    });

    test('throws when restingHR is missing or non-positive', () => {
      expect(() =>
        computeRecoveryScore({ sleepScore: 80, acwr: 1.0, baselineHR: 50 })
      ).toThrow();
      expect(() =>
        computeRecoveryScore({
          sleepScore: 80,
          acwr: 1.0,
          restingHR: 0,
          baselineHR: 50,
        })
      ).toThrow();
    });

    test('throws when baselineHR is missing or non-positive', () => {
      expect(() =>
        computeRecoveryScore({ sleepScore: 80, acwr: 1.0, restingHR: 50 })
      ).toThrow();
      expect(() =>
        computeRecoveryScore({
          sleepScore: 80,
          acwr: 1.0,
          restingHR: 50,
          baselineHR: -10,
        })
      ).toThrow();
    });
  });

  describe('classifyRecovery', () => {
    test('classifies >=80 as full', () => {
      expect(classifyRecovery(80)).toBe('full');
      expect(classifyRecovery(95)).toBe('full');
    });

    test('classifies 60-79 as good', () => {
      expect(classifyRecovery(60)).toBe('good');
      expect(classifyRecovery(79.9)).toBe('good');
    });

    test('classifies 40-59 as moderate', () => {
      expect(classifyRecovery(40)).toBe('moderate');
      expect(classifyRecovery(59.9)).toBe('moderate');
    });

    test('classifies 20-39 as low', () => {
      expect(classifyRecovery(20)).toBe('low');
      expect(classifyRecovery(39.9)).toBe('low');
    });

    test('classifies below 20 as poor', () => {
      expect(classifyRecovery(0)).toBe('poor');
      expect(classifyRecovery(19.9)).toBe('poor');
    });

    test('throws for out-of-range or non-numeric scores', () => {
      expect(() => classifyRecovery(-1)).toThrow();
      expect(() => classifyRecovery(101)).toThrow();
      expect(() => classifyRecovery('80')).toThrow();
      expect(() => classifyRecovery(NaN)).toThrow();
    });
  });

  describe('RecoveryTracker', () => {
    let tracker;

    beforeEach(() => {
      tracker = new RecoveryTracker();
    });

    test('starts empty', () => {
      expect(tracker.entries).toHaveLength(0);
      expect(tracker.getAverageScore()).toBe(0);
      expect(tracker.getTrend()).toBe('insufficient-data');
    });

    test('addEntry stores a classified entry and returns it', () => {
      const entry = tracker.addEntry('2027-01-02', {
        sleepScore: 90,
        acwr: 1.0,
        restingHR: 50,
        baselineHR: 50,
      });
      expect(entry.date).toBe('2027-01-02');
      expect(typeof entry.score).toBe('number');
      expect(entry.classification).toBe(classifyRecovery(entry.score));
      expect(tracker.entries).toHaveLength(1);
    });

    test('addEntry throws when date is missing', () => {
      expect(() =>
        tracker.addEntry(null, {
          sleepScore: 90,
          acwr: 1.0,
          restingHR: 50,
          baselineHR: 50,
        })
      ).toThrow();
    });

    test('addEntry propagates validation errors from computeRecoveryScore', () => {
      expect(() =>
        tracker.addEntry('2027-01-02', {
          sleepScore: 200,
          acwr: 1.0,
          restingHR: 50,
          baselineHR: 50,
        })
      ).toThrow();
    });

    test('getEntry returns the matching entry or null', () => {
      tracker.addEntry('2027-01-01', {
        sleepScore: 70,
        acwr: 1.0,
        restingHR: 55,
        baselineHR: 50,
      });
      expect(tracker.getEntry('2027-01-01')).not.toBeNull();
      expect(tracker.getEntry('2027-01-09')).toBeNull();
    });

    test('getAverageScore computes the mean across entries', () => {
      tracker.addEntry('2027-01-01', {
        sleepScore: 100,
        acwr: 1.0,
        restingHR: 50,
        baselineHR: 50,
      });
      tracker.addEntry('2027-01-02', {
        sleepScore: 0,
        acwr: 1.0,
        restingHR: 50,
        baselineHR: 50,
      });
      const avg = tracker.getAverageScore();
      const expected =
        (tracker.entries[0].score + tracker.entries[1].score) / 2;
      expect(avg).toBeCloseTo(expected, 2);
    });

    test('getTrend reports improving when scores rise over time', () => {
      tracker.addEntry('2027-01-01', {
        sleepScore: 30,
        acwr: 1.0,
        restingHR: 50,
        baselineHR: 50,
      });
      tracker.addEntry('2027-01-02', {
        sleepScore: 95,
        acwr: 1.0,
        restingHR: 50,
        baselineHR: 50,
      });
      expect(tracker.getTrend()).toBe('improving');
    });

    test('getTrend reports declining when scores fall over time', () => {
      tracker.addEntry('2027-01-01', {
        sleepScore: 95,
        acwr: 1.0,
        restingHR: 50,
        baselineHR: 50,
      });
      tracker.addEntry('2027-01-02', {
        sleepScore: 30,
        acwr: 1.0,
        restingHR: 50,
        baselineHR: 50,
      });
      expect(tracker.getTrend()).toBe('declining');
    });

    test('getTrend reports stable for similar scores', () => {
      tracker.addEntry('2027-01-01', {
        sleepScore: 80,
        acwr: 1.0,
        restingHR: 50,
        baselineHR: 50,
      });
      tracker.addEntry('2027-01-02', {
        sleepScore: 81,
        acwr: 1.0,
        restingHR: 50,
        baselineHR: 50,
      });
      expect(tracker.getTrend()).toBe('stable');
    });

    test('getEntriesByClassification filters correctly', () => {
      tracker.addEntry('2027-01-01', {
        sleepScore: 100,
        acwr: 1.0,
        restingHR: 50,
        baselineHR: 50,
      });
      tracker.addEntry('2027-01-02', {
        sleepScore: 5,
        acwr: 3.0,
        restingHR: 120,
        baselineHR: 50,
      });
      const full = tracker.getEntriesByClassification('full');
      const poor = tracker.getEntriesByClassification('poor');
      expect(full).toHaveLength(1);
      expect(poor).toHaveLength(1);
      expect(full[0].date).toBe('2027-01-01');
      expect(poor[0].date).toBe('2027-01-02');
    });

    test('getSummary reports count, averageScore, trend, and latestClassification', () => {
      tracker.addEntry('2027-01-01', {
        sleepScore: 90,
        acwr: 1.0,
        restingHR: 50,
        baselineHR: 50,
      });
      tracker.addEntry('2027-01-02', {
        sleepScore: 95,
        acwr: 1.0,
        restingHR: 50,
        baselineHR: 50,
      });
      const summary = tracker.getSummary();
      expect(summary.count).toBe(2);
      expect(summary.averageScore).toBe(tracker.getAverageScore());
      expect(summary.trend).toBe(tracker.getTrend());
      expect(summary.latestClassification).toBe(
        tracker.entries[1].classification
      );
    });

    test('clear resets all entries', () => {
      tracker.addEntry('2027-01-01', {
        sleepScore: 90,
        acwr: 1.0,
        restingHR: 50,
        baselineHR: 50,
      });
      tracker.clear();
      expect(tracker.entries).toHaveLength(0);
      expect(tracker.getSummary().count).toBe(0);
    });
  });
});

