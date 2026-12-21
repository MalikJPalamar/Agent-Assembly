'use strict';

function classifyIntensity(avgHeartRate, maxHeartRate) {
  if (typeof avgHeartRate !== 'number' || Number.isNaN(avgHeartRate) || avgHeartRate < 0) {
    throw new TypeError('avgHeartRate must be a non-negative number');
  }
  if (typeof maxHeartRate !== 'number' || Number.isNaN(maxHeartRate) || maxHeartRate <= 0) {
    throw new TypeError('maxHeartRate must be a positive number');
  }
  const pct = avgHeartRate / maxHeartRate;
  if (pct < 0.5) return 'rest';
  if (pct < 0.6) return 'light';
  if (pct < 0.7) return 'moderate';
  if (pct < 0.85) return 'vigorous';
  return 'peak';
}

function classifyWorkoutType(session) {
  if (!session || typeof session !== 'object') {
    throw new TypeError('session must be an object');
  }
  const { durationMin, avgHeartRate, maxHeartRate, steps = 0 } = session;
  if (typeof durationMin !== 'number' || Number.isNaN(durationMin) || durationMin <= 0) {
    throw new TypeError('durationMin must be a positive number');
  }
  const stepsPerMin = steps / durationMin;
  const intensity = classifyIntensity(avgHeartRate, maxHeartRate);
  if (stepsPerMin >= 120) return 'run';
  if (stepsPerMin >= 40) return 'walk';
  if (intensity === 'peak' && durationMin <= 25) return 'hiit';
  if ((intensity === 'vigorous' || intensity === 'peak') && stepsPerMin < 10) return 'strength';
  return 'other';
}

class WorkoutClassifier {
  constructor() {
    this._sessions = [];
    this._nextId = 1;
  }

  addSession(session) {
    const intensity = classifyIntensity(session.avgHeartRate, session.maxHeartRate);
    const type = classifyWorkoutType(session);
    const tagged = {
      id: this._nextId++,
      ...session,
      intensity,
      type,
    };
    this._sessions.push(tagged);
    return { ...tagged };
  }

  getSessions() {
    return this._sessions.map((s) => ({ ...s }));
  }

  summary() {
    const counts = {};
    let intensitySum = 0;
    for (const s of this._sessions) {
      counts[s.type] = (counts[s.type] || 0) + 1;
      intensitySum += s.avgHeartRate / s.maxHeartRate;
    }
    const total = this._sessions.length;
    return {
      total,
      counts,
      avgIntensityPct: total === 0 ? 0 : Math.round((intensitySum / total) * 10000) / 10000,
    };
  }
}

module.exports = { classifyIntensity, classifyWorkoutType, WorkoutClassifier };

