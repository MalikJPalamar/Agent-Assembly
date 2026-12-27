'use strict'

const {
  DEFAULT_BASELINE,
  classifyDeviation,
  computeDeviation,
  TempTracker
} = require('../src/s02/skinTemperature')

describe('s02 skinTemperature module', () => {
  describe('classifyDeviation', () => {
    test('classifies normal range inclusive bounds', () => {
      expect(classifyDeviation(0)).toBe('normal')
      expect(classifyDeviation(0.3)).toBe('normal')
      expect(classifyDeviation(-0.3)).toBe('normal')
    })

    test('classifies below_normal and above_normal', () => {
      expect(classifyDeviation(-0.5)).toBe('below_normal')
      expect(classifyDeviation(-0.99)).toBe('below_normal')
      expect(classifyDeviation(0.5)).toBe('above_normal')
      expect(classifyDeviation(0.99)).toBe('above_normal')
    })

    test('classifies low and high extremes', () => {
      expect(classifyDeviation(-1.0)).toBe('low')
      expect(classifyDeviation(-2.5)).toBe('low')
      expect(classifyDeviation(1.0)).toBe('high')
      expect(classifyDeviation(3)).toBe('high')
    })

    test('throws on non-numeric deviation', () => {
      expect(() => classifyDeviation('x')).toThrow(TypeError)
      expect(() => classifyDeviation(NaN)).toThrow(TypeError)
    })
  })

  describe('computeDeviation', () => {
    test('computes rounded difference', () => {
      expect(computeDeviation(34.123, 33.5)).toBeCloseTo(0.62, 2)
      expect(computeDeviation(33.5, 33.5)).toBe(0)
      expect(computeDeviation(32, 33.5)).toBeCloseTo(-1.5, 2)
    })

    test('throws on invalid inputs', () => {
      expect(() => computeDeviation('a', 33)).toThrow(TypeError)
      expect(() => computeDeviation(33, 'b')).toThrow(TypeError)
      expect(() => computeDeviation(NaN, 33)).toThrow(TypeError)
    })
  })

  describe('TempTracker', () => {
    test('uses default baseline when none is set', () => {
      const tracker = new TempTracker()
      expect(tracker.getBaseline('u1')).toBe(DEFAULT_BASELINE)
    })

    test('respects custom defaultBaseline option', () => {
      const tracker = new TempTracker({ defaultBaseline: 34 })
      expect(tracker.getBaseline('u1')).toBe(34)
    })

    test('setBaseline overrides default per user', () => {
      const tracker = new TempTracker()
      tracker.setBaseline('u1', 34.2)
      expect(tracker.getBaseline('u1')).toBe(34.2)
      expect(tracker.getBaseline('u2')).toBe(DEFAULT_BASELINE)
    })

    test('setBaseline validates input', () => {
      const tracker = new TempTracker()
      expect(() => tracker.setBaseline(null, 34)).toThrow(TypeError)
      expect(() => tracker.setBaseline('u1', 'bad')).toThrow(TypeError)
    })

    test('record stores entry with deviation and category', () => {
      const tracker = new TempTracker()
      tracker.setBaseline('u1', 33.5)
      const entry = tracker.record('u1', 34.6, 1000)
      expect(entry.reading).toBe(34.6)
      expect(entry.baseline).toBe(33.5)
      expect(entry.deviation).toBeCloseTo(1.1, 2)
      expect(entry.category).toBe('high')
      expect(entry.timestamp).toBe(1000)
    })

    test('record assigns a timestamp when not provided', () => {
      const tracker = new TempTracker()
      const before = Date.now()
      const entry = tracker.record('u1', 33.5)
      const after = Date.now()
      expect(entry.timestamp).toBeGreaterThanOrEqual(before)
      expect(entry.timestamp).toBeLessThanOrEqual(after)
    })

    test('record requires a userId', () => {
      const tracker = new TempTracker()
      expect(() => tracker.record(undefined, 33)).toThrow(TypeError)
    })

    test('history returns a copy of entries in order', () => {
      const tracker = new TempTracker()
      tracker.record('u1', 33.5, 1)
      tracker.record('u1', 34.0, 2)
      const h = tracker.history('u1')
      expect(h).toHaveLength(2)
      expect(h[0].timestamp).toBe(1)
      expect(h[1].timestamp).toBe(2)
      h.push({ fake: true })
      expect(tracker.history('u1')).toHaveLength(2)
    })

    test('history returns empty array for unknown user', () => {
      const tracker = new TempTracker()
      expect(tracker.history('unknown')).toEqual([])
    })

    test('latest returns most recent entry or null', () => {
      const tracker = new TempTracker()
      expect(tracker.latest('u1')).toBeNull()
      tracker.record('u1', 33.5, 1)
      tracker.record('u1', 35.0, 2)
      expect(tracker.latest('u1').timestamp).toBe(2)
    })

    test('summary computes aggregate statistics', () => {
      const tracker = new TempTracker()
      tracker.setBaseline('u1', 33.5)
      tracker.record('u1', 33.5) // normal, deviation 0
      tracker.record('u1', 34.6) // high, deviation 1.1
      tracker.record('u1', 32.3) // low, deviation -1.2
      const summary = tracker.summary('u1')
      expect(summary.count).toBe(3)
      expect(summary.maxDeviation).toBeCloseTo(1.1, 2)
      expect(summary.minDeviation).toBeCloseTo(-1.2, 2)
      expect(summary.averageDeviation).toBeCloseTo((0 + 1.1 - 1.2) / 3, 2)
      expect(summary.categoryCounts).toEqual({ normal: 1, high: 1, low: 1 })
    })

    test('summary handles empty history', () => {
      const tracker = new TempTracker()
      const summary = tracker.summary('nobody')
      expect(summary).toEqual({
        count: 0,
        averageDeviation: 0,
        maxDeviation: 0,
        minDeviation: 0,
        categoryCounts: {}
      })
    })

    test('flagged filters by category with defaults', () => {
      const tracker = new TempTracker()
      tracker.setBaseline('u1', 33.5)
      tracker.record('u1', 33.5) // normal
      tracker.record('u1', 35.0) // high
      tracker.record('u1', 32.0) // low
      const flagged = tracker.flagged('u1')
      expect(flagged).toHaveLength(2)
      expect(flagged.map((e) => e.category).sort()).toEqual(['high', 'low'])
    })

    test('flagged accepts custom category list', () => {
      const tracker = new TempTracker()
      tracker.setBaseline('u1', 33.5)
      tracker.record('u1', 33.8) // normal (deviation 0.3)
      tracker.record('u1', 34.0) // above_normal (deviation 0.5)
      const flagged = tracker.flagged('u1', ['above_normal'])
      expect(flagged).toHaveLength(1)
      expect(flagged[0].category).toBe('above_normal')
    })
  })
})

