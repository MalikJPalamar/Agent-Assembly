const { createGoal, validateGoal, GoalStore, aggregateByMetric } = require('../src/s02/goalTargets');

describe('goalTargets.createGoal', () => {
  test('creates a goal with defaults', () => {
    const goal = createGoal({ id: 'g1', userId: 'u1', metric: 'steps', target: 10000 });
    expect(goal.id).toBe('g1');
    expect(goal.userId).toBe('u1');
    expect(goal.metric).toBe('steps');
    expect(goal.target).toBe(10000);
    expect(goal.period).toBe('daily');
    expect(typeof goal.createdAt).toBe('number');
  });

  test('accepts custom period', () => {
    const goal = createGoal({ id: 'g2', userId: 'u1', metric: 'sleep', target: 8, period: 'weekly' });
    expect(goal.period).toBe('weekly');
  });

  test('throws on missing id', () => {
    expect(() => createGoal({ userId: 'u1', metric: 'steps', target: 10 })).toThrow(TypeError);
  });

  test('throws on missing userId', () => {
    expect(() => createGoal({ id: 'g3', metric: 'steps', target: 10 })).toThrow(TypeError);
  });

  test('throws on non-positive target', () => {
    expect(() => createGoal({ id: 'g4', userId: 'u1', metric: 'steps', target: 0 })).toThrow(TypeError);
    expect(() => createGoal({ id: 'g5', userId: 'u1', metric: 'steps', target: -5 })).toThrow(TypeError);
  });

  test('throws on invalid period', () => {
    expect(() =>
      createGoal({ id: 'g6', userId: 'u1', metric: 'steps', target: 10, period: 'yearly' })
    ).toThrow(TypeError);
  });
});

describe('goalTargets.validateGoal', () => {
  test('returns period for valid goal', () => {
    expect(validateGoal({ id: 'g', userId: 'u', metric: 'm', target: 1 })).toBe('daily');
  });

  test('throws for non-object', () => {
    expect(() => validateGoal(null)).toThrow(TypeError);
  });
});

describe('GoalStore', () => {
  let store;
  beforeEach(() => {
    store = new GoalStore();
  });

  test('addGoal stores and getGoal retrieves', () => {
    const goal = createGoal({ id: 'g1', userId: 'u1', metric: 'steps', target: 100 });
    store.addGoal(goal);
    expect(store.getGoal('g1')).toMatchObject({ id: 'g1', userId: 'u1' });
  });

  test('addGoal rejects duplicate id', () => {
    const goal = createGoal({ id: 'g1', userId: 'u1', metric: 'steps', target: 100 });
    store.addGoal(goal);
    expect(() => store.addGoal(goal)).toThrow(/already exists/);
  });

  test('getGoal returns null for unknown id', () => {
    expect(store.getGoal('nope')).toBeNull();
  });

  test('removeGoal removes and reports existence', () => {
    const goal = createGoal({ id: 'g1', userId: 'u1', metric: 'steps', target: 100 });
    store.addGoal(goal);
    expect(store.removeGoal('g1')).toBe(true);
    expect(store.getGoal('g1')).toBeNull();
    expect(store.removeGoal('g1')).toBe(false);
  });

  test('listGoalsForUser filters by user', () => {
    store.addGoal(createGoal({ id: 'g1', userId: 'u1', metric: 'steps', target: 100 }));
    store.addGoal(createGoal({ id: 'g2', userId: 'u2', metric: 'steps', target: 100 }));
    store.addGoal(createGoal({ id: 'g3', userId: 'u1', metric: 'sleep', target: 8 }));
    const list = store.listGoalsForUser('u1');
    expect(list.map((g) => g.id).sort()).toEqual(['g1', 'g3']);
  });

  test('recordProgress accumulates entries', () => {
    store.addGoal(createGoal({ id: 'g1', userId: 'u1', metric: 'steps', target: 100 }));
    store.recordProgress('g1', 30, 1000);
    store.recordProgress('g1', 40, 2000);
    expect(store.getTotal('g1')).toBe(70);
  });

  test('recordProgress throws for unknown goal', () => {
    expect(() => store.recordProgress('nope', 10)).toThrow(/unknown goal/);
  });

  test('recordProgress throws for non-numeric value', () => {
    store.addGoal(createGoal({ id: 'g1', userId: 'u1', metric: 'steps', target: 100 }));
    expect(() => store.recordProgress('g1', 'oops')).toThrow(TypeError);
  });

  test('getTotal filters by since/until', () => {
    store.addGoal(createGoal({ id: 'g1', userId: 'u1', metric: 'steps', target: 100 }));
    store.recordProgress('g1', 10, 1000);
    store.recordProgress('g1', 20, 2000);
    store.recordProgress('g1', 30, 3000);
    expect(store.getTotal('g1', { since: 1500 })).toBe(50);
    expect(store.getTotal('g1', { until: 2000 })).toBe(30);
    expect(store.getTotal('g1', { since: 1500, until: 2500 })).toBe(20);
  });

  test('getEntries returns copy of entries', () => {
    store.addGoal(createGoal({ id: 'g1', userId: 'u1', metric: 'steps', target: 100 }));
    store.recordProgress('g1', 10, 1000);
    const entries = store.getEntries('g1');
    entries.push({ value: 999, timestamp: 9999 });
    expect(store.getTotal('g1')).toBe(10);
  });

  test('getPercentComplete caps at 100', () => {
    store.addGoal(createGoal({ id: 'g1', userId: 'u1', metric: 'steps', target: 100 }));
    store.recordProgress('g1', 150, 1000);
    expect(store.getPercentComplete('g1')).toBe(100);
  });

  test('getPercentComplete computes proportional value', () => {
    store.addGoal(createGoal({ id: 'g1', userId: 'u1', metric: 'steps', target: 200 }));
    store.recordProgress('g1', 50, 1000);
    expect(store.getPercentComplete('g1')).toBe(25);
  });

  test('isAchieved reflects total vs target', () => {
    store.addGoal(createGoal({ id: 'g1', userId: 'u1', metric: 'steps', target: 100 }));
    expect(store.isAchieved('g1')).toBe(false);
    store.recordProgress('g1', 100, 1000);
    expect(store.isAchieved('g1')).toBe(true);
  });

  test('resetProgress clears entries', () => {
    store.addGoal(createGoal({ id: 'g1', userId: 'u1', metric: 'steps', target: 100 }));
    store.recordProgress('g1', 50, 1000);
    store.resetProgress('g1');
    expect(store.getTotal('g1')).toBe(0);
  });

  test('summary aggregates goal state for user', () => {
    store.addGoal(createGoal({ id: 'g1', userId: 'u1', metric: 'steps', target: 100 }));
    store.recordProgress('g1', 100, 1000);
    const summary = store.summary('u1');
    expect(summary).toHaveLength(1);
    expect(summary[0]).toMatchObject({ id: 'g1', total: 100, percentComplete: 100, achieved: true });
  });

  test('operations on unknown goal throw', () => {
    expect(() => store.getTotal('nope')).toThrow(/unknown goal/);
    expect(() => store.getPercentComplete('nope')).toThrow(/unknown goal/);
    expect(() => store.isAchieved('nope')).toThrow(/unknown goal/);
    expect(() => store.resetProgress('nope')).toThrow(/unknown goal/);
    expect(() => store.getEntries('nope')).toThrow(/unknown goal/);
  });
});

describe('aggregateByMetric', () => {
  test('groups goal ids by metric for a user', () => {
    const store = new GoalStore();
    store.addGoal(createGoal({ id: 'g1', userId: 'u1', metric: 'steps', target: 100 }));
    store.addGoal(createGoal({ id: 'g2', userId: 'u1', metric: 'steps', target: 200 }));
    store.addGoal(createGoal({ id: 'g3', userId: 'u1', metric: 'sleep', target: 8 }));
    store.addGoal(createGoal({ id: 'g4', userId: 'u2', metric: 'steps', target: 100 }));
    const agg = aggregateByMetric(store, 'u1');
    expect(agg.steps.sort()).toEqual(['g1', 'g2']);
    expect(agg.sleep).toEqual(['g3']);
    expect(agg.steps).not.toContain('g4');
  });
});

