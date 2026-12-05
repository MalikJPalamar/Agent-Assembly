'use strict';

const {
  createDeviceRegistry,
  listProviders,
  isSupportedProvider,
  getCapabilities,
  hasCapability
} = require('../src/s02/deviceRegistry');

describe('s02 deviceRegistry module-level helpers', () => {
  test('listProviders returns a sorted, non-empty array', () => {
    const providers = listProviders();
    expect(Array.isArray(providers)).toBe(true);
    expect(providers.length).toBeGreaterThan(0);
    const sorted = [...providers].sort();
    expect(providers).toEqual(sorted);
  });

  test('isSupportedProvider recognizes known providers case-insensitively', () => {
    expect(isSupportedProvider('FITBIT')).toBe(true);
    expect(isSupportedProvider('fitbit')).toBe(true);
    expect(isSupportedProvider('garmin')).toBe(true);
    expect(isSupportedProvider('NOT_A_PROVIDER')).toBe(false);
    expect(isSupportedProvider('')).toBe(false);
    expect(isSupportedProvider(undefined)).toBe(false);
  });

  test('getCapabilities returns capability list for a known provider', () => {
    const caps = getCapabilities('oura');
    expect(Array.isArray(caps)).toBe(true);
    expect(caps).toContain('SLEEP');
    expect(caps).toContain('HEART_RATE');
  });

  test('getCapabilities returned array is a copy, not the frozen internal array', () => {
    const caps = getCapabilities('WHOOP');
    caps.push('FAKE_CAP');
    const caps2 = getCapabilities('WHOOP');
    expect(caps2).not.toContain('FAKE_CAP');
  });

  test('getCapabilities throws for unsupported provider', () => {
    expect(() => getCapabilities('BOGUS')).toThrow(/Unsupported provider/);
  });

  test('hasCapability correctly checks presence of a capability', () => {
    expect(hasCapability('fitbit', 'steps')).toBe(true);
    expect(hasCapability('fitbit', 'SPO2')).toBe(false);
    expect(hasCapability('garmin', 'spo2')).toBe(true);
  });

  test('hasCapability throws for unsupported provider', () => {
    expect(() => hasCapability('UNKNOWN', 'STEPS')).toThrow(/Unsupported provider/);
  });
});

describe('s02 createDeviceRegistry instance behavior', () => {
  let registry;

  beforeEach(() => {
    registry = createDeviceRegistry();
  });

  test('registerDevice adds a device record with expected shape', () => {
    const record = registry.registerDevice('user-1', 'fitbit', 'dev-abc');
    expect(record.userId).toBe('user-1');
    expect(record.deviceId).toBe('dev-abc');
    expect(record.provider).toBe('FITBIT');
    expect(Array.isArray(record.capabilities)).toBe(true);
    expect(typeof record.registeredAt).toBe('string');
  });

  test('registerDevice throws when userId missing', () => {
    expect(() => registry.registerDevice('', 'fitbit', 'dev-1')).toThrow(/userId is required/);
  });

  test('registerDevice throws when deviceId missing', () => {
    expect(() => registry.registerDevice('user-1', 'fitbit', '')).toThrow(/deviceId is required/);
  });

  test('registerDevice throws for unsupported provider', () => {
    expect(() => registry.registerDevice('user-1', 'bogus', 'dev-1')).toThrow(/Unsupported provider/);
  });

  test('registerDevice throws on duplicate deviceId for same user', () => {
    registry.registerDevice('user-1', 'fitbit', 'dev-1');
    expect(() => registry.registerDevice('user-1', 'garmin', 'dev-1')).toThrow(/already registered/);
  });

  test('same deviceId can be registered independently for different users', () => {
    const a = registry.registerDevice('user-1', 'fitbit', 'dev-shared');
    const b = registry.registerDevice('user-2', 'garmin', 'dev-shared');
    expect(a.provider).toBe('FITBIT');
    expect(b.provider).toBe('GARMIN');
  });

  test('getDevicesForUser returns empty array for unknown user', () => {
    expect(registry.getDevicesForUser('ghost')).toEqual([]);
  });

  test('getDevicesForUser returns all registered devices for a user', () => {
    registry.registerDevice('user-1', 'fitbit', 'dev-1');
    registry.registerDevice('user-1', 'oura', 'dev-2');
    const devices = registry.getDevicesForUser('user-1');
    expect(devices).toHaveLength(2);
    const providers = devices.map((d) => d.provider).sort();
    expect(providers).toEqual(['FITBIT', 'OURA']);
  });

  test('getDevice returns the specific record or undefined', () => {
    registry.registerDevice('user-1', 'whoop', 'dev-x');
    expect(registry.getDevice('user-1', 'dev-x').provider).toBe('WHOOP');
    expect(registry.getDevice('user-1', 'dev-missing')).toBeUndefined();
    expect(registry.getDevice('no-user', 'dev-x')).toBeUndefined();
  });

  test('countDevices reflects number of registered devices per user', () => {
    expect(registry.countDevices('user-1')).toBe(0);
    registry.registerDevice('user-1', 'fitbit', 'dev-1');
    registry.registerDevice('user-1', 'garmin', 'dev-2');
    expect(registry.countDevices('user-1')).toBe(2);
  });

  test('unregisterDevice removes a device and returns true, false if absent', () => {
    registry.registerDevice('user-1', 'fitbit', 'dev-1');
    expect(registry.unregisterDevice('user-1', 'dev-1')).toBe(true);
    expect(registry.getDevicesForUser('user-1')).toEqual([]);
    expect(registry.unregisterDevice('user-1', 'dev-1')).toBe(false);
    expect(registry.unregisterDevice('nobody', 'dev-x')).toBe(false);
  });

  test('unregistering all devices removes user from listUsers', () => {
    registry.registerDevice('user-9', 'fitbit', 'dev-1');
    expect(registry.listUsers()).toContain('user-9');
    registry.unregisterDevice('user-9', 'dev-1');
    expect(registry.listUsers()).not.toContain('user-9');
  });

  test('listUsers reflects all users with at least one device', () => {
    registry.registerDevice('user-1', 'fitbit', 'dev-1');
    registry.registerDevice('user-2', 'garmin', 'dev-2');
    expect(registry.listUsers().sort()).toEqual(['user-1', 'user-2']);
  });

  test('clear resets all registry state', () => {
    registry.registerDevice('user-1', 'fitbit', 'dev-1');
    registry.clear();
    expect(registry.listUsers()).toEqual([]);
    expect(registry.getDevicesForUser('user-1')).toEqual([]);
  });

  test('two independent registry instances do not share state', () => {
    const other = createDeviceRegistry();
    registry.registerDevice('user-1', 'fitbit', 'dev-1');
    expect(other.getDevicesForUser('user-1')).toEqual([]);
  });
});

