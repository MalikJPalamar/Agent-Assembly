'use strict';

const {
  VALID_CHANNELS,
  createPreferences,
  updatePreferences,
  isQuietHour,
  shouldNotify,
  PreferenceStore,
} = require('../src/s02/notificationPreferences');

describe('s02 notificationPreferences - createPreferences', () => {
  test('creates sensible defaults', () => {
    const prefs = createPreferences('user-1');
    expect(prefs.userId).toBe('user-1');
    expect(prefs.enabled).toBe(true);
    expect(prefs.channels).toEqual({ push: true, email: true, sms: false });
    expect(prefs.quietHours).toEqual({ start: 22, end: 7 });
  });

  test('applies overrides for channels and quietHours', () => {
    const prefs = createPreferences('user-2', {
      channels: { sms: true },
      quietHours: { start: 23, end: 6 },
    });
    expect(prefs.channels).toEqual({ push: true, email: true, sms: true });
    expect(prefs.quietHours).toEqual({ start: 23, end: 6 });
  });

  test('applies enabled override', () => {
    const prefs = createPreferences('user-3', { enabled: false });
    expect(prefs.enabled).toBe(false);
  });

  test('throws on invalid userId', () => {
    expect(() => createPreferences('')).toThrow(TypeError);
    expect(() => createPreferences(123)).toThrow(TypeError);
    expect(() => createPreferences(null)).toThrow(TypeError);
  });

  test('throws on unknown channel key', () => {
    expect(() => createPreferences('u', { channels: { fax: true } })).toThrow(TypeError);
  });

  test('throws on non-boolean channel value', () => {
    expect(() => createPreferences('u', { channels: { push: 'yes' } })).toThrow(TypeError);
  });

  test('throws on invalid quietHours values', () => {
    expect(() => createPreferences('u', { quietHours: { start: 24 } })).toThrow(TypeError);
    expect(() => createPreferences('u', { quietHours: { end: -1 } })).toThrow(TypeError);
    expect(() => createPreferences('u', { quietHours: { start: 1.5 } })).toThrow(TypeError);
  });

  test('throws when overrides is not a plain object', () => {
    expect(() => createPreferences('u', 'nope')).toThrow(TypeError);
    expect(() => createPreferences('u', ['a'])).toThrow(TypeError);
  });

  test('VALID_CHANNELS exposes the supported channel list', () => {
    expect(VALID_CHANNELS).toEqual(['push', 'email', 'sms']);
  });
});

describe('s02 notificationPreferences - updatePreferences', () => {
  test('returns a new object without mutating the original', () => {
    const prefs = createPreferences('user-4');
    const next = updatePreferences(prefs, { channels: { push: false } });
    expect(prefs.channels.push).toBe(true);
    expect(next.channels.push).toBe(false);
    expect(next).not.toBe(prefs);
  });

  test('partial quietHours update only changes given field', () => {
    const prefs = createPreferences('user-5');
    const next = updatePreferences(prefs, { quietHours: { start: 20 } });
    expect(next.quietHours).toEqual({ start: 20, end: 7 });
  });

  test('passing undefined updates returns an equivalent clone', () => {
    const prefs = createPreferences('user-6');
    const next = updatePreferences(prefs, undefined);
    expect(next).toEqual(prefs);
    expect(next).not.toBe(prefs);
  });

  test('throws if prefs is not a preferences object', () => {
    expect(() => updatePreferences({}, {})).toThrow(TypeError);
    expect(() => updatePreferences(null, {})).toThrow(TypeError);
  });

  test('throws if updates is not a plain object', () => {
    const prefs = createPreferences('user-7');
    expect(() => updatePreferences(prefs, 'bad')).toThrow(TypeError);
  });
});

describe('s02 notificationPreferences - isQuietHour', () => {
  test('non-wrapping window: inside and outside', () => {
    const prefs = createPreferences('u', { quietHours: { start: 9, end: 17 } });
    expect(isQuietHour(prefs, 10)).toBe(true);
    expect(isQuietHour(prefs, 9)).toBe(true);
    expect(isQuietHour(prefs, 17)).toBe(false);
    expect(isQuietHour(prefs, 8)).toBe(false);
  });

  test('wrapping window across midnight', () => {
    const prefs = createPreferences('u'); // default 22-7
    expect(isQuietHour(prefs, 23)).toBe(true);
    expect(isQuietHour(prefs, 0)).toBe(true);
    expect(isQuietHour(prefs, 6)).toBe(true);
    expect(isQuietHour(prefs, 7)).toBe(false);
    expect(isQuietHour(prefs, 21)).toBe(false);
    expect(isQuietHour(prefs, 22)).toBe(true);
  });

  test('equal start/end means never quiet', () => {
    const prefs = createPreferences('u', { quietHours: { start: 5, end: 5 } });
    for (let h = 0; h < 24; h++) {
      expect(isQuietHour(prefs, h)).toBe(false);
    }
  });

  test('throws on invalid hour', () => {
    const prefs = createPreferences('u');
    expect(() => isQuietHour(prefs, 24)).toThrow(TypeError);
    expect(() => isQuietHour(prefs, -1)).toThrow(TypeError);
    expect(() => isQuietHour(prefs, 1.2)).toThrow(TypeError);
  });

  test('throws when prefs.quietHours missing', () => {
    expect(() => isQuietHour({}, 5)).toThrow(TypeError);
  });
});

describe('s02 notificationPreferences - shouldNotify', () => {
  test('false when globally disabled', () => {
    const prefs = createPreferences('u', { enabled: false });
    expect(shouldNotify(prefs, 'push', 12)).toBe(false);
  });

  test('false when channel disabled', () => {
    const prefs = createPreferences('u');
    expect(shouldNotify(prefs, 'sms', 12)).toBe(false);
  });

  test('false during quiet hours by default', () => {
    const prefs = createPreferences('u');
    expect(shouldNotify(prefs, 'push', 23)).toBe(false);
  });

  test('true outside quiet hours with enabled channel', () => {
    const prefs = createPreferences('u');
    expect(shouldNotify(prefs, 'push', 12)).toBe(true);
  });

  test('override bypasses quiet hours', () => {
    const prefs = createPreferences('u');
    expect(shouldNotify(prefs, 'push', 23, { override: true })).toBe(true);
  });

  test('override does not bypass disabled channel or global disable', () => {
    const prefs = createPreferences('u', { enabled: false });
    expect(shouldNotify(prefs, 'push', 12, { override: true })).toBe(false);
    const prefs2 = createPreferences('u2');
    expect(shouldNotify(prefs2, 'sms', 12, { override: true })).toBe(false);
  });

  test('throws on unknown channel', () => {
    const prefs = createPreferences('u');
    expect(() => shouldNotify(prefs, 'fax', 12)).toThrow(TypeError);
  });
});

describe('s02 notificationPreferences - PreferenceStore', () => {
  test('register stores and returns a clone', () => {
    const store = new PreferenceStore();
    const prefs = store.register('alice');
    expect(prefs.userId).toBe('alice');
    expect(store.has('alice')).toBe(true);
    expect(store.size()).toBe(1);
  });

  test('get returns undefined for unknown user', () => {
    const store = new PreferenceStore();
    expect(store.get('nobody')).toBeUndefined();
  });

  test('get returns a clone, not the stored reference', () => {
    const store = new PreferenceStore();
    store.register('bob');
    const a = store.get('bob');
    a.channels.push = false;
    const b = store.get('bob');
    expect(b.channels.push).toBe(true);
  });

  test('update merges changes and persists them', () => {
    const store = new PreferenceStore();
    store.register('carol');
    const updated = store.update('carol', { channels: { sms: true } });
    expect(updated.channels.sms).toBe(true);
    expect(store.get('carol').channels.sms).toBe(true);
  });

  test('update throws for unregistered user', () => {
    const store = new PreferenceStore();
    expect(() => store.update('ghost', {})).toThrow(/no preferences registered/);
  });

  test('remove deletes a user and returns boolean result', () => {
    const store = new PreferenceStore();
    store.register('dave');
    expect(store.remove('dave')).toBe(true);
    expect(store.has('dave')).toBe(false);
    expect(store.remove('dave')).toBe(false);
  });

  test('list returns clones of all registered preferences', () => {
    const store = new PreferenceStore();
    store.register('eve');
    store.register('frank', { enabled: false });
    const all = store.list();
    expect(all).toHaveLength(2);
    const byId = Object.fromEntries(all.map((p) => [p.userId, p]));
    expect(byId.eve.enabled).toBe(true);
    expect(byId.frank.enabled).toBe(false);
  });

  test('shouldNotify returns false for unregistered user', () => {
    const store = new PreferenceStore();
    expect(store.shouldNotify('ghost', 'push', 12)).toBe(false);
  });

  test('shouldNotify reflects stored preferences and hour', () => {
    const store = new PreferenceStore();
    store.register('gina');
    expect(store.shouldNotify('gina', 'push', 12)).toBe(true);
    expect(store.shouldNotify('gina', 'push', 23)).toBe(false);
  });

  test('bulkShouldNotify maps multiple users', () => {
    const store = new PreferenceStore();
    store.register('h1');
    store.register('h2', { enabled: false });
    const result = store.bulkShouldNotify(['h1', 'h2', 'h3'], 'push', 12);
    expect(result).toEqual({ h1: true, h2: false, h3: false });
  });

  test('bulkShouldNotify throws when userIds is not an array', () => {
    const store = new PreferenceStore();
    expect(() => store.bulkShouldNotify('nope', 'push', 12)).toThrow(TypeError);
  });
});

