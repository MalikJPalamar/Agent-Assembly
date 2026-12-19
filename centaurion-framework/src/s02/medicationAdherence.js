'use strict';

/**
 * medicationAdherence: tracks scheduled medication doses for wearable-sandbox
 * users, classifies each dose as taken-on-time / taken-late / missed / pending,
 * and aggregates adherence rates per patient and per medication.
 *
 * Purely additive module: no dependency on other src/s02 files.
 */

const DEFAULT_GRACE_MINUTES = 30;

function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

function toTimestamp(value, fieldName) {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) {
    throw new TypeError(`${fieldName} must be a valid date/ISO string`);
  }
  return d.getTime();
}

function validateDose(dose) {
  if (!dose || typeof dose !== 'object') {
    throw new TypeError('dose must be an object');
  }
  if (!isNonEmptyString(dose.medication)) {
    throw new TypeError('dose.medication must be a non-empty string');
  }
  if (dose.scheduledAt === undefined || dose.scheduledAt === null) {
    throw new TypeError('dose.scheduledAt is required');
  }
  const scheduledAt = toTimestamp(dose.scheduledAt, 'dose.scheduledAt');
  let takenAt = null;
  if (dose.takenAt !== undefined && dose.takenAt !== null) {
    takenAt = toTimestamp(dose.takenAt, 'dose.takenAt');
  }
  return {
    medication: dose.medication.trim(),
    scheduledAt,
    takenAt,
    dosage: dose.dosage === undefined ? null : dose.dosage,
  };
}

/**
 * Classifies a single normalized dose record.
 * @param {{scheduledAt:number, takenAt:?number}} dose normalized dose (ms timestamps)
 * @param {?number} referenceTime ms timestamp used to decide pending vs missed when not taken
 * @param {number} graceMinutes allowed lateness window in minutes
 * @returns {'taken_on_time'|'taken_late'|'missed'|'pending'}
 */
function computeStatus(dose, referenceTime, graceMinutes = DEFAULT_GRACE_MINUTES) {
  if (!dose || typeof dose.scheduledAt !== 'number') {
    throw new TypeError('dose.scheduledAt (ms timestamp) is required');
  }
  const graceMs = graceMinutes * 60000;
  if (dose.takenAt !== null && dose.takenAt !== undefined) {
    const diffMs = dose.takenAt - dose.scheduledAt;
    return diffMs <= graceMs ? 'taken_on_time' : 'taken_late';
  }
  const ref = referenceTime === undefined || referenceTime === null ? Date.now() : referenceTime;
  return dose.scheduledAt + graceMs < ref ? 'missed' : 'pending';
}

/**
 * Computes an adherence rate (percentage, rounded to 1 decimal) across a list
 * of normalized dose records. Pending doses are excluded from the denominator.
 */
function computeAdherenceRate(doses, referenceTime, graceMinutes = DEFAULT_GRACE_MINUTES) {
  let counted = 0;
  let good = 0;
  for (const dose of doses) {
    const status = computeStatus(dose, referenceTime, graceMinutes);
    if (status === 'pending') continue;
    counted += 1;
    if (status === 'taken_on_time' || status === 'taken_late') good += 1;
  }
  if (counted === 0) return 0;
  return Math.round((good / counted) * 1000) / 10;
}

class AdherenceTracker {
  constructor(options = {}) {
    this.graceMinutes = typeof options.graceMinutes === 'number' ? options.graceMinutes : DEFAULT_GRACE_MINUTES;
    this._byPatient = new Map();
    this._nextId = 1;
  }

  addDose(patientId, dose) {
    if (!isNonEmptyString(patientId)) {
      throw new TypeError('patientId must be a non-empty string');
    }
    const normalized = validateDose(dose);
    const record = Object.assign({ id: this._nextId++, patientId }, normalized);
    if (!this._byPatient.has(patientId)) {
      this._byPatient.set(patientId, []);
    }
    this._byPatient.get(patientId).push(record);
    return record;
  }

  getDoses(patientId) {
    return (this._byPatient.get(patientId) || []).slice();
  }

  getAdherenceRate(patientId, referenceTime) {
    const doses = this.getDoses(patientId);
    return computeAdherenceRate(doses, referenceTime, this.graceMinutes);
  }

  getMissedDoses(patientId, referenceTime) {
    return this.getDoses(patientId).filter(
      (d) => computeStatus(d, referenceTime, this.graceMinutes) === 'missed'
    );
  }

  getSummary(patientId, referenceTime) {
    const doses = this.getDoses(patientId);
    const summary = { total: doses.length, onTime: 0, late: 0, missed: 0, pending: 0, adherenceRate: 0 };
    for (const dose of doses) {
      const status = computeStatus(dose, referenceTime, this.graceMinutes);
      if (status === 'taken_on_time') summary.onTime += 1;
      else if (status === 'taken_late') summary.late += 1;
      else if (status === 'missed') summary.missed += 1;
      else summary.pending += 1;
    }
    summary.adherenceRate = computeAdherenceRate(doses, referenceTime, this.graceMinutes);
    return summary;
  }

  groupByMedication(patientId, referenceTime) {
    const doses = this.getDoses(patientId);
    const groups = new Map();
    for (const dose of doses) {
      if (!groups.has(dose.medication)) groups.set(dose.medication, []);
      groups.get(dose.medication).push(dose);
    }
    const result = {};
    for (const [medication, medDoses] of groups.entries()) {
      result[medication] = {
        total: medDoses.length,
        adherenceRate: computeAdherenceRate(medDoses, referenceTime, this.graceMinutes),
      };
    }
    return result;
  }
}

module.exports = {
  DEFAULT_GRACE_MINUTES,
  validateDose,
  computeStatus,
  computeAdherenceRate,
  AdherenceTracker,
};

