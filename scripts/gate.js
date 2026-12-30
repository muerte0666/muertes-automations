export const runtime = {enabled: false, conflicts: [], ready: false};

// Cooperation with other automation modules: when a module already provides a feature, muertes stands down
// instead of applying it twice. A GM can force overlap with the world setting "allowModuleOverlap".
export function moduleActive(id) {
  return !!game.modules.get(id)?.active;
}
export function externalSetting(id, key, fallback = false) {
  try {
    if (!moduleActive(id) || !game.settings.settings.has(`${id}.${key}`)) return fallback;
    return game.settings.get(id, key);
  } catch {
    return fallback;
  }
}
export function overlapAllowed() {
  try {
    return game.settings.get("muertes-automations", "allowModuleOverlap") === true;
  } catch {
    return false;
  }
}
export function externalHandles(id, key) {
  return !overlapAllowed() && !!externalSetting(id, key, false);
}
export function externalActive(id) {
  return !overlapAllowed() && moduleActive(id);
}

// Injected into adapted sources so every hook observes the conflict gate.
export const Hooks = {
  on(event, callback) {
    return globalThis.Hooks.on(event, function (...args) {
      if (event !== "init" && event !== "setup" && !runtime.enabled) return;
      return callback.apply(this, args);
    });
  },
  once(event, callback) {
    return globalThis.Hooks.once(event, function (...args) {
      if (event !== "init" && event !== "setup" && !runtime.enabled) return;
      return callback.apply(this, args);
    });
  },
  off: (...args) => globalThis.Hooks.off(...args),
  call: (...args) => runtime.enabled ? globalThis.Hooks.call(...args) : undefined,
  callAll: (...args) => runtime.enabled ? globalThis.Hooks.callAll(...args) : undefined
};
