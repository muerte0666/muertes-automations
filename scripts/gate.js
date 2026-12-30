export const runtime = {enabled: false, conflicts: [], ready: false};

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
