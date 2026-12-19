'use strict';

const {
  DEFAULT_GRACE_MINUTES,
  validateDose,
  computeStatus,
  computeAdherenceRate,
  AdherenceTracker,
} = require('../src/s02/medicationAdherence');

const BASE = new Date('2024-01-01T08:00:00.000Z').getTime();

function mins(n) {
  return n * 60000;
}

describe('medicationAdherence.validateDose', () => {
  test('normalizes a valid dose', () => {
    const normalized = validateDose({
      medication: 'Metformin',
      scheduledAt: '2024-01-01T08:00:00.000Z',
      takenAt: '2024-01-01T08:05:00.000Z',
      dosage: '500mg',
    });
    expect(normalized.medication).toBe('Metformin');
    expect(normalized.scheduledAt).toBe(BASE);
    expect(normalized.takenAt).toBe(BASE + mins(5));
    expect(normalized.dosage).toBe('500mg');
  });

  test('allows missing takenAt and dosage', () => {
    const normalized = validateDose({ medication: 'Aspirin', scheduledAt: BASE });
    expect(normalized.takenAt).toBeNull();
    expect(normalized.dosage).toBeNull();
  });

  test('throws on missing medication', () => {
    expect(() => validateDose({ scheduledAt: BASE })).toThrow(TypeError);
  });

  test('throws on invalid scheduledAt', () => {
    expect(() => validateDose({ medication: 'X', scheduledAt: 'not-a-date' })).toThrow(TypeError);
  });

  test('throws on invalid takenAt', () => {
    expect(() =>
      validateDose({ medication: 'X', scheduledAt: BASE, takenAt: 'nope' })
    ).toThrow(TypeError);
  });

  test('throws when dose is not an object', () => {
    expect(() => validateDose(null)).toThrow(TypeError);
  });
});

describe('medicationAdherence.computeStatus', () => {
  test('on time when taken exactly at scheduled time', () => {
    const status = computeStatus({ scheduledAt: BASE, takenAt: BASE });
    expect(status).toBe('taken_on_time');
  });

  test('on time when taken early', () => {
    const status = computeStatus({ scheduledAt: BASE, takenAt: BASE - mins(60) });
    expect(status).toBe('taken_on_time');
  });

  test('on time exactly at grace boundary', () => {
    const status = computeStatus({ scheduledAt: BASE, takenAt: BASE + mins(DEFAULT_GRACE_MINUTES) });
    expect(status).toBe('taken_on_time');
  });

  test('late just past the grace boundary', () => {
    const status = computeStatus({ scheduledAt: BASE, takenAt: BASE + mins(DEFAULT_GRACE_MINUTES) + 1 });
    expect(status).toBe('taken_late');
  });

  test('missed when not taken and past grace window', () => {
    const status = computeStatus({ scheduledAt: BASE, takenAt: null }, BASE + mins(DEFAULT_GRACE_MINUTES + 1));
    expect(status).toBe('missed');
  });

  test('pending when not taken and still within window', () => {
    const status = computeStatus({ scheduledAt: BASE, takenAt: null }, BASE + mins(1));
    expect(status).toBe('pending');
  });

  test('respects a custom grace period', () => {
    const status = computeStatus({ scheduledAt: BASE, takenAt: BASE + mins(90) }, undefined, 120);
    expect(status).toBe('taken_on_time');
  });

  test('throws without scheduledAt', () => {
    expect(() => computeStatus({ takenAt: BASE })).toThrow(TypeError);
  });
});

describe('medicationAdherence.computeAdherenceRate', () => {
  test('returns 0 for empty doses list', () => {
    expect(computeAdherenceRate([])).toBe(0);
  });

  test('excludes pending doses from denominator', () => {
    const doses = [
      { scheduledAt: BASE, takenAt: BASE },
      { scheduledAt: BASE + mins(10), takenAt: null },
    ];
    const rate = computeAdherenceRate(doses, BASE + mins(5));
    expect(rate).toBe(100);
  });

  test('computes partial adherence rate', () => {
    const doses = [
      { scheduledAt: BASE, takenAt: BASE },
      { scheduledAt: BASE + mins(60), takenAt: null },
    ];
    const rate = computeAdherenceRate(doses, BASE + mins(200));
    expect(rate).toBe(50);
  });
});

describe('AdherenceTracker', () => {
  test('addDose validates patientId', () => {
    const tracker = new AdherenceTracker();
    expect(() => tracker.addDose('', { medication: 'X', scheduledAt: BASE })).toThrow(TypeError);
  });

  test('addDose stores and assigns incrementing ids', () => {
    const tracker = new AdherenceTracker();
    const d1 = tracker.addDose('p1', { medication: 'A', scheduledAt: BASE });
    const d2 = tracker.addDose('p1', { medication: 'B', scheduledAt: BASE + mins(10) });
    expect(d1.id).toBe(1);
    expect(d2.id).toBe(2);
    expect(tracker.getDoses('p1')).toHaveLength(2);
  });

  test('keeps patients isolated', () => {
    const tracker = new AdherenceTracker();
    tracker.addDose('p1', { medication: 'A', scheduledAt: BASE });
    tracker.addDose('p2', { medication: 'B', scheduledAt: BASE });
    expect(tracker.getDoses('p1')).toHaveLength(1);
    expect(tracker.getDoses('p2')).toHaveLength(1);
    expect(tracker.getDoses('unknown')).toEqual([]);
  });

  test('getAdherenceRate reflects taken/missed doses only', () => {
    const tracker = new AdherenceTracker();
    tracker.addDose('p1', { medication: 'A', scheduledAt: BASE, takenAt: BASE });
    tracker.addDose('p1', { medication: 'A', scheduledAt: BASE + mins(60), takenAt: null });
    const rate = tracker.getAdherenceRate('p1', BASE + mins(200));
    expect(rate).toBe(50);
  });

  test('getMissedDoses returns only missed records', () => {
    const tracker = new AdherenceTracker();
    tracker.addDose('p1', { medication: 'A', scheduledAt: BASE, takenAt: null });
    tracker.addDose('p1', { medication: 'B', scheduledAt: BASE + mins(500), takenAt: null });
    const missed = tracker.getMissedDoses('p1', BASE + mins(100));
    expect(missed).toHaveLength(1);
    expect(missed[0].medication).toBe('A');
  });

  test('getSummary counts each status bucket correctly', () => {
    const tracker = new AdherenceTracker();
    tracker.addDose('p1', { medication: 'A', scheduledAt: BASE, takenAt: BASE });
    tracker.addDose('p1', { medication: 'A', scheduledAt: BASE + mins(10), takenAt: BASE + mins(10) + mins(DEFAULT_GRACE_MINUTES) + 1 });
    tracker.addDose('p1', { medication: 'A', scheduledAt: BASE + mins(20), takenAt: null });
    tracker.addDose('p1', { medication: 'A', scheduledAt: BASE + mins(10000), takenAt: null });
    const summary = tracker.getSummary('p1', BASE + mins(100));
    expect(summary.total).toBe(4);
    expect(summary.onTime).toBe(1);
    expect(summary.late).toBe(1);
    expect(summary.missed).toBe(1);
    expect(summary.pending).toBe(1);
    expect(summary.adherenceRate).toBeCloseTo((2 / 3) * 100, 1);
  });

  test('getSummary on empty patient returns zeros', () => {
    const tracker = new AdherenceTracker();
    const summary = tracker.getSummary('ghost');
    expect(summary).toEqual({ total: 0, onTime: 0, late: 0, missed: 0, pending: 0, adherenceRate: 0 });
  });

  test('groupByMedication aggregates per-medication rates', () => {
    const tracker = new AdherenceTracker();
    tracker.addDose('p1', { medication: 'A', scheduledAt: BASE, takenAt: BASE });
    tracker.addDose('p1', { medication: 'A', scheduledAt: BASE + mins(10), takenAt: null });
    tracker.addDose('p1', { medication: 'B', scheduledAt: BASE, takenAt: BASE });
    const groups = tracker.groupByMedication('p1', BASE + mins(100));
    expect(groups.A.total).toBe(2);
    expect(groups.A.adherenceRate).toBe(50);
    expect(groups.B.total).toBe(1);
    expect(groups.B.adherenceRate).toBe(100);
  });

  test('custom graceMinutes option affects classification', () => {
    const tracker = new AdherenceTracker({ graceMinutes: 120 });
    tracker.addDose('p1', { medication: 'A', scheduledAt: BASE, takenAt: BASE + mins(90) });
    const summary = tracker.getSummary('p1', BASE + mins(200));
    expect(summary.onTime).toBe(1);
    expect(summary.late).toBe(0);
  });
});

