'use strict';

const {
  classifyIntensity,
  classifyWorkoutType,
  WorkoutClassifier,
} = require('../src/s02/workoutClassifier');

describe('s02 workoutClassifier', () => {
  describe('classifyIntensity', () => {
    test('classifies rest below 50% max HR', () => {
      expect(classifyIntensity(90, 200)).toBe('rest');
    });

    test('classifies light at exactly 50% max HR', () => {
      expect(classifyIntensity(100, 200)).toBe('light');
    });

    test('classifies moderate at exactly 60% max HR', () => {
      expect(classifyIntensity(120, 200)).toBe('moderate');
    });

    test('classifies vigorous at exactly 70% max HR', () => {
      expect(classifyIntensity(140, 200)).toBe('vigorous');
    });

    test('classifies peak at exactly 85% max HR', () => {
      expect(classifyIntensity(170, 200)).toBe('peak');
    });

    test('classifies peak above 85% max HR', () => {
      expect(classifyIntensity(180, 200)).toBe('peak');
    });

    test('throws on negative avgHeartRate', () => {
      expect(() => classifyIntensity(-1, 200)).toThrow(TypeError);
    });

    test('throws on non-positive maxHeartRate', () => {
      expect(() => classifyIntensity(100, 0)).toThrow(TypeError);
    });

    test('throws on non-numeric avgHeartRate', () => {
      expect(() => classifyIntensity('a', 200)).toThrow(TypeError);
    });
  });

  describe('classifyWorkoutType', () => {
    test('classifies run from high steps-per-minute', () => {
      const session = { durationMin: 30, steps: 4000, avgHeartRate: 150, maxHeartRate: 200 };
      expect(classifyWorkoutType(session)).toBe('run');
    });

    test('classifies walk from moderate steps-per-minute', () => {
      const session = { durationMin: 30, steps: 1500, avgHeartRate: 120, maxHeartRate: 200 };
      expect(classifyWorkoutType(session)).toBe('walk');
    });

    test('classifies hiit from peak intensity and short duration with low steps', () => {
      const session = { durationMin: 20, steps: 50, avgHeartRate: 190, maxHeartRate: 200 };
      expect(classifyWorkoutType(session)).toBe('hiit');
    });

    test('classifies strength from vigorous intensity and low steps over longer duration', () => {
      const session = { durationMin: 40, steps: 30, avgHeartRate: 160, maxHeartRate: 200 };
      expect(classifyWorkoutType(session)).toBe('strength');
    });

    test('classifies other when no specific pattern matches', () => {
      const session = { durationMin: 60, steps: 100, avgHeartRate: 100, maxHeartRate: 200 };
      expect(classifyWorkoutType(session)).toBe('other');
    });

    test('defaults steps to 0 when omitted', () => {
      const session = { durationMin: 45, avgHeartRate: 90, maxHeartRate: 200 };
      expect(classifyWorkoutType(session)).toBe('other');
    });

    test('throws on missing session object', () => {
      expect(() => classifyWorkoutType(null)).toThrow(TypeError);
    });

    test('throws on non-positive durationMin', () => {
      expect(() => classifyWorkoutType({ durationMin: 0, avgHeartRate: 100, maxHeartRate: 200 })).toThrow(TypeError);
    });
  });

  describe('WorkoutClassifier', () => {
    test('addSession assigns incrementing ids and computed fields', () => {
      const classifier = new WorkoutClassifier();
      const first = classifier.addSession({ durationMin: 30, steps: 4000, avgHeartRate: 150, maxHeartRate: 200 });
      const second = classifier.addSession({ durationMin: 40, steps: 30, avgHeartRate: 160, maxHeartRate: 200 });

      expect(first.id).toBe(1);
      expect(first.type).toBe('run');
      expect(first.intensity).toBe('vigorous');

      expect(second.id).toBe(2);
      expect(second.type).toBe('strength');
      expect(second.intensity).toBe('vigorous');
    });

    test('getSessions returns defensive copies', () => {
      const classifier = new WorkoutClassifier();
      classifier.addSession({ durationMin: 30, steps: 4000, avgHeartRate: 150, maxHeartRate: 200 });

      const sessions = classifier.getSessions();
      sessions[0].type = 'tampered';

      expect(classifier.getSessions()[0].type).toBe('run');
    });

    test('summary on empty classifier returns zeroed stats', () => {
      const classifier = new WorkoutClassifier();
      expect(classifier.summary()).toEqual({ total: 0, counts: {}, avgIntensityPct: 0 });
    });

    test('summary aggregates counts and average intensity percentage', () => {
      const classifier = new WorkoutClassifier();
      classifier.addSession({ durationMin: 30, steps: 4000, avgHeartRate: 150, maxHeartRate: 200 });
      classifier.addSession({ durationMin: 40, steps: 30, avgHeartRate: 160, maxHeartRate: 200 });

      const summary = classifier.summary();
      expect(summary.total).toBe(2);
      expect(summary.counts).toEqual({ run: 1, strength: 1 });
      expect(summary.avgIntensityPct).toBeCloseTo(0.775, 4);
    });
  });
});

