'use strict';

const {
  scoreSleepSession,
  classifyScore,
  validateSession,
  SleepTracker,
} = require('../src/s02/sleepQualityScore');

describe('s02 sleepQualityScore', () => {
  describe('scoreSleepSession', () => {
    test('computes a high score for a near-ideal session', () => {
      const result = scoreSleepSession({
        durationMinutes: 480,
        efficiencyPercent: 90,
        interruptions: 1,
        remMinutes: 90,
        deepMinutes: 70,
      });
      expect(result.components.durationScore).toBeCloseTo(100, 5);
      expect(result.components.efficiencyScore).toBeCloseTo(90, 5);
      expect(result.components.interruptionScore).toBeCloseTo(90, 5);
      expect(result.components.remScore).toBeCloseTo(100, 5);
      expect(result.components.deepScore).toBeCloseTo(100, 5);
      expect(result.score).toBe(96);
      expect(result.grade).toBe('excellent');
    });

    test('computes a mid-range score for a mediocre session', () => {
      const result = scoreSleepSession({
        durationMinutes: 300,
        efficiencyPercent: 70,
        interruptions: 3,
        remMinutes: 40,
        deepMinutes: 20,
      });
      expect(result.components.durationScore).toBeCloseTo(62.5, 5);
      expect(result.components.remScore).toBeCloseTo(44.4444, 3);
      expect(result.components.deepScore).toBeCloseTo(28.5714, 3);
      expect(result.score).toBe(60);
      expect(result.grade).toBe('fair');
    });

    test('clamps duration above target to 100', () => {
      const result = scoreSleepSession({
        durationMinutes: 600,
        efficiencyPercent: 100,
        interruptions: 0,
        remMinutes: 200,
        deepMinutes: 200,
      });
      expect(result.components.durationScore).toBe(100);
      expect(result.components.remScore).toBe(100);
      expect(result.components.deepScore).toBe(100);
      expect(result.score).toBe(100);
      expect(result.grade).toBe('excellent');
    });

    test('clamps interruption score to 0 for many interruptions', () => {
      const result = scoreSleepSession({
        durationMinutes: 480,
        efficiencyPercent: 50,
        interruptions: 50,
        remMinutes: 0,
        deepMinutes: 0,
      });
      expect(result.components.interruptionScore).toBe(0);
    });

    test('throws TypeError when a required field is missing', () => {
      expect(() =>
        scoreSleepSession({
          efficiencyPercent: 90,
          interruptions: 1,
          remMinutes: 90,
          deepMinutes: 70,
        })
      ).toThrow(TypeError);
    });

    test('throws TypeError when a field is not a number', () => {
      expect(() =>
        scoreSleepSession({
          durationMinutes: '480',
          efficiencyPercent: 90,
          interruptions: 1,
          remMinutes: 90,
          deepMinutes: 70,
        })
      ).toThrow(TypeError);
    });

    test('throws RangeError for negative duration', () => {
      expect(() =>
        scoreSleepSession({
          durationMinutes: -5,
          efficiencyPercent: 90,
          interruptions: 1,
          remMinutes: 90,
          deepMinutes: 70,
        })
      ).toThrow(RangeError);
    });

    test('throws RangeError for out-of-bounds efficiency', () => {
      expect(() =>
        scoreSleepSession({
          durationMinutes: 480,
          efficiencyPercent: 150,
          interruptions: 1,
          remMinutes: 90,
          deepMinutes: 70,
        })
      ).toThrow(RangeError);
    });

    test('throws RangeError for negative interruptions', () => {
      expect(() =>
        scoreSleepSession({
          durationMinutes: 480,
          efficiencyPercent: 90,
          interruptions: -1,
          remMinutes: 90,
          deepMinutes: 70,
        })
      ).toThrow(RangeError);
    });
  });

  describe('classifyScore', () => {
    test('boundaries map to expected grades', () => {
      expect(classifyScore(100)).toBe('excellent');
      expect(classifyScore(90)).toBe('excellent');
      expect(classifyScore(89)).toBe('good');
      expect(classifyScore(75)).toBe('good');
      expect(classifyScore(74)).toBe('fair');
      expect(classifyScore(60)).toBe('fair');
      expect(classifyScore(59)).toBe('poor');
      expect(classifyScore(0)).toBe('poor');
    });

    test('throws TypeError for non-number input', () => {
      expect(() => classifyScore('90')).toThrow(TypeError);
    });
  });

  describe('validateSession', () => {
    test('does not throw for a valid session', () => {
      expect(() =>
        validateSession({
          durationMinutes: 400,
          efficiencyPercent: 80,
          interruptions: 2,
          remMinutes: 60,
          deepMinutes: 50,
        })
      ).not.toThrow();
    });

    test('throws TypeError for non-object input', () => {
      expect(() => validateSession(null)).toThrow(TypeError);
      expect(() => validateSession(undefined)).toThrow(TypeError);
    });
  });

  describe('SleepTracker', () => {
    const baseSession = {
      durationMinutes: 480,
      efficiencyPercent: 90,
      interruptions: 1,
      remMinutes: 90,
      deepMinutes: 70,
    };

    test('addSession stores a scored record and returns it', () => {
      const tracker = new SleepTracker();
      const record = tracker.addSession('user-1', '2026-01-01', baseSession);
      expect(record.date).toBe('2026-01-01');
      expect(record.score).toBe(96);
      expect(record.grade).toBe('excellent');
    });

    test('getSessions returns sessions sorted by date ascending', () => {
      const tracker = new SleepTracker();
      tracker.addSession('user-1', '2026-01-03', baseSession);
      tracker.addSession('user-1', '2026-01-01', baseSession);
      tracker.addSession('user-1', '2026-01-02', baseSession);
      const sessions = tracker.getSessions('user-1');
      expect(sessions.map((s) => s.date)).toEqual([
        '2026-01-01',
        '2026-01-02',
        '2026-01-03',
      ]);
    });

    test('getSessions returns empty array for unknown user', () => {
      const tracker = new SleepTracker();
      expect(tracker.getSessions('nobody')).toEqual([]);
    });

    test('getAverageScore returns 0 when no sessions exist', () => {
      const tracker = new SleepTracker();
      expect(tracker.getAverageScore('nobody')).toBe(0);
    });

    test('getAverageScore averages scores across sessions', () => {
      const tracker = new SleepTracker();
      tracker.addSession('user-1', '2026-01-01', baseSession); // score 96
      tracker.addSession('user-1', '2026-01-02', {
        durationMinutes: 300,
        efficiencyPercent: 70,
        interruptions: 3,
        remMinutes: 40,
        deepMinutes: 20,
      }); // score 60
      expect(tracker.getAverageScore('user-1')).toBe(78);
    });

    test('getWeeklySummary aggregates only sessions within the 7-day window', () => {
      const tracker = new SleepTracker();
      tracker.addSession('user-1', '2026-01-01', baseSession); // in window, score 96
      tracker.addSession('user-1', '2026-01-05', {
        durationMinutes: 300,
        efficiencyPercent: 70,
        interruptions: 3,
        remMinutes: 40,
        deepMinutes: 20,
      }); // in window, score 60
      tracker.addSession('user-1', '2026-01-09', baseSession); // outside window (day 8)

      const summary = tracker.getWeeklySummary('user-1', '2026-01-01');
      expect(summary.sessionCount).toBe(2);
      expect(summary.averageScore).toBe(78);
      expect(summary.averageDuration).toBe(390);
      expect(summary.grade).toBe('good');
    });

    test('getWeeklySummary returns zeroed summary when no sessions in window', () => {
      const tracker = new SleepTracker();
      tracker.addSession('user-1', '2026-01-20', baseSession);
      const summary = tracker.getWeeklySummary('user-1', '2026-01-01');
      expect(summary).toEqual({
        sessionCount: 0,
        averageScore: 0,
        averageDuration: 0,
        grade: 'poor',
      });
    });

    test('addSession throws when userId is missing', () => {
      const tracker = new SleepTracker();
      expect(() => tracker.addSession(undefined, '2026-01-01', baseSession)).toThrow(
        TypeError
      );
    });

    test('addSession propagates validation errors from invalid sessions', () => {
      const tracker = new SleepTracker();
      expect(() =>
        tracker.addSession('user-1', '2026-01-01', { durationMinutes: -1 })
      ).toThrow();
    });
  });
});

