'use strict';

// Terra wearable sandbox client - daily sync/compliance streak tracking.
// Pure, dependency-free helpers plus a small in-memory StreakStore.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidDateStr(str) {
  if (typeof str !== 'string' || !DATE_RE.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}

function toEpochDay(str) {
  if (!isValidDateStr(str)) throw new Error(`invalid date: ${str}`);
  const [y, m, d] = str.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

function addDays(str, n) {
  if (!isValidDateStr(str)) throw new Error(`invalid date: ${str}`);
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + n);
  return dt.toISOString().slice(0, 10);
}

class StreakStore {
  constructor() {
    this.users = new Map();
  }

  _ensure(userId) {
    if (!this.users.has(userId)) this.users.set(userId, new Map());
    return this.users.get(userId);
  }

  recordDay(userId, dateStr, completed = true) {
    if (!userId) throw new Error('userId is required');
    if (!isValidDateStr(dateStr)) throw new Error(`invalid date: ${dateStr}`);
    if (typeof completed !== 'boolean') throw new Error('completed must be boolean');
    const m = this._ensure(userId);
    m.set(dateStr, completed);
    return { userId, date: dateStr, completed };
  }

  getRecord(userId, dateStr) {
    const m = this.users.get(userId);
    if (!m) return undefined;
    return m.get(dateStr);
  }

  getHistory(userId) {
    const m = this.users.get(userId);
    if (!m) return [];
    return Array.from(m.entries())
      .map(([date, completed]) => ({ date, completed }))
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }

  getCurrentStreak(userId, asOfDateStr) {
    const m = this.users.get(userId);
    if (!m || m.size === 0) return 0;

    let asOf = asOfDateStr;
    if (asOf === undefined) {
      const dates = Array.from(m.keys()).sort();
      asOf = dates[dates.length - 1];
    } else if (!isValidDateStr(asOf)) {
      throw new Error(`invalid date: ${asOf}`);
    }

    let streak = 0;
    let cursor = asOf;
    while (m.get(cursor) === true) {
      streak++;
      cursor = addDays(cursor, -1);
    }
    return streak;
  }

  getLongestStreak(userId) {
    const history = this.getHistory(userId).filter((h) => h.completed);
    if (history.length === 0) return 0;

    let longest = 1;
    let current = 1;
    for (let i = 1; i < history.length; i++) {
      const prevEpoch = toEpochDay(history[i - 1].date);
      const curEpoch = toEpochDay(history[i].date);
      current = curEpoch - prevEpoch === 1 ? current + 1 : 1;
      if (current > longest) longest = current;
    }
    return longest;
  }

  getWeeklySummary(userId, weekStartDateStr) {
    if (!isValidDateStr(weekStartDateStr)) {
      throw new Error(`invalid date: ${weekStartDateStr}`);
    }
    let daysCompleted = 0;
    const days = [];
    for (let i = 0; i < 7; i++) {
      const dateStr = addDays(weekStartDateStr, i);
      const completed = this.getRecord(userId, dateStr) === true;
      if (completed) daysCompleted++;
      days.push({ date: dateStr, completed });
    }
    const completionRate = Math.round((daysCompleted / 7) * 100) / 100;
    return {
      userId,
      weekStart: weekStartDateStr,
      daysCompleted,
      totalDays: 7,
      completionRate,
      days,
    };
  }

  reset(userId) {
    this.users.delete(userId);
  }
}

module.exports = { StreakStore, isValidDateStr, addDays, toEpochDay };

