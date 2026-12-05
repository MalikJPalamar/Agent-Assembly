'use strict';

// Terra wearable device registry: tracks which providers/devices a user has
// connected in the sandbox and what capabilities each provider supports.
// Purely additive, self-contained module with no dependency on other s02 files.

const PROVIDER_CAPABILITIES = Object.freeze({
  FITBIT: Object.freeze(['HEART_RATE', 'STEPS', 'SLEEP', 'CALORIES']),
  GARMIN: Object.freeze(['HEART_RATE', 'STEPS', 'SLEEP', 'SPO2', 'STRESS']),
  OURA: Object.freeze(['SLEEP', 'HEART_RATE', 'TEMPERATURE', 'READINESS']),
  WHOOP: Object.freeze(['HEART_RATE', 'SLEEP', 'STRAIN', 'RECOVERY']),
  APPLE: Object.freeze(['HEART_RATE', 'STEPS', 'SLEEP', 'CALORIES', 'SPO2']),
  GOOGLE: Object.freeze(['HEART_RATE', 'STEPS', 'SLEEP']),
  POLAR: Object.freeze(['HEART_RATE', 'STEPS', 'SLEEP', 'TRAINING_LOAD'])
});

function listProviders() {
  return Object.keys(PROVIDER_CAPABILITIES).sort();
}

function isSupportedProvider(provider) {
  return typeof provider === 'string' && Object.prototype.hasOwnProperty.call(PROVIDER_CAPABILITIES, provider.toUpperCase());
}

function getCapabilities(provider) {
  if (!isSupportedProvider(provider)) {
    throw new Error(`Unsupported provider: ${provider}`);
  }
  return PROVIDER_CAPABILITIES[provider.toUpperCase()].slice();
}

function hasCapability(provider, capability) {
  const caps = getCapabilities(provider);
  return caps.includes(String(capability).toUpperCase());
}

function createDeviceRegistry() {
  // Map<userId, Map<deviceId, record>>
  const users = new Map();

  function registerDevice(userId, provider, deviceId) {
    if (!userId || typeof userId !== 'string') {
      throw new Error('userId is required');
    }
    if (!deviceId || typeof deviceId !== 'string') {
      throw new Error('deviceId is required');
    }
    if (!isSupportedProvider(provider)) {
      throw new Error(`Unsupported provider: ${provider}`);
    }
    const normalizedProvider = provider.toUpperCase();
    if (!users.has(userId)) {
      users.set(userId, new Map());
    }
    const devices = users.get(userId);
    if (devices.has(deviceId)) {
      throw new Error(`Device already registered: ${deviceId}`);
    }
    const record = Object.freeze({
      userId,
      deviceId,
      provider: normalizedProvider,
      capabilities: getCapabilities(normalizedProvider),
      registeredAt: new Date().toISOString()
    });
    devices.set(deviceId, record);
    return record;
  }

  function unregisterDevice(userId, deviceId) {
    const devices = users.get(userId);
    if (!devices || !devices.has(deviceId)) {
      return false;
    }
    devices.delete(deviceId);
    if (devices.size === 0) {
      users.delete(userId);
    }
    return true;
  }

  function getDevicesForUser(userId) {
    const devices = users.get(userId);
    if (!devices) return [];
    return Array.from(devices.values());
  }

  function getDevice(userId, deviceId) {
    const devices = users.get(userId);
    if (!devices) return undefined;
    return devices.get(deviceId);
  }

  function countDevices(userId) {
    const devices = users.get(userId);
    return devices ? devices.size : 0;
  }

  function listUsers() {
    return Array.from(users.keys());
  }

  function clear() {
    users.clear();
  }

  return Object.freeze({
    registerDevice,
    unregisterDevice,
    getDevicesForUser,
    getDevice,
    countDevices,
    listUsers,
    clear
  });
}

module.exports = {
  createDeviceRegistry,
  listProviders,
  isSupportedProvider,
  getCapabilities,
  hasCapability,
  PROVIDER_CAPABILITIES
};

