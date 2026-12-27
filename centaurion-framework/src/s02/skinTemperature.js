'use strict'

// Skin temperature deviation tracking module.
// Works in Celsius. Classifies deviation from a personal baseline
// and tracks a rolling history per user.

const DEFAULT_BASELINE = 33.5

function round(n, dp = 2) {
  const f = Math.pow(10, dp)
  return Math.round((n + Number.EPSILON) * f) / f
}

function classifyDeviation(deviation) {
  if (typeof deviation !== 'number' || Number.isNaN(deviation)) {
    throw new TypeError('deviation must be a finite number')
  }
  if (deviation <= -1.0) return 'low'
  if (deviation < -0.3) return 'below_normal'
  if (deviation <= 0.3) return 'normal'
  if (deviation < 1.0) return 'above_normal'
  return 'high'
}

function computeDeviation(reading, baseline) {
  if (typeof reading !== 'number' || Number.isNaN(reading)) {
    throw new TypeError('reading must be a finite number')
  }
  if (typeof baseline !== 'number' || Number.isNaN(baseline)) {
    throw new TypeError('baseline must be a finite number')
  }
  return round(reading - baseline, 2)
}

class TempTracker {
  constructor(options = {}) {
    this.baselines = new Map()
    this.readings = new Map()
    this.defaultBaseline = typeof options.defaultBaseline === 'number'
      ? options.defaultBaseline
      : DEFAULT_BASELINE
  }

  setBaseline(userId, baseline) {
    if (!userId) throw new TypeError('userId is required')
    if (typeof baseline !== 'number' || Number.isNaN(baseline)) {
      throw new TypeError('baseline must be a finite number')
    }
    this.baselines.set(userId, baseline)
  }

  getBaseline(userId) {
    return this.baselines.has(userId) ? this.baselines.get(userId) : this.defaultBaseline
  }

  record(userId, reading, timestamp) {
    if (!userId) throw new TypeError('userId is required')
    const baseline = this.getBaseline(userId)
    const deviation = computeDeviation(reading, baseline)
    const category = classifyDeviation(deviation)
    const entry = {
      reading,
      baseline,
      deviation,
      category,
      timestamp: timestamp !== undefined ? timestamp : Date.now()
    }
    if (!this.readings.has(userId)) this.readings.set(userId, [])
    this.readings.get(userId).push(entry)
    return entry
  }

  history(userId) {
    return (this.readings.get(userId) || []).slice()
  }

  latest(userId) {
    const list = this.readings.get(userId) || []
    return list.length ? list[list.length - 1] : null
  }

  summary(userId) {
    const list = this.readings.get(userId) || []
    if (list.length === 0) {
      return {
        count: 0,
        averageDeviation: 0,
        maxDeviation: 0,
        minDeviation: 0,
        categoryCounts: {}
      }
    }
    const deviations = list.map((e) => e.deviation)
    const sum = deviations.reduce((a, b) => a + b, 0)
    const categoryCounts = {}
    for (const e of list) {
      categoryCounts[e.category] = (categoryCounts[e.category] || 0) + 1
    }
    return {
      count: list.length,
      averageDeviation: round(sum / list.length, 2),
      maxDeviation: round(Math.max(...deviations), 2),
      minDeviation: round(Math.min(...deviations), 2),
      categoryCounts
    }
  }

  flagged(userId, categories = ['low', 'high']) {
    const list = this.readings.get(userId) || []
    return list.filter((e) => categories.includes(e.category))
  }
}

module.exports = {
  DEFAULT_BASELINE,
  classifyDeviation,
  computeDeviation,
  TempTracker
}

