'use strict';

const {
  compare,
  createRule,
  evaluateRule,
  aggregateAlertsBySeverity,
  AlertManager,
} = require('../src/s02/alertRules');

describe('s02 alertRules - compare', () => {
  test('supports all comparison operators', () => {
    expect(compare('>', 5, 3)).toBe(true);
    expect(compare('>', 2, 3)).toBe(false);
    expect(compare('<', 2, 3)).toBe(true);
    expect(compare('<', 5, 3)).toBe(false);
    expect(compare('>=', 3, 3)).toBe(true);
    expect(compare('<=', 3, 3)).toBe(true);
    expect(compare('==', 3, 3)).toBe(true);
    expect(compare('!=', 4, 3)).toBe(true);
  });

  test('throws on invalid operator', () => {
    expect(() => compare('~', 1, 2)).toThrow(/Invalid operator/);
  });
});

describe('s02 alertRules - createRule', () => {
  test('creates a valid rule with defaults', () => {
    const rule = createRule({ id: 'hr-high', metric: 'heart_rate', operator: '>', threshold: 180 });
    expect(rule).toEqual({
      id: 'hr-high',
      metric: 'heart_rate',
      operator: '>',
      threshold: 180,
      severity: 'warning',
      cooldownMs: 0,
    });
  });

  test('accepts custom severity and cooldown', () => {
    const rule = createRule({
      id: 'spo2-low',
      metric: 'spo2',
      operator: '<',
      threshold: 90,
      severity: 'critical',
      cooldownMs: 60000,
    });
    expect(rule.severity).toBe('critical');
    expect(rule.cooldownMs).toBe(60000);
  });

  test('throws when missing id', () => {
    expect(() => createRule({ metric: 'hr', operator: '>', threshold: 1 })).toThrow(/string id/);
  });

  test('throws when missing metric', () => {
    expect(() => createRule({ id: 'a', operator: '>', threshold: 1 })).toThrow(/string metric/);
  });

  test('throws on invalid operator', () => {
    expect(() => createRule({ id: 'a', metric: 'hr', operator: '~', threshold: 1 })).toThrow(/valid operator/);
  });

  test('throws on non-numeric threshold', () => {
    expect(() => createRule({ id: 'a', metric: 'hr', operator: '>', threshold: 'x' })).toThrow(/numeric threshold/);
  });

  test('throws on invalid severity', () => {
    expect(() =>
      createRule({ id: 'a', metric: 'hr', operator: '>', threshold: 1, severity: 'urgent' })
    ).toThrow(/Invalid severity/);
  });

  test('throws on negative cooldownMs', () => {
    expect(() =>
      createRule({ id: 'a', metric: 'hr', operator: '>', threshold: 1, cooldownMs: -5 })
    ).toThrow(/cooldownMs/);
  });
});

describe('s02 alertRules - evaluateRule', () => {
  const rule = createRule({ id: 'hr-high', metric: 'heart_rate', operator: '>', threshold: 150 });

  test('returns alert when condition is met', () => {
    const alert = evaluateRule(rule, { metric: 'heart_rate', value: 160, timestamp: 100 });
    expect(alert).toMatchObject({
      ruleId: 'hr-high',
      metric: 'heart_rate',
      value: 160,
      threshold: 150,
      operator: '>',
      severity: 'warning',
      timestamp: 100,
    });
    expect(alert.message).toMatch(/heart_rate > 150/);
  });

  test('returns null when condition is not met', () => {
    const alert = evaluateRule(rule, { metric: 'heart_rate', value: 100, timestamp: 100 });
    expect(alert).toBeNull();
  });

  test('returns null when metric does not match', () => {
    const alert = evaluateRule(rule, { metric: 'spo2', value: 99, timestamp: 100 });
    expect(alert).toBeNull();
  });

  test('returns null when reading value is not numeric', () => {
    const alert = evaluateRule(rule, { metric: 'heart_rate', value: 'high', timestamp: 100 });
    expect(alert).toBeNull();
  });

  test('returns null for missing rule or reading', () => {
    expect(evaluateRule(null, { metric: 'heart_rate', value: 160 })).toBeNull();
    expect(evaluateRule(rule, null)).toBeNull();
  });
});

describe('s02 alertRules - aggregateAlertsBySeverity', () => {
  test('counts alerts per severity level', () => {
    const alerts = [
      { severity: 'info' },
      { severity: 'warning' },
      { severity: 'warning' },
      { severity: 'critical' },
      { severity: 'critical' },
      { severity: 'critical' },
    ];
    expect(aggregateAlertsBySeverity(alerts)).toEqual({ info: 1, warning: 2, critical: 3 });
  });

  test('ignores malformed entries', () => {
    const alerts = [null, { severity: 'unknown' }, { severity: 'info' }];
    expect(aggregateAlertsBySeverity(alerts)).toEqual({ info: 1, warning: 0, critical: 0 });
  });

  test('throws when given a non-array', () => {
    expect(() => aggregateAlertsBySeverity('oops')).toThrow(/must be an array/);
  });
});

describe('s02 alertRules - AlertManager', () => {
  test('addRule, listRules, removeRule lifecycle', () => {
    const manager = new AlertManager();
    manager.addRule({ id: 'hr-high', metric: 'heart_rate', operator: '>', threshold: 150 });
    manager.addRule({ id: 'spo2-low', metric: 'spo2', operator: '<', threshold: 90 });
    expect(manager.listRules()).toHaveLength(2);

    expect(() =>
      manager.addRule({ id: 'hr-high', metric: 'heart_rate', operator: '>', threshold: 150 })
    ).toThrow(/already exists/);

    expect(manager.removeRule('spo2-low')).toBe(true);
    expect(manager.removeRule('does-not-exist')).toBe(false);
    expect(manager.listRules()).toHaveLength(1);
  });

  test('evaluate produces alerts across multiple rules and readings', () => {
    const manager = new AlertManager();
    manager.addRule({ id: 'hr-high', metric: 'heart_rate', operator: '>', threshold: 150 });
    manager.addRule({ id: 'spo2-low', metric: 'spo2', operator: '<', threshold: 90, severity: 'critical' });

    const readings = [
      { metric: 'heart_rate', value: 160, timestamp: 1000 },
      { metric: 'spo2', value: 85, timestamp: 1000 },
      { metric: 'heart_rate', value: 120, timestamp: 1000 },
    ];

    const alerts = manager.evaluate(readings);
    expect(alerts).toHaveLength(2);
    expect(alerts[0].ruleId).toBe('hr-high');
    expect(alerts[1].ruleId).toBe('spo2-low');
    expect(alerts[1].severity).toBe('critical');
  });

  test('respects per-rule cooldown window', () => {
    const manager = new AlertManager();
    manager.addRule({ id: 'hr-high', metric: 'heart_rate', operator: '>', threshold: 150, cooldownMs: 5000 });

    const first = manager.evaluate([{ metric: 'heart_rate', value: 160, timestamp: 1000 }]);
    expect(first).toHaveLength(1);

    const secondWithinCooldown = manager.evaluate([{ metric: 'heart_rate', value: 170, timestamp: 3000 }]);
    expect(secondWithinCooldown).toHaveLength(0);

    const afterCooldown = manager.evaluate([{ metric: 'heart_rate', value: 180, timestamp: 7000 }]);
    expect(afterCooldown).toHaveLength(1);
  });

  test('accumulates history and supports clearHistory', () => {
    const manager = new AlertManager();
    manager.addRule({ id: 'hr-high', metric: 'heart_rate', operator: '>', threshold: 150 });
    manager.evaluate([{ metric: 'heart_rate', value: 160, timestamp: 1 }]);
    manager.evaluate([{ metric: 'heart_rate', value: 200, timestamp: 2 }]);
    expect(manager.getHistory()).toHaveLength(2);

    manager.clearHistory();
    expect(manager.getHistory()).toHaveLength(0);
  });

  test('evaluate throws when readings is not an array', () => {
    const manager = new AlertManager();
    expect(() => manager.evaluate('nope')).toThrow(/must be an array/);
  });

  test('removeRule also clears cooldown state so a re-added rule can fire immediately', () => {
    const manager = new AlertManager();
    manager.addRule({ id: 'hr-high', metric: 'heart_rate', operator: '>', threshold: 150, cooldownMs: 5000 });
    manager.evaluate([{ metric: 'heart_rate', value: 160, timestamp: 1000 }]);
    manager.removeRule('hr-high');
    manager.addRule({ id: 'hr-high', metric: 'heart_rate', operator: '>', threshold: 150, cooldownMs: 5000 });
    const alerts = manager.evaluate([{ metric: 'heart_rate', value: 170, timestamp: 1500 }]);
    expect(alerts).toHaveLength(1);
  });
});

