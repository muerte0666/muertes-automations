export const ID = "muertes-automations";
export const CONFLICTS = Object.freeze(["pf2e-assistant", "pf2e-automations"]);

export function findConflicts(modules) {
  return CONFLICTS.filter(id => modules.get(id)?.active);
}

export function disabledConfiguration(configuration, conflicts) {
  const next = {...configuration, [ID]: true};
  for (const id of conflicts) {
    if (CONFLICTS.includes(id)) next[id] = false;
  }
  return next;
}

export async function resolveConflicts() {
  const conflicts = findConflicts(game.modules);
  if (!conflicts.length || !game.user.isGM) return conflicts;
  const names = conflicts.map(id => game.modules.get(id).title || id).join(", ");
  const activeGM = game.users.activeGM;
  if (activeGM?.id !== game.user.id) {
    ui.notifications.warn(`Muerte's Automation detected ${names}. The active GM must finish disabling the conflicting modules and reload.`, {permanent: true});
    return conflicts;
  }
  let disabled = false;
  try {
    const key = foundry.applications.sidebar.apps.ModuleManagement.SETTING;
    const previous = game.settings.get("core", key);
    const next = disabledConfiguration(previous, conflicts);
    await game.settings.set("core", key, next);
    disabled = conflicts.every(id => game.settings.get("core", key)[id] === false)
      && game.settings.get("core", key)[ID] === true;
    if (!disabled) throw new Error("Module configuration did not persist");
  } catch (error) {
    console.error("Muerte's Automation | Conflict resolution failed", error);
  }
  const content = disabled
    ? `<p>${names} disabled for this world. Muerte's Automation remains enabled.</p><p>Reload all connected clients to finish. Automation is waiting for that reload.</p>`
    : `<p>Could not disable ${names}. Open Manage Modules, disable the conflicting modules, keep Muerte's Automation enabled, then reload all connected clients.</p>`;
  ui.notifications.warn(disabled ? "Conflicting modules disabled. Reload to start Muerte's Automation." : "Module conflict needs GM attention. Open Manage Modules.", {permanent: true});
  await foundry.applications.api.DialogV2.wait({
    window: {title: "Muerte's Automation — Module conflict"}, content,
    buttons: [
      {action: "reload", label: "Reload now", callback: () => window.location.reload()},
      {action: "later", label: "Close"}
    ],
    rejectClose: false
  });
  return conflicts;
}
