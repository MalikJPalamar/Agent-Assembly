'use strict';

const {
  toDayKey,
  addDays,
  getDaysInRange,
  computeSessionLoad,
  classifyLoad,
  classifyRisk,
  TrainingLoadTracker,
} = require('../src/s02/trainingLoad');

describe('s02 trainingLoad - toDayKey', () => {
  test('accepts valid YYYY-MM-DD string', () => {
    expect(toDayKey('2026-01-05')).toBe('2026-01-05');
  });

  test('accepts Date object and normalizes to UTC day key', () => {
    const d = new Date(Date.UTC(2026, 0, 5, 15, 30));
    expect(toDayKey(d)).toBe('2026-01-05');
  });

  test('accepts parseable date string', () => {
    expect(toDayKey('2026-03-10T08:00:00Z')).toBe('2026-03-10');
  });

  test('throws on invalid Date object', () => {
    expect(() => toDayKey(new Date('invalid'))).toThrow(TypeError);
  });

  test('throws on unparseable string', () => {
    expect(() => toDayKey('not-a-date')).toThrow(TypeError);
  });

  test('throws on non-string non-Date input', () => {
    expect(() => toDayKey(12345)).toThrow(TypeError);
  });
});

describe('s02 trainingLoad - addDays / getDaysInRange', () => {
  test('addDays moves forward correctly', () => {
    expect(addDays('2026-01-01', 5)).toBe('2026-01-06');
  });

  test('addDays moves backward correctly', () => {
    expect(addDays('2026-01-06', -5)).toBe('2026-01-01');
  });

  test('addDays handles month rollover', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
  });

  test('addDays handles year rollover', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  test('getDaysInRange returns inclusive ascending window', () => {
    const range = getDaysInRange('2026-01-10', 3);
    expect(range).toEqual(['2026-01-08', '2026-01-09', '2026-01-10']);
  });

  test('getDaysInRange of size 1 returns just the end day', () => {
    expect(getDaysInRange('2026-01-10', 1)).toEqual(['2026-01-10']);
  });

  test('getDaysInRange throws on non-positive days', () => {
    expect(() => getDaysInRange('2026-01-10', 0)).toThrow(RangeError);
  });

  test('getDaysInRange throws on non-integer days', () => {
    expect(() => getDaysInRange('2026-01-10', 2.5)).toThrow(RangeError);
  });
});

describe('s02 trainingLoad - computeSessionLoad', () => {
  test('computes load as duration * rpe', () => {
    expect(computeSessionLoad({ durationMinutes: 60, rpe: 5 })).toBe(300);
  });

  test('handles fractional rpe', () => {
    expect(computeSessionLoad({ durationMinutes: 30, rpe: 7.5 })).toBe(225);
  });

  test('throws when session is not an object', () => {
    expect(() => computeSessionLoad(null)).toThrow(TypeError);
    expect(() => computeSessionLoad('x')).toThrow(TypeError);
  });

  test('throws when durationMinutes is missing or invalid', () => {
    expect(() => computeSessionLoad({ rpe: 5 })).toThrow(TypeError);
    expect(() => computeSessionLoad({ durationMinutes: 0, rpe: 5 })).toThrow(TypeError);
    expect(() => computeSessionLoad({ durationMinutes: -10, rpe: 5 })).toThrow(TypeError);
  });

  test('throws when rpe is out of 1-10 bounds', () => {
    expect(() => computeSessionLoad({ durationMinutes: 60, rpe: 0 })).toThrow(RangeError);
    expect(() => computeSessionLoad({ durationMinutes: 60, rpe: 11 })).toThrow(RangeError);
  });
});

describe('s02 trainingLoad - classifyLoad', () => {
  test('classifies light load', () => {
    expect(classifyLoad(0)).toBe('light');
    expect(classifyLoad(149)).toBe('light');
  });

  test('classifies moderate load', () => {
    expect(classifyLoad(150)).toBe('moderate');
    expect(classifyLoad(299)).toBe('moderate');
  });

  test('classifies high load', () => {
    expect(classifyLoad(300)).toBe('high');
    expect(classifyLoad(499)).toBe('high');
  });

  test('classifies very-high load', () => {
    expect(classifyLoad(500)).toBe('very-high');
    expect(classifyLoad(1000)).toBe('very-high');
  });

  test('throws on negative or non-numeric load', () => {
    expect(() => classifyLoad(-1)).toThrow(TypeError);
    expect(() => classifyLoad('x')).toThrow(TypeError);
  });
});

describe('s02 trainingLoad - classifyRisk', () => {
  test('returns insufficient-data for null/undefined', () => {
    expect(classifyRisk(null)).toBe('insufficient-data');
    expect(classifyRisk(undefined)).toBe('insufficient-data');
  });

  test('classifies undertraining below 0.8', () => {
    expect(classifyRisk(0.5)).toBe('undertraining');
  });

  test('classifies optimal between 0.8 and 1.3 inclusive', () => {
    expect(classifyRisk(0.8)).toBe('optimal');
    expect(classifyRisk(1.0)).toBe('optimal');
    expect(classifyRisk(1.3)).toBe('optimal');
  });

  test('classifies caution between 1.3 and 1.5', () => {
    expect(classifyRisk(1.4)).toBe('caution');
    expect(classifyRisk(1.5)).toBe('caution');
  });

  test('classifies high-risk above 1.5', () => {
    expect(classifyRisk(1.6)).toBe('high-risk');
  });

  test('throws on invalid non-null numeric input', () => {
    expect(() => classifyRisk(-1)).toThrow(TypeError);
    expect(() => classifyRisk('x')).toThrow(TypeError);
  });
});

describe('s02 trainingLoad - TrainingLoadTracker', () => {
  test('addSession returns computed load', () => {
    const tracker = new TrainingLoadTracker();
    const load = tracker.addSession('2026-02-01', { durationMinutes: 45, rpe: 6 });
    expect(load).toBe(270);
  });

  test('dailyLoad sums multiple sessions on same day', () => {
    const tracker = new TrainingLoadTracker();
    tracker.addSession('2026-02-01', { durationMinutes: 30, rpe: 5 });
    tracker.addSession('2026-02-01', { durationMinutes: 20, rpe: 4 });
    expect(tracker.dailyLoad('2026-02-01')).toBe(30 * 5 + 20 * 4);
  });

  test('dailyLoad is zero for a day with no sessions', () => {
    const tracker = new TrainingLoadTracker();
    expect(tracker.dailyLoad('2026-02-01')).toBe(0);
  });

  test('sessionCount counts sessions for a given day', () => {
    const tracker = new TrainingLoadTracker();
    tracker.addSession('2026-02-01', { durationMinutes: 30, rpe: 5 });
    tracker.addSession('2026-02-01', { durationMinutes: 20, rpe: 4 });
    tracker.addSession('2026-02-02', { durationMinutes: 10, rpe: 3 });
    expect(tracker.sessionCount('2026-02-01')).toBe(2);
    expect(tracker.sessionCount('2026-02-02')).toBe(1);
    expect(tracker.sessionCount('2026-02-03')).toBe(0);
  });

  test('acuteLoad averages the trailing 7-day window', () => {
    const tracker = new TrainingLoadTracker();
    // Put a 700-load session on day 1 of a 7-day window ending day 7.
    tracker.addSession('2026-02-01', { durationMinutes: 100, rpe: 7 });
    const acute = tracker.acuteLoad('2026-02-07');
    expect(acute).toBeCloseTo(700 / 7, 6);
  });

  test('chronicLoad averages the trailing 28-day window', () => {
    const tracker = new TrainingLoadTracker();
    tracker.addSession('2026-01-01', { durationMinutes: 100, rpe: 7 });
    const chronic = tracker.chronicLoad('2026-01-28');
    expect(chronic).toBeCloseTo(700 / 28, 6);
  });

  test('acwr returns null when chronic load is zero', () => {
    const tracker = new TrainingLoadTracker();
    expect(tracker.acwr('2026-02-07')).toBeNull();
  });

  test('acwr computes ratio of acute to chronic load', () => {
    const tracker = new TrainingLoadTracker();
    // Steady daily load of 100 for 28 days means acute == chronic == 100, acwr == 1.
    for (let i = 0; i < 28; i += 1) {
      const day = addDays('2026-01-01', i);
      tracker.addSession(day, { durationMinutes: 20, rpe: 5 });
    }
    const endDay = addDays('2026-01-01', 27);
    expect(tracker.acwr(endDay)).toBeCloseTo(1, 6);
  });

  test('riskLevel reflects acwr classification', () => {
    const tracker = new TrainingLoadTracker();
    for (let i = 0; i < 28; i += 1) {
      const day = addDays('2026-01-01', i);
      tracker.addSession(day, { durationMinutes: 20, rpe: 5 });
    }
    const endDay = addDays('2026-01-01', 27);
    expect(tracker.riskLevel(endDay)).toBe('optimal');
  });

  test('riskLevel is insufficient-data with no history', () => {
    const tracker = new TrainingLoadTracker();
    expect(tracker.riskLevel('2026-03-01')).toBe('insufficient-data');
  });

  test('weeklySummary aggregates totals over the trailing 7 days', () => {
    const tracker = new TrainingLoadTracker();
    tracker.addSession('2026-02-01', { durationMinutes: 60, rpe: 5 });
    tracker.addSession('2026-02-03', { durationMinutes: 30, rpe: 4 });
    const summary = tracker.weeklySummary('2026-02-07');
    expect(summary.startDay).toBe('2026-02-01');
    expect(summary.endDay).toBe('2026-02-07');
    expect(summary.totalLoad).toBe(300 + 120);
    expect(summary.sessionsCount).toBe(2);
    expect(summary.averageDailyLoad).toBeCloseTo((300 + 120) / 7, 6);
  });

  test('weeklySummary returns zeros when there are no sessions in range', () => {
    const tracker = new TrainingLoadTracker();
    const summary = tracker.weeklySummary('2026-05-01');
    expect(summary.totalLoad).toBe(0);
    expect(summary.sessionsCount).toBe(0);
    expect(summary.averageDailyLoad).toBe(0);
  });

  test('sessions outside the trailing window are excluded from acute/chronic load', () => {
    const tracker = new TrainingLoadTracker();
    tracker.addSession('2026-01-01', { durationMinutes: 100, rpe: 7 }); // far in the past
    const acute = tracker.acuteLoad('2026-03-01');
    expect(acute).toBe(0);
  });
});

