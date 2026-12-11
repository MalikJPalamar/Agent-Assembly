'use strict';

function validateGoal(goal) {
  if (!goal || typeof goal !== 'object') throw new TypeError('goal must be an object');
  if (!goal.id || typeof goal.id !== 'string') throw new TypeError('goal.id is required');
  if (!goal.userId || typeof goal.userId !== 'string') throw new TypeError('goal.userId is required');
  if (!goal.metric || typeof goal.metric !== 'string') throw new TypeError('goal.metric is required');
  if (typeof goal.target !== 'number' || !(goal.target > 0)) {
    throw new TypeError('goal.target must be a positive number');
  }
  const period = goal.period || 'daily';
  if (!['daily', 'weekly', 'monthly', 'total'].includes(period)) {
    throw new TypeError('goal.period must be one of daily, weekly, monthly, total');
  }
  return period;
}

function createGoal({ id, userId, metric, target, period = 'daily' } = {}) {
  const goal = { id, userId, metric, target, period };
  validateGoal(goal);
  return { ...goal, createdAt: Date.now() };
}

class GoalStore {
  constructor() {
    this.goals = new Map();
    this.entries = new Map();
  }

  addGoal(goal) {
    validateGoal(goal);
    if (this.goals.has(goal.id)) {
      throw new Error(`goal already exists: ${goal.id}`);
    }
    const stored = { ...goal, createdAt: goal.createdAt || Date.now() };
    this.goals.set(goal.id, stored);
    this.entries.set(goal.id, []);
    return stored;
  }

  getGoal(id) {
    return this.goals.get(id) || null;
  }

  removeGoal(id) {
    const existed = this.goals.delete(id);
    this.entries.delete(id);
    return existed;
  }

  listGoalsForUser(userId) {
    return [...this.goals.values()].filter((g) => g.userId === userId);
  }

  recordProgress(goalId, value, timestamp = Date.now()) {
    if (!this.goals.has(goalId)) {
      throw new Error(`unknown goal: ${goalId}`);
    }
    if (typeof value !== 'number' || Number.isNaN(value)) {
      throw new TypeError('value must be a number');
    }
    const list = this.entries.get(goalId);
    list.push({ value, timestamp });
    return list.length;
  }

  getEntries(goalId) {
    if (!this.goals.has(goalId)) {
      throw new Error(`unknown goal: ${goalId}`);
    }
    return [...this.entries.get(goalId)];
  }

  getTotal(goalId, { since, until } = {}) {
    const entries = this.getEntries(goalId);
    return entries
      .filter(
        (e) =>
          (since === undefined || e.timestamp >= since) &&
          (until === undefined || e.timestamp <= until)
      )
      .reduce((sum, e) => sum + e.value, 0);
  }

  getPercentComplete(goalId) {
    const goal = this.getGoal(goalId);
    if (!goal) throw new Error(`unknown goal: ${goalId}`);
    const total = this.getTotal(goalId);
    const pct = (total / goal.target) * 100;
    return Math.min(100, Math.round(pct * 100) / 100);
  }

  isAchieved(goalId) {
    const goal = this.getGoal(goalId);
    if (!goal) throw new Error(`unknown goal: ${goalId}`);
    return this.getTotal(goalId) >= goal.target;
  }

  resetProgress(goalId) {
    if (!this.goals.has(goalId)) {
      throw new Error(`unknown goal: ${goalId}`);
    }
    this.entries.set(goalId, []);
    return true;
  }

  summary(userId) {
    return this.listGoalsForUser(userId).map((g) => ({
      id: g.id,
      metric: g.metric,
      target: g.target,
      period: g.period,
      total: this.getTotal(g.id),
      percentComplete: this.getPercentComplete(g.id),
      achieved: this.isAchieved(g.id),
    }));
  }
}

function aggregateByMetric(store, userId) {
  const goals = store.listGoalsForUser(userId);
  const out = {};
  for (const g of goals) {
    if (!out[g.metric]) out[g.metric] = [];
    out[g.metric].push(g.id);
  }
  return out;
}

module.exports = {
  createGoal,
  validateGoal,
  GoalStore,
  aggregateByMetric,
};

