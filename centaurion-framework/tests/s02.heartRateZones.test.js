'use strict';

const { computeZones, classifyHeartRate, ZoneTracker } = require('../src/s02/heartRateZones');

describe('s02 heartRateZones.computeZones', () => {
  test('throws on non-number maxHR', () => {
    expect(() => computeZones('200')).toThrow('maxHR must be a positive finite number');
  });

  test('throws on zero or negative maxHR', () => {
    expect(() => computeZones(0)).toThrow();
    expect(() => computeZones(-10)).toThrow();
  });

  test('throws on non-finite maxHR', () => {
    expect(() => computeZones(Infinity)).toThrow();
    expect(() => computeZones(NaN)).toThrow();
  });

  test('computes 5 zones with correct boundaries for maxHR=200', () => {
    const zones = computeZones(200);
    expect(zones).toHaveLength(5);
    expect(zones[0]).toEqual({ zone: 1, label: 'Warm Up', min: 100, max: 120 });
    expect(zones[1]).toEqual({ zone: 2, label: 'Fat Burn', min: 120, max: 140 });
    expect(zones[2]).toEqual({ zone: 3, label: 'Aerobic', min: 140, max: 160 });
    expect(zones[3]).toEqual({ zone: 4, label: 'Anaerobic', min: 160, max: 180 });
    expect(zones[4]).toEqual({ zone: 5, label: 'Max Effort', min: 180, max: 200 });
  });

  test('rounds boundaries for non-round maxHR', () => {
    const zones = computeZones(185);
    expect(zones[0].min).toBe(Math.round(185 * 0.5));
    expect(zones[4].max).toBe(185);
  });
});

describe('s02 heartRateZones.classifyHeartRate', () => {
  const zones = computeZones(200);

  test('throws on non-number heartRate', () => {
    expect(() => classifyHeartRate('150', zones)).toThrow('heartRate must be a finite number');
  });

  test('throws on empty/invalid zones array', () => {
    expect(() => classifyHeartRate(150, [])).toThrow('zones must be a non-empty array');
    expect(() => classifyHeartRate(150, null)).toThrow();
  });

  test('returns 0 for heart rate below zone 1', () => {
    expect(classifyHeartRate(50, zones)).toBe(0);
    expect(classifyHeartRate(99, zones)).toBe(0);
  });

  test('classifies exact zone boundaries to the lower zone when overlapping', () => {
    expect(classifyHeartRate(100, zones)).toBe(1);
    expect(classifyHeartRate(120, zones)).toBe(1);
    expect(classifyHeartRate(140, zones)).toBe(2);
    expect(classifyHeartRate(160, zones)).toBe(3);
    expect(classifyHeartRate(180, zones)).toBe(4);
  });

  test('classifies mid-zone heart rates correctly', () => {
    expect(classifyHeartRate(110, zones)).toBe(1);
    expect(classifyHeartRate(130, zones)).toBe(2);
    expect(classifyHeartRate(150, zones)).toBe(3);
    expect(classifyHeartRate(170, zones)).toBe(4);
    expect(classifyHeartRate(190, zones)).toBe(5);
  });

  test('caps at top zone for heart rate above maxHR', () => {
    expect(classifyHeartRate(200, zones)).toBe(5);
    expect(classifyHeartRate(250, zones)).toBe(5);
  });
});

describe('s02 heartRateZones.ZoneTracker', () => {
  test('constructor computes zones from maxHR', () => {
    const tracker = new ZoneTracker(200);
    expect(tracker.zones).toHaveLength(5);
    expect(tracker.maxHR).toBe(200);
  });

  test('addReading validates heartRate type', () => {
    const tracker = new ZoneTracker(200);
    expect(() => tracker.addReading('abc')).toThrow('heartRate must be a finite number');
  });

  test('addReading stores zone and optional label', () => {
    const tracker = new ZoneTracker(200);
    const reading = tracker.addReading(150, 'run-1');
    expect(reading).toEqual({ heartRate: 150, zone: 3, label: 'run-1' });
    const reading2 = tracker.addReading(90);
    expect(reading2.label).toBeNull();
  });

  test('getReadings returns a defensive copy', () => {
    const tracker = new ZoneTracker(200);
    tracker.addReading(150);
    const readings = tracker.getReadings();
    readings.push({ heartRate: 999, zone: 5, label: null });
    expect(tracker.getReadings()).toHaveLength(1);
  });

  test('getZoneCounts tallies readings per zone including below-zone-1', () => {
    const tracker = new ZoneTracker(200);
    tracker.addReading(50); // zone 0
    tracker.addReading(110); // zone 1
    tracker.addReading(110); // zone 1
    tracker.addReading(150); // zone 3
    tracker.addReading(250); // zone 5
    const counts = tracker.getZoneCounts();
    expect(counts).toEqual({ 0: 1, 1: 2, 2: 0, 3: 1, 4: 0, 5: 1 });
  });

  test('getZoneDistribution returns percentages summing to ~100', () => {
    const tracker = new ZoneTracker(200);
    tracker.addReading(110); // zone 1
    tracker.addReading(130); // zone 2
    tracker.addReading(130); // zone 2
    tracker.addReading(190); // zone 5
    const dist = tracker.getZoneDistribution();
    expect(dist[1]).toBeCloseTo(25.0, 1);
    expect(dist[2]).toBeCloseTo(50.0, 1);
    expect(dist[5]).toBeCloseTo(25.0, 1);
    const sum = Object.values(dist).reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(100, 1);
  });

  test('getZoneDistribution returns all zeros when no readings', () => {
    const tracker = new ZoneTracker(200);
    expect(tracker.getZoneDistribution()).toEqual({ 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
  });

  test('getDominantZone returns null when no readings', () => {
    const tracker = new ZoneTracker(200);
    expect(tracker.getDominantZone()).toBeNull();
  });

  test('getDominantZone returns zone with highest count, lowest zone wins ties', () => {
    const tracker = new ZoneTracker(200);
    tracker.addReading(110); // zone 1
    tracker.addReading(130); // zone 2
    expect(tracker.getDominantZone()).toBe(1);
    tracker.addReading(130); // zone 2 now has 2
    expect(tracker.getDominantZone()).toBe(2);
  });

  test('reset clears all readings', () => {
    const tracker = new ZoneTracker(200);
    tracker.addReading(150);
    tracker.addReading(170);
    tracker.reset();
    expect(tracker.getReadings()).toEqual([]);
    expect(tracker.getDominantZone()).toBeNull();
  });
});

