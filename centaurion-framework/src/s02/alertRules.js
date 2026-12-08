'use strict';

// s02 - Terra wearable sandbox client
// alertRules: threshold-based alerting over normalized wearable readings.
// Purely additive module: no dependency on other src/s02 files.

const VALID_OPERATORS = new Set(['>', '<', '>=', '<=', '==', '!=']);
const VALID_SEVERITIES = new Set(['info', 'warning', 'critical']);

function compare(operator, value, threshold) {
  if (!VALID_OPERATORS.has(operator)) {
    throw new Error(`Invalid operator: ${operator}`);
  }
  switch (operator) {
    case '>':
      return value > threshold;
    case '<':
      return value < threshold;
    case '>=':
      return value >= threshold;
    case '<=':
      return value <= threshold;
    case '==':
      return value === threshold;
    case '!=':
      return value !== threshold;
    default:
      return false;
  }
}

function createRule(config) {
  if (!config || typeof config !== 'object') {
    throw new Error('Rule config must be an object');
  }
  const { id, metric, operator, threshold, severity = 'warning', cooldownMs = 0 } = config;
  if (!id || typeof id !== 'string') {
    throw new Error('Rule requires a string id');
  }
  if (!metric || typeof metric !== 'string') {
    throw new Error('Rule requires a string metric');
  }
  if (!VALID_OPERATORS.has(operator)) {
    throw new Error(`Rule requires a valid operator, got: ${operator}`);
  }
  if (typeof threshold !== 'number' || Number.isNaN(threshold)) {
    throw new Error('Rule requires a numeric threshold');
  }
  if (!VALID_SEVERITIES.has(severity)) {
    throw new Error(`Invalid severity: ${severity}`);
  }
  if (typeof cooldownMs !== 'number' || cooldownMs < 0) {
    throw new Error('cooldownMs must be a non-negative number');
  }
  return { id, metric, operator, threshold, severity, cooldownMs };
}

function evaluateRule(rule, reading) {
  if (!rule || !reading) return null;
  if (reading.metric !== rule.metric) return null;
  if (typeof reading.value !== 'number' || Number.isNaN(reading.value)) return null;
  const triggered = compare(rule.operator, reading.value, rule.threshold);
  if (!triggered) return null;
  return {
    ruleId: rule.id,
    metric: rule.metric,
    value: reading.value,
    threshold: rule.threshold,
    operator: rule.operator,
    severity: rule.severity,
    timestamp: reading.timestamp || null,
    message: `${rule.metric} ${rule.operator} ${rule.threshold} (actual: ${reading.value})`,
  };
}

function aggregateAlertsBySeverity(alerts) {
  if (!Array.isArray(alerts)) {
    throw new Error('alerts must be an array');
  }
  const counts = { info: 0, warning: 0, critical: 0 };
  for (const alert of alerts) {
    if (alert && VALID_SEVERITIES.has(alert.severity)) {
      counts[alert.severity] += 1;
    }
  }
  return counts;
}

class AlertManager {
  constructor() {
    this._rules = new Map();
    this._lastTriggered = new Map();
    this._history = [];
  }

  addRule(config) {
    const rule = createRule(config);
    if (this._rules.has(rule.id)) {
      throw new Error(`Rule already exists: ${rule.id}`);
    }
    this._rules.set(rule.id, rule);
    return rule;
  }

  removeRule(id) {
    const existed = this._rules.has(id);
    this._rules.delete(id);
    this._lastTriggered.delete(id);
    return existed;
  }

  listRules() {
    return Array.from(this._rules.values());
  }

  getHistory() {
    return this._history.slice();
  }

  clearHistory() {
    this._history = [];
  }

  evaluate(readings) {
    if (!Array.isArray(readings)) {
      throw new Error('readings must be an array');
    }
    const alerts = [];
    for (const reading of readings) {
      for (const rule of this._rules.values()) {
        const alert = evaluateRule(rule, reading);
        if (!alert) continue;
        const now = typeof reading.timestamp === 'number' ? reading.timestamp : Date.now();
        const last = this._lastTriggered.get(rule.id);
        if (rule.cooldownMs > 0 && last !== undefined && now - last < rule.cooldownMs) {
          continue;
        }
        this._lastTriggered.set(rule.id, now);
        alerts.push(alert);
        this._history.push(alert);
      }
    }
    return alerts;
  }
}

module.exports = {
  compare,
  createRule,
  evaluateRule,
  aggregateAlertsBySeverity,
  AlertManager,
};

