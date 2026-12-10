'use strict';

/**
 * s02 - Notification Preferences module
 *
 * Pure, in-memory helpers for managing per-user wearable notification
 * preferences: channel toggles, quiet hours, and a small PreferenceStore
 * for registering/updating/querying preferences across users.
 *
 * No network, no runtime deps beyond Node built-ins.
 */

const VALID_CHANNELS = ['push', 'email', 'sms'];

function isPlainObject(v) {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isValidHour(h) {
  return Number.isInteger(h) && h >= 0 && h <= 23;
}

function assertUserId(userId) {
  if (typeof userId !== 'string' || userId.trim().length === 0) {
    throw new TypeError('userId must be a non-empty string');
  }
}

function defaultChannels() {
  return { push: true, email: true, sms: false };
}

function defaultQuietHours() {
  return { start: 22, end: 7 };
}

/**
 * Create a fresh preferences object for a user, applying optional overrides.
 */
function createPreferences(userId, overrides) {
  assertUserId(userId);
  const base = {
    userId,
    enabled: true,
    channels: defaultChannels(),
    quietHours: defaultQuietHours(),
  };
  return mergePreferences(base, overrides);
}

function mergePreferences(prefs, updates) {
  if (updates === undefined || updates === null) return clonePreferences(prefs);
  if (!isPlainObject(updates)) {
    throw new TypeError('updates must be a plain object');
  }
  const next = clonePreferences(prefs);

  if (updates.enabled !== undefined) {
    if (typeof updates.enabled !== 'boolean') {
      throw new TypeError('enabled must be a boolean');
    }
    next.enabled = updates.enabled;
  }

  if (updates.channels !== undefined) {
    if (!isPlainObject(updates.channels)) {
      throw new TypeError('channels must be a plain object');
    }
    for (const key of Object.keys(updates.channels)) {
      if (!VALID_CHANNELS.includes(key)) {
        throw new TypeError(`unknown channel: ${key}`);
      }
      if (typeof updates.channels[key] !== 'boolean') {
        throw new TypeError(`channel ${key} must be a boolean`);
      }
      next.channels[key] = updates.channels[key];
    }
  }

  if (updates.quietHours !== undefined) {
    if (!isPlainObject(updates.quietHours)) {
      throw new TypeError('quietHours must be a plain object');
    }
    const { start, end } = updates.quietHours;
    if (start !== undefined) {
      if (!isValidHour(start)) throw new TypeError('quietHours.start must be an integer 0-23');
      next.quietHours.start = start;
    }
    if (end !== undefined) {
      if (!isValidHour(end)) throw new TypeError('quietHours.end must be an integer 0-23');
      next.quietHours.end = end;
    }
  }

  return next;
}

function clonePreferences(prefs) {
  return {
    userId: prefs.userId,
    enabled: prefs.enabled,
    channels: { ...prefs.channels },
    quietHours: { ...prefs.quietHours },
  };
}

/**
 * Update an existing preferences object with partial changes, returning a
 * new object (does not mutate the input).
 */
function updatePreferences(prefs, updates) {
  if (!isPlainObject(prefs) || typeof prefs.userId !== 'string') {
    throw new TypeError('prefs must be a preferences object');
  }
  return mergePreferences(prefs, updates);
}

/**
 * Determine whether the given hour (0-23) falls within the user's quiet
 * hours window. Supports windows that wrap past midnight (start > end).
 */
function isQuietHour(prefs, hour) {
  if (!isPlainObject(prefs) || !isPlainObject(prefs.quietHours)) {
    throw new TypeError('prefs.quietHours is required');
  }
  if (!isValidHour(hour)) {
    throw new TypeError('hour must be an integer 0-23');
  }
  const { start, end } = prefs.quietHours;
  if (start === end) {
    // Zero-width window interpreted as "always quiet" is surprising; treat
    // equal start/end as no quiet hours at all.
    return false;
  }
  if (start < end) {
    return hour >= start && hour < end;
  }
  // Wraps past midnight, e.g. start=22, end=7
  return hour >= start || hour < end;
}

/**
 * Decide whether a notification should be delivered on a given channel at
 * a given hour, considering global enabled flag, per-channel toggle, and
 * quiet hours (unless overridden).
 */
function shouldNotify(prefs, channel, hour, options) {
  if (!VALID_CHANNELS.includes(channel)) {
    throw new TypeError(`unknown channel: ${channel}`);
  }
  const opts = options || {};
  const override = Boolean(opts.override);

  if (!prefs.enabled) return false;
  if (!prefs.channels[channel]) return false;
  if (!override && isQuietHour(prefs, hour)) return false;
  return true;
}

class PreferenceStore {
  constructor() {
    this._byUser = new Map();
  }

  register(userId, overrides) {
    assertUserId(userId);
    const prefs = createPreferences(userId, overrides);
    this._byUser.set(userId, prefs);
    return clonePreferences(prefs);
  }

  has(userId) {
    return this._byUser.has(userId);
  }

  get(userId) {
    const prefs = this._byUser.get(userId);
    return prefs ? clonePreferences(prefs) : undefined;
  }

  update(userId, updates) {
    const prefs = this._byUser.get(userId);
    if (!prefs) {
      throw new Error(`no preferences registered for user: ${userId}`);
    }
    const next = mergePreferences(prefs, updates);
    this._byUser.set(userId, next);
    return clonePreferences(next);
  }

  remove(userId) {
    return this._byUser.delete(userId);
  }

  list() {
    return Array.from(this._byUser.values()).map(clonePreferences);
  }

  size() {
    return this._byUser.size;
  }

  shouldNotify(userId, channel, hour, options) {
    const prefs = this._byUser.get(userId);
    if (!prefs) return false;
    return shouldNotify(prefs, channel, hour, options);
  }

  bulkShouldNotify(userIds, channel, hour, options) {
    if (!Array.isArray(userIds)) {
      throw new TypeError('userIds must be an array');
    }
    const result = {};
    for (const userId of userIds) {
      result[userId] = this.shouldNotify(userId, channel, hour, options);
    }
    return result;
  }
}

module.exports = {
  VALID_CHANNELS,
  createPreferences,
  updatePreferences,
  isQuietHour,
  shouldNotify,
  PreferenceStore,
};

