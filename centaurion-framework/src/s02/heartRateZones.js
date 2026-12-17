'use strict';

/**
 * Heart rate zone utilities for wearable workout data.
 * Standard 5-zone model based on percentage of max heart rate (maxHR):
 *   Zone 1 (Warm Up):    50% - 60%
 *   Zone 2 (Fat Burn):   60% - 70%
 *   Zone 3 (Aerobic):    70% - 80%
 *   Zone 4 (Anaerobic):  80% - 90%
 *   Zone 5 (Max Effort): 90% - 100%
 */

const ZONE_DEFS = [
  { zone: 1, label: 'Warm Up', lowPct: 0.5, highPct: 0.6 },
  { zone: 2, label: 'Fat Burn', lowPct: 0.6, highPct: 0.7 },
  { zone: 3, label: 'Aerobic', lowPct: 0.7, highPct: 0.8 },
  { zone: 4, label: 'Anaerobic', lowPct: 0.8, highPct: 0.9 },
  { zone: 5, label: 'Max Effort', lowPct: 0.9, highPct: 1.0 },
];

function computeZones(maxHR) {
  if (typeof maxHR !== 'number' || !Number.isFinite(maxHR) || maxHR <= 0) {
    throw new Error('maxHR must be a positive finite number');
  }
  return ZONE_DEFS.map((def) => ({
    zone: def.zone,
    label: def.label,
    min: Math.round(maxHR * def.lowPct),
    max: Math.round(maxHR * def.highPct),
  }));
}

function classifyHeartRate(heartRate, zones) {
  if (typeof heartRate !== 'number' || !Number.isFinite(heartRate)) {
    throw new Error('heartRate must be a finite number');
  }
  if (!Array.isArray(zones) || zones.length === 0) {
    throw new Error('zones must be a non-empty array');
  }
  if (heartRate < zones[0].min) {
    return 0;
  }
  for (const z of zones) {
    if (heartRate >= z.min && heartRate <= z.max) {
      return z.zone;
    }
  }
  const topZone = zones[zones.length - 1];
  if (heartRate > topZone.max) {
    return topZone.zone;
  }
  return 0;
}

class ZoneTracker {
  constructor(maxHR) {
    this.maxHR = maxHR;
    this.zones = computeZones(maxHR);
    this.readings = [];
  }

  addReading(heartRate, label) {
    if (typeof heartRate !== 'number' || !Number.isFinite(heartRate)) {
      throw new Error('heartRate must be a finite number');
    }
    const zone = classifyHeartRate(heartRate, this.zones);
    const reading = { heartRate, zone, label: label === undefined ? null : label };
    this.readings.push(reading);
    return reading;
  }

  getReadings() {
    return this.readings.slice();
  }

  getZoneCounts() {
    const counts = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const r of this.readings) {
      counts[r.zone] += 1;
    }
    return counts;
  }

  getZoneDistribution() {
    const total = this.readings.length;
    const counts = this.getZoneCounts();
    const dist = {};
    for (let z = 0; z <= 5; z += 1) {
      dist[z] = total === 0 ? 0 : Math.round((counts[z] / total) * 1000) / 10;
    }
    return dist;
  }

  getDominantZone() {
    if (this.readings.length === 0) {
      return null;
    }
    const counts = this.getZoneCounts();
    let best = 0;
    let bestCount = -1;
    for (let z = 0; z <= 5; z += 1) {
      if (counts[z] > bestCount) {
        bestCount = counts[z];
        best = z;
      }
    }
    return best;
  }

  reset() {
    this.readings = [];
  }
}

module.exports = { computeZones, classifyHeartRate, ZoneTracker };

