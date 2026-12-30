var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// current/scripts/popup.js
function popupEscape(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// current/scripts/gate.js
var runtime = { enabled: false, conflicts: [], ready: false };
// Cooperation with other automation modules: when a module already provides a feature, muertes stands down
// instead of applying it twice. A GM can force overlap with the world setting "allowModuleOverlap".
function moduleActive(id) {
  return !!game.modules.get(id)?.active;
}
function externalSetting(id, key, fallback = false) {
  try {
    if (!moduleActive(id) || !game.settings.settings.has(`${id}.${key}`)) return fallback;
    return game.settings.get(id, key);
  } catch {
    return fallback;
  }
}
function overlapAllowed() {
  try {
    return game.settings.get("muertes-automations", "allowModuleOverlap") === true;
  } catch {
    return false;
  }
}
function externalHandles(id, key) {
  return !overlapAllowed() && !!externalSetting(id, key, false);
}
function externalActive(id) {
  return !overlapAllowed() && moduleActive(id);
}
var Hooks = {
  on(event2, callback) {
    return globalThis.Hooks.on(event2, function(...args) {
      if (event2 !== "init" && event2 !== "setup" && !runtime.enabled) return;
      return callback.apply(this, args);
    });
  },
  once(event2, callback) {
    return globalThis.Hooks.once(event2, function(...args) {
      if (event2 !== "init" && event2 !== "setup" && !runtime.enabled) return;
      return callback.apply(this, args);
    });
  },
  off: /* @__PURE__ */ __name((...args) => globalThis.Hooks.off(...args), "off"),
  call: /* @__PURE__ */ __name((...args) => runtime.enabled ? globalThis.Hooks.call(...args) : void 0, "call"),
  callAll: /* @__PURE__ */ __name((...args) => runtime.enabled ? globalThis.Hooks.callAll(...args) : void 0, "callAll")
};

// current/scripts/conflicts.js
var ID = "muertes-automations";
var CONFLICTS = Object.freeze(["pf2e-assistant", "pf2e-automations"]);
function findConflicts(modules) {
  return CONFLICTS.filter((id) => modules.get(id)?.active);
}
__name(findConflicts, "findConflicts");
function disabledConfiguration(configuration, conflicts) {
  const next = { ...configuration, [ID]: true };
  for (const id of conflicts) {
    if (CONFLICTS.includes(id)) next[id] = false;
  }
  return next;
}
__name(disabledConfiguration, "disabledConfiguration");
async function resolveConflicts() {
  const conflicts = findConflicts(game.modules);
  if (!conflicts.length || !game.user.isGM) return conflicts;
  const names = conflicts.map((id) => game.modules.get(id).title || id).join(", ");
  const activeGM = game.users.activeGM;
  if (activeGM?.id !== game.user.id) {
    ui.notifications.warn(`Muerte's Automation detected ${names}. The active GM must finish disabling the conflicting modules and reload.`, { permanent: true });
    return conflicts;
  }
  let disabled = false;
  try {
    const key = foundry.applications.sidebar.apps.ModuleManagement.SETTING;
    const previous = game.settings.get("core", key);
    const next = disabledConfiguration(previous, conflicts);
    await game.settings.set("core", key, next);
    disabled = conflicts.every((id) => game.settings.get("core", key)[id] === false) && game.settings.get("core", key)[ID] === true;
    if (!disabled) throw new Error("Module configuration did not persist");
  } catch (error) {
    console.error("Muerte's Automation | Conflict resolution failed", error);
  }
  const content = disabled ? `<p>${names} disabled for this world. Muerte's Automation remains enabled.</p><p>Reload all connected clients to finish. Automation is waiting for that reload.</p>` : `<p>Could not disable ${names}. Open Manage Modules, disable the conflicting modules, keep Muerte's Automation enabled, then reload all connected clients.</p>`;
  ui.notifications.warn(disabled ? "Conflicting modules disabled. Reload to start Muerte's Automation." : "Module conflict needs GM attention. Open Manage Modules.", { permanent: true });
  await foundry.applications.api.DialogV2.wait({
    window: { title: "Muerte's Automation \u2014 Module conflict" },
    content,
    buttons: [
      { action: "reload", label: "Reload now", callback: /* @__PURE__ */ __name(() => window.location.reload(), "callback") },
      { action: "later", label: "Close" }
    ],
    rejectClose: false
  });
  return conflicts;
}
__name(resolveConflicts, "resolveConflicts");

// src/godling.ts
var QUERY = `${ID}.godlingAction`;
var CRY = "Compendium.pf2e.spells-srd.Item.0H1ozccQGGFLUwFI";
var escape = /* @__PURE__ */ __name((value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]), "escape");
var state = /* @__PURE__ */ __name((actor) => actor.flags?.[ID]?.godling, "state");
var granted = /* @__PURE__ */ __name((item2) => item2.flags?.[ID]?.godlingSource, "granted");
var active = /* @__PURE__ */ __name(() => game.mau?.status.ready && game.mau.status.enabled && game.settings.get(ID, "rulesV3")?.mauMythic_godling?.isActive === true, "active");
var source = /* @__PURE__ */ __name((actor) => actor?.type === "character" && actor.items.some((i2) => i2.type === "feat" && ["godling-dedication", "godling-dedicated"].includes(i2.slug ?? i2.system?.slug ?? game.pf2e.system.sluggify(i2.name))), "source");
var queues = /* @__PURE__ */ new Map();
async function serial(key, operation) {
  const previous = queues.get(key) ?? Promise.resolve();
  const next = previous.catch(() => {
  }).then(operation);
  queues.set(key, next);
  try {
    return await next;
  } finally {
    if (queues.get(key) === next) queues.delete(key);
  }
}
__name(serial, "serial");
function domainChoices() {
  return Object.entries(CONFIG.PF2E.deityDomains ?? { destruction: { label: "Destruction" } }).map(([value, domain]) => ({ value, label: game.i18n.localize(domain.label) })).sort((a2, b) => a2.label.localeCompare(b.label));
}
__name(domainChoices, "domainChoices");
async function chooseGodlingDomain(actor) {
  const current = state(actor);
  const domain = await foundry.applications.api.DialogV2.wait({ window: { title: "Godling \u2014 Select Domain" }, content: `<p>Select the domain that grants your hierophant\u2019s spell.</p><div class="form-group"><label>Domain</label><select name="domain">${domainChoices().map((d) => `<option value="${escape(d.value)}" ${d.value === (current?.domain ?? "destruction") ? "selected" : ""}>${escape(d.label)}</option>`).join("")}</select></div>`, buttons: [{ action: "select", label: "Select domain", default: true, callback: /* @__PURE__ */ __name((_e, b) => b.form.elements.domain.value, "callback") }, { action: "cancel", label: "Cancel", callback: /* @__PURE__ */ __name(() => null, "callback") }], rejectClose: false });
  if (!domain) return null;
  if (domain === "destruction") return { domain, spellUuid: CRY };
  const pack = game.packs.get("pf2e.spells-srd");
  const index = await pack.getIndex({ fields: ["system.traits.value", "system.level.value"] });
  const choices = index.filter((i2) => i2.system?.level?.value === 1 && i2.system?.traits?.value?.includes("focus") && i2.system.traits.value.includes("cleric")).sort((a2, b) => a2.name.localeCompare(b.name));
  if (!choices.length) throw Error("No initial cleric focus spells were found in the PF2e spell compendium.");
  const id = await foundry.applications.api.DialogV2.wait({ window: { title: "Godling \u2014 Initial Domain Spell" }, content: `<p>Select the initial spell granted by the chosen domain.</p><div class="form-group"><label>Initial domain spell</label><select name="spell">${choices.map((s) => `<option value="${s._id}" ${current?.spellUuid?.endsWith(`.${s._id}`) ? "selected" : ""}>${escape(s.name)}</option>`).join("")}</select></div>`, buttons: [{ action: "select", label: "Use this spell", default: true, callback: /* @__PURE__ */ __name((_e, b) => b.form.elements.spell.value, "callback") }, { action: "cancel", label: "Cancel", callback: /* @__PURE__ */ __name(() => null, "callback") }], rejectClose: false });
  return id ? { domain, spellUuid: `Compendium.pf2e.spells-srd.Item.${id}` } : null;
}
__name(chooseGodlingDomain, "chooseGodlingDomain");
async function loadSpell(selection) {
  if (!domainChoices().some((d) => d.value === selection?.domain)) throw Error("Select a valid Godling domain.");
  if (selection.domain === "destruction" && selection.spellUuid !== CRY) throw Error("Destruction grants Cry of Destruction.");
  if (!/^Compendium\.pf2e\.spells-srd\.Item\.[a-zA-Z0-9]{16}$/.test(selection.spellUuid ?? "")) throw Error("Select an initial domain spell from the PF2e spell compendium.");
  const spell2 = await fromUuid(selection.spellUuid);
  if (spell2?.type !== "spell" || spell2.system.level.value !== 1 || !spell2.system.traits.value.includes("focus") || !spell2.system.traits.value.includes("cleric")) throw Error("The selected spell must be an initial cleric focus spell.");
  return spell2;
}
__name(loadSpell, "loadSpell");
function actionData(godling, target, selection, spell2) {
  const key = selection.domain === "destruction" ? "cry" : "godling-spell";
  return { name: `${spell2.name} \u2014 ${godling.name}`, type: "action", img: spell2.img ?? "icons/svg/upgrade.svg", flags: { [ID]: { mythicAction: key, godlingSource: godling.uuid, godlingDomain: selection.domain, godlingSpell: selection.spellUuid } }, system: { slug: `mau-godling-${godling.id ?? "spell"}`, actionType: { value: "action" }, actions: { value: Number(spell2.system.time?.value) || 2 }, category: "interaction", traits: { value: (spell2.system.traits.value ?? []).filter((t7) => ["concentrate", "manipulate", "sonic", "divine"].includes(t7)) }, description: { value: `<p>Domain: ${escape(selection.domain)}. Cast using your own spellcasting or class DC and spend 1 Focus Point from ${escape(godling.name)}. This action is linked to that Godling\u2019s current hierophant designation.</p><p>@UUID[${selection.spellUuid}]</p><p><button type="button" data-mau-mythic="${key}" data-actor-uuid="${escape(target.uuid)}" data-godling-uuid="${escape(godling.uuid)}">Cast ${escape(spell2.name)}</button></p>` }, rules: [] } };
}
__name(actionData, "actionData");
async function removeGrants(godling, exceptTarget = null) {
  const actors = new Map((game.actors ?? []).map((a2) => [a2.uuid, a2]));
  const previous = state(godling)?.hierophantUuid;
  if (previous) {
    const a2 = await fromUuid(previous);
    if (a2) actors.set(a2.uuid, a2);
  }
  for (const actor of actors.values()) {
    const ids = actor.items.filter((i2) => granted(i2) === godling.uuid && actor.uuid !== exceptTarget).map((i2) => i2.id);
    if (ids.length) await actor.deleteEmbeddedDocuments("Item", ids);
  }
}
__name(removeGrants, "removeGrants");
async function grant(godling, target, selection, spell2) {
  const existing = target.items.filter((i2) => granted(i2) === godling.uuid);
  const data = actionData(godling, target, selection, spell2);
  if (existing.length) {
    await existing[0].update(data);
    if (existing.length > 1) await target.deleteEmbeddedDocuments("Item", existing.slice(1).map((i2) => i2.id));
  } else await target.createEmbeddedDocuments("Item", [data]);
}
__name(grant, "grant");
async function syncGodlingGrants(actor) {
  if (game.users.activeGM?.id !== game.user.id) return;
  const legacy = actor.items.filter((i2) => i2.flags?.[ID]?.mythicAction === "cry" && !granted(i2));
  if (legacy.length) await actor.deleteEmbeddedDocuments("Item", legacy.map((i2) => i2.id));
  for (const item2 of actor.items.filter((i2) => granted(i2))) {
    const godling = await fromUuid(granted(item2));
    if (!active() || !source(godling) || state(godling)?.hierophantUuid !== actor.uuid || state(godling)?.spellUuid !== item2.flags[ID].godlingSpell) await actor.deleteEmbeddedDocuments("Item", [item2.id]);
  }
  if (!source(actor) || !active()) {
    if (state(actor) || legacy.length) await removeGrants(actor);
    return;
  }
  const selection = state(actor);
  if (!selection?.hierophantUuid) return;
  const target = await fromUuid(selection.hierophantUuid);
  if (!target) return;
  const spell2 = await loadSpell(selection);
  await grant(actor, target, selection, spell2);
  await removeGrants(actor, target.uuid);
}
__name(syncGodlingGrants, "syncGodlingGrants");
var processed = /* @__PURE__ */ new Map();
async function handleGodlingRequest({ messageUuid }) {
  if (game.users.activeGM?.id !== game.user.id || !active()) throw Error("An active GM and enabled Godling automation are required.");
  const message = await fromUuid(messageUuid);
  const request = message?.flags?.[ID]?.godlingRequest;
  if (!request) throw Error("The Godling request is missing.");
  const actor = await fromUuid(request.actorUuid);
  const author = message.author;
  if (!actor || !author || !actor.canUserModify(author, "update")) throw Error("You must own the acting character.");
  const godling = request.key === "designate" ? actor : await fromUuid(request.godlingUuid);
  if (!source(godling)) throw Error("The linked Godling no longer has Godling Dedication.");
  if (processed.has(messageUuid)) return processed.get(messageUuid);
  const operation = serial(godling.uuid, async () => {
    if (!active() || !source(godling)) throw Error("Godling Dedication is unavailable.");
    if (request.key === "designate") {
      const target = await fromUuid(request.targetUuid);
      if (!target || !["character", "npc", "familiar"].includes(target.type) || target.uuid === godling.uuid) throw Error("Target one other creature to designate as hierophant.");
      const selection = { domain: request.domain, spellUuid: request.spellUuid, hierophantUuid: target.uuid };
      const spell2 = await loadSpell(selection);
      await grant(godling, target, selection, spell2);
      await removeGrants(godling, target.uuid);
      await godling.update({ [`flags.${ID}.godling`]: selection });
      await message.update({ content: `<p><strong>${escape(godling.name)}</strong> designates <strong>${escape(target.name)}</strong> as hierophant. Domain: ${escape(selection.domain)}; granted action: ${escape(spell2.name)}.</p>` });
    } else if (request.key === "cast") {
      const selection = state(godling);
      if (selection?.hierophantUuid !== actor.uuid) throw Error("This character is no longer the designated hierophant.");
      const item2 = actor.items.find((i2) => i2.id === request.itemId && granted(i2) === godling.uuid && i2.flags[ID].godlingSpell === selection.spellUuid);
      if (!item2) throw Error("The granted domain-spell action is missing or obsolete.");
      const spell2 = await loadSpell(selection);
      const focus = godling.system.resources.focus?.value ?? 0;
      if (focus < 1) throw Error(`${godling.name} has no Focus Points remaining.`);
      const dcs = [actor.classDC?.dc?.value ?? actor.system.attributes?.classDC?.dc, ...(actor.itemTypes.spellcastingEntry ?? []).map((e10) => e10.statistic?.dc?.value)].filter(Number.isFinite);
      if (!dcs.length) throw Error("The hierophant has no spellcasting or class DC.");
      const dc = Math.max(...dcs), rank = Math.max(1, Math.ceil(actor.level / 2));
      let body;
      if (selection.domain === "destruction") body = `<p>@Template[cone|distance:15]. @Check[fortitude|dc:${dc}|basic:true|traits:divine,sonic]</p><p>Damage: @Damage[${rank}d8[sonic]]</p><p>If you already damaged an enemy with a Strike or spell this turn: @Damage[${rank}d12[sonic]]</p>`;
      else body = `<p>@UUID[${selection.spellUuid}]</p>${spell2.system.description.value}<p>Use the displayed rank and DC for this casting. Resolve the domain spell\u2019s specific effects from its rules.</p>`;
      const content = await foundry.applications.ux.TextEditor.implementation.enrichHTML(`<h3>${escape(spell2.name)}</h3><p>Rank ${rank}; hierophant DC ${dc}; 1 Focus Point from ${escape(godling.name)}.</p>${body}`);
      await godling.update({ "system.resources.focus.value": focus - 1 });
      try {
        await message.update({ content });
      } catch (error) {
        await godling.update({ "system.resources.focus.value": focus });
        throw error;
      }
    } else throw Error("Unknown Godling request.");
    return true;
  });
  processed.set(messageUuid, operation);
  if (processed.size > 1e3) processed.delete(processed.keys().next().value);
  return operation;
}
__name(handleGodlingRequest, "handleGodlingRequest");
async function useGodlingAction(item2, actor) {
  if (!active()) throw Error("Godling automation is disabled.");
  if (!actor?.isOwner) throw Error("You must own the acting character.");
  const key = item2.flags?.[ID]?.mythicAction;
  let request;
  if (key === "designate") {
    if (!source(actor)) throw Error("You need Godling Dedication.");
    const selected = [...game.user.targets];
    if (selected.length !== 1 || !selected[0].actor || selected[0].actor.uuid === actor.uuid) throw Error("Target exactly one other creature to designate as hierophant.");
    const choice = await chooseGodlingDomain(actor);
    if (!choice) return true;
    request = { key: "designate", actorUuid: actor.uuid, targetUuid: selected[0].actor.uuid, ...choice };
  } else {
    if (!granted(item2)) throw Error("Use the domain-spell action granted to the designated hierophant.");
    request = { key: "cast", actorUuid: actor.uuid, godlingUuid: granted(item2), itemId: item2.id };
  }
  const gm = game.users.activeGM;
  if (!gm) throw Error("A GM must be connected to update the Godling\u2019s shared Focus pool.");
  const message = await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: "<p>Resolving Godling ability\u2026</p>", flags: { [ID]: { godlingRequest: request } } });
  try {
    if (gm.id === game.user.id) await handleGodlingRequest({ messageUuid: message.uuid });
    else await gm.query(QUERY, { messageUuid: message.uuid });
  } catch (error) {
    await message.update({ content: `<p>Godling ability failed: ${escape(error.message)}</p>` });
    throw error;
  }
  return true;
}
__name(useGodlingAction, "useGodlingAction");
Hooks.once("init", () => {
  CONFIG.queries[QUERY] = handleGodlingRequest;
});

// src/mythic.ts
var mythicAbilities = [
  { key: "godling", name: "Godling Dedication", sources: ["godling-dedication", "godling-dedicated"], actions: [["designate", "Designate Hierophant / Set Domain", 0]] },
  { key: "celestial", name: "Ascended Celestial Dedication", sources: ["ascended-celestial-dedication"], actions: [["nimbus", "Suppress / Reestablish Nimbus", 1], ["bless", "Bless Ally", 1]] },
  { key: "castle", name: "Unbreaking Castle", sources: ["unbreaking-castle", "unbreakable-castle"], actions: [["castle", "Unbreaking Castle", 2]] },
  { key: "shelter", name: "Shelter the Faithful", sources: ["shelter-the-faithful", "radiance"], actions: [["shelter", "Shelter the Faithful", 1]] },
  { key: "legend", name: "Eternal Legend Dedication", sources: ["eternal-legend-dedication"], actions: [["legend", "Eternal Legend \u2014 Choose Protection", 1]] }
];
var slug = /* @__PURE__ */ __name((i2) => i2.slug ?? i2.system?.slug ?? game.pf2e.system.sluggify(i2.name), "slug");
var enabled = /* @__PURE__ */ __name((key) => game.settings.get(ID, "rulesV3")?.[`mauMythic_${key}`]?.isActive === true, "enabled");
var managed = /* @__PURE__ */ __name((i2) => i2.flags?.[ID]?.mythicAction, "managed");
var hasSource = /* @__PURE__ */ __name((actor, def) => actor.items.some((i2) => !managed(i2) && def.sources.includes(slug(i2))), "hasSource");
var descriptions = {
  designate: "Target one other creature, then select your domain. That creature becomes your hierophant and receives the domain-spell action. Destruction grants Cry of Destruction. The hierophant casts with their own DC and spends your Focus Points. Use again to change domain or hierophant.",
  nimbus: "Toggle 30 feet of bright light and a further 30 feet of dim light. Allies within 60 feet gain +1 status to fear saves while active.",
  bless: "Once per 10 minutes. With your nimbus active, target one willing ally within 30 feet. Their next Will save has fortune, ending at the start of your next turn.",
  castle: "Spend 1 Mythic Point. For 1 minute, the configured aura shares your shield or parry circumstance AC bonus while you are defending. Raise your shield or parry again each turn. Adjudicate visibility, difficult terrain and retaliation Strikes manually.",
  shelter: "Once per day; wield Radiance. Target up to three willing allies within 30 feet (you may target yourself). Each gains 12 temporary HP and +1 status to saves against unholy effects for 1 minute. Confirm willingness before use. The action cost is provisionally 1 action.",
  legend: "Choose clumsy, drained or enfeebled at daily preparations, or change the choice for 1 action. The chosen condition is reduced by 1 when applied or increased, blocking value 1. Success upgrades require native feat rules or GM adjudication."
};
var actionTraits = { designate: [], cry: ["concentrate", "manipulate", "sonic"], nimbus: ["concentrate"], bless: ["concentrate", "divine", "fortune", "mythic"], castle: ["mythic"], shelter: ["concentrate", "divine", "holy"], legend: ["concentrate"] };
var pending = /* @__PURE__ */ new Set();
async function syncMythicActions(actor) {
  if (!game.mau?.status.ready || game.users.activeGM?.id !== game.user.id || actor.type !== "character" || pending.has(actor.uuid)) return;
  pending.add(actor.uuid);
  try {
    for (const def of mythicAbilities) {
      const wanted = enabled(def.key) && hasSource(actor, def);
      for (const [key, name, cost] of def.actions) {
        const existing = actor.items.filter((i2) => managed(i2) === key);
        if (!wanted) {
          if (existing.length) await actor.deleteEmbeddedDocuments("Item", existing.map((i2) => i2.id));
          continue;
        }
        if (!existing.length) await actor.createEmbeddedDocuments("Item", [{ name, type: "action", img: "icons/svg/upgrade.svg", flags: { [ID]: { mythicAction: key } }, system: { slug: `mau-${key}`, actionType: { value: cost ? "action" : "passive" }, actions: { value: cost || null }, category: "interaction", traits: { value: actionTraits[key] }, description: { value: `<p>${descriptions[key]}</p><p><button type="button" data-mau-mythic="${key}" data-actor-uuid="${actor.uuid}">Use ${name}</button></p>` }, rules: [] } }]);
        if (existing.length > 1) await actor.deleteEmbeddedDocuments("Item", existing.slice(1).map((i2) => i2.id));
      }
    }
    await syncGodlingGrants(actor);
    const celestial = mythicAbilities.find((d) => d.key === "celestial");
    if (enabled("celestial") && hasSource(actor, celestial) && actor.flags?.[ID]?.nimbusInitialized !== true) {
      if (!actor.items.some((i2) => ownedEffect(i2, "Celestial Nimbus"))) await aura(actor, "Celestial Nimbus", 60, uuid("mauNimbusBuff001"), [{ key: "TokenLight", value: { bright: 30, dim: 60, color: "#fff1b8", alpha: 0.2 } }]);
      await actor.update({ [`flags.${ID}.nimbusInitialized`]: true });
    }
    if (!enabled("celestial") || !hasSource(actor, celestial)) {
      await remove(actor, "Celestial Nimbus");
      if (actor.flags?.[ID]?.nimbusInitialized) await actor.update({ [`flags.${ID}.-=nimbusInitialized`]: null });
    }
    if (!enabled("castle") || !hasSource(actor, mythicAbilities.find((d) => d.key === "castle"))) await remove(actor, "Unbreaking Castle");
  } finally {
    pending.delete(actor.uuid);
  }
}
__name(syncMythicActions, "syncMythicActions");
var ownedEffect = /* @__PURE__ */ __name((item2, name) => item2.type === "effect" && item2.name === name && item2.flags?.[ID]?.mythicEffect === true, "ownedEffect");
var effect = /* @__PURE__ */ __name((name, rules, duration3 = { value: 1, unit: "minutes", expiry: "turn-start" }) => ({ name, type: "effect", flags: { [ID]: { mythicEffect: true } }, img: "icons/svg/aura.svg", system: { slug: game.pf2e.system.sluggify(name), description: { value: `<p>${name}</p>` }, duration: duration3, level: { value: 1 }, start: { value: game.time.worldTime, initiative: game.combat?.combatant?.initiative ?? null }, tokenIcon: { show: true }, traits: { value: [] }, rules } }), "effect");
async function put(actor, data) {
  const result = await game.mau.effects.createEmbeddedItem(actor, data);
  if (!result?.length) throw Error("No effect was created. Ensure an owner or GM is connected.");
  return result;
}
__name(put, "put");
async function remove(actor, name) {
  for (const i2 of actor.items.filter((i3) => ownedEffect(i3, name))) await game.mau.effects.deleteEmbeddedItem(i2);
}
__name(remove, "remove");
function actorToken(actor) {
  const t7 = actor.getActiveTokens()[0];
  if (!t7) throw Error("Place this character on the active scene.");
  return t7;
}
__name(actorToken, "actorToken");
function targets(actor, range, max) {
  const origin = actorToken(actor), selected = [...game.user.targets];
  if (!selected.length || selected.length > max) throw Error(`Target between 1 and ${max} willing creatures.`);
  for (const t7 of selected) if (!t7.actor || origin.distanceTo(t7) > range || t7.actor.alliance !== actor.alliance) throw Error(`Targets must be willing allies within ${range} feet.`);
  return [...new Map(selected.map((t7) => [t7.actor.uuid, t7.actor])).values()];
}
__name(targets, "targets");
async function cooldown(actor, key, seconds, fn) {
  const previous = actor.flags?.[ID]?.mythicUses?.[key];
  if (Number.isFinite(previous) && game.time.worldTime - previous < seconds) throw Error("This ability has not recharged.");
  await fn();
  await actor.update({ [`flags.${ID}.mythicUses.${key}`]: game.time.worldTime });
}
__name(cooldown, "cooldown");
async function aura(actor, name, radius, uuid4, extra = [], duration3 = { value: -1, unit: "unlimited", expiry: null }) {
  await put(actor, effect(name, [...extra, { key: "Aura", slug: game.pf2e.system.sluggify(name), radius, traits: ["visual"], effects: [{ uuid: uuid4, affects: "allies", includesSelf: false, removeOnExit: true }], ...name === "Unbreaking Castle" ? { predicate: [{ or: ["self:shield:raised", "self:effect:parry"] }] } : {}, appearance: { border: { color: "#e9bf52", alpha: 0.7 }, highlight: { color: "#e9bf52", alpha: 0.08 } } }], duration3));
}
__name(aura, "aura");
var uuid = /* @__PURE__ */ __name((id) => `Compendium.muertes-automations.effects.Item.${id}`, "uuid");
var running = /* @__PURE__ */ new Set();
async function useMythicAction(item2, actor) {
  const key = managed(item2);
  if (!key) return false;
  if (!game.mau?.status.enabled) throw Error("Automations are unavailable.");
  if (!actor?.isOwner) throw Error("You must own this character.");
  if (["designate", "cry", "godling-spell"].includes(key)) return useGodlingAction(item2, actor);
  const def = mythicAbilities.find((d) => d.actions.some((a2) => a2[0] === key));
  if (!def) throw Error("Unknown managed action.");
  if (!enabled(def.key) || !hasSource(actor, def)) throw Error("This automation is disabled or its source ability is missing.");
  if (running.has(actor.uuid)) return true;
  running.add(actor.uuid);
  try {
    if (key === "nimbus") {
      const active2 = actor.items.find((i2) => ownedEffect(i2, "Celestial Nimbus"));
      if (active2) await remove(actor, "Celestial Nimbus");
      else await aura(actor, "Celestial Nimbus", 60, uuid("mauNimbusBuff001"), [{ key: "TokenLight", value: { bright: 30, dim: 60, color: "#fff1b8", alpha: 0.2 } }]);
    } else if (key === "bless") {
      if (!actor.items.some((i2) => ownedEffect(i2, "Celestial Nimbus") && !i2.isExpired)) throw Error("Your nimbus must be active.");
      const [target] = targets(actor, 30, 1);
      if (target.uuid === actor.uuid) throw Error("Bless Ally targets another willing ally.");
      await cooldown(actor, key, 600, async () => {
        const data = effect("Bless Ally", [{ key: "RollTwice", selector: "will", keep: "higher", removeAfterRoll: true }], { value: 1, unit: "rounds", expiry: "turn-start" });
        data.flags = { [ID]: { mythicEffect: true, blessOrigin: actor.uuid, blessRound: game.combat?.round ?? null, blessTurn: game.combat?.turn ?? null } };
        await put(target, data);
      });
    } else if (key === "shelter") {
      if (!actor.items.some((i2) => slug(i2) === "radiance" && i2.system.equipped?.carryType === "held")) throw Error("You must be wielding Radiance.");
      const chosen = targets(actor, 30, 3);
      await cooldown(actor, key, 86400, async () => {
        for (const target of chosen) await put(target, effect("Shelter the Faithful", [{ key: "TempHP", value: 12 }, { key: "FlatModifier", selector: "saving-throw", type: "status", value: 1, predicate: ["item:trait:unholy"] }]));
      });
    } else if (key === "castle") {
      const shield = actor.heldShield ?? actor.items.find((i2) => i2.type === "shield" && i2.system.equipped?.carryType === "held");
      if (shield && (shield.isBroken || shield.isDestroyed)) throw Error("Your shield is broken or destroyed.");
      const parry = actor.items.find((i2) => i2.type === "weapon" && i2.system.equipped?.carryType === "held" && i2.system.traits?.value?.includes("parry"));
      if (!shield && !parry) throw Error("Wield a shield or a weapon with parry.");
      const resource = actor.system.resources.mythicPoints;
      if (!resource?.value) throw Error("You need a Mythic Point.");
      await remove(actor, "Unbreaking Castle");
      const bonus = shield?.acBonus ?? shield?.system.acBonus ?? 1;
      if (!shield) await put(actor, effect("Parry", [{ key: "FlatModifier", selector: "ac", type: "circumstance", value: 1 }], { value: 1, unit: "rounds", expiry: "turn-start" }));
      await aura(actor, "Unbreaking Castle", game.settings.get(ID, "castleRadius"), uuid(bonus >= 2 ? "mauCastleBuff002" : "mauCastleBuff001"), [], { value: 1, unit: "minutes", expiry: "turn-start" });
      await actor.update({ "system.resources.mythicPoints.value": resource.value - 1 });
      if (shield) await game.pf2e.actions.raiseAShield({ actors: [actor] });
      ui.notifications.info("Castle aura active. Keep the shield raised or weapon parrying; adjudicate visibility, difficult terrain and retaliation Strikes.");
    } else if (key === "legend") {
      await game.mau.chooseEternalLegend(actor);
    }
    return true;
  } finally {
    running.delete(actor.uuid);
  }
}
__name(useMythicAction, "useMythicAction");
function registerMythicActions() {
  Hooks.once("init", () => game.settings.register(ID, "castleRadius", { name: "Unbreaking Castle aura radius", hint: "Feet. Allies outside this range or outside sight require GM adjudication.", scope: "world", config: true, type: Number, default: 120, range: { min: 5, max: 1e3, step: 5 } }));
  Hooks.on("deleteActor", (actor) => {
    if (game.users.activeGM?.id === game.user.id) for (const a2 of game.actors ?? []) void syncGodlingGrants(a2);
  });
  Hooks.on("createActor", (actor) => void syncMythicActions(actor));
  Hooks.on("updateCombat", async (combat, changed) => {
    if (game.users.activeGM?.id !== game.user.id || !game.mau?.status.ready) return;
    if (!["turn", "round"].some((key) => Object.hasOwn(changed ?? {}, key))) return;
    const origin = combat.combatant?.actor?.uuid;
    if (!origin) return;
    for (const actor of game.actors ?? []) for (const item2 of actor.items) {
      const f = item2.flags?.[ID];
      if (f?.blessOrigin === origin && (f.blessRound !== combat.round || f.blessTurn !== combat.turn)) await game.mau.effects.deleteEmbeddedItem(item2);
    }
  });
  Hooks.on("createItem", (item2) => {
    if (item2.actor && !managed(item2)) void syncMythicActions(item2.actor);
  });
  Hooks.on("deleteItem", (item2) => {
    if (item2.actor && !managed(item2)) void syncMythicActions(item2.actor);
  });
  Hooks.on("updateItem", (item2) => {
    if (item2.actor && !managed(item2)) void syncMythicActions(item2.actor);
  });
  Hooks.on("updateSetting", (s) => {
    if (s.key === `${ID}.rulesV3`) for (const a2 of game.actors ?? []) void syncMythicActions(a2);
  });
  Hooks.on("renderChatMessageHTML", (_message, html) => {
    html.querySelectorAll("[data-mau-mythic]").forEach((button) => button.addEventListener("click", async () => {
      try {
        const actor = await fromUuid(button.dataset.actorUuid);
        const item2 = actor?.items.find((i2) => managed(i2) === button.dataset.mauMythic && (!button.dataset.godlingUuid || i2.flags?.[ID]?.godlingSource === button.dataset.godlingUuid));
        if (item2) await useMythicAction(item2, actor);
      } catch (e10) {
        ui.notifications.warn(e10.message);
      }
    }));
  });
}
__name(registerMythicActions, "registerMythicActions");
registerMythicActions();

// src/eternal-legend.ts
async function chooseEternalLegend(chosenActor) {
  const ELC_OPTIONS = { clumsy: "Clumsy", drained: "Drained", enfeebled: "Enfeebled" };
  const ELC_SOURCE = "https://2e.aonprd.com/Feats.aspx?ID=7374";
  const ELC_FLAG = "flags.world.eternalLegendChoice";
  const elcEscape = /* @__PURE__ */ __name((value) => String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]), "elcEscape");
  function elcActor() {
    const tokens = canvas.tokens?.controlled ?? [];
    if (tokens.length > 1) {
      ui.notifications.warn("Select exactly one character token. No choice was changed.");
      return null;
    }
    const actor = tokens.length === 1 ? tokens[0].actor : game.user.character;
    if (!actor) {
      ui.notifications.warn("Select a character token, or assign a character to your user.");
      return null;
    }
    if (actor.type !== "character") {
      ui.notifications.warn("Select a Pathfinder 2e player character token.");
      return null;
    }
    if (!actor.isOwner) {
      ui.notifications.warn(`You do not have permission to update ${actor.name}.`);
      return null;
    }
    return actor;
  }
  __name(elcActor, "elcActor");
  function elcFeat(actor) {
    return actor.items.find((item2) => item2.type === "feat" && (item2.system.slug === "eternal-legend-dedication" || item2.slug === "eternal-legend-dedication" || item2.name.trim().toLowerCase() === "eternal legend dedication"));
  }
  __name(elcFeat, "elcFeat");
  function elcNativeRules(feat, condition) {
    const rules = foundry.utils.deepClone(feat._source.system.rules ?? []);
    let changed = false;
    for (const rule of rules) {
      if (rule.key !== "RollOption" || !Array.isArray(rule.suboptions)) continue;
      const values = rule.suboptions.map((option) => option.value);
      if (Object.keys(ELC_OPTIONS).every((value) => values.includes(value))) {
        if (rule.selection !== condition || rule.value !== true) {
          rule.selection = condition;
          rule.value = true;
          changed = true;
        }
      }
    }
    return changed ? { "system.rules": rules } : null;
  }
  __name(elcNativeRules, "elcNativeRules");
  async function elcApply(actor, condition, mode) {
    if (!actor.isOwner) return ui.notifications.warn("You no longer have permission to update this character.");
    const feat = elcFeat(actor);
    if (!feat) {
      ui.notifications.warn(`${actor.name}: you don't have Eternal Legend Dedication. No choice was changed.`);
      return false;
    }
    if (!Object.hasOwn(ELC_OPTIONS, condition) || !["daily", "change"].includes(mode)) return ui.notifications.warn("Invalid selection. No choice was changed.");
    const label = ELC_OPTIONS[condition];
    const description = `<p><strong>Chosen condition</strong> ${label}</p><hr><p>When a success against an effect would impose ${condition} on you, treat that success as a critical success. When you gain ${condition}, reduce the value gained by 1.</p><p>This choice lasts until your next daily preparations or until you change it using <span class="action-glyph">A</span> <span class="tag" data-trait="concentrate">Concentrate</span>.</p><p><a href="${ELC_SOURCE}">Eternal Legend Dedication</a></p>`;
    const existing = actor.items.filter((item2) => item2.type === "effect" && item2.flags.world?.eternalLegendChoice?.managed === true);
    const selection = { condition, mode, chosenAtWorldTime: game.time.worldTime };
    const effectData = {
      name: `Eternal Legend - ${label}`,
      type: "effect",
      img: feat.img || "icons/svg/upgrade.svg",
      system: {
        description: { value: description, gm: "" },
        slug: "eternal-legend-choice",
        level: { value: actor.level ?? actor.system.details?.level?.value ?? 12 },
        duration: { value: -1, unit: "unlimited", expiry: null, sustained: false },
        start: { value: game.time.worldTime, initiative: null },
        tokenIcon: { show: true },
        traits: { value: ["mythic"], otherTags: [] },
        unidentified: false,
        badge: null,
        rules: [{ key: "RollOption", domain: "all", option: `eternal-legend:condition:${condition}` }],
        _migration: { version: 0.959 }
      },
      flags: { world: { eternalLegendChoice: { managed: true, ...selection } } }
    };
    if (existing.length) await existing[0].update({ name: effectData.name, img: effectData.img, system: effectData.system, flags: effectData.flags });
    else await actor.createEmbeddedDocuments("Item", [effectData]);
    if (existing.length > 1) await actor.deleteEmbeddedDocuments("Item", existing.slice(1).map((item2) => item2.id));
    await actor.update({ [ELC_FLAG]: selection });
    const nativePatch = elcNativeRules(feat, condition);
    if (nativePatch) await feat.update(nativePatch);
    const activity = mode === "daily" ? "Daily preparations" : '<span class="action-glyph">A</span> <span class="tag" data-trait="concentrate">Concentrate</span>';
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<h3>Eternal Legend Dedication</h3><p>${activity}</p><p><strong>${elcEscape(actor.name)}</strong> chooses <strong>${label}</strong>.</p>` });
    ui.notifications.info(`${actor.name}: Eternal Legend set to ${label}.`);
    return true;
  }
  __name(elcApply, "elcApply");
  async function elcMain() {
    if (game.system.id !== "pf2e") return ui.notifications.warn("This macro requires the Pathfinder 2e system.");
    const actor = chosenActor;
    if (!actor) return;
    if (!elcFeat(actor)) return ui.notifications.warn(`${actor.name}: you don't have Eternal Legend Dedication. No choice was changed.`);
    const current = actor.flags.world?.eternalLegendChoice?.condition;
    const content = `<p><strong>${elcEscape(actor.name)}</strong></p><div class="form-group"><label>Chosen condition</label><select name="condition">${Object.entries(ELC_OPTIONS).map(([value, label]) => `<option value="${value}" ${value === current ? "selected" : ""}>${label}</option>`).join("")}</select></div>`;
    const result = await foundry.applications.api.DialogV2.wait({
      window: { title: "Eternal Legend Dedication" },
      content,
      buttons: [
        { action: "daily", label: "Daily preparations", default: !current, callback: /* @__PURE__ */ __name((_event, button) => ({ condition: button.form.elements.condition.value, mode: "daily" }), "callback") },
        { action: "change", label: "Change - 1 action", default: !!current, callback: /* @__PURE__ */ __name((_event, button) => ({ condition: button.form.elements.condition.value, mode: "change" }), "callback") },
        { action: "cancel", label: "Cancel", callback: /* @__PURE__ */ __name(() => null, "callback") }
      ],
      rejectClose: false
    });
    if (result) await elcApply(actor, result.condition, result.mode);
  }
  __name(elcMain, "elcMain");
  try {
    await elcMain();
  } catch (error) {
    console.error("Eternal Legend choice:", error);
    ui.notifications.error("Eternal Legend could not finish updating. Check the character effect and browser console before retrying.");
  }
}
__name(chooseEternalLegend, "chooseEternalLegend");

// current/scripts/home.js
var { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
var AutomationHome = class extends HandlebarsApplicationMixin(ApplicationV2) {
  static {
    __name(this, "AutomationHome");
  }
  static DEFAULT_OPTIONS = {
    id: "mau-home",
    classes: ["mau", "mau-home"],
    tag: "section",
    position: { width: 860, height: "auto" },
    window: { title: "Muerte's Automation", resizable: true }
  };
  static PARTS = { main: { template: `modules/${ID}/templates/home.hbs` } };
  async _prepareContext() {
    return {
      version: game.modules.get(ID).version,
      isGM: game.user.isGM,
      status: runtime.enabled ? "Ready" : "Waiting \u2014 see GM notification",
      system: "PF2e"
    };
  }
  _onRender(context, options2) {
    super._onRender(context, options2);
    this.element.querySelector('[data-action="settings"]')?.addEventListener("click", () => game.settings.sheet.render({ force: true }));
    this.element.querySelector('[data-action="automations"]')?.addEventListener("click", () => game.mau.openAutomations());
    this.element.querySelector('[data-action="close"]')?.addEventListener("click", () => this.close());
  }
};
function registerHome() {
  game.settings.registerMenu(ID, "home", { name: "Home", label: "Open Muerte's Automation", icon: "fas fa-gears", type: AutomationHome, restricted: false });
  game.settings.register(ID, "startupHome", {
    name: "Show Home on startup",
    scope: "client",
    config: true,
    type: String,
    choices: { version: "Once per release", always: "Every startup", never: "Never" },
    default: "version"
  });
  game.settings.register(ID, "lastHomeVersion", { scope: "client", config: false, type: String, default: "" });
}
__name(registerHome, "registerHome");
async function maybeShowHome() {
  if (!game.user.isGM) return;
  const policy = game.settings.get(ID, "startupHome");
  const version2 = game.modules.get(ID).version;
  if (policy === "never" || policy === "version" && game.settings.get(ID, "lastHomeVersion") === version2) return;
  await new AutomationHome().render({ force: true });
  await game.settings.set(ID, "lastHomeVersion", version2);
}
__name(maybeShowHome, "maybeShowHome");

// current/scripts/library.js
var GROUPS = Object.freeze({ action: "Actions", feat: "Feats & Class Features", spell: "Spells", equipment: "Equipment", npc: "NPC Abilities", other: "Other" });
function validateLibrary(groups) {
  if (!Array.isArray(groups)) throw new Error("An automation library must be an array of groups.");
  const ids = /* @__PURE__ */ new Set();
  for (const g of groups) {
    if (!g || typeof g.uuid !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(g.uuid) || ["__proto__", "constructor", "prototype"].includes(g.uuid) || ids.has(g.uuid)) throw new Error("Every automation needs a unique ID.");
    ids.add(g.uuid);
    if (typeof g.name !== "string" || !g.name.trim() || !Object.hasOwn(GROUPS, g.group) || typeof g.isActive !== "boolean") throw new Error("Each automation needs a name, category and enabled state.");
    for (const field of ["baseRules", "complexRules", "handlerRules"]) {
      if (!Array.isArray(g[field] ?? [])) throw new Error(`${g.name}: ${field} must be an array.`);
      for (const r2 of g[field] ?? []) {
        if (!r2 || typeof r2.triggerType !== "string" || !r2.triggerType || !Array.isArray(r2.predicate)) throw new Error(`${g.name}: invalid trigger or predicate.`);
        if (field === "handlerRules" && (typeof r2.value !== "string" || !r2.value)) throw new Error(`${g.name}: a handler is required.`);
        if (field === "complexRules" && !Array.isArray(r2.values)) throw new Error(`${g.name}: complex rule values must be an array.`);
      }
    }
  }
  return groups;
}
__name(validateLibrary, "validateLibrary");
var definition = /* @__PURE__ */ __name((group) => {
  const { isActive, ...rest } = group;
  const canonical = /* @__PURE__ */ __name((value) => Array.isArray(value) ? value.map(canonical) : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])])) : value, "canonical");
  return JSON.stringify(canonical(rest));
}, "definition");
function mergeLibrary(current, bundled, disabled = [], previous = {}) {
  const next = structuredClone(current);
  for (const group of bundled) {
    if (!Object.hasOwn(next, group.uuid)) {
      next[group.uuid] = structuredClone(group);
      if (group.legacyPath && disabled.includes(group.legacyPath)) next[group.uuid].isActive = false;
    } else if ((previous[group.uuid] ?? []).some((old) => definition(old) === definition(current[group.uuid]))) {
      next[group.uuid] = { ...structuredClone(group), isActive: current[group.uuid].isActive };
    }
  }
  return next;
}
__name(mergeLibrary, "mergeLibrary");
function oldDisabledFiles() {
  const entry = game.settings.storage.get("world").get(`${ID}.disabledFiles`);
  let value = entry?.value ?? entry;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return [];
    }
  }
  return Array.isArray(value) ? value : [];
}
__name(oldDisabledFiles, "oldDisabledFiles");
function oldFrightened() {
  const entry = game.settings.storage.get("world").get(`${ID}.decreaseFrightened`);
  let value = entry?.value ?? entry;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return void 0;
    }
  }
  return typeof value === "boolean" ? value : void 0;
}
__name(oldFrightened, "oldFrightened");
async function migrateLibrary(config2) {
  validateLibrary(config2.groups);
  const current = game.settings.get(ID, "rulesV3");
  const schema = game.settings.get(ID, "automationSchema");
  const saved = game.settings.get(ID, "automationDefaults") ?? {};
  const previous = structuredClone(config2.previousDefaults ?? {});
  for (const [id, group] of Object.entries(saved)) previous[id] = [...previous[id] ?? [], group];
  const next = mergeLibrary(current, config2.groups, schema < 1 ? oldDisabledFiles() : [], previous);
  if (schema < 1 && !Object.hasOwn(current, "mauFrightened001") && oldFrightened() !== void 0) next.mauFrightened001.isActive = oldFrightened();
  if (JSON.stringify(next) !== JSON.stringify(current)) await game.settings.set(ID, "rulesV3", next);
  if (schema < 1) await game.settings.set(ID, "automationSchema", 1);
  const defaults = Object.fromEntries(config2.groups.map((g) => [g.uuid, g]));
  if (JSON.stringify(saved) !== JSON.stringify(defaults)) await game.settings.set(ID, "automationDefaults", defaults);
  await game.settings.set(ID, "ruleVersion3", config2.version);
}
__name(migrateLibrary, "migrateLibrary");

// current/scripts/automations-app.js
var { ApplicationV2: ApplicationV22, HandlebarsApplicationMixin: HandlebarsApplicationMixin2 } = foundry.applications.api;
var AutomationsApp = class extends HandlebarsApplicationMixin2(ApplicationV22) {
  static {
    __name(this, "AutomationsApp");
  }
  static DEFAULT_OPTIONS = { id: "mau-automations", classes: ["mau", "mau-library"], tag: "section", position: { width: 1080, height: 740 }, window: { title: "Muerte's Automation \u2014 Automations", resizable: true } };
  static PARTS = { main: { template: `modules/${ID}/templates/automations.hbs` } };
  selected = null;
  filter = "";
  category = "all";
  scrollTop = 0;
  library() {
    return game.settings.get(ID, "rulesV3");
  }
  async _prepareContext() {
    const library = this.library();
    const groups = Object.values(library).sort((a2, b) => a2.name.localeCompare(b.name));
    if (!library[this.selected]) this.selected = groups[0]?.uuid ?? null;
    const current = library[this.selected];
    const rules = current ? [...current.baseRules ?? [], ...current.complexRules ?? [], ...current.handlerRules ?? []] : [];
    return {
      total: groups.length,
      enabled: groups.filter((g) => g.isActive).length,
      categories: Object.entries(GROUPS).map(([id, label]) => ({ id, label })),
      groups: groups.map((g) => ({ ...g, categoryName: GROUPS[g.group], selected: g.uuid === this.selected })),
      current: current ? {
        ...current,
        categories: Object.entries(GROUPS).map(([id, label]) => ({ id, label, selected: id === current.group })),
        rules: rules.map((r2) => ({ trigger: r2.triggerType.replaceAll("-", " "), behavior: r2.type === "handler" ? "Resolve ability" : (r2.target ?? "Apply effect").replace(/([a-z])([A-Z])/g, "$1 $2"), conditions: r2.predicate?.length ?? 0 })),
        json: JSON.stringify({ baseRules: current.baseRules ?? [], complexRules: current.complexRules ?? [], handlerRules: current.handlerRules ?? [] }, null, 2)
      } : null
    };
  }
  _onRender(context, options2) {
    super._onRender(context, options2);
    this.element.querySelector('[data-filter="search"]').value = this.filter;
    this.element.querySelector('[data-filter="category"]').value = this.category;
    this.element.querySelector('[data-filter="search"]').addEventListener("input", (e10) => {
      this.filter = e10.target.value;
      this.filterRows();
    });
    this.element.querySelector('[data-filter="category"]').addEventListener("change", (e10) => {
      this.category = e10.target.value;
      this.filterRows();
    });
    this.element.querySelectorAll("[data-select]").forEach((button) => button.addEventListener("click", () => {
      this.selected = button.dataset.select;
      this.render({ force: true });
    }));
    this.element.querySelectorAll("[data-enable]").forEach((input) => input.addEventListener("change", () => this.toggle(input.dataset.enable, input.checked)));
    this.element.querySelector("[data-editor]")?.addEventListener("submit", (e10) => {
      e10.preventDefault();
      this.save();
    });
    for (const action of ["export", "import", "new", "restore"]) {
      this.element.querySelector(`[data-action="${action}"]`)?.addEventListener("click", () => this[action]());
    }
    this.filterRows();
    const list2 = this.element.querySelector(".mau-rule-list");
    list2.scrollTop = this.scrollTop;
    list2.addEventListener("scroll", () => {
      this.scrollTop = list2.scrollTop;
    });
  }
  filterRows() {
    const query = this.filter.trim().toLocaleLowerCase();
    let visible = 0;
    for (const row of this.element.querySelectorAll("[data-row]")) {
      row.hidden = !(row.dataset.search.toLocaleLowerCase().includes(query) && (this.category === "all" || row.dataset.category === this.category));
      if (!row.hidden) visible++;
    }
    this.element.querySelector("[data-visible-count]").textContent = `${visible} automations shown`;
  }
  async toggle(id, active2) {
    if (!game.user.isGM) return;
    const groups = structuredClone(this.library());
    groups[id].isActive = active2;
    await game.settings.set(ID, "rulesV3", groups);
    this.render({ force: true });
  }
  async save() {
    if (!game.user.isGM) return;
    try {
      const form = this.element.querySelector("[data-editor]");
      const definition2 = JSON.parse(form.elements.definition.value);
      const group = {
        ...structuredClone(this.library()[this.selected]),
        baseRules: definition2.baseRules,
        complexRules: definition2.complexRules,
        handlerRules: definition2.handlerRules,
        name: form.elements.automationName.value.trim(),
        group: form.elements.category.value,
        isActive: form.elements.enabled.checked
      };
      validateLibrary([group]);
      const groups = structuredClone(this.library());
      groups[group.uuid] = group;
      await game.settings.set(ID, "rulesV3", groups);
      ui.notifications.info("Automation saved. Changes are active immediately.");
      this.render({ force: true });
    } catch (error) {
      ui.notifications.error(error.message);
    }
  }
  export() {
    const text = JSON.stringify({ schema: 1, version: game.modules.get(ID).version, groups: Object.values(this.library()) }, null, 2);
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "muertes-automations.json";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1e3);
  }
  async import() {
    if (!game.user.isGM) return;
    await foundry.applications.api.DialogV2.prompt({
      window: { title: "Import Automations" },
      content: '<p>Import a Muerte automation library or an array of rule groups. Matching IDs replace their current definitions; other automations are preserved.</p><input name="library" type="file" accept=".json,application/json">',
      ok: { label: "Import", callback: /* @__PURE__ */ __name(async (_event, button) => {
        try {
          const file = button.form.elements.library.files[0];
          if (!file) return;
          const value = JSON.parse(await file.text());
          const groups = validateLibrary(value.groups ?? value);
          const next = structuredClone(this.library());
          for (const g of groups) next[g.uuid] = g;
          await game.settings.set(ID, "rulesV3", next);
          this.render({ force: true });
          ui.notifications.info(`Imported ${groups.length} automations.`);
        } catch (error) {
          ui.notifications.error(error.message);
        }
      }, "callback") }
    });
  }
  async new() {
    if (!game.user.isGM) return;
    const group = { uuid: foundry.utils.randomID(), name: "New Automation", group: "other", labels: [], source: [], isActive: false, baseRules: [], complexRules: [], handlerRules: [] };
    const next = structuredClone(this.library());
    next[group.uuid] = group;
    await game.settings.set(ID, "rulesV3", next);
    this.selected = group.uuid;
    this.render({ force: true });
  }
  async restore() {
    if (!game.user.isGM || !this.selected) return;
    const response = await fetch(`modules/${ID}/rules/config.json`);
    if (!response.ok) throw Error("Bundled automations could not be loaded.");
    const config2 = await response.json();
    const group = config2.groups.find((g) => g.uuid === this.selected);
    if (!group) {
      ui.notifications.warn("This is a custom automation with no bundled default.");
      return;
    }
    const yes = await foundry.applications.api.DialogV2.confirm({ window: { title: "Restore Automation" }, content: "<p>Replace this automation with its bundled default? Export your library first if you need to keep your edits.</p>" });
    if (!yes) return;
    const next = structuredClone(this.library());
    next[group.uuid] = group;
    await game.settings.set(ID, "rulesV3", next);
    this.render({ force: true });
  }
};

// .build/rules/src/const.ts
var moduleName = "muertes-automations";
var ruleSettingName = "rulesV3";
var ruleVersionSettingName = "ruleVersion3";
var PHYSICAL_DAMAGE_TYPES = ["bleed", "bludgeoning", "piercing", "slashing"];
var GlobalNamespace;
((GlobalNamespace3) => {
  GlobalNamespace3.FORM_LABELS = {};
  GlobalNamespace3.LOCALIZED_RESISTANCES = {};
  GlobalNamespace3.ALL_ACTIVE_RULES = {};
  GlobalNamespace3.ALL_FUNCTIONS = {};
  GlobalNamespace3.ACTIVITY_EXPLORATION_EFFECTS = {};
  GlobalNamespace3.ACTIVITY_EXPLORATION_EFFECTS_SWAP = {};
})(GlobalNamespace || (GlobalNamespace = {}));
var EMPTY_EFFECT = {
  "_id": "",
  "img": "icons/svg/circle.svg",
  "name": "Generated effect",
  "system": {
    "description": {
      "value": ""
    },
    "duration": {
      "expiry": "turn-start",
      "sustained": false,
      "unit": "unlimited",
      "value": -1
    },
    "level": {
      "value": 1
    },
    "rules": [],
    "source": {
      "value": ""
    },
    "start": {
      "initiative": null,
      "value": 0
    },
    "target": null,
    "tokenIcon": {
      "show": true
    },
    "traits": {
      "rarity": "common",
      "value": []
    },
    "slug": ""
  },
  "type": "effect"
};
function end1MinEffect() {
  const newEffect = foundry.utils.deepClone(EMPTY_EFFECT);
  newEffect._id = foundry.utils.randomID();
  newEffect.system.duration.value = 1;
  newEffect.system.duration.expiry = "turn-end";
  newEffect.system.duration.unit = "minutes";
  return newEffect;
}
__name(end1MinEffect, "end1MinEffect");

// .build/rules/src/rule/index.ts
var RuleGroup = class _RuleGroup {
  static {
    __name(this, "RuleGroup");
  }
  uuid = "";
  group = "other";
  name = "";
  labels = [];
  source = [];
  isActive = false;
  baseRules = [];
  complexRules = [];
  handlerRules = [];
  rawValue() {
    let obj = Object.assign({}, this);
    obj.baseRules = (obj.baseRules || []).map((r2) => r2.rawValue());
    obj.complexRules = (obj.complexRules || []).map((r2) => r2.rawValue());
    obj.handlerRules = (obj.handlerRules || []).map((r2) => r2.rawValue());
    return obj;
  }
  static fromObj(obj) {
    const r2 = new _RuleGroup();
    Object.assign(r2, obj);
    r2.baseRules = (obj.baseRules || []).map((a2) => BaseRule.fromObj(a2));
    r2.complexRules = (obj.complexRules || []).map((a2) => ComplexRule.fromObj(a2));
    r2.handlerRules = (obj.handlerRules || []).map((a2) => HandlerRule.fromObj(a2));
    return r2;
  }
  clone() {
    return _RuleGroup.fromObj(this.rawValue());
  }
};
var AbsRule = class {
  static {
    __name(this, "AbsRule");
  }
  triggerType = "none";
  range = void 0;
  extend = void 0;
  choiceSetSelection = void 0;
  predicate = [];
  target = "None" /* None */;
  type = "none";
  value = "";
  values = [];
  rawValue() {
    let obj = Object.assign({}, this);
    obj.values = (obj.values || []).map((r2) => r2.rawValue());
    return obj;
  }
};
var BaseRule = class _BaseRule extends AbsRule {
  static {
    __name(this, "BaseRule");
  }
  type = "base";
  value = "";
  constructor() {
    super();
  }
  static fromObj(obj) {
    const r2 = new _BaseRule();
    Object.assign(r2, obj);
    return r2;
  }
};
var ComplexRule = class _ComplexRule extends AbsRule {
  static {
    __name(this, "ComplexRule");
  }
  name;
  type = "complex";
  values = [];
  constructor() {
    super();
  }
  static fromObj(obj) {
    const r2 = new _ComplexRule();
    Object.assign(r2, obj);
    const values = obj.values;
    r2.values = values.map((a2) => RuleGenerator.fromObj(a2));
    return r2;
  }
};
var HandlerRule = class _HandlerRule extends AbsRule {
  static {
    __name(this, "HandlerRule");
  }
  type = "handler";
  constructor() {
    super();
  }
  static fromObj(obj) {
    const r2 = new _HandlerRule();
    Object.assign(r2, obj);
    return r2;
  }
};
var RuleGenerator = class _RuleGenerator {
  static {
    __name(this, "RuleGenerator");
  }
  immunities = [];
  conditions = [];
  effects = [];
  duration = {
    expiry: null,
    sustained: null,
    unit: null,
    value: null
  };
  constructor() {
  }
  rawValue() {
    return Object.assign({}, this);
  }
  static fromObj(obj) {
    return Object.assign(new _RuleGenerator(), obj);
  }
};
var MessageForHandling = class {
  static {
    __name(this, "MessageForHandling");
  }
  tokenTargets;
  targetActor;
  targetToken;
  mainActor;
  mainToken;
  itemLvl;
  itemUuid;
  optionalData;
  rollOptions;
  messageFlags;
  messageId;
  content;
  item;
  strike;
  data;
  speaker;
  roll;
  constructor(message, item2, rollOptions, optionalData) {
    this.tokenTargets = game.user.targets || /* @__PURE__ */ new Set();
    this.targetActor = message?.target?.actor || game.user.targets.first()?.actor;
    this.targetToken = message?.target?.token || game.user.targets.first()?.document;
    this.mainActor = message?.actor;
    this.mainToken = message?.token;
    this.itemLvl = item2?.level;
    this.itemUuid = item2?.uuid;
    this.optionalData = optionalData;
    this.rollOptions = rollOptions;
    this.messageFlags = message?.flags;
    this.messageId = message?.id;
    this.content = message?.content;
    this.speaker = message?.speaker;
    this.item = item2;
    this.roll = message?.rolls?.[0];
    this.strike = message?._strike;
  }
};

// .build/rules/src/helpers.ts
function effectUUID(id) {
  return `Compendium.${moduleName}.effects.Item.${id}`;
}
__name(effectUUID, "effectUUID");
function equipmentUUID(id) {
  return `Compendium.${moduleName}.equipment.Item.${id}`;
}
__name(equipmentUUID, "equipmentUUID");
function isActiveGM() {
  return game.user === game.users.activeGM;
}
__name(isActiveGM, "isActiveGM");
function getSettingRuleGroups() {
  const data = foundry.utils.deepClone(game.settings.get(moduleName, ruleSettingName));
  Object.keys(data).forEach((key) => {
    data[key] = RuleGroup.fromObj(data[key]);
  });
  return data;
}
__name(getSettingRuleGroups, "getSettingRuleGroups");
function hasOption(message, opt) {
  return message?.flags?.pf2e?.context?.options?.includes(opt) || message?.flags?.pf2e?.origin?.rollOptions?.includes(opt);
}
__name(hasOption, "hasOption");
function hasDomain(message, opt) {
  return message?.flags?.pf2e?.context?.domains?.includes(opt);
}
__name(hasDomain, "hasDomain");
function triggerType(message) {
  const type = message?.flags?.pf2e?.context?.type;
  if (type) {
    if (type === "damage-taken" && message?.flags?.pf2e?.appliedDamage?.isHealing) {
      return "healing-taken";
    }
    return type;
  } else if (Object.keys(message.flags?.pf2e || {}).length === 1 && message.flags.pf2e?.origin) {
    if (message?.flags?.pf2e?.origin?.sourceId) {
      return "use";
    }
    return "postInfo";
  } else if (Object.keys(message.flags.pf2e || {}).length === 2) {
    if (message.flags.pf2e?.origin && message.flags.pf2e?.casting && message.flags.pf2e?.origin?.type === "spell") {
      return "spell-cast";
    }
  }
  return "none";
}
__name(triggerType, "triggerType");
async function getRollOptions(message, item2) {
  const data = [
    ...message?.flags?.pf2e?.context?.options || [],
    ...message?.flags?.pf2e?.origin?.rollOptions || []
  ];
  const outcome = message?.flags?.pf2e?.context?.outcome;
  if (outcome) {
    data.push(`outcome:${outcome}`);
  }
  const domains = message?.flags?.pf2e?.context?.domains;
  if (domains && domains.length > 0) {
    data.push(...domains.map((d) => `domain:${d}`));
  }
  if (message?.flags?.pf2e?.origin?.sourceId) {
    data.push("useEquipment");
    data.push(...item2?.getRollOptions() || []);
  }
  if (item2) {
    data.push(`origin:item:sourceId:${item2?.sourceId}`);
  }
  if (message.flags?.pf2e?.context?.dc?.label) {
    data.push(message.flags.pf2e.context.dc.label);
  }
  const target = message.target?.actor || game.user.targets.first()?.actor;
  if (target) {
    data.push("target");
    data.push(...target.getSelfRollOptions("target"));
  }
  if (message.actor) {
    data.push(...message.actor.getRollOptions());
  }
  const type = triggerType(message);
  if (type) {
    data.push(`mType:${type}`);
  }
  if (type === "self-effect") {
    data.push(...item2?.getOriginData().rollOptions ?? []);
  }
  if (message?.content.includes("shield") && message?.content.includes("absorb")) {
    data.push(`shield:block`);
  }
  let subItems = item2?.subitems?.map((a2) => a2.slug).map((a2) => `sub-item:${a2}`) || [];
  data.push(...subItems);
  return new Set(data);
}
__name(getRollOptions, "getRollOptions");
function getFilteredRules(type, mm) {
  const activeGroup = [
    ...GlobalNamespace.ALL_ACTIVE_RULES[type] || []
  ];
  return activeGroup.filter((r2) => game.pf2e.Predicate.test(
    prepareCorrectPredicate(foundry.utils.deepClone(r2.predicate), {
      actor: mm.mainActor,
      target: mm.targetActor
    }),
    mm.rollOptions
  ));
}
__name(getFilteredRules, "getFilteredRules");
var PREDICATE_REGEXP = new RegExp(String.raw`{(actor|target)\|(.*?)}`, "g");
function prepareCorrectPredicate(predicate, replaceData) {
  if (!replaceData) return predicate;
  if (Array.isArray(predicate)) {
    for (let i2 = 0; i2 < predicate.length; i2++) {
      predicate[i2] = prepareCorrectPredicate(predicate[i2], replaceData);
    }
  } else if (typeof predicate === "string") {
    return predicate.replace(PREDICATE_REGEXP, (_match, key, prop) => {
      return foundry.utils.getProperty(replaceData[key] || {}, prop);
    });
  } else if (typeof predicate === "object") {
    for (const [key, value] of Object.entries(predicate)) {
      predicate[key] = prepareCorrectPredicate(value, replaceData);
    }
  }
  return predicate;
}
__name(prepareCorrectPredicate, "prepareCorrectPredicate");
function preparedOptionalData(message, item2) {
  const data = {
    origin: {
      spellcasting: null,
      item: item2?.uuid,
      actor: message.actor?.uuid,
      token: message.token?.uuid,
      rollOptions: item2?.getOriginData().rollOptions ?? []
    },
    stOrigin: {
      spellcasting: null,
      item: item2?.uuid,
      actor: item2?.actor?.uuid,
      rollOptions: item2?.getOriginData().rollOptions ?? []
    }
  };
  if (item2?.type === "spell") {
    const { tradition, attribute } = item2?.spellcasting ?? {};
    const ability = message.actor?.abilities?.[attribute];
    data.origin.spellcasting = { tradition, attribute: { type: attribute, mod: ability?.mod } };
    const mod = item2?.actor?.abilities?.[attribute]?.mod;
    data.stOrigin.spellcasting = { tradition, attribute: { type: attribute, mod } };
  }
  return data;
}
__name(preparedOptionalData, "preparedOptionalData");
function distanceIsCorrect(firstT, secondT, distance) {
  if (!Number.isNumeric(distance)) {
    return true;
  }
  // A token on a scene that is not being viewed has no object to measure from.
  const [first, second] = [firstT, secondT].map((t7) => t7 instanceof foundry.canvas.placeables.Token ? t7 : t7?.object);
  return !!first && !!second && first.distanceTo(second) <= distance;
}
__name(distanceIsCorrect, "distanceIsCorrect");
function updateActiveRules() {
  const activeRules = Object.values(getSettingRuleGroups()).filter((rg) => rg.isActive);
  const flat = activeRules.map((ar) => [...ar.baseRules, ...ar.complexRules.map((r2) => {
    r2.name = ar.name;
    return r2;
  }), ...ar.handlerRules]).flat();
  GlobalNamespace.ALL_ACTIVE_RULES = flat.reduce((acc, val) => {
    const arr = acc[val.triggerType] || [];
    arr.push(val);
    acc[val.triggerType] = arr;
    return acc;
  }, {});
}
__name(updateActiveRules, "updateActiveRules");
function getSetting(name) {
  return game.settings.get(moduleName, name);
}
__name(getSetting, "getSetting");
function getEffectBySourceId(actor, eff) {
  return actor?.itemTypes?.effect?.find((c) => eff === c.sourceId);
}
__name(getEffectBySourceId, "getEffectBySourceId");
function getAllEffectBySourceId(actor, eff) {
  return actor?.itemTypes?.effect?.filter((c) => eff === c.sourceId);
}
__name(getAllEffectBySourceId, "getAllEffectBySourceId");
function getAllEffectBySourceIdAndOwner(actor, eff, ownerUuid) {
  return (getAllEffectBySourceId(actor, eff) ?? []).filter((a2) => a2?.system?.context?.origin?.actor === ownerUuid);
}
__name(getAllEffectBySourceIdAndOwner, "getAllEffectBySourceIdAndOwner");
function getFeatBySourceId(actor, eff) {
  return actor?.itemTypes?.feat?.find((c) => eff === c.sourceId);
}
__name(getFeatBySourceId, "getFeatBySourceId");
async function executeMacro(macroData) {
  if (!macroData) {
    return;
  }
  const macro = new Macro(macroData);
  macro.ownership.default = 3;
  macro.execute();
}
__name(executeMacro, "executeMacro");
function showName(obj) {
  return game.settings.get("pf2e", "metagame_tokenSetsNameVisibility") ? obj.playersCanSeeName || game.user.isGM : true;
}
__name(showName, "showName");

// current/scripts/remote.js
var approvalQueue = Promise.resolve();
var object = /* @__PURE__ */ __name((v) => v !== null && typeof v === "object" && !Array.isArray(v), "object");
var string = /* @__PURE__ */ __name((v) => typeof v === "string" && v.length > 0 && v.length <= 512, "string");
var list = /* @__PURE__ */ __name((v) => Array.isArray(v) && v.length <= 100, "list");
var schemas = {
  addEmbeddedItem: { actorUuid: string, itemUuid: string, data: object },
  createEmbeddedItem: { actorUuid: string, data: object },
  deleteEmbeddedItem: { itemUuid: string },
  updateEmbeddedItem: { itemUuid: string, data: object },
  decreaseCondition: { actorUuid: string, conditionSlug: string, options: object },
  increaseCondition: { actorUuid: string, conditionSlug: string, options: object },
  toggleCondition: { actorUuid: string, conditionSlug: string, options: object },
  addCondition: { actorUuid: string, conditionSlug: string, options: object },
  removeCondition: { actorUuid: string, conditionSlug: string },
  rollSave: { actorUuid: string, save: string, args: object },
  deleteChatMessage: { chatMessageUuid: string },
  updateChatMessage: { chatMessageUuid: string, tokenId: string, reroll: object },
  promptChoice: { actorUuid: string, param: object },
  addItemToActor: { actorId: string, itemData: object, messageId: string },
  addItemsToActor: { actorId: string, itemData: list },
  removeEffect: { actorId: string, effect: string },
  removeConditionFromActor: { actorId: string, condition: string },
  addConditionToActor: { actorId: string, condition: string, messageId: string },
  increaseConditionToActor: { actorId: string, condition: string },
  decreaseConditionToActor: { actorId: string, condition: string },
  decreaseEffectForActor: { actorId: string, effect: string },
  increaseEffectForActor: { actorId: string, effect: string },
  "muertes-automations.actorRollSaveThrow": { target: string, save: string, params: object },
  createDocumentsParent: { parent: string, data: list },
  updateItem: { itemId: string, data: object },
  deleteItem: { itemId: string },
  changeCarryTypeToWorn: { itemId: string },
  updateMessageContent: { messageId: string, content: /* @__PURE__ */ __name((v) => typeof v === "string", "content") },
  updateMessageFlags: { messageId: string, flags: object }
};
var optional = /* @__PURE__ */ new Set(["addEmbeddedItem.data", "addItemToActor.messageId", "addConditionToActor.messageId"]);
var escape2 = /* @__PURE__ */ __name((v) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]), "escape");
function embeddedItemSource(source2) {
  const { ownership, permission, ...data } = source2;
  return data;
}
__name(embeddedItemSource, "embeddedItemSource");
var AutomationDeclined = class extends Error {
  static {
    __name(this, "AutomationDeclined");
  }
};
async function confirmAutomation(name, payload, user, documents) {
  const target = escape2(documents[0].token?.name ?? documents[0].name ?? documents[0].documentName);
  const items = [payload.itemData ?? payload.data].flat().filter(object);
  let action = escape2(name.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase());
  if (name === "addConditionToActor") action = `apply <strong>${escape2(payload.condition)}</strong>`;
  if (["addItemToActor", "addItemsToActor", "createEmbeddedItem", "createDocumentsParent"].includes(name)) {
    action = `add <strong>${items.map((item2) => escape2(item2.name || item2.type || "item")).join(", ")}</strong>`;
  }
  const approved = await foundry.applications.api.DialogV2.confirm({
    window: { title: "Approve automation request" },
    content: `<p><strong>${escape2(user.name)}</strong> wants to ${action} on <strong>${target}</strong>.</p>
      <details><summary>Request details</summary>
        <p>Affected documents: ${documents.map((doc) => escape2(doc.token?.name ?? doc.name ?? doc.uuid)).join(", ")}</p>
        <pre style="max-height:240px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere">${escape2(JSON.stringify(payload, null, 2))}</pre>
      </details>`,
    rejectClose: false,
    yes: { label: "Approve", default: false },
    no: { label: "Decline", default: true }
  });
  if (approved !== true) throw new AutomationDeclined("Automation request declined.");
}
__name(confirmAutomation, "confirmAutomation");
function validateRemotePayload(name, payload) {
  if (name === "sendGMNotification") {
    if (typeof payload !== "string" || payload.length > 2e3) throw Error("Invalid notification.");
    return payload;
  }
  const schema = Object.hasOwn(schemas, name) ? schemas[name] : void 0;
  if (!schema || !object(payload)) throw Error("Unknown or malformed automation request.");
  if (JSON.stringify(payload).length > 1e5) throw Error("Automation request is too large.");
  const inspect = /* @__PURE__ */ __name((value, depth = 0) => {
    if (depth > 20) throw Error("Automation request is too deeply nested.");
    if (value && typeof value === "object") for (const [key, child] of Object.entries(value)) {
      if (key.split(".").some((k) => ["__proto__", "constructor", "prototype", "ownership", "permission"].includes(k))) throw Error("Unsafe automation request field.");
      inspect(child, depth + 1);
    }
  }, "inspect");
  inspect(payload);
  for (const key of Object.keys(payload)) if (!Object.hasOwn(schema, key)) throw Error(`Unexpected request field: ${key}`);
  for (const [key, check] of Object.entries(schema)) {
    if (payload[key] === void 0 && optional.has(`${name}.${key}`)) continue;
    if (!check(payload[key])) throw Error(`Invalid request field: ${key}`);
  }
  if (payload.save && !["fortitude", "reflex", "will"].includes(payload.save)) throw Error("Invalid saving throw.");
  if (payload.conditionSlug && !Object.hasOwn(CONFIG.PF2E.conditionTypes ?? {}, payload.conditionSlug)) throw Error("Invalid condition.");
  return payload;
}
__name(validateRemotePayload, "validateRemotePayload");
async function authorizeRemote(name, payload, user) {
  if (!game.mau?.status.enabled || !user?.id || game.users.get(user.id) !== user || !user.active) throw Error("Unauthenticated automation request.");
  validateRemotePayload(name, payload);
  if (name === "sendGMNotification") {
    if (!game.user.isGM) throw Error("Notifications require a GM recipient.");
    return;
  }
  const documents = [];
  for (const key of ["actorUuid", "actorId", "itemUuid", "itemId", "chatMessageUuid", "target", "parent"]) {
    if (!payload[key]) continue;
    if (key === "itemUuid" && name === "addEmbeddedItem") continue;
    const doc = await fromUuid(payload[key]);
    const expected = key.startsWith("actor") || key === "target" || key === "parent" ? "Actor" : key.startsWith("item") ? "Item" : "ChatMessage";
    if (!doc || doc.documentName !== expected) throw Error("Automation target is missing or has the wrong document type.");
    documents.push(doc);
  }
  if (payload.messageId) {
    const doc = game.messages.get(payload.messageId);
    if (!doc) throw Error("Automation message is missing.");
    documents.push(doc);
  }
  if (payload.reroll) {
    for (const key of ["updateCondition", "removeItem", "addItem", "deleteChatMessage"]) {
      if (!list(payload.reroll[key])) throw Error("Invalid reroll records.");
      for (const record of payload.reroll[key]) {
        const uuid4 = key === "deleteChatMessage" ? record : record?.actor;
        if (!string(uuid4)) throw Error("Invalid reroll target.");
        const doc = await fromUuid(uuid4);
        if (!doc) throw Error("Reroll target is missing.");
        documents.push(doc);
      }
    }
  }
  if (!documents.length) throw Error("An automation target is required.");
  const action = name.startsWith("delete") ? "delete" : "update";
  if (documents.some((doc) => !doc.canUserModify(game.user, action))) throw Error("This recipient cannot modify the automation target.");
  if (user.isGM || documents.every((doc) => doc.canUserModify(user, action))) return;
  const approval = approvalQueue.then(() => confirmAutomation(name, payload, user, documents));
  approvalQueue = approval.catch(() => {
  });
  await approval;
}
__name(authorizeRemote, "authorizeRemote");
function secureQuery(name, handler) {
  return async (payload, { user } = {}) => {
    await authorizeRemote(name, payload, user);
    return handler(payload);
  };
}
__name(secureQuery, "secureQuery");

// .build/rules/src/socket.ts
var SOCKET_NAME = `module.${moduleName}`;
var ADD_ITEM_SOCKET_TYPE = "addItemToActor";
var ADD_ITEMS_SOCKET_TYPE = "addItemsToActor";
var REMOVE_EFFECT_SOCKET_TYPE = "removeEffect";
var ACTOR_ROLL_SOCKET_TYPE = "muertes-automations.actorRollSaveThrow";
var REMOVE_CONDITION_SOCKET_TYPE = "removeConditionFromActor";
var ADD_CONDITION_SOCKET_TYPE = "addConditionToActor";
var INCREASE_CONDITION_SOCKET_TYPE = "increaseConditionToActor";
var DECREASE_CONDITION_SOCKET_TYPE = "decreaseConditionToActor";
var DECREASE_EFFECT_SOCKET_TYPE = "decreaseEffectForActor";
var INCREASE_EFFECT_SOCKET_TYPE = "increaseEffectForActor";
var CREATE_DOCUMENTS_PARENT_SOCKET_TYPE = "createDocumentsParent";
var SEND_GM_NOTIFICATION_SOCKET_TYPE = "sendGMNotification";
var UPDATE_ITEM_SOCKET_TYPE = "updateItem";
var DELETE_ITEM_SOCKET_TYPE = "deleteItem";
var CHANGE_CARRY_TYPE_TO_WORN_SOCKET_TYPE = "changeCarryTypeToWorn";
var UPDATE_MESSAGE_CONTENT_SOCKET_TYPE = "updateMessageContent";
var UPDATE_MESSAGE_FLAGS_SOCKET_TYPE = "updateMessageFlags";
function executeAsGM(type, payload) {
  game.socket.emit(SOCKET_NAME, { type, payload });
}
__name(executeAsGM, "executeAsGM");
function socketListener() {
  game.socket.on(SOCKET_NAME, async ({ type, payload }, senderId) => {
    if (!isActiveGM()) {
      return;
    }
    try {
      await authorizeRemote(type, payload, game.users.get(senderId));
      switch (type) {
        case ADD_ITEM_SOCKET_TYPE:
          await addItemToActor(await fromUuid(payload.actorId), payload.itemData, payload.messageId);
          break;
        case ADD_ITEMS_SOCKET_TYPE:
          await addItemsToActor(await fromUuid(payload.actorId), payload.itemData);
          break;
        case REMOVE_EFFECT_SOCKET_TYPE:
          await deleteEffectFromActor(await fromUuid(payload.actorId), payload.effect);
          break;
        case REMOVE_CONDITION_SOCKET_TYPE:
          await removeConditionFromActor(await fromUuid(payload.actorId), payload.condition);
          break;
        case ADD_CONDITION_SOCKET_TYPE:
          await addConditionForActor(await fromUuid(payload.actorId), payload.condition, payload.messageId);
          break;
        case ACTOR_ROLL_SOCKET_TYPE:
          const { target, save, params } = payload;
          await actorRollSaveThrow(await fromUuid(target), save, {
            dc: params.dc,
            item: await fromUuid(params.item),
            origin: await fromUuid(params.origin),
            extraRollOptions: params.extraRollOptions
          });
          break;
        case INCREASE_CONDITION_SOCKET_TYPE:
          await increaseConditionByStepForActor(await fromUuid(payload.actorId), payload.condition);
          break;
        case DECREASE_CONDITION_SOCKET_TYPE:
          await decreaseConditionByStepForActor(await fromUuid(payload.actorId), payload.condition);
          break;
        case DECREASE_EFFECT_SOCKET_TYPE:
          await decreaseBadgeEffect(await fromUuid(payload.actorId), payload.effect);
          break;
        case INCREASE_EFFECT_SOCKET_TYPE:
          await increaseBadgeEffect(await fromUuid(payload.actorId), payload.effect);
          break;
        case CREATE_DOCUMENTS_PARENT_SOCKET_TYPE:
          await createDocumentsParent(await fromUuid(payload.parent), payload.data);
          break;
        case SEND_GM_NOTIFICATION_SOCKET_TYPE:
          await sendGMNotification(payload);
          break;
        case UPDATE_ITEM_SOCKET_TYPE:
          await updateItem(await fromUuid(payload.itemId), payload.data);
          break;
        case DELETE_ITEM_SOCKET_TYPE:
          await deleteItem(await fromUuid(payload.itemId));
          break;
        case CHANGE_CARRY_TYPE_TO_WORN_SOCKET_TYPE:
          await changeCarryTypeToWorn(await fromUuid(payload.itemId));
          break;
        case UPDATE_MESSAGE_CONTENT_SOCKET_TYPE:
          await updateMessageContent(game.messages.get(payload.messageId), payload.content);
          break;
        case UPDATE_MESSAGE_FLAGS_SOCKET_TYPE:
          await updateMessageFlags(game.messages.get(payload.messageId), payload.flags);
          break;
        default:
          console.error("Unknown socket message:" + type);
          break;
      }
    } catch (error) {
      if (!(error instanceof AutomationDeclined)) console.error("Muerte automation request rejected", error);
    }
  });
}
__name(socketListener, "socketListener");

// .build/rules/src/global-f.ts
async function addItemToActor(actor, itemData, messageId) {
  if (!actor || !itemData) {
    return;
  }
  if (!actor?.canUserModify(game.user, "update")) {
    executeAsGM(ADD_ITEM_SOCKET_TYPE, { actorId: actor.uuid, itemData: embeddedItemSource(itemData), messageId });
    return;
  }
  let res = await actor.createEmbeddedDocuments("Item", [itemData]);
  if (res && messageId) {
    // Keyed by id so that several changes at once, also from different clients, do not overwrite each other.
    updateMessageFlags(game.messages.get(messageId), {
      "pf2e": {
        [moduleName]: {
          addedItems: Object.fromEntries(res.map((item2) => [item2.id, item2.uuid]))
        }
      }
    });
  }
}
__name(addItemToActor, "addItemToActor");
function addItemsToActor(actor, itemData) {
  if (!actor || !itemData) {
    return;
  }
  if (!actor?.canUserModify(game.user, "update")) {
    executeAsGM(ADD_ITEMS_SOCKET_TYPE, { actorId: actor.uuid, itemData: itemData.map(embeddedItemSource) });
    return;
  }
  actor.createEmbeddedDocuments("Item", itemData);
}
__name(addItemsToActor, "addItemsToActor");
function deleteEffectFromActor(actor, effect3) {
  if (!actor) {
    return;
  }
  if (!actor?.canUserModify(game.user, "update")) {
    executeAsGM(REMOVE_EFFECT_SOCKET_TYPE, { actorId: actor.uuid, effect: effect3 });
    return;
  }
  actor.itemTypes.effect.find((e10) => e10.sourceId === effect3)?.delete();
}
__name(deleteEffectFromActor, "deleteEffectFromActor");
function removeConditionFromActor(actor, condition) {
  if (!actor) {
    return;
  }
  if (!actor?.canUserModify(game.user, "update")) {
    executeAsGM(REMOVE_CONDITION_SOCKET_TYPE, { actorId: actor.uuid, condition });
    return;
  }
  actor.decreaseCondition(condition, { forceRemove: true });
}
__name(removeConditionFromActor, "removeConditionFromActor");
function addConditionForActor(actor, condition, messageId) {
  if (!actor) {
    return;
  }
  if (!actor?.canUserModify(game.user, "update")) {
    executeAsGM(ADD_CONDITION_SOCKET_TYPE, { actorId: actor.uuid, condition, messageId });
    return;
  }
  const cond = createCondition(condition);
  if (!cond) {
    return;
  }
  let ex = cond.value ? actor.itemTypes.condition.find((c) => c.slug === cond.slug && !c.isLocked) : actor.itemTypes.condition.find((c) => c.slug === cond.slug && c.active);
  if (ex && !ex.value) {
    return;
  } else if (ex && ex.value) {
    if (ex.value < cond.value) {
      const previousValue = ex.value;
      actor.increaseCondition(cond.slug, { max: cond.value, value: cond.value });
      updateMessageFlags(game.messages.get(messageId), {
        "pf2e": {
          [moduleName]: {
            updateConditions: { [ex.id]: { uuid: ex.uuid, value: previousValue } }
          }
        }
      });
    }
  } else {
    let obj = cond.toObject();
    obj.flags = foundry.utils.mergeObject(obj.flags ?? {}, {
      "pf2e-condition-converter": {
        skip: true
      }
    });
    addItemToActor(actor, obj, messageId);
  }
}
__name(addConditionForActor, "addConditionForActor");
function decreaseBadgeEffect(actor, effect3) {
  if (!actor) {
    return;
  }
  if (!actor?.canUserModify(game.user, "update")) {
    executeAsGM(DECREASE_EFFECT_SOCKET_TYPE, { actorId: actor.uuid, effect: effect3 });
    return;
  }
  actor.itemTypes.effect.find((e10) => e10.sourceId === effect3)?.decrease();
}
__name(decreaseBadgeEffect, "decreaseBadgeEffect");
function increaseBadgeEffect(actor, effect3) {
  if (!actor) {
    return;
  }
  if (!actor?.canUserModify(game.user, "update")) {
    executeAsGM(INCREASE_EFFECT_SOCKET_TYPE, { actorId: actor.uuid, effect: effect3 });
    return;
  }
  actor.itemTypes.effect.find((e10) => e10.sourceId === effect3)?.increase();
}
__name(increaseBadgeEffect, "increaseBadgeEffect");
function increaseConditionByStepForActor(actor, condition) {
  if (!actor) {
    return;
  }
  if (!actor?.canUserModify(game.user, "update")) {
    executeAsGM(INCREASE_CONDITION_SOCKET_TYPE, { actorId: actor.uuid, condition });
    return;
  }
  const c = createCondition(condition);
  if (!c) {
    return;
  }
  actor.increaseCondition(c.slug, { value: c.value });
}
__name(increaseConditionByStepForActor, "increaseConditionByStepForActor");
async function decreaseConditionByStepForActor(actor, condition) {
  if (!actor) {
    return;
  }
  if (!actor?.canUserModify(game.user, "update")) {
    executeAsGM(DECREASE_CONDITION_SOCKET_TYPE, { actorId: actor.uuid, condition });
    return;
  }
  const c = createCondition(condition);
  if (!c) {
    return;
  }
  for (let i2 = 0; i2 < c.value; i2++) {
    await actor.decreaseCondition(c.slug);
  }
}
__name(decreaseConditionByStepForActor, "decreaseConditionByStepForActor");
function createCondition(value) {
  const data = value.split(" ");
  let c = game.pf2e.ConditionManager.getCondition(data[0]);
  if (c && c.system.value.isValued && Number.isNumeric(data[1])) {
    c.updateSource({ "system.value.value": Number(data[1]) });
  }
  return c;
}
__name(createCondition, "createCondition");
async function actorRollSaveThrowAsync(data) {
  const params = { ...data.params };
  if (typeof params.item === "string") params.item = await fromUuid(params.item) ?? void 0;
  if (typeof params.origin === "string") params.origin = await fromUuid(params.origin) ?? void 0;
  return actorRollSaveThrow(await fromUuid(data.targetUuid), data.save, params);
}
__name(actorRollSaveThrowAsync, "actorRollSaveThrowAsync");
async function actorRollSaveThrow(target, save, params) {
  if (!target) {
    return;
  }
  let targetActiveUser = game.users.find((u) => !u.isGM && u.active && target.testUserPermission(u, "OWNER"));
  if (targetActiveUser && targetActiveUser !== game.user) {
    try {
      return await targetActiveUser.query(
        ACTOR_ROLL_SOCKET_TYPE,
        { targetUuid: target.uuid, save, params: { ...params, item: params.item?.uuid, origin: params.origin?.uuid } },
        { timeout: 30 * 1e3 }
      );
    } catch (error) {
      console.warn("Muerte's Automation | save query failed, falling back to the GM", error);
    }
  }
  if (!target.canUserModify(game.user, "update")) {
    executeAsGM(ACTOR_ROLL_SOCKET_TYPE, {
      target: target.uuid,
      save,
      params: {
        dc: params.dc,
        item: params.item?.uuid,
        origin: params.origin?.uuid,
        extraRollOptions: params.extraRollOptions
      }
    });
    return;
  }
  return target.saves[save].roll(params);
}
__name(actorRollSaveThrow, "actorRollSaveThrow");
async function rollDamage(actor, token, formula) {
  if (!actor) {
    return;
  }
  const roll = new GlobalNamespace.DamageRoll(parseFormula(formula, actor, void 0));
  await roll.evaluate();
  roll.toMessage({ speaker: { alias: actor.name } });
}
__name(rollDamage, "rollDamage");
function parseFormula(formula, actor, item2) {
  let result = formula;
  if (actor) {
    result = `${result.replace("@actor.level", actor.level)}`;
  }
  if (item2) {
    result = `${result.replace("@item.rank", item2.rank)}`;
  }
  return result;
}
__name(parseFormula, "parseFormula");
function createDocumentsParent(parent, data) {
  if (!parent) {
    return;
  }
  if (!parent.canUserModify(game.user, "update")) {
    executeAsGM(CREATE_DOCUMENTS_PARENT_SOCKET_TYPE, { data: data.map(embeddedItemSource), parent: parent.uuid });
    return;
  }
  CONFIG.Item.documentClass.createDocuments(data, { parent });
}
__name(createDocumentsParent, "createDocumentsParent");
function sendGMNotification(content) {
  if (isActiveGM()) {
    ui.notifications.info(content);
  } else {
    executeAsGM("sendGMNotification", content);
  }
}
__name(sendGMNotification, "sendGMNotification");
function updateItem(item2, data) {
  if (!item2) return;
  if (!item2.canUserModify(game.user, "update")) {
    executeAsGM(UPDATE_ITEM_SOCKET_TYPE, { itemId: item2.uuid, data });
    return;
  }
  item2.update(data);
}
__name(updateItem, "updateItem");
function deleteItem(item2) {
  if (!item2) {
    return;
  }
  if (!item2.canUserModify(game.user, "delete")) {
    executeAsGM(DELETE_ITEM_SOCKET_TYPE, { itemId: item2.uuid });
    return;
  }
  item2.delete();
}
__name(deleteItem, "deleteItem");
function changeCarryTypeToWorn(item2) {
  if (!item2?.actor) return;
  if (!item2.actor?.canUserModify(game.user, "update")) {
    executeAsGM(CHANGE_CARRY_TYPE_TO_WORN_SOCKET_TYPE, { itemId: item2.uuid });
    return;
  }
  item2.actor.changeCarryType(item2, { carryType: "worn" });
}
__name(changeCarryTypeToWorn, "changeCarryTypeToWorn");
function updateMessageContent(message, content) {
  if (!message) return;
  if (!isActiveGM()) {
    executeAsGM(UPDATE_MESSAGE_CONTENT_SOCKET_TYPE, { messageId: message.id, content });
    return;
  }
  message.update({ content });
}
__name(updateMessageContent, "updateMessageContent");
function updateMessageFlags(message, flags) {
  if (!message) {
    return;
  }
  if (!isActiveGM()) {
    executeAsGM(UPDATE_MESSAGE_FLAGS_SOCKET_TYPE, { messageId: message.id, flags });
    return;
  }
  message.update({ flags });
}
__name(updateMessageFlags, "updateMessageFlags");
async function stealthRoll(actor, effect3) {
  const updateStealthEffect = /* @__PURE__ */ __name(function(roll, outcome, msg, evt) {
    const list2 = msg?.flags?.pf2e?.modifiers.filter((a2) => a2.enabled) ?? [];
    const map = list2.reduce(function(map2, obj) {
      map2[obj.type] = obj.modifier;
      return map2;
    }, {});
    effect3?.setFlag(moduleName, "roll", roll.total);
    effect3?.setFlag(moduleName, "rollMap", map);
  }, "updateStealthEffect");
  const context = getSetting("avoidNoticeRollSecret") ? { messageMode: getRollMode() } : {};
  context.callback = updateStealthEffect;
  context.callbackEffect = effect3;
  await actor.skills.stealth.roll(context);
}
__name(stealthRoll, "stealthRoll");
function searchRoll(actor, effect3) {
  game.pf2e.actions.seek({
    actors: [actor],
    callback: /* @__PURE__ */ __name(async (params) => {
      effect3?.setFlag(moduleName, "roll", params.roll.total);
    }, "callback")
  });
}
__name(searchRoll, "searchRoll");
async function investigateRoll(actor, effect3) {
  const pack = game.packs.get("xdy-pf2e-workbench.asymonous-benefactor-macros-internal");
  if (pack) {
    executeMacro((await pack.getDocuments()).find((i2) => i2.name === "XDY DO_NOT_IMPORT Recall_Knowledge")?.toObject());
  }
}
__name(investigateRoll, "investigateRoll");
function lastMessages(n4 = 20) {
  return game.messages.contents.slice(-1 * n4).reverse();
}
__name(lastMessages, "lastMessages");
function getRollMode() {
  return game.user.isGM ? "gm" : "blind";
}
__name(getRollMode, "getRollMode");
function eventToRollParams(event2, rollType) {
  const key = rollType.type === "check" ? "showCheckDialogs" : "showDamageDialogs";
  const skipDefault = !game.user.settings[key];
  if (!isRelevantEvent(event2)) return { skipDialog: skipDefault };
  const params = { skipDialog: event2.shiftKey ? !skipDefault : skipDefault };
  if (event2.ctrlKey || event2.metaKey) {
    params.messageMode = getRollMode();
  }
  return params;
}
__name(eventToRollParams, "eventToRollParams");
function isRelevantEvent(event2) {
  return !!event2 && "ctrlKey" in event2 && "metaKey" in event2 && "shiftKey" in event2;
}
__name(isRelevantEvent, "isRelevantEvent");

// .build/rules/src/hooks/functions.ts
function applySelfEffect(rule, mm) {
  if (externalHandles("pf2e-toolbelt", "actionable.apply")) return;
  foundry.utils.debounce(async () => {
    ui.chat.element.querySelector(`[data-message-id="${mm.messageId}"] [data-action="apply-effect"], [data-message-id="${mm.messageId}"] [data-action="applyEffect"]`)?.click();
    return true;
  }, 500)();
}
__name(applySelfEffect, "applySelfEffect");
async function createItemObjectUuid(uuid4, mm, rule) {
  let obj = await fromUuid(uuid4);
  if (!obj) {
    console.warn(`Cannot create item object with id "${uuid4}"`);
    return;
  }
  obj = obj.toObject();
  if (mm.itemLvl) {
    obj.system.level = { value: mm.itemLvl };
  }
  if (mm.optionalData?.origin && !rule?.skipOrigin) {
    let origin = mm?.rollOptions?.has("mType:saving-throw") ? mm?.optionalData?.stOrigin : mm?.optionalData?.origin;
    obj.system.context = foundry.utils.mergeObject(obj.system.context ?? {}, {
      origin
    });
  }
  if (obj._stats) {
    obj._stats.compendiumSource = uuid4;
  }
  if (rule?.choiceSetSelection) {
    let cSet = obj.system.rules.filter((r2) => r2.key === "ChoiceSet");
    if (cSet.length === 1) {
      cSet[0].selection = rule?.choiceSetSelection;
    }
  }
  return obj;
}
__name(createItemObjectUuid, "createItemObjectUuid");
async function createItemObject(rule, mm) {
  return createItemObjectUuid(rule.value, mm, rule);
}
__name(createItemObject, "createItemObject");

// .build/rules/src/hooks/message.ts
var HandleRuleMessage = class {
  static {
    __name(this, "HandleRuleMessage");
  }
  async listen(message) {
    return game.mau.engine.processMessage(message);
  }
};
var BASE_RULE_TARGET_HANDLERS = {
  "SelfEffect": handleSelfEffect,
  "SelfOrTargetEffect": handleSelfOrTargetEffect,
  "TargetEffect": handleTargetEffect,
  "TargetsEffect": handleTargetsEffect,
  "SelfOrTargetsEffect": handleSelfOrTargetsEffect,
  "SelfRemoveEffect": handleSelfRemoveEffect,
  "TargetRemoveEffect": handleTargetRemoveEffect,
  "SelfAddCondition": handleSelfAddCondition,
  "TargetAddCondition": handleTargetAddCondition,
  "SelfRemoveCondition": handleSelfRemoveCondition,
  "TargetRemoveCondition": handleTargetRemoveCondition,
  "RunMacro": handleRunMacro,
  "SelfDamage": handleSelfDamage,
  "TargetDamage": handleTargetDamage,
  "IncreaseConditionByStep": handleIncreaseConditionByStep,
  "IncreaseTargetConditionByStep": handleIncreaseTargetConditionByStep,
  "SelfAddPersistentDamage": handleSelfAddPersistentDamage,
  "TargetAddPersistentDamage": handleTargetAddPersistentDamage,
  "SelfDecreaseCondition": handleSelfDecreaseCondition,
  "PartyEffect": handlePartyEffect,
  "TurnOnOption": handleTurnOnOption,
  "TurnOffOption": handleTurnOffOption,
  "TargetAllyWithinRange": handleTargetAllyWithinRange,
  "OnlyAllyWithinRange": handleOnlyAllyWithinRange,
  "DecreaseBadgeEffect": handleDecreaseBadgeEffect,
  "IncreaseBadgeEffect": handleIncreaseBadgeEffect,
  "TargetDecreaseBadgeEffect": handleTargetDecreaseBadgeEffect,
  "TargetIncreaseBadgeEffect": handleTargetIncreaseBadgeEffect,
  "OriginEffect": handleOriginEffect
};
function handleBaseRule(rule, mm) {
  return BASE_RULE_TARGET_HANDLERS[rule.target]?.(mm, rule);
}
__name(handleBaseRule, "handleBaseRule");
async function handleComplexRuleValue(rule, mm, value) {
  let targetActor = void 0;
  switch (rule.target) {
    case "SelfEffect" /* SelfEffect */:
      targetActor = mm.mainActor;
      break;
    case "TargetEffect" /* TargetEffect */:
      targetActor = mm.targetActor;
      break;
    case "SelfOrTargetEffect" /* SelfOrTargetEffect */:
      targetActor = mm.targetActor || mm.mainActor;
      break;
    case "ImmunitySelfEffect" /* ImmunitySelfEffect */:
      targetActor = mm.mainActor;
      break;
    default:
      break;
  }
  if (!targetActor) {
    return;
  }
  if (!durationIsValid(value.duration)) {
    for (const condition of value.conditions || []) {
      addConditionForActor(targetActor, condition, mm.messageId);
    }
    for (const effect3 of value.effects || []) {
      const r2 = rule.rawValue();
      r2.value = effect3;
      const item2 = await createItemObject(r2, mm);
      addItemToActor(targetActor, item2);
    }
    for (const i2 of value.immunities) {
      const newEffect = foundry.utils.deepClone(EMPTY_EFFECT);
      newEffect._id = foundry.utils.randomID();
      if (rule.name) {
        newEffect.name = rule.name;
      }
      newEffect.system.slug = `${i2}-immunity`;
      addItemToActor(targetActor, newEffect);
    }
  } else {
    if (value.conditions?.length) {
      const newEffect = foundry.utils.deepClone(EMPTY_EFFECT);
      newEffect._id = foundry.utils.randomID();
      newEffect.name = value?.name || rule.name || newEffect.name;
      await setDurationEffect(newEffect, value);
      if (value?.slug) {
        newEffect.system.slug = value.slug;
      }
      for (const condition of value.conditions) {
        const result = createCondition(condition);
        if (result) {
          const newRule = {
            "key": "GrantItem",
            "onDeleteActions": { "grantee": "restrict" },
            "uuid": result.sourceId
          };
          if (result.value > 1) {
            newRule["alterations"] = [{
              "mode": "override",
              "property": "badge-value",
              "value": result.value
            }];
          }
          newEffect.system.rules.push(newRule);
        }
      }
      if (mm.optionalData?.origin) {
        newEffect.system.context = foundry.utils.mergeObject(newEffect.system.context ?? {}, {
          origin: mm.optionalData?.origin
        });
      }
      await addItemToActor(targetActor, newEffect);
    }
    for (const effect3 of value.effects) {
      const r2 = rule.rawValue();
      r2.value = effect3;
      let newEffect = await createItemObject(r2, mm);
      if (newEffect) {
        await setDurationEffect(newEffect, value);
      }
      await addItemToActor(targetActor, newEffect);
    }
    for (const i2 of value.immunities) {
      let newEffect = foundry.utils.deepClone(EMPTY_EFFECT);
      newEffect._id = foundry.utils.randomID();
      if (rule.name) {
        newEffect.name = rule.name;
      }
      newEffect.system.slug = `${i2}-immunity`;
      await setDurationEffect(newEffect, value);
      await addItemToActor(targetActor, newEffect);
    }
  }
}
__name(handleComplexRuleValue, "handleComplexRuleValue");
async function setDurationEffect(newEffect, value) {
  if (value.duration.expiry != null) {
    newEffect.system.duration.expiry = value.duration.expiry;
  }
  if (value.duration.sustained != null) {
    newEffect.system.duration.sustained = value.duration.sustained;
  }
  if (value.duration.unit != null) {
    newEffect.system.duration.unit = value.duration.unit;
  }
  if (value.duration.value != null) {
    if (typeof value.duration.value === "string") {
      newEffect.system.duration.value = (await new Roll(value.duration.value).evaluate()).total;
    } else {
      newEffect.system.duration.value = value.duration.value;
    }
  }
}
__name(setDurationEffect, "setDurationEffect");
function durationIsValid(duration3) {
  return duration3?.expiry != null || duration3?.sustained != null || duration3?.unit != null || duration3?.value != null;
}
__name(durationIsValid, "durationIsValid");
async function handleComplexRule(rule, mm) {
  for (const value of rule.values) {
    await handleComplexRuleValue(rule, mm, value);
  }
}
__name(handleComplexRule, "handleComplexRule");
async function handleSelfEffect(mm, rule) {
  const obj = await createItemObject(rule, mm);
  return addItemToActor(mm.mainActor, obj);
}
__name(handleSelfEffect, "handleSelfEffect");
async function handleSelfOrTargetEffect(mm, rule) {
  const obj = await createItemObject(rule, mm);
  return addItemToActor(mm.targetActor || mm.mainActor, obj);
}
__name(handleSelfOrTargetEffect, "handleSelfOrTargetEffect");
async function handleTargetEffect(mm, rule) {
  if (rule.extend) {
    const existingEffects = getAllEffectBySourceIdAndOwner(mm.targetActor, rule.value, mm.mainActor.uuid);
    if (existingEffects.length > 0) {
      existingEffects.forEach((effect3) => {
        updateItem(effect3, { "system.start.value": game.time.worldTime });
      });
      return;
    }
  }
  if (!distanceIsCorrect(mm.mainToken, mm.targetToken, rule.range)) {
    return;
  }
  const obj = await createItemObject(rule, mm);
  return addItemToActor(mm.targetActor, obj);
}
__name(handleTargetEffect, "handleTargetEffect");
async function handleTargetsEffect(mm, rule) {
  const obj = await createItemObject(rule, mm);
  for (const t7 of mm.tokenTargets) {
    if (distanceIsCorrect(mm.mainToken, t7, rule.range)) {
      addItemToActor(t7?.actor, obj);
    }
  }
}
__name(handleTargetsEffect, "handleTargetsEffect");
async function handleSelfOrTargetsEffect(mm, rule) {
  const obj = await createItemObject(rule, mm);
  if (mm.tokenTargets.size) {
    for (const t7 of mm.tokenTargets) {
      addItemToActor(t7?.actor, obj);
    }
  } else {
    return addItemToActor(mm.mainActor, obj);
  }
}
__name(handleSelfOrTargetsEffect, "handleSelfOrTargetsEffect");
function handleSelfRemoveCondition(mm, rule) {
  removeConditionFromActor(mm.mainActor, rule.value);
}
__name(handleSelfRemoveCondition, "handleSelfRemoveCondition");
function handleTargetRemoveCondition(mm, rule) {
  removeConditionFromActor(mm.targetActor, rule.value);
}
__name(handleTargetRemoveCondition, "handleTargetRemoveCondition");
function handleSelfRemoveEffect(mm, rule) {
  deleteEffectFromActor(mm.mainActor, rule.value);
}
__name(handleSelfRemoveEffect, "handleSelfRemoveEffect");
function handleTargetRemoveEffect(mm, rule) {
  deleteEffectFromActor(mm.targetActor, rule.value);
}
__name(handleTargetRemoveEffect, "handleTargetRemoveEffect");
function handleSelfAddCondition(mm, rule) {
  addConditionForActor(mm.mainActor, rule.value, mm.messageId);
}
__name(handleSelfAddCondition, "handleSelfAddCondition");
function handleTargetAddCondition(mm, rule) {
  addConditionForActor(mm.targetActor, rule.value, mm.messageId);
}
__name(handleTargetAddCondition, "handleTargetAddCondition");
async function handleRunMacro(mm, rule) {
  executeMacro((await fromUuid(rule.value))?.toObject());
}
__name(handleRunMacro, "handleRunMacro");
function handleSelfDamage(mm, rule) {
  rollDamage(mm.mainActor, mm.mainToken, rule.value);
}
__name(handleSelfDamage, "handleSelfDamage");
function handleTargetDamage(mm, rule) {
  rollDamage(mm.targetActor, mm.targetToken, rule.value);
}
__name(handleTargetDamage, "handleTargetDamage");
function handleIncreaseConditionByStep(mm, rule) {
  increaseConditionByStepForActor(mm.mainActor, rule.value);
}
__name(handleIncreaseConditionByStep, "handleIncreaseConditionByStep");
function handleIncreaseTargetConditionByStep(mm, rule) {
  increaseConditionByStepForActor(mm.targetActor, rule.value);
}
__name(handleIncreaseTargetConditionByStep, "handleIncreaseTargetConditionByStep");
function handleSelfDecreaseCondition(mm, rule) {
  decreaseConditionByStepForActor(mm.mainActor, rule.value);
}
__name(handleSelfDecreaseCondition, "handleSelfDecreaseCondition");
function handleSelfAddPersistentDamage(mm, rule) {
  handleApplyActorPersistentDamage(mm.mainActor, mm.item, rule.value, mm.messageId);
}
__name(handleSelfAddPersistentDamage, "handleSelfAddPersistentDamage");
function handleTargetAddPersistentDamage(mm, rule) {
  handleApplyActorPersistentDamage(mm.targetActor, mm.item, rule.value, mm.messageId);
}
__name(handleTargetAddPersistentDamage, "handleTargetAddPersistentDamage");
async function handleOriginEffect(mm, rule) {
  const obj = await createItemObject(rule, mm);
  return addItemToActor(mm.item?.actor, obj);
}
__name(handleOriginEffect, "handleOriginEffect");
function handleApplyActorPersistentDamage(actor, item2, ruleValue, messageId) {
  let split = ruleValue.split(" ");
  if (split.length != 3) {
    return;
  }
  let formula = parseFormula(split[1], actor, item2);
  let damageType = split[2];
  let dc = Number(split[0]);
  if (!formula || !damageType || !dc) {
    return;
  }
  const condition = game.pf2e.ConditionManager.getCondition("persistent-damage").toObject();
  condition.system.persistent = {
    formula,
    damageType,
    dc,
    criticalHit: false
  };
  addItemToActor(actor, condition, messageId);
}
__name(handleApplyActorPersistentDamage, "handleApplyActorPersistentDamage");
async function handlePartyEffect(mm, rule) {
  const members = [...mm.mainActor?.parties.map((p) => p.members) || []].flat();
  const obj = await createItemObject(rule, mm);
  for (const m of members) {
    addItemToActor(m, obj);
  }
}
__name(handlePartyEffect, "handlePartyEffect");
function handleTurnOnOption(mm, rule) {
  if (!mm.mainActor?.rollOptions.all[rule.value]) {
    mm.mainActor?.toggleRollOption("all", rule.value);
  }
}
__name(handleTurnOnOption, "handleTurnOnOption");
function handleTurnOffOption(mm, rule) {
  if (mm.mainActor?.rollOptions.all[rule.value]) {
    mm.mainActor?.toggleRollOption("all", rule.value);
  }
}
__name(handleTurnOffOption, "handleTurnOffOption");
function handleTargetAllyWithinRange(mm, rule) {
  if (!mm.mainToken) {
    return;
  }
  handleOnlyAllyWithinRange(mm, rule);
  handleSelfEffect(mm, rule);
}
__name(handleTargetAllyWithinRange, "handleTargetAllyWithinRange");
async function handleOnlyAllyWithinRange(mm, rule) {
  if (!mm.mainToken) {
    return;
  }
  const obj = await createItemObject(rule, mm);
  const targets2 = allyInRadius(mm.mainToken, mm.mainActor, rule.range);
  for (const a2 of targets2) {
    addItemToActor(a2, obj);
  }
}
__name(handleOnlyAllyWithinRange, "handleOnlyAllyWithinRange");
function allyInRadius(mainToken, mainActor, range) {
  return mainToken.scene.tokens.filter((t7) => t7.actor && mainActor.isAllyOf(t7.actor)).filter((t7) => distanceIsCorrect(mainToken, t7, range)).filter((t7) => !CONFIG.Canvas.polygonBackends.move.testCollision(t7.center, mainToken.center, { type: "move", mode: "any" })).map((t7) => t7.actor).filter((a2) => !!a2);
}
__name(allyInRadius, "allyInRadius");
function handleDecreaseBadgeEffect(mm, rule) {
  decreaseBadgeEffect(mm.mainActor, rule.value);
}
__name(handleDecreaseBadgeEffect, "handleDecreaseBadgeEffect");
function handleIncreaseBadgeEffect(mm, rule) {
  increaseBadgeEffect(mm.mainActor, rule.value);
}
__name(handleIncreaseBadgeEffect, "handleIncreaseBadgeEffect");
function handleTargetDecreaseBadgeEffect(mm, rule) {
  decreaseBadgeEffect(mm.targetActor, rule.value);
}
__name(handleTargetDecreaseBadgeEffect, "handleTargetDecreaseBadgeEffect");
function handleTargetIncreaseBadgeEffect(mm, rule) {
  increaseBadgeEffect(mm.targetActor, rule.value);
}
__name(handleTargetIncreaseBadgeEffect, "handleTargetIncreaseBadgeEffect");

// .build/assistant/src/assistant/reroll.ts
function createReroll() {
  return {
    updateCondition: [],
    removeItem: [],
    addItem: [],
    deleteChatMessage: []
  };
}
__name(createReroll, "createReroll");
function mergeRerolls(a2, b) {
  return {
    updateCondition: [...a2.updateCondition, ...b.updateCondition],
    removeItem: [...a2.removeItem, ...b.removeItem],
    addItem: [...a2.addItem, ...b.addItem],
    deleteChatMessage: [...a2.deleteChatMessage, ...b.deleteChatMessage]
  };
}
__name(mergeRerolls, "mergeRerolls");
async function processReroll(reroll) {
  if (reroll === null || reroll === void 0) return;
  for (const data of reroll.updateCondition) {
    const actor = await fromUuid(data.actor);
    if (actor) {
      const condition = actor.itemTypes.condition.find((c) => c.id === data.id);
      if (condition) {
        if ((data.source ?? data.data) !== void 0) {
          await game.mau.effects.updateEmbeddedItem(condition, data.source ?? data.data);
        } else {
          await game.mau.effects.deleteEmbeddedItem(condition);
        }
      } else if ((data.source ?? data.data) !== void 0) {
        await game.mau.effects.createEmbeddedItem(actor, data.source ?? data.data);
      }
    }
  }
  for (const data of reroll.removeItem) {
    const item2 = await fromUuid(data.item);
    if (item2) {
      await game.mau.effects.deleteEmbeddedItem(item2);
    }
  }
  for (const data of reroll.addItem) {
    const actor = await fromUuid(data.actor);
    if (actor) {
      await game.mau.effects.createEmbeddedItem(actor, data.item);
    }
  }
  for (const data of reroll.deleteChatMessage) {
    const chatMessage = await fromUuid(data);
    if (chatMessage) {
      await game.mau.effects.deleteChatMessage(chatMessage);
    }
  }
}
__name(processReroll, "processReroll");

// .build/assistant/src/utils/index.ts
var utils_exports = {};
__export(utils_exports, {
  Actor: () => actor_exports,
  Alliance: () => alliance_exports,
  ChatMessage: () => chat_message_exports,
  CompendiumCollection: () => compendium_collection_exports,
  Document: () => document_exports,
  HTML: () => html_exports,
  Item: () => item_exports,
  Notes: () => notes_exports,
  Roll: () => roll_exports,
  RollOptions: () => roll_options_exports,
  Rules: () => rules_exports,
  Scene: () => scene_exports,
  System: () => system_exports,
  Token: () => token_exports,
  User: () => user_exports
});

// .build/assistant/src/utils/actor.ts
var actor_exports = {};
__export(actor_exports, {
  getClassDC: () => getClassDC,
  getEffect: () => getEffect,
  getEffects: () => getEffects,
  getPrimaryUser: () => getPrimaryUser,
  getRollOptions: () => getRollOptions3,
  hasCondition: () => hasCondition,
  hasEffect: () => hasEffect,
  hasEffects: () => hasEffects,
  hasFeat: () => hasFeat,
  hasPersistentDamage: () => hasPersistentDamage
});
function getClassDC(actor) {
  if (actor.isOfType("character")) {
    return !actor.classDC ? void 0 : {
      label: `${actor.classDC.label} DC`,
      value: actor.classDC.dc.value
    };
  }
  if (actor.isOfType("npc")) {
    return actor.attributes.classDC.value;
  }
  return void 0;
}
__name(getClassDC, "getClassDC");
function getPrimaryUser(actor) {
  const activeUsers = game.users.filter((user) => user.active);
  const primaryPlayer = actor.isToken ? null : activeUsers.find((user) => user.character?.id === actor.id);
  if (primaryPlayer) return primaryPlayer;
  const activeUpdaters = activeUsers.filter((user) => actor.canUserModify(user, "update"));
  if (activeUpdaters.length === 1) return activeUpdaters[0];
  return game.users.activeGM;
}
__name(getPrimaryUser, "getPrimaryUser");
function hasCondition(actor, conditionSlug, value) {
  let conditions2 = actor.itemTypes.condition.filter(
    (condition) => condition.slug === conditionSlug && !condition.isLocked && condition.active
  );
  if (value) {
    conditions2 = conditions2.filter((condition) => condition.value ?? 0 >= value);
  }
  return conditions2.length !== 0;
}
__name(hasCondition, "hasCondition");
function hasPersistentDamage(actor, damageType) {
  return actor.conditions.bySlug("persistent-damage", { active: true }).some((value) => value.system.persistent.damageType === damageType);
}
__name(hasPersistentDamage, "hasPersistentDamage");
function hasEffect(actor, slug3, data) {
  let effects = actor.itemTypes.effect.filter((effect3) => !effect3.isExpired && effect3.slug === slug3);
  if (data?.origin) {
    effects = effects.filter((effect3) => effect3.system.context?.origin.actor === data.origin.uuid);
  }
  if (data?.target) {
    effects = effects.filter((effect3) => effect3.system.context?.target?.actor === data.target.uuid);
  }
  if (data?.degreeOfSuccess) {
    effects = effects.filter((effect3) => effect3.system.context?.roll?.degreeOfSuccess === data.degreeOfSuccess);
  }
  return effects.length !== 0;
}
__name(hasEffect, "hasEffect");
function hasEffects(actor, slugs, data) {
  let effects = actor.itemTypes.effect.filter((effect3) => !effect3.isExpired && slugs.includes(effect3.slug ?? ""));
  if (data?.origin) {
    effects = effects.filter((effect3) => effect3.system.context?.origin.actor === data.origin.uuid);
  }
  if (data?.target) {
    effects = effects.filter((effect3) => effect3.system.context?.target?.actor === data.target.uuid);
  }
  if (data?.degreeOfSuccess) {
    effects = effects.filter((effect3) => effect3.system.context?.roll?.degreeOfSuccess === data.degreeOfSuccess);
  }
  return effects.length !== 0;
}
__name(hasEffects, "hasEffects");
function hasFeat(actor, slug3) {
  const feats = actor.itemTypes.feat.filter((feat) => feat.slug === slug3);
  return feats.length !== 0;
}
__name(hasFeat, "hasFeat");
function getEffect(actor, slug3, data) {
  let effects = actor.itemTypes.effect.filter((effect3) => !effect3.isExpired && effect3.slug === slug3);
  if (data?.origin) {
    effects = effects.filter((effect3) => effect3.system.context?.origin.actor === data.origin.uuid);
  }
  if (data?.target) {
    effects = effects.filter((effect3) => effect3.system.context?.target?.actor === data.target.uuid);
  }
  if (data?.degreeOfSuccess) {
    effects = effects.filter((effect3) => effect3.system.context?.roll?.degreeOfSuccess === data.degreeOfSuccess);
  }
  return effects.at(0);
}
__name(getEffect, "getEffect");
function getEffects(actor, slugs, data) {
  let effects = actor.itemTypes.effect.filter((effect3) => !effect3.isExpired && slugs.includes(effect3.slug ?? ""));
  if (data?.origin) {
    effects = effects.filter((effect3) => effect3.system.context?.origin.actor === data.origin.uuid);
  }
  if (data?.target) {
    effects = effects.filter((effect3) => effect3.system.context?.target?.actor === data.target.uuid);
  }
  if (data?.degreeOfSuccess) {
    effects = effects.filter((effect3) => effect3.system.context?.roll?.degreeOfSuccess === data.degreeOfSuccess);
  }
  return effects;
}
__name(getEffects, "getEffects");
function getRollOptions3(actor, prefix) {
  if (prefix === "self") return actor.getRollOptions();
  return actor.getRollOptions().map((value) => {
    if (value.startsWith("self")) return `${prefix}${value.substring(4)}`;
    return `${prefix}:${value}`;
  });
}
__name(getRollOptions3, "getRollOptions");

// .build/assistant/src/utils/alliance.ts
var alliance_exports = {};
__export(alliance_exports, {
  isAllyOf: () => isAllyOf,
  isEnemyOf: () => isEnemyOf
});

// node_modules/remeda/dist/lazyDataLastImpl-DtF3cihj.js
function e(e10, t7, n4) {
  let r2 = /* @__PURE__ */ __name((n5) => e10(n5, ...t7), "r");
  return n4 === void 0 ? r2 : Object.assign(r2, { lazy: n4, lazyArgs: t7 });
}
__name(e, "e");

// node_modules/remeda/dist/purry.js
function t(t7, n4, r2) {
  let i2 = t7.length - n4.length;
  if (i2 === 0) return t7(...n4);
  if (i2 === 1) return e(t7, n4, r2);
  throw Error(`Wrong number of arguments`);
}
__name(t, "t");

// node_modules/remeda/dist/findIndex.js
function t2(...t7) {
  return t(n, t7);
}
__name(t2, "t");
var n = /* @__PURE__ */ __name((e10, t7) => e10.findIndex(t7), "n");

// node_modules/remeda/dist/isDeepEqual.js
function t3(...t7) {
  return t(n2, t7);
}
__name(t3, "t");
function n2(e10, t7) {
  if (e10 === t7 || Object.is(e10, t7)) return true;
  if (typeof e10 != `object` || typeof t7 != `object` || e10 === null || t7 === null || !r(e10, t7)) return false;
  if (Array.isArray(e10)) return i(e10, t7);
  if (e10 instanceof Map) return a(e10, t7);
  if (e10 instanceof Set) return o(e10, t7);
  if (e10 instanceof Date) return e10.getTime() === t7.getTime();
  if (e10 instanceof RegExp) return e10.toString() === t7.toString();
  if (Object.keys(e10).length !== Object.keys(t7).length) return false;
  for (let [r2, i2] of Object.entries(e10)) if (!(r2 in t7) || !n2(i2, t7[r2])) return false;
  return true;
}
__name(n2, "n");
function r(e10, t7) {
  let n4 = Object.getPrototypeOf(e10), r2 = Object.getPrototypeOf(t7);
  return n4 === r2 ? true : n4 === null ? r2 === Object.prototype : n4 === Object.prototype && r2 === null;
}
__name(r, "r");
function i(e10, t7) {
  if (e10.length !== t7.length) return false;
  for (let [r2, i2] of e10.entries()) if (!n2(i2, t7[r2])) return false;
  return true;
}
__name(i, "i");
function a(e10, t7) {
  if (e10.size !== t7.size) return false;
  for (let [r2, i2] of e10.entries()) if (!t7.has(r2) || !n2(i2, t7.get(r2))) return false;
  return true;
}
__name(a, "a");
function o(e10, t7) {
  if (e10.size !== t7.size) return false;
  let r2 = [...t7];
  for (let t8 of e10) {
    let e11 = false;
    for (let [i2, a2] of r2.entries()) if (n2(t8, a2)) {
      e11 = true, r2.splice(i2, 1);
      break;
    }
    if (!e11) return false;
  }
  return true;
}
__name(o, "o");

// node_modules/remeda/dist/isIncludedIn.js
function e2(e10, t7) {
  if (t7 === void 0) {
    let t8 = new Set(e10);
    return (e11) => t8.has(e11);
  }
  return t7.includes(e10);
}
__name(e2, "e");

// node_modules/remeda/dist/isNonNullish.js
function e3(e10) {
  return e10 != null;
}
__name(e3, "e");

// node_modules/remeda/dist/isNullish.js
function e4(e10) {
  return e10 == null;
}
__name(e4, "e");

// node_modules/remeda/dist/isNumber.js
function e5(e10) {
  return typeof e10 == `number` && !Number.isNaN(e10);
}
__name(e5, "e");

// node_modules/remeda/dist/isObjectType.js
function e6(e10) {
  return typeof e10 == `object` && !!e10;
}
__name(e6, "e");

// node_modules/remeda/dist/isPlainObject.js
function e7(e10) {
  if (typeof e10 != `object` || !e10) return false;
  let t7 = Object.getPrototypeOf(e10);
  return t7 === null || t7 === Object.prototype;
}
__name(e7, "e");

// node_modules/remeda/dist/isTruthy.js
function e8(e10) {
  return !!e10;
}
__name(e8, "e");

// node_modules/remeda/dist/join.js
function t4(...t7) {
  return t(n3, t7);
}
__name(t4, "t");
var n3 = /* @__PURE__ */ __name((e10, t7) => e10.join(t7), "n");

// node_modules/remeda/dist/keys.js
function t5(...t7) {
  return t(Object.keys, t7);
}
__name(t5, "t");

// node_modules/remeda/dist/prop.js
function e9(e10, ...n4) {
  return typeof e10 == `string` || typeof e10 == `number` || typeof e10 == `symbol` ? (r2) => t6(r2, e10, ...n4) : t6(e10, ...n4);
}
__name(e9, "e");
function t6(e10, ...t7) {
  let n4 = e10;
  for (let e11 of t7) {
    if (n4 == null) return;
    n4 = n4[e11];
  }
  return n4;
}
__name(t6, "t");

// .build/assistant/src/utils/alliance.ts
function isAllyOf(a2, b) {
  const actorA = a2 instanceof foundry.canvas.placeables.Token ? a2.actor : a2 instanceof TokenDocument ? a2.actor : a2;
  const actorB = b instanceof foundry.canvas.placeables.Token ? b.actor : b instanceof TokenDocument ? b.actor : b;
  return e3(actorA) && e3(actorB) && actorA.isAllyOf(actorB);
}
__name(isAllyOf, "isAllyOf");
function isEnemyOf(a2, b) {
  const actorA = a2 instanceof foundry.canvas.placeables.Token ? a2.actor : a2 instanceof TokenDocument ? a2.actor : a2;
  const actorB = b instanceof foundry.canvas.placeables.Token ? b.actor : b instanceof TokenDocument ? b.actor : b;
  return e3(actorA) && e3(actorB) && actorA.isEnemyOf(actorB);
}
__name(isEnemyOf, "isEnemyOf");

// .build/assistant/src/utils/chat-message.ts
var chat_message_exports = {};
__export(chat_message_exports, {
  isCheckContextChatFlag: () => isCheckContextChatFlag,
  isConsumable: () => isConsumable,
  isDamageDamageContextFlag: () => isDamageDamageContextFlag,
  isFastHealing: () => isFastHealing,
  isShieldBlock: () => isShieldBlock
});
function isConsumable(chatMessage) {
  if (!chatMessage.item?.isOfType("consumable")) return false;
  const itemOriginFlag = chatMessage.flags[game.system.id].origin;
  if (!itemOriginFlag) return false;
  return t3(t5(itemOriginFlag), ["sourceId", "uuid", "type"]);
}
__name(isConsumable, "isConsumable");
function isCheckContextChatFlag(context) {
  return e3(context) && [
    "attack-roll",
    "check",
    "counteract-check",
    "flat-check",
    "initiative",
    "perception-check",
    "saving-throw",
    "skill-check"
  ].includes(context.type);
}
__name(isCheckContextChatFlag, "isCheckContextChatFlag");
function isDamageDamageContextFlag(context) {
  return e3(context) && context.type === "damage-roll";
}
__name(isDamageDamageContextFlag, "isDamageDamageContextFlag");
var FAST_HEALING_REGEX;
function isFastHealing(chatMessage) {
  FAST_HEALING_REGEX ??= [
    new RegExp(
      `<div>${game.i18n.localize("PF2E.Encounter.Broadcast.FastHealing.fast-healing.ReceivedMessage")}</div>`
    ),
    new RegExp(
      `<div>${game.i18n.localize("PF2E.Encounter.Broadcast.FastHealing.regeneration.ReceivedMessage")}</div>`
    )
  ];
  return FAST_HEALING_REGEX.some((value) => value.test(chatMessage.flavor));
}
__name(isFastHealing, "isFastHealing");
var SHIELD_BLOCK_REGEX;
function isShieldBlock(chatMessage) {
  const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const build = (key) => {
    const text = game.i18n.format(key, { actor: "@@A@@", absorbedDamage: "@@B@@", hpDamage: "@@C@@" }).replace("<actor>", '<span class="target-name">').replace("</actor>", "</span>");
    return new RegExp(escapeRe(text).replaceAll("@@A@@", "(.*)").replaceAll("@@B@@", "([0-9]*)").replaceAll("@@C@@", "([0-9]*)"));
  };
  SHIELD_BLOCK_REGEX ??= [build("PF2E.Actor.ApplyDamage.DamagedForNShield"), build("PF2E.Actor.ApplyDamage.ShieldAbsorbsAll")];
  return SHIELD_BLOCK_REGEX.some((value) => value.test(chatMessage.content));
}
__name(isShieldBlock, "isShieldBlock");

// .build/assistant/src/utils/compendium-collection.ts
var compendium_collection_exports = {};
__export(compendium_collection_exports, {
  isCompendiumPack: () => isCompendiumPack
});
var CompendiumCollection = foundry.documents.collections.CompendiumCollection;
function isCompendiumPack(pack, type) {
  return e3(pack) && pack instanceof CompendiumCollection && pack.documentName === type;
}
__name(isCompendiumPack, "isCompendiumPack");

// .build/assistant/src/utils/document.ts
var document_exports = {};
__export(document_exports, {
  isDocumentType: () => isDocumentType
});
var Document2 = foundry.abstract.Document;
function isDocumentType(value, documentName) {
  return e3(value) && value instanceof Document2 && value.documentName === documentName;
}
__name(isDocumentType, "isDocumentType");

// .build/assistant/src/utils/html.ts
var html_exports = {};
__export(html_exports, {
  createHTMLElement: () => createHTMLElement,
  htmlClosest: () => htmlClosest,
  htmlQuery: () => htmlQuery,
  htmlQueryAll: () => htmlQueryAll,
  htmlSelectorFor: () => htmlSelectorFor
});
function createHTMLElement(nodeName, { id, classes = [], dataset = {}, aria = {}, children = [], innerHTML } = {}) {
  const element = document.createElement(nodeName);
  if (id) element.id = id;
  if (classes.length > 0) element.classList.add(...classes);
  for (const [key, value] of Object.entries(dataset)) {
    if (e4(value) || value === false) continue;
    element.dataset[key] = value === true ? "" : String(value);
  }
  for (const [key, value] of Object.entries(aria)) {
    if (e4(value) || value === false) continue;
    element.setAttribute(`aria-${key}`, value);
  }
  if (innerHTML) {
    element.innerHTML = innerHTML;
  } else {
    for (const child of children) {
      const childElement = child instanceof HTMLElement ? child : new Text(child);
      element.appendChild(childElement);
    }
  }
  return element;
}
__name(createHTMLElement, "createHTMLElement");
function htmlQuery(parent, selectors) {
  if (!(parent instanceof Element || parent instanceof Document)) return null;
  return parent.querySelector(selectors);
}
__name(htmlQuery, "htmlQuery");
function htmlQueryAll(parent, selectors) {
  if (!(parent instanceof Element || parent instanceof Document)) return [];
  return Array.from(parent.querySelectorAll(selectors));
}
__name(htmlQueryAll, "htmlQueryAll");
function htmlClosest(child, selectors) {
  if (!(child instanceof Element)) return null;
  return child.closest(selectors);
}
__name(htmlClosest, "htmlClosest");
function htmlSelectorFor(element) {
  const nodeName = element.nodeName.toLowerCase();
  const classes = element.className.split(" ").filter(e8);
  const classesString = classes.length > 0 ? `.${classes.join(".")}` : "";
  const datasetEntries = Object.entries(element.dataset).map(([k, v]) => [
    k.replace(/([A-Z])/g, "-$1").toLowerCase(),
    v
  ]);
  const datasetString = datasetEntries.map(([k, v]) => `[data-${k}="${v}"]`).join("");
  return `${nodeName}${classesString}${datasetString}`;
}
__name(htmlSelectorFor, "htmlSelectorFor");

// .build/assistant/src/utils/item.ts
var item_exports = {};
__export(item_exports, {
  isWeapon: () => isWeapon
});
function isWeapon(value) {
  return isDocumentType(value, "Item") && e3(value.parent) && value.isOfType("action", "weapon", "melee");
}
__name(isWeapon, "isWeapon");

// .build/assistant/src/utils/notes.ts
var notes_exports = {};
__export(notes_exports, {
  notesToHTML: () => notesToHTML
});
function notesToHTML(notes) {
  function toHTML({
    title,
    text,
    visibility
  }) {
    const element = createHTMLElement("li", {
      classes: ["roll-note"],
      dataset: {
        visibility
      },
      innerHTML: game.i18n.localize(text)
    });
    if (element.childNodes.length === 1 && element.firstChild instanceof HTMLElement) {
      element.innerHTML = element.firstChild.innerHTML;
    }
    if (title) {
      const strong = createHTMLElement("strong", { innerHTML: game.i18n.localize(title) });
      element.prepend(strong, " ");
    }
    return element;
  }
  __name(toHTML, "toHTML");
  if (notes.length === 0) return void 0;
  return createHTMLElement("ul", {
    classes: ["notes"],
    children: [...notes.flatMap((note) => ["\n", toHTML(note), "\n"])]
  }).outerHTML;
}
__name(notesToHTML, "notesToHTML");

// .build/assistant/src/utils/roll-options.ts
var roll_options_exports = {};
__export(roll_options_exports, {
  getOriginRollOptions: () => getOriginRollOptions
});
function getOriginRollOptions(actor, item2) {
  const rollOptions = [];
  if (actor) {
    rollOptions.push(...actor.getSelfRollOptions("origin"));
  }
  if (item2) {
    rollOptions.push(...item2.getRollOptions("origin:item"));
  }
  return rollOptions.filter(e8).sort();
}
__name(getOriginRollOptions, "getOriginRollOptions");

// .build/assistant/src/utils/roll.ts
var roll_exports = {};
__export(roll_exports, {
  convertDamageDiceFaces: () => convertDamageDiceFaces,
  convertDamageDieSize: () => convertDamageDieSize,
  extractBaseDamage: () => extractBaseDamage,
  extractDamage: () => extractDamage,
  generateMap: () => generateMap,
  getCheckRollClass: () => getCheckRollClass,
  getDamageInstanceClass: () => getDamageInstanceClass,
  getDamageRollClass: () => getDamageRollClass,
  getRolledDice: () => getRolledDice,
  isBaseDamageData: () => isBaseDamageData,
  isCheckRoll: () => isCheckRoll,
  isDamageDicePF2e: () => isDamageDicePF2e,
  isDamageInstance: () => isDamageInstance,
  isDamageRoll: () => isDamageRoll,
  isRolledCheckRoll: () => isRolledCheckRoll,
  isRolledDamageInstance: () => isRolledDamageInstance,
  isRolledDamageRoll: () => isRolledDamageRoll,
  isWeaponDamage: () => isWeaponDamage
});
var _cached = {};
function getCheckRollClass() {
  return _cached.checkRoll ??= CONFIG.Dice.rolls.find((value) => value.name === "CheckRoll");
}
__name(getCheckRollClass, "getCheckRollClass");
function getDamageRollClass() {
  return _cached.damageRoll ??= CONFIG.Dice.rolls.find((value) => value.name === "DamageRoll");
}
__name(getDamageRollClass, "getDamageRollClass");
function getDamageInstanceClass() {
  return _cached.damageInstance ??= CONFIG.Dice.rolls.find(
    (value) => value.name === "DamageInstance"
  );
}
__name(getDamageInstanceClass, "getDamageInstanceClass");
function isDamageRoll(value) {
  return e3(value) && value instanceof getDamageRollClass();
}
__name(isDamageRoll, "isDamageRoll");
function isRolledDamageRoll(value) {
  return isDamageRoll(value) && value._evaluated === true;
}
__name(isRolledDamageRoll, "isRolledDamageRoll");
function isDamageInstance(value) {
  return e3(value) && value instanceof getDamageRollClass();
}
__name(isDamageInstance, "isDamageInstance");
function isRolledDamageInstance(value) {
  return isDamageInstance(value) && value._evaluated === true;
}
__name(isRolledDamageInstance, "isRolledDamageInstance");
function isCheckRoll(value) {
  return e3(value) && value instanceof getCheckRollClass();
}
__name(isCheckRoll, "isCheckRoll");
function isRolledCheckRoll(Value) {
  return isCheckRoll(Value) && Value._evaluated === true;
}
__name(isRolledCheckRoll, "isRolledCheckRoll");
function convertDamageDieSize(dieSize) {
  if (!dieSize) return void 0;
  switch (dieSize) {
    case "d4":
      return 4;
    case "d6":
      return 6;
    case "d8":
      return 8;
    case "d10":
      return 10;
    case "d12":
      return 12;
  }
}
__name(convertDamageDieSize, "convertDamageDieSize");
function convertDamageDiceFaces(diceFaces) {
  if (!diceFaces) return void 0;
  switch (diceFaces) {
    case 4:
      return "d4";
    case 6:
      return "d6";
    case 8:
      return "d8";
    case 10:
      return "d10";
    case 12:
      return "d12";
  }
}
__name(convertDamageDiceFaces, "convertDamageDiceFaces");
function isWeaponDamage(damageTemplate) {
  if (!damageTemplate) return false;
  return e9(damageTemplate, "damage", "base") !== void 0;
}
__name(isWeaponDamage, "isWeaponDamage");
function isBaseDamageData(data) {
  if (!e7(data)) return false;
  return e2(e9(data, "damageType"), Object.keys(CONFIG.PF2E.damageTypes));
}
__name(isBaseDamageData, "isBaseDamageData");
function isDamageDicePF2e(data) {
  if (!e6(data)) return false;
  return data.constructor.name === "DamageDicePF2e";
}
__name(isDamageDicePF2e, "isDamageDicePF2e");
function generateMap(roll, damageData) {
  if (!isWeaponDamage(roll.options.damage)) return void 0;
  if (isBaseDamageData(damageData)) {
    const map = {
      dieSize: damageData.dieSize,
      dieFaces: convertDamageDieSize(damageData.dieSize),
      damageType: damageData.damageType,
      data: []
    };
    roll.options.damage.damage.base.filter((value) => value.damageType === map.damageType && value.dieSize === map.dieSize).forEach((value) => map.data.push({ slug: "base", diceNumber: value.diceNumber ?? 0 }));
    roll.options.damage.damage.dice.filter((value) => value.damageType === map.damageType && value.dieSize === map.dieSize).forEach((value) => map.data.push({ slug: value.slug, diceNumber: value.diceNumber }));
    if (roll.options.critRule === "double-dice" && roll.options.degreeOfSuccess === 3) {
      map.data.forEach((value) => value.diceNumber *= 2);
    }
    return map;
  }
  if (isDamageDicePF2e(damageData)) {
    const map = {
      dieSize: damageData.dieSize,
      dieFaces: damageData.faces,
      damageType: damageData.damageType,
      data: []
    };
    roll.options.damage.damage.base.filter((value) => value.damageType === map.damageType && value.dieSize === map.dieSize).forEach((value) => map.data.push({ slug: "base", diceNumber: value.diceNumber ?? 0 }));
    roll.options.damage.damage.dice.filter((value) => value.damageType === map.damageType && value.dieSize === map.dieSize).forEach((value) => map.data.push({ slug: value.slug, diceNumber: value.diceNumber }));
    if (roll.options.critRule === "double-dice" && roll.options.degreeOfSuccess === 3) {
      map.data.forEach((value) => value.diceNumber *= 2);
    }
    return map;
  }
  return void 0;
}
__name(generateMap, "generateMap");
function getRolledDice(roll, map, slug3) {
  const instance = roll.instances.find((value) => value.type === map.damageType && value.persistent === false);
  if (!instance) return [];
  const rolledDice = instance.dice.find((value) => value.faces === map.dieFaces);
  if (!rolledDice) return [];
  const mapIndex = t2(map.data, (value) => value.slug === slug3);
  let startIndex = 0;
  for (let index = 0; index < mapIndex; index++) {
    startIndex += map.data[index].diceNumber;
  }
  const endIndex = startIndex + map.data[mapIndex].diceNumber;
  return rolledDice.results.filter((value) => value.active === true).slice(startIndex, endIndex);
}
__name(getRolledDice, "getRolledDice");
function extractDamage(roll, slug3, applyCritical) {
  if (!isWeaponDamage(roll.options.damage)) return;
  if (!roll.options.critRule) return;
  const isCritical = roll.options.degreeOfSuccess === 3;
  const critRule = roll.options.critRule;
  const dice = roll.options.damage.damage.dice.find((dice2) => dice2.slug === slug3);
  if (dice === void 0) return;
  const map = generateMap(roll, dice);
  if (!map) return;
  const rolledDice = getRolledDice(roll, map, slug3);
  let rolledValue = isCritical && !applyCritical && critRule === "double-dice" ? rolledDice.slice(0, rolledDice.length / 2).reduce((previousValue, currentValue) => previousValue + currentValue.result, 0) : rolledDice.reduce((previousValue, currentValue) => previousValue + currentValue.result, 0);
  if (isCritical && applyCritical && critRule === "double-damage") {
    rolledValue *= 2;
  }
  return `{${rolledValue}[${dice.damageType}]}`;
}
__name(extractDamage, "extractDamage");
function extractBaseDamage(roll, applyCritical) {
  if (!isWeaponDamage(roll.options.damage)) return;
  if (!roll.options.critRule) return;
  const isCritical = roll.options.degreeOfSuccess === 3;
  const critRule = roll.options.critRule;
  const baseDamageData = roll.options.damage.damage.base.find((value) => value.category === null);
  if (!baseDamageData) return;
  const map = generateMap(roll, baseDamageData);
  if (!map) return;
  const rolledDice = getRolledDice(roll, map, "base");
  let rolledValue = isCritical && !applyCritical && critRule === "double-dice" ? rolledDice.slice(0, rolledDice.length / 2).reduce((previousValue, currentValue) => previousValue + currentValue.result, 0) : rolledDice.reduce((previousValue, currentValue) => previousValue + currentValue.result, 0);
  if (isCritical && applyCritical && critRule === "double-damage") {
    rolledValue *= 2;
  }
  return `{${rolledValue}[${[baseDamageData.damageType, ...baseDamageData.materials ?? []].join(",")}]}`;
}
__name(extractBaseDamage, "extractBaseDamage");

// .build/assistant/src/utils/rules.ts
var rules_exports = {};
__export(rules_exports, {
  getChoiceSetSelect: () => getChoiceSetSelect,
  setChoiceSet: () => setChoiceSet,
  setTokenMark: () => setTokenMark
});

// node_modules/zod/v4/core/core.js
var _a;
// @__NO_SIDE_EFFECTS__
function $constructor(name, initializer3, params) {
  function init(inst, def) {
    if (!inst._zod) {
      Object.defineProperty(inst, "_zod", {
        value: {
          def,
          constr: _,
          traits: /* @__PURE__ */ new Set()
        },
        enumerable: false
      });
    }
    if (inst._zod.traits.has(name)) {
      return;
    }
    inst._zod.traits.add(name);
    initializer3(inst, def);
    const proto = _.prototype;
    const keys = Object.keys(proto);
    for (let i2 = 0; i2 < keys.length; i2++) {
      const k = keys[i2];
      if (!(k in inst)) {
        inst[k] = proto[k].bind(inst);
      }
    }
  }
  __name(init, "init");
  const Parent = params?.Parent ?? Object;
  class Definition extends Parent {
    static {
      __name(this, "Definition");
    }
  }
  Object.defineProperty(Definition, "name", { value: name });
  function _(def) {
    var _a3;
    const inst = params?.Parent ? new Definition() : this;
    init(inst, def);
    (_a3 = inst._zod).deferred ?? (_a3.deferred = []);
    for (const fn of inst._zod.deferred) {
      fn();
    }
    return inst;
  }
  __name(_, "_");
  Object.defineProperty(_, "init", { value: init });
  Object.defineProperty(_, Symbol.hasInstance, {
    value: /* @__PURE__ */ __name((inst) => {
      if (params?.Parent && inst instanceof params.Parent)
        return true;
      return inst?._zod?.traits?.has(name);
    }, "value")
  });
  Object.defineProperty(_, "name", { value: name });
  return _;
}
__name($constructor, "$constructor");
var $brand = Symbol("zod_brand");
var $ZodAsyncError = class extends Error {
  static {
    __name(this, "$ZodAsyncError");
  }
  constructor() {
    super(`Encountered Promise during synchronous parse. Use .parseAsync() instead.`);
  }
};
var $ZodEncodeError = class extends Error {
  static {
    __name(this, "$ZodEncodeError");
  }
  constructor(name) {
    super(`Encountered unidirectional transform during encode: ${name}`);
    this.name = "ZodEncodeError";
  }
};
(_a = globalThis).__zod_globalConfig ?? (_a.__zod_globalConfig = {});
var globalConfig = globalThis.__zod_globalConfig;
function config(newConfig) {
  if (newConfig)
    Object.assign(globalConfig, newConfig);
  return globalConfig;
}
__name(config, "config");

// node_modules/zod/v4/core/util.js
var util_exports = {};
__export(util_exports, {
  BIGINT_FORMAT_RANGES: () => BIGINT_FORMAT_RANGES,
  Class: () => Class,
  NUMBER_FORMAT_RANGES: () => NUMBER_FORMAT_RANGES,
  aborted: () => aborted,
  allowsEval: () => allowsEval,
  assert: () => assert,
  assertEqual: () => assertEqual,
  assertIs: () => assertIs,
  assertNever: () => assertNever,
  assertNotEqual: () => assertNotEqual,
  assignProp: () => assignProp,
  base64ToUint8Array: () => base64ToUint8Array,
  base64urlToUint8Array: () => base64urlToUint8Array,
  cached: () => cached,
  captureStackTrace: () => captureStackTrace,
  cleanEnum: () => cleanEnum,
  cleanRegex: () => cleanRegex,
  clone: () => clone,
  cloneDef: () => cloneDef,
  createTransparentProxy: () => createTransparentProxy,
  defineLazy: () => defineLazy,
  esc: () => esc,
  escapeRegex: () => escapeRegex,
  explicitlyAborted: () => explicitlyAborted,
  extend: () => extend,
  finalizeIssue: () => finalizeIssue,
  floatSafeRemainder: () => floatSafeRemainder,
  getElementAtPath: () => getElementAtPath,
  getEnumValues: () => getEnumValues,
  getLengthableOrigin: () => getLengthableOrigin,
  getParsedType: () => getParsedType,
  getSizableOrigin: () => getSizableOrigin,
  hexToUint8Array: () => hexToUint8Array,
  isObject: () => isObject,
  isPlainObject: () => isPlainObject,
  issue: () => issue,
  joinValues: () => joinValues,
  jsonStringifyReplacer: () => jsonStringifyReplacer,
  merge: () => merge,
  mergeDefs: () => mergeDefs,
  normalizeParams: () => normalizeParams,
  nullish: () => nullish,
  numKeys: () => numKeys,
  objectClone: () => objectClone,
  omit: () => omit,
  optionalKeys: () => optionalKeys,
  parsedType: () => parsedType,
  partial: () => partial,
  pick: () => pick,
  prefixIssues: () => prefixIssues,
  primitiveTypes: () => primitiveTypes,
  promiseAllObject: () => promiseAllObject,
  propertyKeyTypes: () => propertyKeyTypes,
  randomString: () => randomString,
  required: () => required,
  safeExtend: () => safeExtend,
  shallowClone: () => shallowClone,
  slugify: () => slugify,
  stringifyPrimitive: () => stringifyPrimitive,
  uint8ArrayToBase64: () => uint8ArrayToBase64,
  uint8ArrayToBase64url: () => uint8ArrayToBase64url,
  uint8ArrayToHex: () => uint8ArrayToHex,
  unwrapMessage: () => unwrapMessage
});
function assertEqual(val) {
  return val;
}
__name(assertEqual, "assertEqual");
function assertNotEqual(val) {
  return val;
}
__name(assertNotEqual, "assertNotEqual");
function assertIs(_arg) {
}
__name(assertIs, "assertIs");
function assertNever(_x) {
  throw new Error("Unexpected value in exhaustive check");
}
__name(assertNever, "assertNever");
function assert(_) {
}
__name(assert, "assert");
function getEnumValues(entries) {
  const numericValues = Object.values(entries).filter((v) => typeof v === "number");
  const values = Object.entries(entries).filter(([k, _]) => numericValues.indexOf(+k) === -1).map(([_, v]) => v);
  return values;
}
__name(getEnumValues, "getEnumValues");
function joinValues(array2, separator = "|") {
  return array2.map((val) => stringifyPrimitive(val)).join(separator);
}
__name(joinValues, "joinValues");
function jsonStringifyReplacer(_, value) {
  if (typeof value === "bigint")
    return value.toString();
  return value;
}
__name(jsonStringifyReplacer, "jsonStringifyReplacer");
function cached(getter) {
  const set = false;
  return {
    get value() {
      if (!set) {
        const value = getter();
        Object.defineProperty(this, "value", { value });
        return value;
      }
      throw new Error("cached value already set");
    }
  };
}
__name(cached, "cached");
function nullish(input) {
  return input === null || input === void 0;
}
__name(nullish, "nullish");
function cleanRegex(source2) {
  const start = source2.startsWith("^") ? 1 : 0;
  const end = source2.endsWith("$") ? source2.length - 1 : source2.length;
  return source2.slice(start, end);
}
__name(cleanRegex, "cleanRegex");
function floatSafeRemainder(val, step) {
  const ratio = val / step;
  const roundedRatio = Math.round(ratio);
  const tolerance = Number.EPSILON * Math.max(Math.abs(ratio), 1);
  if (Math.abs(ratio - roundedRatio) < tolerance)
    return 0;
  return ratio - roundedRatio;
}
__name(floatSafeRemainder, "floatSafeRemainder");
var EVALUATING = /* @__PURE__ */ Symbol("evaluating");
function defineLazy(object2, key, getter) {
  let value = void 0;
  Object.defineProperty(object2, key, {
    get() {
      if (value === EVALUATING) {
        return void 0;
      }
      if (value === void 0) {
        value = EVALUATING;
        value = getter();
      }
      return value;
    },
    set(v) {
      Object.defineProperty(object2, key, {
        value: v
        // configurable: true,
      });
    },
    configurable: true
  });
}
__name(defineLazy, "defineLazy");
function objectClone(obj) {
  return Object.create(Object.getPrototypeOf(obj), Object.getOwnPropertyDescriptors(obj));
}
__name(objectClone, "objectClone");
function assignProp(target, prop, value) {
  Object.defineProperty(target, prop, {
    value,
    writable: true,
    enumerable: true,
    configurable: true
  });
}
__name(assignProp, "assignProp");
function mergeDefs(...defs) {
  const mergedDescriptors = {};
  for (const def of defs) {
    const descriptors = Object.getOwnPropertyDescriptors(def);
    Object.assign(mergedDescriptors, descriptors);
  }
  return Object.defineProperties({}, mergedDescriptors);
}
__name(mergeDefs, "mergeDefs");
function cloneDef(schema) {
  return mergeDefs(schema._zod.def);
}
__name(cloneDef, "cloneDef");
function getElementAtPath(obj, path42) {
  if (!path42)
    return obj;
  return path42.reduce((acc, key) => acc?.[key], obj);
}
__name(getElementAtPath, "getElementAtPath");
function promiseAllObject(promisesObj) {
  const keys = Object.keys(promisesObj);
  const promises = keys.map((key) => promisesObj[key]);
  return Promise.all(promises).then((results) => {
    const resolvedObj = {};
    for (let i2 = 0; i2 < keys.length; i2++) {
      resolvedObj[keys[i2]] = results[i2];
    }
    return resolvedObj;
  });
}
__name(promiseAllObject, "promiseAllObject");
function randomString(length = 10) {
  const chars = "abcdefghijklmnopqrstuvwxyz";
  let str = "";
  for (let i2 = 0; i2 < length; i2++) {
    str += chars[Math.floor(Math.random() * chars.length)];
  }
  return str;
}
__name(randomString, "randomString");
function esc(str) {
  return JSON.stringify(str);
}
__name(esc, "esc");
function slugify(input) {
  return input.toLowerCase().trim().replace(/[^\w\s-]/g, "").replace(/[\s_-]+/g, "-").replace(/^-+|-+$/g, "");
}
__name(slugify, "slugify");
var captureStackTrace = "captureStackTrace" in Error ? Error.captureStackTrace : (..._args) => {
};
function isObject(data) {
  return typeof data === "object" && data !== null && !Array.isArray(data);
}
__name(isObject, "isObject");
var allowsEval = /* @__PURE__ */ cached(() => {
  if (globalConfig.jitless) {
    return false;
  }
  if (typeof navigator !== "undefined" && navigator?.userAgent?.includes("Cloudflare")) {
    return false;
  }
  try {
    const F = Function;
    new F("");
    return true;
  } catch (_) {
    return false;
  }
});
function isPlainObject(o2) {
  if (isObject(o2) === false)
    return false;
  const ctor = o2.constructor;
  if (ctor === void 0)
    return true;
  if (typeof ctor !== "function")
    return true;
  const prot = ctor.prototype;
  if (isObject(prot) === false)
    return false;
  if (Object.prototype.hasOwnProperty.call(prot, "isPrototypeOf") === false) {
    return false;
  }
  return true;
}
__name(isPlainObject, "isPlainObject");
function shallowClone(o2) {
  if (isPlainObject(o2))
    return { ...o2 };
  if (Array.isArray(o2))
    return [...o2];
  if (o2 instanceof Map)
    return new Map(o2);
  if (o2 instanceof Set)
    return new Set(o2);
  return o2;
}
__name(shallowClone, "shallowClone");
function numKeys(data) {
  let keyCount = 0;
  for (const key in data) {
    if (Object.prototype.hasOwnProperty.call(data, key)) {
      keyCount++;
    }
  }
  return keyCount;
}
__name(numKeys, "numKeys");
var getParsedType = /* @__PURE__ */ __name((data) => {
  const t7 = typeof data;
  switch (t7) {
    case "undefined":
      return "undefined";
    case "string":
      return "string";
    case "number":
      return Number.isNaN(data) ? "nan" : "number";
    case "boolean":
      return "boolean";
    case "function":
      return "function";
    case "bigint":
      return "bigint";
    case "symbol":
      return "symbol";
    case "object":
      if (Array.isArray(data)) {
        return "array";
      }
      if (data === null) {
        return "null";
      }
      if (data.then && typeof data.then === "function" && data.catch && typeof data.catch === "function") {
        return "promise";
      }
      if (typeof Map !== "undefined" && data instanceof Map) {
        return "map";
      }
      if (typeof Set !== "undefined" && data instanceof Set) {
        return "set";
      }
      if (typeof Date !== "undefined" && data instanceof Date) {
        return "date";
      }
      if (typeof File !== "undefined" && data instanceof File) {
        return "file";
      }
      return "object";
    default:
      throw new Error(`Unknown data type: ${t7}`);
  }
}, "getParsedType");
var propertyKeyTypes = /* @__PURE__ */ new Set(["string", "number", "symbol"]);
var primitiveTypes = /* @__PURE__ */ new Set([
  "string",
  "number",
  "bigint",
  "boolean",
  "symbol",
  "undefined"
]);
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
__name(escapeRegex, "escapeRegex");
function clone(inst, def, params) {
  const cl = new inst._zod.constr(def ?? inst._zod.def);
  if (!def || params?.parent)
    cl._zod.parent = inst;
  return cl;
}
__name(clone, "clone");
function normalizeParams(_params) {
  const params = _params;
  if (!params)
    return {};
  if (typeof params === "string")
    return { error: /* @__PURE__ */ __name(() => params, "error") };
  if (params?.message !== void 0) {
    if (params?.error !== void 0)
      throw new Error("Cannot specify both `message` and `error` params");
    params.error = params.message;
  }
  delete params.message;
  if (typeof params.error === "string")
    return { ...params, error: /* @__PURE__ */ __name(() => params.error, "error") };
  return params;
}
__name(normalizeParams, "normalizeParams");
function createTransparentProxy(getter) {
  let target;
  return new Proxy({}, {
    get(_, prop, receiver) {
      target ?? (target = getter());
      return Reflect.get(target, prop, receiver);
    },
    set(_, prop, value, receiver) {
      target ?? (target = getter());
      return Reflect.set(target, prop, value, receiver);
    },
    has(_, prop) {
      target ?? (target = getter());
      return Reflect.has(target, prop);
    },
    deleteProperty(_, prop) {
      target ?? (target = getter());
      return Reflect.deleteProperty(target, prop);
    },
    ownKeys(_) {
      target ?? (target = getter());
      return Reflect.ownKeys(target);
    },
    getOwnPropertyDescriptor(_, prop) {
      target ?? (target = getter());
      return Reflect.getOwnPropertyDescriptor(target, prop);
    },
    defineProperty(_, prop, descriptor) {
      target ?? (target = getter());
      return Reflect.defineProperty(target, prop, descriptor);
    }
  });
}
__name(createTransparentProxy, "createTransparentProxy");
function stringifyPrimitive(value) {
  if (typeof value === "bigint")
    return value.toString() + "n";
  if (typeof value === "string")
    return `"${value}"`;
  return `${value}`;
}
__name(stringifyPrimitive, "stringifyPrimitive");
function optionalKeys(shape) {
  return Object.keys(shape).filter((k) => {
    return shape[k]._zod.optin === "optional" && shape[k]._zod.optout === "optional";
  });
}
__name(optionalKeys, "optionalKeys");
var NUMBER_FORMAT_RANGES = {
  safeint: [Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
  int32: [-2147483648, 2147483647],
  uint32: [0, 4294967295],
  float32: [-34028234663852886e22, 34028234663852886e22],
  float64: [-Number.MAX_VALUE, Number.MAX_VALUE]
};
var BIGINT_FORMAT_RANGES = {
  int64: [/* @__PURE__ */ BigInt("-9223372036854775808"), /* @__PURE__ */ BigInt("9223372036854775807")],
  uint64: [/* @__PURE__ */ BigInt(0), /* @__PURE__ */ BigInt("18446744073709551615")]
};
function pick(schema, mask) {
  const currDef = schema._zod.def;
  const checks = currDef.checks;
  const hasChecks = checks && checks.length > 0;
  if (hasChecks) {
    throw new Error(".pick() cannot be used on object schemas containing refinements");
  }
  const def = mergeDefs(schema._zod.def, {
    get shape() {
      const newShape = {};
      for (const key in mask) {
        if (!(key in currDef.shape)) {
          throw new Error(`Unrecognized key: "${key}"`);
        }
        if (!mask[key])
          continue;
        newShape[key] = currDef.shape[key];
      }
      assignProp(this, "shape", newShape);
      return newShape;
    },
    checks: []
  });
  return clone(schema, def);
}
__name(pick, "pick");
function omit(schema, mask) {
  const currDef = schema._zod.def;
  const checks = currDef.checks;
  const hasChecks = checks && checks.length > 0;
  if (hasChecks) {
    throw new Error(".omit() cannot be used on object schemas containing refinements");
  }
  const def = mergeDefs(schema._zod.def, {
    get shape() {
      const newShape = { ...schema._zod.def.shape };
      for (const key in mask) {
        if (!(key in currDef.shape)) {
          throw new Error(`Unrecognized key: "${key}"`);
        }
        if (!mask[key])
          continue;
        delete newShape[key];
      }
      assignProp(this, "shape", newShape);
      return newShape;
    },
    checks: []
  });
  return clone(schema, def);
}
__name(omit, "omit");
function extend(schema, shape) {
  if (!isPlainObject(shape)) {
    throw new Error("Invalid input to extend: expected a plain object");
  }
  const checks = schema._zod.def.checks;
  const hasChecks = checks && checks.length > 0;
  if (hasChecks) {
    const existingShape = schema._zod.def.shape;
    for (const key in shape) {
      if (Object.getOwnPropertyDescriptor(existingShape, key) !== void 0) {
        throw new Error("Cannot overwrite keys on object schemas containing refinements. Use `.safeExtend()` instead.");
      }
    }
  }
  const def = mergeDefs(schema._zod.def, {
    get shape() {
      const _shape = { ...schema._zod.def.shape, ...shape };
      assignProp(this, "shape", _shape);
      return _shape;
    }
  });
  return clone(schema, def);
}
__name(extend, "extend");
function safeExtend(schema, shape) {
  if (!isPlainObject(shape)) {
    throw new Error("Invalid input to safeExtend: expected a plain object");
  }
  const def = mergeDefs(schema._zod.def, {
    get shape() {
      const _shape = { ...schema._zod.def.shape, ...shape };
      assignProp(this, "shape", _shape);
      return _shape;
    }
  });
  return clone(schema, def);
}
__name(safeExtend, "safeExtend");
function merge(a2, b) {
  if (a2._zod.def.checks?.length) {
    throw new Error(".merge() cannot be used on object schemas containing refinements. Use .safeExtend() instead.");
  }
  const def = mergeDefs(a2._zod.def, {
    get shape() {
      const _shape = { ...a2._zod.def.shape, ...b._zod.def.shape };
      assignProp(this, "shape", _shape);
      return _shape;
    },
    get catchall() {
      return b._zod.def.catchall;
    },
    checks: b._zod.def.checks ?? []
  });
  return clone(a2, def);
}
__name(merge, "merge");
function partial(Class2, schema, mask) {
  const currDef = schema._zod.def;
  const checks = currDef.checks;
  const hasChecks = checks && checks.length > 0;
  if (hasChecks) {
    throw new Error(".partial() cannot be used on object schemas containing refinements");
  }
  const def = mergeDefs(schema._zod.def, {
    get shape() {
      const oldShape = schema._zod.def.shape;
      const shape = { ...oldShape };
      if (mask) {
        for (const key in mask) {
          if (!(key in oldShape)) {
            throw new Error(`Unrecognized key: "${key}"`);
          }
          if (!mask[key])
            continue;
          shape[key] = Class2 ? new Class2({
            type: "optional",
            innerType: oldShape[key]
          }) : oldShape[key];
        }
      } else {
        for (const key in oldShape) {
          shape[key] = Class2 ? new Class2({
            type: "optional",
            innerType: oldShape[key]
          }) : oldShape[key];
        }
      }
      assignProp(this, "shape", shape);
      return shape;
    },
    checks: []
  });
  return clone(schema, def);
}
__name(partial, "partial");
function required(Class2, schema, mask) {
  const def = mergeDefs(schema._zod.def, {
    get shape() {
      const oldShape = schema._zod.def.shape;
      const shape = { ...oldShape };
      if (mask) {
        for (const key in mask) {
          if (!(key in shape)) {
            throw new Error(`Unrecognized key: "${key}"`);
          }
          if (!mask[key])
            continue;
          shape[key] = new Class2({
            type: "nonoptional",
            innerType: oldShape[key]
          });
        }
      } else {
        for (const key in oldShape) {
          shape[key] = new Class2({
            type: "nonoptional",
            innerType: oldShape[key]
          });
        }
      }
      assignProp(this, "shape", shape);
      return shape;
    }
  });
  return clone(schema, def);
}
__name(required, "required");
function aborted(x, startIndex = 0) {
  if (x.aborted === true)
    return true;
  for (let i2 = startIndex; i2 < x.issues.length; i2++) {
    if (x.issues[i2]?.continue !== true) {
      return true;
    }
  }
  return false;
}
__name(aborted, "aborted");
function explicitlyAborted(x, startIndex = 0) {
  if (x.aborted === true)
    return true;
  for (let i2 = startIndex; i2 < x.issues.length; i2++) {
    if (x.issues[i2]?.continue === false) {
      return true;
    }
  }
  return false;
}
__name(explicitlyAborted, "explicitlyAborted");
function prefixIssues(path42, issues) {
  return issues.map((iss) => {
    var _a3;
    (_a3 = iss).path ?? (_a3.path = []);
    iss.path.unshift(path42);
    return iss;
  });
}
__name(prefixIssues, "prefixIssues");
function unwrapMessage(message) {
  return typeof message === "string" ? message : message?.message;
}
__name(unwrapMessage, "unwrapMessage");
function finalizeIssue(iss, ctx, config2) {
  const message = iss.message ? iss.message : unwrapMessage(iss.inst?._zod.def?.error?.(iss)) ?? unwrapMessage(ctx?.error?.(iss)) ?? unwrapMessage(config2.customError?.(iss)) ?? unwrapMessage(config2.localeError?.(iss)) ?? "Invalid input";
  const { inst: _inst, continue: _continue, input: _input, ...rest } = iss;
  rest.path ?? (rest.path = []);
  rest.message = message;
  if (ctx?.reportInput) {
    rest.input = _input;
  }
  return rest;
}
__name(finalizeIssue, "finalizeIssue");
function getSizableOrigin(input) {
  if (input instanceof Set)
    return "set";
  if (input instanceof Map)
    return "map";
  if (input instanceof File)
    return "file";
  return "unknown";
}
__name(getSizableOrigin, "getSizableOrigin");
function getLengthableOrigin(input) {
  if (Array.isArray(input))
    return "array";
  if (typeof input === "string")
    return "string";
  return "unknown";
}
__name(getLengthableOrigin, "getLengthableOrigin");
function parsedType(data) {
  const t7 = typeof data;
  switch (t7) {
    case "number": {
      return Number.isNaN(data) ? "nan" : "number";
    }
    case "object": {
      if (data === null) {
        return "null";
      }
      if (Array.isArray(data)) {
        return "array";
      }
      const obj = data;
      if (obj && Object.getPrototypeOf(obj) !== Object.prototype && "constructor" in obj && obj.constructor) {
        return obj.constructor.name;
      }
    }
  }
  return t7;
}
__name(parsedType, "parsedType");
function issue(...args) {
  const [iss, input, inst] = args;
  if (typeof iss === "string") {
    return {
      message: iss,
      code: "custom",
      input,
      inst
    };
  }
  return { ...iss };
}
__name(issue, "issue");
function cleanEnum(obj) {
  return Object.entries(obj).filter(([k, _]) => {
    return Number.isNaN(Number.parseInt(k, 10));
  }).map((el) => el[1]);
}
__name(cleanEnum, "cleanEnum");
function base64ToUint8Array(base642) {
  const binaryString = atob(base642);
  const bytes = new Uint8Array(binaryString.length);
  for (let i2 = 0; i2 < binaryString.length; i2++) {
    bytes[i2] = binaryString.charCodeAt(i2);
  }
  return bytes;
}
__name(base64ToUint8Array, "base64ToUint8Array");
function uint8ArrayToBase64(bytes) {
  let binaryString = "";
  for (let i2 = 0; i2 < bytes.length; i2++) {
    binaryString += String.fromCharCode(bytes[i2]);
  }
  return btoa(binaryString);
}
__name(uint8ArrayToBase64, "uint8ArrayToBase64");
function base64urlToUint8Array(base64url2) {
  const base642 = base64url2.replace(/-/g, "+").replace(/_/g, "/");
  const padding = "=".repeat((4 - base642.length % 4) % 4);
  return base64ToUint8Array(base642 + padding);
}
__name(base64urlToUint8Array, "base64urlToUint8Array");
function uint8ArrayToBase64url(bytes) {
  return uint8ArrayToBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}
__name(uint8ArrayToBase64url, "uint8ArrayToBase64url");
function hexToUint8Array(hex) {
  const cleanHex = hex.replace(/^0x/, "");
  if (cleanHex.length % 2 !== 0) {
    throw new Error("Invalid hex string length");
  }
  const bytes = new Uint8Array(cleanHex.length / 2);
  for (let i2 = 0; i2 < cleanHex.length; i2 += 2) {
    bytes[i2 / 2] = Number.parseInt(cleanHex.slice(i2, i2 + 2), 16);
  }
  return bytes;
}
__name(hexToUint8Array, "hexToUint8Array");
function uint8ArrayToHex(bytes) {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(uint8ArrayToHex, "uint8ArrayToHex");
var Class = class {
  static {
    __name(this, "Class");
  }
  constructor(..._args) {
  }
};

// node_modules/zod/v4/core/errors.js
var initializer = /* @__PURE__ */ __name((inst, def) => {
  inst.name = "$ZodError";
  Object.defineProperty(inst, "_zod", {
    value: inst._zod,
    enumerable: false
  });
  Object.defineProperty(inst, "issues", {
    value: def,
    enumerable: false
  });
  inst.message = JSON.stringify(def, jsonStringifyReplacer, 2);
  Object.defineProperty(inst, "toString", {
    value: /* @__PURE__ */ __name(() => inst.message, "value"),
    enumerable: false
  });
}, "initializer");
var $ZodError = $constructor("$ZodError", initializer);
var $ZodRealError = $constructor("$ZodError", initializer, { Parent: Error });
function flattenError(error, mapper = (issue2) => issue2.message) {
  const fieldErrors = {};
  const formErrors = [];
  for (const sub of error.issues) {
    if (sub.path.length > 0) {
      fieldErrors[sub.path[0]] = fieldErrors[sub.path[0]] || [];
      fieldErrors[sub.path[0]].push(mapper(sub));
    } else {
      formErrors.push(mapper(sub));
    }
  }
  return { formErrors, fieldErrors };
}
__name(flattenError, "flattenError");
function formatError(error, mapper = (issue2) => issue2.message) {
  const fieldErrors = { _errors: [] };
  const processError = /* @__PURE__ */ __name((error2, path42 = []) => {
    for (const issue2 of error2.issues) {
      if (issue2.code === "invalid_union" && issue2.errors.length) {
        issue2.errors.map((issues) => processError({ issues }, [...path42, ...issue2.path]));
      } else if (issue2.code === "invalid_key") {
        processError({ issues: issue2.issues }, [...path42, ...issue2.path]);
      } else if (issue2.code === "invalid_element") {
        processError({ issues: issue2.issues }, [...path42, ...issue2.path]);
      } else {
        const fullpath = [...path42, ...issue2.path];
        if (fullpath.length === 0) {
          fieldErrors._errors.push(mapper(issue2));
        } else {
          let curr = fieldErrors;
          let i2 = 0;
          while (i2 < fullpath.length) {
            const el = fullpath[i2];
            const terminal = i2 === fullpath.length - 1;
            if (!terminal) {
              curr[el] = curr[el] || { _errors: [] };
            } else {
              curr[el] = curr[el] || { _errors: [] };
              curr[el]._errors.push(mapper(issue2));
            }
            curr = curr[el];
            i2++;
          }
        }
      }
    }
  }, "processError");
  processError(error);
  return fieldErrors;
}
__name(formatError, "formatError");

// node_modules/zod/v4/core/parse.js
var _parse = /* @__PURE__ */ __name((_Err) => (schema, value, _ctx, _params) => {
  const ctx = _ctx ? { ..._ctx, async: false } : { async: false };
  const result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise) {
    throw new $ZodAsyncError();
  }
  if (result.issues.length) {
    const e10 = new (_params?.Err ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
    captureStackTrace(e10, _params?.callee);
    throw e10;
  }
  return result.value;
}, "_parse");
var _parseAsync = /* @__PURE__ */ __name((_Err) => async (schema, value, _ctx, params) => {
  const ctx = _ctx ? { ..._ctx, async: true } : { async: true };
  let result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise)
    result = await result;
  if (result.issues.length) {
    const e10 = new (params?.Err ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
    captureStackTrace(e10, params?.callee);
    throw e10;
  }
  return result.value;
}, "_parseAsync");
var _safeParse = /* @__PURE__ */ __name((_Err) => (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, async: false } : { async: false };
  const result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise) {
    throw new $ZodAsyncError();
  }
  return result.issues.length ? {
    success: false,
    error: new (_Err ?? $ZodError)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
  } : { success: true, data: result.value };
}, "_safeParse");
var safeParse = /* @__PURE__ */ _safeParse($ZodRealError);
var _safeParseAsync = /* @__PURE__ */ __name((_Err) => async (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, async: true } : { async: true };
  let result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise)
    result = await result;
  return result.issues.length ? {
    success: false,
    error: new _Err(result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
  } : { success: true, data: result.value };
}, "_safeParseAsync");
var safeParseAsync = /* @__PURE__ */ _safeParseAsync($ZodRealError);
var _encode = /* @__PURE__ */ __name((_Err) => (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, direction: "backward" } : { direction: "backward" };
  return _parse(_Err)(schema, value, ctx);
}, "_encode");
var _decode = /* @__PURE__ */ __name((_Err) => (schema, value, _ctx) => {
  return _parse(_Err)(schema, value, _ctx);
}, "_decode");
var _encodeAsync = /* @__PURE__ */ __name((_Err) => async (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, direction: "backward" } : { direction: "backward" };
  return _parseAsync(_Err)(schema, value, ctx);
}, "_encodeAsync");
var _decodeAsync = /* @__PURE__ */ __name((_Err) => async (schema, value, _ctx) => {
  return _parseAsync(_Err)(schema, value, _ctx);
}, "_decodeAsync");
var _safeEncode = /* @__PURE__ */ __name((_Err) => (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, direction: "backward" } : { direction: "backward" };
  return _safeParse(_Err)(schema, value, ctx);
}, "_safeEncode");
var _safeDecode = /* @__PURE__ */ __name((_Err) => (schema, value, _ctx) => {
  return _safeParse(_Err)(schema, value, _ctx);
}, "_safeDecode");
var _safeEncodeAsync = /* @__PURE__ */ __name((_Err) => async (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, direction: "backward" } : { direction: "backward" };
  return _safeParseAsync(_Err)(schema, value, ctx);
}, "_safeEncodeAsync");
var _safeDecodeAsync = /* @__PURE__ */ __name((_Err) => async (schema, value, _ctx) => {
  return _safeParseAsync(_Err)(schema, value, _ctx);
}, "_safeDecodeAsync");

// node_modules/zod/v4/core/regexes.js
var cuid = /^[cC][0-9a-z]{6,}$/;
var cuid2 = /^[0-9a-z]+$/;
var ulid = /^[0-9A-HJKMNP-TV-Za-hjkmnp-tv-z]{26}$/;
var xid = /^[0-9a-vA-V]{20}$/;
var ksuid = /^[A-Za-z0-9]{27}$/;
var nanoid = /^[a-zA-Z0-9_-]{21}$/;
var duration = /^P(?:(\d+W)|(?!.*W)(?=\d|T\d)(\d+Y)?(\d+M)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+([.,]\d+)?S)?)?)$/;
var guid = /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/;
var uuid2 = /* @__PURE__ */ __name((version2) => {
  if (!version2)
    return /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$/;
  return new RegExp(`^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-${version2}[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12})$`);
}, "uuid");
var email = /^(?!\.)(?!.*\.\.)([A-Za-z0-9_'+\-\.]*)[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;
var _emoji = `^(\\p{Extended_Pictographic}|\\p{Emoji_Component})+$`;
function emoji() {
  return new RegExp(_emoji, "u");
}
__name(emoji, "emoji");
var ipv4 = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/;
var ipv6 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:))$/;
var cidrv4 = /^((25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\/([0-9]|[1-2][0-9]|3[0-2])$/;
var cidrv6 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|::|([0-9a-fA-F]{1,4})?::([0-9a-fA-F]{1,4}:?){0,6})\/(12[0-8]|1[01][0-9]|[1-9]?[0-9])$/;
var base64 = /^$|^(?:[0-9a-zA-Z+/]{4})*(?:(?:[0-9a-zA-Z+/]{2}==)|(?:[0-9a-zA-Z+/]{3}=))?$/;
var base64url = /^[A-Za-z0-9_-]*$/;
var httpProtocol = /^https?$/;
var e164 = /^\+[1-9]\d{6,14}$/;
var dateSource = `(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))`;
var date = /* @__PURE__ */ new RegExp(`^${dateSource}$`);
function timeSource(args) {
  const hhmm = `(?:[01]\\d|2[0-3]):[0-5]\\d`;
  const regex = typeof args.precision === "number" ? args.precision === -1 ? `${hhmm}` : args.precision === 0 ? `${hhmm}:[0-5]\\d` : `${hhmm}:[0-5]\\d\\.\\d{${args.precision}}` : `${hhmm}(?::[0-5]\\d(?:\\.\\d+)?)?`;
  return regex;
}
__name(timeSource, "timeSource");
function time(args) {
  return new RegExp(`^${timeSource(args)}$`);
}
__name(time, "time");
function datetime(args) {
  const time3 = timeSource({ precision: args.precision });
  const opts = ["Z"];
  if (args.local)
    opts.push("");
  if (args.offset)
    opts.push(`([+-](?:[01]\\d|2[0-3]):[0-5]\\d)`);
  const timeRegex = `${time3}(?:${opts.join("|")})`;
  return new RegExp(`^${dateSource}T(?:${timeRegex})$`);
}
__name(datetime, "datetime");
var string2 = /* @__PURE__ */ __name((params) => {
  const regex = params ? `[\\s\\S]{${params?.minimum ?? 0},${params?.maximum ?? ""}}` : `[\\s\\S]*`;
  return new RegExp(`^${regex}$`);
}, "string");
var integer = /^-?\d+$/;
var number = /^-?\d+(?:\.\d+)?$/;
var boolean = /^(?:true|false)$/i;
var lowercase = /^[^A-Z]*$/;
var uppercase = /^[^a-z]*$/;

// node_modules/zod/v4/core/checks.js
var $ZodCheck = /* @__PURE__ */ $constructor("$ZodCheck", (inst, def) => {
  var _a3;
  inst._zod ?? (inst._zod = {});
  inst._zod.def = def;
  (_a3 = inst._zod).onattach ?? (_a3.onattach = []);
});
var numericOriginMap = {
  number: "number",
  bigint: "bigint",
  object: "date"
};
var $ZodCheckLessThan = /* @__PURE__ */ $constructor("$ZodCheckLessThan", (inst, def) => {
  $ZodCheck.init(inst, def);
  const origin = numericOriginMap[typeof def.value];
  inst._zod.onattach.push((inst2) => {
    const bag = inst2._zod.bag;
    const curr = (def.inclusive ? bag.maximum : bag.exclusiveMaximum) ?? Number.POSITIVE_INFINITY;
    if (def.value < curr) {
      if (def.inclusive)
        bag.maximum = def.value;
      else
        bag.exclusiveMaximum = def.value;
    }
  });
  inst._zod.check = (payload) => {
    if (def.inclusive ? payload.value <= def.value : payload.value < def.value) {
      return;
    }
    payload.issues.push({
      origin,
      code: "too_big",
      maximum: typeof def.value === "object" ? def.value.getTime() : def.value,
      input: payload.value,
      inclusive: def.inclusive,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckGreaterThan = /* @__PURE__ */ $constructor("$ZodCheckGreaterThan", (inst, def) => {
  $ZodCheck.init(inst, def);
  const origin = numericOriginMap[typeof def.value];
  inst._zod.onattach.push((inst2) => {
    const bag = inst2._zod.bag;
    const curr = (def.inclusive ? bag.minimum : bag.exclusiveMinimum) ?? Number.NEGATIVE_INFINITY;
    if (def.value > curr) {
      if (def.inclusive)
        bag.minimum = def.value;
      else
        bag.exclusiveMinimum = def.value;
    }
  });
  inst._zod.check = (payload) => {
    if (def.inclusive ? payload.value >= def.value : payload.value > def.value) {
      return;
    }
    payload.issues.push({
      origin,
      code: "too_small",
      minimum: typeof def.value === "object" ? def.value.getTime() : def.value,
      input: payload.value,
      inclusive: def.inclusive,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckMultipleOf = /* @__PURE__ */ $constructor("$ZodCheckMultipleOf", (inst, def) => {
  $ZodCheck.init(inst, def);
  inst._zod.onattach.push((inst2) => {
    var _a3;
    (_a3 = inst2._zod.bag).multipleOf ?? (_a3.multipleOf = def.value);
  });
  inst._zod.check = (payload) => {
    if (typeof payload.value !== typeof def.value)
      throw new Error("Cannot mix number and bigint in multiple_of check.");
    const isMultiple = typeof payload.value === "bigint" ? payload.value % def.value === BigInt(0) : floatSafeRemainder(payload.value, def.value) === 0;
    if (isMultiple)
      return;
    payload.issues.push({
      origin: typeof payload.value,
      code: "not_multiple_of",
      divisor: def.value,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckNumberFormat = /* @__PURE__ */ $constructor("$ZodCheckNumberFormat", (inst, def) => {
  $ZodCheck.init(inst, def);
  def.format = def.format || "float64";
  const isInt = def.format?.includes("int");
  const origin = isInt ? "int" : "number";
  const [minimum, maximum] = NUMBER_FORMAT_RANGES[def.format];
  inst._zod.onattach.push((inst2) => {
    const bag = inst2._zod.bag;
    bag.format = def.format;
    bag.minimum = minimum;
    bag.maximum = maximum;
    if (isInt)
      bag.pattern = integer;
  });
  inst._zod.check = (payload) => {
    const input = payload.value;
    if (isInt) {
      if (!Number.isInteger(input)) {
        payload.issues.push({
          expected: origin,
          format: def.format,
          code: "invalid_type",
          continue: false,
          input,
          inst
        });
        return;
      }
      if (!Number.isSafeInteger(input)) {
        if (input > 0) {
          payload.issues.push({
            input,
            code: "too_big",
            maximum: Number.MAX_SAFE_INTEGER,
            note: "Integers must be within the safe integer range.",
            inst,
            origin,
            inclusive: true,
            continue: !def.abort
          });
        } else {
          payload.issues.push({
            input,
            code: "too_small",
            minimum: Number.MIN_SAFE_INTEGER,
            note: "Integers must be within the safe integer range.",
            inst,
            origin,
            inclusive: true,
            continue: !def.abort
          });
        }
        return;
      }
    }
    if (input < minimum) {
      payload.issues.push({
        origin: "number",
        input,
        code: "too_small",
        minimum,
        inclusive: true,
        inst,
        continue: !def.abort
      });
    }
    if (input > maximum) {
      payload.issues.push({
        origin: "number",
        input,
        code: "too_big",
        maximum,
        inclusive: true,
        inst,
        continue: !def.abort
      });
    }
  };
});
var $ZodCheckMaxLength = /* @__PURE__ */ $constructor("$ZodCheckMaxLength", (inst, def) => {
  var _a3;
  $ZodCheck.init(inst, def);
  (_a3 = inst._zod.def).when ?? (_a3.when = (payload) => {
    const val = payload.value;
    return !nullish(val) && val.length !== void 0;
  });
  inst._zod.onattach.push((inst2) => {
    const curr = inst2._zod.bag.maximum ?? Number.POSITIVE_INFINITY;
    if (def.maximum < curr)
      inst2._zod.bag.maximum = def.maximum;
  });
  inst._zod.check = (payload) => {
    const input = payload.value;
    const length = input.length;
    if (length <= def.maximum)
      return;
    const origin = getLengthableOrigin(input);
    payload.issues.push({
      origin,
      code: "too_big",
      maximum: def.maximum,
      inclusive: true,
      input,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckMinLength = /* @__PURE__ */ $constructor("$ZodCheckMinLength", (inst, def) => {
  var _a3;
  $ZodCheck.init(inst, def);
  (_a3 = inst._zod.def).when ?? (_a3.when = (payload) => {
    const val = payload.value;
    return !nullish(val) && val.length !== void 0;
  });
  inst._zod.onattach.push((inst2) => {
    const curr = inst2._zod.bag.minimum ?? Number.NEGATIVE_INFINITY;
    if (def.minimum > curr)
      inst2._zod.bag.minimum = def.minimum;
  });
  inst._zod.check = (payload) => {
    const input = payload.value;
    const length = input.length;
    if (length >= def.minimum)
      return;
    const origin = getLengthableOrigin(input);
    payload.issues.push({
      origin,
      code: "too_small",
      minimum: def.minimum,
      inclusive: true,
      input,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckLengthEquals = /* @__PURE__ */ $constructor("$ZodCheckLengthEquals", (inst, def) => {
  var _a3;
  $ZodCheck.init(inst, def);
  (_a3 = inst._zod.def).when ?? (_a3.when = (payload) => {
    const val = payload.value;
    return !nullish(val) && val.length !== void 0;
  });
  inst._zod.onattach.push((inst2) => {
    const bag = inst2._zod.bag;
    bag.minimum = def.length;
    bag.maximum = def.length;
    bag.length = def.length;
  });
  inst._zod.check = (payload) => {
    const input = payload.value;
    const length = input.length;
    if (length === def.length)
      return;
    const origin = getLengthableOrigin(input);
    const tooBig = length > def.length;
    payload.issues.push({
      origin,
      ...tooBig ? { code: "too_big", maximum: def.length } : { code: "too_small", minimum: def.length },
      inclusive: true,
      exact: true,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckStringFormat = /* @__PURE__ */ $constructor("$ZodCheckStringFormat", (inst, def) => {
  var _a3, _b;
  $ZodCheck.init(inst, def);
  inst._zod.onattach.push((inst2) => {
    const bag = inst2._zod.bag;
    bag.format = def.format;
    if (def.pattern) {
      bag.patterns ?? (bag.patterns = /* @__PURE__ */ new Set());
      bag.patterns.add(def.pattern);
    }
  });
  if (def.pattern)
    (_a3 = inst._zod).check ?? (_a3.check = (payload) => {
      def.pattern.lastIndex = 0;
      if (def.pattern.test(payload.value))
        return;
      payload.issues.push({
        origin: "string",
        code: "invalid_format",
        format: def.format,
        input: payload.value,
        ...def.pattern ? { pattern: def.pattern.toString() } : {},
        inst,
        continue: !def.abort
      });
    });
  else
    (_b = inst._zod).check ?? (_b.check = () => {
    });
});
var $ZodCheckRegex = /* @__PURE__ */ $constructor("$ZodCheckRegex", (inst, def) => {
  $ZodCheckStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    def.pattern.lastIndex = 0;
    if (def.pattern.test(payload.value))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "regex",
      input: payload.value,
      pattern: def.pattern.toString(),
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckLowerCase = /* @__PURE__ */ $constructor("$ZodCheckLowerCase", (inst, def) => {
  def.pattern ?? (def.pattern = lowercase);
  $ZodCheckStringFormat.init(inst, def);
});
var $ZodCheckUpperCase = /* @__PURE__ */ $constructor("$ZodCheckUpperCase", (inst, def) => {
  def.pattern ?? (def.pattern = uppercase);
  $ZodCheckStringFormat.init(inst, def);
});
var $ZodCheckIncludes = /* @__PURE__ */ $constructor("$ZodCheckIncludes", (inst, def) => {
  $ZodCheck.init(inst, def);
  const escapedRegex = escapeRegex(def.includes);
  const pattern = new RegExp(typeof def.position === "number" ? `^.{${def.position}}${escapedRegex}` : escapedRegex);
  def.pattern = pattern;
  inst._zod.onattach.push((inst2) => {
    const bag = inst2._zod.bag;
    bag.patterns ?? (bag.patterns = /* @__PURE__ */ new Set());
    bag.patterns.add(pattern);
  });
  inst._zod.check = (payload) => {
    if (payload.value.includes(def.includes, def.position))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "includes",
      includes: def.includes,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckStartsWith = /* @__PURE__ */ $constructor("$ZodCheckStartsWith", (inst, def) => {
  $ZodCheck.init(inst, def);
  const pattern = new RegExp(`^${escapeRegex(def.prefix)}.*`);
  def.pattern ?? (def.pattern = pattern);
  inst._zod.onattach.push((inst2) => {
    const bag = inst2._zod.bag;
    bag.patterns ?? (bag.patterns = /* @__PURE__ */ new Set());
    bag.patterns.add(pattern);
  });
  inst._zod.check = (payload) => {
    if (payload.value.startsWith(def.prefix))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "starts_with",
      prefix: def.prefix,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckEndsWith = /* @__PURE__ */ $constructor("$ZodCheckEndsWith", (inst, def) => {
  $ZodCheck.init(inst, def);
  const pattern = new RegExp(`.*${escapeRegex(def.suffix)}$`);
  def.pattern ?? (def.pattern = pattern);
  inst._zod.onattach.push((inst2) => {
    const bag = inst2._zod.bag;
    bag.patterns ?? (bag.patterns = /* @__PURE__ */ new Set());
    bag.patterns.add(pattern);
  });
  inst._zod.check = (payload) => {
    if (payload.value.endsWith(def.suffix))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "ends_with",
      suffix: def.suffix,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckOverwrite = /* @__PURE__ */ $constructor("$ZodCheckOverwrite", (inst, def) => {
  $ZodCheck.init(inst, def);
  inst._zod.check = (payload) => {
    payload.value = def.tx(payload.value);
  };
});

// node_modules/zod/v4/core/doc.js
var Doc = class {
  static {
    __name(this, "Doc");
  }
  constructor(args = []) {
    this.content = [];
    this.indent = 0;
    if (this)
      this.args = args;
  }
  indented(fn) {
    this.indent += 1;
    fn(this);
    this.indent -= 1;
  }
  write(arg) {
    if (typeof arg === "function") {
      arg(this, { execution: "sync" });
      arg(this, { execution: "async" });
      return;
    }
    const content = arg;
    const lines = content.split("\n").filter((x) => x);
    const minIndent = Math.min(...lines.map((x) => x.length - x.trimStart().length));
    const dedented = lines.map((x) => x.slice(minIndent)).map((x) => " ".repeat(this.indent * 2) + x);
    for (const line of dedented) {
      this.content.push(line);
    }
  }
  compile() {
    const F = Function;
    const args = this?.args;
    const content = this?.content ?? [``];
    const lines = [...content.map((x) => `  ${x}`)];
    return new F(...args, lines.join("\n"));
  }
};

// node_modules/zod/v4/core/versions.js
var version = {
  major: 4,
  minor: 4,
  patch: 3
};

// node_modules/zod/v4/core/schemas.js
var $ZodType = /* @__PURE__ */ $constructor("$ZodType", (inst, def) => {
  var _a3;
  inst ?? (inst = {});
  inst._zod.def = def;
  inst._zod.bag = inst._zod.bag || {};
  inst._zod.version = version;
  const checks = [...inst._zod.def.checks ?? []];
  if (inst._zod.traits.has("$ZodCheck")) {
    checks.unshift(inst);
  }
  for (const ch of checks) {
    for (const fn of ch._zod.onattach) {
      fn(inst);
    }
  }
  if (checks.length === 0) {
    (_a3 = inst._zod).deferred ?? (_a3.deferred = []);
    inst._zod.deferred?.push(() => {
      inst._zod.run = inst._zod.parse;
    });
  } else {
    const runChecks = /* @__PURE__ */ __name((payload, checks2, ctx) => {
      let isAborted = aborted(payload);
      let asyncResult;
      for (const ch of checks2) {
        if (ch._zod.def.when) {
          if (explicitlyAborted(payload))
            continue;
          const shouldRun = ch._zod.def.when(payload);
          if (!shouldRun)
            continue;
        } else if (isAborted) {
          continue;
        }
        const currLen = payload.issues.length;
        const _ = ch._zod.check(payload);
        if (_ instanceof Promise && ctx?.async === false) {
          throw new $ZodAsyncError();
        }
        if (asyncResult || _ instanceof Promise) {
          asyncResult = (asyncResult ?? Promise.resolve()).then(async () => {
            await _;
            const nextLen = payload.issues.length;
            if (nextLen === currLen)
              return;
            if (!isAborted)
              isAborted = aborted(payload, currLen);
          });
        } else {
          const nextLen = payload.issues.length;
          if (nextLen === currLen)
            continue;
          if (!isAborted)
            isAborted = aborted(payload, currLen);
        }
      }
      if (asyncResult) {
        return asyncResult.then(() => {
          return payload;
        });
      }
      return payload;
    }, "runChecks");
    const handleCanaryResult = /* @__PURE__ */ __name((canary, payload, ctx) => {
      if (aborted(canary)) {
        canary.aborted = true;
        return canary;
      }
      const checkResult = runChecks(payload, checks, ctx);
      if (checkResult instanceof Promise) {
        if (ctx.async === false)
          throw new $ZodAsyncError();
        return checkResult.then((checkResult2) => inst._zod.parse(checkResult2, ctx));
      }
      return inst._zod.parse(checkResult, ctx);
    }, "handleCanaryResult");
    inst._zod.run = (payload, ctx) => {
      if (ctx.skipChecks) {
        return inst._zod.parse(payload, ctx);
      }
      if (ctx.direction === "backward") {
        const canary = inst._zod.parse({ value: payload.value, issues: [] }, { ...ctx, skipChecks: true });
        if (canary instanceof Promise) {
          return canary.then((canary2) => {
            return handleCanaryResult(canary2, payload, ctx);
          });
        }
        return handleCanaryResult(canary, payload, ctx);
      }
      const result = inst._zod.parse(payload, ctx);
      if (result instanceof Promise) {
        if (ctx.async === false)
          throw new $ZodAsyncError();
        return result.then((result2) => runChecks(result2, checks, ctx));
      }
      return runChecks(result, checks, ctx);
    };
  }
  defineLazy(inst, "~standard", () => ({
    validate: /* @__PURE__ */ __name((value) => {
      try {
        const r2 = safeParse(inst, value);
        return r2.success ? { value: r2.data } : { issues: r2.error?.issues };
      } catch (_) {
        return safeParseAsync(inst, value).then((r2) => r2.success ? { value: r2.data } : { issues: r2.error?.issues });
      }
    }, "validate"),
    vendor: "zod",
    version: 1
  }));
});
var $ZodString = /* @__PURE__ */ $constructor("$ZodString", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = [...inst?._zod.bag?.patterns ?? []].pop() ?? string2(inst._zod.bag);
  inst._zod.parse = (payload, _) => {
    if (def.coerce)
      try {
        payload.value = String(payload.value);
      } catch (_2) {
      }
    if (typeof payload.value === "string")
      return payload;
    payload.issues.push({
      expected: "string",
      code: "invalid_type",
      input: payload.value,
      inst
    });
    return payload;
  };
});
var $ZodStringFormat = /* @__PURE__ */ $constructor("$ZodStringFormat", (inst, def) => {
  $ZodCheckStringFormat.init(inst, def);
  $ZodString.init(inst, def);
});
var $ZodGUID = /* @__PURE__ */ $constructor("$ZodGUID", (inst, def) => {
  def.pattern ?? (def.pattern = guid);
  $ZodStringFormat.init(inst, def);
});
var $ZodUUID = /* @__PURE__ */ $constructor("$ZodUUID", (inst, def) => {
  if (def.version) {
    const versionMap = {
      v1: 1,
      v2: 2,
      v3: 3,
      v4: 4,
      v5: 5,
      v6: 6,
      v7: 7,
      v8: 8
    };
    const v = versionMap[def.version];
    if (v === void 0)
      throw new Error(`Invalid UUID version: "${def.version}"`);
    def.pattern ?? (def.pattern = uuid2(v));
  } else
    def.pattern ?? (def.pattern = uuid2());
  $ZodStringFormat.init(inst, def);
});
var $ZodEmail = /* @__PURE__ */ $constructor("$ZodEmail", (inst, def) => {
  def.pattern ?? (def.pattern = email);
  $ZodStringFormat.init(inst, def);
});
var $ZodURL = /* @__PURE__ */ $constructor("$ZodURL", (inst, def) => {
  $ZodStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    try {
      const trimmed = payload.value.trim();
      if (!def.normalize && def.protocol?.source === httpProtocol.source) {
        if (!/^https?:\/\//i.test(trimmed)) {
          payload.issues.push({
            code: "invalid_format",
            format: "url",
            note: "Invalid URL format",
            input: payload.value,
            inst,
            continue: !def.abort
          });
          return;
        }
      }
      const url = new URL(trimmed);
      if (def.hostname) {
        def.hostname.lastIndex = 0;
        if (!def.hostname.test(url.hostname)) {
          payload.issues.push({
            code: "invalid_format",
            format: "url",
            note: "Invalid hostname",
            pattern: def.hostname.source,
            input: payload.value,
            inst,
            continue: !def.abort
          });
        }
      }
      if (def.protocol) {
        def.protocol.lastIndex = 0;
        if (!def.protocol.test(url.protocol.endsWith(":") ? url.protocol.slice(0, -1) : url.protocol)) {
          payload.issues.push({
            code: "invalid_format",
            format: "url",
            note: "Invalid protocol",
            pattern: def.protocol.source,
            input: payload.value,
            inst,
            continue: !def.abort
          });
        }
      }
      if (def.normalize) {
        payload.value = url.href;
      } else {
        payload.value = trimmed;
      }
      return;
    } catch (_) {
      payload.issues.push({
        code: "invalid_format",
        format: "url",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    }
  };
});
var $ZodEmoji = /* @__PURE__ */ $constructor("$ZodEmoji", (inst, def) => {
  def.pattern ?? (def.pattern = emoji());
  $ZodStringFormat.init(inst, def);
});
var $ZodNanoID = /* @__PURE__ */ $constructor("$ZodNanoID", (inst, def) => {
  def.pattern ?? (def.pattern = nanoid);
  $ZodStringFormat.init(inst, def);
});
var $ZodCUID = /* @__PURE__ */ $constructor("$ZodCUID", (inst, def) => {
  def.pattern ?? (def.pattern = cuid);
  $ZodStringFormat.init(inst, def);
});
var $ZodCUID2 = /* @__PURE__ */ $constructor("$ZodCUID2", (inst, def) => {
  def.pattern ?? (def.pattern = cuid2);
  $ZodStringFormat.init(inst, def);
});
var $ZodULID = /* @__PURE__ */ $constructor("$ZodULID", (inst, def) => {
  def.pattern ?? (def.pattern = ulid);
  $ZodStringFormat.init(inst, def);
});
var $ZodXID = /* @__PURE__ */ $constructor("$ZodXID", (inst, def) => {
  def.pattern ?? (def.pattern = xid);
  $ZodStringFormat.init(inst, def);
});
var $ZodKSUID = /* @__PURE__ */ $constructor("$ZodKSUID", (inst, def) => {
  def.pattern ?? (def.pattern = ksuid);
  $ZodStringFormat.init(inst, def);
});
var $ZodISODateTime = /* @__PURE__ */ $constructor("$ZodISODateTime", (inst, def) => {
  def.pattern ?? (def.pattern = datetime(def));
  $ZodStringFormat.init(inst, def);
});
var $ZodISODate = /* @__PURE__ */ $constructor("$ZodISODate", (inst, def) => {
  def.pattern ?? (def.pattern = date);
  $ZodStringFormat.init(inst, def);
});
var $ZodISOTime = /* @__PURE__ */ $constructor("$ZodISOTime", (inst, def) => {
  def.pattern ?? (def.pattern = time(def));
  $ZodStringFormat.init(inst, def);
});
var $ZodISODuration = /* @__PURE__ */ $constructor("$ZodISODuration", (inst, def) => {
  def.pattern ?? (def.pattern = duration);
  $ZodStringFormat.init(inst, def);
});
var $ZodIPv4 = /* @__PURE__ */ $constructor("$ZodIPv4", (inst, def) => {
  def.pattern ?? (def.pattern = ipv4);
  $ZodStringFormat.init(inst, def);
  inst._zod.bag.format = `ipv4`;
});
var $ZodIPv6 = /* @__PURE__ */ $constructor("$ZodIPv6", (inst, def) => {
  def.pattern ?? (def.pattern = ipv6);
  $ZodStringFormat.init(inst, def);
  inst._zod.bag.format = `ipv6`;
  inst._zod.check = (payload) => {
    try {
      new URL(`http://[${payload.value}]`);
    } catch {
      payload.issues.push({
        code: "invalid_format",
        format: "ipv6",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    }
  };
});
var $ZodCIDRv4 = /* @__PURE__ */ $constructor("$ZodCIDRv4", (inst, def) => {
  def.pattern ?? (def.pattern = cidrv4);
  $ZodStringFormat.init(inst, def);
});
var $ZodCIDRv6 = /* @__PURE__ */ $constructor("$ZodCIDRv6", (inst, def) => {
  def.pattern ?? (def.pattern = cidrv6);
  $ZodStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    const parts = payload.value.split("/");
    try {
      if (parts.length !== 2)
        throw new Error();
      const [address, prefix] = parts;
      if (!prefix)
        throw new Error();
      const prefixNum = Number(prefix);
      if (`${prefixNum}` !== prefix)
        throw new Error();
      if (prefixNum < 0 || prefixNum > 128)
        throw new Error();
      new URL(`http://[${address}]`);
    } catch {
      payload.issues.push({
        code: "invalid_format",
        format: "cidrv6",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    }
  };
});
function isValidBase64(data) {
  if (data === "")
    return true;
  if (/\s/.test(data))
    return false;
  if (data.length % 4 !== 0)
    return false;
  try {
    atob(data);
    return true;
  } catch {
    return false;
  }
}
__name(isValidBase64, "isValidBase64");
var $ZodBase64 = /* @__PURE__ */ $constructor("$ZodBase64", (inst, def) => {
  def.pattern ?? (def.pattern = base64);
  $ZodStringFormat.init(inst, def);
  inst._zod.bag.contentEncoding = "base64";
  inst._zod.check = (payload) => {
    if (isValidBase64(payload.value))
      return;
    payload.issues.push({
      code: "invalid_format",
      format: "base64",
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
function isValidBase64URL(data) {
  if (!base64url.test(data))
    return false;
  const base642 = data.replace(/[-_]/g, (c) => c === "-" ? "+" : "/");
  const padded = base642.padEnd(Math.ceil(base642.length / 4) * 4, "=");
  return isValidBase64(padded);
}
__name(isValidBase64URL, "isValidBase64URL");
var $ZodBase64URL = /* @__PURE__ */ $constructor("$ZodBase64URL", (inst, def) => {
  def.pattern ?? (def.pattern = base64url);
  $ZodStringFormat.init(inst, def);
  inst._zod.bag.contentEncoding = "base64url";
  inst._zod.check = (payload) => {
    if (isValidBase64URL(payload.value))
      return;
    payload.issues.push({
      code: "invalid_format",
      format: "base64url",
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodE164 = /* @__PURE__ */ $constructor("$ZodE164", (inst, def) => {
  def.pattern ?? (def.pattern = e164);
  $ZodStringFormat.init(inst, def);
});
function isValidJWT(token, algorithm = null) {
  try {
    const tokensParts = token.split(".");
    if (tokensParts.length !== 3)
      return false;
    const [header] = tokensParts;
    if (!header)
      return false;
    const parsedHeader = JSON.parse(atob(header));
    if ("typ" in parsedHeader && parsedHeader?.typ !== "JWT")
      return false;
    if (!parsedHeader.alg)
      return false;
    if (algorithm && (!("alg" in parsedHeader) || parsedHeader.alg !== algorithm))
      return false;
    return true;
  } catch {
    return false;
  }
}
__name(isValidJWT, "isValidJWT");
var $ZodJWT = /* @__PURE__ */ $constructor("$ZodJWT", (inst, def) => {
  $ZodStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    if (isValidJWT(payload.value, def.alg))
      return;
    payload.issues.push({
      code: "invalid_format",
      format: "jwt",
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodNumber = /* @__PURE__ */ $constructor("$ZodNumber", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = inst._zod.bag.pattern ?? number;
  inst._zod.parse = (payload, _ctx) => {
    if (def.coerce)
      try {
        payload.value = Number(payload.value);
      } catch (_) {
      }
    const input = payload.value;
    if (typeof input === "number" && !Number.isNaN(input) && Number.isFinite(input)) {
      return payload;
    }
    const received = typeof input === "number" ? Number.isNaN(input) ? "NaN" : !Number.isFinite(input) ? "Infinity" : void 0 : void 0;
    payload.issues.push({
      expected: "number",
      code: "invalid_type",
      input,
      inst,
      ...received ? { received } : {}
    });
    return payload;
  };
});
var $ZodNumberFormat = /* @__PURE__ */ $constructor("$ZodNumberFormat", (inst, def) => {
  $ZodCheckNumberFormat.init(inst, def);
  $ZodNumber.init(inst, def);
});
var $ZodBoolean = /* @__PURE__ */ $constructor("$ZodBoolean", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = boolean;
  inst._zod.parse = (payload, _ctx) => {
    if (def.coerce)
      try {
        payload.value = Boolean(payload.value);
      } catch (_) {
      }
    const input = payload.value;
    if (typeof input === "boolean")
      return payload;
    payload.issues.push({
      expected: "boolean",
      code: "invalid_type",
      input,
      inst
    });
    return payload;
  };
});
var $ZodUnknown = /* @__PURE__ */ $constructor("$ZodUnknown", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload) => payload;
});
var $ZodNever = /* @__PURE__ */ $constructor("$ZodNever", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, _ctx) => {
    payload.issues.push({
      expected: "never",
      code: "invalid_type",
      input: payload.value,
      inst
    });
    return payload;
  };
});
function handleArrayResult(result, final, index) {
  if (result.issues.length) {
    final.issues.push(...prefixIssues(index, result.issues));
  }
  final.value[index] = result.value;
}
__name(handleArrayResult, "handleArrayResult");
var $ZodArray = /* @__PURE__ */ $constructor("$ZodArray", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    if (!Array.isArray(input)) {
      payload.issues.push({
        expected: "array",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    payload.value = Array(input.length);
    const proms = [];
    for (let i2 = 0; i2 < input.length; i2++) {
      const item2 = input[i2];
      const result = def.element._zod.run({
        value: item2,
        issues: []
      }, ctx);
      if (result instanceof Promise) {
        proms.push(result.then((result2) => handleArrayResult(result2, payload, i2)));
      } else {
        handleArrayResult(result, payload, i2);
      }
    }
    if (proms.length) {
      return Promise.all(proms).then(() => payload);
    }
    return payload;
  };
});
function handlePropertyResult(result, final, key, input, isOptionalIn, isOptionalOut) {
  const isPresent = key in input;
  if (result.issues.length) {
    if (isOptionalIn && isOptionalOut && !isPresent) {
      return;
    }
    final.issues.push(...prefixIssues(key, result.issues));
  }
  if (!isPresent && !isOptionalIn) {
    if (!result.issues.length) {
      final.issues.push({
        code: "invalid_type",
        expected: "nonoptional",
        input: void 0,
        path: [key]
      });
    }
    return;
  }
  if (result.value === void 0) {
    if (isPresent) {
      final.value[key] = void 0;
    }
  } else {
    final.value[key] = result.value;
  }
}
__name(handlePropertyResult, "handlePropertyResult");
function normalizeDef(def) {
  const keys = Object.keys(def.shape);
  for (const k of keys) {
    if (!def.shape?.[k]?._zod?.traits?.has("$ZodType")) {
      throw new Error(`Invalid element at key "${k}": expected a Zod schema`);
    }
  }
  const okeys = optionalKeys(def.shape);
  return {
    ...def,
    keys,
    keySet: new Set(keys),
    numKeys: keys.length,
    optionalKeys: new Set(okeys)
  };
}
__name(normalizeDef, "normalizeDef");
function handleCatchall(proms, input, payload, ctx, def, inst) {
  const unrecognized = [];
  const keySet = def.keySet;
  const _catchall = def.catchall._zod;
  const t7 = _catchall.def.type;
  const isOptionalIn = _catchall.optin === "optional";
  const isOptionalOut = _catchall.optout === "optional";
  for (const key in input) {
    if (key === "__proto__")
      continue;
    if (keySet.has(key))
      continue;
    if (t7 === "never") {
      unrecognized.push(key);
      continue;
    }
    const r2 = _catchall.run({ value: input[key], issues: [] }, ctx);
    if (r2 instanceof Promise) {
      proms.push(r2.then((r3) => handlePropertyResult(r3, payload, key, input, isOptionalIn, isOptionalOut)));
    } else {
      handlePropertyResult(r2, payload, key, input, isOptionalIn, isOptionalOut);
    }
  }
  if (unrecognized.length) {
    payload.issues.push({
      code: "unrecognized_keys",
      keys: unrecognized,
      input,
      inst
    });
  }
  if (!proms.length)
    return payload;
  return Promise.all(proms).then(() => {
    return payload;
  });
}
__name(handleCatchall, "handleCatchall");
var $ZodObject = /* @__PURE__ */ $constructor("$ZodObject", (inst, def) => {
  $ZodType.init(inst, def);
  const desc = Object.getOwnPropertyDescriptor(def, "shape");
  if (!desc?.get) {
    const sh = def.shape;
    Object.defineProperty(def, "shape", {
      get: /* @__PURE__ */ __name(() => {
        const newSh = { ...sh };
        Object.defineProperty(def, "shape", {
          value: newSh
        });
        return newSh;
      }, "get")
    });
  }
  const _normalized = cached(() => normalizeDef(def));
  defineLazy(inst._zod, "propValues", () => {
    const shape = def.shape;
    const propValues = {};
    for (const key in shape) {
      const field = shape[key]._zod;
      if (field.values) {
        propValues[key] ?? (propValues[key] = /* @__PURE__ */ new Set());
        for (const v of field.values)
          propValues[key].add(v);
      }
    }
    return propValues;
  });
  const isObject2 = isObject;
  const catchall = def.catchall;
  let value;
  inst._zod.parse = (payload, ctx) => {
    value ?? (value = _normalized.value);
    const input = payload.value;
    if (!isObject2(input)) {
      payload.issues.push({
        expected: "object",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    payload.value = {};
    const proms = [];
    const shape = value.shape;
    for (const key of value.keys) {
      const el = shape[key];
      const isOptionalIn = el._zod.optin === "optional";
      const isOptionalOut = el._zod.optout === "optional";
      const r2 = el._zod.run({ value: input[key], issues: [] }, ctx);
      if (r2 instanceof Promise) {
        proms.push(r2.then((r3) => handlePropertyResult(r3, payload, key, input, isOptionalIn, isOptionalOut)));
      } else {
        handlePropertyResult(r2, payload, key, input, isOptionalIn, isOptionalOut);
      }
    }
    if (!catchall) {
      return proms.length ? Promise.all(proms).then(() => payload) : payload;
    }
    return handleCatchall(proms, input, payload, ctx, _normalized.value, inst);
  };
});
var $ZodObjectJIT = /* @__PURE__ */ $constructor("$ZodObjectJIT", (inst, def) => {
  $ZodObject.init(inst, def);
  const superParse = inst._zod.parse;
  const _normalized = cached(() => normalizeDef(def));
  const generateFastpass = /* @__PURE__ */ __name((shape) => {
    const doc = new Doc(["shape", "payload", "ctx"]);
    const normalized = _normalized.value;
    const parseStr = /* @__PURE__ */ __name((key) => {
      const k = esc(key);
      return `shape[${k}]._zod.run({ value: input[${k}], issues: [] }, ctx)`;
    }, "parseStr");
    doc.write(`const input = payload.value;`);
    const ids = /* @__PURE__ */ Object.create(null);
    let counter = 0;
    for (const key of normalized.keys) {
      ids[key] = `key_${counter++}`;
    }
    doc.write(`const newResult = {};`);
    for (const key of normalized.keys) {
      const id = ids[key];
      const k = esc(key);
      const schema = shape[key];
      const isOptionalIn = schema?._zod?.optin === "optional";
      const isOptionalOut = schema?._zod?.optout === "optional";
      doc.write(`const ${id} = ${parseStr(key)};`);
      if (isOptionalIn && isOptionalOut) {
        doc.write(`
        if (${id}.issues.length) {
          if (${k} in input) {
            payload.issues = payload.issues.concat(${id}.issues.map(iss => ({
              ...iss,
              path: iss.path ? [${k}, ...iss.path] : [${k}]
            })));
          }
        }
        
        if (${id}.value === undefined) {
          if (${k} in input) {
            newResult[${k}] = undefined;
          }
        } else {
          newResult[${k}] = ${id}.value;
        }
        
      `);
      } else if (!isOptionalIn) {
        doc.write(`
        const ${id}_present = ${k} in input;
        if (${id}.issues.length) {
          payload.issues = payload.issues.concat(${id}.issues.map(iss => ({
            ...iss,
            path: iss.path ? [${k}, ...iss.path] : [${k}]
          })));
        }
        if (!${id}_present && !${id}.issues.length) {
          payload.issues.push({
            code: "invalid_type",
            expected: "nonoptional",
            input: undefined,
            path: [${k}]
          });
        }

        if (${id}_present) {
          if (${id}.value === undefined) {
            newResult[${k}] = undefined;
          } else {
            newResult[${k}] = ${id}.value;
          }
        }

      `);
      } else {
        doc.write(`
        if (${id}.issues.length) {
          payload.issues = payload.issues.concat(${id}.issues.map(iss => ({
            ...iss,
            path: iss.path ? [${k}, ...iss.path] : [${k}]
          })));
        }
        
        if (${id}.value === undefined) {
          if (${k} in input) {
            newResult[${k}] = undefined;
          }
        } else {
          newResult[${k}] = ${id}.value;
        }
        
      `);
      }
    }
    doc.write(`payload.value = newResult;`);
    doc.write(`return payload;`);
    const fn = doc.compile();
    return (payload, ctx) => fn(shape, payload, ctx);
  }, "generateFastpass");
  let fastpass;
  const isObject2 = isObject;
  const jit = !globalConfig.jitless;
  const allowsEval2 = allowsEval;
  const fastEnabled = jit && allowsEval2.value;
  const catchall = def.catchall;
  let value;
  inst._zod.parse = (payload, ctx) => {
    value ?? (value = _normalized.value);
    const input = payload.value;
    if (!isObject2(input)) {
      payload.issues.push({
        expected: "object",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    if (jit && fastEnabled && ctx?.async === false && ctx.jitless !== true) {
      if (!fastpass)
        fastpass = generateFastpass(def.shape);
      payload = fastpass(payload, ctx);
      if (!catchall)
        return payload;
      return handleCatchall([], input, payload, ctx, value, inst);
    }
    return superParse(payload, ctx);
  };
});
function handleUnionResults(results, final, inst, ctx) {
  for (const result of results) {
    if (result.issues.length === 0) {
      final.value = result.value;
      return final;
    }
  }
  const nonaborted = results.filter((r2) => !aborted(r2));
  if (nonaborted.length === 1) {
    final.value = nonaborted[0].value;
    return nonaborted[0];
  }
  final.issues.push({
    code: "invalid_union",
    input: final.value,
    inst,
    errors: results.map((result) => result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
  });
  return final;
}
__name(handleUnionResults, "handleUnionResults");
var $ZodUnion = /* @__PURE__ */ $constructor("$ZodUnion", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "optin", () => def.options.some((o2) => o2._zod.optin === "optional") ? "optional" : void 0);
  defineLazy(inst._zod, "optout", () => def.options.some((o2) => o2._zod.optout === "optional") ? "optional" : void 0);
  defineLazy(inst._zod, "values", () => {
    if (def.options.every((o2) => o2._zod.values)) {
      return new Set(def.options.flatMap((option) => Array.from(option._zod.values)));
    }
    return void 0;
  });
  defineLazy(inst._zod, "pattern", () => {
    if (def.options.every((o2) => o2._zod.pattern)) {
      const patterns = def.options.map((o2) => o2._zod.pattern);
      return new RegExp(`^(${patterns.map((p) => cleanRegex(p.source)).join("|")})$`);
    }
    return void 0;
  });
  const first = def.options.length === 1 ? def.options[0]._zod.run : null;
  inst._zod.parse = (payload, ctx) => {
    if (first) {
      return first(payload, ctx);
    }
    let async = false;
    const results = [];
    for (const option of def.options) {
      const result = option._zod.run({
        value: payload.value,
        issues: []
      }, ctx);
      if (result instanceof Promise) {
        results.push(result);
        async = true;
      } else {
        if (result.issues.length === 0)
          return result;
        results.push(result);
      }
    }
    if (!async)
      return handleUnionResults(results, payload, inst, ctx);
    return Promise.all(results).then((results2) => {
      return handleUnionResults(results2, payload, inst, ctx);
    });
  };
});
var $ZodIntersection = /* @__PURE__ */ $constructor("$ZodIntersection", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    const left = def.left._zod.run({ value: input, issues: [] }, ctx);
    const right = def.right._zod.run({ value: input, issues: [] }, ctx);
    const async = left instanceof Promise || right instanceof Promise;
    if (async) {
      return Promise.all([left, right]).then(([left2, right2]) => {
        return handleIntersectionResults(payload, left2, right2);
      });
    }
    return handleIntersectionResults(payload, left, right);
  };
});
function mergeValues(a2, b) {
  if (a2 === b) {
    return { valid: true, data: a2 };
  }
  if (a2 instanceof Date && b instanceof Date && +a2 === +b) {
    return { valid: true, data: a2 };
  }
  if (isPlainObject(a2) && isPlainObject(b)) {
    const bKeys = Object.keys(b);
    const sharedKeys = Object.keys(a2).filter((key) => bKeys.indexOf(key) !== -1);
    const newObj = { ...a2, ...b };
    for (const key of sharedKeys) {
      const sharedValue = mergeValues(a2[key], b[key]);
      if (!sharedValue.valid) {
        return {
          valid: false,
          mergeErrorPath: [key, ...sharedValue.mergeErrorPath]
        };
      }
      newObj[key] = sharedValue.data;
    }
    return { valid: true, data: newObj };
  }
  if (Array.isArray(a2) && Array.isArray(b)) {
    if (a2.length !== b.length) {
      return { valid: false, mergeErrorPath: [] };
    }
    const newArray = [];
    for (let index = 0; index < a2.length; index++) {
      const itemA = a2[index];
      const itemB = b[index];
      const sharedValue = mergeValues(itemA, itemB);
      if (!sharedValue.valid) {
        return {
          valid: false,
          mergeErrorPath: [index, ...sharedValue.mergeErrorPath]
        };
      }
      newArray.push(sharedValue.data);
    }
    return { valid: true, data: newArray };
  }
  return { valid: false, mergeErrorPath: [] };
}
__name(mergeValues, "mergeValues");
function handleIntersectionResults(result, left, right) {
  const unrecKeys = /* @__PURE__ */ new Map();
  let unrecIssue;
  for (const iss of left.issues) {
    if (iss.code === "unrecognized_keys") {
      unrecIssue ?? (unrecIssue = iss);
      for (const k of iss.keys) {
        if (!unrecKeys.has(k))
          unrecKeys.set(k, {});
        unrecKeys.get(k).l = true;
      }
    } else {
      result.issues.push(iss);
    }
  }
  for (const iss of right.issues) {
    if (iss.code === "unrecognized_keys") {
      for (const k of iss.keys) {
        if (!unrecKeys.has(k))
          unrecKeys.set(k, {});
        unrecKeys.get(k).r = true;
      }
    } else {
      result.issues.push(iss);
    }
  }
  const bothKeys = [...unrecKeys].filter(([, f]) => f.l && f.r).map(([k]) => k);
  if (bothKeys.length && unrecIssue) {
    result.issues.push({ ...unrecIssue, keys: bothKeys });
  }
  if (aborted(result))
    return result;
  const merged = mergeValues(left.value, right.value);
  if (!merged.valid) {
    throw new Error(`Unmergable intersection. Error path: ${JSON.stringify(merged.mergeErrorPath)}`);
  }
  result.value = merged.data;
  return result;
}
__name(handleIntersectionResults, "handleIntersectionResults");
var $ZodTuple = /* @__PURE__ */ $constructor("$ZodTuple", (inst, def) => {
  $ZodType.init(inst, def);
  const items = def.items;
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    if (!Array.isArray(input)) {
      payload.issues.push({
        input,
        inst,
        expected: "tuple",
        code: "invalid_type"
      });
      return payload;
    }
    payload.value = [];
    const proms = [];
    const optinStart = getTupleOptStart(items, "optin");
    const optoutStart = getTupleOptStart(items, "optout");
    if (!def.rest) {
      if (input.length < optinStart) {
        payload.issues.push({
          code: "too_small",
          minimum: optinStart,
          inclusive: true,
          input,
          inst,
          origin: "array"
        });
        return payload;
      }
      if (input.length > items.length) {
        payload.issues.push({
          code: "too_big",
          maximum: items.length,
          inclusive: true,
          input,
          inst,
          origin: "array"
        });
      }
    }
    const itemResults = new Array(items.length);
    for (let i2 = 0; i2 < items.length; i2++) {
      const r2 = items[i2]._zod.run({ value: input[i2], issues: [] }, ctx);
      if (r2 instanceof Promise) {
        proms.push(r2.then((rr) => {
          itemResults[i2] = rr;
        }));
      } else {
        itemResults[i2] = r2;
      }
    }
    if (def.rest) {
      let i2 = items.length - 1;
      const rest = input.slice(items.length);
      for (const el of rest) {
        i2++;
        const result = def.rest._zod.run({ value: el, issues: [] }, ctx);
        if (result instanceof Promise) {
          proms.push(result.then((r2) => handleTupleResult(r2, payload, i2)));
        } else {
          handleTupleResult(result, payload, i2);
        }
      }
    }
    if (proms.length) {
      return Promise.all(proms).then(() => handleTupleResults(itemResults, payload, items, input, optoutStart));
    }
    return handleTupleResults(itemResults, payload, items, input, optoutStart);
  };
});
function getTupleOptStart(items, key) {
  for (let i2 = items.length - 1; i2 >= 0; i2--) {
    if (items[i2]._zod[key] !== "optional")
      return i2 + 1;
  }
  return 0;
}
__name(getTupleOptStart, "getTupleOptStart");
function handleTupleResult(result, final, index) {
  if (result.issues.length) {
    final.issues.push(...prefixIssues(index, result.issues));
  }
  final.value[index] = result.value;
}
__name(handleTupleResult, "handleTupleResult");
function handleTupleResults(itemResults, final, items, input, optoutStart) {
  for (let i2 = 0; i2 < items.length; i2++) {
    const r2 = itemResults[i2];
    const isPresent = i2 < input.length;
    if (r2.issues.length) {
      if (!isPresent && i2 >= optoutStart) {
        final.value.length = i2;
        break;
      }
      final.issues.push(...prefixIssues(i2, r2.issues));
    }
    final.value[i2] = r2.value;
  }
  for (let i2 = final.value.length - 1; i2 >= input.length; i2--) {
    if (items[i2]._zod.optout === "optional" && final.value[i2] === void 0) {
      final.value.length = i2;
    } else {
      break;
    }
  }
  return final;
}
__name(handleTupleResults, "handleTupleResults");
var $ZodEnum = /* @__PURE__ */ $constructor("$ZodEnum", (inst, def) => {
  $ZodType.init(inst, def);
  const values = getEnumValues(def.entries);
  const valuesSet = new Set(values);
  inst._zod.values = valuesSet;
  inst._zod.pattern = new RegExp(`^(${values.filter((k) => propertyKeyTypes.has(typeof k)).map((o2) => typeof o2 === "string" ? escapeRegex(o2) : o2.toString()).join("|")})$`);
  inst._zod.parse = (payload, _ctx) => {
    const input = payload.value;
    if (valuesSet.has(input)) {
      return payload;
    }
    payload.issues.push({
      code: "invalid_value",
      values,
      input,
      inst
    });
    return payload;
  };
});
var $ZodLiteral = /* @__PURE__ */ $constructor("$ZodLiteral", (inst, def) => {
  $ZodType.init(inst, def);
  if (def.values.length === 0) {
    throw new Error("Cannot create literal schema with no valid values");
  }
  const values = new Set(def.values);
  inst._zod.values = values;
  inst._zod.pattern = new RegExp(`^(${def.values.map((o2) => typeof o2 === "string" ? escapeRegex(o2) : o2 ? escapeRegex(o2.toString()) : String(o2)).join("|")})$`);
  inst._zod.parse = (payload, _ctx) => {
    const input = payload.value;
    if (values.has(input)) {
      return payload;
    }
    payload.issues.push({
      code: "invalid_value",
      values: def.values,
      input,
      inst
    });
    return payload;
  };
});
var $ZodTransform = /* @__PURE__ */ $constructor("$ZodTransform", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      throw new $ZodEncodeError(inst.constructor.name);
    }
    const _out = def.transform(payload.value, payload);
    if (ctx.async) {
      const output = _out instanceof Promise ? _out : Promise.resolve(_out);
      return output.then((output2) => {
        payload.value = output2;
        payload.fallback = true;
        return payload;
      });
    }
    if (_out instanceof Promise) {
      throw new $ZodAsyncError();
    }
    payload.value = _out;
    payload.fallback = true;
    return payload;
  };
});
function handleOptionalResult(result, input) {
  if (input === void 0 && (result.issues.length || result.fallback)) {
    return { issues: [], value: void 0 };
  }
  return result;
}
__name(handleOptionalResult, "handleOptionalResult");
var $ZodOptional = /* @__PURE__ */ $constructor("$ZodOptional", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  inst._zod.optout = "optional";
  defineLazy(inst._zod, "values", () => {
    return def.innerType._zod.values ? /* @__PURE__ */ new Set([...def.innerType._zod.values, void 0]) : void 0;
  });
  defineLazy(inst._zod, "pattern", () => {
    const pattern = def.innerType._zod.pattern;
    return pattern ? new RegExp(`^(${cleanRegex(pattern.source)})?$`) : void 0;
  });
  inst._zod.parse = (payload, ctx) => {
    if (def.innerType._zod.optin === "optional") {
      const input = payload.value;
      const result = def.innerType._zod.run(payload, ctx);
      if (result instanceof Promise)
        return result.then((r2) => handleOptionalResult(r2, input));
      return handleOptionalResult(result, input);
    }
    if (payload.value === void 0) {
      return payload;
    }
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodExactOptional = /* @__PURE__ */ $constructor("$ZodExactOptional", (inst, def) => {
  $ZodOptional.init(inst, def);
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  defineLazy(inst._zod, "pattern", () => def.innerType._zod.pattern);
  inst._zod.parse = (payload, ctx) => {
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodNullable = /* @__PURE__ */ $constructor("$ZodNullable", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "optin", () => def.innerType._zod.optin);
  defineLazy(inst._zod, "optout", () => def.innerType._zod.optout);
  defineLazy(inst._zod, "pattern", () => {
    const pattern = def.innerType._zod.pattern;
    return pattern ? new RegExp(`^(${cleanRegex(pattern.source)}|null)$`) : void 0;
  });
  defineLazy(inst._zod, "values", () => {
    return def.innerType._zod.values ? /* @__PURE__ */ new Set([...def.innerType._zod.values, null]) : void 0;
  });
  inst._zod.parse = (payload, ctx) => {
    if (payload.value === null)
      return payload;
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodDefault = /* @__PURE__ */ $constructor("$ZodDefault", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      return def.innerType._zod.run(payload, ctx);
    }
    if (payload.value === void 0) {
      payload.value = def.defaultValue;
      return payload;
    }
    const result = def.innerType._zod.run(payload, ctx);
    if (result instanceof Promise) {
      return result.then((result2) => handleDefaultResult(result2, def));
    }
    return handleDefaultResult(result, def);
  };
});
function handleDefaultResult(payload, def) {
  if (payload.value === void 0) {
    payload.value = def.defaultValue;
  }
  return payload;
}
__name(handleDefaultResult, "handleDefaultResult");
var $ZodPrefault = /* @__PURE__ */ $constructor("$ZodPrefault", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      return def.innerType._zod.run(payload, ctx);
    }
    if (payload.value === void 0) {
      payload.value = def.defaultValue;
    }
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodNonOptional = /* @__PURE__ */ $constructor("$ZodNonOptional", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "values", () => {
    const v = def.innerType._zod.values;
    return v ? new Set([...v].filter((x) => x !== void 0)) : void 0;
  });
  inst._zod.parse = (payload, ctx) => {
    const result = def.innerType._zod.run(payload, ctx);
    if (result instanceof Promise) {
      return result.then((result2) => handleNonOptionalResult(result2, inst));
    }
    return handleNonOptionalResult(result, inst);
  };
});
function handleNonOptionalResult(payload, inst) {
  if (!payload.issues.length && payload.value === void 0) {
    payload.issues.push({
      code: "invalid_type",
      expected: "nonoptional",
      input: payload.value,
      inst
    });
  }
  return payload;
}
__name(handleNonOptionalResult, "handleNonOptionalResult");
var $ZodCatch = /* @__PURE__ */ $constructor("$ZodCatch", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  defineLazy(inst._zod, "optout", () => def.innerType._zod.optout);
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      return def.innerType._zod.run(payload, ctx);
    }
    const result = def.innerType._zod.run(payload, ctx);
    if (result instanceof Promise) {
      return result.then((result2) => {
        payload.value = result2.value;
        if (result2.issues.length) {
          payload.value = def.catchValue({
            ...payload,
            error: {
              issues: result2.issues.map((iss) => finalizeIssue(iss, ctx, config()))
            },
            input: payload.value
          });
          payload.issues = [];
          payload.fallback = true;
        }
        return payload;
      });
    }
    payload.value = result.value;
    if (result.issues.length) {
      payload.value = def.catchValue({
        ...payload,
        error: {
          issues: result.issues.map((iss) => finalizeIssue(iss, ctx, config()))
        },
        input: payload.value
      });
      payload.issues = [];
      payload.fallback = true;
    }
    return payload;
  };
});
var $ZodPipe = /* @__PURE__ */ $constructor("$ZodPipe", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "values", () => def.in._zod.values);
  defineLazy(inst._zod, "optin", () => def.in._zod.optin);
  defineLazy(inst._zod, "optout", () => def.out._zod.optout);
  defineLazy(inst._zod, "propValues", () => def.in._zod.propValues);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      const right = def.out._zod.run(payload, ctx);
      if (right instanceof Promise) {
        return right.then((right2) => handlePipeResult(right2, def.in, ctx));
      }
      return handlePipeResult(right, def.in, ctx);
    }
    const left = def.in._zod.run(payload, ctx);
    if (left instanceof Promise) {
      return left.then((left2) => handlePipeResult(left2, def.out, ctx));
    }
    return handlePipeResult(left, def.out, ctx);
  };
});
function handlePipeResult(left, next, ctx) {
  if (left.issues.length) {
    left.aborted = true;
    return left;
  }
  return next._zod.run({ value: left.value, issues: left.issues, fallback: left.fallback }, ctx);
}
__name(handlePipeResult, "handlePipeResult");
var $ZodReadonly = /* @__PURE__ */ $constructor("$ZodReadonly", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "propValues", () => def.innerType._zod.propValues);
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  defineLazy(inst._zod, "optin", () => def.innerType?._zod?.optin);
  defineLazy(inst._zod, "optout", () => def.innerType?._zod?.optout);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      return def.innerType._zod.run(payload, ctx);
    }
    const result = def.innerType._zod.run(payload, ctx);
    if (result instanceof Promise) {
      return result.then(handleReadonlyResult);
    }
    return handleReadonlyResult(result);
  };
});
function handleReadonlyResult(payload) {
  payload.value = Object.freeze(payload.value);
  return payload;
}
__name(handleReadonlyResult, "handleReadonlyResult");
var $ZodLazy = /* @__PURE__ */ $constructor("$ZodLazy", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "innerType", () => {
    const d = def;
    if (!d._cachedInner)
      d._cachedInner = def.getter();
    return d._cachedInner;
  });
  defineLazy(inst._zod, "pattern", () => inst._zod.innerType?._zod?.pattern);
  defineLazy(inst._zod, "propValues", () => inst._zod.innerType?._zod?.propValues);
  defineLazy(inst._zod, "optin", () => inst._zod.innerType?._zod?.optin ?? void 0);
  defineLazy(inst._zod, "optout", () => inst._zod.innerType?._zod?.optout ?? void 0);
  inst._zod.parse = (payload, ctx) => {
    const inner = inst._zod.innerType;
    return inner._zod.run(payload, ctx);
  };
});
var $ZodCustom = /* @__PURE__ */ $constructor("$ZodCustom", (inst, def) => {
  $ZodCheck.init(inst, def);
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, _) => {
    return payload;
  };
  inst._zod.check = (payload) => {
    const input = payload.value;
    const r2 = def.fn(input);
    if (r2 instanceof Promise) {
      return r2.then((r3) => handleRefineResult(r3, payload, input, inst));
    }
    handleRefineResult(r2, payload, input, inst);
    return;
  };
});
function handleRefineResult(result, payload, input, inst) {
  if (!result) {
    const _iss = {
      code: "custom",
      input,
      inst,
      // incorporates params.error into issue reporting
      path: [...inst._zod.def.path ?? []],
      // incorporates params.error into issue reporting
      continue: !inst._zod.def.abort
      // params: inst._zod.def.params,
    };
    if (inst._zod.def.params)
      _iss.params = inst._zod.def.params;
    payload.issues.push(issue(_iss));
  }
}
__name(handleRefineResult, "handleRefineResult");

// node_modules/zod/v4/core/registries.js
var _a2;
var $output = Symbol("ZodOutput");
var $input = Symbol("ZodInput");
var $ZodRegistry = class {
  static {
    __name(this, "$ZodRegistry");
  }
  constructor() {
    this._map = /* @__PURE__ */ new WeakMap();
    this._idmap = /* @__PURE__ */ new Map();
  }
  add(schema, ..._meta) {
    const meta2 = _meta[0];
    this._map.set(schema, meta2);
    if (meta2 && typeof meta2 === "object" && "id" in meta2) {
      this._idmap.set(meta2.id, schema);
    }
    return this;
  }
  clear() {
    this._map = /* @__PURE__ */ new WeakMap();
    this._idmap = /* @__PURE__ */ new Map();
    return this;
  }
  remove(schema) {
    const meta2 = this._map.get(schema);
    if (meta2 && typeof meta2 === "object" && "id" in meta2) {
      this._idmap.delete(meta2.id);
    }
    this._map.delete(schema);
    return this;
  }
  get(schema) {
    const p = schema._zod.parent;
    if (p) {
      const pm = { ...this.get(p) ?? {} };
      delete pm.id;
      const f = { ...pm, ...this._map.get(schema) };
      return Object.keys(f).length ? f : void 0;
    }
    return this._map.get(schema);
  }
  has(schema) {
    return this._map.has(schema);
  }
};
function registry() {
  return new $ZodRegistry();
}
__name(registry, "registry");
(_a2 = globalThis).__zod_globalRegistry ?? (_a2.__zod_globalRegistry = registry());
var globalRegistry = globalThis.__zod_globalRegistry;

// node_modules/zod/v4/core/api.js
// @__NO_SIDE_EFFECTS__
function _string(Class2, params) {
  return new Class2({
    type: "string",
    ...normalizeParams(params)
  });
}
__name(_string, "_string");
// @__NO_SIDE_EFFECTS__
function _email(Class2, params) {
  return new Class2({
    type: "string",
    format: "email",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
__name(_email, "_email");
// @__NO_SIDE_EFFECTS__
function _guid(Class2, params) {
  return new Class2({
    type: "string",
    format: "guid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
__name(_guid, "_guid");
// @__NO_SIDE_EFFECTS__
function _uuid(Class2, params) {
  return new Class2({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
__name(_uuid, "_uuid");
// @__NO_SIDE_EFFECTS__
function _uuidv4(Class2, params) {
  return new Class2({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    version: "v4",
    ...normalizeParams(params)
  });
}
__name(_uuidv4, "_uuidv4");
// @__NO_SIDE_EFFECTS__
function _uuidv6(Class2, params) {
  return new Class2({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    version: "v6",
    ...normalizeParams(params)
  });
}
__name(_uuidv6, "_uuidv6");
// @__NO_SIDE_EFFECTS__
function _uuidv7(Class2, params) {
  return new Class2({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    version: "v7",
    ...normalizeParams(params)
  });
}
__name(_uuidv7, "_uuidv7");
// @__NO_SIDE_EFFECTS__
function _url(Class2, params) {
  return new Class2({
    type: "string",
    format: "url",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
__name(_url, "_url");
// @__NO_SIDE_EFFECTS__
function _emoji2(Class2, params) {
  return new Class2({
    type: "string",
    format: "emoji",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
__name(_emoji2, "_emoji");
// @__NO_SIDE_EFFECTS__
function _nanoid(Class2, params) {
  return new Class2({
    type: "string",
    format: "nanoid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
__name(_nanoid, "_nanoid");
// @__NO_SIDE_EFFECTS__
function _cuid(Class2, params) {
  return new Class2({
    type: "string",
    format: "cuid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
__name(_cuid, "_cuid");
// @__NO_SIDE_EFFECTS__
function _cuid2(Class2, params) {
  return new Class2({
    type: "string",
    format: "cuid2",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
__name(_cuid2, "_cuid2");
// @__NO_SIDE_EFFECTS__
function _ulid(Class2, params) {
  return new Class2({
    type: "string",
    format: "ulid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
__name(_ulid, "_ulid");
// @__NO_SIDE_EFFECTS__
function _xid(Class2, params) {
  return new Class2({
    type: "string",
    format: "xid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
__name(_xid, "_xid");
// @__NO_SIDE_EFFECTS__
function _ksuid(Class2, params) {
  return new Class2({
    type: "string",
    format: "ksuid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
__name(_ksuid, "_ksuid");
// @__NO_SIDE_EFFECTS__
function _ipv4(Class2, params) {
  return new Class2({
    type: "string",
    format: "ipv4",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
__name(_ipv4, "_ipv4");
// @__NO_SIDE_EFFECTS__
function _ipv6(Class2, params) {
  return new Class2({
    type: "string",
    format: "ipv6",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
__name(_ipv6, "_ipv6");
// @__NO_SIDE_EFFECTS__
function _cidrv4(Class2, params) {
  return new Class2({
    type: "string",
    format: "cidrv4",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
__name(_cidrv4, "_cidrv4");
// @__NO_SIDE_EFFECTS__
function _cidrv6(Class2, params) {
  return new Class2({
    type: "string",
    format: "cidrv6",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
__name(_cidrv6, "_cidrv6");
// @__NO_SIDE_EFFECTS__
function _base64(Class2, params) {
  return new Class2({
    type: "string",
    format: "base64",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
__name(_base64, "_base64");
// @__NO_SIDE_EFFECTS__
function _base64url(Class2, params) {
  return new Class2({
    type: "string",
    format: "base64url",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
__name(_base64url, "_base64url");
// @__NO_SIDE_EFFECTS__
function _e164(Class2, params) {
  return new Class2({
    type: "string",
    format: "e164",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
__name(_e164, "_e164");
// @__NO_SIDE_EFFECTS__
function _jwt(Class2, params) {
  return new Class2({
    type: "string",
    format: "jwt",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
__name(_jwt, "_jwt");
// @__NO_SIDE_EFFECTS__
function _isoDateTime(Class2, params) {
  return new Class2({
    type: "string",
    format: "datetime",
    check: "string_format",
    offset: false,
    local: false,
    precision: null,
    ...normalizeParams(params)
  });
}
__name(_isoDateTime, "_isoDateTime");
// @__NO_SIDE_EFFECTS__
function _isoDate(Class2, params) {
  return new Class2({
    type: "string",
    format: "date",
    check: "string_format",
    ...normalizeParams(params)
  });
}
__name(_isoDate, "_isoDate");
// @__NO_SIDE_EFFECTS__
function _isoTime(Class2, params) {
  return new Class2({
    type: "string",
    format: "time",
    check: "string_format",
    precision: null,
    ...normalizeParams(params)
  });
}
__name(_isoTime, "_isoTime");
// @__NO_SIDE_EFFECTS__
function _isoDuration(Class2, params) {
  return new Class2({
    type: "string",
    format: "duration",
    check: "string_format",
    ...normalizeParams(params)
  });
}
__name(_isoDuration, "_isoDuration");
// @__NO_SIDE_EFFECTS__
function _number(Class2, params) {
  return new Class2({
    type: "number",
    checks: [],
    ...normalizeParams(params)
  });
}
__name(_number, "_number");
// @__NO_SIDE_EFFECTS__
function _int(Class2, params) {
  return new Class2({
    type: "number",
    check: "number_format",
    abort: false,
    format: "safeint",
    ...normalizeParams(params)
  });
}
__name(_int, "_int");
// @__NO_SIDE_EFFECTS__
function _boolean(Class2, params) {
  return new Class2({
    type: "boolean",
    ...normalizeParams(params)
  });
}
__name(_boolean, "_boolean");
// @__NO_SIDE_EFFECTS__
function _unknown(Class2) {
  return new Class2({
    type: "unknown"
  });
}
__name(_unknown, "_unknown");
// @__NO_SIDE_EFFECTS__
function _never(Class2, params) {
  return new Class2({
    type: "never",
    ...normalizeParams(params)
  });
}
__name(_never, "_never");
// @__NO_SIDE_EFFECTS__
function _lt(value, params) {
  return new $ZodCheckLessThan({
    check: "less_than",
    ...normalizeParams(params),
    value,
    inclusive: false
  });
}
__name(_lt, "_lt");
// @__NO_SIDE_EFFECTS__
function _lte(value, params) {
  return new $ZodCheckLessThan({
    check: "less_than",
    ...normalizeParams(params),
    value,
    inclusive: true
  });
}
__name(_lte, "_lte");
// @__NO_SIDE_EFFECTS__
function _gt(value, params) {
  return new $ZodCheckGreaterThan({
    check: "greater_than",
    ...normalizeParams(params),
    value,
    inclusive: false
  });
}
__name(_gt, "_gt");
// @__NO_SIDE_EFFECTS__
function _gte(value, params) {
  return new $ZodCheckGreaterThan({
    check: "greater_than",
    ...normalizeParams(params),
    value,
    inclusive: true
  });
}
__name(_gte, "_gte");
// @__NO_SIDE_EFFECTS__
function _multipleOf(value, params) {
  return new $ZodCheckMultipleOf({
    check: "multiple_of",
    ...normalizeParams(params),
    value
  });
}
__name(_multipleOf, "_multipleOf");
// @__NO_SIDE_EFFECTS__
function _maxLength(maximum, params) {
  const ch = new $ZodCheckMaxLength({
    check: "max_length",
    ...normalizeParams(params),
    maximum
  });
  return ch;
}
__name(_maxLength, "_maxLength");
// @__NO_SIDE_EFFECTS__
function _minLength(minimum, params) {
  return new $ZodCheckMinLength({
    check: "min_length",
    ...normalizeParams(params),
    minimum
  });
}
__name(_minLength, "_minLength");
// @__NO_SIDE_EFFECTS__
function _length(length, params) {
  return new $ZodCheckLengthEquals({
    check: "length_equals",
    ...normalizeParams(params),
    length
  });
}
__name(_length, "_length");
// @__NO_SIDE_EFFECTS__
function _regex(pattern, params) {
  return new $ZodCheckRegex({
    check: "string_format",
    format: "regex",
    ...normalizeParams(params),
    pattern
  });
}
__name(_regex, "_regex");
// @__NO_SIDE_EFFECTS__
function _lowercase(params) {
  return new $ZodCheckLowerCase({
    check: "string_format",
    format: "lowercase",
    ...normalizeParams(params)
  });
}
__name(_lowercase, "_lowercase");
// @__NO_SIDE_EFFECTS__
function _uppercase(params) {
  return new $ZodCheckUpperCase({
    check: "string_format",
    format: "uppercase",
    ...normalizeParams(params)
  });
}
__name(_uppercase, "_uppercase");
// @__NO_SIDE_EFFECTS__
function _includes(includes, params) {
  return new $ZodCheckIncludes({
    check: "string_format",
    format: "includes",
    ...normalizeParams(params),
    includes
  });
}
__name(_includes, "_includes");
// @__NO_SIDE_EFFECTS__
function _startsWith(prefix, params) {
  return new $ZodCheckStartsWith({
    check: "string_format",
    format: "starts_with",
    ...normalizeParams(params),
    prefix
  });
}
__name(_startsWith, "_startsWith");
// @__NO_SIDE_EFFECTS__
function _endsWith(suffix, params) {
  return new $ZodCheckEndsWith({
    check: "string_format",
    format: "ends_with",
    ...normalizeParams(params),
    suffix
  });
}
__name(_endsWith, "_endsWith");
// @__NO_SIDE_EFFECTS__
function _overwrite(tx) {
  return new $ZodCheckOverwrite({
    check: "overwrite",
    tx
  });
}
__name(_overwrite, "_overwrite");
// @__NO_SIDE_EFFECTS__
function _normalize(form) {
  return /* @__PURE__ */ _overwrite((input) => input.normalize(form));
}
__name(_normalize, "_normalize");
// @__NO_SIDE_EFFECTS__
function _trim() {
  return /* @__PURE__ */ _overwrite((input) => input.trim());
}
__name(_trim, "_trim");
// @__NO_SIDE_EFFECTS__
function _toLowerCase() {
  return /* @__PURE__ */ _overwrite((input) => input.toLowerCase());
}
__name(_toLowerCase, "_toLowerCase");
// @__NO_SIDE_EFFECTS__
function _toUpperCase() {
  return /* @__PURE__ */ _overwrite((input) => input.toUpperCase());
}
__name(_toUpperCase, "_toUpperCase");
// @__NO_SIDE_EFFECTS__
function _slugify() {
  return /* @__PURE__ */ _overwrite((input) => slugify(input));
}
__name(_slugify, "_slugify");
// @__NO_SIDE_EFFECTS__
function _array(Class2, element, params) {
  return new Class2({
    type: "array",
    element,
    // get element() {
    //   return element;
    // },
    ...normalizeParams(params)
  });
}
__name(_array, "_array");
// @__NO_SIDE_EFFECTS__
function _custom(Class2, fn, _params) {
  const norm = normalizeParams(_params);
  norm.abort ?? (norm.abort = true);
  const schema = new Class2({
    type: "custom",
    check: "custom",
    fn,
    ...norm
  });
  return schema;
}
__name(_custom, "_custom");
// @__NO_SIDE_EFFECTS__
function _refine(Class2, fn, _params) {
  const schema = new Class2({
    type: "custom",
    check: "custom",
    fn,
    ...normalizeParams(_params)
  });
  return schema;
}
__name(_refine, "_refine");
// @__NO_SIDE_EFFECTS__
function _superRefine(fn, params) {
  const ch = /* @__PURE__ */ _check((payload) => {
    payload.addIssue = (issue2) => {
      if (typeof issue2 === "string") {
        payload.issues.push(issue(issue2, payload.value, ch._zod.def));
      } else {
        const _issue = issue2;
        if (_issue.fatal)
          _issue.continue = false;
        _issue.code ?? (_issue.code = "custom");
        _issue.input ?? (_issue.input = payload.value);
        _issue.inst ?? (_issue.inst = ch);
        _issue.continue ?? (_issue.continue = !ch._zod.def.abort);
        payload.issues.push(issue(_issue));
      }
    };
    return fn(payload.value, payload);
  }, params);
  return ch;
}
__name(_superRefine, "_superRefine");
// @__NO_SIDE_EFFECTS__
function _check(fn, params) {
  const ch = new $ZodCheck({
    check: "custom",
    ...normalizeParams(params)
  });
  ch._zod.check = fn;
  return ch;
}
__name(_check, "_check");

// node_modules/zod/v4/core/to-json-schema.js
function initializeContext(params) {
  let target = params?.target ?? "draft-2020-12";
  if (target === "draft-4")
    target = "draft-04";
  if (target === "draft-7")
    target = "draft-07";
  return {
    processors: params.processors ?? {},
    metadataRegistry: params?.metadata ?? globalRegistry,
    target,
    unrepresentable: params?.unrepresentable ?? "throw",
    override: params?.override ?? (() => {
    }),
    io: params?.io ?? "output",
    counter: 0,
    seen: /* @__PURE__ */ new Map(),
    cycles: params?.cycles ?? "ref",
    reused: params?.reused ?? "inline",
    external: params?.external ?? void 0
  };
}
__name(initializeContext, "initializeContext");
function process(schema, ctx, _params = { path: [], schemaPath: [] }) {
  var _a3;
  const def = schema._zod.def;
  const seen = ctx.seen.get(schema);
  if (seen) {
    seen.count++;
    const isCycle = _params.schemaPath.includes(schema);
    if (isCycle) {
      seen.cycle = _params.path;
    }
    return seen.schema;
  }
  const result = { schema: {}, count: 1, cycle: void 0, path: _params.path };
  ctx.seen.set(schema, result);
  const overrideSchema = schema._zod.toJSONSchema?.();
  if (overrideSchema) {
    result.schema = overrideSchema;
  } else {
    const params = {
      ..._params,
      schemaPath: [..._params.schemaPath, schema],
      path: _params.path
    };
    if (schema._zod.processJSONSchema) {
      schema._zod.processJSONSchema(ctx, result.schema, params);
    } else {
      const _json = result.schema;
      const processor = ctx.processors[def.type];
      if (!processor) {
        throw new Error(`[toJSONSchema]: Non-representable type encountered: ${def.type}`);
      }
      processor(schema, ctx, _json, params);
    }
    const parent = schema._zod.parent;
    if (parent) {
      if (!result.ref)
        result.ref = parent;
      process(parent, ctx, params);
      ctx.seen.get(parent).isParent = true;
    }
  }
  const meta2 = ctx.metadataRegistry.get(schema);
  if (meta2)
    Object.assign(result.schema, meta2);
  if (ctx.io === "input" && isTransforming(schema)) {
    delete result.schema.examples;
    delete result.schema.default;
  }
  if (ctx.io === "input" && "_prefault" in result.schema)
    (_a3 = result.schema).default ?? (_a3.default = result.schema._prefault);
  delete result.schema._prefault;
  const _result = ctx.seen.get(schema);
  return _result.schema;
}
__name(process, "process");
function extractDefs(ctx, schema) {
  const root = ctx.seen.get(schema);
  if (!root)
    throw new Error("Unprocessed schema. This is a bug in Zod.");
  const idToSchema = /* @__PURE__ */ new Map();
  for (const entry of ctx.seen.entries()) {
    const id = ctx.metadataRegistry.get(entry[0])?.id;
    if (id) {
      const existing = idToSchema.get(id);
      if (existing && existing !== entry[0]) {
        throw new Error(`Duplicate schema id "${id}" detected during JSON Schema conversion. Two different schemas cannot share the same id when converted together.`);
      }
      idToSchema.set(id, entry[0]);
    }
  }
  const makeURI = /* @__PURE__ */ __name((entry) => {
    const defsSegment = ctx.target === "draft-2020-12" ? "$defs" : "definitions";
    if (ctx.external) {
      const externalId = ctx.external.registry.get(entry[0])?.id;
      const uriGenerator = ctx.external.uri ?? ((id2) => id2);
      if (externalId) {
        return { ref: uriGenerator(externalId) };
      }
      const id = entry[1].defId ?? entry[1].schema.id ?? `schema${ctx.counter++}`;
      entry[1].defId = id;
      return { defId: id, ref: `${uriGenerator("__shared")}#/${defsSegment}/${id}` };
    }
    if (entry[1] === root) {
      return { ref: "#" };
    }
    const uriPrefix = `#`;
    const defUriPrefix = `${uriPrefix}/${defsSegment}/`;
    const defId = entry[1].schema.id ?? `__schema${ctx.counter++}`;
    return { defId, ref: defUriPrefix + defId };
  }, "makeURI");
  const extractToDef = /* @__PURE__ */ __name((entry) => {
    if (entry[1].schema.$ref) {
      return;
    }
    const seen = entry[1];
    const { ref, defId } = makeURI(entry);
    seen.def = { ...seen.schema };
    if (defId)
      seen.defId = defId;
    const schema2 = seen.schema;
    for (const key in schema2) {
      delete schema2[key];
    }
    schema2.$ref = ref;
  }, "extractToDef");
  if (ctx.cycles === "throw") {
    for (const entry of ctx.seen.entries()) {
      const seen = entry[1];
      if (seen.cycle) {
        throw new Error(`Cycle detected: #/${seen.cycle?.join("/")}/<root>

Set the \`cycles\` parameter to \`"ref"\` to resolve cyclical schemas with defs.`);
      }
    }
  }
  for (const entry of ctx.seen.entries()) {
    const seen = entry[1];
    if (schema === entry[0]) {
      extractToDef(entry);
      continue;
    }
    if (ctx.external) {
      const ext = ctx.external.registry.get(entry[0])?.id;
      if (schema !== entry[0] && ext) {
        extractToDef(entry);
        continue;
      }
    }
    const id = ctx.metadataRegistry.get(entry[0])?.id;
    if (id) {
      extractToDef(entry);
      continue;
    }
    if (seen.cycle) {
      extractToDef(entry);
      continue;
    }
    if (seen.count > 1) {
      if (ctx.reused === "ref") {
        extractToDef(entry);
        continue;
      }
    }
  }
}
__name(extractDefs, "extractDefs");
function finalize(ctx, schema) {
  const root = ctx.seen.get(schema);
  if (!root)
    throw new Error("Unprocessed schema. This is a bug in Zod.");
  const flattenRef = /* @__PURE__ */ __name((zodSchema) => {
    const seen = ctx.seen.get(zodSchema);
    if (seen.ref === null)
      return;
    const schema2 = seen.def ?? seen.schema;
    const _cached2 = { ...schema2 };
    const ref = seen.ref;
    seen.ref = null;
    if (ref) {
      flattenRef(ref);
      const refSeen = ctx.seen.get(ref);
      const refSchema = refSeen.schema;
      if (refSchema.$ref && (ctx.target === "draft-07" || ctx.target === "draft-04" || ctx.target === "openapi-3.0")) {
        schema2.allOf = schema2.allOf ?? [];
        schema2.allOf.push(refSchema);
      } else {
        Object.assign(schema2, refSchema);
      }
      Object.assign(schema2, _cached2);
      const isParentRef = zodSchema._zod.parent === ref;
      if (isParentRef) {
        for (const key in schema2) {
          if (key === "$ref" || key === "allOf")
            continue;
          if (!(key in _cached2)) {
            delete schema2[key];
          }
        }
      }
      if (refSchema.$ref && refSeen.def) {
        for (const key in schema2) {
          if (key === "$ref" || key === "allOf")
            continue;
          if (key in refSeen.def && JSON.stringify(schema2[key]) === JSON.stringify(refSeen.def[key])) {
            delete schema2[key];
          }
        }
      }
    }
    const parent = zodSchema._zod.parent;
    if (parent && parent !== ref) {
      flattenRef(parent);
      const parentSeen = ctx.seen.get(parent);
      if (parentSeen?.schema.$ref) {
        schema2.$ref = parentSeen.schema.$ref;
        if (parentSeen.def) {
          for (const key in schema2) {
            if (key === "$ref" || key === "allOf")
              continue;
            if (key in parentSeen.def && JSON.stringify(schema2[key]) === JSON.stringify(parentSeen.def[key])) {
              delete schema2[key];
            }
          }
        }
      }
    }
    ctx.override({
      zodSchema,
      jsonSchema: schema2,
      path: seen.path ?? []
    });
  }, "flattenRef");
  for (const entry of [...ctx.seen.entries()].reverse()) {
    flattenRef(entry[0]);
  }
  const result = {};
  if (ctx.target === "draft-2020-12") {
    result.$schema = "https://json-schema.org/draft/2020-12/schema";
  } else if (ctx.target === "draft-07") {
    result.$schema = "http://json-schema.org/draft-07/schema#";
  } else if (ctx.target === "draft-04") {
    result.$schema = "http://json-schema.org/draft-04/schema#";
  } else if (ctx.target === "openapi-3.0") {
  } else {
  }
  if (ctx.external?.uri) {
    const id = ctx.external.registry.get(schema)?.id;
    if (!id)
      throw new Error("Schema is missing an `id` property");
    result.$id = ctx.external.uri(id);
  }
  Object.assign(result, root.def ?? root.schema);
  const rootMetaId = ctx.metadataRegistry.get(schema)?.id;
  if (rootMetaId !== void 0 && result.id === rootMetaId)
    delete result.id;
  const defs = ctx.external?.defs ?? {};
  for (const entry of ctx.seen.entries()) {
    const seen = entry[1];
    if (seen.def && seen.defId) {
      if (seen.def.id === seen.defId)
        delete seen.def.id;
      defs[seen.defId] = seen.def;
    }
  }
  if (ctx.external) {
  } else {
    if (Object.keys(defs).length > 0) {
      if (ctx.target === "draft-2020-12") {
        result.$defs = defs;
      } else {
        result.definitions = defs;
      }
    }
  }
  try {
    const finalized = JSON.parse(JSON.stringify(result));
    Object.defineProperty(finalized, "~standard", {
      value: {
        ...schema["~standard"],
        jsonSchema: {
          input: createStandardJSONSchemaMethod(schema, "input", ctx.processors),
          output: createStandardJSONSchemaMethod(schema, "output", ctx.processors)
        }
      },
      enumerable: false,
      writable: false
    });
    return finalized;
  } catch (_err) {
    throw new Error("Error converting schema to JSON.");
  }
}
__name(finalize, "finalize");
function isTransforming(_schema, _ctx) {
  const ctx = _ctx ?? { seen: /* @__PURE__ */ new Set() };
  if (ctx.seen.has(_schema))
    return false;
  ctx.seen.add(_schema);
  const def = _schema._zod.def;
  if (def.type === "transform")
    return true;
  if (def.type === "array")
    return isTransforming(def.element, ctx);
  if (def.type === "set")
    return isTransforming(def.valueType, ctx);
  if (def.type === "lazy")
    return isTransforming(def.getter(), ctx);
  if (def.type === "promise" || def.type === "optional" || def.type === "nonoptional" || def.type === "nullable" || def.type === "readonly" || def.type === "default" || def.type === "prefault") {
    return isTransforming(def.innerType, ctx);
  }
  if (def.type === "intersection") {
    return isTransforming(def.left, ctx) || isTransforming(def.right, ctx);
  }
  if (def.type === "record" || def.type === "map") {
    return isTransforming(def.keyType, ctx) || isTransforming(def.valueType, ctx);
  }
  if (def.type === "pipe") {
    if (_schema._zod.traits.has("$ZodCodec"))
      return true;
    return isTransforming(def.in, ctx) || isTransforming(def.out, ctx);
  }
  if (def.type === "object") {
    for (const key in def.shape) {
      if (isTransforming(def.shape[key], ctx))
        return true;
    }
    return false;
  }
  if (def.type === "union") {
    for (const option of def.options) {
      if (isTransforming(option, ctx))
        return true;
    }
    return false;
  }
  if (def.type === "tuple") {
    for (const item2 of def.items) {
      if (isTransforming(item2, ctx))
        return true;
    }
    if (def.rest && isTransforming(def.rest, ctx))
      return true;
    return false;
  }
  return false;
}
__name(isTransforming, "isTransforming");
var createToJSONSchemaMethod = /* @__PURE__ */ __name((schema, processors = {}) => (params) => {
  const ctx = initializeContext({ ...params, processors });
  process(schema, ctx);
  extractDefs(ctx, schema);
  return finalize(ctx, schema);
}, "createToJSONSchemaMethod");
var createStandardJSONSchemaMethod = /* @__PURE__ */ __name((schema, io, processors = {}) => (params) => {
  const { libraryOptions, target } = params ?? {};
  const ctx = initializeContext({ ...libraryOptions ?? {}, target, io, processors });
  process(schema, ctx);
  extractDefs(ctx, schema);
  return finalize(ctx, schema);
}, "createStandardJSONSchemaMethod");

// node_modules/zod/v4/core/json-schema-processors.js
var formatMap = {
  guid: "uuid",
  url: "uri",
  datetime: "date-time",
  json_string: "json-string",
  regex: ""
  // do not set
};
var stringProcessor = /* @__PURE__ */ __name((schema, ctx, _json, _params) => {
  const json = _json;
  json.type = "string";
  const { minimum, maximum, format, patterns, contentEncoding } = schema._zod.bag;
  if (typeof minimum === "number")
    json.minLength = minimum;
  if (typeof maximum === "number")
    json.maxLength = maximum;
  if (format) {
    json.format = formatMap[format] ?? format;
    if (json.format === "")
      delete json.format;
    if (format === "time") {
      delete json.format;
    }
  }
  if (contentEncoding)
    json.contentEncoding = contentEncoding;
  if (patterns && patterns.size > 0) {
    const regexes = [...patterns];
    if (regexes.length === 1)
      json.pattern = regexes[0].source;
    else if (regexes.length > 1) {
      json.allOf = [
        ...regexes.map((regex) => ({
          ...ctx.target === "draft-07" || ctx.target === "draft-04" || ctx.target === "openapi-3.0" ? { type: "string" } : {},
          pattern: regex.source
        }))
      ];
    }
  }
}, "stringProcessor");
var numberProcessor = /* @__PURE__ */ __name((schema, ctx, _json, _params) => {
  const json = _json;
  const { minimum, maximum, format, multipleOf, exclusiveMaximum, exclusiveMinimum } = schema._zod.bag;
  if (typeof format === "string" && format.includes("int"))
    json.type = "integer";
  else
    json.type = "number";
  const exMin = typeof exclusiveMinimum === "number" && exclusiveMinimum >= (minimum ?? Number.NEGATIVE_INFINITY);
  const exMax = typeof exclusiveMaximum === "number" && exclusiveMaximum <= (maximum ?? Number.POSITIVE_INFINITY);
  const legacy = ctx.target === "draft-04" || ctx.target === "openapi-3.0";
  if (exMin) {
    if (legacy) {
      json.minimum = exclusiveMinimum;
      json.exclusiveMinimum = true;
    } else {
      json.exclusiveMinimum = exclusiveMinimum;
    }
  } else if (typeof minimum === "number") {
    json.minimum = minimum;
  }
  if (exMax) {
    if (legacy) {
      json.maximum = exclusiveMaximum;
      json.exclusiveMaximum = true;
    } else {
      json.exclusiveMaximum = exclusiveMaximum;
    }
  } else if (typeof maximum === "number") {
    json.maximum = maximum;
  }
  if (typeof multipleOf === "number")
    json.multipleOf = multipleOf;
}, "numberProcessor");
var booleanProcessor = /* @__PURE__ */ __name((_schema, _ctx, json, _params) => {
  json.type = "boolean";
}, "booleanProcessor");
var neverProcessor = /* @__PURE__ */ __name((_schema, _ctx, json, _params) => {
  json.not = {};
}, "neverProcessor");
var unknownProcessor = /* @__PURE__ */ __name((_schema, _ctx, _json, _params) => {
}, "unknownProcessor");
var enumProcessor = /* @__PURE__ */ __name((schema, _ctx, json, _params) => {
  const def = schema._zod.def;
  const values = getEnumValues(def.entries);
  if (values.every((v) => typeof v === "number"))
    json.type = "number";
  if (values.every((v) => typeof v === "string"))
    json.type = "string";
  json.enum = values;
}, "enumProcessor");
var literalProcessor = /* @__PURE__ */ __name((schema, ctx, json, _params) => {
  const def = schema._zod.def;
  const vals = [];
  for (const val of def.values) {
    if (val === void 0) {
      if (ctx.unrepresentable === "throw") {
        throw new Error("Literal `undefined` cannot be represented in JSON Schema");
      } else {
      }
    } else if (typeof val === "bigint") {
      if (ctx.unrepresentable === "throw") {
        throw new Error("BigInt literals cannot be represented in JSON Schema");
      } else {
        vals.push(Number(val));
      }
    } else {
      vals.push(val);
    }
  }
  if (vals.length === 0) {
  } else if (vals.length === 1) {
    const val = vals[0];
    json.type = val === null ? "null" : typeof val;
    if (ctx.target === "draft-04" || ctx.target === "openapi-3.0") {
      json.enum = [val];
    } else {
      json.const = val;
    }
  } else {
    if (vals.every((v) => typeof v === "number"))
      json.type = "number";
    if (vals.every((v) => typeof v === "string"))
      json.type = "string";
    if (vals.every((v) => typeof v === "boolean"))
      json.type = "boolean";
    if (vals.every((v) => v === null))
      json.type = "null";
    json.enum = vals;
  }
}, "literalProcessor");
var customProcessor = /* @__PURE__ */ __name((_schema, ctx, _json, _params) => {
  if (ctx.unrepresentable === "throw") {
    throw new Error("Custom types cannot be represented in JSON Schema");
  }
}, "customProcessor");
var transformProcessor = /* @__PURE__ */ __name((_schema, ctx, _json, _params) => {
  if (ctx.unrepresentable === "throw") {
    throw new Error("Transforms cannot be represented in JSON Schema");
  }
}, "transformProcessor");
var arrayProcessor = /* @__PURE__ */ __name((schema, ctx, _json, params) => {
  const json = _json;
  const def = schema._zod.def;
  const { minimum, maximum } = schema._zod.bag;
  if (typeof minimum === "number")
    json.minItems = minimum;
  if (typeof maximum === "number")
    json.maxItems = maximum;
  json.type = "array";
  json.items = process(def.element, ctx, {
    ...params,
    path: [...params.path, "items"]
  });
}, "arrayProcessor");
var objectProcessor = /* @__PURE__ */ __name((schema, ctx, _json, params) => {
  const json = _json;
  const def = schema._zod.def;
  json.type = "object";
  json.properties = {};
  const shape = def.shape;
  for (const key in shape) {
    json.properties[key] = process(shape[key], ctx, {
      ...params,
      path: [...params.path, "properties", key]
    });
  }
  const allKeys = new Set(Object.keys(shape));
  const requiredKeys = new Set([...allKeys].filter((key) => {
    const v = def.shape[key]._zod;
    if (ctx.io === "input") {
      return v.optin === void 0;
    } else {
      return v.optout === void 0;
    }
  }));
  if (requiredKeys.size > 0) {
    json.required = Array.from(requiredKeys);
  }
  if (def.catchall?._zod.def.type === "never") {
    json.additionalProperties = false;
  } else if (!def.catchall) {
    if (ctx.io === "output")
      json.additionalProperties = false;
  } else if (def.catchall) {
    json.additionalProperties = process(def.catchall, ctx, {
      ...params,
      path: [...params.path, "additionalProperties"]
    });
  }
}, "objectProcessor");
var unionProcessor = /* @__PURE__ */ __name((schema, ctx, json, params) => {
  const def = schema._zod.def;
  const isExclusive = def.inclusive === false;
  const options2 = def.options.map((x, i2) => process(x, ctx, {
    ...params,
    path: [...params.path, isExclusive ? "oneOf" : "anyOf", i2]
  }));
  if (isExclusive) {
    json.oneOf = options2;
  } else {
    json.anyOf = options2;
  }
}, "unionProcessor");
var intersectionProcessor = /* @__PURE__ */ __name((schema, ctx, json, params) => {
  const def = schema._zod.def;
  const a2 = process(def.left, ctx, {
    ...params,
    path: [...params.path, "allOf", 0]
  });
  const b = process(def.right, ctx, {
    ...params,
    path: [...params.path, "allOf", 1]
  });
  const isSimpleIntersection = /* @__PURE__ */ __name((val) => "allOf" in val && Object.keys(val).length === 1, "isSimpleIntersection");
  const allOf = [
    ...isSimpleIntersection(a2) ? a2.allOf : [a2],
    ...isSimpleIntersection(b) ? b.allOf : [b]
  ];
  json.allOf = allOf;
}, "intersectionProcessor");
var tupleProcessor = /* @__PURE__ */ __name((schema, ctx, _json, params) => {
  const json = _json;
  const def = schema._zod.def;
  json.type = "array";
  const prefixPath = ctx.target === "draft-2020-12" ? "prefixItems" : "items";
  const restPath = ctx.target === "draft-2020-12" ? "items" : ctx.target === "openapi-3.0" ? "items" : "additionalItems";
  const prefixItems = def.items.map((x, i2) => process(x, ctx, {
    ...params,
    path: [...params.path, prefixPath, i2]
  }));
  const rest = def.rest ? process(def.rest, ctx, {
    ...params,
    path: [...params.path, restPath, ...ctx.target === "openapi-3.0" ? [def.items.length] : []]
  }) : null;
  if (ctx.target === "draft-2020-12") {
    json.prefixItems = prefixItems;
    if (rest) {
      json.items = rest;
    }
  } else if (ctx.target === "openapi-3.0") {
    json.items = {
      anyOf: prefixItems
    };
    if (rest) {
      json.items.anyOf.push(rest);
    }
    json.minItems = prefixItems.length;
    if (!rest) {
      json.maxItems = prefixItems.length;
    }
  } else {
    json.items = prefixItems;
    if (rest) {
      json.additionalItems = rest;
    }
  }
  const { minimum, maximum } = schema._zod.bag;
  if (typeof minimum === "number")
    json.minItems = minimum;
  if (typeof maximum === "number")
    json.maxItems = maximum;
}, "tupleProcessor");
var nullableProcessor = /* @__PURE__ */ __name((schema, ctx, json, params) => {
  const def = schema._zod.def;
  const inner = process(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  if (ctx.target === "openapi-3.0") {
    seen.ref = def.innerType;
    json.nullable = true;
  } else {
    json.anyOf = [inner, { type: "null" }];
  }
}, "nullableProcessor");
var nonoptionalProcessor = /* @__PURE__ */ __name((schema, ctx, _json, params) => {
  const def = schema._zod.def;
  process(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
}, "nonoptionalProcessor");
var defaultProcessor = /* @__PURE__ */ __name((schema, ctx, json, params) => {
  const def = schema._zod.def;
  process(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
  json.default = JSON.parse(JSON.stringify(def.defaultValue));
}, "defaultProcessor");
var prefaultProcessor = /* @__PURE__ */ __name((schema, ctx, json, params) => {
  const def = schema._zod.def;
  process(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
  if (ctx.io === "input")
    json._prefault = JSON.parse(JSON.stringify(def.defaultValue));
}, "prefaultProcessor");
var catchProcessor = /* @__PURE__ */ __name((schema, ctx, json, params) => {
  const def = schema._zod.def;
  process(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
  let catchValue;
  try {
    catchValue = def.catchValue(void 0);
  } catch {
    throw new Error("Dynamic catch values are not supported in JSON Schema");
  }
  json.default = catchValue;
}, "catchProcessor");
var pipeProcessor = /* @__PURE__ */ __name((schema, ctx, _json, params) => {
  const def = schema._zod.def;
  const inIsTransform = def.in._zod.traits.has("$ZodTransform");
  const innerType = ctx.io === "input" ? inIsTransform ? def.out : def.in : def.out;
  process(innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = innerType;
}, "pipeProcessor");
var readonlyProcessor = /* @__PURE__ */ __name((schema, ctx, json, params) => {
  const def = schema._zod.def;
  process(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
  json.readOnly = true;
}, "readonlyProcessor");
var optionalProcessor = /* @__PURE__ */ __name((schema, ctx, _json, params) => {
  const def = schema._zod.def;
  process(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
}, "optionalProcessor");
var lazyProcessor = /* @__PURE__ */ __name((schema, ctx, _json, params) => {
  const innerType = schema._zod.innerType;
  process(innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = innerType;
}, "lazyProcessor");

// node_modules/zod/v4/classic/iso.js
var ZodISODateTime = /* @__PURE__ */ $constructor("ZodISODateTime", (inst, def) => {
  $ZodISODateTime.init(inst, def);
  ZodStringFormat.init(inst, def);
});
function datetime2(params) {
  return _isoDateTime(ZodISODateTime, params);
}
__name(datetime2, "datetime");
var ZodISODate = /* @__PURE__ */ $constructor("ZodISODate", (inst, def) => {
  $ZodISODate.init(inst, def);
  ZodStringFormat.init(inst, def);
});
function date2(params) {
  return _isoDate(ZodISODate, params);
}
__name(date2, "date");
var ZodISOTime = /* @__PURE__ */ $constructor("ZodISOTime", (inst, def) => {
  $ZodISOTime.init(inst, def);
  ZodStringFormat.init(inst, def);
});
function time2(params) {
  return _isoTime(ZodISOTime, params);
}
__name(time2, "time");
var ZodISODuration = /* @__PURE__ */ $constructor("ZodISODuration", (inst, def) => {
  $ZodISODuration.init(inst, def);
  ZodStringFormat.init(inst, def);
});
function duration2(params) {
  return _isoDuration(ZodISODuration, params);
}
__name(duration2, "duration");

// node_modules/zod/v4/classic/errors.js
var initializer2 = /* @__PURE__ */ __name((inst, issues) => {
  $ZodError.init(inst, issues);
  inst.name = "ZodError";
  Object.defineProperties(inst, {
    format: {
      value: /* @__PURE__ */ __name((mapper) => formatError(inst, mapper), "value")
      // enumerable: false,
    },
    flatten: {
      value: /* @__PURE__ */ __name((mapper) => flattenError(inst, mapper), "value")
      // enumerable: false,
    },
    addIssue: {
      value: /* @__PURE__ */ __name((issue2) => {
        inst.issues.push(issue2);
        inst.message = JSON.stringify(inst.issues, jsonStringifyReplacer, 2);
      }, "value")
      // enumerable: false,
    },
    addIssues: {
      value: /* @__PURE__ */ __name((issues2) => {
        inst.issues.push(...issues2);
        inst.message = JSON.stringify(inst.issues, jsonStringifyReplacer, 2);
      }, "value")
      // enumerable: false,
    },
    isEmpty: {
      get() {
        return inst.issues.length === 0;
      }
      // enumerable: false,
    }
  });
}, "initializer");
var ZodRealError = /* @__PURE__ */ $constructor("ZodError", initializer2, {
  Parent: Error
});

// node_modules/zod/v4/classic/parse.js
var parse2 = /* @__PURE__ */ _parse(ZodRealError);
var parseAsync2 = /* @__PURE__ */ _parseAsync(ZodRealError);
var safeParse2 = /* @__PURE__ */ _safeParse(ZodRealError);
var safeParseAsync2 = /* @__PURE__ */ _safeParseAsync(ZodRealError);
var encode = /* @__PURE__ */ _encode(ZodRealError);
var decode = /* @__PURE__ */ _decode(ZodRealError);
var encodeAsync = /* @__PURE__ */ _encodeAsync(ZodRealError);
var decodeAsync = /* @__PURE__ */ _decodeAsync(ZodRealError);
var safeEncode = /* @__PURE__ */ _safeEncode(ZodRealError);
var safeDecode = /* @__PURE__ */ _safeDecode(ZodRealError);
var safeEncodeAsync = /* @__PURE__ */ _safeEncodeAsync(ZodRealError);
var safeDecodeAsync = /* @__PURE__ */ _safeDecodeAsync(ZodRealError);

// node_modules/zod/v4/classic/schemas.js
var _installedGroups = /* @__PURE__ */ new WeakMap();
function _installLazyMethods(inst, group, methods) {
  const proto = Object.getPrototypeOf(inst);
  let installed = _installedGroups.get(proto);
  if (!installed) {
    installed = /* @__PURE__ */ new Set();
    _installedGroups.set(proto, installed);
  }
  if (installed.has(group))
    return;
  installed.add(group);
  for (const key in methods) {
    const fn = methods[key];
    Object.defineProperty(proto, key, {
      configurable: true,
      enumerable: false,
      get() {
        const bound = fn.bind(this);
        Object.defineProperty(this, key, {
          configurable: true,
          writable: true,
          enumerable: true,
          value: bound
        });
        return bound;
      },
      set(v) {
        Object.defineProperty(this, key, {
          configurable: true,
          writable: true,
          enumerable: true,
          value: v
        });
      }
    });
  }
}
__name(_installLazyMethods, "_installLazyMethods");
var ZodType = /* @__PURE__ */ $constructor("ZodType", (inst, def) => {
  $ZodType.init(inst, def);
  Object.assign(inst["~standard"], {
    jsonSchema: {
      input: createStandardJSONSchemaMethod(inst, "input"),
      output: createStandardJSONSchemaMethod(inst, "output")
    }
  });
  inst.toJSONSchema = createToJSONSchemaMethod(inst, {});
  inst.def = def;
  inst.type = def.type;
  Object.defineProperty(inst, "_def", { value: def });
  inst.parse = (data, params) => parse2(inst, data, params, { callee: inst.parse });
  inst.safeParse = (data, params) => safeParse2(inst, data, params);
  inst.parseAsync = async (data, params) => parseAsync2(inst, data, params, { callee: inst.parseAsync });
  inst.safeParseAsync = async (data, params) => safeParseAsync2(inst, data, params);
  inst.spa = inst.safeParseAsync;
  inst.encode = (data, params) => encode(inst, data, params);
  inst.decode = (data, params) => decode(inst, data, params);
  inst.encodeAsync = async (data, params) => encodeAsync(inst, data, params);
  inst.decodeAsync = async (data, params) => decodeAsync(inst, data, params);
  inst.safeEncode = (data, params) => safeEncode(inst, data, params);
  inst.safeDecode = (data, params) => safeDecode(inst, data, params);
  inst.safeEncodeAsync = async (data, params) => safeEncodeAsync(inst, data, params);
  inst.safeDecodeAsync = async (data, params) => safeDecodeAsync(inst, data, params);
  _installLazyMethods(inst, "ZodType", {
    check(...chks) {
      const def2 = this.def;
      return this.clone(util_exports.mergeDefs(def2, {
        checks: [
          ...def2.checks ?? [],
          ...chks.map((ch) => typeof ch === "function" ? { _zod: { check: ch, def: { check: "custom" }, onattach: [] } } : ch)
        ]
      }), { parent: true });
    },
    with(...chks) {
      return this.check(...chks);
    },
    clone(def2, params) {
      return clone(this, def2, params);
    },
    brand() {
      return this;
    },
    register(reg, meta2) {
      reg.add(this, meta2);
      return this;
    },
    refine(check, params) {
      return this.check(refine(check, params));
    },
    superRefine(refinement, params) {
      return this.check(superRefine(refinement, params));
    },
    overwrite(fn) {
      return this.check(_overwrite(fn));
    },
    optional() {
      return optional2(this);
    },
    exactOptional() {
      return exactOptional(this);
    },
    nullable() {
      return nullable(this);
    },
    nullish() {
      return optional2(nullable(this));
    },
    nonoptional(params) {
      return nonoptional(this, params);
    },
    array() {
      return array(this);
    },
    or(arg) {
      return union([this, arg]);
    },
    and(arg) {
      return intersection(this, arg);
    },
    transform(tx) {
      return pipe(this, transform(tx));
    },
    default(d) {
      return _default(this, d);
    },
    prefault(d) {
      return prefault(this, d);
    },
    catch(params) {
      return _catch(this, params);
    },
    pipe(target) {
      return pipe(this, target);
    },
    readonly() {
      return readonly(this);
    },
    describe(description) {
      const cl = this.clone();
      globalRegistry.add(cl, { description });
      return cl;
    },
    meta(...args) {
      if (args.length === 0)
        return globalRegistry.get(this);
      const cl = this.clone();
      globalRegistry.add(cl, args[0]);
      return cl;
    },
    isOptional() {
      return this.safeParse(void 0).success;
    },
    isNullable() {
      return this.safeParse(null).success;
    },
    apply(fn) {
      return fn(this);
    }
  });
  Object.defineProperty(inst, "description", {
    get() {
      return globalRegistry.get(inst)?.description;
    },
    configurable: true
  });
  return inst;
});
var _ZodString = /* @__PURE__ */ $constructor("_ZodString", (inst, def) => {
  $ZodString.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => stringProcessor(inst, ctx, json, params);
  const bag = inst._zod.bag;
  inst.format = bag.format ?? null;
  inst.minLength = bag.minimum ?? null;
  inst.maxLength = bag.maximum ?? null;
  _installLazyMethods(inst, "_ZodString", {
    regex(...args) {
      return this.check(_regex(...args));
    },
    includes(...args) {
      return this.check(_includes(...args));
    },
    startsWith(...args) {
      return this.check(_startsWith(...args));
    },
    endsWith(...args) {
      return this.check(_endsWith(...args));
    },
    min(...args) {
      return this.check(_minLength(...args));
    },
    max(...args) {
      return this.check(_maxLength(...args));
    },
    length(...args) {
      return this.check(_length(...args));
    },
    nonempty(...args) {
      return this.check(_minLength(1, ...args));
    },
    lowercase(params) {
      return this.check(_lowercase(params));
    },
    uppercase(params) {
      return this.check(_uppercase(params));
    },
    trim() {
      return this.check(_trim());
    },
    normalize(...args) {
      return this.check(_normalize(...args));
    },
    toLowerCase() {
      return this.check(_toLowerCase());
    },
    toUpperCase() {
      return this.check(_toUpperCase());
    },
    slugify() {
      return this.check(_slugify());
    }
  });
});
var ZodString = /* @__PURE__ */ $constructor("ZodString", (inst, def) => {
  $ZodString.init(inst, def);
  _ZodString.init(inst, def);
  inst.email = (params) => inst.check(_email(ZodEmail, params));
  inst.url = (params) => inst.check(_url(ZodURL, params));
  inst.jwt = (params) => inst.check(_jwt(ZodJWT, params));
  inst.emoji = (params) => inst.check(_emoji2(ZodEmoji, params));
  inst.guid = (params) => inst.check(_guid(ZodGUID, params));
  inst.uuid = (params) => inst.check(_uuid(ZodUUID, params));
  inst.uuidv4 = (params) => inst.check(_uuidv4(ZodUUID, params));
  inst.uuidv6 = (params) => inst.check(_uuidv6(ZodUUID, params));
  inst.uuidv7 = (params) => inst.check(_uuidv7(ZodUUID, params));
  inst.nanoid = (params) => inst.check(_nanoid(ZodNanoID, params));
  inst.guid = (params) => inst.check(_guid(ZodGUID, params));
  inst.cuid = (params) => inst.check(_cuid(ZodCUID, params));
  inst.cuid2 = (params) => inst.check(_cuid2(ZodCUID2, params));
  inst.ulid = (params) => inst.check(_ulid(ZodULID, params));
  inst.base64 = (params) => inst.check(_base64(ZodBase64, params));
  inst.base64url = (params) => inst.check(_base64url(ZodBase64URL, params));
  inst.xid = (params) => inst.check(_xid(ZodXID, params));
  inst.ksuid = (params) => inst.check(_ksuid(ZodKSUID, params));
  inst.ipv4 = (params) => inst.check(_ipv4(ZodIPv4, params));
  inst.ipv6 = (params) => inst.check(_ipv6(ZodIPv6, params));
  inst.cidrv4 = (params) => inst.check(_cidrv4(ZodCIDRv4, params));
  inst.cidrv6 = (params) => inst.check(_cidrv6(ZodCIDRv6, params));
  inst.e164 = (params) => inst.check(_e164(ZodE164, params));
  inst.datetime = (params) => inst.check(datetime2(params));
  inst.date = (params) => inst.check(date2(params));
  inst.time = (params) => inst.check(time2(params));
  inst.duration = (params) => inst.check(duration2(params));
});
function string3(params) {
  return _string(ZodString, params);
}
__name(string3, "string");
var ZodStringFormat = /* @__PURE__ */ $constructor("ZodStringFormat", (inst, def) => {
  $ZodStringFormat.init(inst, def);
  _ZodString.init(inst, def);
});
var ZodEmail = /* @__PURE__ */ $constructor("ZodEmail", (inst, def) => {
  $ZodEmail.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodGUID = /* @__PURE__ */ $constructor("ZodGUID", (inst, def) => {
  $ZodGUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodUUID = /* @__PURE__ */ $constructor("ZodUUID", (inst, def) => {
  $ZodUUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodURL = /* @__PURE__ */ $constructor("ZodURL", (inst, def) => {
  $ZodURL.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodEmoji = /* @__PURE__ */ $constructor("ZodEmoji", (inst, def) => {
  $ZodEmoji.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodNanoID = /* @__PURE__ */ $constructor("ZodNanoID", (inst, def) => {
  $ZodNanoID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCUID = /* @__PURE__ */ $constructor("ZodCUID", (inst, def) => {
  $ZodCUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCUID2 = /* @__PURE__ */ $constructor("ZodCUID2", (inst, def) => {
  $ZodCUID2.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodULID = /* @__PURE__ */ $constructor("ZodULID", (inst, def) => {
  $ZodULID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodXID = /* @__PURE__ */ $constructor("ZodXID", (inst, def) => {
  $ZodXID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodKSUID = /* @__PURE__ */ $constructor("ZodKSUID", (inst, def) => {
  $ZodKSUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodIPv4 = /* @__PURE__ */ $constructor("ZodIPv4", (inst, def) => {
  $ZodIPv4.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodIPv6 = /* @__PURE__ */ $constructor("ZodIPv6", (inst, def) => {
  $ZodIPv6.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCIDRv4 = /* @__PURE__ */ $constructor("ZodCIDRv4", (inst, def) => {
  $ZodCIDRv4.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCIDRv6 = /* @__PURE__ */ $constructor("ZodCIDRv6", (inst, def) => {
  $ZodCIDRv6.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodBase64 = /* @__PURE__ */ $constructor("ZodBase64", (inst, def) => {
  $ZodBase64.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodBase64URL = /* @__PURE__ */ $constructor("ZodBase64URL", (inst, def) => {
  $ZodBase64URL.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodE164 = /* @__PURE__ */ $constructor("ZodE164", (inst, def) => {
  $ZodE164.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodJWT = /* @__PURE__ */ $constructor("ZodJWT", (inst, def) => {
  $ZodJWT.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodNumber = /* @__PURE__ */ $constructor("ZodNumber", (inst, def) => {
  $ZodNumber.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => numberProcessor(inst, ctx, json, params);
  _installLazyMethods(inst, "ZodNumber", {
    gt(value, params) {
      return this.check(_gt(value, params));
    },
    gte(value, params) {
      return this.check(_gte(value, params));
    },
    min(value, params) {
      return this.check(_gte(value, params));
    },
    lt(value, params) {
      return this.check(_lt(value, params));
    },
    lte(value, params) {
      return this.check(_lte(value, params));
    },
    max(value, params) {
      return this.check(_lte(value, params));
    },
    int(params) {
      return this.check(int(params));
    },
    safe(params) {
      return this.check(int(params));
    },
    positive(params) {
      return this.check(_gt(0, params));
    },
    nonnegative(params) {
      return this.check(_gte(0, params));
    },
    negative(params) {
      return this.check(_lt(0, params));
    },
    nonpositive(params) {
      return this.check(_lte(0, params));
    },
    multipleOf(value, params) {
      return this.check(_multipleOf(value, params));
    },
    step(value, params) {
      return this.check(_multipleOf(value, params));
    },
    finite() {
      return this;
    }
  });
  const bag = inst._zod.bag;
  inst.minValue = Math.max(bag.minimum ?? Number.NEGATIVE_INFINITY, bag.exclusiveMinimum ?? Number.NEGATIVE_INFINITY) ?? null;
  inst.maxValue = Math.min(bag.maximum ?? Number.POSITIVE_INFINITY, bag.exclusiveMaximum ?? Number.POSITIVE_INFINITY) ?? null;
  inst.isInt = (bag.format ?? "").includes("int") || Number.isSafeInteger(bag.multipleOf ?? 0.5);
  inst.isFinite = true;
  inst.format = bag.format ?? null;
});
function number2(params) {
  return _number(ZodNumber, params);
}
__name(number2, "number");
var ZodNumberFormat = /* @__PURE__ */ $constructor("ZodNumberFormat", (inst, def) => {
  $ZodNumberFormat.init(inst, def);
  ZodNumber.init(inst, def);
});
function int(params) {
  return _int(ZodNumberFormat, params);
}
__name(int, "int");
var ZodBoolean = /* @__PURE__ */ $constructor("ZodBoolean", (inst, def) => {
  $ZodBoolean.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => booleanProcessor(inst, ctx, json, params);
});
function boolean2(params) {
  return _boolean(ZodBoolean, params);
}
__name(boolean2, "boolean");
var ZodUnknown = /* @__PURE__ */ $constructor("ZodUnknown", (inst, def) => {
  $ZodUnknown.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => unknownProcessor(inst, ctx, json, params);
});
function unknown() {
  return _unknown(ZodUnknown);
}
__name(unknown, "unknown");
var ZodNever = /* @__PURE__ */ $constructor("ZodNever", (inst, def) => {
  $ZodNever.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => neverProcessor(inst, ctx, json, params);
});
function never(params) {
  return _never(ZodNever, params);
}
__name(never, "never");
var ZodArray = /* @__PURE__ */ $constructor("ZodArray", (inst, def) => {
  $ZodArray.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => arrayProcessor(inst, ctx, json, params);
  inst.element = def.element;
  _installLazyMethods(inst, "ZodArray", {
    min(n4, params) {
      return this.check(_minLength(n4, params));
    },
    nonempty(params) {
      return this.check(_minLength(1, params));
    },
    max(n4, params) {
      return this.check(_maxLength(n4, params));
    },
    length(n4, params) {
      return this.check(_length(n4, params));
    },
    unwrap() {
      return this.element;
    }
  });
});
function array(element, params) {
  return _array(ZodArray, element, params);
}
__name(array, "array");
var ZodObject = /* @__PURE__ */ $constructor("ZodObject", (inst, def) => {
  $ZodObjectJIT.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => objectProcessor(inst, ctx, json, params);
  util_exports.defineLazy(inst, "shape", () => {
    return def.shape;
  });
  _installLazyMethods(inst, "ZodObject", {
    keyof() {
      return _enum(Object.keys(this._zod.def.shape));
    },
    catchall(catchall) {
      return this.clone({ ...this._zod.def, catchall });
    },
    passthrough() {
      return this.clone({ ...this._zod.def, catchall: unknown() });
    },
    loose() {
      return this.clone({ ...this._zod.def, catchall: unknown() });
    },
    strict() {
      return this.clone({ ...this._zod.def, catchall: never() });
    },
    strip() {
      return this.clone({ ...this._zod.def, catchall: void 0 });
    },
    extend(incoming) {
      return util_exports.extend(this, incoming);
    },
    safeExtend(incoming) {
      return util_exports.safeExtend(this, incoming);
    },
    merge(other) {
      return util_exports.merge(this, other);
    },
    pick(mask) {
      return util_exports.pick(this, mask);
    },
    omit(mask) {
      return util_exports.omit(this, mask);
    },
    partial(...args) {
      return util_exports.partial(ZodOptional, this, args[0]);
    },
    required(...args) {
      return util_exports.required(ZodNonOptional, this, args[0]);
    }
  });
});
function strictObject(shape, params) {
  return new ZodObject({
    type: "object",
    shape,
    catchall: never(),
    ...util_exports.normalizeParams(params)
  });
}
__name(strictObject, "strictObject");
function looseObject(shape, params) {
  return new ZodObject({
    type: "object",
    shape,
    catchall: unknown(),
    ...util_exports.normalizeParams(params)
  });
}
__name(looseObject, "looseObject");
var ZodUnion = /* @__PURE__ */ $constructor("ZodUnion", (inst, def) => {
  $ZodUnion.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => unionProcessor(inst, ctx, json, params);
  inst.options = def.options;
});
function union(options2, params) {
  return new ZodUnion({
    type: "union",
    options: options2,
    ...util_exports.normalizeParams(params)
  });
}
__name(union, "union");
var ZodIntersection = /* @__PURE__ */ $constructor("ZodIntersection", (inst, def) => {
  $ZodIntersection.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => intersectionProcessor(inst, ctx, json, params);
});
function intersection(left, right) {
  return new ZodIntersection({
    type: "intersection",
    left,
    right
  });
}
__name(intersection, "intersection");
var ZodTuple = /* @__PURE__ */ $constructor("ZodTuple", (inst, def) => {
  $ZodTuple.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => tupleProcessor(inst, ctx, json, params);
  inst.rest = (rest) => inst.clone({
    ...inst._zod.def,
    rest
  });
});
function tuple(items, _paramsOrRest, _params) {
  const hasRest = _paramsOrRest instanceof $ZodType;
  const params = hasRest ? _params : _paramsOrRest;
  const rest = hasRest ? _paramsOrRest : null;
  return new ZodTuple({
    type: "tuple",
    items,
    rest,
    ...util_exports.normalizeParams(params)
  });
}
__name(tuple, "tuple");
var ZodEnum = /* @__PURE__ */ $constructor("ZodEnum", (inst, def) => {
  $ZodEnum.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => enumProcessor(inst, ctx, json, params);
  inst.enum = def.entries;
  inst.options = Object.values(def.entries);
  const keys = new Set(Object.keys(def.entries));
  inst.extract = (values, params) => {
    const newEntries = {};
    for (const value of values) {
      if (keys.has(value)) {
        newEntries[value] = def.entries[value];
      } else
        throw new Error(`Key ${value} not found in enum`);
    }
    return new ZodEnum({
      ...def,
      checks: [],
      ...util_exports.normalizeParams(params),
      entries: newEntries
    });
  };
  inst.exclude = (values, params) => {
    const newEntries = { ...def.entries };
    for (const value of values) {
      if (keys.has(value)) {
        delete newEntries[value];
      } else
        throw new Error(`Key ${value} not found in enum`);
    }
    return new ZodEnum({
      ...def,
      checks: [],
      ...util_exports.normalizeParams(params),
      entries: newEntries
    });
  };
});
function _enum(values, params) {
  const entries = Array.isArray(values) ? Object.fromEntries(values.map((v) => [v, v])) : values;
  return new ZodEnum({
    type: "enum",
    entries,
    ...util_exports.normalizeParams(params)
  });
}
__name(_enum, "_enum");
var ZodLiteral = /* @__PURE__ */ $constructor("ZodLiteral", (inst, def) => {
  $ZodLiteral.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => literalProcessor(inst, ctx, json, params);
  inst.values = new Set(def.values);
  Object.defineProperty(inst, "value", {
    get() {
      if (def.values.length > 1) {
        throw new Error("This schema contains multiple valid literal values. Use `.values` instead.");
      }
      return def.values[0];
    }
  });
});
function literal(value, params) {
  return new ZodLiteral({
    type: "literal",
    values: Array.isArray(value) ? value : [value],
    ...util_exports.normalizeParams(params)
  });
}
__name(literal, "literal");
var ZodTransform = /* @__PURE__ */ $constructor("ZodTransform", (inst, def) => {
  $ZodTransform.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => transformProcessor(inst, ctx, json, params);
  inst._zod.parse = (payload, _ctx) => {
    if (_ctx.direction === "backward") {
      throw new $ZodEncodeError(inst.constructor.name);
    }
    payload.addIssue = (issue2) => {
      if (typeof issue2 === "string") {
        payload.issues.push(util_exports.issue(issue2, payload.value, def));
      } else {
        const _issue = issue2;
        if (_issue.fatal)
          _issue.continue = false;
        _issue.code ?? (_issue.code = "custom");
        _issue.input ?? (_issue.input = payload.value);
        _issue.inst ?? (_issue.inst = inst);
        payload.issues.push(util_exports.issue(_issue));
      }
    };
    const output = def.transform(payload.value, payload);
    if (output instanceof Promise) {
      return output.then((output2) => {
        payload.value = output2;
        payload.fallback = true;
        return payload;
      });
    }
    payload.value = output;
    payload.fallback = true;
    return payload;
  };
});
function transform(fn) {
  return new ZodTransform({
    type: "transform",
    transform: fn
  });
}
__name(transform, "transform");
var ZodOptional = /* @__PURE__ */ $constructor("ZodOptional", (inst, def) => {
  $ZodOptional.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => optionalProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function optional2(innerType) {
  return new ZodOptional({
    type: "optional",
    innerType
  });
}
__name(optional2, "optional");
var ZodExactOptional = /* @__PURE__ */ $constructor("ZodExactOptional", (inst, def) => {
  $ZodExactOptional.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => optionalProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function exactOptional(innerType) {
  return new ZodExactOptional({
    type: "optional",
    innerType
  });
}
__name(exactOptional, "exactOptional");
var ZodNullable = /* @__PURE__ */ $constructor("ZodNullable", (inst, def) => {
  $ZodNullable.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => nullableProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function nullable(innerType) {
  return new ZodNullable({
    type: "nullable",
    innerType
  });
}
__name(nullable, "nullable");
var ZodDefault = /* @__PURE__ */ $constructor("ZodDefault", (inst, def) => {
  $ZodDefault.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => defaultProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
  inst.removeDefault = inst.unwrap;
});
function _default(innerType, defaultValue) {
  return new ZodDefault({
    type: "default",
    innerType,
    get defaultValue() {
      return typeof defaultValue === "function" ? defaultValue() : util_exports.shallowClone(defaultValue);
    }
  });
}
__name(_default, "_default");
var ZodPrefault = /* @__PURE__ */ $constructor("ZodPrefault", (inst, def) => {
  $ZodPrefault.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => prefaultProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function prefault(innerType, defaultValue) {
  return new ZodPrefault({
    type: "prefault",
    innerType,
    get defaultValue() {
      return typeof defaultValue === "function" ? defaultValue() : util_exports.shallowClone(defaultValue);
    }
  });
}
__name(prefault, "prefault");
var ZodNonOptional = /* @__PURE__ */ $constructor("ZodNonOptional", (inst, def) => {
  $ZodNonOptional.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => nonoptionalProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function nonoptional(innerType, params) {
  return new ZodNonOptional({
    type: "nonoptional",
    innerType,
    ...util_exports.normalizeParams(params)
  });
}
__name(nonoptional, "nonoptional");
var ZodCatch = /* @__PURE__ */ $constructor("ZodCatch", (inst, def) => {
  $ZodCatch.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => catchProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
  inst.removeCatch = inst.unwrap;
});
function _catch(innerType, catchValue) {
  return new ZodCatch({
    type: "catch",
    innerType,
    catchValue: typeof catchValue === "function" ? catchValue : () => catchValue
  });
}
__name(_catch, "_catch");
var ZodPipe = /* @__PURE__ */ $constructor("ZodPipe", (inst, def) => {
  $ZodPipe.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => pipeProcessor(inst, ctx, json, params);
  inst.in = def.in;
  inst.out = def.out;
});
function pipe(in_, out) {
  return new ZodPipe({
    type: "pipe",
    in: in_,
    out
    // ...util.normalizeParams(params),
  });
}
__name(pipe, "pipe");
var ZodReadonly = /* @__PURE__ */ $constructor("ZodReadonly", (inst, def) => {
  $ZodReadonly.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => readonlyProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function readonly(innerType) {
  return new ZodReadonly({
    type: "readonly",
    innerType
  });
}
__name(readonly, "readonly");
var ZodLazy = /* @__PURE__ */ $constructor("ZodLazy", (inst, def) => {
  $ZodLazy.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => lazyProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.getter();
});
function lazy(getter) {
  return new ZodLazy({
    type: "lazy",
    getter
  });
}
__name(lazy, "lazy");
var ZodCustom = /* @__PURE__ */ $constructor("ZodCustom", (inst, def) => {
  $ZodCustom.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => customProcessor(inst, ctx, json, params);
});
function custom(fn, _params) {
  return _custom(ZodCustom, fn ?? (() => true), _params);
}
__name(custom, "custom");
function refine(fn, _params = {}) {
  return _refine(ZodCustom, fn, _params);
}
__name(refine, "refine");
function superRefine(fn, params) {
  return _superRefine(fn, params);
}
__name(superRefine, "superRefine");

// .build/assistant/src/_zod/system/predication.ts
var zEqualTo = strictObject({ eq: tuple([string3(), union([string3(), number2()])]) });
var zGreaterThan = strictObject({ gt: tuple([string3(), union([string3(), number2()])]) });
var zGreaterThanEqualTo = strictObject({ gte: tuple([string3(), union([string3(), number2()])]) });
var zLessThan = strictObject({ lt: tuple([string3(), union([string3(), number2()])]) });
var zLessThanEqualTo = strictObject({ lte: tuple([string3(), union([string3(), number2()])]) });
var zBinaryOperation = union([zEqualTo, zGreaterThan, zGreaterThanEqualTo, zLessThan, zLessThanEqualTo]);
var zAtom = union([string3(), zBinaryOperation]);
var zConjunction = strictObject({ and: lazy(() => array(zPredicateStatement)) });
var zDisjunction = strictObject({ or: lazy(() => array(zPredicateStatement)) });
var zExclusiveDisjunction = strictObject({ xor: lazy(() => array(zPredicateStatement)) });
var zNegation = strictObject({ not: lazy(() => zPredicateStatement) });
var zAlternativeDenial = strictObject({ nand: lazy(() => array(zPredicateStatement)) });
var zJointDenial = strictObject({ nor: lazy(() => array(zPredicateStatement)) });
var zConditional = strictObject({
  if: lazy(() => zPredicateStatement),
  then: lazy(() => zPredicateStatement)
});
var zBiconditional = strictObject({ iff: lazy(() => array(zPredicateStatement)) });
var zCompoundStatement = union([
  zConjunction,
  zDisjunction,
  zExclusiveDisjunction,
  zAlternativeDenial,
  zJointDenial,
  zNegation,
  zConditional,
  zBiconditional
]);
var zPredicateStatement = union([
  zAtom,
  zCompoundStatement
]);
var zRawPredicate = array(zPredicateStatement);

// .build/assistant/src/_zod/types.ts
var zFalse = literal(false);
var zObject = custom((data) => e7(data));
var zSlugField = /* @__PURE__ */ __name((camel = null) => string3().nonempty().transform((arg) => game.pf2e.system.sluggify(arg, { camel })), "zSlugField");
var zTrue = literal(true);

// .build/assistant/src/_zod/rules/base.ts
var zRuleValue = union([string3(), number2(), boolean2(), zObject]);
var zRuleElementSource = looseObject({
  key: string3(),
  slug: string3().optional(),
  label: string3().optional(),
  priority: number2().optional(),
  ignored: boolean2().optional(),
  predicate: zRawPredicate.optional(),
  requiresEquipped: boolean2().optional(),
  requiresInvestment: boolean2().optional(),
  spinoff: string3().optional()
});
var zRuleElementSchema = looseObject({
  key: string3().nonempty(),
  slug: zSlugField().nullable().default(null),
  label: string3().nonempty().optional(),
  priority: int().default(100),
  ignored: boolean2().default(false),
  predicate: zRawPredicate.default([]),
  requiresEquipped: boolean2().nullable().default(null),
  requiresInvestment: boolean2().nullable().default(null),
  spinoff: zSlugField().optional()
});

// .build/assistant/src/_zod/rules/choice-set.ts
var zPickableThing = strictObject({
  value: union([string3(), number2(), zObject]),
  label: string3(),
  img: string3().optional(),
  predicate: zRawPredicate.optional(),
  group: string3().optional()
});
var zChoiceSetOwnedItems = strictObject({
  ownedItems: boolean2(),
  includeHandwraps: boolean2().optional(),
  predicate: zRawPredicate.optional(),
  types: array(string3())
});
var zChoiceSetAttacks = strictObject({
  attacks: boolean2().optional(),
  unarmedAttacks: boolean2().optional(),
  predicate: zRawPredicate.optional()
});
var zChoiceSetPackQuery = strictObject({
  itemType: string3().optional(),
  pack: boolean2().optional(),
  filter: zRawPredicate.optional(),
  slugsAsValues: boolean2().optional()
});
var zChoiceSetConfig = strictObject({
  config: string3(),
  predicate: zRawPredicate.optional()
});
var zChoiceSetObject = union([
  zChoiceSetOwnedItems,
  zChoiceSetAttacks,
  zChoiceSetPackQuery,
  zChoiceSetConfig
]);
var zChoiceSetSource = zRuleElementSource.extend({
  key: literal("ChoiceSet"),
  choices: union([array(zPickableThing), zChoiceSetObject, string3()]).optional(),
  selection: zRuleValue.optional(),
  prompt: string3().optional(),
  adjustName: union([boolean2(), string3()]).optional(),
  allowedDrops: strictObject({
    label: string3().optional(),
    predicate: zRawPredicate.optional()
  }).optional(),
  flag: string3().optional(),
  actorFlag: boolean2().optional(),
  rollOption: string3().optional(),
  allowNoSelection: boolean2().optional()
});

// .build/assistant/src/_zod/rules/token-mark.ts
var zTokenMarkSource = zRuleElementSource.extend({
  key: literal("TokenMark"),
  slug: string3().optional(),
  uuid: string3().optional()
});

// .build/assistant/src/_zod/type-guards.ts
function zIs(value, schema) {
  return schema.safeParse(value).success;
}
__name(zIs, "zIs");

// .build/assistant/src/utils/rules.ts
function getChoiceSetSelect(itemSource, { flag } = {}) {
  return itemSource.system.rules.filter((value) => zIs(value, zChoiceSetSource)).find((value) => flag === void 0 ? true : value.flag === flag)?.selection;
}
__name(getChoiceSetSelect, "getChoiceSetSelect");
function setChoiceSet(itemSource, { flag, selection }) {
  const choiceSet = itemSource.system.rules.filter((value) => zIs(value, zChoiceSetSource)).find((value) => flag === void 0 ? true : value.flag === flag);
  if (choiceSet) choiceSet.selection = selection;
}
__name(setChoiceSet, "setChoiceSet");
function setTokenMark(itemSource, { slug: slug3, token }) {
  const tokenMark = itemSource.system.rules.filter((value) => zIs(value, zTokenMarkSource)).find((value) => value.slug === slug3);
  if (tokenMark) tokenMark.uuid = token.uuid;
}
__name(setTokenMark, "setTokenMark");

// .build/assistant/src/utils/scene.ts
var scene_exports = {};
__export(scene_exports, {
  getTokens: () => getTokens
});

// .build/assistant/src/utils/token.ts
var token_exports = {};
__export(token_exports, {
  distanceTo: () => distanceTo,
  isAdjacentTo: () => isAdjacentTo
});
function isAdjacentTo(a2, b) {
  const tokenA = a2 instanceof TokenDocument ? a2.object : a2;
  const tokenB = b instanceof TokenDocument ? b.object : b;
  return e3(tokenA) && e3(tokenB) && tokenA.isAdjacentTo(tokenB);
}
__name(isAdjacentTo, "isAdjacentTo");
function distanceTo(a2, b, { reach } = {}) {
  const tokenA = a2 instanceof TokenDocument ? a2.object : a2;
  const tokenB = b instanceof TokenDocument ? b.object : b;
  return e3(tokenA) && e3(tokenB) ? tokenA.distanceTo(tokenB, { reach }) : 0;
}
__name(distanceTo, "distanceTo");

// .build/assistant/src/utils/scene.ts
function getTokens(scene, args = {}) {
  if (e4(scene)) return [];
  return scene.tokens.filter(
    (token) => (e3(args.allyOf) ? isAllyOf(args.allyOf, token) : true) && (e3(args.enemyOf) ? isEnemyOf(args.enemyOf, token) : true) && (e3(args.adjacentTo) ? isAdjacentTo(args.adjacentTo, token) : true) && (e3(args.distanceTo) ? distanceTo(args.distanceTo.target, token) <= args.distanceTo.distance : true) && (e3(args.predicate) ? args.predicate(token) : true)
  );
}
__name(getTokens, "getTokens");

// .build/assistant/src/utils/system.ts
var system_exports = {};
__export(system_exports, {
  path: () => path,
  uuid: () => uuid3
});
function path(...path42) {
  return `systems/${game.system.id}/${t4(path42, "/")}`;
}
__name(path, "path");
function uuid3(pf2e, sf2e) {
  return game.system.id === "pf2e" ? pf2e : sf2e;
}
__name(uuid3, "uuid");

// .build/assistant/src/utils/user.ts
var user_exports = {};
__export(user_exports, {
  getCurrentUser: () => getCurrentUser,
  getPrimaryUpdater: () => getPrimaryUpdater,
  getTargets: () => getTargets,
  isPrimaryOwner: () => isPrimaryOwner,
  isPrimaryUpdater: () => isPrimaryUpdater,
  primaryPlayerOwner: () => primaryPlayerOwner,
  userIsGM: () => userIsGM
});
function getCurrentUser() {
  return game.user ?? game.data.users.find((value) => value._id === game.userId);
}
__name(getCurrentUser, "getCurrentUser");
function userIsGM(user = getCurrentUser()) {
  return user && user.role >= CONST.USER_ROLES.ASSISTANT;
}
__name(userIsGM, "userIsGM");
function getPrimaryUpdater(actor) {
  if (game.users.activeGM) return game.users.activeGM;
  const primaryPlayer = actor.isToken ? null : game.users.getDesignatedUser((user) => user.active && user.character === actor);
  if (primaryPlayer) return primaryPlayer;
  return game.users.getDesignatedUser((user) => user.active && actor.canUserModify(user, "update"));
}
__name(getPrimaryUpdater, "getPrimaryUpdater");
function isPrimaryUpdater(actor, user = getCurrentUser()) {
  return getPrimaryUpdater(actor) === user;
}
__name(isPrimaryUpdater, "isPrimaryUpdater");
function primaryPlayerOwner(actor) {
  return game.users.getDesignatedUser((user) => user.active && user.character === actor) ?? game.users.getDesignatedUser((user) => user.active && !user.isGM && actor.canUserModify(user, "update"));
}
__name(primaryPlayerOwner, "primaryPlayerOwner");
function isPrimaryOwner(actor, user = getCurrentUser()) {
  return user.isGM || primaryPlayerOwner(actor) === user;
}
__name(isPrimaryOwner, "isPrimaryOwner");
function getTargets(user = getCurrentUser()) {
  return Array.from(user.targets ?? []);
}
__name(getTargets, "getTargets");

// src/events.ts
async function normalizeMessage(chatMessage) {
  const chatMessageFlags = chatMessage.flags[game.system.id] ?? {};
  const data = {
    trigger: chatMessageFlags.context?.type,
    rollOptions: chatMessageFlags.context?.options ? Array.from(chatMessageFlags.context.options) : [],
    chatMessage,
    targets: []
  };
  if (chatMessageFlags.context?.domains) {
    data.domains = chatMessageFlags.context.domains;
  }
  if (data.trigger === void 0) {
    if (chatMessage.item?.isOfType("condition") && chatMessage.item.slug === "persistent-damage") {
      data.trigger = "damage-roll";
    } else if (chatMessage.item?.isOfType("spell")) {
      data.trigger = "spell-cast";
    } else if (utils_exports.ChatMessage.isConsumable(chatMessage)) {
      const item2 = await fromUuid(chatMessageFlags.origin.uuid);
      data.trigger = "consumable";
      data.item = item2 ?? void 0;
    } else if (chatMessage.isDamageRoll && utils_exports.ChatMessage.isFastHealing(chatMessage)) {
      data.trigger = "damage-roll";
      data.rollOptions.push("self:condition:fast-healing");
    }
  }
  if (data.trigger === "damage-taken" && utils_exports.ChatMessage.isShieldBlock(chatMessage)) {
    data.rollOptions.push("self:shield:block");
  }
  if (chatMessage.item) {
    data.item = chatMessage.item;
  }
  const outcome = chatMessageFlags.context?.outcome;
  if (outcome) data.rollOptions.push(`check:outcome:${game.pf2e.system.sluggify(outcome)}`);
  if (chatMessage.actor && chatMessage.token) {
    data.speaker = { actor: chatMessage.actor, token: chatMessage.token };
  }
  if (chatMessage.target) {
    data.targets.push({ actor: chatMessage.target.actor, token: chatMessage.target.token });
  } else {
    const userTargets = utils_exports.User.getTargets();
    if (data.trigger !== "spell-cast") {
      const userTarget = userTargets[0];
      if (userTarget && userTarget.actor && userTarget.document) {
        data.targets.push({ actor: userTarget.actor, token: userTarget.document });
      }
    } else {
      for (const userTarget of userTargets) {
        if (userTarget.actor && userTarget.document) {
          data.targets.push({ actor: userTarget.actor, token: userTarget.document });
        }
      }
    }
  }
  if (data.targets.length === 1) {
    data.rollOptions.push(...utils_exports.Actor.getRollOptions(data.targets[0].actor, "target"));
    if (data.speaker) {
      const allyOrEnemy = data.targets[0].actor.alliance === data.speaker.actor.alliance ? "ally" : "enemy";
      data.rollOptions.push(`target:${allyOrEnemy}`);
    }
  }
  if (utils_exports.ChatMessage.isCheckContextChatFlag(chatMessageFlags.context)) {
    const checkContext = chatMessageFlags.context;
    if (checkContext.origin) {
      const actor = fromUuidSync(checkContext.origin.actor);
      const token = fromUuidSync(checkContext.origin.token ?? "");
      if (actor && token) {
        data.origin = { actor, token };
      }
    }
  }
  if (chatMessage.isCheckRoll || chatMessage.isDamageRoll) {
    data.roll = chatMessage.rolls.at(0);
  }
  if (data.speaker) data.rollOptions.push(...utils_exports.Actor.getRollOptions(data.speaker.actor, "self"));
  if (data.origin) {
    data.rollOptions.push(...utils_exports.Actor.getRollOptions(data.origin.actor, "origin"));
    if (data.speaker) {
      const allyOrEnemy = data.origin.actor.alliance === data.speaker.actor.alliance ? "ally" : "enemy";
      data.rollOptions.push(`origin:${allyOrEnemy}`);
    }
  }
  if (data.item) data.rollOptions.push(...data.item.getRollOptions("item"));
  if (data.trigger === void 0) return void 0;
  data.rollOptions = [...new Set(data.rollOptions)].sort((a2, b) => a2.localeCompare(b));
  data.domains = [...new Set(data.domains)].sort((a2, b) => a2.localeCompare(b));
  return data;
}
__name(normalizeMessage, "normalizeMessage");

// .build/assistant/src/data/class-features/champion/champions-reaction.ts
var champions_reaction_exports = {};
__export(champions_reaction_exports, {
  actions: () => actions,
  path: () => path2
});
var path2 = ["Class Features", "Champion", "Champion's Reaction"];
var actions = [
  {
    trigger: "damage-taken",
    predicate: ["self:effect:champions-resistance"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      await game.mau.effects.deleteEmbeddedItems(
        utils_exports.Actor.getEffects(data.speaker.actor, ["effect-champions-resistance"])
      );
    }, "process")
  }
];

// .build/assistant/src/data/feats/crushing-grab.ts
var crushing_grab_exports = {};
__export(crushing_grab_exports, {
  actions: () => actions2,
  path: () => path3
});
var path3 = ["Feats", "Crushing Grab"];
var actions2 = [
  {
    trigger: "skill-check",
    predicate: [
      "action:grapple",
      "feat:crushing-grab",
      { or: ["check:outcome:success", "check:outcome:critical-success"] }
    ],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (data.targets.length !== 1) return;
      if (!utils_exports.Roll.isRolledCheckRoll(data.roll)) return;
      const roll = await new (utils_exports.Roll.getDamageRollClass())(
        `{${data.speaker.actor.abilities?.str.mod ?? 0}[bludgeoning]}`
      ).evaluate();
      await roll.toMessage({
        flags: {
          "muertes-automations": { process: false },
          "pf2e-toolbelt": { targetHelper: { targets: [data.targets[0].token.uuid] } }
        },
        flavor: utils_exports.Notes.notesToHTML([
          {
            title: "Crushing Grab",
            text: `Like a powerful constrictor, you crush targets in your unyielding grasp. When you successfully @UUID[${"Compendium.pf2e.actionspf2e.Item.PMbdMWc2QroouFGD" /* grapple */}] a creature, you can deal bludgeoning damage to that creature equal to your Strength modifier. You can make this attack nonlethal with no penalty.`
          }
        ]),
        speaker: ChatMessage.getSpeaker(data.speaker)
      });
    }, "process")
  }
];

// .build/assistant/src/data/feats/terrified-retreat.ts
var terrified_retreat_exports = {};
__export(terrified_retreat_exports, {
  actions: () => actions3,
  path: () => path4
});

// .build/assistant/src/assistant/index.ts
var assistant_exports = {};
__export(assistant_exports, {
  Socket: () => Socket,
  createReroll: () => createReroll,
  isActorToken: () => isActorToken,
  isValidToken: () => isValidToken,
  mergeRerolls: () => mergeRerolls,
  processReroll: () => processReroll
});

// .build/assistant/src/assistant/data.ts
function isActorToken(data) {
  return e3(data?.actor) && e3(data?.token);
}
__name(isActorToken, "isActorToken");
function isValidToken(token) {
  if (token === null || token === void 0) return false;
  return token.parent !== null;
}
__name(isValidToken, "isValidToken");

// .build/assistant/src/module.ts
var Module = {
  id: "muertes-automations"
};

// .build/assistant/src/assistant/socket.ts
var Socket = class {
  static {
    __name(this, "Socket");
  }
  #updateQueue = new foundry.utils.Semaphore(1);
  constructor() {
    CONFIG.queries[`${Module.id}.addEmbeddedItem`] = secureQuery("addEmbeddedItem", this.#addEmbeddedItem);
    CONFIG.queries[`${Module.id}.createEmbeddedItem`] = secureQuery("createEmbeddedItem", this.#createEmbeddedItem);
    CONFIG.queries[`${Module.id}.deleteEmbeddedItem`] = secureQuery("deleteEmbeddedItem", this.#deleteEmbeddedItem);
    CONFIG.queries[`${Module.id}.updateEmbeddedItem`] = secureQuery("updateEmbeddedItem", this.#updateEmbeddedItem);
    CONFIG.queries[`${Module.id}.decreaseCondition`] = secureQuery("decreaseCondition", this.#decreaseCondition);
    CONFIG.queries[`${Module.id}.increaseCondition`] = secureQuery("increaseCondition", this.#increaseCondition);
    CONFIG.queries[`${Module.id}.toggleCondition`] = secureQuery("toggleCondition", this.#toggleCondition);
    CONFIG.queries[`${Module.id}.addCondition`] = secureQuery("addCondition", this.#addCondition);
    CONFIG.queries[`${Module.id}.removeCondition`] = secureQuery("removeCondition", this.#removeCondition);
    CONFIG.queries[`${Module.id}.rollSave`] = secureQuery("rollSave", this.#rollSave);
    CONFIG.queries[`${Module.id}.deleteChatMessage`] = secureQuery("deleteChatMessage", this.#deleteChatMessage);
    CONFIG.queries[`${Module.id}.updateChatMessage`] = secureQuery("updateChatMessage", this.#updateChatMessage);
    CONFIG.queries[`${Module.id}.promptChoice`] = secureQuery("promptChoice", this.#promptChoice);
  }
  async #executeAsActor(actor, name, data) {
    const primaryUser = utils_exports.Actor.getPrimaryUser(actor);
    if (primaryUser) {
      return primaryUser.query(`${Module.id}.${name}`, data);
    }
    return void 0;
  }
  async #executeAsGM(name, data) {
    return game.users.activeGM?.query(`${Module.id}.${name}`, data);
  }
  async addEffect(actor, effectUuid, data) {
    const effect3 = await fromUuid(effectUuid);
    if (!effect3?.isOfType("effect")) return [];
    let effectSource = effect3.toObject();
    const item2 = data.item?.uuid ?? null;
    const spellcasting = data.item?.isOfType("spell") && data.item.spellcasting ? {
      attribute: {
        type: data.item.attribute,
        mod: data.item.spellcasting.statistic?.attributeModifier?.value ?? 0
      },
      tradition: data.item.spellcasting.tradition
    } : null;
    const rollOptions = utils_exports.RollOptions.getOriginRollOptions(data.origin.actor, data.item);
    const origin = {
      actor: data.origin.actor.uuid,
      token: data.origin.token.uuid,
      item: item2,
      spellcasting,
      rollOptions
    };
    const target = data.target ? { actor: data.target.actor.uuid, token: data.target.token.uuid } : null;
    const roll = data.roll?.total != null && data.roll?.degreeOfSuccess != null ? { total: data.roll.total, degreeOfSuccess: data.roll.degreeOfSuccess } : null;
    effectSource.system.context = {
      origin,
      target,
      roll
    };
    if (data.item?.isOfType("spell")) effectSource.system.level.value = data.item.rank;
    if (data.duration) {
      effectSource.system.duration = data.duration;
    }
    if (data.choiceSet) {
      utils_exports.Rules.setChoiceSet(effectSource, data.choiceSet);
    }
    if (data.tokenMark) {
      utils_exports.Rules.setTokenMark(effectSource, data.tokenMark);
    }
    return await this.createEmbeddedItem(actor, effectSource);
  }
  async addEmbeddedItem(actor, itemUuid, data) {
    if (!actor.canUserModify(game.user, "update")) {
      return await this.#executeAsActor(actor, "addEmbeddedItem", { actorUuid: actor.uuid, itemUuid, data }) ?? [];
    }
    const item2 = await fromUuid(itemUuid);
    if (item2) {
      const itemSource = !data ? item2.toObject() : foundry.utils.mergeObject(item2.toObject(), data);
      const createdItem = await actor.createEmbeddedDocuments("Item", [itemSource]);
      return createdItem.map((i2) => ({ actor: actor.uuid, item: i2.uuid }));
    }
    return [];
  }
  async #addEmbeddedItem({
    actorUuid,
    itemUuid,
    data
  }) {
    let actor = await fromUuid(actorUuid);
    if (!actor) return [];
    return await game.mau.effects.addEmbeddedItem(actor, itemUuid, data);
  }
  async createEmbeddedItem(actor, data) {
    if (!actor.canUserModify(game.user, "update")) {
      return await this.#executeAsActor(actor, "createEmbeddedItem", { actorUuid: actor.uuid, data: embeddedItemSource(data) }) ?? [];
    }
    const createdItem = await actor.createEmbeddedDocuments("Item", [data]);
    return createdItem.map((i2) => ({ actor: actor.uuid, item: i2.uuid }));
  }
  async #createEmbeddedItem({
    actorUuid,
    data
  }) {
    const actor = await fromUuid(actorUuid);
    if (!actor) return [];
    return await game.mau.effects.createEmbeddedItem(actor, data);
  }
  async deleteEmbeddedItems(items) {
    const returnValue = [];
    for (const item2 of items) {
      returnValue.push(...await game.mau.effects.deleteEmbeddedItem(item2));
    }
    return returnValue;
  }
  async deleteEmbeddedItem(item2) {
    if (!item2.parent) return [];
    if (!item2.parent.canUserModify(game.user, "update")) {
      return await this.#executeAsActor(item2.parent, "deleteEmbeddedItem", { itemUuid: item2.uuid }) ?? [];
    }
    const returnValue = [{ actor: item2.parent.uuid, item: item2.toObject() }];
    await item2.delete();
    return returnValue;
  }
  async #deleteEmbeddedItem({ itemUuid }) {
    const item2 = await fromUuid(itemUuid);
    if (!item2) return [];
    return await game.mau.effects.deleteEmbeddedItem(item2);
  }
  async updateEmbeddedItem(item2, data) {
    if (!item2.parent) return;
    if (!item2.parent.canUserModify(game.user, "update")) {
      await this.#executeAsActor(item2.parent, "updateEmbeddedItem", { itemUuid: item2.uuid, data });
      return;
    }
    await item2.update(data);
  }
  async #updateEmbeddedItem({ itemUuid, data }) {
    const item2 = await fromUuid(itemUuid);
    if (!item2) return;
    await game.mau.effects.updateEmbeddedItem(item2, data);
  }
  async decreaseCondition(actor, conditionSlug, { value, forceRemove } = {}) {
    if (!actor.canUserModify(game.user, "update")) {
      return await this.#executeAsActor(actor, "decreaseCondition", {
        actorUuid: actor.uuid,
        conditionSlug,
        options: { value, forceRemove }
      }) ?? [];
    }
    const conditions2 = actor.itemTypes.condition.filter((c) => c.slug === conditionSlug && !c.isLocked);
    if (conditions2.length !== 0) {
      const returnValue = conditions2.map((c) => ({ actor: actor.uuid, id: c.id, source: c.toObject() }));
      for (const condition of conditions2) {
        const currentValue = condition._source.system.value.value;
        const newValue = e5(currentValue) ? Math.max(currentValue - (value ?? 1), 0) : null;
        if (newValue !== null && !forceRemove) {
          await game.pf2e.ConditionManager.updateConditionValue(condition.id, actor, newValue);
        } else {
          await condition.delete();
        }
      }
      return returnValue;
    }
    return [];
  }
  async #decreaseCondition({
    actorUuid,
    conditionSlug,
    options: options2
  }) {
    const actor = await fromUuid(actorUuid);
    if (!actor) return [];
    return await game.mau.effects.decreaseCondition(actor, conditionSlug, options2);
  }
  async increaseCondition(actor, conditionSlug, { value, max = Number.MAX_SAFE_INTEGER } = {}) {
    if (!actor.canUserModify(game.user, "update")) {
      return await this.#executeAsActor(actor, "increaseCondition", {
        actorUuid: actor.uuid,
        conditionSlug,
        options: { value, max }
      }) ?? [];
    }
    const conditions2 = actor.itemTypes.condition.filter((c) => c.slug === conditionSlug && !c.isLocked);
    if (conditions2.length !== 0) {
      const returnValue = conditions2.map((c) => ({ actor: actor.uuid, id: c.id, source: c.toObject() }));
      for (const condition of conditions2) {
        const newValue = (() => {
          const currentValue = condition._source.system.value.value;
          if (currentValue === null) return null;
          const addend = value ?? 1;
          return Math.clamp(currentValue + addend, 1, max);
        })();
        if (!newValue) continue;
        await game.pf2e.ConditionManager.updateConditionValue(condition.id, actor, newValue);
      }
      return returnValue;
    } else {
      const conditionSource = game.pf2e.ConditionManager.getCondition(conditionSlug).toObject();
      const conditionValue = e5(conditionSource.system.value.value) ? Math.clamp(conditionSource.system.value.value, value ?? 1, max) : null;
      conditionSource.system.value.value = conditionValue;
      const items = await actor.createEmbeddedDocuments("Item", [
        conditionSource
      ]);
      return items.map((c) => ({
        actor: actor.uuid,
        id: c.id
      }));
    }
  }
  async #increaseCondition({
    actorUuid,
    conditionSlug,
    options: options2
  }) {
    const actor = await fromUuid(actorUuid);
    if (!actor) return [];
    return await game.mau.effects.increaseCondition(actor, conditionSlug, options2);
  }
  async toggleCondition(actor, conditionSlug, { active: active2 } = {}) {
    if (!actor.canUserModify(game.user, "update")) {
      return await this.#executeAsActor(actor, "toggleCondition", {
        actorUuid: actor.uuid,
        conditionSlug,
        options: { active: active2 }
      }) ?? [];
    }
    const hasCondition2 = actor.hasCondition(conditionSlug);
    active2 ??= !hasCondition2;
    if (active2 && !hasCondition2) {
      return await game.mau.effects.increaseCondition(actor, conditionSlug);
    } else if (active2) {
      return [];
    } else if (!active2 && hasCondition2) {
      return await game.mau.effects.decreaseCondition(actor, conditionSlug, { forceRemove: true });
    }
    return [];
  }
  async #toggleCondition({
    actorUuid,
    conditionSlug,
    options: options2
  }) {
    const actor = await fromUuid(actorUuid);
    if (!actor) return [];
    return await game.mau.effects.toggleCondition(actor, conditionSlug, options2);
  }
  async addCondition(actor, conditionSlug, { value, persistent } = {}) {
    if (!actor.canUserModify(game.user, "update")) {
      return await this.#executeAsActor(actor, "addCondition", {
        actorUuid: actor.uuid,
        conditionSlug,
        options: { value, persistent }
      }) ?? [];
    }
    if (conditionSlug === "persistent-damage" && persistent === void 0) return [];
    if (conditionSlug !== "persistent-damage") {
      const existing = actor.itemTypes.condition.find((c) => c.slug === conditionSlug && !c.isLocked && typeof c.value === "number");
      if (existing) {
        const wanted = value ?? 1;
        const previous = existing.toObject();
        if (wanted > existing.value) await game.pf2e.ConditionManager.updateConditionValue(existing.id, actor, wanted);
        return [{ actor: actor.uuid, id: existing.id, source: previous }];
      }
    }
    const conditionSource = game.pf2e.ConditionManager.getCondition(conditionSlug).toObject();
    const conditionValue = e5(conditionSource.system.value.value) ? Math.clamp(conditionSource.system.value.value, value ?? 1, Number.MAX_SAFE_INTEGER) : null;
    conditionSource.system.value.value = conditionValue;
    if (conditionSlug === "persistent-damage") conditionSource.system.persistent = persistent;
    const items = await actor.createEmbeddedDocuments("Item", [conditionSource]);
    return items.map((c) => ({
      actor: actor.uuid,
      id: c.id
    }));
  }
  async #addCondition({
    actorUuid,
    conditionSlug,
    options: options2
  }) {
    const actor = await fromUuid(actorUuid);
    if (!actor) return [];
    return await game.mau.effects.addCondition(actor, conditionSlug, options2);
  }
  async removeCondition(actor, conditionSlug) {
    if (!actor.canUserModify(game.user, "update")) {
      return await this.#executeAsActor(actor, "removeCondition", { actorUuid: actor.uuid, conditionSlug }) ?? [];
    }
    const conditions2 = actor.itemTypes.condition.filter((c) => c.slug === conditionSlug && !c.isLocked);
    const conditionSources = conditions2.map((c) => ({ actor: actor.uuid, id: c.id, source: c.toObject() }));
    for (const condition of conditions2) {
      try {
        await condition.delete();
      } catch (error) {
        console.error("Muerte's Automation | could not remove condition", error);
      }
    }
    return conditionSources;
  }
  async #removeCondition({
    actorUuid,
    conditionSlug
  }) {
    const actor = await fromUuid(actorUuid);
    if (!actor) return [];
    return await game.mau.effects.removeCondition(actor, conditionSlug);
  }
  async rollSave(actor, save, args) {
    if (!actor.canUserModify(game.user, "update")) {
      await this.#executeAsActor(actor, "rollSave", {
        actorUuid: actor.uuid,
        save,
        args: {
          identifier: args.identifier,
          action: args.action,
          token: args.token?.uuid,
          attackNumber: args.attackNumber,
          target: args.target?.uuid,
          origin: args.origin?.uuid,
          dc: args.dc,
          label: args.label,
          slug: args.slug,
          title: args.title,
          extraRollNotes: args.extraRollNotes,
          extraRollOptions: args.extraRollOptions,
          modifiers: args.modifiers,
          item: args.item?.uuid,
          messageMode: args.messageMode,
          skipDialog: args.skipDialog,
          rollTwice: args.rollTwice,
          traits: args.traits,
          damaging: args.damaging,
          melee: args.melee,
          createMessage: args.createMessage
        }
      });
      return;
    }
    await actor.saves?.[save]?.roll({
      identifier: args.identifier,
      action: args.action,
      token: args.token,
      attackNumber: args.attackNumber,
      target: args.target,
      origin: args.origin,
      dc: args.dc,
      label: args.label,
      slug: args.slug,
      title: args.title,
      extraRollNotes: args.extraRollNotes,
      extraRollOptions: args.extraRollOptions,
      modifiers: args.modifiers?.map((value) => new game.pf2e.Modifier(value)),
      item: args.item,
      messageMode: args.messageMode,
      skipDialog: args.skipDialog,
      rollTwice: args.rollTwice,
      traits: args.traits,
      damaging: args.damaging,
      melee: args.melee,
      createMessage: args.createMessage
    });
  }
  async #rollSave({
    actorUuid,
    save,
    args
  }) {
    const actor = await fromUuid(actorUuid);
    if (!actor) return;
    await game.mau.effects.rollSave(actor, save, {
      identifier: args.identifier,
      action: args.action,
      token: args.token ? await fromUuid(args.token) ?? void 0 : void 0,
      attackNumber: args.attackNumber,
      target: args.target ? await fromUuid(args.target) ?? void 0 : void 0,
      origin: args.origin ? await fromUuid(args.origin) ?? void 0 : void 0,
      dc: args.dc,
      label: args.label,
      slug: args.slug,
      title: args.title,
      extraRollNotes: args.extraRollNotes,
      extraRollOptions: args.extraRollOptions,
      modifiers: args.modifiers,
      item: args.item ? await fromUuid(args.item) ?? void 0 : void 0,
      messageMode: args.messageMode,
      skipDialog: args.skipDialog,
      rollTwice: args.rollTwice,
      traits: args.traits,
      damaging: args.damaging,
      melee: args.melee,
      createMessage: args.createMessage
    });
  }
  async deleteChatMessage(chatMessage) {
    if (!chatMessage.canUserModify(game.user, "delete")) {
      return await this.#executeAsGM("deleteChatMessage", { chatMessageUuid: chatMessage.uuid });
    }
    if (chatMessage.flags["muertes-automations"]?.process !== false) return;
    await chatMessage.delete();
  }
  async #deleteChatMessage({ chatMessageUuid }) {
    const chatMessage = await fromUuid(chatMessageUuid);
    if (!chatMessage) return;
    await game.mau.effects.deleteChatMessage(chatMessage);
  }
  async updateChatMessage(chatMessage, tokenId, reroll) {
    if (!chatMessage.canUserModify(game.user, "update")) {
      return await this.#executeAsGM("updateChatMessage", { chatMessageUuid: chatMessage.uuid, tokenId, reroll });
    }
    return this.#updateQueue.add(() => {
      return chatMessage.update({ flags: { "muertes-automations": { process: false, reroll: { [tokenId]: reroll } } } });
    });
  }
  async #updateChatMessage({
    chatMessageUuid,
    tokenId,
    reroll
  }) {
    const chatMessage = await fromUuid(chatMessageUuid);
    if (!chatMessage) return;
    await game.mau.effects.updateChatMessage(chatMessage, tokenId, reroll);
  }
  async promptChoice(actor, param) {
    if (!actor.canUserModify(game.user, "update")) {
      return await this.#executeAsActor(actor, "promptChoice", {
        actorUuid: actor.uuid,
        param: {
          speaker: { actor: param.speaker.actor.uuid, token: param.speaker.token.uuid },
          item: param.item ? param.item.uuid : void 0,
          target: param.target ? { actor: param.target.actor.uuid, token: param.target.token.uuid } : void 0,
          data: param.data
        }
      }) ?? [];
    }
    const flags = {
      core: {
        canPopout: false
      },
      pf2e: {
        context: {
          target: param.target ? { actor: param.target.actor.uuid, token: param.target.token.uuid } : void 0
        },
        origin: param.item ? param.item.getOriginData() : void 0,
        casting: param.item?.isOfType("spell") && param.item.spellcasting?.statistic ? {
          id: param.item.spellcasting.id,
          tradition: param.item.spellcasting.tradition ?? param.item.traditions.first() ?? "arcane",
          embeddedSpell: param.item.parentItem ? param.item.toObject() : void 0
        } : void 0
      },
      "muertes-automations": {
        process: false
      }
    };
    const chatMessage = await ChatMessage.create({
      content: await foundry.applications.handlebars.renderTemplate(
        "modules/muertes-automations/templates/chat/prompt-choice.hbs",
        param.data
      ),
      flags,
      speaker: ChatMessage.getSpeaker(param.speaker),
      whisper: game.users.filter((user) => param.speaker.actor.canUserModify(user, "update")).map((user) => user.id)
    });
    return chatMessage ? [chatMessage.uuid] : [];
  }
  async #promptChoice({
    actorUuid,
    param
  }) {
    const actor = await fromUuid(actorUuid);
    if (!actor) return [];
    const speaker = {
      actor: await fromUuid(param.speaker.actor),
      token: await fromUuid(param.speaker.token)
    };
    const item2 = param.item ? await fromUuid(param.item) : void 0;
    const target = param.target ? {
      actor: await fromUuid(param.target.actor),
      token: await fromUuid(param.target.token)
    } : void 0;
    const data = param.data;
    if (isActorToken(speaker)) {
      return await game.mau.effects.promptChoice(actor, {
        speaker,
        item: item2 ? item2 : void 0,
        target: isActorToken(target) ? target : void 0,
        data
      });
    }
    return [];
  }
};

// .build/assistant/src/data/feats/terrified-retreat.ts
var path4 = ["Feats", "Terrified Retreat"];
var actions3 = [
  {
    trigger: "skill-check",
    predicate: [
      "action:demoralize",
      "feat:terrified-retreat",
      "check:outcome:critical-success",
      { gt: ["self:level", "target:level"] }
    ],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (data.targets.length !== 1) return;
      if (!utils_exports.Roll.isRolledCheckRoll(data.roll)) return;
      const reroll = assistant_exports.createReroll();
      reroll.updateCondition.push(
        ...await game.mau.effects.addCondition(data.targets[0].actor, "fleeing")
      );
      return reroll;
    }, "process")
  }
];

// .build/assistant/src/data/items/consumables/arbor-wine.ts
var arbor_wine_exports = {};
__export(arbor_wine_exports, {
  actions: () => actions4,
  path: () => path5
});
var path5 = ["Items", "Consumables", "Arbor Wine"];
var actions4 = [
  {
    trigger: "consumable",
    predicate: [{ or: ["item:arbor-wine", "item:aged-arbor-wine"] }],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("consumable")) return;
      const target = data.targets[0] ?? data.speaker;
      await game.mau.effects.addEffect(target.actor, "Compendium.pf2e.equipment-effects.Item.QCqYiSIR9DVPAHgR" /* effect-arbor-wine */, {
        origin: data.speaker,
        item: data.item
      });
    }, "process")
  }
];

// .build/assistant/src/data/items/consumables/bottled-lightning.ts
var bottled_lightning_exports = {};
__export(bottled_lightning_exports, {
  actions: () => actions5,
  path: () => path6
});
var path6 = ["Items", "Consumables", "Bottled Lightning"];
var actions5 = [
  {
    trigger: "attack-roll",
    predicate: [
      { or: ["check:outcome:success", "check:outcome:critical-success"] },
      {
        or: [
          "item:bottled-lightning-lesser",
          "item:bottled-lightning-moderate",
          "item:bottled-lightning-greater",
          "item:bottled-lightning-major"
        ]
      }
    ],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (data.targets.length !== 1) return;
      if (!data.item?.isOfType("consumable")) return;
      if (!utils_exports.Roll.isRolledCheckRoll(data.roll)) return;
      const reroll = assistant_exports.createReroll();
      reroll.removeItem.push(
        ...await game.mau.effects.createEmbeddedItem(data.targets[0].actor, {
          name: "Effect: Bottled Lightning",
          type: "effect",
          system: {
            description: {
              value: `<p>Granted by @UUID[${"Compendium.pf2e.equipment-srd.Item.AFR01HVd7DcZvkpP" /* bottled-lightning-lesser */}]{Bottled Lightning (Lesser)}, @UUID[${"Compendium.pf2e.equipment-srd.Item.97QyNEOAyYLdGaYc" /* bottled-lightning-moderate */}]{Bottled Lightning (Moderate)}, @UUID[${"Compendium.pf2e.equipment-srd.Item.r2iTRbt1zpkAqHj2" /* bottled-lightning-greater */}]{Bottled Lightning (Greater)}, @UUID[${"Compendium.pf2e.equipment-srd.Item.rpbbfkexLhtadBDV" /* bottled-lightning-major */}]{Bottled Lightning (Major)}</p><p>You are @UUID[${"Compendium.pf2e.conditionitems.Item.AJh5ex99aV6VTggg" /* off-guard */}]{Off-Guard} until the start of your foe's next turn.</p>`
            },
            rules: [
              {
                key: "GrantItem",
                onDeleteActions: {
                  grantee: "restrict"
                },
                uuid: "Compendium.pf2e.conditionitems.Item.AJh5ex99aV6VTggg" /* off-guard */
              }
            ],
            slug: "effect-bottled-lightning",
            publication: {
              title: "Pathfinder Player Core 2",
              license: "ORC",
              remaster: true
            },
            duration: {
              value: 1,
              unit: "rounds",
              expiry: "turn-start",
              sustained: false
            },
            context: {
              origin: {
                actor: data.speaker.actor.uuid,
                token: data.speaker.token.uuid,
                item: data.item.uuid
              },
              target: {
                actor: data.targets[0].actor.uuid,
                token: data.targets[0].token.uuid
              },
              roll: {
                total: data.roll.total,
                degreeOfSuccess: data.roll.degreeOfSuccess
              }
            }
          },
          img: utils_exports.System.path("icons/equipment/alchemical-items/alchemical-bombs/bottled-lightning.webp")
        })
      );
      return reroll;
    }, "process")
  }
];

// .build/assistant/src/data/items/consumables/chromatic-jellyfish-oil.ts
var chromatic_jellyfish_oil_exports = {};
__export(chromatic_jellyfish_oil_exports, {
  actions: () => actions6,
  path: () => path7
});
var path7 = ["Items", "Consumables", "Chromatic Jellyfish Oil"];
var actions6 = [
  {
    trigger: "consumable",
    predicate: [
      {
        or: [
          "item:chromatic-jellyfish-oil-lesser",
          "item:chromatic-jellyfish-oil-moderate",
          "item:chromatic-jellyfish-oil-greater"
        ]
      }
    ],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("consumable")) return;
      const target = data.targets[0] ?? data.speaker;
      await game.mau.effects.addEffect(
        target.actor,
        "Compendium.pf2e.equipment-effects.Item.YUj20zJ4bNAoc0nJ" /* effect-chromatic-jellyfish-oil */,
        { origin: data.speaker, item: data.item }
      );
    }, "process")
  }
];

// .build/assistant/src/data/items/consumables/merciful-balm.ts
var merciful_balm_exports = {};
__export(merciful_balm_exports, {
  actions: () => actions7,
  path: () => path8
});
var path8 = ["Items", "Consumables", "Merciful Balm"];
var actions7 = [
  {
    trigger: "consumable",
    predicate: ["item:merciful-balm"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("consumable")) return;
      const target = data.targets[0] ?? data.speaker;
      await game.mau.effects.addEffect(target.actor, "Compendium.pf2e.equipment-effects.Item.ycKxoeZwg7g9Ivh5" /* effect-merciful-balm */, {
        origin: data.speaker,
        item: data.item
      });
    }, "process")
  }
];

// .build/assistant/src/data/items/consumables/mistform-elixir.ts
var mistform_elixir_exports = {};
__export(mistform_elixir_exports, {
  actions: () => actions8,
  path: () => path9
});
var path9 = ["Items", "Consumables", "Mistform Elixir"];
var actions8 = [
  {
    trigger: "consumable",
    predicate: ["item:mistform-elixir-lesser"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("consumable")) return;
      const target = data.targets[0] ?? data.speaker;
      await game.mau.effects.createEmbeddedItem(target.actor, {
        name: "Effect: Mistform Elixir (Lesser)",
        type: "effect",
        system: {
          description: {
            value: `<p>Granted by @UUID[${"Compendium.pf2e.equipment-srd.Item.GyO89RBVjAKFxsFm" /* mistform-elixir-lesser */}]{Mistform Elixir (Lesser)}</p><p>A faint mist emanates from your skin, making you @UUID[${"Compendium.pf2e.conditionitems.Item.DmAIPqOBomZ7H95W" /* concealed */}]{Concealed} for 3 rounds.</p>`
          },
          rules: [
            {
              key: "GrantItem",
              onDeleteActions: {
                grantee: "restrict"
              },
              uuid: "Compendium.pf2e.conditionitems.Item.DmAIPqOBomZ7H95W" /* concealed */
            }
          ],
          slug: "effect-mistform-elixir-lesser",
          publication: {
            title: "Pathfinder GM Core",
            license: "ORC",
            remaster: true
          },
          level: {
            value: 4
          },
          duration: {
            value: 3,
            unit: "rounds",
            expiry: "turn-start",
            sustained: false
          },
          context: {
            origin: {
              actor: data.speaker.actor.uuid,
              token: data.speaker.token.uuid,
              item: data.item.uuid,
              rollOptions: utils_exports.RollOptions.getOriginRollOptions(data.speaker.actor, data.item)
            }
          }
        },
        img: "icons/consumables/potions/bottle-conical-corked-blue.webp"
      });
    }, "process")
  },
  {
    trigger: "consumable",
    predicate: ["item:mistform-elixir-moderate"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("consumable")) return;
      const target = data.targets[0] ?? data.speaker;
      await game.mau.effects.createEmbeddedItem(target.actor, {
        name: "Effect: Mistform Elixir (Moderate)",
        type: "effect",
        system: {
          description: {
            value: `<p>Granted by @UUID[${"Compendium.pf2e.equipment-srd.Item.Ax8XcBd0rRd1Z7hN" /* mistform-elixir-moderate */}]{Mistform Elixir (Moderate)}</p><p>A faint mist emanates from your skin, making you @UUID[${"Compendium.pf2e.conditionitems.Item.DmAIPqOBomZ7H95W" /* concealed */}]{Concealed} for 1 minute.</p>`
          },
          rules: [
            {
              key: "GrantItem",
              onDeleteActions: {
                grantee: "restrict"
              },
              uuid: "Compendium.pf2e.conditionitems.Item.DmAIPqOBomZ7H95W" /* concealed */
            }
          ],
          slug: "effect-mistform-elixir-moderate",
          publication: {
            title: "Pathfinder GM Core",
            license: "ORC",
            remaster: true
          },
          level: {
            value: 6
          },
          duration: {
            value: 1,
            unit: "minutes",
            expiry: "turn-start",
            sustained: false
          },
          context: {
            origin: {
              actor: data.speaker.actor.uuid,
              token: data.speaker.token.uuid,
              item: data.item.uuid,
              rollOptions: utils_exports.RollOptions.getOriginRollOptions(data.speaker.actor, data.item)
            }
          }
        },
        img: "icons/consumables/potions/bottle-conical-corked-blue.webp"
      });
    }, "process")
  },
  {
    trigger: "consumable",
    predicate: ["item:mistform-elixir-greater"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("consumable")) return;
      const target = data.targets[0] ?? data.speaker;
      await game.mau.effects.createEmbeddedItem(target.actor, {
        name: "Effect: Mistform Elixir (Greater)",
        type: "effect",
        system: {
          description: {
            value: `<p>Granted by @UUID[${"Compendium.pf2e.equipment-srd.Item.04giYigfDL5geu5f" /* mistform-elixir-greater */}]{Mistform Elixir (Greater)}</p><p>A faint mist emanates from your skin, making you @UUID[${"Compendium.pf2e.conditionitems.Item.DmAIPqOBomZ7H95W" /* concealed */}]{Concealed} for 5 minutes.</p>`
          },
          rules: [
            {
              key: "GrantItem",
              onDeleteActions: {
                grantee: "restrict"
              },
              uuid: "Compendium.pf2e.conditionitems.Item.DmAIPqOBomZ7H95W" /* concealed */
            }
          ],
          slug: "effect-mistform-elixir-greater",
          publication: {
            title: "Pathfinder GM Core",
            license: "ORC",
            remaster: true
          },
          level: {
            value: 10
          },
          duration: {
            value: 5,
            unit: "minutes",
            expiry: "turn-start",
            sustained: false
          },
          context: {
            origin: {
              actor: data.speaker.actor.uuid,
              token: data.speaker.token.uuid,
              item: data.item.uuid,
              rollOptions: utils_exports.RollOptions.getOriginRollOptions(data.speaker.actor, data.item)
            }
          }
        },
        img: "icons/consumables/potions/bottle-conical-corked-blue.webp"
      });
    }, "process")
  }
];

// .build/assistant/src/data/items/consumables/predators-claw.ts
var predators_claw_exports = {};
__export(predators_claw_exports, {
  actions: () => actions9,
  path: () => path10
});
var path10 = ["Items", "Consumables", "Predator's Claw"];
var actions9 = [
  {
    trigger: "consumable",
    predicate: ["item:predators-claw"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("consumable")) return;
      const target = data.targets[0] ?? data.speaker;
      await game.mau.effects.addEffect(target.actor, "Compendium.pf2e.equipment-effects.Item.Vvl1GFfuvFzvOkbD" /* effect-predators-claw */, {
        origin: data.speaker,
        item: data.item
      });
    }, "process")
  }
];

// .build/assistant/src/data/items/consumables/shielding-salve.ts
var shielding_salve_exports = {};
__export(shielding_salve_exports, {
  actions: () => actions10,
  path: () => path11
});
var path11 = ["Items", "Consumables", "Shielding Salve"];
var actions10 = [
  {
    trigger: "consumable",
    predicate: ["item:shielding-salve"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("consumable")) return;
      const target = data.targets[0] ?? data.speaker;
      await game.mau.effects.addEffect(target.actor, "Compendium.pf2e.equipment-effects.Item.16tOZk4qy329s2aK" /* effect-shielding-salve */, {
        origin: data.speaker,
        item: data.item
      });
    }, "process")
  }
];

// .build/assistant/src/data/items/consumables/shining-ammunition.ts
var shining_ammunition_exports = {};
__export(shining_ammunition_exports, {
  actions: () => actions11,
  path: () => path12
});
var path12 = ["Items", "Consumables", "Shining Ammunition"];
var actions11 = [
  {
    trigger: "attack-roll",
    predicate: [
      "item:ammo:slug:shining-ammunition",
      { or: ["check:outcome:critical-success", "check:outcome:success"] }
    ],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (data.targets.length !== 1) return;
      if (!utils_exports.Roll.isRolledCheckRoll(data.roll)) return;
      await game.mau.effects.addEffect(
        data.targets[0].actor,
        "Compendium.pf2e.equipment-effects.Item.Sf6UO6vgCeicggOK" /* effect-shining-ammunition */,
        {
          origin: data.speaker,
          item: data.item,
          target: data.targets[0],
          roll: { total: data.roll.total, degreeOfSuccess: data.roll.degreeOfSuccess }
        }
      );
    }, "process")
  }
];

// .build/assistant/src/data/other/persistent-damage.ts
var persistent_damage_exports = {};
__export(persistent_damage_exports, {
  actions: () => actions12,
  path: () => path13
});
var path13 = ["Other", "Persistent Damage"];
var actions12 = [
  {
    trigger: "damage-roll",
    predicate: ["item:type:condition", "item:persistent-damage"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.speaker) return;
      if (!data.item?.isOfType("condition")) return;
      if (!data.item.parent) return;
      if (!utils_exports.Roll.isRolledDamageRoll(data.roll)) return;
      if (!externalHandles("xdy-pf2e-workbench", "applyPersistentDamage")) {
        await data.speaker.actor.applyDamage({
          damage: data.roll,
          token: data.speaker.token,
          item: data.item,
          rollOptions: /* @__PURE__ */ new Set([
            ...data.item.getRollOptions("item"),
            ...data.speaker.actor.getSelfRollOptions()
          ]),
          skipIWR: false
        });
      }
      if (!externalHandles("xdy-pf2e-workbench", "applyPersistentDamageRecoveryRoll")) {
        await data.item.rollRecovery();
      }
    }, "process")
  }
];

// .build/assistant/src/data/other/persistent-healing.ts
var persistent_healing_exports = {};
__export(persistent_healing_exports, {
  actions: () => actions13,
  path: () => path14
});
var path14 = ["Other", "Persistent Healing"];
var actions13 = [
  {
    trigger: "damage-roll",
    predicate: ["self:condition:fast-healing"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.speaker) return;
      if (!utils_exports.Roll.isRolledDamageRoll(data.roll)) return;
      if (!externalHandles("xdy-pf2e-workbench", "applyPersistentHealing")) {
        await data.speaker.actor.applyDamage({
          damage: -(data.roll.total ?? 0),
          token: data.speaker.token,
          rollOptions: /* @__PURE__ */ new Set([...data.speaker.actor.getSelfRollOptions()]),
          skipIWR: true
        });
      }
    }, "process")
  }
];

// .build/assistant/src/data/spells/01/agile-feet.ts
var agile_feet_exports = {};
__export(agile_feet_exports, {
  actions: () => actions14,
  path: () => path15
});
var path15 = ["Spells", "1st Rank", "Agile Feet"];
var actions14 = [
  {
    trigger: "spell-cast",
    predicate: ["item:agile-feet"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("spell")) return;
      await game.mau.effects.addEffect(data.speaker.actor, "Compendium.pf2e.spell-effects.Item.y9PJdDYFemhk6Z5o" /* spell-effect-agile-feet */, {
        origin: data.speaker,
        item: data.item,
        target: data.speaker
      });
    }, "process")
  }
];

// .build/assistant/src/data/spells/01/angelic-halo.ts
var angelic_halo_exports = {};
__export(angelic_halo_exports, {
  actions: () => actions15,
  path: () => path16
});
var path16 = ["Spells", "1st Rank", "Angelic Halo"];
var actions15 = [
  {
    trigger: "spell-cast",
    predicate: ["item:angelic-halo"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("spell")) return;
      await game.mau.effects.addEffect(data.speaker.actor, "Compendium.pf2e.spell-effects.Item.jPZXZjetdauqYuEH" /* aura-angelic-halo */, {
        origin: data.speaker,
        item: data.item,
        target: data.speaker
      });
    }, "process")
  }
];

// .build/assistant/src/data/spells/01/aqueous-blast.ts
var aqueous_blast_exports = {};
__export(aqueous_blast_exports, {
  actions: () => actions16,
  path: () => path17
});
var path17 = ["Spells", "1st Rank", "Aqueous Blast"];
var actions16 = [
  {
    trigger: "attack-roll",
    predicate: ["item:type:spell", "item:aqueous-blast", "check:outcome:critical-success"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (data.targets.length !== 1) return;
      if (!data.item?.isOfType("spell")) return;
      if (!utils_exports.Roll.isRolledCheckRoll(data.roll)) return;
      const reroll = assistant_exports.createReroll();
      reroll.updateCondition.push(
        ...await game.mau.effects.toggleCondition(data.targets[0].actor, "prone", { active: true }) ?? []
      );
      return reroll;
    }, "process")
  }
];

// .build/assistant/src/data/spells/01/athletic-rush.ts
var athletic_rush_exports = {};
__export(athletic_rush_exports, {
  actions: () => actions17,
  path: () => path18
});
var path18 = ["Spells", "1st Rank", "Athletic Rush"];
var actions17 = [
  {
    trigger: "spell-cast",
    predicate: ["item:athletic-rush"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("spell")) return;
      await game.mau.effects.addEffect(
        data.speaker.actor,
        "Compendium.pf2e.spell-effects.Item.57lnrCzGUcNUBP2O" /* spell-effect-athletic-rush */,
        { origin: data.speaker, item: data.item, target: data.speaker }
      );
    }, "process")
  }
];

// .build/assistant/src/data/spells/01/benediction.ts
var benediction_exports = {};
__export(benediction_exports, {
  actions: () => actions18,
  path: () => path19
});
var path19 = ["Spells", "1st Rank", "Benediction"];
var actions18 = [
  {
    trigger: "spell-cast",
    predicate: ["item:benediction"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("spell")) return;
      await game.mau.effects.addEffect(data.speaker.actor, "Compendium.pf2e.spell-effects.Item.GogALNdgQ7Fn5oMG" /* spell-effect-benediction */, {
        origin: data.speaker,
        item: data.item,
        target: data.speaker
      });
    }, "process")
  }
];

// .build/assistant/src/data/spells/01/bullhorn.ts
var bullhorn_exports = {};
__export(bullhorn_exports, {
  actions: () => actions19,
  path: () => path20
});
var path20 = ["Spells", "1st Rank", "Bull Horn"];
var actions19 = [
  {
    trigger: "spell-cast",
    predicate: ["item:bullhorn"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("spell")) return;
      await game.mau.effects.addEffect(data.speaker.actor, "Compendium.pf2e.spell-effects.Item.9yzlmYUdvdQshTDF" /* spell-effect-bullhorn */, {
        origin: data.speaker,
        item: data.item,
        target: data.speaker
      });
    }, "process")
  }
];

// .build/assistant/src/data/spells/01/eat-fire.ts
var eat_fire_exports = {};
__export(eat_fire_exports, {
  actions: () => actions20,
  path: () => path21
});
var path21 = ["Spells", "1st Rank", "Eat Fire"];
var actions20 = [
  {
    trigger: "spell-cast",
    predicate: ["item:eat-fire"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("spell")) return;
      await game.mau.effects.addEffect(data.speaker.actor, "Compendium.pf2e.spell-effects.Item.BGv44XBGtD4zOJBd" /* spell-effect-eat-fire */, {
        origin: data.speaker,
        item: data.item,
        target: data.speaker
      });
    }, "process")
  }
];

// .build/assistant/src/data/spells/01/glass-shield.ts
var glass_shield_exports = {};
__export(glass_shield_exports, {
  actions: () => actions21,
  path: () => path22
});
var path22 = ["Spells", "1st Rank", "Glass Shield"];
var actions21 = [
  {
    trigger: "spell-cast",
    predicate: ["item:glass-shield"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("spell")) return;
      await game.mau.effects.addEffect(data.speaker.actor, "Compendium.pf2e.spell-effects.Item.oDDS6D2KTjpbA491" /* spell-effect-glass-shield */, {
        origin: data.speaker,
        item: data.item,
        target: data.speaker
      });
    }, "process")
  }
];

// .build/assistant/src/data/spells/01/infectious-enthusiasm.ts
var infectious_enthusiasm_exports = {};
__export(infectious_enthusiasm_exports, {
  actions: () => actions22,
  path: () => path23
});
var path23 = ["Spells", "1st Rank", "Infectious Enthusiasm"];
var actions22 = [
  {
    trigger: "spell-cast",
    predicate: ["item:infectious-enthusiasm"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("spell")) return;
      await game.mau.effects.addEffect(
        data.speaker.actor,
        "Compendium.pf2e.spell-effects.Item.nU4SxAk6XreHUi5h" /* spell-effect-infectious-enthusiasm */,
        {
          origin: data.speaker,
          item: data.item,
          target: data.speaker
        }
      );
    }, "process")
  }
];

// .build/assistant/src/data/spells/01/inside-ropes.ts
var inside_ropes_exports = {};
__export(inside_ropes_exports, {
  actions: () => actions23,
  path: () => path24
});
var path24 = ["Spells", "1st Rank", "Inside Ropes"];
var actions23 = [
  {
    trigger: "spell-cast",
    predicate: ["item:inside-ropes", { gte: ["item:rank", 3] }],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("spell")) return;
      const target = data.targets[0] ?? data.speaker;
      await game.mau.effects.addEffect(
        data.speaker.actor,
        "Compendium.pf2e.spell-effects.Item.T3t9776ataHzrmTs" /* spell-effect-inside-ropes-3rd-rank */,
        {
          origin: data.speaker,
          item: data.item,
          target
        }
      );
    }, "process")
  }
];

// .build/assistant/src/data/spells/01/musical-accompaniment.ts
var musical_accompaniment_exports = {};
__export(musical_accompaniment_exports, {
  actions: () => actions24,
  path: () => path25
});
var path25 = ["Spells", "1st Rank", "Musical Accompaniment"];
var actions24 = [
  {
    trigger: "spell-cast",
    predicate: ["item:musical-accompaniment", { lt: ["item:rank", 2] }],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("spell")) return;
      await game.mau.effects.addEffect(
        data.speaker.actor,
        "Compendium.pf2e.spell-effects.Item.nLige83aiMBh0ylb" /* spell-effect-musical-accompaniment */,
        {
          origin: data.speaker,
          item: data.item,
          target: data.speaker
        }
      );
    }, "process")
  },
  {
    trigger: "spell-cast",
    predicate: ["item:musical-accompaniment", { gte: ["item:rank", 2] }],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("spell")) return;
      await game.mau.effects.addEffect(
        data.speaker.actor,
        "Compendium.pf2e.spell-effects.Item.nLige83aiMBh0ylb" /* spell-effect-musical-accompaniment */,
        {
          origin: data.speaker,
          item: data.item,
          target: data.speaker,
          duration: { expiry: "turn-start", sustained: false, unit: "minutes", value: 10 }
        }
      );
    }, "process")
  }
];

// .build/assistant/src/data/spells/01/precious-gleam.ts
var precious_gleam_exports = {};
__export(precious_gleam_exports, {
  actions: () => actions25,
  path: () => path26
});
var path26 = ["Spells", "1st Rank", "Precious Gleam"];
var actions25 = [
  {
    trigger: "spell-cast",
    predicate: ["item:precious-gleam"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (data.targets.length !== 1) return;
      if (!data.item?.isOfType("spell")) return;
      await game.mau.effects.addEffect(
        data.targets[0].actor,
        "Compendium.pf2e.spell-effects.Item.ojC0jckNHOEIFFtB" /* spell-effect-precious-gleam */,
        {
          origin: data.speaker,
          item: data.item,
          target: data.speaker
        }
      );
    }, "process")
  },
  {
    trigger: "damage-roll",
    predicate: ["self:effect:precious-gleam"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      const effects = utils_exports.Actor.getEffects(data.speaker.actor, ["spell-effect-precious-gleam"]);
      for (const effect3 of effects) {
        if (utils_exports.Rules.getChoiceSetSelect(effect3._source, { flag: "weapon" }) === data.item?.id)
          await game.mau.effects.deleteEmbeddedItem(effect3);
      }
    }, "process")
  }
];

// .build/assistant/src/data/spells/01/protect-companion.ts
var protect_companion_exports = {};
__export(protect_companion_exports, {
  actions: () => actions26,
  path: () => path27
});
var path27 = ["Spells", "1st Rank", "Protect Companion"];
var actions26 = [
  {
    trigger: "spell-cast",
    predicate: ["item:protect-companion"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (data.targets.length !== 1) return;
      if (!data.item?.isOfType("spell")) return;
      await game.mau.effects.addEffect(
        data.targets[0].actor,
        "Compendium.pf2e.spell-effects.Item.pPMldkAbPVOSOPIF" /* spell-effect-protect-companion */,
        {
          origin: data.speaker,
          item: data.item,
          target: data.targets[0]
        }
      );
    }, "process")
  }
];

// .build/assistant/src/data/spells/01/read-aura.ts
var read_aura_exports = {};
__export(read_aura_exports, {
  actions: () => actions27,
  path: () => path28
});
var path28 = ["Spells", "1st Rank", "Read Aura"];
var actions27 = [
  {
    trigger: "spell-cast",
    predicate: ["item:read-aura"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("spell")) return;
      const target = data.targets[0] ?? data.speaker;
      await game.mau.effects.addEffect(target.actor, "Compendium.pf2e.spell-effects.Item.J6OhRNSN23KzOPRL" /* spell-effect-read-aura */, {
        origin: data.speaker,
        item: data.item,
        target
      });
    }, "process")
  }
];

// .build/assistant/src/data/spells/01/read-the-air.ts
var read_the_air_exports = {};
__export(read_the_air_exports, {
  actions: () => actions28,
  path: () => path29
});
var path29 = ["Spells", "1st Rank", "Read the Air"];
var actions28 = [
  {
    trigger: "spell-cast",
    predicate: ["item:read-the-air"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("spell")) return;
      await game.mau.effects.addEffect(data.speaker.actor, "Compendium.pf2e.spell-effects.Item.a3uZckqOY9zQWzZ2" /* spell-effect-read-the-air */, {
        origin: data.speaker,
        item: data.item,
        target: data.speaker
      });
    }, "process")
  }
];

// .build/assistant/src/data/spells/01/take-root.ts
var take_root_exports = {};
__export(take_root_exports, {
  actions: () => actions29,
  path: () => path30
});
var path30 = ["Spells", "1st Rank", "Take Root"];
var actions29 = [
  {
    trigger: "spell-cast",
    predicate: ["item:take-root"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("spell")) return;
      const target = data.targets[0] ?? data.speaker;
      await game.mau.effects.addEffect(target.actor, "Compendium.pf2e.spell-effects.Item.ZGzhNFB3SM8owk85" /* spell-effect-take-root */, {
        origin: data.speaker,
        item: data.item,
        target
      });
    }, "process")
  }
];

// .build/assistant/src/data/spells/01/tangle-vine.ts
var tangle_vine_exports = {};
__export(tangle_vine_exports, {
  actions: () => actions30,
  path: () => path31
});
var path31 = ["Spells", "1st Rank", "Tangle Vine"];
var actions30 = [
  {
    trigger: "attack-roll",
    predicate: ["item:type:spell", "item:tangle-vine", "check:outcome:success", { lt: ["item:rank", 2] }],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (data.targets.length !== 1) return;
      if (!data.item?.isOfType("spell")) return;
      if (!utils_exports.Roll.isRolledCheckRoll(data.roll)) return;
      const reroll = assistant_exports.createReroll();
      reroll.removeItem.push(
        ...await game.mau.effects.addEffect(
          data.targets[0].actor,
          "Compendium.pf2e.spell-effects.Item.TwtUIEyenrtAbeiX" /* spell-effect-tangle-vine */,
          {
            origin: data.speaker,
            item: data.item,
            target: data.speaker,
            roll: data.roll,
            choiceSet: { selection: "success" }
          }
        )
      );
      return reroll;
    }, "process")
  },
  {
    trigger: "attack-roll",
    predicate: ["item:type:spell", "item:tangle-vine", "check:outcome:critical-success", { lt: ["item:rank", 2] }],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (data.targets.length !== 1) return;
      if (!data.item?.isOfType("spell")) return;
      if (!utils_exports.Roll.isRolledCheckRoll(data.roll)) return;
      const reroll = assistant_exports.createReroll();
      reroll.removeItem.push(
        ...await game.mau.effects.addEffect(
          data.targets[0].actor,
          "Compendium.pf2e.spell-effects.Item.TwtUIEyenrtAbeiX" /* spell-effect-tangle-vine */,
          {
            origin: data.speaker,
            item: data.item,
            target: data.speaker,
            roll: data.roll,
            choiceSet: { selection: "critical-success" }
          }
        )
      );
      return reroll;
    }, "process")
  },
  {
    trigger: "attack-roll",
    predicate: [
      "item:type:spell",
      "item:tangle-vine",
      "check:outcome:success",
      { gte: ["item:rank", 2] },
      { lt: ["item:rank", 4] }
    ],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (data.targets.length !== 1) return;
      if (!data.item?.isOfType("spell")) return;
      if (!utils_exports.Roll.isRolledCheckRoll(data.roll)) return;
      const reroll = assistant_exports.createReroll();
      reroll.removeItem.push(
        ...await game.mau.effects.addEffect(
          data.targets[0].actor,
          "Compendium.pf2e.spell-effects.Item.TwtUIEyenrtAbeiX" /* spell-effect-tangle-vine */,
          {
            origin: data.speaker,
            item: data.item,
            target: data.speaker,
            roll: data.roll,
            duration: { expiry: "turn-start", sustained: false, unit: "rounds", value: 2 },
            choiceSet: { selection: "success" }
          }
        )
      );
      return reroll;
    }, "process")
  },
  {
    trigger: "attack-roll",
    predicate: [
      "item:type:spell",
      "item:tangle-vine",
      "check:outcome:critical-success",
      { gte: ["item:rank", 2] },
      { lt: ["item:rank", 4] }
    ],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (data.targets.length !== 1) return;
      if (!data.item?.isOfType("spell")) return;
      if (!utils_exports.Roll.isRolledCheckRoll(data.roll)) return;
      const reroll = assistant_exports.createReroll();
      reroll.removeItem.push(
        ...await game.mau.effects.addEffect(
          data.targets[0].actor,
          "Compendium.pf2e.spell-effects.Item.TwtUIEyenrtAbeiX" /* spell-effect-tangle-vine */,
          {
            origin: data.speaker,
            item: data.item,
            target: data.speaker,
            roll: data.roll,
            duration: { expiry: "turn-start", sustained: false, unit: "rounds", value: 2 },
            choiceSet: { selection: "critical-success" }
          }
        )
      );
      return reroll;
    }, "process")
  },
  {
    trigger: "attack-roll",
    predicate: ["item:type:spell", "item:tangle-vine", "check:outcome:success", { gte: ["item:rank", 4] }],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (data.targets.length !== 1) return;
      if (!data.item?.isOfType("spell")) return;
      if (!utils_exports.Roll.isRolledCheckRoll(data.roll)) return;
      const reroll = assistant_exports.createReroll();
      reroll.removeItem.push(
        ...await game.mau.effects.addEffect(
          data.targets[0].actor,
          "Compendium.pf2e.spell-effects.Item.TwtUIEyenrtAbeiX" /* spell-effect-tangle-vine */,
          {
            origin: data.speaker,
            item: data.item,
            target: data.speaker,
            roll: data.roll,
            duration: { expiry: "turn-start", sustained: false, unit: "minutes", value: 1 },
            choiceSet: { selection: "success" }
          }
        )
      );
      return reroll;
    }, "process")
  },
  {
    trigger: "attack-roll",
    predicate: ["item:type:spell", "item:tangle-vine", "check:outcome:critical-success", { gte: ["item:rank", 4] }],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (data.targets.length !== 1) return;
      if (!data.item?.isOfType("spell")) return;
      if (!utils_exports.Roll.isRolledCheckRoll(data.roll)) return;
      const reroll = assistant_exports.createReroll();
      reroll.removeItem.push(
        ...await game.mau.effects.addEffect(
          data.targets[0].actor,
          "Compendium.pf2e.spell-effects.Item.TwtUIEyenrtAbeiX" /* spell-effect-tangle-vine */,
          {
            origin: data.speaker,
            item: data.item,
            target: data.speaker,
            roll: data.roll,
            duration: { expiry: "turn-start", sustained: false, unit: "minutes", value: 1 },
            choiceSet: { selection: "critical-success" }
          }
        )
      );
      return reroll;
    }, "process")
  }
];

// .build/assistant/src/data/spells/01/warp-step.ts
var warp_step_exports = {};
__export(warp_step_exports, {
  actions: () => actions31,
  path: () => path32
});
var path32 = ["Spells", "1st Rank", "Warp Step"];
var actions31 = [
  {
    trigger: "spell-cast",
    predicate: ["item:warp-step"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("spell")) return;
      await game.mau.effects.addEffect(data.speaker.actor, "Compendium.pf2e.spell-effects.Item.9Tl9jGUKoj0wS73d" /* spell-effect-warp-step */, {
        origin: data.speaker,
        item: data.item,
        target: data.speaker
      });
    }, "process")
  }
];

// .build/assistant/src/data/spells/01/weapon-surge.ts
var weapon_surge_exports = {};
__export(weapon_surge_exports, {
  actions: () => actions32,
  path: () => path33
});
var path33 = ["Spells", "1st Rank", "Weapon Surge"];
var actions32 = [
  {
    trigger: "spell-cast",
    predicate: ["item:weapon-surge"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("spell")) return;
      await game.mau.effects.addEffect(data.speaker.actor, "Compendium.pf2e.spell-effects.Item.qlz0sJIvqc0FdUdr" /* spell-effect-weapon-surge */, {
        origin: data.speaker,
        item: data.item,
        target: data.speaker
      });
    }, "process")
  }
];

// .build/assistant/src/data/spells/01/wooden-fists.ts
var wooden_fists_exports = {};
__export(wooden_fists_exports, {
  actions: () => actions33,
  path: () => path34
});
var path34 = ["Spells", "1st Rank", "Wooden Fists"];
var actions33 = [
  {
    trigger: "spell-cast",
    predicate: ["item:wooden-fists"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("spell")) return;
      await game.mau.effects.addEffect(data.speaker.actor, "Compendium.pf2e.spell-effects.Item.z2PYQCsDDoBZUwR5" /* spell-effect-wooden-fists */, {
        origin: data.speaker,
        item: data.item,
        target: data.speaker
      });
    }, "process")
  }
];

// .build/assistant/src/data/spells/03/angelic-wings.ts
var angelic_wings_exports = {};
__export(angelic_wings_exports, {
  actions: () => actions34,
  path: () => path35
});
var path35 = ["Spells", "3rd Rank", "Angelic Wings"];
var actions34 = [
  {
    trigger: "spell-cast",
    predicate: ["item:angelic-wings", { lt: ["item:rank", 5] }],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("spell")) return;
      await game.mau.effects.addEffect(
        data.speaker.actor,
        "Compendium.pf2e.spell-effects.Item.iZYjxY0qYvg5yPP3" /* spell-effect-angelic-wings */,
        { origin: data.speaker, item: data.item, target: data.speaker }
      );
    }, "process")
  },
  {
    trigger: "spell-cast",
    predicate: ["item:angelic-wings", { gte: ["item:rank", 5] }],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("spell")) return;
      await game.mau.effects.addEffect(
        data.speaker.actor,
        "Compendium.pf2e.spell-effects.Item.iZYjxY0qYvg5yPP3" /* spell-effect-angelic-wings */,
        {
          origin: data.speaker,
          item: data.item,
          target: data.speaker,
          duration: { expiry: "turn-start", sustained: false, unit: "minutes", value: 1 }
        }
      );
    }, "process")
  }
];

// .build/assistant/src/data/spells/03/deep-sight.ts
var deep_sight_exports = {};
__export(deep_sight_exports, {
  actions: () => actions35,
  path: () => path36
});
var path36 = ["Spells", "3rd Rank", "Deep Sight"];
var actions35 = [
  {
    trigger: "spell-cast",
    predicate: ["item:deep-sight", { lt: ["item:rank", 7] }],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("spell")) return;
      await game.mau.effects.addEffect(data.speaker.actor, "Compendium.pf2e.spell-effects.Item.UAiaJYUDLtLToRUU" /* spell-effect-deep-sight */, {
        origin: data.speaker,
        item: data.item,
        target: data.speaker
      });
    }, "process")
  },
  {
    trigger: "spell-cast",
    predicate: ["item:deep-sight", { gte: ["item:rank", 7] }],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("spell")) return;
      await game.mau.effects.addEffect(data.speaker.actor, "Compendium.pf2e.spell-effects.Item.UAiaJYUDLtLToRUU" /* spell-effect-deep-sight */, {
        origin: data.speaker,
        item: data.item,
        target: data.speaker,
        duration: { expiry: "turn-start", sustained: false, unit: "days", value: 1 }
      });
    }, "process")
  }
];

// .build/assistant/src/data/spells/04/darkened-sight.ts
var darkened_sight_exports = {};
__export(darkened_sight_exports, {
  actions: () => actions36,
  path: () => path37
});
var path37 = ["Spells", "4th Rank", "Darkened Sight"];
var actions36 = [
  {
    trigger: "spell-cast",
    predicate: ["item:darkened-sight"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (data.targets.length !== 1) return;
      if (!data.item?.isOfType("spell")) return;
      await game.mau.effects.addEffect(
        data.targets[0].actor,
        "Compendium.pf2e.spell-effects.Item.znWiM5RYLvf8STmR" /* spell-effect-darkened-sight */,
        { origin: data.speaker, item: data.item, target: data.targets[0] }
      );
    }, "process")
  }
];

// .build/assistant/src/data/spells/04/travelers-transit.ts
var travelers_transit_exports = {};
__export(travelers_transit_exports, {
  actions: () => actions37,
  path: () => path38
});
var path38 = ["Spells", "4th Rank", "Traveler's Transit"];
var actions37 = [
  {
    trigger: "spell-cast",
    predicate: ["item:travelers-transit"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("spell")) return;
      await game.mau.effects.addEffect(
        data.speaker.actor,
        "Compendium.pf2e.spell-effects.Item.Ig9p2rDXGYHpEuTx" /* spell-effect-travelers-transit */,
        { origin: data.speaker, item: data.item, target: data.speaker }
      );
    }, "process")
  }
];

// .build/assistant/src/data/spells/04/whispers-of-the-void.ts
var whispers_of_the_void_exports = {};
__export(whispers_of_the_void_exports, {
  actions: () => actions38,
  path: () => path39
});
var path39 = ["Spells", "4th Rank", "Whispers of the Void"];
var actions38 = [
  {
    trigger: "saving-throw",
    predicate: ["item:type:spell", "item:whispers-of-the-void", "check:outcome:success"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.origin) return;
      if (!data.item?.isOfType("spell")) return;
      const reroll = assistant_exports.createReroll();
      reroll.updateCondition.push(
        ...await game.mau.effects.addCondition(data.speaker.actor, "persistent-damage", {
          persistent: {
            formula: `${Math.floor(data.item.rank / 2)}d8`,
            damageType: "void",
            dc: 15,
            criticalHit: false
          }
        })
      );
      return reroll;
    }, "process")
  },
  {
    trigger: "saving-throw",
    predicate: ["item:type:spell", "item:whispers-of-the-void", "check:outcome:failure"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.origin) return;
      if (!data.item?.isOfType("spell")) return;
      const reroll = assistant_exports.createReroll();
      reroll.updateCondition.push(
        ...await game.mau.effects.addCondition(data.speaker.actor, "persistent-damage", {
          persistent: {
            formula: `${Math.floor(data.item.rank / 2) * 2}d8`,
            damageType: "void",
            dc: 15,
            criticalHit: false
          }
        })
      );
      reroll.updateCondition.push(
        ...await game.mau.effects.addCondition(data.speaker.actor, "drained", { value: 1 })
      );
      return reroll;
    }, "process")
  },
  {
    trigger: "saving-throw",
    predicate: ["item:type:spell", "item:whispers-of-the-void", "check:outcome:critical-failure"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.origin) return;
      if (!data.item?.isOfType("spell")) return;
      const reroll = assistant_exports.createReroll();
      reroll.updateCondition.push(
        ...await game.mau.effects.addCondition(data.speaker.actor, "persistent-damage", {
          persistent: {
            formula: `${Math.floor(data.item.rank / 2) * 2}d8`,
            damageType: "void",
            dc: 15,
            criticalHit: false
          }
        })
      );
      reroll.updateCondition.push(
        ...await game.mau.effects.addCondition(data.speaker.actor, "drained", { value: 2 })
      );
      reroll.updateCondition.push(
        ...await game.mau.effects.addCondition(data.speaker.actor, "doomed", { value: 1 })
      );
      return reroll;
    }, "process")
  }
];

// .build/assistant/src/data/spells/05/freezing-rain.ts
var freezing_rain_exports = {};
__export(freezing_rain_exports, {
  actions: () => actions39,
  path: () => path40
});
var path40 = ["Spells", "5th Rank", "Freezing Rain"];
async function freezingRainSlowed(actor, value) {
  const condition = game.pf2e.ConditionManager.getCondition("slowed");
  const effect3 = foundry.utils.deepClone(EMPTY_EFFECT);
  effect3._id = foundry.utils.randomID();
  effect3.name = `Effect: Freezing Rain (Slowed ${value})`;
  effect3.system.slug = "effect-freezing-rain-slowed";
  effect3.system.duration = { value: 1, unit: "rounds", sustained: false, expiry: "turn-end" };
  effect3.system.rules = [{ key: "GrantItem", uuid: condition.sourceId, onDeleteActions: { grantee: "cascade" }, alterations: [{ mode: "override", property: "badge-value", itemType: "condition", value }] }];
  return game.mau.effects.createEmbeddedItem(actor, effect3);
}
var actions39 = [
  {
    trigger: "saving-throw",
    predicate: ["item:type:spell", "item:freezing-rain", "check:outcome:failure"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.origin) return;
      if (!data.item?.isOfType("spell")) return;
      const reroll = assistant_exports.createReroll();
      reroll.removeItem.push(...await freezingRainSlowed(data.speaker.actor, 1));
      return reroll;
    }, "process")
  },
  {
    trigger: "saving-throw",
    predicate: ["item:type:spell", "item:freezing-rain", "check:outcome:critical-failure"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.origin) return;
      if (!data.item?.isOfType("spell")) return;
      const reroll = assistant_exports.createReroll();
      reroll.removeItem.push(...await freezingRainSlowed(data.speaker.actor, 2));
      return reroll;
    }, "process")
  }
];

// .build/assistant/src/data/spells/05/wind-jump.ts
var wind_jump_exports = {};
__export(wind_jump_exports, {
  actions: () => actions40,
  path: () => path41
});
var path41 = ["Spells", "5th Rank", "Wind Jump"];
var actions40 = [
  {
    trigger: "spell-cast",
    predicate: ["item:wind-jump"],
    process: /* @__PURE__ */ __name(async (data) => {
      if (!data.speaker) return;
      if (!data.item?.isOfType("spell")) return;
      await game.mau.effects.addEffect(data.speaker.actor, "Compendium.pf2e.spell-effects.Item.5MI2c9IgxfSeGZQo" /* spell-effect-wind-jump */, {
        origin: data.speaker,
        item: data.item,
        target: data.speaker
      });
    }, "process")
  }
];

// src/generated-features.ts
var features = [
  { ...champions_reaction_exports, legacyPath: "../data/class-features/champion/champions-reaction.ts" },
  { ...crushing_grab_exports, legacyPath: "../data/feats/crushing-grab.ts" },
  { ...terrified_retreat_exports, legacyPath: "../data/feats/terrified-retreat.ts" },
  { ...arbor_wine_exports, legacyPath: "../data/items/consumables/arbor-wine.ts" },
  { ...bottled_lightning_exports, legacyPath: "../data/items/consumables/bottled-lightning.ts" },
  { ...chromatic_jellyfish_oil_exports, legacyPath: "../data/items/consumables/chromatic-jellyfish-oil.ts" },
  { ...merciful_balm_exports, legacyPath: "../data/items/consumables/merciful-balm.ts" },
  { ...mistform_elixir_exports, legacyPath: "../data/items/consumables/mistform-elixir.ts" },
  { ...predators_claw_exports, legacyPath: "../data/items/consumables/predators-claw.ts" },
  { ...shielding_salve_exports, legacyPath: "../data/items/consumables/shielding-salve.ts" },
  { ...shining_ammunition_exports, legacyPath: "../data/items/consumables/shining-ammunition.ts" },
  { ...persistent_damage_exports, legacyPath: "../data/other/persistent-damage.ts" },
  { ...persistent_healing_exports, legacyPath: "../data/other/persistent-healing.ts" },
  { ...agile_feet_exports, legacyPath: "../data/spells/01/agile-feet.ts" },
  { ...angelic_halo_exports, legacyPath: "../data/spells/01/angelic-halo.ts" },
  { ...aqueous_blast_exports, legacyPath: "../data/spells/01/aqueous-blast.ts" },
  { ...athletic_rush_exports, legacyPath: "../data/spells/01/athletic-rush.ts" },
  { ...benediction_exports, legacyPath: "../data/spells/01/benediction.ts" },
  { ...bullhorn_exports, legacyPath: "../data/spells/01/bullhorn.ts" },
  { ...eat_fire_exports, legacyPath: "../data/spells/01/eat-fire.ts" },
  { ...glass_shield_exports, legacyPath: "../data/spells/01/glass-shield.ts" },
  { ...infectious_enthusiasm_exports, legacyPath: "../data/spells/01/infectious-enthusiasm.ts" },
  { ...inside_ropes_exports, legacyPath: "../data/spells/01/inside-ropes.ts" },
  { ...musical_accompaniment_exports, legacyPath: "../data/spells/01/musical-accompaniment.ts" },
  { ...precious_gleam_exports, legacyPath: "../data/spells/01/precious-gleam.ts" },
  { ...protect_companion_exports, legacyPath: "../data/spells/01/protect-companion.ts" },
  { ...read_aura_exports, legacyPath: "../data/spells/01/read-aura.ts" },
  { ...read_the_air_exports, legacyPath: "../data/spells/01/read-the-air.ts" },
  { ...take_root_exports, legacyPath: "../data/spells/01/take-root.ts" },
  { ...tangle_vine_exports, legacyPath: "../data/spells/01/tangle-vine.ts" },
  { ...warp_step_exports, legacyPath: "../data/spells/01/warp-step.ts" },
  { ...weapon_surge_exports, legacyPath: "../data/spells/01/weapon-surge.ts" },
  { ...wooden_fists_exports, legacyPath: "../data/spells/01/wooden-fists.ts" },
  { ...angelic_wings_exports, legacyPath: "../data/spells/03/angelic-wings.ts" },
  { ...deep_sight_exports, legacyPath: "../data/spells/03/deep-sight.ts" },
  { ...darkened_sight_exports, legacyPath: "../data/spells/04/darkened-sight.ts" },
  { ...travelers_transit_exports, legacyPath: "../data/spells/04/travelers-transit.ts" },
  { ...whispers_of_the_void_exports, legacyPath: "../data/spells/04/whispers-of-the-void.ts" },
  { ...freezing_rain_exports, legacyPath: "../data/spells/05/freezing-rain.ts" },
  { ...wind_jump_exports, legacyPath: "../data/spells/05/wind-jump.ts" }
];

// src/requested-features.ts
var ID2 = "muertes-automations";
var slug2 = /* @__PURE__ */ __name((i2) => i2?.slug ?? i2?.system?.slug, "slug");
async function handleTauntTargets(rule, context, handle) {
  if (slug2(context.item) !== "taunt" || rule.target !== "TargetEffect") return handle(rule, context);
  const targets2 = context.event?.targets ?? [];
  if (!targets2.length) return handle(rule, context);
  const seen = /* @__PURE__ */ new Set();
  for (const target of targets2) {
    if (seen.has(target.actor.uuid)) continue;
    seen.add(target.actor.uuid);
    await handle(rule, Object.assign(Object.create(Object.getPrototypeOf(context)), context, { targetActor: target.actor, targetToken: target.token }));
  }
}
__name(handleTauntTargets, "handleTauntTargets");
var effect2 = /* @__PURE__ */ __name((name, source2, rules = []) => ({ name, type: "effect", img: source2?.img ?? "icons/svg/aura.svg", flags: { [ID2]: { requestedFeature: true } }, system: { slug: game.pf2e.system.sluggify(name), description: { value: "" }, level: { value: source2?.level ?? 1 }, duration: { value: -1, unit: "unlimited", expiry: null }, start: { value: game.time.worldTime, initiative: null }, tokenIcon: { show: true }, traits: { value: [] }, rules } }), "effect");
async function collectRemnant(_rule, context) {
  const actor = context.mainActor;
  if (!actor) return;
  const result = await foundry.applications.api.DialogV2.wait({ window: { title: "Collect Spirit Remnant" }, content: '<p>Confirm you are holding your spirit dwelling at the location of a haunt, ghost, or other incorporeal undead destroyed within the last minute.</p><div class="form-group"><label>Source name</label><input name="source" value="Spirit remnant"></div><div class="form-group"><label>Source level</label><input type="number" name="level" min="-1" max="30" value="1"></div><p>Record one remnant. Remove it when spent or purified before daily preparations.</p>', buttons: [{ action: "collect", label: "Collect", callback: /* @__PURE__ */ __name((_e, b) => ({ name: b.form.elements.source.value, level: Number(b.form.elements.level.value) }), "callback") }, { action: "cancel", label: "Cancel", callback: /* @__PURE__ */ __name(() => null, "callback") }], rejectClose: false });
  if (!result) return;
  if (!Number.isInteger(result.level) || result.level < -1 || result.level > 30) throw Error("Enter a source level from -1 to 30.");
  const data = effect2("Spirit Remnant", context.item);
  data.system.level.value = result.level;
  data.flags[ID2].remnant = { sourceName: result.name, level: result.level, collectedAt: game.time.worldTime };
  const escape4 = /* @__PURE__ */ __name((s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]), "escape");
  data.system.description.value = `<p>Collected from ${escape4(result.name)} (level ${result.level}).</p><p>One spirit remnant in your spirit dwelling. Remove when spent or purified before daily preparations.</p><p><a href="https://2e.aonprd.com/Actions.aspx?ID=1160">Collect Spirit Remnant</a></p>`;
  await game.mau.effects.createEmbeddedItem(actor, data);
}
__name(collectRemnant, "collectRemnant");
async function hamperingStance(_rule, context) {
  const actor = context.mainActor;
  if (!actor) return;
  if (!game.combat?.started) {
    ui.notifications.warn("Enter Hampering Stance during an encounter.");
    return;
  }
  if (actor.items.some((i2) => slug2(i2) === "stance-hampering-stance")) return;
  const pack = game.packs.get("pf2e.feat-effects");
  const index = await pack?.getIndex({ fields: ["system.slug"] });
  const native = index?.find((i2) => i2.system?.slug === "stance-hampering-stance");
  const data = native ? (await pack.getDocument(native._id)).toObject() : effect2("Stance: Hampering Stance", context.item, [{ key: "Aura", slug: "hampering-stance", radius: 5, effects: [{ uuid: "Compendium.muertes-automations.effects.Item.mauHamperEnemy01", affects: "enemies", events: ["enter"], removeOnExit: true }] }]);
  delete data._id;
  data.flags ??= {};
  data.flags[ID2] = { ...data.flags[ID2], hamperingStance: true };
  data.system.slug = "stance-hampering-stance";
  data.system.traits.value = [.../* @__PURE__ */ new Set([...data.system.traits.value, "stance"])];
  data.system.description.value = "<p>Squares in a 5-foot emanation are difficult terrain for enemies. The aura marks affected enemies; account for the extra movement cost when moving through these squares.</p>";
  const other = actor.items.filter((i2) => i2.type === "effect" && i2.system?.traits?.value?.includes("stance"));
  await game.mau.effects.createEmbeddedItem(actor, data);
  for (const item2 of other) await game.mau.effects.deleteEmbeddedItem(item2);
}
__name(hamperingStance, "hamperingStance");
var requestedHandlers = { "mau.collectRemnant": collectRemnant, "mau.hamperingStance": hamperingStance };
async function clearHampering(actor) {
  if (!game.mau?.status.ready || game.users.activeGM?.id !== game.user.id) return;
  for (const item2 of actor?.items ?? []) if (item2.flags?.[ID2]?.hamperingStance) await game.mau.effects.deleteEmbeddedItem(item2);
}
__name(clearHampering, "clearHampering");
Hooks.on("deleteCombat", async (combat) => {
  for (const c of combat.combatants ?? []) await clearHampering(c.actor);
});
Hooks.on("createItem", async (item2) => {
  if (item2.type === "condition" && (slug2(item2) === "unconscious" || slug2(item2) === "dead")) await clearHampering(item2.actor);
  else if (item2.type === "effect" && item2.system?.traits?.value?.includes("stance") && !item2.flags?.[ID2]?.hamperingStance) await clearHampering(item2.actor);
});

// src/engine.ts
var handlerKey = /* @__PURE__ */ __name((path42, index) => `mau.${path42.replace(/[^a-zA-Z0-9]/g, "_")}.${index}`, "handlerKey");
var AutomationEngine = class {
  static {
    __name(this, "AutomationEngine");
  }
  handlers = {};
  initialization;
  messages = /* @__PURE__ */ new Map();
  constructor() {
    Object.assign(this.handlers, requestedHandlers);
    for (const feature of features) feature.actions.forEach((action, index) => {
      this.handlers[handlerKey(feature.legacyPath, index)] = (_rule, context) => action.process(context.event);
    });
  }
  canHandle(value) {
    return typeof GlobalNamespace.ALL_FUNCTIONS[value] === "function";
  }
  initialize() {
    return this.initialization ??= this.load();
  }
  async load() {
    if (game.users.activeGM?.id === game.user.id) {
      const response = await fetch(`modules/${moduleName}/rules/config.json`);
      if (!response.ok) throw new Error("The bundled automation library could not be loaded.");
      await migrateLibrary(await response.json());
    }
    updateActiveRules();
  }
  async dispatch(types, context) {
    if (!game.mau.status.enabled) return;
    await this.initialize();
    const triggers = Array.isArray(types) ? [...new Set(types)] : [types];
    const token = context.mainToken?.document ?? context.mainToken;
    context.event ??= {
      trigger: triggers[0],
      rollOptions: [...context.rollOptions],
      speaker: context.mainActor && token ? { actor: context.mainActor, token } : void 0,
      targets: context.targetActor && context.targetToken ? [{ actor: context.targetActor, token: context.targetToken.document ?? context.targetToken }] : [],
      item: context.item,
      roll: context.roll,
      domains: context.domains ?? []
    };
    const undo = createReroll();
    const rules = [...new Set(triggers.flatMap((trigger) => getFilteredRules(trigger, context)))];
    for (const rule of rules) {
      if (rule.selectors?.length && !rule.selectors.some((s) => context.event.domains?.includes(s))) continue;
      try {
        let result;
        if (rule instanceof BaseRule) result = await handleTauntTargets(rule, context, handleBaseRule);
        else if (rule instanceof ComplexRule) result = await handleComplexRule(rule, context);
        else if (rule instanceof HandlerRule) {
          const handler = GlobalNamespace.ALL_FUNCTIONS[rule.value];
          if (!handler) throw new Error(`Missing automation handler: ${rule.value}`);
          result = await handler(rule, context);
        }
        if (result) {
          for (const key of Object.keys(undo)) if (Array.isArray(result[key])) undo[key].push(...result[key]);
        }
      } catch (error) {
        console.error(`Muerte's Automation | ${rule.value || rule.name || rule.type}`, error);
        ui.notifications.error(`An automation failed. See the console for details.`);
      }
    }
    const data = context.event;
    if (data.chatMessage && data.speaker && Object.values(undo).some((a2) => a2.length)) {
      await game.mau.effects.updateChatMessage(data.chatMessage, data.speaker.token.id, undo);
    }
    return { data, reroll: undo };
  }
  async processEvent(data) {
    const message = data.nativeMessage ?? data.chatMessage;
    const options2 = new Set(data.rollOptions ?? []);
    const context = new MessageForHandling(message, data.item, options2, message ? preparedOptionalData(message, data.item) : void 0);
    context.mainActor = data.speaker?.actor ?? context.mainActor;
    context.mainToken = data.speaker?.token ?? context.mainToken;
    context.targetActor = data.targets?.[0]?.actor ?? context.targetActor;
    context.targetToken = data.targets?.[0]?.token ?? context.targetToken;
    context.event = data;
    context.roll = data.roll;
    if (message) for (const option of await getRollOptions(message, data.item)) options2.add(option);
    return this.dispatch(message && !data.nativeMessage ? [triggerType(message), data.trigger] : data.trigger, context);
  }
  processMessage(message) {
    if (!message?.isAuthor || message.getFlag(moduleName, "process") === false || message.flags?.pf2e?.context?.options?.includes("skip-handling-message")) return;
    const key = `${message.uuid ?? message.id}:${message.flags?.pf2e?.context?.outcome ?? ""}:${message.isReroll ?? false}`;
    if (this.messages.has(key)) return this.messages.get(key);
    const operation = this.runMessage(message).catch((error) => {
      this.messages.delete(key);
      throw error;
    });
    this.messages.set(key, operation);
    if (this.messages.size > 1e3) this.messages.delete(this.messages.keys().next().value);
    return operation;
  }
  processSaveEvent(data) {
    const message = data.nativeMessage;
    const dedicated = !!message?.id && message?.flags?.pf2e?.context?.type === "saving-throw";
    const key = dedicated ? `${message.uuid ?? message.id}:${message.flags?.pf2e?.context?.outcome ?? ""}:${message.isReroll ?? false}` : `save:${data.chatMessage.uuid ?? data.chatMessage.id}:${data.speaker?.token.id}:${data.roll?.total}:${data.roll?.degreeOfSuccess}:${data.revision ?? ""}`;
    if (this.messages.has(key)) return this.messages.get(key);
    const operation = this.processEvent(data).catch((error) => {
      this.messages.delete(key);
      throw error;
    });
    this.messages.set(key, operation);
    if (this.messages.size > 1e3) this.messages.delete(this.messages.keys().next().value);
    return operation;
  }
  /** Take back what the replaced roll did, on whichever creature it did it. */
  async undoMessage(message) {
    const added = message.getFlag("pf2e", `${moduleName}.addedItems`) ?? {};
    const updated = message.getFlag("pf2e", `${moduleName}.updateConditions`) ?? {};
    // Up to 14.0.10 these were lists of ids on the rolling actor.
    const own = (id) => message.actor?.items.get(id);
    const items = Array.isArray(added) ? added.map(own) : await Promise.all(Object.values(added).map((uuid4) => fromUuid(uuid4)));
    const conditions2 = Array.isArray(updated) ? updated.map((c) => [own(c.id), c.value]) : await Promise.all(Object.values(updated).map(async (c) => [await fromUuid(c.uuid), c.value]));
    try {
      for (const item2 of items) if (item2) await game.mau.effects.deleteEmbeddedItem(item2);
      for (const [item2, value] of conditions2) if (item2) await game.mau.effects.updateEmbeddedItem(item2, { "system.value.value": value });
    } catch (error) {
      console.error("Muerte's Automation | reroll undo failed", error);
    }
  }
  async runMessage(message) {
    await this.initialize();
    if (message.isReroll) await this.undoMessage(message);
    let data = await normalizeMessage(message);
    data ??= {
      trigger: triggerType(message),
      rollOptions: [],
      targets: [],
      item: message.item,
      chatMessage: message,
      speaker: message.actor && message.token ? { actor: message.actor, token: message.token } : void 0
    };
    if (!data.item) {
      const sourceId = message.flags?.pf2e?.origin?.sourceId;
      if (sourceId) data.item = await fromUuid(sourceId) ?? void 0;
    }
    return this.processEvent(data);
  }
};

// src/toolbelt.ts
async function normalizeSave(message, roll, target, targetSave) {
  const data = {
    trigger: "saving-throw",
    rollOptions: [`check:outcome:${game.pf2e.system.sluggify(targetSave.success)}`],
    chatMessage: message,
    roll,
    targets: []
  };
  if (message.item) {
    data.item = message.item;
  }
  if (message.actor && message.token) {
    data.origin = {
      actor: message.actor,
      token: message.token
    };
  }
  if (assistant_exports.isValidToken(target) && target.actor) {
    data.speaker = {
      actor: target.actor,
      token: target
    };
  }
  if (data.speaker) data.rollOptions.push(...utils_exports.Actor.getRollOptions(data.speaker.actor, "self"));
  if (data.origin) {
    data.rollOptions.push(...utils_exports.Actor.getRollOptions(data.origin.actor, "origin"));
    if (data.speaker) {
      const allyOrEnemy = data.origin.actor.alliance === data.speaker.actor.alliance ? "ally" : "enemy";
      data.rollOptions.push(`origin:${allyOrEnemy}`);
    }
  }
  if (data.item) data.rollOptions.push(...data.item.getRollOptions("item"));
  return data;
}
__name(normalizeSave, "normalizeSave");

// src/legend-protection.ts
var ID3 = "muertes-automations";
var conditions = ["clumsy", "drained", "enfeebled"];
function protectedCondition(actor) {
  if (!game.mau?.status.enabled || !game.mau?.status.ready || game.settings.get(ID3, "rulesV3")?.mauMythic_legend?.isActive !== true) return;
  if (!actor?.items?.some((i2) => i2.type === "feat" && (i2.slug ?? i2.system?.slug) === "eternal-legend-dedication")) return;
  const choice = actor.flags?.world?.eternalLegendChoice?.condition;
  return conditions.includes(choice) ? choice : void 0;
}
__name(protectedCondition, "protectedCondition");
function protectCreatedCondition(item2) {
  if (item2.type !== "condition" || (item2.slug ?? item2.system?.slug) !== protectedCondition(item2.actor)) return;
  const value = Number(item2._source.system.value.value);
  if (!Number.isFinite(value) || value <= 0) return;
  if (value === 1) return false;
  item2.updateSource({ "system.value.value": value - 1 });
}
__name(protectCreatedCondition, "protectCreatedCondition");
function protectUpdatedCondition(item2, change) {
  if (item2.type !== "condition" || (item2.slug ?? item2.system?.slug) !== protectedCondition(item2.actor)) return;
  const incoming = change["system.value.value"] ?? change.system?.value?.value;
  const current = Number(item2._source.system.value.value);
  if (typeof incoming !== "number" || incoming <= current) return;
  if (incoming - 1 <= current) {
    const others = Object.keys(foundry.utils.flattenObject(change)).filter((k) => k !== "_id" && k !== "system.value.value");
    if (!others.length) return false;
    if (Object.hasOwn(change, "system.value.value")) delete change["system.value.value"];
    else delete change.system.value.value;
    return;
  }
  if (Object.hasOwn(change, "system.value.value")) change["system.value.value"] = incoming - 1;
  else change.system.value.value = incoming - 1;
}
__name(protectUpdatedCondition, "protectUpdatedCondition");
Hooks.on("preCreateItem", protectCreatedCondition);
Hooks.on("preUpdateItem", protectUpdatedCondition);

// current/scripts/self-test.js
async function runSelfTest() {
  const report = { uuids: 0, missingUuids: [], handlers: 0, missingHandlers: [], groups: 0, errors: [] };
  try {
    const response = await fetch(`modules/${ID}/rules/config.json`);
    if (!response.ok) throw new Error("rules/config.json could not be loaded");
    const config2 = await response.json();
    report.groups = config2.groups.length;
    // Only rules in use: previousDefaults repeats hundreds of retired links. Links into modules that are not installed are optional.
    const installed = /* @__PURE__ */ __name((uuid4) => uuid4.startsWith("Compendium.pf2e.") || moduleActive(uuid4.split(".")[1]), "installed");
    const uuids = [...new Set(JSON.stringify(config2.groups).match(/Compendium\.[\w-]+\.[\w-]+\.(?:Item|Actor|JournalEntry|Macro)\.\w+/g) ?? [])].filter(installed);
    report.uuids = uuids.length;
    const batch = 40;
    for (let i2 = 0; i2 < uuids.length; i2 += batch) {
      const part = uuids.slice(i2, i2 + batch);
      const found = await Promise.all(part.map((uuid4) => fromUuid(uuid4).catch(() => null)));
      report.missingUuids.push(...part.filter((_uuid, index) => !found[index]));
    }
    const handlerValues = /* @__PURE__ */ new Set();
    for (const g of config2.groups) for (const r2 of g.handlerRules ?? []) handlerValues.add(r2.value);
    for (const value of handlerValues) {
      report.handlers++;
      if (typeof GlobalNamespace.ALL_FUNCTIONS?.[value] !== "function" && typeof game.mau.engine.handlers[value] !== "function") report.missingHandlers.push(value);
    }
  } catch (error) {
    report.errors.push(String(error?.message ?? error));
  }
  const ok = !report.missingUuids.length && !report.missingHandlers.length && !report.errors.length;
  console.log("Muerte's Automation | self test", report);
  const list = (a2) => a2.length ? `<ul>${a2.map((x) => `<li>${foundry.utils.escapeHTML ? foundry.utils.escapeHTML(x) : x}</li>`).join("")}</ul>` : "<p>none</p>";
  await foundry.applications.api.DialogV2.prompt({
    window: { title: ok ? "Self test passed" : "Self test found problems" },
    content: `<p>${report.groups} automations, ${report.uuids} compendium links, ${report.handlers} handlers checked.</p><h4>Missing links</h4>${list(report.missingUuids)}<h4>Missing handlers</h4>${list(report.missingHandlers)}${report.errors.length ? `<h4>Errors</h4>${list(report.errors)}` : ""}`,
    rejectClose: false,
    ok: { label: "Close" }
  });
  return report;
}
__name(runSelfTest, "runSelfTest");

// src/main.ts
globalThis.Hooks.once("init", () => {
  runtime.conflicts = findConflicts(game.modules);
  runtime.enabled = !runtime.conflicts.length && game.system.id === "pf2e";
  game.mau = {
    status: runtime,
    engine: new AutomationEngine(),
    effects: new Socket(),
    openHome: /* @__PURE__ */ __name(() => new AutomationHome().render({ force: true }), "openHome"),
    openAutomations: /* @__PURE__ */ __name(() => game.user.isGM && new AutomationsApp().render({ force: true }), "openAutomations"),
    chooseEternalLegend,
    selfTest: /* @__PURE__ */ __name(() => runSelfTest(), "selfTest"),
    useAction: /* @__PURE__ */ __name(async (item2, actor, token) => {
      if (await useMythicAction(item2, actor)) return;
      return game.mau.engine.processEvent({ trigger: "action", item: item2, speaker: { actor, token }, targets: [...game.user.targets].filter((t7) => t7.actor).map((t7) => ({ actor: t7.actor, token: t7.document })), rollOptions: [...actor.getRollOptions(), ...item2.getRollOptions("action")] });
    }, "useAction")
  };
  game.settings.register(ID, "automationSchema", { scope: "world", config: false, type: Number, default: 0 });
  game.settings.register(ID, "automationDefaults", { scope: "world", config: false, type: Object, default: {} });
  game.settings.registerMenu(ID, "automations", { name: "Automations", label: "Manage Automations", icon: "fas fa-gears", type: AutomationsApp, restricted: true });
  registerHome();
});
globalThis.Hooks.on("updateSetting", (setting) => {
  if (runtime.enabled && setting.key === `${ID}.rulesV3`) updateActiveRules();
});
async function toolbeltSave(args, reroll = false) {
  if (!runtime.enabled || !getSetting("addCompatibilityWithToolbelt") || !(args.rollMessage ?? args.message)?.isAuthor) return;
  if (reroll) await processReroll(args.message.flags?.[ID]?.reroll?.[args.target.id]);
  const data = await normalizeSave(args.message, args.keptRoll ?? args.roll, args.target, args.data);
  data.nativeMessage = args.rollMessage ?? args.message;
  data.revision = args.data.rerolled ?? "initial";
  const outcome = args.data.success;
  data.rollOptions.push(`outcome:${outcome}`, "mType:saving-throw");
  return game.mau.engine.processSaveEvent(data);
}
__name(toolbeltSave, "toolbeltSave");
globalThis.Hooks.on("pf2e-toolbelt.rollSave", (args) => toolbeltSave(args));
globalThis.Hooks.on("pf2e-toolbelt.rerollSave", (args) => toolbeltSave(args, true));
globalThis.Hooks.once("ready", async () => {
  if (runtime.conflicts.length) {
    await resolveConflicts();
    return;
  }
  if (!runtime.enabled) {
    if (game.user.isGM) ui.notifications.error("Muerte's Automation requires PF2e on Foundry V14.");
    return;
  }
  try {
    await game.mau.engine.initialize();
    runtime.ready = true;
    if (game.users.activeGM?.id === game.user.id) {
      const command = `if (!actor || !token || !scope.item) { ui.notifications.warn("Use this macro with an actor, token and attached action."); return; }
await game.mau.useAction(scope.item, actor, token.document);`;
      const macro = game.macros.find((m) => m.name === "Muerte: Use Action" && m.type === "script");
      if (!macro) await Macro.create({ name: "Muerte: Use Action", type: "script", img: "icons/svg/d20.svg", scope: "global", command, ownership: { default: 1 } });
      else if (macro.command.includes("game.mau.assistant.storage")) await macro.update({ command });
    }
    if (game.users.activeGM?.id === game.user.id) for (const actor of game.actors ?? []) await syncMythicActions(actor);
    await maybeShowHome();
  } catch (error) {
    runtime.enabled = false;
    console.error("Muerte's Automation | Startup", error);
    ui.notifications.error("The automation library could not be initialized. See the console for details.", { permanent: true });
  }
});

// .build/assistant/src/triggers/reroll.ts
Hooks.once("ready", async () => {
  libWrapper.register(
    "muertes-automations",
    "game.pf2e.Check.rerollFromMessage",
    async function(wrapped, message, options2 = {}) {
      try {
        if (!runtime.enabled) return wrapped(message, options2);
        await (async () => {
      if (!(message.isAuthor || game.user.isGM)) return;
      const actor = message.actor;
      if (!actor) return;
      const rerollingActor = actor.isOfType("familiar") ? actor.master : actor;
      const resourceKey = options2.resource;
      const resource = rerollingActor?.getResource(resourceKey ?? "");
      if (resource) {
        if (rerollingActor?.isOfType("character")) {
          if (resource && resource.value == 0) return;
        }
      }
      if (!utils_exports.ChatMessage.isCheckContextChatFlag(message.flags.pf2e.context)) return;
      const reroll = e9(message.flags, "muertes-automations", "reroll");
      if (e3(reroll) && message.token !== null) {
        await assistant_exports.processReroll(reroll[message.token.id]);
      }
        })();
      } catch (error) {
        console.error("Muerte's Automation | reroll undo failed", error);
      }
      return wrapped(message, options2);
    },
    "WRAPPER"
  );
});

// .build/rules/src/settings/index.ts
var Pf2eRuleSettings = class {
  static {
    __name(this, "Pf2eRuleSettings");
  }
  static init() {
    game.settings.register(moduleName, ruleSettingName, { scope: "world", config: false, type: Object, default: {} });
    game.settings.register(moduleName, ruleVersionSettingName, { scope: "world", config: false, type: Number, default: 0 });
  }
};

// .build/rules/src/settings/subSettingForm.ts
var SubSettings = class extends foundry.applications.api.HandlebarsApplicationMixin(
  foundry.applications.api.ApplicationV2
) {
  static {
    __name(this, "SubSettings");
  }
  static _namespace;
  static get namespace() {
    return this._namespace;
  }
  static get settings() {
    return {};
  }
  static init() {
    const settings = this.settings;
    for (const setting of Object.keys(settings)) {
      game.settings.register(moduleName, setting, {
        scope: "world",
        config: false,
        ...settings[setting]
      });
    }
  }
  static DEFAULT_OPTIONS = {
    tag: "form",
    window: {
      resizable: true
    },
    classes: ["settings-menu", "sheet", "muertes-automations-settings-menu"],
    position: {
      width: 550,
      height: "auto"
    },
    form: {
      handler: this.formHandler,
      closeOnSubmit: true,
      submitOnChange: false
    }
  };
  static PARTS = {
    settings: {
      template: `modules/${moduleName}/templates/settings.hbs`
    },
    footer: {
      template: `modules/${moduleName}/templates/partials/save.hbs`,
      scrollable: [""]
    }
  };
  static async formHandler(_event, _form, formData) {
    for (const [key, value] of Object.entries(formData.object)) {
      await game.settings.set(moduleName, key, value);
    }
  }
  _initializeApplicationOptions(options2) {
    const applicationOptions = super._initializeApplicationOptions(options2);
    const cls = this.constructor;
    applicationOptions.id = `${moduleName}-${cls.namespace}-settings`;
    applicationOptions.window = foundry.utils.mergeObject(applicationOptions.window ?? {}, {
      title: `${moduleName}.SETTINGS.Menu.${cls.namespace}.Name`
    });
    return applicationOptions;
  }
  async _prepareContext(_options) {
    const settings = this.constructor.settings;
    const data = Object.entries(settings).reduce((obj, [key, setting]) => {
      obj[key] = {
        ...setting,
        key,
        value: game.settings.get(moduleName, key),
        isSelect: !!setting.choices,
        isNumber: setting.type === Number,
        isString: setting.type === String,
        isCheckbox: setting.type === Boolean
      };
      return obj;
    }, {});
    return {
      settings: data
    };
  }
};

// .build/rules/src/settings/roll.ts
var RollSettings = class extends SubSettings {
  static {
    __name(this, "RollSettings");
  }
  static _namespace = "rollSettingsMenu";
  static get settings() {
    return {
      avoidNoticeRoll: {
        name: `${moduleName}.SETTINGS.avoidNoticeRoll.name`,
        hint: `${moduleName}.SETTINGS.avoidNoticeRoll.hint`,
        default: false,
        type: Boolean
      },
      avoidNoticeRollSecret: {
        name: `${moduleName}.SETTINGS.avoidNoticeRollSecret.name`,
        hint: `${moduleName}.SETTINGS.avoidNoticeRollSecret.hint`,
        default: false,
        type: Boolean
      },
      stealthRollInitiative: {
        name: `${moduleName}.SETTINGS.stealthRollInitiative.name`,
        hint: `${moduleName}.SETTINGS.stealthRollInitiative.hint`,
        default: false,
        type: Boolean
      },
      flatCheck: {
        name: `${moduleName}.SETTINGS.flatCheck.name`,
        hint: `${moduleName}.SETTINGS.flatCheck.hint`,
        type: String,
        requiresReload: true,
        choices: {
          "no": "No",
          "attack": "Base flats and attacks",
          "all": "Base and all targeting actions"
        },
        default: "no"
      },
      basicActionRoll: {
        name: `${moduleName}.SETTINGS.basicActionRoll.name`,
        hint: `${moduleName}.SETTINGS.basicActionRoll.hint`,
        default: false,
        type: Boolean
      },
      minMaxDamage: {
        name: `${moduleName}.SETTINGS.minMaxDamage.name`,
        hint: `${moduleName}.SETTINGS.minMaxDamage.hint`,
        default: false,
        type: Boolean
      }
    };
  }
};
var HideRollSettings = class extends SubSettings {
  static {
    __name(this, "HideRollSettings");
  }
  static _namespace = "hideRollMenu";
  static get settings() {
    return {
      blindRoll: {
        name: `${moduleName}.SETTINGS.blindRoll.name`,
        hint: `${moduleName}.SETTINGS.blindRoll.hint`,
        default: false,
        type: Boolean
      },
      skipSkillBlindRoll: {
        name: `${moduleName}.SETTINGS.skipSkillBlindRoll.name`,
        hint: `${moduleName}.SETTINGS.skipSkillBlindRoll.hint`,
        default: "",
        type: String
      },
      onlySkillBlindRoll: {
        name: `${moduleName}.SETTINGS.onlySkillBlindRoll.name`,
        hint: `${moduleName}.SETTINGS.onlySkillBlindRoll.hint`,
        default: "",
        type: String
      },
      hiddenTokenBlindRoll: {
        name: `${moduleName}.SETTINGS.hiddenTokenBlindRoll.name`,
        hint: `${moduleName}.SETTINGS.hiddenTokenBlindRoll.hint`,
        default: false,
        type: Boolean
      },
      hidePrivateGMRolls: {
        name: `${moduleName}.SETTINGS.hidePrivateGMRolls.name`,
        hint: `${moduleName}.SETTINGS.hidePrivateGMRolls.hint`,
        default: false,
        type: Boolean
      },
      hidePrivatePlayerRolls: {
        name: `${moduleName}.SETTINGS.hidePrivatePlayerRolls.name`,
        hint: `${moduleName}.SETTINGS.hidePrivatePlayerRolls.hint`,
        default: false,
        type: Boolean
      }
    };
  }
};
var IncapacitationRollSettings = class extends SubSettings {
  static {
    __name(this, "IncapacitationRollSettings");
  }
  static _namespace = "incapacitationRollMenu";
  static get settings() {
    return {
      incapacitation: {
        name: `${moduleName}.SETTINGS.incapacitation.name`,
        hint: `${moduleName}.SETTINGS.incapacitation.hint`,
        type: String,
        requiresReload: true,
        choices: {
          "no": "Standard incapacitation",
          "r2H": "Roll twice take the highest",
          "bloodied": '"Bloodied" rule'
        },
        default: "no"
      },
      incapacitationCondition: {
        name: `Incapacitation Condition. Set sourceId`,
        hint: `Need to set for specific options like "Bloodied" rule`,
        default: "",
        type: String
      }
    };
  }
};

// .build/rules/src/settings/combat.ts
var CombatSettings = class extends SubSettings {
  static {
    __name(this, "CombatSettings");
  }
  static _namespace = "combatSettingsMenu";
  static get settings() {
    return {
      deleteExploration: {
        name: `${moduleName}.SETTINGS.deleteExploration.name`,
        hint: `${moduleName}.SETTINGS.deleteExploration.hint`,
        default: false,
        type: Boolean
      },
      sustainedSpells: {
        name: `${moduleName}.SETTINGS.sustainedSpells.name`,
        hint: `${moduleName}.SETTINGS.sustainedSpells.hint`,
        default: false,
        type: Boolean
      },
      openNpcSheet: {
        name: `${moduleName}.SETTINGS.openNpcSheet.name`,
        hint: `${moduleName}.SETTINGS.openNpcSheet.hint`,
        default: false,
        type: Boolean
      }
    };
  }
};

// .build/rules/src/settings/player.ts
var PlayerSettings = class extends SubSettings {
  static {
    __name(this, "PlayerSettings");
  }
  static _namespace = "playerSettingsMenu";
  static get settings() {
    return {
      allSpellsAuditory: {
        name: `${moduleName}.SETTINGS.allSpellsAuditory.name`,
        hint: `${moduleName}.SETTINGS.allSpellsAuditory.hint`,
        default: false,
        type: Boolean
      },
      pingMessage: {
        name: `${moduleName}.SETTINGS.pingMessage.name`,
        hint: `${moduleName}.SETTINGS.pingMessage.hint`,
        default: false,
        type: Boolean
      },
      fastHealingTime: {
        name: `${moduleName}.SETTINGS.fastHealingTime.name`,
        hint: `${moduleName}.SETTINGS.fastHealingTime.hint`,
        default: false,
        type: Boolean,
        requiresReload: true
      },
      allowModuleOverlap: {
        name: `${moduleName}.SETTINGS.allowModuleOverlap.name`,
        hint: `${moduleName}.SETTINGS.allowModuleOverlap.hint`,
        default: false,
        type: Boolean
      },
      useAutomationThaumaturge: {
        name: `${moduleName}.SETTINGS.useAutomationThaumaturge.name`,
        hint: `${moduleName}.SETTINGS.useAutomationThaumaturge.hint`,
        default: true,
        type: Boolean
      },
      removeExplorationActivity: {
        name: `${moduleName}.SETTINGS.removeExplorationActivity.name`,
        hint: `${moduleName}.SETTINGS.removeExplorationActivity.hint`,
        default: false,
        type: Boolean
      },
      conditionDC: {
        name: `${moduleName}.SETTINGS.conditionDC.name`,
        hint: `${moduleName}.SETTINGS.conditionDC.hint`,
        default: false,
        type: Boolean
      },
      partyVision: {
        name: `${moduleName}.SETTINGS.partyVision.name`,
        hint: `${moduleName}.SETTINGS.partyVision.hint`,
        default: false,
        type: Boolean
      },
      highlightSpells: {
        name: `${moduleName}.SETTINGS.highlightSpells.name`,
        hint: `${moduleName}.SETTINGS.highlightSpells.hint`,
        default: false,
        type: Boolean
      }
    };
  }
};

// .build/rules/src/settings/additional.ts
var AdditionalSettings = class {
  static {
    __name(this, "AdditionalSettings");
  }
  static get settings() {
    return {
      showEffectRelationship: {
        name: `${moduleName}.SETTINGS.showEffectRelationship.name`,
        hint: `${moduleName}.SETTINGS.showEffectRelationship.hint`,
        scope: "client",
        requiresReload: true,
        type: String,
        choices: {
          "no": game.i18n.localize(`${moduleName}.SETTINGS.showEffectRelationship.choices.no`),
          "press": game.i18n.localize(`${moduleName}.SETTINGS.showEffectRelationship.choices.press`),
          "always": game.i18n.localize(`${moduleName}.SETTINGS.showEffectRelationship.choices.always`)
        },
        default: "no"
      }
    };
  }
  static init() {
    game.settings.registerMenu(moduleName, "rollSettingsMenu", {
      name: game.i18n.localize(`${moduleName}.SETTINGS.Menu.rollSettingsMenu.Name`),
      label: game.i18n.localize(`${moduleName}.SETTINGS.Menu.rollSettingsMenu.Name`),
      hint: "",
      icon: "fa-solid fa-dice",
      type: RollSettings,
      restricted: true
    });
    RollSettings.init();
    game.settings.registerMenu(moduleName, "hideRollMenu", {
      name: game.i18n.localize(`${moduleName}.SETTINGS.Menu.hideRollMenu.Name`),
      label: game.i18n.localize(`${moduleName}.SETTINGS.Menu.hideRollMenu.Name`),
      hint: "",
      icon: "fa-solid fa-dice",
      type: HideRollSettings,
      restricted: true
    });
    HideRollSettings.init();
    game.settings.registerMenu(moduleName, "incapacitationRollMenu", {
      name: game.i18n.localize(`${moduleName}.SETTINGS.Menu.incapacitationRollMenu.Name`),
      label: game.i18n.localize(`${moduleName}.SETTINGS.Menu.incapacitationRollMenu.Name`),
      hint: "",
      icon: "fa-solid fa-dice",
      type: IncapacitationRollSettings,
      restricted: true
    });
    IncapacitationRollSettings.init();
    game.settings.registerMenu(moduleName, "combatSettingsMenu", {
      name: game.i18n.localize(`${moduleName}.SETTINGS.Menu.combatSettingsMenu.Name`),
      label: game.i18n.localize(`${moduleName}.SETTINGS.Menu.combatSettingsMenu.Name`),
      hint: "",
      icon: "fa-solid fa-sword",
      type: CombatSettings,
      restricted: true
    });
    CombatSettings.init();
    game.settings.registerMenu(moduleName, "playerSettingsMenu", {
      name: game.i18n.localize(`${moduleName}.SETTINGS.Menu.playerSettingsMenu.Name`),
      label: game.i18n.localize(`${moduleName}.SETTINGS.Menu.playerSettingsMenu.Name`),
      hint: "",
      icon: "fa-solid fa-user",
      type: PlayerSettings,
      restricted: true
    });
    PlayerSettings.init();
    const settings = this.settings;
    for (const setting of Object.keys(settings)) {
      game.settings.register(moduleName, setting, {
        scope: "world",
        config: true,
        ...settings[setting]
      });
    }
  }
};

// .build/rules/src/hooks/init.ts
var InitSettings = class {
  static {
    __name(this, "InitSettings");
  }
  listen() {
    Pf2eRuleSettings.init();
    game.settings.register(moduleName, "addCompatibilityWithToolbelt", {
      config: true,
      scope: "world",
      name: `Add compatibility with toolbelt`,
      hint: `Only for saving throws, without rerolls`,
      default: false,
      type: Boolean
    });
    AdditionalSettings.init();
  }
};
var InitGlobalVariable = class {
  static {
    __name(this, "InitGlobalVariable");
  }
  listen() {
    GlobalNamespace.DamageRoll = CONFIG.Dice.rolls.find((r2) => r2.name === "DamageRoll");
    GlobalNamespace.CheckRoll = CONFIG.Dice.rolls.find((r2) => r2.name === "CheckRoll");
    CONFIG.queries[ACTOR_ROLL_SOCKET_TYPE] = actorRollSaveThrowAsync;
  }
};
var BaseSetup = class {
  static {
    __name(this, "BaseSetup");
  }
  listen() {
  }
};
function uniq(arr) {
  return [...new Set(arr)];
}
__name(uniq, "uniq");
Hooks.on("updateWorldTime", (_newTime, seconds, _options, _userId) => {
  if (!isActiveGM()) {
    return;
  }
  if (seconds > 0 && getSetting("fastHealingTime")) {
    handleFastHealingTime(seconds);
  }
  handleDecrementWithTime();
});
function handleDecrementWithTime() {
  let effects = game.actors.map((a2) => a2.itemTypes.effect).flat().filter((i2) => i2.getFlag(moduleName, "decrementPeriod"));
  effects.forEach(async (effect3) => {
    let flag = effect3.getFlag(moduleName, "decrementPeriod");
    if (flag) {
      let number3 = game.time.worldTime - effect3.system.start.value;
      if (number3 >= flag) {
        await effect3.update({ "system.start.value": game.time.worldTime });
        effect3.decrease();
      }
    }
  });
}
__name(handleDecrementWithTime, "handleDecrementWithTime");
async function handleFastHealingTime(seconds) {
  const multiplier = seconds / 6;
  const filter = game.actors.filter((a2) => a2.isOfType("party"));
  const actors = uniq(filter.map((p) => p.members).flat());
  const hRulesByActor = actors.reduce((o2, v) => {
    o2[v.id] = v.items.contents.flat().map((i2) => i2.rules).flat().filter((a2) => a2.constructor.name === "FastHealingRuleElement").filter((a2) => a2.test()).filter((a2) => a2.test()).filter((h) => {
      const value = h.resolveValue(h.value);
      return typeof value === "number" || typeof value === "string";
    });
    return o2;
  }, {});
  for (const id in hRulesByActor) {
    let healValue = 0;
    const aa = game.actors.get(id);
    if (!aa || !aa?.system?.attributes?.hp?.max) {
      continue;
    }
    if (aa.system.attributes.hp.value === aa.system.attributes.hp.max) {
      continue;
    }
    for (const q of hRulesByActor[id]) {
      const roll = await new GlobalNamespace.DamageRoll(`{(${q.resolveValue(q.value)})[healing]}`).evaluate();
      healValue += Math.ceil(roll.total * multiplier);
    }
    if (!healValue) {
      continue;
    }
    const newValue = aa.system.attributes.hp.value + healValue;
    if (newValue < aa.system.attributes.hp.max) {
      aa.update({ "system.attributes.hp.value": newValue });
    } else {
      aa.update({ "system.attributes.hp.value": aa.system.attributes.hp.max });
    }
  }
}
__name(handleFastHealingTime, "handleFastHealingTime");

// .build/rules/src/handlers/frightened.ts
async function decreaseFrightenedValue(combatant, encounter) {
  if (!isActiveGM()) return;
  if (externalHandles("xdy-pf2e-workbench", "decreaseFrightenedConditionEachTurn")) return;
  const actor = combatant.actor;
  if (!actor) return;
  const rollOptions = actor.getRollOptions();
  const frightened = actor.getCondition("frightened");
  if (!frightened) {
    console.log("There are no frightened condition");
    return;
  }
  if (frightened.isLocked) {
    console.log("Frightened condition is locked");
    return;
  }
  const value = frightened?.value ?? 0;
  if (!value) {
    console.log("Frightened condition has no value");
    return;
  }
  let boge = actor?.itemTypes?.effect.find((e10) => e10.slug === "effect-bogeyman-breath");
  if (boge && boge?.badge.value > 0) {
    console.log("Frightened condition not decreased - Bogeyman Breath");
    return;
  }
  const runes = encounter.turns.filter((c) => c.actor?.isEnemyOf(actor)).filter((c) => distanceIsCorrect(c.token, combatant.token, 30)).filter((c) => !CONFIG.Canvas.polygonBackends.move.testCollision(c.token.center, combatant.token.center, {
    type: "sight",
    mode: "any"
  })).map((c) => c.actor.itemTypes.armor.find((a2) => a2.isEquipped && (a2.isInvested || c.actor.isOfType("npc")))).filter((b) => !!b).map((a2) => {
    return {
      les: a2.system.runes.property.includes("lesserDread"),
      med: a2.system.runes.property.includes("moderateDread"),
      gre: a2.system.runes.property.includes("greaterDread")
    };
  }).reduce((obj, value2) => {
    obj.les = obj.les || value2.les;
    obj.med = obj.med || value2.med;
    obj.gre = obj.gre || value2.gre;
    return obj;
  }, {});
  let maxValueCheck = 0;
  if (runes.gre) {
    const res = await actorRollSaveThrow(combatant.actor, "will", {
      dc: {
        label: game.i18n.localize("PF2E.ArmorPropertyRuneGreaterDread"),
        value: 38
      }
    });
    if (!res || res.degreeOfSuccess === 0 || res.degreeOfSuccess === 1) {
      console.log("Frightened condition not decreased - gre rune, fail dread rune");
      return;
    }
  } else if (runes.med) {
    const res = await actorRollSaveThrow(combatant.actor, "will", {
      dc: {
        label: game.i18n.localize("PF2E.ArmorPropertyRuneModerateDread"),
        value: 29
      }
    });
    if (!res) {
      console.log("Frightened condition not decreased - med dread rune, skipped roll");
      return;
    }
    if (res.degreeOfSuccess === 0 || res.degreeOfSuccess === 1) {
      maxValueCheck = 2;
    }
  } else if (runes.les) {
    const res = await actorRollSaveThrow(combatant.actor, "will", {
      dc: {
        label: game.i18n.localize("PF2E.ArmorPropertyRuneLesserDread"),
        value: 20
      }
    });
    if (!res) {
      console.log("Frightened condition not decreased - les dread rune, skipped roll");
      return;
    }
    if (res.degreeOfSuccess === 0 || res.degreeOfSuccess === 1) {
      maxValueCheck = 1;
    }
  }
  const reduceValue = actor.itemTypes.feat.find((feat) => feat.slug === "dwarven-doughtiness") ? 2 : 1;
  const newValue = Math.max(value - reduceValue, maxValueCheck);
  if ((rollOptions.includes("self:effect:antagonize") || rollOptions.includes("self:effect:spiral-of-horrors") || rollOptions.includes("self:effect:remorseless-lash") || rollOptions.includes("self:effect:lift-natures-caul-critical-failure")) && newValue < 1) {
    console.log("Frightened condition can't be reduced value below 1");
    return;
  }
  if (newValue >= value) {
    console.log(`Frightened: Old value ${value}, New value ${newValue}`);
    return;
  }
  if (!newValue) {
    console.log(`Frightened condition is deleted`);
    await actor.deleteEmbeddedDocuments("Item", [frightened.id]);
  } else {
    console.log(`Frightened condition is updated, newValue: ${newValue}`);
    await game.pf2e.ConditionManager.updateConditionValue(frightened.id, actor, newValue);
  }
}
__name(decreaseFrightenedValue, "decreaseFrightenedValue");

// .build/rules/src/handlers/actions.ts
async function explorationEffectIcon(rule, mm) {
  if (!mm.data?.system?.exploration) {
    return;
  }
  const data = mm.data;
  const actor = mm.mainActor;
  const currentActivities = data.system.exploration.map((id) => actor.items.get(id)?.slug);
  const effects = actor.itemTypes.effect.filter((e10) => GlobalNamespace.ACTIVITY_EXPLORATION_EFFECTS_SWAP[e10.sourceId]);
  for (const e10 of effects) {
    if (!currentActivities.includes(GlobalNamespace.ACTIVITY_EXPLORATION_EFFECTS[e10.sourceId])) {
      e10.delete();
      if (e10.sourceId === effectUUID("XiVLHjg5lQVMX8Fj")) {
        const pack = game.packs.get("perceptive.perceptive");
        if (pack) {
          const tok = actor.getActiveTokens()[0];
          if (tok) {
            tok.control({ releaseOthers: true });
            executeMacro((await pack.getDocuments()).find((i2) => i2.name === "Remove lingering AP selected")?.toObject());
            tok.release();
          }
        }
      }
    }
  }
  for (const activity of currentActivities) {
    const effectUuid = GlobalNamespace.ACTIVITY_EXPLORATION_EFFECTS[activity];
    if (effectUuid) {
      addItemToActor(actor, await createItemObjectUuid(effectUuid, mm));
    }
  }
  const foll = getEffectBySourceId(actor, "Compendium.pf2e.other-effects.Item.VCSpuc3Tf3XWMkd3");
  if (!currentActivities.includes("follow-the-expert") && foll) {
    foll.delete();
  }
  if (!foll && currentActivities.includes("follow-the-expert")) {
    addItemToActor(actor, await createItemObjectUuid("Compendium.pf2e.other-effects.Item.VCSpuc3Tf3XWMkd3", mm));
  }
  const scout = getEffectBySourceId(actor, "Compendium.pf2e.other-effects.Item.EMqGwUi3VMhCjTlF");
  if (!currentActivities.includes("scout") && scout?.system?.context?.origin?.actor === actor.uuid) {
    scout.delete();
  }
  if (!scout && currentActivities.includes("scout")) {
    addItemToActor(actor, await createItemObjectUuid("Compendium.pf2e.other-effects.Item.EMqGwUi3VMhCjTlF", mm));
  }
  const partyMembers = [...actor.parties.map((p) => p.members)].flat().filter((a2) => a2.uuid !== actor.uuid);
  if (partyMembers.length > 0) {
    const is = mm.rollOptions.has("feat:incredible-scout");
    const ded = mm.rollOptions.has("feat:scout-dedication");
    if (currentActivities.includes("scout")) {
      for (const pm of partyMembers) {
        addItemToActor(pm, await createItemObjectUuid(
          ded ? effectUUID("U7tuKcRePhSu2C2P") : is ? "Compendium.pf2e.feat-effects.Item.la8rWwUtReElgTS6" : "Compendium.pf2e.other-effects.Item.EMqGwUi3VMhCjTlF",
          mm
        ));
      }
    } else {
      for (const tt of partyMembers) {
        const _ef = getEffectBySourceId(tt, ded ? effectUUID("U7tuKcRePhSu2C2P") : is ? "Compendium.pf2e.feat-effects.Item.la8rWwUtReElgTS6" : "Compendium.pf2e.other-effects.Item.EMqGwUi3VMhCjTlF");
        if (_ef && _ef?.system?.context?.origin?.actor === actor.uuid) {
          deleteItem(_ef);
        }
      }
    }
  }
}
__name(explorationEffectIcon, "explorationEffectIcon");
async function notifyExplorationActivity(rule, mm) {
  const data = mm.data;
  const actor = mm.mainActor;
  if (!data?.system?.exploration) {
    return;
  }
  if (!actor.system.exploration) {
    return;
  }
  const newActivity = data.system.exploration.map((a2) => actor.items.get(a2)?.name).filter(Boolean);
  const oldActivity = foundry.utils.deepClone(mm.previousExploration ?? actor.system.exploration).map((a2) => actor.items.get(a2)?.name).filter(Boolean);
  const messages = [];
  const stop = oldActivity.filter((x) => !newActivity.includes(x));
  let stopWord;
  if (stop.length === 0) {
    stopWord = "";
  } else if (stop.length === 1) {
    stopWord = stop[0] + " exploration activity";
  } else {
    stopWord = stop.join(", ") + " exploration activities";
  }
  let newActivityWord;
  if (newActivity.length === 0) {
    newActivityWord = "";
  } else if (newActivity.length === 1) {
    newActivityWord = newActivity[0] + " exploration activity";
  } else {
    newActivityWord = newActivity.join(", ") + " exploration activities";
  }
  if (newActivityWord) {
    messages.push(`${actor.name} is now using ${newActivityWord}.`);
  }
  if (stopWord) {
    messages.push(`${actor.name} has stopped using ${stopWord}.`);
  }
  if (messages.length) {
    ChatMessage.create({
      flags: {
        [moduleName]: {}
      },
      whisper: ChatMessage.getWhisperRecipients("GM").map((u) => u.id),
      style: CONST.CHAT_MESSAGE_STYLES.OTHER,
      content: messages.join(" ")
    });
  }
}
__name(notifyExplorationActivity, "notifyExplorationActivity");
async function conjureBullet(rule, mm) {
  const res = await foundry.applications.api.DialogV2.wait({
    content: "Select type of ammon",
    buttons: [{ action: "bullet", label: "Bullet" }, { action: "bolt", label: "Bolt" }]
  });
  if (!res) {
    return;
  }
  const uuid4 = res === "bullet" ? "Compendium.pf2e.equipment-srd.Item.MKSeXwUm56c15MZa" : "Compendium.pf2e.equipment-srd.Item.AITVZmakiu3RgfKo";
  const obj = (await fromUuid(uuid4)).toObject();
  obj.system.quantity = 1;
  obj.flags = foundry.utils.mergeObject(obj.flags ?? {}, { [moduleName]: { tempEndTurn: true } });
  addItemToActor(mm.mainActor, obj);
}
__name(conjureBullet, "conjureBullet");
var RollInitiativeItems = [
  "Compendium.pf2e.feats-srd.Item.0IVnIC6gQUdQyM8b",
  "Compendium.pf2e.feats-srd.Item.ePObIpaJDgDb9CQj",
  "Compendium.pf2e.feats-srd.Item.18UQefmhcNq6tFav",
  "Compendium.pf2e.feats-srd.Item.3kH0fGOIoYvPNQsq",
  "Compendium.pf2e.feats-srd.Item.BV9k3nmVrWDLv8z6",
  "Compendium.pf2e.feats-srd.Item.Bk07joho2dUG3lVw",
  "Compendium.pf2e.feats-srd.Item.DmcJtpMBSh3R5MHI",
  "Compendium.pf2e.feats-srd.Item.Gcliatty0MGYbTVV",
  "Compendium.pf2e.feats-srd.Item.JJPoMcxUf3QoKA6h",
  "Compendium.pf2e.feats-srd.Item.LI9VtCaL5ZRk0Wo8",
  "Compendium.pf2e.feats-srd.Item.OOBSMpdAfYuiiQqo",
  "Compendium.pf2e.feats-srd.Item.QA4IJbtW1NoYJY9M",
  "Compendium.pf2e.feats-srd.Item.T8cBEhuHWkh3MqgO",
  "Compendium.pf2e.feats-srd.Item.UHJ93iBd1Q5iKbKa",
  "Compendium.pf2e.feats-srd.Item.tOtrtDR7ftHhPFm4",
  "Compendium.pf2e.feats-srd.Item.yeSyGnYDkl2GUNmu"
];
async function rollInitiative(rule, mm) {
  const actor = mm.mainActor;
  const items = actor?.items.filter((a2) => RollInitiativeItems.includes(a2.sourceId));
  for (const item2 of items) {
    if (await foundry.applications.api.DialogV2.confirm({ window: { title: item2.name }, content: "Do you want use free action?", rejectClose: false })) {
      item2.toMessage();
      return;
    }
  }
  const quickTempered = getFeatBySourceId(mm.mainActor, "Compendium.pf2e.classfeatures.Item.04lXNnt73rF3RNc4");
  if (quickTempered) {
    const armor = mm.mainActor?.itemTypes.armor.find((a2) => a2.isEquipped && a2.system.category === "heavy");
    if (!mm.rollOptions.has("self:condition:encumbered") && !armor) {
      if (await foundry.applications.api.DialogV2.confirm({ window: { title: "Quick-Tempered" }, content: "Do you want use free action?", rejectClose: false })) {
        quickTempered.toMessage();
        addItemToActor(mm.mainActor, await createItemObjectUuid("Compendium.pf2e.feat-effects.Item.z3uyCMBddrPK5umr", mm));
      }
    }
  }
}
__name(rollInitiative, "rollInitiative");
async function rageImmunity(rule, mm) {
  addItemToActor(mm.mainActor, await createItemObjectUuid("Compendium.pf2e.feat-effects.Item.MaepXeSHiMoWDm7u", mm));
}
__name(rageImmunity, "rageImmunity");
async function unleashPsycheBacklash(rule, mm) {
  const actor = mm.mainActor;
  if (!actor || !game.combat?.started || !actor.combatant) return;
  const condition = game.pf2e.ConditionManager.getCondition("stupefied");
  const effect3 = foundry.utils.deepClone(EMPTY_EFFECT);
  effect3._id = foundry.utils.randomID();
  effect3.name = "Effect: Unleash Psyche (Backlash)";
  effect3.system.slug = "effect-unleash-psyche-backlash";
  effect3.system.duration = { value: 2, unit: "rounds", sustained: false, expiry: "turn-start" };
  effect3.system.rules = [{ key: "GrantItem", uuid: condition.sourceId, onDeleteActions: { grantee: "cascade" }, alterations: [{ mode: "override", property: "badge-value", itemType: "condition", value: 1 }] }];
  await game.mau.effects.createEmbeddedItem(actor, effect3);
}
__name(unleashPsycheBacklash, "unleashPsycheBacklash");
async function criticalSpecializationSpear(rule, mm) {
  addItemToActor(mm.targetActor, await createItemObjectUuid(effectUUID("lsICo0LAyrWy2cDm"), mm));
}
__name(criticalSpecializationSpear, "criticalSpecializationSpear");
async function criticalSpecializationSword(rule, mm) {
  addItemToActor(mm.targetActor, await createItemObjectUuid(effectUUID("YsNqG4OocHoErbc9"), mm));
}
__name(criticalSpecializationSword, "criticalSpecializationSword");
async function criticalSpecializationBow(rule, mm) {
  if (mm.targetToken?.elevation === 0) {
    addConditionForActor(mm.targetActor, "immobilized");
  }
}
__name(criticalSpecializationBow, "criticalSpecializationBow");
async function criticalSpecializationAxe(rule, mm) {
  let lastAttack = game.messages.contents.slice(-10).reverse().find((m) => triggerType(m) === "attack-roll" && m.item === mm.item);
  if (!lastAttack || !mm.targetToken) {
    return;
  }
  lastAttack = Number(lastAttack.content);
  if (isNaN(lastAttack)) {
    return;
  }
  const targets2 = mm.targetToken.scene.tokens.contents.filter((a2) => distanceIsCorrect(a2, mm.targetToken, 5)).filter((t7) => t7.actor && !t7.hidden).filter((t7) => t7.actor !== mm.mainActor).filter((t7) => t7.actor !== mm.targetActor).filter((t7) => !t7.actor.itemTypes.condition.find((c) => c.slug === "undetected")).filter((t7) => !t7.actor.itemTypes.condition.find((c) => c.slug === "invisible")).filter((t7) => t7.actor.isEnemyOf(mm.mainActor)).filter((t7) => distanceIsCorrect(t7, mm.mainToken, mm.mainActor.attributes.reach.base + (mm.item.traits.has("reach") ? 5 : 0)));
  const damageType = mm.roll?.terms[0]?.rolls[0]?.options?.flavor;
  const diceTotal = mm.roll?.terms[0]?.dice[0]?.total ?? 0;
  if (targets2.length === 1) {
    handleAddDamage(mm, targets2[0], lastAttack, diceTotal, damageType);
  } else if (targets2.length > 1) {
    const selects = targets2.map((w) => `<option value=${w.uuid}>${showName(w) ? w.name : "Unknown token"}</option>`).join("");
    const { uuid: uuid4 } = (await foundry.applications.api.DialogV2.wait({
      window: { title: "Select target" },
      content: ` <select id="map">     ${selects} </select>  `,
      rejectClose: false,
      buttons: [{ action: "ok", label: "Attack", icon: "<i class='fa-solid fa-hand-fist'></i>", default: true, callback: /* @__PURE__ */ __name((_event, _button, dialog) => {
            return { uuid: dialog.element.querySelector("#map").value };
          }, "callback") }, { action: "cancel", label: "Cancel", icon: "<i class='fa-solid fa-ban'></i>" }]
    })) ?? {};
    if (!uuid4) {
      return;
    }
    handleAddDamage(mm, targets2.find((a2) => a2.uuid === uuid4), lastAttack, diceTotal, damageType);
  } else {
    ChatMessage.create({
      flags: {
        [moduleName]: {}
      },
      user: game.user.id,
      content: `No targets for Critical Specialization Axe`,
      style: CONST.CHAT_MESSAGE_STYLES.OTHER
    });
  }
}
__name(criticalSpecializationAxe, "criticalSpecializationAxe");
async function handleAddDamage(mm, target, lastAttack, totalDamage, damageType) {
  const newDc = target.actor.getStatistic("armor").dc.value;
  if (newDc > lastAttack) {
    ChatMessage.create({
      flags: {
        [moduleName]: {}
      },
      user: game.user.id,
      content: `Target of Critical Specialization has bigger DC than attack roll`,
      style: CONST.CHAT_MESSAGE_STYLES.OTHER
    });
  } else {
    const roll = new GlobalNamespace.DamageRoll(`${totalDamage}[${damageType}]`);
    await roll.evaluate({ async: true });
    roll.toMessage(
      {
        speaker: mm.speaker,
        flags: {
          "pf2e-toolbelt": { targetHelper: { targets: [target.uuid] } },
          pf2e: {
            target: { actor: target.actor.uuid, token: target.uuid },
            context: { target: { actor: target.actor.uuid, token: target.uuid } }
          }
        }
      }
    );
  }
}
__name(handleAddDamage, "handleAddDamage");
async function criticalSpecializationFortitudeRollSavingThrow(rule, mm) {
  actorRollSaveThrow(
    mm.targetActor,
    "fortitude",
    {
      dc: {
        value: mm.mainActor.attributes.classDC.value
      },
      item: mm.item,
      origin: mm.mainActor,
      extraRollOptions: ["critical-specialization", `critical-specialization-${mm.item?.group || "brawling"}`]
    }
  );
}
__name(criticalSpecializationFortitudeRollSavingThrow, "criticalSpecializationFortitudeRollSavingThrow");
async function criticalSpecializationReflexRollSavingThrow(rule, mm) {
  actorRollSaveThrow(
    mm.targetActor,
    "reflex",
    {
      dc: {
        value: mm.mainActor.attributes.classDC.value
      },
      item: mm.item,
      origin: mm.mainActor,
      extraRollOptions: ["critical-specialization", `critical-specialization-${mm.item.group}`]
    }
  );
}
__name(criticalSpecializationReflexRollSavingThrow, "criticalSpecializationReflexRollSavingThrow");
async function disarm(rule, mm) {
  const targetActor = mm.targetActor;
  if (targetActor?.isOfType("character")) {
    const availableWeapons = targetActor.system.actions.filter((a2) => a2.ready && !a2.item.parentItem && !a2.item.traits?.has("unarmed")).map((a2) => a2.item);
    if (availableWeapons.length === 0) {
      ui.notifications.info(`Target can not be disarmed`);
      return;
    } else {
      let w;
      if (availableWeapons.length === 1) {
        w = availableWeapons[0];
      } else {
        const weaponOptions = availableWeapons.map((w2) => `<option value=${w2.id}>${w2.name}</option>`).join("");
        const { currentWeapon } = (await foundry.applications.api.DialogV2.wait({
          window: { title: "Select target" },
          content: ` <select id="fob1" autofocus>     ${weaponOptions} </select>  `,
          buttons: [{
            action: "ok",
            label: "Select",
            icon: "<i class='fa-solid fa-hand-fist'></i>",
            callback: /* @__PURE__ */ __name((event2, button, form) => {
              return { currentWeapon: form.element.querySelector("#fob1").value };
            }, "callback")
          }, { action: "cancel", label: "Cancel", icon: "<i class='fa-solid fa-ban'></i>" }],
          default: "ok"
        })) ?? {};
        if (!currentWeapon) {
          return;
        }
        w = availableWeapons.find((a2) => a2.id === currentWeapon);
      }
      changeCarryTypeToWorn(w);
    }
  }
  if (targetActor?.isOfType("npc")) {
    const availableWeapons = targetActor.system.actions.filter((a2) => a2.item?.getFlag("pf2e", "linkedWeapon"));
    if (!availableWeapons.length) {
      ui.notifications.info(`Target can not be disarmed`);
      return;
    } else {
      if (!targetActor.items.find((a2) => a2.name === "Fist")) {
        const meleeWeapon = targetActor.items.find((a2) => a2.type === "melee");
        const linkedWeapon = targetActor.items.get(meleeWeapon?.getFlag("pf2e", "linkedWeapon"));
        addItemToActor(targetActor, {
          "img": "icons/svg/sword.svg",
          "name": "Fist",
          "system": {
            "attack": { "value": "" },
            "attackEffects": { "value": [] },
            "bonus": { "value": Math.round(1.5 * targetActor.level + 7) - 2 - (linkedWeapon?.system?.runes?.potency ?? 0) },
            "damageRolls": {
              "i5fbgj11zgotcbbvldhv": {
                "damage": `1d4+${targetActor.system.abilities.str.mod}`,
                "damageType": "bludgeoning"
              }
            },
            "description": { "value": "" },
            "rules": [],
            "slug": null,
            "traits": { "rarity": "common", "value": ["agile", "finesse", "nonlethal", "unarmed"] },
            "weaponType": { "value": "melee" }
          },
          "type": "melee"
        });
      }
    }
  }
  ui.notifications.info(`${mm.mainActor.name} disarmed target`);
}
__name(disarm, "disarm");
async function huntPrey(rule, mm) {
  const size = mm.tokenTargets.size;
  const doublePrey = mm.rollOptions.has("feat:double-prey");
  if (size !== 1 && !doublePrey) {
    ui.notifications.info(`${mm.mainActor.name} needs to choose target for Hunt Prey`);
    return;
  }
  if (size !== 1 && size !== 2 && doublePrey) {
    ui.notifications.info(`${mm.mainActor.name} needs to choose 1 ot 2 targets for Hunt Prey`);
    return;
  }
  const tokens = mm.mainToken?.scene?.tokens ?? canvas.scene?.tokens ?? [];
  tokens.map((token) => token.actor).filter((a2) => !!a2).flatMap((a2) => {
    return getAllEffectBySourceIdAndOwner(a2, effectUUID("a51AN6VfpW9b4ttm"), mm.mainActor.uuid);
  }).forEach((effect3) => deleteItem(effect3));
  const aEffect = (await fromUuid(effectUUID("a51AN6VfpW9b4ttm"))).toObject();
  aEffect.name = aEffect.name.replace("Actor", mm.mainActor.name);
  aEffect.img = mm.mainToken?.texture?.src;
  aEffect.system.context = foundry.utils.mergeObject(aEffect.system.context ?? {}, {
    "origin": {
      "actor": mm.mainActor?.uuid,
      "item": mm?.item?.uuid,
      "token": mm.mainToken?.uuid
    }
  });
  for (const t7 of game.user.targets) {
    addItemToActor(t7.actor, aEffect);
  }
  if (!mm.mainActor?.rollOptions.all["hunted-prey"]) {
    mm.mainActor?.toggleRollOption("all", "hunted-prey");
  }
}
__name(huntPrey, "huntPrey");
function treatWoundsAction(rule, mm) {
  if (!game.combat?.started) {
    if (!(mm.roll instanceof GlobalNamespace.CheckRoll)) {
      return;
    }
    if (mm.tokenTargets.size === 1) {
      const [first] = mm.tokenTargets;
      treatWounds(mm, first.actor);
    } else if (mm.rollOptions.has("feat:ward-medic")) {
      game.user.targets.forEach((a2) => {
        treatWounds(mm, a2.actor);
      });
    } else {
      ui.notifications.info(`Need to select 1 token as target`);
    }
  }
}
__name(treatWoundsAction, "treatWoundsAction");
async function battleMedicineAction(rule, mm) {
  if (game.combat?.started) {
    if (!(mm.roll instanceof GlobalNamespace.CheckRoll)) {
      return;
    }
    if (!mm.rollOptions.has("feat:battle-medicine")) {
      ui.notifications.info(`${mm.mainActor.name} hasn't Battle Medicine Feat`);
      return;
    }
    if (game.user.targets.size === 1) {
      const [first] = game.user.targets;
      const immuns = [
        ...getAllEffectBySourceIdAndOwner(first.actor, "Compendium.pf2e.feat-effects.Item.2XEYQNZTCGpdkyR6", mm.mainActor.uuid)
      ];
      let applyTreatWoundsImmunity = true;
      if (immuns.length > 0) {
        if (mm.rollOptions.has("feat:medic-dedication")) {
          if (immuns.length > 1) {
            applyTreatWoundsImmunity = false;
            if (mm.mainActor.system.skills.medicine.rank >= 3) {
              const minV = Math.min(...immuns.map((a2) => game.time.worldTime - a2.system.start.value));
              if (minV >= 3600) {
                applyTreatWoundsImmunity = true;
              }
            }
          }
        } else {
          applyTreatWoundsImmunity = false;
        }
      }
      if (applyTreatWoundsImmunity) {
        let itemData = await createItemObjectUuid("Compendium.pf2e.feat-effects.Item.2XEYQNZTCGpdkyR6", mm);
        if (mm.mainToken) {
          itemData.img = mm.mainToken.texture.src;
        }
        if (isActorHeldEquipment(mm.mainActor, "battle-medics-baton") || mm.rollOptions.has("feature:forensic-medicine-methodology") || first.actor?.rollOptions.all["feat:robust-health"]) {
          itemData.system.duration.unit = "hours";
          addItemToActor(first.actor, itemData);
        } else {
          addItemToActor(first.actor, itemData);
        }
      } else {
        ui.notifications.info(`${first.actor.name} has Battle Medicine Immunity`);
      }
    }
  }
}
__name(battleMedicineAction, "battleMedicineAction");
function isActorHeldEquipment(actor, item2) {
  return actor?.itemTypes?.equipment?.find((a2) => a2.isHeld && a2.slug === item2);
}
__name(isActorHeldEquipment, "isActorHeldEquipment");
async function treatWounds(mm, target) {
  if (!target.rollOptions?.all["self:effect:treat-wounds-immunity"]) {
    let itemData = await createItemObjectUuid("Compendium.pf2e.feat-effects.Lb4q2bBAgxamtix5", mm);
    if (mm.mainToken) {
      itemData.img = mm.mainToken.texture.src;
    }
    if (mm.rollOptions.has("feat:continual-recovery")) {
      itemData.system.duration.unit = "minutes";
      itemData.system.duration.value = 10;
    }
    addItemToActor(target, itemData);
  } else {
    ui.notifications.info(`${target.name} has Treat Wounds Immunity`);
  }
}
__name(treatWounds, "treatWounds");
async function feintCriticalFailure(rule, mm) {
  await setFeintEffect(mm, true, true);
}
__name(feintCriticalFailure, "feintCriticalFailure");
async function feint(rule, mm) {
  const scoundrel = mm.rollOptions.has("feature:scoundrel");
  if (mm.rollOptions.has("goading-feint")) {
    let eff = await createItemObjectUuid("Compendium.pf2e.feat-effects.Item.rflbFzV44Fd6aBLE", mm);
    let cSet = eff.system.rules.filter((r2) => r2.key === "ChoiceSet");
    if (cSet.length === 1) {
      cSet[0].selection = mm.rollOptions.has("outcome:criticalSuccess") ? "critical-success" : "success";
    }
    addItemToActor(mm.targetActor, eff, mm?.messageId);
  } else if (mm.rollOptions.has("outcome:criticalSuccess") && scoundrel) {
    addItemToActor(mm.targetActor, await createItemObjectUuid(effectUUID("YsNqG4OocHoErbc9"), mm), mm?.messageId);
  } else if (mm.rollOptions.has("outcome:criticalSuccess") || scoundrel) {
    await setFeintEffect(mm, true);
  } else {
    await setFeintEffect(mm, false);
  }
  if (mm.rollOptions.has("feat:distracting-feint")) {
    addItemToActor(mm.targetActor, await createItemObjectUuid("Compendium.pf2e.feat-effects.Item.7hRgBo0fRQBxMK7g", mm), mm?.messageId);
  }
  if (mm.rollOptions.has("feat:devrins-dazzling-diversion")) {
    const newEffect = foundry.utils.deepClone(EMPTY_EFFECT);
    newEffect._id = foundry.utils.randomID();
    newEffect.system.rules.push({
      "key": "GrantItem",
      "onDeleteActions": { "grantee": "restrict" },
      "uuid": "Compendium.pf2e.conditionitems.Item.TkIyaNPgTZFBCCuh"
    });
    newEffect.system.context = {
      "origin": {
        "actor": mm.mainActor?.uuid,
        "item": mm.item?.uuid,
        "token": mm.mainToken?.uuid
      }
    };
    newEffect.name += "Devrin's Dazzling Diversion";
    if (mm.rollOptions.has("outcome:criticalSuccess")) {
      newEffect.system.duration.unit = "rounds";
      newEffect.system.duration.value = 1;
    } else {
      newEffect.system.duration.expiry = "turn-end";
      newEffect.system.duration.unit = "rounds";
      newEffect.system.duration.value = 0;
    }
    addItemToActor(mm.targetActor, newEffect);
  }
}
__name(feint, "feint");
async function deleteFeintEffects(rule, mm) {
  const aef = mm.mainActor?.itemTypes.effect.find((e10) => e10.slug === `effect-feint-success-${mm.mainActor?.id}-${mm?.targetActor?.id}`);
  const tef = mm.targetActor?.itemTypes.effect.find((e10) => e10.slug === `effect-feint-success-${mm.mainActor?.id}`);
  if (aef && tef) {
    deleteItem(aef);
    deleteItem(tef);
  }
}
__name(deleteFeintEffects, "deleteFeintEffects");
async function setFeintEffect(mm, isCrit = false, isCritFail = false) {
  const actor = isCritFail ? mm.targetActor : mm.mainActor;
  const target = isCritFail ? mm.mainActor : mm.targetActor;
  const effect3 = (await fromUuid(isCrit ? effectUUID("lwcyhD03jVchmPGm") : effectUUID("P6DGk2h38xE8O0pw"))).toObject();
  let actorId = actor.id.toLowerCase();
  let targetId = target.id.toLowerCase();
  effect3.system.slug = effect3.system.slug.replace("attacker", actorId);
  effect3.name += ` ${actor.name}`;
  effect3.system.context = foundry.utils.mergeObject(effect3.system.context ?? {}, {
    "origin": {
      "actor": mm.mainActor?.uuid,
      "item": mm?.item?.uuid,
      "token": mm.mainToken?.uuid
    },
    "roll": null,
    "target": null
  });
  effect3.system.start.initiative = null;
  const aEffect = (await fromUuid(isCrit ? effectUUID("jfn0eHEAnoxNI7YS") : effectUUID("XcJAldj3qsmLKjSL"))).toObject();
  aEffect.system.slug = aEffect.system.slug.replace("attacker", actorId).replace("target", targetId);
  aEffect.system.rules[0].predicate[0] = aEffect.system.rules[0].predicate[0].replace("attacker", actorId);
  aEffect.system.rules[0].predicate[1] = aEffect.system.rules[0].predicate[1].replace("attacker", actorId).replace("target", targetId);
  aEffect.system.rules[1].predicate[1] = aEffect.system.rules[1].predicate[1].replace("attacker", actorId);
  aEffect.system.rules[1].predicate[2] = aEffect.system.rules[1].predicate[2].replace("attacker", actorId).replace("target", targetId);
  aEffect.name += ` ${target.name}`;
  addItemToActor(actor, aEffect, mm.messageId);
  addItemToActor(target, effect3, mm.messageId);
  if (isCrit) {
    let qq = getEffectBySourceId(actor, effectUUID("VQlbBXSi4o6xZ9XM"));
    if (qq) {
      deleteItem(qq);
      qq = qq.toObject();
      qq.system.duration.unit = "rounds";
      qq.system.duration.value = 1;
      addItemToActor(actor, qq);
    }
  }
}
__name(setFeintEffect, "setFeintEffect");
async function demoralize(rule, mm) {
  const targetActor = mm.targetActor;
  const dd = getAllEffectBySourceIdAndOwner(targetActor, effectUUID("DFLW2gzu0PGeX6zu"), mm.mainActor.uuid);
  if (dd.length === 0) {
    const i2 = mm?.targetActor?.attributes?.immunities?.map((a2) => a2.type) ?? [];
    if (i2.some((d) => ["mental", "fear-effects", "emotion"].includes(d))) {
      sendGMNotification(`${targetActor.name} has Immunity to Demoralize action. Has mental, fear or emotion immunity`);
    } else {
      const decryThief = mm.rollOptions.has("feat:decry-thief");
      if (mm.rollOptions.has("outcome:success")) {
        addConditionForActor(targetActor, "frightened 1", mm.messageId);
        if (decryThief) {
          addItemToActor(targetActor, await createItemObjectUuid("Compendium.pf2e.feat-effects.Item.FyaekbWsazkJhJda", mm, { choiceSetSelection: { speed: -5, stealth: -2 } }), mm.messageId);
        }
      } else if (mm.rollOptions.has("outcome:criticalSuccess")) {
        addConditionForActor(targetActor, "frightened 2", mm.messageId);
        if (decryThief) {
          addItemToActor(targetActor, await createItemObjectUuid("Compendium.pf2e.feat-effects.Item.FyaekbWsazkJhJda", mm, { choiceSetSelection: { speed: -10, stealth: -4 } }), mm.messageId);
        }
      }
    }
    let itemData = await createItemObjectUuid(effectUUID("DFLW2gzu0PGeX6zu"), mm);
    itemData.img = mm.mainToken?.texture?.src ?? mm.mainActor.img;
    itemData.name += `  (${mm.mainActor.name})`;
    addItemToActor(targetActor, itemData, mm.messageId);
  }
}
__name(demoralize, "demoralize");
function escape3(rule, mm) {
  [
    ...getAllEffectBySourceIdAndOwner(mm.mainActor, effectUUID("zol83j7l2cBSmY3a"), mm.targetActor.uuid),
    ...getAllEffectBySourceIdAndOwner(mm.mainActor, effectUUID("5MNn6cmXxbORB8x8"), mm.targetActor.uuid)
  ].forEach((e10) => {
    deleteItem(e10);
  });
}
__name(escape3, "escape");
function trueShapeBomb(rule, mm) {
  ui.notifications.info(`${mm.mainActor.name} fails saving-throw. Need to delete morph/polymorph effects from actor`);
}
__name(trueShapeBomb, "trueShapeBomb");
async function masterStrike(rule, mm) {
  const target = mm.targetActor;
  if (!target) {
    return;
  }
  addItemToActor(target, await createItemObjectUuid(effectUUID("gVd4wmPDvwpD7hsC"), mm));
}
__name(masterStrike, "masterStrike");
async function handleMasterStrikeResult(rule, mm) {
  if (mm.rollOptions.has("outcome:criticalFailure")) {
    ChatMessage.create({
      flags: {
        [moduleName]: {}
      },
      style: CONST.CHAT_MESSAGE_STYLES.OOC,
      content: `The ${mm.mainToken?.name} is paralyzed for 4 rounds, knocked @UUID[Compendium.pf2e.conditionitems.Item.fBnFDH2MTzgFijKf]{Unconscious} for 2 hours, or killed (your choice).`
    });
  } else if (mm.rollOptions.has("outcome:failure")) {
    addItemToActor(mm.mainActor, await createItemObjectUuid(effectUUID("5Mk3CmmLDTLVf8l5"), mm));
  } else if (mm.rollOptions.has("outcome:success")) {
    const originActor = mm.messageFlags?.pf2e?.origin?.actor ?? mm.messageFlags?.pf2e?.context?.origin?.actor;
    if (originActor) {
      const o2 = (await fromUuid(effectUUID("KLd1H370WVyj1uih"))).toObject();
      o2.system.context = {
        "origin": {
          "actor": originActor,
          "item": mm.item?.uuid,
          "rollOptions": mm.item?.getRollOptions()
        }
      };
      addItemToActor(mm.mainActor, o2);
    }
  }
}
__name(handleMasterStrikeResult, "handleMasterStrikeResult");
async function debilitatingStrikeAttack(rule, mm) {
  if (mm.rollOptions.has("outcome:criticalSuccess")) {
    if (mm.rollOptions.has("second-debilitation:critical") || mm.rollOptions.has("debilitation:critical")) {
      mm.mainActor.itemTypes.feat.find((a2) => "Compendium.pf2e.feats-srd.Item.lPTcPIshChHWz4J6" === a2.sourceId)?.toMessage();
    }
  }
  const eff = "Compendium.pf2e.feat-effects.Item.yBTASi3FvnReAwHy";
  const effDamage = "Compendium.pf2e.feat-effects.Item.ZZXIUvZqqIxkMfYa";
  if (mm.rollOptions.has("second-debilitation:off-guard") || mm.rollOptions.has("second-debilitation:enfeebled") || mm.rollOptions.has("second-debilitation:speed-penalty") || mm.rollOptions.has("second-debilitation:precision-damage") || mm.rollOptions.has("second-debilitation:reduce-cover") || mm.rollOptions.has("second-debilitation:prevent-flanking") || mm.rollOptions.has("debilitation:off-guard") || mm.rollOptions.has("debilitation:enfeebled") || mm.rollOptions.has("debilitation:speed-penalty") || mm.rollOptions.has("debilitation:precision-damage") || mm.rollOptions.has("debilitation:reduce-cover") || mm.rollOptions.has("debilitation:prevent-flanking")) {
    const exist = [
      ...getAllEffectBySourceIdAndOwner(mm.targetActor, eff, mm.mainActor.uuid),
      ...getAllEffectBySourceIdAndOwner(mm.targetActor, effDamage, mm.mainActor.uuid)
    ];
    for (const i2 of exist) {
      deleteItem(i2);
    }
    deleteItem(getEffectBySourceId(mm.mainActor, effDamage));
    if (mm.rollOptions.has("second-debilitation:precision-damage") || mm.rollOptions.has("debilitation:precision-damage")) {
      addItemToActor(mm.mainActor, await createItemObjectUuid(effDamage, mm));
    }
  }
}
__name(debilitatingStrikeAttack, "debilitatingStrikeAttack");
async function debilitatingStrike(rule, mm) {
  const rules = [];
  if (mm.rollOptions.has("second-debilitation:enfeebled") || mm.rollOptions.has("debilitation:enfeebled")) {
    rules.push({
      "key": "GrantItem",
      "onDeleteActions": { "grantee": "restrict" },
      "uuid": "Compendium.pf2e.conditionitems.Item.MIRkyAjyBeXivMa7"
    });
  }
  if (mm.rollOptions.has("second-debilitation:speed-penalty") || mm.rollOptions.has("debilitation:speed-penalty")) {
    rules.push({
      "key": "FlatModifier",
      "selector": "speed",
      "slug": "second-debilitation-speeds",
      "type": "circumstance",
      "value": -10
    });
  }
  if (mm.rollOptions.has("second-debilitation:reduce-cover") || mm.rollOptions.has("debilitation:reduce-cover")) {
    rules.push({
      "key": "AdjustModifier",
      "mode": "add",
      "selector": "ac",
      "slug": "cover",
      "value": -2
    });
    rules.push({
      "key": "AdjustModifier",
      "mode": "upgrade",
      "selector": "ac",
      "slug": "cover",
      "value": 0
    });
  }
  if (mm.rollOptions.has("second-debilitation:off-guard") || mm.rollOptions.has("debilitation:off-guard")) {
    rules.push({
      "key": "GrantItem",
      "onDeleteActions": { "grantee": "restrict" },
      "uuid": "Compendium.pf2e.conditionitems.Item.AJh5ex99aV6VTggg"
    });
  }
  if (mm.rollOptions.has("second-debilitation:prevent-flanking") || mm.rollOptions.has("debilitation:prevent-flanking")) {
    rules.push({
      "key": "ActiveEffectLike",
      "mode": "override",
      "path": "system.attributes.flanking.canFlank",
      "value": false
    });
  }
  if (rules.length === 0) {
    return;
  }
  const eff = await createItemObjectUuid("Compendium.pf2e.feat-effects.Item.yBTASi3FvnReAwHy", mm);
  eff.system.rules = rules;
  addItemToActor(mm.targetActor, eff);
}
__name(debilitatingStrike, "debilitatingStrike");
async function grab(rule, mm) {
  if (mm.item?.system?.attackEffects?.value?.includes("grab")) {
    confirmGrapple(mm, "Do you want to spend action to grapple target?");
  }
}
__name(grab, "grab");
async function grabImproved(rule, mm) {
  if (mm.item?.system?.attackEffects?.value?.includes("improved-grab")) {
    confirmGrapple(mm, "Do you want to grapple target?");
  }
}
__name(grabImproved, "grabImproved");
async function grapple(rule, mm) {
  if (mm.item?.system?.attackEffects?.value?.includes("grapple")) {
    confirmGrapple(mm, "Do you want to spend action to grapple target?");
  }
}
__name(grapple, "grapple");
async function confirmGrapple(mm, text) {
  const confirm = await foundry.applications.api.DialogV2.confirm({
    window: { title: "Grapple Action" },
    content: text,
    rejectClose: false
  });
  if (!confirm) {
    return;
  }
  game.pf2e.actions.grapple({ actors: [mm.mainActor] });
}
__name(confirmGrapple, "confirmGrapple");
async function push(rule, mm) {
  if (mm.item?.system?.attackEffects?.value?.includes("push")) {
    const confirm = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Push Action" },
      content: "Do you want to push target?",
      rejectClose: false
    });
    if (!confirm) {
      return;
    }
    game.pf2e.actions.shove({ actors: [mm.mainActor] });
  }
}
__name(push, "push");
async function knockdown(rule, mm) {
  if (mm.item?.system?.attackEffects?.value?.includes("knockdown") || mm.item?.system?.attackEffects?.value?.includes("improved-knockdown")) {
    const confirm = await foundry.applications.api.DialogV2.confirm({
      window: { title: mm.item?.system?.attackEffects?.value?.includes("improved-knockdown") ? "Improved Knockdown free action" : "Knockdown action" },
      content: "Do you want to knockdown target?",
      rejectClose: false
    });
    if (!confirm) {
      return;
    }
    game.pf2e.actions.trip({ actors: [mm.mainActor] });
  }
}
__name(knockdown, "knockdown");
async function tamper(rule, mm) {
  const parent = mm.targetActor;
  if (!parent) {
    return;
  }
  const confirm = await foundry.applications.api.DialogV2.confirm({
    window: { title: "Target of Tamper" },
    rejectClose: false,
    content: `Select target</br></br><select id="map"> <option value="armor">Armor</option> <option value="weapon">Weapon</option>  </select></br></br>`,
    yes: { callback: /* @__PURE__ */ __name((_event, _button, dialog) => dialog.element.querySelector("#map").value, "callback") }
  });
  if (!confirm) {
    return;
  }
  if (confirm === "armor") {
    const itemSource = (await fromUuid(
      mm.rollOptions.has("outcome:criticalSuccess") ? "Compendium.pf2e.feat-effects.Item.rzcpTJU9MvW1x1gz" : "Compendium.pf2e.feat-effects.Item.IfRkgjyh0JzGalIy"
    ))?.toObject();
    itemSource.system.context = {
      "origin": {
        "actor": mm.mainActor.uuid,
        "item": mm.item?.uuid,
        "rollOptions": foundry.utils.deepClone(mm.messageFlags.pf2e.context.options),
        "spellcasting": null,
        "token": mm.mainToken.uuid
      }
    };
    createDocumentsParent(parent, [itemSource]);
  } else {
    let itemSource = (await fromUuid(
      mm.rollOptions.has("outcome:criticalSuccess") ? "Compendium.pf2e.feat-effects.Item.o7qm13OmaYOMwgib" : "Compendium.pf2e.feat-effects.Item.4QWayYR3JSL9bk2T"
    ))?.toObject();
    itemSource.system.context = {
      "origin": {
        "actor": mm.mainActor.uuid,
        "item": mm.item?.uuid,
        "rollOptions": foundry.utils.deepClone(mm.messageFlags.pf2e.context.options),
        "spellcasting": null,
        "token": mm.mainToken.uuid
      }
    };
    itemSource = foundry.utils.deepClone(itemSource);
    const rule2 = itemSource.system.rules[0];
    const effect3 = new CONFIG.Item.documentClass(itemSource, { parent });
    const ele = new game.pf2e.RuleElements.builtin.ChoiceSet(foundry.utils.deepClone(rule2), { parent: effect3 });
    await ele.preCreate({ itemSource, ruleSource: rule2, tempItems: [] });
    createDocumentsParent(parent, [itemSource]);
  }
}
__name(tamper, "tamper");
function rollWeaponRune(target, label, value, weapon, origin) {
  actorRollSaveThrow(target, "fortitude", {
    dc: { label, value },
    item: weapon,
    origin
  });
}
__name(rollWeaponRune, "rollWeaponRune");
async function deleteHoldingBreath(rule, mm) {
  if (!mm.mainActor) {
    return;
  }
  let actor = mm.mainActor;
  let suffocating = foundry.utils.deepClone(EMPTY_EFFECT);
  suffocating._id = foundry.utils.randomID();
  suffocating.name = `Effect: Suffocating`;
  suffocating.system.rules.push({
    "key": "GrantItem",
    "onDeleteActions": { "grantee": "restrict" },
    "uuid": "Compendium.pf2e.conditionitems.Item.fBnFDH2MTzgFijKf"
  });
  suffocating.system.slug = "effect-suffocating";
  suffocating.system.badge = { type: "counter", value: 1 };
  addItemToActor(actor, suffocating);
}
__name(deleteHoldingBreath, "deleteHoldingBreath");
async function suffocatingEndTurn(rule, mm) {
  const actor = mm.mainActor;
  let ef = actor?.itemTypes.effect.find((e10) => e10.slug === "effect-suffocating");
  if (!ef) {
    return;
  }
  let damageCount = ef.badge.value;
  let dc = 20 + (ef.badge.value - 1) * 5;
  let result = await ef.actor.saves.fortitude.roll({
    dc,
    extraRollOptions: ["suffocating"]
  });
  if (result?.degreeOfSuccess === 0) {
    ChatMessage.create({
      flags: {
        [moduleName]: {}
      },
      user: game.user.id,
      speaker: ChatMessage.getSpeaker(),
      content: `${popupEscape(ef.actor.name)} is dead`
    });
    await ef.delete();
    return;
  } else if (result?.degreeOfSuccess === 1) {
    const roll = new GlobalNamespace.DamageRoll(`${damageCount}d10`);
    await roll.evaluate();
    roll.toMessage({
      speaker: {
        alias: actor.name
      },
      flags: {
        pf2e: {
          target: { actor: actor.uuid, token: mm.mainToken?.uuid },
          context: { target: { actor: actor.uuid, token: mm.mainToken?.uuid } }
        }
      }
    });
  }
  ef.increase();
}
__name(suffocatingEndTurn, "suffocatingEndTurn");
var RUNES_DC = {
  "thundering": { label: "Thundering Rune DC", value: 24 },
  "brilliant": { label: "Brilliant Rune DC", value: 29 },
  "frost": { label: "Frost Rune DC", value: 24 },
  "greater-thundering": { label: "Greater Thundering Rune DC", value: 34 },
  "greater-brilliant": { label: "Greater Brilliant Rune DC", value: 41 },
  "greater-frost": { label: "Greater Frost Rune DC", value: 34 }
};
async function weaponRunes(rule, mm) {
  const target = mm.targetActor;
  const mainActor = mm.mainActor;
  if (!target || !mainActor) {
    return;
  }
  const options2 = [...mm.rollOptions];
  options2.filter((r2) => r2.startsWith("item:rune:property:")).map((r2) => r2.replace("item:rune:property:", "")).map((r2) => RUNES_DC[r2]).filter((r2) => !!r2).forEach((a2) => {
    rollWeaponRune(target, a2.label, a2.value, mm.item, mainActor);
  });
  let item1Uuid = options2.find((s) => s.startsWith("crit-item-1:signature:"))?.replace("crit-item-1:signature:", "");
  let item1 = mainActor.system.actions.find((a2) => a2.item.uuid === item1Uuid)?.item;
  let item2Uuid = options2.find((s) => s.startsWith("crit-item-2:signature:"))?.replace("crit-item-2:signature:", "");
  let item2 = mainActor?.system.actions.find((a2) => a2.item.uuid === item2Uuid)?.item;
  options2.filter((r2) => r2.startsWith("crit-item-1:rune:property:")).map((r2) => r2.replace("crit-item-1:rune:property:", "")).map((r2) => RUNES_DC[r2]).filter((r2) => !!r2).forEach((a2) => {
    rollWeaponRune(target, a2.label, a2.value, item1, mainActor);
  });
  options2.filter((r2) => r2.startsWith("crit-item-2:rune:property:")).map((r2) => r2.replace("crit-item-2:rune:property:", "")).map((r2) => RUNES_DC[r2]).filter((r2) => !!r2).forEach((a2) => {
    rollWeaponRune(target, a2.label, a2.value, item2, mainActor);
  });
}
__name(weaponRunes, "weaponRunes");
async function weaponShockRune(rule, mm) {
  if (!mm.targetToken) {
    return;
  }
  let electrDamage = mm?.roll?.instances?.find((i2) => i2?.options?.flavor === "electricity")?.total;
  if (!electrDamage) {
    return;
  }
  let tokens = mm.targetToken.scene.tokens.contents.filter((a2) => distanceIsCorrect(a2, mm.targetToken, 10)).filter((t7) => t7 !== mm.targetToken).filter((t7) => t7 !== mm.mainToken).filter((t7) => t7.actor && (game.user.isGM || !t7.hidden));
  if (!tokens.length) {
    return;
  }
  const tokenName = (t7) => showName(t7) ? t7.name : "Unknown token";
  let tokensMap = tokens.reduce(function(obj, t7) {
    obj[t7.uuid] = t7;
    return obj;
  }, {});
  const options2 = tokens.map((t7) => `<option value="${popupEscape(t7.uuid)}">${popupEscape(tokenName(t7))} (${popupEscape(t7.combatant?.initiative || "-")})</option>`).join("");
  const { data } = (await foundry.applications.api.DialogV2.wait({
    window: { title: "Select up to 2 targets for Shock rune damage" },
    content: `
                    <select id="fob1" autofocus multiple style="height: 150px; max-width: 100%">
                        ${options2}
                    </select>
                `,
    buttons: [{
      action: "ok",
      label: "Select",
      icon: "<i class='fa-solid fa-hand-fist'></i>",
      callback: /* @__PURE__ */ __name((event2, button, form) => {
        const select = form.element.querySelector("#fob1");
        return {
          data: select ? getSelectedOptionValues(select, 2) : []
        };
      }, "callback")
    }, {
      action: "cancel",
      label: "Cancel",
      icon: "<i class='fa-solid fa-ban'></i>"
    }],
    default: "ok"
  })) ?? {};
  if (!data) {
    return;
  }
  let shockTargets = data.map((t7) => tokensMap[t7]);
  shockTargets.forEach((target) => targetDamageRoll(foundry.utils.deepClone(mm.speaker), target, `${electrDamage}[electricity]`));
}
__name(weaponShockRune, "weaponShockRune");
async function targetDamageRoll(speakerData, token, formula) {
  const roll = new GlobalNamespace.DamageRoll(formula);
  await roll.evaluate();
  roll.toMessage(
    {
      speaker: speakerData,
      flags: {
        pf2e: {
          context: {
            type: "damage-roll",
            actor: token.actor?.id,
            token: token?.id,
            domains: ["damage"],
            target: { actor: token.actor.uuid, token: token.uuid }
          },
          target: { actor: token.actor.uuid, token: token.uuid }
        }
      }
    }
  );
}
__name(targetDamageRoll, "targetDamageRoll");
function getSelectedOptionValues(select, maxSelections) {
  const values = Array.from(select.selectedOptions, (option) => option.value);
  if (typeof maxSelections === "number") {
    return values.slice(0, maxSelections);
  }
  return values;
}
__name(getSelectedOptionValues, "getSelectedOptionValues");
async function wardingStatuetteAttack(rule, mm) {
  let tokens = mm.targetToken.scene.tokens.contents.filter((a2) => distanceIsCorrect(a2, mm.targetToken, 10)).filter((t7) => t7 !== mm.targetToken).filter((t7) => t7 !== mm.mainToken).filter((t7) => t7?.actor?.isAllyOf(mm.mainActor));
  if (!tokens.length) {
    return;
  }
  let tokensMap = tokens.reduce(function(obj, t7) {
    obj[t7.uuid] = t7;
    return obj;
  }, {});
  const options2 = tokens.map((t7) => `<option value="${t7.uuid}">${t7.name}</option>`).join("");
  const { data } = (await foundry.applications.api.DialogV2.wait({
    window: { title: game.i18n.localize("muertes-automations.UI.SelectTarget") },
    content: `
                    <select id="fob1" autofocus style="height: 50px; max-width: 100%">
                        ${options2}
                    </select>
                `,
    buttons: [{
      action: "ok",
      label: game.i18n.localize("muertes-automations.UI.Select"),
      icon: "<i class='fa-solid fa-hand-fist'></i>",
      callback: /* @__PURE__ */ __name((event2, button, form) => {
        const select = form.element.querySelector("#fob1");
        return {
          data: select ? getSelectedOptionValues(select, 1) : []
        };
      }, "callback")
    }, {
      action: "cancel",
      label: game.i18n.localize("muertes-automations.UI.Cancel"),
      icon: "<i class='fa-solid fa-ban'></i>"
    }],
    default: "ok"
  })) ?? {};
  if (!data) {
    return;
  }
  let selectTargetActor = data.map((t7) => tokensMap[t7]).filter((t7) => !!t7)?.[0]?.actor;
  if (selectTargetActor) {
    addItemToActor(selectTargetActor, await createItemObjectUuid("Compendium.pf2e.equipment-effects.Item.gwiyabYi92R97bXZ", mm));
  }
}
__name(wardingStatuetteAttack, "wardingStatuetteAttack");
var ACTION_FUNCTIONS = {
  "weaponRunes": weaponRunes,
  "weaponShockRune": weaponShockRune,
  "wardingStatuetteAttack": wardingStatuetteAttack
};

// .build/rules/src/handlers/feats.ts
async function forcibleEnergy(r2, mm) {
  const parent = game.user.targets.first()?.actor;
  if (!parent) {
    ui.notifications.info(`Need to select target`);
    return;
  }
  r2 = r2.rawValue();
  r2.value = "Compendium.pf2e.feat-effects.Item.0Ai0u9kNJrEudPnN";
  const itemSource = await createItemObject(r2, mm);
  const rule = itemSource.system.rules[0];
  const effect3 = new CONFIG.Item.documentClass(itemSource, { parent });
  const ele = new game.pf2e.RuleElements.builtin.ChoiceSet(foundry.utils.deepClone(rule), { parent: effect3 });
  await ele.preCreate({ itemSource, ruleSource: rule, tempItems: [] });
  createDocumentsParent(parent, [itemSource]);
}
__name(forcibleEnergy, "forcibleEnergy");
async function gameHunter(rule, mm) {
  actorRollSaveThrow(
    mm.targetActor,
    "fortitude",
    {
      dc: {
        label: `Game Hunter DC`,
        value: mm.mainActor?.attributes.classDC.value
      },
      item: mm.mainActor?.itemTypes.feat.find((f) => f.slug === "game-hunter-dedication"),
      origin: mm.mainActor
    }
  );
}
__name(gameHunter, "gameHunter");
async function redGoldMortalityEffect(rule, mm) {
  if (!mm?.item?.system?.traits?.otherTags?.includes("physical-ikon") || !mm?.targetActor) {
    return;
  }
  const i2 = await createItemObjectUuid(effectUUID("YdWsNobIKIMBSSBP"), mm);
  addItemToActor(mm.targetActor, i2);
}
__name(redGoldMortalityEffect, "redGoldMortalityEffect");
async function redGoldMortalityHealing(rule, mm) {
  if (mm.optionalData?.damageUndo || !mm.optionalData?.damageTaken || mm.optionalData?.damageTaken > 0) {
    return;
  }
  const effect3 = getEffectBySourceId(mm.mainActor, effectUUID("YdWsNobIKIMBSSBP"));
  if (!effect3 || !effect3.origin) {
    return;
  }
  const dc = effect3.origin?.classDCs?.["exemplar"]?.dc?.value;
  if (!dc) {
    return;
  }
  const healing = Math.abs(mm.optionalData?.damageTaken);
  const result = await actorRollSaveThrow(
    mm.mainActor,
    "will",
    {
      dc: {
        label: `Red-Gold Mortality DC`,
        value: dc
      },
      origin: effect3.origin
    }
  );
  if (result?.degreeOfSuccess === 0) {
    mm.mainActor?.update({
      "system.attributes.hp.value": mm.data.system.attributes.hp.value - healing
    });
  } else if (result?.degreeOfSuccess === 1) {
    mm.mainActor?.update({
      "system.attributes.hp.value": mm.data.system.attributes.hp.value - Math.ceil(healing / 2)
    });
  }
}
__name(redGoldMortalityHealing, "redGoldMortalityHealing");
async function reactiveShield(rule, mm) {
  (await fromUuid("Compendium.pf2e.action-macros.4hfQEMiEOBbqelAh"))?.execute();
}
__name(reactiveShield, "reactiveShield");
async function dashOfHerbs(rule, mm) {
  const target = mm.targetToken;
  const targetActor = target?.actor;
  if (!targetActor) {
    ui.notifications.info(`Need to select target`);
    return;
  }
  if (targetActor.getRollOptions().includes("self:effect:dash-of-herbs-immunity")) {
    ui.notifications.info(`Target has immunity to action`);
    return;
  }
  const { type } = (await foundry.applications.api.DialogV2.wait({
    window: { title: "Select type" },
    content: ` <select id="fob1" autofocus>     <option value="confused">Confused</option>     <option value="disease">Disease</option>     <option value="poison">Poison</option>     <option value="sickened">Sickened</option>     <option value="injuries">Injuries</option> </select>  `,
    buttons: [{
      action: "ok",
      label: "Select",
      icon: "<i class='fa-solid fa-hand-fist'></i>",
      callback: /* @__PURE__ */ __name((event2, button, form) => {
        return { type: form.element.querySelector("#fob1").value };
      }, "callback")
    }]
  })) ?? {};
  if (!type) {
    return;
  }
  const dieSize = type === "injuries" ? "d10" : "d8";
  const dice = Math.floor((Math.max(6, mm.mainActor?.level ?? 6) - 6) / 2) + 2;
  const roll = new GlobalNamespace.DamageRoll(`(${dice}${dieSize}+4)[healing]`);
  await roll.evaluate();
  roll.toMessage(
    {
      speaker: foundry.utils.deepClone(mm.speaker),
      flags: {
        pf2e: {
          context: {
            type: "damage-roll",
            actor: mm.mainActor?.id,
            token: mm.mainToken?.id,
            domains: ["healing"],
            traits: mm.item.system.traits.value,
            target: { actor: targetActor.uuid, token: target.uuid },
            options: [...mm.rollOptions]
          },
          origin: mm.item.getOriginData(),
          target: { actor: targetActor.uuid, token: target.uuid }
        }
      }
    }
  );
  addItemToActor(targetActor, await createItemObjectUuid(effectUUID("rg21PkfOqRC4wKwa"), mm));
  if (type !== "injuries") {
    ChatMessage.create({
      flags: {
        [moduleName]: {}
      },
      style: CONST.CHAT_MESSAGE_STYLES.OOC,
      content: `The ${target.name} can attempt a new save against one malady of the ${type}.`
    });
  }
}
__name(dashOfHerbs, "dashOfHerbs");
function winterSleetEffect(target) {
  const newEffect = foundry.utils.deepClone(EMPTY_EFFECT);
  newEffect._id = foundry.utils.randomID();
  newEffect.name = "Effect: Winter Sleet (Critical)";
  newEffect.system.duration.expiry = "turn-end";
  newEffect.system.duration.unit = "rounds";
  newEffect.system.duration.value = 1;
  newEffect.system.rules.push({
    "key": "GrantItem",
    "onDeleteActions": { "grantee": "restrict" },
    "uuid": "Compendium.pf2e.conditionitems.Item.xYTAsEpcJE1Ccni3"
  });
  addItemToActor(target, newEffect);
}
__name(winterSleetEffect, "winterSleetEffect");
function winterSleetAttack(rule, mm) {
  if (game.pf2e.Predicate.test([
    {
      "lte": ["target:distance", mm?.mainActor?.flags?.pf2e?.kineticist?.auraRadius || 0]
    }
  ], mm.rollOptions)) {
    winterSleetEffect(mm.targetActor);
  }
}
__name(winterSleetAttack, "winterSleetAttack");
async function winterSleetSavingThrow(rule, mm) {
  const origin = mm.messageFlags?.pf2e?.context?.origin;
  if (origin) {
    const oToken = await fromUuid(origin.token);
    if (distanceIsCorrect(mm.mainToken, oToken, oToken.actor?.flags?.pf2e?.kineticist?.auraRadius || 0)) {
      winterSleetEffect(mm.mainActor);
    }
  }
}
__name(winterSleetSavingThrow, "winterSleetSavingThrow");
function apparitionSense(rule, mm) {
  if (!mm.mainToken) {
    return;
  }
  let traits = mm.mainToken.scene.tokens.filter((token) => token !== mm.mainToken).filter((token) => token.actor && !token.actor.isAllyOf(mm.mainActor)).filter((token) => distanceIsCorrect(token, mm.mainToken, 30)).filter((token) => token.actor.traits.has("spirit") || token.actor.traits.has("haunt") || token.actor.traits.has("undead")).filter((token) => token.actor.itemTypes.condition.find((c) => c.slug === "invisible" || c.slug === "hidden")).map((token) => token.actor.traits.filter((t7) => ["spirit", "undead", "haunt"].includes(t7))).map((t7) => t7.first());
  let uniqueTraits = [...new Set(traits)];
  ChatMessage.create({
    flags: {
      [moduleName]: {}
    },
    content: uniqueTraits.length ? `You feel the presence of ${uniqueTraits.join(" and ")}` : "You don't feel the presence of spirits, haunts or undead near you.",
    speaker: ChatMessage.getSpeaker({ token: mm.mainToken }),
    style: CONST.CHAT_MESSAGE_STYLES.IC
  });
}
__name(apparitionSense, "apparitionSense");
function extendSmite(rule, mm) {
  if (!game.combat?.active || !mm.mainActor?.combatant || !mm.targetActor?.combatant) {
    return;
  }
  const enemies = game.combat.turns.filter((c) => c.actor && mm.mainActor?.isEnemyOf(c.actor));
  const smiteEffects = enemies.map((c) => c.actor.itemTypes.effect.find((e10) => e10.sourceId === "Compendium.pf2e.feat-effects.Item.AlnxieIRjqNqsdVu")).filter((b) => !!b);
  const effectsWithCorrectTarget = smiteEffects.filter((e10) => e10.rules.find((r2) => r2.key === "TokenMark" && r2.uuid === mm.mainToken?.uuid));
  effectsWithCorrectTarget.forEach((e10) => {
    e10.update({
      "system.start": {
        value: game.time.worldTime,
        initiative: mm.mainActor?.combatant.initiative
      },
      "system.duration.expiry": "turn-end"
    });
  });
}
__name(extendSmite, "extendSmite");
async function pinpointPoisoner(rule, mm) {
  const formula = await mm.mainActor?.system.actions.find((a2) => a2.item === mm.item)?.damage({ getFormula: true });
  if (!formula.includes("poison")) {
    return;
  }
  const aEffect = await createItemObjectUuid("Compendium.pf2e.feat-effects.Item.XAdhPJqssO3v4Zvw", mm);
  addItemToActor(mm.targetActor, aEffect);
}
__name(pinpointPoisoner, "pinpointPoisoner");
async function debilitatingBombRoll(rule, mm) {
  let isPerfect = mm.rollOptions.has("feat:perfect-debilitation");
  let uuid4 = isPerfect ? "Compendium.pf2e.feats-srd.Item.HBhLR980Q0cb2rxp" : "Compendium.pf2e.feats-srd.Item.sv4LeEbkOJyLen10";
  actorRollSaveThrow(
    mm?.targetActor,
    "fortitude",
    {
      dc: {
        label: `${isPerfect ? "Perfect Debilitation" : "Debilitating Bomb"} DC`,
        value: mm.mainActor?.attributes.classDC.value
      },
      item: mm.mainActor.items.find((i2) => i2.sourceId === uuid4),
      origin: mm.mainActor
    }
  );
}
__name(debilitatingBombRoll, "debilitatingBombRoll");
function wardensBoon(rule, mm) {
  const target = mm.targetActor;
  if (!target) {
    ui.notifications.info(`${mm.mainActor.name} needs to choose target for Warden's Boon`);
    return;
  }
  if (mm.mainActor?.rollOptions.all["feature:flurry"]) {
    applyEffectWardensBoon(mm.mainActor, "Compendium.pf2e.feat-effects.Item.uXCU8GgriUjuj5FV", target);
  }
  if (mm.mainActor?.rollOptions.all["feature:outwit"]) {
    applyEffectWardensBoon(mm.mainActor, "Compendium.pf2e.feat-effects.Item.ltIvO9ZQlmqGD89Y", target);
  }
  if (mm.mainActor?.rollOptions.all["feature:precision"]) {
    applyEffectWardensBoon(mm.mainActor, "Compendium.pf2e.feat-effects.Item.mNk0KxsZMFnDjUA0", target);
  }
}
__name(wardensBoon, "wardensBoon");
async function applyEffectWardensBoon(actor, uuid4, targetActor) {
  const effect3 = (await fromUuid(uuid4)).toObject();
  effect3.flags = foundry.utils.mergeObject(effect3.flags, { [moduleName]: { "originActorId": actor.id } });
  effect3.system.duration.expiry = "turn-end";
  effect3.system.duration.unit = "rounds";
  if (game.combat?.combatant?.initiative <= targetActor?.combatant?.initiative) {
    effect3.system.duration.value = 1;
  } else {
    effect3.system.duration.value = 0;
  }
  addItemToActor(targetActor, effect3);
}
__name(applyEffectWardensBoon, "applyEffectWardensBoon");
async function knownWeaknesses(rule, mm) {
  const actor = mm.mainActor;
  const flat = actor.parties.map((a2) => a2.members).flat();
  const targets2 = flat.filter((a2) => a2.uuid !== actor.uuid);
  for (const tt of targets2) {
    addItemToActor(tt, await createItemObjectUuid("Compendium.pf2e.feat-effects.Item.DvyyA11a63FBwV7x", mm));
  }
}
__name(knownWeaknesses, "knownWeaknesses");
async function sharedPrey(rule, mm) {
  if (!mm.targetActor) {
    ui.notifications.info(`${mm.mainToken.name} needs to choose target for Shared Prey`);
    return;
  }
  const target = mm.targetActor;
  const hasHuntPrey = !!mm.mainToken?.scene.tokens.map((token) => token.actor).filter((actor) => !!actor).flatMap((actor) => {
    return getAllEffectBySourceIdAndOwner(actor, effectUUID("a51AN6VfpW9b4ttm"), mm.mainActor.uuid);
  }).length;
  if (!hasHuntPrey) {
    ui.notifications.info(`${mm.mainActor.name} needs to have 1 Hunted Prey Target`);
    return;
  }
  if (mm.mainActor?.rollOptions.all["feature:flurry"]) {
    applyEffectSharedPrey(mm.mainActor, "Compendium.pf2e.feat-effects.Item.uXCU8GgriUjuj5FV", target);
  }
  if (mm.mainActor?.rollOptions.all["feature:outwit"]) {
    applyEffectSharedPrey(mm.mainActor, "Compendium.pf2e.feat-effects.Item.ltIvO9ZQlmqGD89Y", target);
  }
  if (mm.mainActor?.rollOptions.all["feature:precision"]) {
    applyEffectSharedPrey(mm.mainActor, "Compendium.pf2e.feat-effects.Item.mNk0KxsZMFnDjUA0", target);
  }
}
__name(sharedPrey, "sharedPrey");
async function applyEffectSharedPrey(actor, uuid4, target) {
  const effect3 = (await fromUuid(uuid4)).toObject();
  effect3.flags = foundry.utils.mergeObject(effect3.flags, { [moduleName]: { "originActorId": actor.id } });
  addItemToActor(target, effect3);
}
__name(applyEffectSharedPrey, "applyEffectSharedPrey");
async function toggleGravityWeapon(rule, mm) {
  if (!mm.rollOptions.has("item:category:unarmed")) {
    mm.mainActor.toggleRollOption("damage-roll", "gravity-weapon");
  }
}
__name(toggleGravityWeapon, "toggleGravityWeapon");
async function toggleFirstAttack(rule, mm) {
  const ranger = game.actors.get(mm.mainActor.getFlag("pf2e", "master"));
  const ownerOfEffect = getEffectBySourceId(mm.mainActor, "Compendium.pf2e.feat-effects.Item.mNk0KxsZMFnDjUA0")?.origin;
  if (ranger && getAllEffectBySourceIdAndOwner(mm.targetActor, effectUUID("a51AN6VfpW9b4ttm"), ranger.uuid).length) {
    mm.mainActor.toggleRollOption("all", "first-attack");
  } else if (ownerOfEffect && getAllEffectBySourceIdAndOwner(mm.targetActor, effectUUID("a51AN6VfpW9b4ttm"), ownerOfEffect.uuid).length) {
    mm.mainActor.toggleRollOption("all", "first-attack");
  } else if (getAllEffectBySourceIdAndOwner(mm.targetActor, effectUUID("a51AN6VfpW9b4ttm"), mm.mainActor.uuid).length) {
    mm.mainActor.toggleRollOption("all", "first-attack");
  }
}
__name(toggleFirstAttack, "toggleFirstAttack");
async function stumblingStanceStrike(rule, mm) {
  const eff = mm.mainActor.itemTypes.effect.find((e10) => e10.slug === `effect-stumbling-stance-${mm.targetActor?.signature}`);
  if (eff) {
    deleteItem(eff);
  }
}
__name(stumblingStanceStrike, "stumblingStanceStrike");
async function stumblingStanceOffGuard(rule, mm) {
  const aEffect = (await fromUuid(effectUUID("ESDysTknpmThdvQs"))).toObject();
  aEffect.name = aEffect.name.slice(0, -10) + `${mm.mainToken && showName(mm.mainToken) ? mm.mainToken.name : "Target"} is ` + aEffect.name.slice(-10);
  aEffect.system.rules[0].predicate.push(`target:signature:${mm.mainActor.signature}`);
  aEffect.system.slug = `effect-stumbling-stance-${mm.mainActor.signature}`;
  addItemToActor(mm.mainActor, aEffect);
}
__name(stumblingStanceOffGuard, "stumblingStanceOffGuard");
function stunningBlows(rule, mm) {
  actorRollSaveThrow(
    mm.targetActor,
    "fortitude",
    {
      dc: {
        label: `Stunning Blows DC`,
        value: mm.mainActor.attributes.classDC.value
      },
      origin: mm.mainActor,
      extraRollOptions: ["origin:item:stunning-blows"]
    }
  );
}
__name(stunningBlows, "stunningBlows");
function deleteTumbleBehindOffGuard(rule, mm) {
  const eff = getEffectBySourceId(mm.mainActor, effectUUID("Vh5E1Qgp34sTKfVs"));
  deleteItem(eff);
}
__name(deleteTumbleBehindOffGuard, "deleteTumbleBehindOffGuard");
function deletePanache(rule, mm) {
  const pan = getEffectBySourceId(mm.mainActor, "Compendium.pf2e.feat-effects.Item.uBJsxCzNhje8m8jj");
  deleteItem(pan);
}
__name(deletePanache, "deletePanache");
function createchannelingBlockName(spellcastingEntry, spell2, rank) {
  return `${spellcastingEntry.name} ${spell2.name} ${rank} Rank spell`;
}
__name(createchannelingBlockName, "createchannelingBlockName");
async function channelingBlock(rule, mm) {
  const actor = mm.mainActor;
  if (!actor) {
    return;
  }
  const checkData = {};
  actor.itemTypes.spellcastingEntry.filter((a2) => a2.system.prepared.value === "prepared").forEach((spellcastingEntry) => {
    for (const key in spellcastingEntry.system.slots) {
      if (["slot0", "slot11"].includes(key)) {
        continue;
      }
      if (!spellcastingEntry.system.slots[key].max) {
        continue;
      }
      const value = spellcastingEntry.system.slots[key];
      for (const p in value.prepared) {
        if (!value.prepared[p].id || value.prepared[p].expended) {
          continue;
        }
        const spell2 = spellcastingEntry.spells.get(value.prepared[p].id);
        if (!["heal", "harm"].includes(spell2.slug)) {
          continue;
        }
        checkData[createchannelingBlockName(spellcastingEntry, spell2, key.replace("slot", ""))] = `${spellcastingEntry.id}-${spell2.id}-${key.replace("slot", "")}-${p}`;
      }
    }
  });
  actor.itemTypes.spellcastingEntry.filter((a2) => a2.system.prepared.value === "spontaneous").forEach((spontaneous) => {
    const availableSlots = [];
    for (const key in spontaneous.system.slots) {
      if (["slot0", "slot11"].includes(key)) {
        continue;
      }
      if (!spontaneous.system.slots[key].max || !spontaneous.system.slots[key].value) {
        continue;
      }
      availableSlots.push(Number(key.replace("slot", "")));
    }
    spontaneous.spells.filter((s) => ["heal", "harm"].includes(s.slug)).forEach((s) => {
      if (s?.system?.location?.signature) {
        availableSlots.filter((as) => as >= s.system.location.heightenedLevel).forEach((as) => {
          checkData[createchannelingBlockName(spontaneous, s, as)] = `${spontaneous.id}-${s.id}-${as}-`;
        });
      } else {
        if (availableSlots.find((as) => as === s.system.location.heightenedLevel)) {
          checkData[createchannelingBlockName(spontaneous, s, s.system.location.heightenedLevel)] = `${spontaneous.id}-${s.id}-${s.system.location.heightenedLevel}-`;
        }
      }
    });
  });
  if (!Object.keys(checkData).length) {
    return;
  }
  let options2 = "";
  for (const key in checkData) {
    const split = checkData[key].split("-");
    options2 += `<option value="${split[1]}" data-rank="${split[2]}" data-slot-idx="${split[3]}" data-entry-id="${split[0]}">${key}</option>`;
  }
  const confirm = await foundry.applications.api.DialogV2.confirm({
    window: { title: "Channeling Block" },
    rejectClose: false,
    content: `Select level of harm/ heal spell</br></br><select id="map"> ${options2}  </select></br></br>`,
    yes: { callback: /* @__PURE__ */ __name((_event, _button, dialog) => {
      const select = dialog.element.querySelector("#map");
      const option = select.selectedOptions[0];
      return { entryId: option?.dataset.entryId, spellId: select.value, rank: Number(option?.dataset.rank), slotIdx: Number(option?.dataset.slotIdx) };
    }, "callback") }
  });
  if (!confirm) {
    return;
  }
  await actor.spellcasting.get(confirm.entryId)?.consume(actor.items.get(confirm.spellId), confirm.rank, confirm.slotIdx);
  const source2 = (await fromUuid(effectUUID("An3CuEIthnfIYnid"))).toObject();
  source2.system.level.value = confirm.rank;
  if (game.combats?.active?.combatant) {
    source2.system.context ??= {};
    source2.system.context.origin = {
      actor: game.combats?.active?.combatant?.actor?.uuid
    };
  }
  addItemToActor(actor, source2);
}
__name(channelingBlock, "channelingBlock");
function deleteIntimidatingStrikeEffect(rule, mm) {
  deleteItem(getEffectBySourceId(mm?.mainActor, effectUUID("w9i0aY2IQ3jvCX9K")));
}
__name(deleteIntimidatingStrikeEffect, "deleteIntimidatingStrikeEffect");
async function imposeOrderPsy(rule, mm) {
  const roll = mm.roll;
  roll._evaluated = false;
  roll.terms[0]._evaluated = false;
  roll.terms[0].results = [];
  for (const r2 of roll.terms[0].rolls) {
    handleRollDefDice(r2);
  }
  await roll.evaluate({ async: true });
  game.messages.get(mm.messageId)?.update({
    "rolls": [roll],
    content: `${roll.total}`
  });
}
__name(imposeOrderPsy, "imposeOrderPsy");
function handleRollDefDice(r2) {
  r2._evaluated = false;
  if (r2.constructor.name === "DamageInstance") {
    for (const rr of r2.terms) {
      handleRollDefDice(rr);
    }
  } else if (r2.constructor.name === "Grouping") {
    r2.term._evaluated = false;
    for (const rr of r2.term.operands) {
      handleRollDefDice(rr);
    }
  } else if (typeof r2.faces === "number") {
    r2._evaluated = true;
    r2.results = r2.results.map((q) => {
      return { result: Math.ceil(r2.faces / 2 + 1), active: q.active };
    });
  }
}
__name(handleRollDefDice, "handleRollDefDice");
function martialPerformance(rule, mm) {
  const inspireCourage = getEffectBySourceId(mm.mainActor, effectUUID("RR8MSbHqxJdQxh2e"));
  const inspireDefense = getEffectBySourceId(mm.mainActor, effectUUID("g2LBvDHPRZBabiU2"));
  const songOfStrength = getEffectBySourceId(mm.mainActor, effectUUID("7kyjK9Pm7wKSZtdQ"));
  const xdyInspireCourage = getEffectBySourceId(mm.mainActor, "Compendium.xdy-pf2e-workbench.xdy-pf2e-workbench-items.Item.KIPV1TiPCzlhuAzo");
  const xdyInspireDefense = getEffectBySourceId(mm.mainActor, "Compendium.xdy-pf2e-workbench.xdy-pf2e-workbench-items.Item.tcnjhVxyRchqjt71");
  let selected = inspireCourage && !inspireCourage.getFlag(moduleName, "extendedMartialPerformance") ? inspireCourage : inspireDefense && !inspireDefense.getFlag(moduleName, "extendedMartialPerformance") ? inspireDefense : songOfStrength && !songOfStrength.getFlag(moduleName, "extendedMartialPerformance") ? songOfStrength : xdyInspireCourage && !xdyInspireCourage.getFlag(moduleName, "extendedMartialPerformance") ? xdyInspireCourage : xdyInspireDefense && !xdyInspireDefense.getFlag(moduleName, "extendedMartialPerformance") ? xdyInspireDefense : null;
  if (selected && !selected.getFlag(moduleName, "extendedMartialPerformance")) {
    selected.update({
      "system.duration.value": selected.system.duration.value + 1,
      [`flags.${moduleName}.extendedMartialPerformance`]: true
    });
  }
}
__name(martialPerformance, "martialPerformance");
async function shieldWardenDamageTaken(rule, mm) {
  const shieldEffect = mm.mainActor.itemTypes.effect.find((a2) => a2.slug === "effect-shield-warden");
  if (!shieldEffect) {
    return;
  }
  if (mm.messageFlags?.pf2e?.appliedDamage?.shield?.damage > 0) {
    const shield = await fromUuid(shieldEffect.system.context.origin.item);
    if (shield) {
      await shield.update({ "system.hp.value": shield.system.hp.value - mm.messageFlags.pf2e.appliedDamage.shield.damage });
    }
    deleteItem(shieldEffect);
  }
}
__name(shieldWardenDamageTaken, "shieldWardenDamageTaken");
function shieldWarden(rule, mm) {
  const target = mm.targetActor;
  if (!target) {
    ui.notifications.info(`${mm.mainActor.name} needs to choose target for Shield Warden`);
    return;
  }
  const shield = mm.mainActor.attributes.shield;
  const effect3 = {
    type: "effect",
    name: `Shield Warden (${mm.mainActor.name})`,
    img: `${shield.icon}`,
    system: {
      context: {
        origin: {
          actor: mm.mainActor?.uuid,
          item: mm.mainActor?.items.get(shield.itemId)?.uuid,
          token: mm.mainToken?.uuid
        }
      },
      tokenIcon: { show: true },
      duration: { value: "0", unit: "rounds", sustained: false, expiry: "turn-end" },
      rules: [{ "key": "ActiveEffectLike", "mode": "override", "path": "system.attributes.shield", "value": shield }],
      slug: `effect-shield-warden`
    }
  };
  addItemToActor(target, effect3);
}
__name(shieldWarden, "shieldWarden");
async function theOscillatingWaveRefocus(rule, mm) {
  await mm.mainActor?.toggleRollOption("all", "conservation-of-energy", void 0, true, "none");
}
__name(theOscillatingWaveRefocus, "theOscillatingWaveRefocus");
async function theOscillatingWave(rule, mm) {
  const _obj = mm.item;
  const wave = getFeatBySourceId(mm.mainActor, "Compendium.pf2e.classfeatures.Item.5tSR0WzMPFn5s3Xs");
  if (!_obj || !wave) {
    return;
  }
  if (mm.rollOptions.has("conservation-of-energy:fire")) {
    await mm.mainActor.toggleRollOption("all", "conservation-of-energy", wave.id, true, "cold");
  } else if (mm.rollOptions.has("conservation-of-energy:cold")) {
    await mm.mainActor.toggleRollOption("all", "conservation-of-energy", wave.id, true, "fire");
  } else {
    const { action } = (await foundry.applications.api.DialogV2.wait({
      window: { title: "The Oscillating Wave" },
      content: `  <h3>Actions</h3>  <select id="map"> <option value="fire">Adding Energy</option> <option value="cold">Removing Energy</option>  </select><hr>
            `,
      rejectClose: false,
      buttons: [{ action: "ok", label: "Use", icon: "<i class='fa-solid fa-hand-fist'></i>", default: true, callback: /* @__PURE__ */ __name((_event, _button, dialog) => {
            return { action: dialog.element.querySelector("#map").value };
          }, "callback") }, { action: "cancel", label: "Cancel", icon: "<i class='fa-solid fa-ban'></i>" }]
    })) ?? {};
    if (action === void 0) {
      return;
    }
    await mm.mainActor.toggleRollOption("all", "conservation-of-energy", wave.id, true, action);
  }
}
__name(theOscillatingWave, "theOscillatingWave");
function auraOfCourage(rule, mm) {
  const championsAura = mm.mainToken?.auras?.get("champions-aura");
  if (championsAura) {
    const tokenInsideAura = mm.mainToken.scene.tokens.filter(
      (t7) => t7.actor && t7.actor.isAllyOf(mm.mainActor) && championsAura.containsToken(t7)
    );
    for (const t7 of tokenInsideAura) {
      decreaseConditionByStepForActor(t7.actor, "frightened");
    }
  }
}
__name(auraOfCourage, "auraOfCourage");
async function strategicBypass(rule, mm) {
  if (!mm.targetActor) {
    return;
  }
  let damage = await mm.strike?.damage({ getFormula: true, target: mm.targetToken.object, checkContext: mm.messageFlags?.pf2e?.context });
  if (!damage) {
    return;
  }
  let search = Object.keys(GlobalNamespace.LOCALIZED_RESISTANCES).filter((v) => !!v).join("|");
  const regex = new RegExp(search.trim(), "gi");
  const matches = (damage.match(regex) ?? []).filter((m) => !!m);
  if (!matches.length) {
    return;
  }
  let addedDamage = matches.map((m) => GlobalNamespace.LOCALIZED_RESISTANCES[m]).reduce((o2, type) => {
    o2[type] = Math.min(mm.targetActor.attributes.resistances.find((r2) => r2.type === type)?.value || 0, mm.mainActor.abilities.int.mod);
    return o2;
  }, {});
  addedDamage = Object.fromEntries(
    Object.entries(addedDamage).filter(([key, value]) => value > 0)
  );
  const newEffect = foundry.utils.deepClone(EMPTY_EFFECT);
  newEffect._id = foundry.utils.randomID();
  newEffect.name = "Effect: Strategic Bypass";
  newEffect.system.duration.expiry = "turn-end";
  newEffect.system.duration.unit = "rounds";
  newEffect.system.duration.value = 0;
  for (let type in addedDamage) {
    newEffect.system.rules.push({
      "key": "FlatModifier",
      "selector": "damage",
      "value": addedDamage[type],
      "damageType": type,
      "predicate": [],
      "label": `Strategic Bypass - ${game.i18n.localize(CONFIG.PF2E.resistanceTypes[type]).capitalize()}`
    });
  }
  addItemToActor(mm.mainActor, newEffect);
}
__name(strategicBypass, "strategicBypass");
async function devotedGuardian(rule, mm) {
  if (!mm.targetActor) {
    return;
  }
  const newEffect = foundry.utils.deepClone(EMPTY_EFFECT);
  newEffect._id = foundry.utils.randomID();
  newEffect.name = "Effect: Devoted Guardian";
  newEffect.img = mm.mainToken?.texture?.src;
  newEffect.system.context = {
    "origin": {
      "actor": mm.mainActor?.uuid,
      "item": mm.item?.uuid,
      "token": mm.mainToken?.uuid
    }
  };
  newEffect.system.rules.push({
    "key": "FlatModifier",
    "selector": "ac",
    "type": "circumstance",
    "value": mm.mainActor.items.get(mm.mainActor.attributes.shield.itemId)?.slug === "tower-shield" ? 2 : 1,
    "predicate": [
      "parent:origin:shield:raised"
    ]
  });
  addItemToActor(mm.targetActor, newEffect);
}
__name(devotedGuardian, "devotedGuardian");
async function connectTheDots(rule, mm) {
  if (mm.tokenTargets.size !== 2) {
    ui.notifications.warn(`Need to select 2 target: ally & enemy`);
    return;
  }
  let allyActor = mm.tokenTargets.find((t7) => t7.actor.isAllyOf(mm.mainActor))?.actor;
  if (!allyActor) {
    ui.notifications.warn(`Need to select ally target`);
    return;
  }
  let enemy = mm.tokenTargets.find((t7) => t7.actor.isEnemyOf(mm.mainActor));
  if (!enemy) {
    ui.notifications.warn(`Need to select enemy target`);
    return;
  }
  let enemyActor = enemy.actor;
  let slug3 = enemyActor.skills.deception.dc.value > enemyActor.saves.will.dc.value ? "deception" : "will";
  let res = await mm.mainActor?.perception.roll({
    dc: enemyActor?.getStatistic(slug3)?.dc,
    extraRollOptions: ["action:connect-the-dots"],
    modifiers: []
  });
  if (res?.degreeOfSuccess === 3 || res?.degreeOfSuccess === 2) {
    let eff = (await fromUuid("Compendium.pf2e.feat-effects.Item.4a7g78DOZqHE9pRD")).toObject();
    eff.system.rules.find((r2) => r2.key === "TokenMark").uuid = enemy.document.uuid;
    eff.system.rules.find((r2) => r2.key === "ChoiceSet").selection = res?.degreeOfSuccess === 2 ? "success" : "critical-success";
    addItemToActor(allyActor, eff);
  }
}
__name(connectTheDots, "connectTheDots");
async function agonizingRebuke(rule, mm) {
  let dice = mm.mainActor.skills.intimidation.rank === 3 ? 2 : mm.mainActor.skills.intimidation.rank >= 4 ? 3 : 1;
  let effect3 = end1MinEffect();
  effect3.name = "Effect: Agonizing Rebuke";
  effect3.flags = {
    [moduleName]: {
      damageTrigger: "start-turn",
      damageFormula: `${dice}d4[mental]`
    }
  };
  addItemToActor(mm.targetActor, effect3);
}
__name(agonizingRebuke, "agonizingRebuke");
async function inventedVulnerability(rule, mm) {
  mm.rollOptions.has("outcome:criticalSuccess");
  let parent = mm.targetActor;
  const itemSource = await createItemObjectUuid("Compendium.pf2e.feat-effects.Item.nOYXxWUT9i3z75GI", mm);
  const ruleDamage = itemSource.system.rules[1];
  const ruleOutcome = itemSource.system.rules[0];
  const effect3 = new CONFIG.Item.documentClass(itemSource, { parent });
  const ele = new game.pf2e.RuleElements.builtin.ChoiceSet(foundry.utils.deepClone(ruleDamage), { parent: effect3 });
  await ele.preCreate({ itemSource, ruleSource: ruleDamage, tempItems: [] });
  ruleOutcome.selection = mm.rollOptions.has("outcome:criticalSuccess") ? "3 + floor(@item.origin.level/2)" : 5;
  addItemToActor(parent, itemSource);
}
__name(inventedVulnerability, "inventedVulnerability");
async function spasmOfTheBerserker(rule, mm) {
  let items = [];
  const itemSource = await createItemObjectUuid("Compendium.pf2e.spell-effects.Item.sPCWrhUHqlbGhYSD", mm);
  const ruleOutcome = itemSource.system.rules[0];
  ruleOutcome.selection = {
    "damage": 4,
    "reach": 15,
    "size": "huge"
  };
  itemSource.system.level.value = 4;
  itemSource.system.duration = { expiry: "turn-end", sustained: false, unit: "rounds", value: 1 };
  items.push(itemSource);
  const fr = await createItemObjectUuid("Compendium.pf2e.spell-effects.Item.zRKw95WMezr6TgiT", mm);
  fr.system.level.value = 6;
  fr.system.duration = { expiry: "turn-end", sustained: false, unit: "rounds", value: 1 };
  items.push(fr);
  addItemsToActor(mm.mainActor, items);
}
__name(spasmOfTheBerserker, "spasmOfTheBerserker");
async function monsterHunter(rule, mm) {
  let targetToken = mm.targetToken;
  if (!targetToken || !mm.mainToken || !mm.mainActor) {
    return;
  }
  let items = [];
  let targetUuid = targetToken.uuid;
  const itemData = await createItemObjectUuid("Compendium.pf2e.feat-effects.Item.W2tWq0gdAcnoz2MO", mm);
  let markRule = itemData.system.rules.find((r2) => r2.key === "TokenMark");
  if (markRule) {
    markRule["uuid"] = targetUuid;
  }
  items.push(itemData);
  if (mm.rollOptions.has("feat:monster-warden")) {
    const itemDataDef = await createItemObjectUuid("Compendium.pf2e.feat-effects.Item.nlaxROgSSLVHZ1hx", mm);
    let markRuleDef = itemDataDef.system.rules.find((r2) => r2.key === "TokenMark");
    if (markRuleDef) {
      markRuleDef["uuid"] = targetUuid;
    }
    items.push(itemDataDef);
  }
  let allies = mm.mainToken.scene.tokens.filter((token) => token !== mm.mainToken).filter((token) => token.actor && token.actor.isAllyOf(mm.mainActor)).reduce(function(obj, t7) {
    obj[t7.uuid] = t7;
    return obj;
  }, {});
  const options2 = Object.values(allies).map((t7) => `<option value="${t7.uuid}">${t7.name}</option>`).join("");
  const { data } = (await foundry.applications.api.DialogV2.wait({
    window: { title: "Select ally for help" },
    content: `
                    <select id="fob1" autofocus>
                        ${options2}
                    </select>
                `,
    buttons: [{
      action: "ok",
      label: "Select",
      icon: "<i class='fa-solid fa-hand-fist'></i>",
      callback: /* @__PURE__ */ __name((event2, button, form) => {
        return {
          data: form.element.querySelector("#fob1").value
        };
      }, "callback")
    }, {
      action: "cancel",
      label: "Cancel",
      icon: "<i class='fa-solid fa-ban'></i>"
    }],
    default: "ok"
  })) ?? {};
  let actorsForAddEffects = [mm.mainActor];
  if (data && allies[data]) {
    actorsForAddEffects.push(allies[data]?.actor);
  }
  for (const actor of actorsForAddEffects) {
    addItemsToActor(actor, items);
  }
}
__name(monsterHunter, "monsterHunter");
async function celestialArmaments(rule, mm) {
  let targetActor = mm.targetActor;
  let mainActor = mm.mainActor;
  let item2 = mm.item;
  if (!mainActor || !targetActor || !item2) {
    return;
  }
  let effect3 = mainActor.itemTypes.effect.find((e10) => e10.sourceId === "Compendium.pf2e.feat-effects.Item.h8BLaHUFnzCDJf5I");
  if (!effect3) {
    return;
  }
  if (item2.id !== effect3?.flags?.pf2e?.rulesSelections?.weapon) {
    console.log("incorrect item");
    return;
  }
  actorRollSaveThrow(
    targetActor,
    "fortitude",
    {
      dc: {
        label: "Celestial Armaments",
        value: mainActor.attributes.classOrSpellDC.value
      },
      item: mm.item,
      origin: mm.mainActor,
      extraRollOptions: ["celestial-armaments-st"]
    }
  );
}
__name(celestialArmaments, "celestialArmaments");
var FEAT_FUNCTIONS = {
  "forcibleEnergy": forcibleEnergy,
  "gameHunter": gameHunter,
  "redGoldMortalityEffect": redGoldMortalityEffect,
  "redGoldMortalityHealing": redGoldMortalityHealing,
  "reactiveShield": reactiveShield,
  "dashOfHerbs": dashOfHerbs,
  "theOscillatingWave": theOscillatingWave,
  "auraOfCourage": auraOfCourage,
  "strategicBypass": strategicBypass,
  "theOscillatingWaveRefocus": theOscillatingWaveRefocus,
  "stumblingStanceStrike": stumblingStanceStrike,
  "stumblingStanceOffGuard": stumblingStanceOffGuard,
  "deleteTumbleBehindOffGuard": deleteTumbleBehindOffGuard,
  "deletePanache": deletePanache,
  "imposeOrderPsy": imposeOrderPsy,
  "deleteIntimidatingStrikeEffect": deleteIntimidatingStrikeEffect,
  "martialPerformance": martialPerformance,
  "shieldWarden": shieldWarden,
  "shieldWardenDamageTaken": shieldWardenDamageTaken,
  "channelingBlock": channelingBlock,
  "winterSleetAttack": winterSleetAttack,
  "winterSleetSavingThrow": winterSleetSavingThrow,
  "apparitionSense": apparitionSense,
  "extendSmite": extendSmite,
  "pinpointPoisoner": pinpointPoisoner,
  "debilitatingBombRoll": debilitatingBombRoll,
  "wardensBoon": wardensBoon,
  "knownWeaknesses": knownWeaknesses,
  "sharedPrey": sharedPrey,
  "toggleGravityWeapon": toggleGravityWeapon,
  "toggleFirstAttack": toggleFirstAttack,
  "devotedGuardian": devotedGuardian,
  "connectTheDots": connectTheDots,
  "stunningBlows": stunningBlows,
  "agonizingRebuke": agonizingRebuke,
  "inventedVulnerability": inventedVulnerability,
  "spasmOfTheBerserker": spasmOfTheBerserker,
  "monsterHunter": monsterHunter,
  "celestialArmaments": celestialArmaments
};

// .build/rules/src/handlers/spells.ts
async function applyBaneImmunity(rule, mm) {
  rule = rule.rawValue();
  rule.value = effectUUID("kLpCaiCZjenXCebV");
  addItemToActor(mm.mainActor, await createItemObject(rule, mm));
  deleteEffectFromActor(mm.mainActor, "Compendium.pf2e.spell-effects.Item.UTLp7omqsiC36bso");
}
__name(applyBaneImmunity, "applyBaneImmunity");
async function rollSavingThrowVsBane(rule, mm) {
  const aura2 = mm.mainActor?.itemTypes.effect.find((e10) => e10.sourceId === effectUUID("FcUe8TT7bhqlURIf"));
  if (!aura2) {
    return;
  }
  const source2 = await fromUuid(aura2.system?.context?.origin?.item);
  if (!source2) {
    return;
  }
  const dc = source2?.spellcasting?.statistic?.dc?.value;
  if (dc === void 0) return;
  actorRollSaveThrow(mm?.targetActor, "will", { dc: { value: dc }, item: source2, origin: mm.mainActor });
}
__name(rollSavingThrowVsBane, "rollSavingThrowVsBane");
async function lingeringComposition(rule, mm) {
  const pack = game.packs.get("xdy-pf2e-workbench.asymonous-benefactor-macros-internal");
  if (pack) {
    executeMacro((await pack.getDocuments()).find((i2) => i2.name === "XDY DO_NOT_IMPORT Lingering Fortissimo")?.toObject());
  }
}
__name(lingeringComposition, "lingeringComposition");
async function fortissimoComposition(rule, mm) {
  const pack = game.packs.get("pf2e-macros.macros");
  if (pack) {
    executeMacro((await pack.getDocuments()).find((i2) => i2.name === "Inspire Heroics / Fortissimo Composition")?.toObject());
  }
}
__name(fortissimoComposition, "fortissimoComposition");
async function extendBoost(rule, mm) {
  const pack = game.packs.get("pf2e-eidolon-helper.pf2e-eidolon-helper-macros");
  if (pack) {
    executeMacro((await pack.getDocuments()).find((i2) => i2.name === "Extend Boost")?.toObject());
  }
}
__name(extendBoost, "extendBoost");
async function guidanceHandler(rule, mm) {
  const target = mm.targetActor || mm.mainActor;
  if (game.pf2e.Predicate.test(["origin:item:tag:amped", { "not": "alternate-amp" }], mm.rollOptions)) {
    addItemToActor(target, await createItemObjectUuid("Compendium.pf2e.spell-effects.Item.3qHKBDF7lrHw8jFK", mm));
  } else if (mm.rollOptions.has("target:effect:guidance-immunity")) {
    ui.notifications.warn(`The target is immune to Guidance Spell.`);
    return;
  } else {
    addItemToActor(target, await createItemObjectUuid("Compendium.pf2e.spell-effects.Item.3qHKBDF7lrHw8jFK", mm));
    addItemToActor(target, await createItemObjectUuid("Compendium.pf2e.spell-effects.Item.3LyOkV25p7wA181H", mm));
  }
}
__name(guidanceHandler, "guidanceHandler");
async function addShieldEffect(rule, mm) {
  let target;
  let effect3 = "Compendium.pf2e.spell-effects.Item.Jemq5UknGdMO7b73";
  if (mm.rollOptions.has("origin:item:tag:psi-cantrip") && mm.rollOptions.has("origin:item:tag:amped")) {
    target = mm.targetActor || mm.mainActor;
    effect3 = "Compendium.pf2e.spell-effects.Item.N1b28wOrZmuSjN9i";
  } else if (mm.rollOptions.has("origin:item:tag:psi-cantrip") && !mm.rollOptions.has("origin:item:tag:amped")) {
    target = mm.targetActor || mm.mainActor;
  } else {
    target = mm.mainActor;
  }
  if (!target) {
    ui.notifications.warn(`Select correct target`);
    return;
  }
  if (target.getRollOptions().includes("self:effect:shield-immunity")) {
    ui.notifications.warn(`The target is immune to Shield Spell.`);
    return;
  }
  addItemToActor(target, await createItemObjectUuid(effect3, mm));
}
__name(addShieldEffect, "addShieldEffect");
async function deleteShieldEffect(rule, mm) {
  const actor = mm.mainActor;
  const shieldEff = getEffectBySourceId(actor, "Compendium.pf2e.spell-effects.Item.Jemq5UknGdMO7b73");
  if (shieldEff) {
    deleteItem(shieldEff);
    addItemToActor(actor, await createItemObjectUuid("Compendium.pf2e.spell-effects.Item.QF6RDlCoTvkVHRo4", mm));
  }
}
__name(deleteShieldEffect, "deleteShieldEffect");
async function deleteShieldEffectAmp(rule, mm) {
  const actor = mm.mainActor;
  const shieldEff = getEffectBySourceId(actor, "Compendium.pf2e.spell-effects.Item.N1b28wOrZmuSjN9i");
  if (shieldEff) {
    const isLast = shieldEff.badge.value === 1;
    shieldEff.decrease();
    if (isLast) {
      addItemToActor(actor, await createItemObjectUuid("Compendium.pf2e.spell-effects.Item.QF6RDlCoTvkVHRo4", mm));
    }
  }
}
__name(deleteShieldEffectAmp, "deleteShieldEffectAmp");
async function deleteSelfishShield(rule, mm) {
  deleteItem(getEffectBySourceId(mm.mainActor, "Compendium.pf2e.feat-effects.Item.h6nyMp4dtPXBfCJc"));
}
__name(deleteSelfishShield, "deleteSelfishShield");
async function shieldsOfTheSpiritDamage(rule, mm) {
  const target = mm.targetActor;
  const eff = getEffectBySourceId(target, "Compendium.pf2e.spell-effects.Item.mlvDokpnQBhvQrSk");
  if (eff?.origin && target.uuid !== eff.origin?.uuid) {
    const origin = eff?.origin;
    const originEffect = getEffectBySourceId(origin, "Compendium.pf2e.spell-effects.Item.mlvDokpnQBhvQrSk");
    if (!originEffect) {
      return;
    }
    const roll = new GlobalNamespace.DamageRoll(`${Math.ceil(originEffect.level / 2)}d4[spirit]`);
    await roll.evaluate({ async: true });
    roll.toMessage(
      {
        speaker: ChatMessage.getSpeaker({ token: mm.targetToken }),
        flags: {
          pf2e: {
            target: { actor: mm.mainActor.uuid, token: mm.mainToken.uuid },
            context: { target: { actor: mm.mainActor.uuid, token: mm.mainToken.uuid } }
          }
        }
      }
    );
  }
  const secEff = getEffectBySourceId(target, "Compendium.pf2e.spell-effects.Item.5AIV3cCLUt442Mmp");
  if (secEff) {
    const roll = new GlobalNamespace.DamageRoll(`${Math.ceil(secEff.level / 2)}d4[spirit]`);
    await roll.evaluate({ async: true });
    roll.toMessage(
      {
        speaker: ChatMessage.getSpeaker({ token: mm.targetToken }),
        flags: {
          pf2e: {
            target: { actor: mm.mainActor.uuid, token: mm.mainToken.uuid },
            context: { target: { actor: mm.mainActor.uuid, token: mm.mainToken.uuid } }
          }
        }
      }
    );
  }
}
__name(shieldsOfTheSpiritDamage, "shieldsOfTheSpiritDamage");
async function frostbiteAmped(rule, mm) {
  const eff = effectUUID("yYvPtdlew2YctMgt");
  const damage = hpLostFromMessage(mm.chatMessage ?? { flags: { pf2e: mm.messageFlags?.pf2e ?? {} } });
  if (!damage) {
    return;
  }
  const aEffect = (await fromUuid(eff)).toObject();
  aEffect.system.rules[0].value = Math.floor(damage / 2) ?? 0;
  aEffect.system.duration.unit = "minutes";
  const _e = getEffectBySourceId(mm.item.actor, eff);
  if (_e) {
    _e.delete();
    addItemToActor(mm.item.actor, aEffect);
  } else {
    addItemToActor(mm.item.actor, aEffect);
  }
}
__name(frostbiteAmped, "frostbiteAmped");
async function entropicWheel(rule, mm) {
  const eff = (await fromUuid("Compendium.pf2e.spell-effects.Item.znwjWUvGOFQ6VYaE")).toObject();
  if (mm.rollOptions.has("amped")) {
    eff.system.badge.value = 2;
  }
  addItemToActor(mm.mainActor, eff);
}
__name(entropicWheel, "entropicWheel");
async function buzzingBites(rule, mm) {
  const effObj = (await fromUuid(effectUUID("Vn57RpGjnNBtAfnj"))).toObject();
  effObj.flags[moduleName] = {
    "sustained-damage": {
      outcome: mm.messageFlags?.pf2e?.context?.outcome,
      spell: mm.messageFlags?.pf2e?.origin?.uuid,
      castRank: mm.messageFlags?.pf2e?.origin?.castRank
    }
  };
  effObj.system.context = foundry.utils.mergeObject(effObj.system.context ?? {}, {
    origin: { actor: mm.item?.actor?.uuid, item: mm.item?.uuid }
  });
  addItemToActor(mm.mainActor, effObj);
}
__name(buzzingBites, "buzzingBites");
async function synesthesia(rule, mm) {
  const eff = effectUUID("dyuItanPd1SRPZBc");
  const effObj = (await fromUuid(eff)).toObject();
  effObj.system.context = foundry.utils.mergeObject(effObj.system.context ?? {}, {
    origin: { actor: mm.item.actor?.uuid, item: mm.item?.uuid }
  });
  if (mm.rollOptions.has("outcome:success")) {
    effObj.system.duration.unit = "rounds";
  }
  addItemToActor(mm.mainActor, effObj);
}
__name(synesthesia, "synesthesia");
async function petrifyEffect(rule, mm) {
  const newEffect = foundry.utils.deepClone(EMPTY_EFFECT);
  newEffect._id = foundry.utils.randomID();
  newEffect.name = "Effect: Petrify (Failure)";
  newEffect.system.slug = "effect-petrify-failure";
  const newRule = {
    "key": "GrantItem",
    "onDeleteActions": { "grantee": "restrict" },
    "uuid": "Compendium.pf2e.conditionitems.Item.xYTAsEpcJE1Ccni3"
  };
  if (mm.rollOptions.has("outcome:criticalFailure")) {
    newRule["alterations"] = [{
      "mode": "override",
      "property": "badge-value",
      "value": 2
    }];
  }
  newEffect.system.rules.push(newRule);
  const item2 = mm.item?.uuid;
  newEffect.system.context = foundry.utils.mergeObject(newEffect.system.context ?? {}, {
    origin: {
      actor: mm?.messageFlags?.pf2e?.origin?.actor ?? mm?.messageFlags?.pf2e?.context?.origin?.actor,
      item: item2
    }
  });
  newEffect.flags = { [moduleName]: { rollEffect: { when: "end", item: item2 } } };
  addItemToActor(mm.mainActor, newEffect);
}
__name(petrifyEffect, "petrifyEffect");
async function dehydrateEffect(rule, mm) {
  const newEffect = foundry.utils.deepClone(EMPTY_EFFECT);
  newEffect._id = foundry.utils.randomID();
  newEffect.name = "Effect: Dehydrate";
  newEffect.system.slug = "effect-dehydrate";
  newEffect.system.duration.expiry = "turn-end";
  newEffect.system.duration.unit = "minutes";
  newEffect.system.duration.value = 1;
  const cond = game.pf2e.ConditionManager.getCondition("persistent-damage");
  const newRule = {
    "key": "GrantItem",
    "onDeleteActions": { "grantee": "cascade" },
    "uuid": cond.sourceId
  };
  const dices = Math.round((mm.item?.rank ?? mm.messageFlags?.pf2e?.origin?.castRank ?? 1) / 2 - 1) * 3 + 1;
  newRule["alterations"] = [{
    "mode": "override",
    "property": "persistent-damage",
    "value": {
      "damageType": "fire",
      "formula": `${dices}d6`
    }
  }];
  newEffect.system.rules.push(newRule);
  const item2 = mm?.messageFlags?.pf2e?.origin?.uuid;
  newEffect.system.context = foundry.utils.mergeObject(newEffect.system.context ?? {}, {
    origin: {
      actor: mm?.messageFlags?.pf2e?.origin?.actor ?? mm?.messageFlags?.pf2e?.context?.origin?.actor,
      item: item2
    }
  });
  newEffect.flags = { [moduleName]: { rollEffect: { when: "end", item: item2 } } };
  addItemToActor(mm.mainActor, newEffect);
}
__name(dehydrateEffect, "dehydrateEffect");
async function blessingOfDefiance(rule, mm) {
  if (mm.item.flags?.[moduleName]?.ignoreBlessingOfDefiance) {
    return;
  }
  const activeToken = mm.item.actor?.getActiveTokens(true, false)?.[0];
  if (!activeToken) {
    return;
  }
  const targetActors = activeToken.scene.tokens.filter((a2) => a2.object.distanceTo(activeToken) <= 30).map((a2) => a2.actor).filter((a2) => a2.isAllyOf(activeToken.actor));
  const eff = mm.item.toObject();
  eff.flags = mm.item.flags;
  eff.flags[moduleName] = { ignoreBlessingOfDefiance: true };
  eff.system.context = foundry.utils.mergeObject(eff.system.context ?? {}, {
    "origin": {
      "actor": mm.item.actor.uuid,
      "item": mm.item?.uuid,
      "token": activeToken.document.uuid
    }
  });
  targetActors.forEach((actor) => addItemToActor(actor, eff));
}
__name(blessingOfDefiance, "blessingOfDefiance");
async function agitateInformation(rule, mm) {
  if (!isActiveGM()) {
    return;
  }
  const value = await foundry.applications.api.DialogV2.confirm({
    window: { title: "Check" },
    content: `Should damage be rolled because actor not use Stride, Fly or Swim action?`,
    rejectClose: false
  });
  if (!value) {
    return;
  }
  let agitate = getEffectBySourceId(mm.mainActor, "Compendium.muertes-automations.effects.Item.NXzdAozn7oODIdai");
  if (agitate) {
    let baseSpell = await fromUuid(agitate?.system?.context?.origin?.item);
    if (baseSpell) {
      let variant = baseSpell.loadVariant({ castRank: agitate.level }) ?? baseSpell;
      mm.mainToken?.object?.setTarget(true, { releaseOthers: true });
      await variant.rollDamage({});
      mm.mainToken?.object?.setTarget(false);
      return;
    }
  }
  ui.notifications.warn(`Can't roll damage because information about spell is broken please do it manually`);
}
__name(agitateInformation, "agitateInformation");
async function forbiddingWard(rule, mm) {
  let itemData = await createItemObjectUuid("Compendium.pf2e.spell-effects.Item.ctMxYPGEpstvhW9C", mm);
  if (!mm.tokenTargets.size || mm.tokenTargets.size === 1) {
    addItemToActor(mm.mainActor, itemData);
  } else if (mm.tokenTargets.size === 2) {
    let ally = mm.tokenTargets.find((t7) => mm.mainActor?.isAllyOf(t7.actor) || t7.actor === mm.mainActor)?.document;
    if (!ally) {
      ui.notifications.warn(`Need to select ally as target`);
      return;
    }
    let enemy = mm.tokenTargets.find((t7) => t7.document !== ally)?.document;
    if (!enemy) {
      ui.notifications.warn(`Need to select ally as target`);
      return;
    }
    let markRule = itemData.system.rules.find((r2) => r2.key === "TokenMark");
    if (markRule) {
      markRule["uuid"] = enemy.uuid;
    }
    addItemToActor(ally.actor, itemData);
  } else {
    ui.notifications.warn(`Incorrect number of targets`);
  }
}
__name(forbiddingWard, "forbiddingWard");
async function elementalBetrayal(r2, mm) {
  const parent = game.user.targets.first()?.actor;
  if (!parent) {
    ui.notifications.info(`Need to select target`);
    return;
  }
  const itemSource = await createItemObjectUuid("Compendium.pf2e.spell-effects.Item.y4y0nusC97R7ZDL5", mm);
  const rule = itemSource.system.rules[0];
  const effect3 = new CONFIG.Item.documentClass(itemSource, { parent });
  const ele = new game.pf2e.RuleElements.builtin.ChoiceSet(foundry.utils.deepClone(rule), { parent: effect3 });
  await ele.preCreate({ itemSource, ruleSource: rule, tempItems: [] });
  createDocumentsParent(parent, [itemSource]);
}
__name(elementalBetrayal, "elementalBetrayal");
async function maskOfTerrorSave(r2, mm) {
  let target = mm.targetActor;
  let effect3 = target.itemTypes.effect.find((e10) => e10.sourceId === "Compendium.muertes-automations.effects.Item.Pdq3C29GY18nbVg9");
  if (!effect3) {
    return;
  }
  let effectOwner = effect3.origin;
  let dc = effectOwner.attributes.spellDC.value;
  actorRollSaveThrow(mm.mainActor, "will", { dc: { value: dc }, item: effect3, origin: effectOwner });
}
__name(maskOfTerrorSave, "maskOfTerrorSave");
async function equalFooting(r2, mm) {
  let target = mm.mainActor;
  let effect3 = (await fromUuid("Compendium.pf2e.spell-effects.Item.MFvCd82lxTQGZERm")).toObject();
  if (!effect3) {
    return;
  }
  effect3.system.rules[0].selection = mm.rollOptions.has("outcome:criticalFailure") ? "critical-failure" : "failure";
  addItemToActor(target, effect3);
}
__name(equalFooting, "equalFooting");
async function dutifulChallenge(r2, mm) {
  let token = mm.mainToken;
  let target = mm.targetActor;
  if (!target || !token) {
    return;
  }
  let effect3 = (await fromUuid("Compendium.pf2e.spell-effects.Item.UH2sT6eW5e31Xytd")).toObject();
  if (!effect3) {
    return;
  }
  effect3.system.rules[0].uuid = token.uuid;
  addItemToActor(target, effect3);
}
__name(dutifulChallenge, "dutifulChallenge");
function blazingArmoryDelete(r2, mm) {
  let granted2 = Object.values(mm.item?.getFlag("pf2e", "itemGrants") || {}).map((r3) => r3.id);
  if (!granted2) {
    return;
  }
  granted2.forEach((grantedItem) => {
    mm.mainActor?.items.get(grantedItem)?.delete();
  });
}
__name(blazingArmoryDelete, "blazingArmoryDelete");
var SPELL_FUNCTIONS = {
  "agitateInformation": agitateInformation,
  "forbiddingWard": forbiddingWard,
  "elementalBetrayal": elementalBetrayal,
  "maskOfTerrorSave": maskOfTerrorSave,
  "equalFooting": equalFooting,
  "dutifulChallenge": dutifulChallenge,
  "blazingArmoryDelete": blazingArmoryDelete
};

// .build/rules/src/handlers/external.ts
async function furiousAnatomy(rule, mm) {
  let ff = mm.item;
  if (!ff) {
    return;
  }
  ff = ff?.actor?.itemTypes?.feat?.find((c) => "Compendium.barbarians.barbarians-features.Item.8GiJ5h5acs4ik8k7" === c.sourceId);
  if (!ff) {
    return;
  }
  const r2 = rule.rawValue();
  r2.value = "";
  if (ff.name.includes("Billowing Orifice")) {
    r2.value = effectUUID("DqspZqJJu4v3k4Zv");
  } else if (ff.name.includes("Gibbering Mouths")) {
    r2.value = effectUUID("7roTkQ4QHWDWZkJM");
  } else if (ff.name.includes("Tongue Proboscis")) {
    r2.value = effectUUID("NKue7w68dX1yH4bA");
  } else if (ff.name.includes("Tentacle Strands")) {
    r2.value = effectUUID("qzjX5A17McTdDHFx");
  } else if (ff.name.includes("Unblinking Eyes")) {
    r2.value = effectUUID("1u4ZAmfeWKyN3uKK");
  } else if (ff.name.includes("Warp Spasm")) {
    r2.value = effectUUID("HrHzFVcdcBdG2nv8");
  }
  if (r2.value) {
    addItemToActor(mm.mainActor, await createItemObject(r2, mm));
  }
}
__name(furiousAnatomy, "furiousAnatomy");
async function causticBelch(rule, mm) {
  if (!mm.item) {
    return;
  }
  const _d = Math.floor(mm.item.actor.level / 2);
  rollDamage(mm.mainActor, mm.mainToken, `${_d}d8[poison]`);
}
__name(causticBelch, "causticBelch");

// .build/rules/src/handlers/items.ts
async function doublingRings(rule, mm) {
  const actor = mm.mainActor;
  if (!actor) {
    return;
  }
  if (!mm.item?.isInvested) {
    ui.notifications.info("Doubling Rings should be invested");
    return;
  }
  const weapons = actor?.system.actions.filter((a2) => a2.ready && !a2.item?.system?.traits?.value?.includes("unarmed")).map((a2) => a2.item);
  if (weapons.length < 2) {
    ui.notifications.info("Need to have at least 2 weapons");
    return;
  }
  const opts = weapons.map((w) => `<option value="${w.id}">${w.name}</option>`);
  let { source: source2, target } = (await foundry.applications.api.DialogV2.wait({
    window: { title: "Doubling Rings" },
    content: ` <label for="fob1">Choose a source:</label> <select id="fob1" autofocus>${opts}</select> <label for="fob2">Choose a target:</label> <select id="fob2" autofocus>${opts}</select>  `,
    buttons: [{
      action: "ok",
      label: "Select",
      icon: "<i class='fa-solid fa-hand-fist'></i>",
      callback: /* @__PURE__ */ __name((event2, button, form) => {
        return { source: form.element.querySelector("#fob1").value, target: form.element.querySelector("#fob2").value };
      }, "callback")
    }]
  })) ?? {};
  source2 = weapons.find((w) => w.id === source2);
  target = weapons.find((w) => w.id === target);
  if (!source2 || !target) {
    return;
  }
  const newEffect = foundry.utils.deepClone(EMPTY_EFFECT);
  newEffect._id = foundry.utils.randomID();
  newEffect.name = `Effect: Doubling Rings (${source2.name} -> ${target.name})`;
  newEffect.system.slug = "effect-doubling-rings";
  if (source2.system.runes.potency) {
    newEffect.system.rules.push({
      "key": "WeaponPotency",
      "selector": `${target.id}-attack`,
      "value": source2.system.runes.potency
    });
  }
  if (source2.system.runes.striking) {
    newEffect.system.rules.push({
      "key": "Striking",
      "selector": `${target.id}-damage`,
      "value": source2.system.runes.striking
    });
  }
  if (mm.item.sourceId === "Compendium.pf2e.equipment-srd.Item.gRQXLqUuP4GWfDWI" && source2.system.runes.property.length > 0) {
    newEffect.system.rules.push(...source2.system.runes.property.map((r2) => {
      return {
        "key": "AdjustStrike",
        "mode": "add",
        "property": "property-runes",
        "definition": [`item:id:${target.id}`],
        "value": r2
      };
    }));
  }
  addItemToActor(mm.mainActor, newEffect);
}
__name(doublingRings, "doublingRings");
var ANIMAL_OR_PLANT_IDS = ["Compendium.pf2e.equipment-srd.Item.L9ZV076913otGtiB"];
function bagOfDevouringDelete(rule, mm) {
  mm.optionalData = { itemChanges: { deleted: true } };
  bagOfDevouring(rule, mm);
}
__name(bagOfDevouringDelete, "bagOfDevouringDelete");
function bagOfDevouring(rule, mm) {
  const changes = mm.optionalData?.itemChanges;
  const containerId = mm.item?.system.containerId;
  if (!containerId || !changes) {
    return;
  }
  const json = mm.item.toJSON();
  let needCheck = false;
  if (changes.deleted) {
    needCheck = true;
  } else if (changes?.system?.quantity && changes.system.quantity < json.system.quantity) {
    needCheck = true;
  } else if (changes?.system?.uses?.value && changes.system.uses.value < json.system.uses.value) {
    needCheck = true;
  }
  if (!needCheck) {
    return;
  }
  const container = mm.item.actor.items.get(containerId);
  if (container && [
    "Compendium.pf2e.equipment-srd.Item.MN8SF2sArQhJg6QG",
    "Compendium.pf2e.equipment-srd.Item.EIBmADRICTyYzxik",
    "Compendium.pf2e.equipment-srd.Item.n3kJYoTrzXYwlYaV"
  ].includes(container.sourceId)) {
    if (ANIMAL_OR_PLANT_IDS.includes(mm.item.sourceId)) {
      rollFlatCheck(mm.item.actor, 9, "Bag of Devouring Check");
    }
  }
}
__name(bagOfDevouring, "bagOfDevouring");
async function bagOfWeaselsDelete(rule, mm) {
  mm.optionalData = { itemChanges: { deleted: true } };
  bagOfWeasels(rule, mm);
}
__name(bagOfWeaselsDelete, "bagOfWeaselsDelete");
function bagOfWeasels(rule, mm) {
  const changes = mm.optionalData?.itemChanges;
  const containerId = mm.item?.system.containerId;
  if (!containerId || !changes) {
    return;
  }
  const json = mm.item.toJSON();
  let needCheck = false;
  if (changes.deleted) {
    needCheck = true;
  } else if (changes?.system?.quantity && changes.system.quantity < json.system.quantity) {
    needCheck = true;
  } else if (changes?.system?.uses?.value && changes.system.uses.value < json.system.uses.value) {
    needCheck = true;
  }
  if (!needCheck) {
    return;
  }
  const container = mm.item.actor.items.get(containerId);
  if (container && ["Compendium.pf2e.equipment-srd.Item.W5znRDeklmWEGzFY"].includes(container.sourceId)) {
    rollFlatCheck(mm.item.actor, 11, "Bag of Weasels Check");
  }
}
__name(bagOfWeasels, "bagOfWeasels");
function rollFlatCheck(actor, value, title) {
  game.pf2e.Check.roll(
    new game.pf2e.CheckModifier(`empty`, { modifiers: [] }, []),
    {
      actor,
      dc: {
        value,
        label: "DC Check"
      },
      domains: ["flat-check"],
      options: ["check:type:flat"],
      type: "flat-check",
      title
    },
    null,
    null
  );
}
__name(rollFlatCheck, "rollFlatCheck");
async function removeEffectsWhenUnconscious(rule, mm) {
  mm.item?.actor?.itemTypes.effect.filter((a2) => a2.slug && a2.slug.startsWith("stance-")).forEach((eff) => {
    eff.delete();
  });
  getEffectBySourceId(mm.item?.actor, "Compendium.pf2e.feat-effects.Item.z3uyCMBddrPK5umr")?.delete();
  getEffectBySourceId(mm.item?.actor, "Compendium.pf2e.feat-effects.Item.RoGEt7lrCdfaueB9")?.delete();
}
__name(removeEffectsWhenUnconscious, "removeEffectsWhenUnconscious");
async function refocus(rule, mm) {
  {
    const focus = mm.item.actor.system.resources.focus;
    mm.item.actor.update({ "system.resources.focus.value": Math.min(focus.value + 1, focus.max ?? focus.value + 1) });
  }
  ui.notifications.info(`Focus point was restored`);
}
__name(refocus, "refocus");

// .build/rules/src/handlers/bloodline.ts
async function createDialog(actor, selfEffect, targets2, targetEffect, mm) {
  const options2 = targets2.map((a2) => {
    return `<option value="${a2.uuid}" data-effect="${targetEffect}">${a2.name}</option>`;
  });
  const content = `<form>
        <div class="form-group">
            <label>Target:</label>
            <select name="bloodline-selector">  <option value="${actor?.uuid}" data-effect="${selfEffect}">Self</option>  ${options2}
            </select>
        </div>
    </form>`;
  foundry.applications.api.DialogV2.wait({
    window: { title: "Bloodline Target Selector" },
    content,
    rejectClose: false,
    buttons: [{
      action: "ok",
      label: "Apply effect",
      callback: /* @__PURE__ */ __name(async (_event, _button, dialog) => {
        const select = dialog.element.querySelector("[name=bloodline-selector]");
        const obj = await createItemObjectUuid(select.selectedOptions[0]?.dataset.effect, mm);
        await addItemToActor(await fromUuid(select.value), obj);
      }, "callback")
    }, { action: "cancel", label: "Cancel", default: true }]
  });
}
__name(createDialog, "createDialog");
async function createDialogDamageOrTempHP(mm, damageEff, selfSpells, allySpells, comboSpells) {
  const eff = effectUUID("yYvPtdlew2YctMgt");
  const aEffect = (await fromUuid(eff)).toObject();
  aEffect.system.rules[0].value = mm.itemLvl || 0;
  createDialogDamageOrSelfEffect(mm, damageEff, selfSpells, allySpells, comboSpells, aEffect);
}
__name(createDialogDamageOrTempHP, "createDialogDamageOrTempHP");
async function createDialogDamageOrSelfEffect(mm, damageEff, selfSpells, allySpells, comboSpells, aEffect, isException = false) {
  const spell2 = mm.item;
  const eff = aEffect._stats.compendiumSource;
  if (selfSpells.includes(spell2.slug)) {
    addItemToActor(mm.mainActor, aEffect);
    return;
  }
  let options2 = [];
  if (allySpells.includes(spell2.slug)) {
    options2 = targetCharacters(mm.mainActor).map((a2) => {
      return `<option value="${a2.uuid}" data-effect="${eff}">${a2.name}</option>`;
    });
  } else if (comboSpells.includes(spell2.slug)) {
    options2 = targetCharacters(mm.mainActor).map((a2) => {
      return `<option value="${a2.uuid}" data-effect="${eff}">${a2.name}</option>`;
    });
    options2.push(`<option value="${mm.mainActor.uuid}" data-effect="${damageEff}">Add damage to target</option>`);
  } else {
    options2.push(`<option value="${mm.mainActor.uuid}" data-effect="${damageEff}">Add damage to target</option>`);
  }
  options2 = options2.join("");
  const content = `<form>
        <div class="form-group">
            <label>Target:</label>
            <select name="bloodline-selector">  <option value="${mm.mainActor.uuid}" data-effect="${eff}">Self</option>  ${options2}
            </select>
        </div>
    </form>`;
  foundry.applications.api.DialogV2.wait({
    window: { title: "Bloodline Target Selector" },
    content,
    rejectClose: false,
    buttons: [{
      action: "ok",
      label: "Apply effect",
      callback: /* @__PURE__ */ __name(async (_event, _button, dialog) => {
          const select = dialog.element.querySelector("[name=bloodline-selector]");
          const tId = select.value;
          const eId = select.selectedOptions[0]?.dataset.effect;
          const aEffect2 = (await fromUuid(eId)).toObject();
          aEffect2.system.rules[0].value = mm.itemLvl;
          if (aEffect2.system.rules.length > 1) {
            aEffect2.system.rules[1].value = mm.itemLvl;
          }
          if (eId === damageEff && isException && mm.mainActor?.flags?.pf2e?.elementalBloodline?.damageType) {
            aEffect2.system.rules[0].damageType = mm.mainActor?.flags?.pf2e?.elementalBloodline?.damageType;
            aEffect2.name = "Effect: Additional damage bloodline";
          }
          await addItemToActor(await fromUuid(tId), aEffect2);
        }, "callback")
    }, { action: "cancel", label: "Cancel", default: true }]
  });
}
__name(createDialogDamageOrSelfEffect, "createDialogDamageOrSelfEffect");
async function bloodlineAesir(mm) {
  createDialog(mm.mainActor, "Compendium.pf2e.feat-effects.Item.L8m3L4MCGDZJISp0", [], "", mm);
}
__name(bloodlineAesir, "bloodlineAesir");
async function bloodlineAberrant(mm) {
  createDialog(mm.mainActor, "Compendium.pf2e.feat-effects.Item.UQ7vZgmfK0VSFS8A", targetNpcs(mm.mainActor), "Compendium.pf2e.feat-effects.Item.UQ7vZgmfK0VSFS8A", mm);
}
__name(bloodlineAberrant, "bloodlineAberrant");
async function bloodlineAngelic(mm) {
  createDialog(mm.mainActor, "Compendium.pf2e.feat-effects.Item.s1tulrmW6teTFjVd", targetCharacters(mm.mainActor), "Compendium.pf2e.feat-effects.Item.s1tulrmW6teTFjVd", mm);
}
__name(bloodlineAngelic, "bloodlineAngelic");
async function bloodlineDemonic(mm) {
  createDialog(mm.mainActor, "Compendium.pf2e.feat-effects.Item.aKRo5TIhUtu0kyEr", targetNpcs(mm.mainActor), "Compendium.pf2e.feat-effects.Item.aKRo5TIhUtu0kyEr", mm);
}
__name(bloodlineDemonic, "bloodlineDemonic");
async function bloodlineDiabolic(mm) {
  const damageEff = effectUUID("2yWSBNLWWYXXSfKZ");
  createDialogDamageOrSelfEffect(
    mm,
    damageEff,
    ["true-seeing", "truesight", "divine-aura", "embrace-the-pit"],
    [],
    [],
    (await fromUuid("Compendium.pf2e.feat-effects.Item.n1vhmOd7aNiuR3nk")).toObject()
  );
}
__name(bloodlineDiabolic, "bloodlineDiabolic");
async function bloodlineDraconic(mm) {
  createDialog(mm.mainActor, "Compendium.pf2e.feat-effects.Item.FNTTeJHiK6iOjrSq", targetCharacters(mm.mainActor), "Compendium.pf2e.feat-effects.Item.FNTTeJHiK6iOjrSq", mm);
}
__name(bloodlineDraconic, "bloodlineDraconic");
async function bloodlineElemental(mm, isElem = false) {
  const damageEff = effectUUID("2yWSBNLWWYXXSfKZ");
  const bludDamageEff = effectUUID("KFoh6XzV382S9DDr");
  const ee = mm.rollOptions.has("feature:bloodline:elemental:fire") ? damageEff : bludDamageEff;
  const selfE = ["resist-energy", "freedom-of-movement", "unfettered-movement", "elemental-form", "repulsion", "energy-aegis", "elemental-motion"];
  if (isElem) {
    selfE.push("rising-surf");
  }
  await createDialogDamageOrSelfEffect(
    mm,
    ee,
    selfE,
    [],
    [],
    (await fromUuid("Compendium.pf2e.feat-effects.Item.3gGBZHcUFsHLJeQH")).toObject(),
    true
  );
}
__name(bloodlineElemental, "bloodlineElemental");
async function bloodlineFey(mm) {
  createDialog(mm.mainActor, "Compendium.pf2e.feat-effects.Item.rJpkKaPRGaH0pLse", targetCharacters(mm.mainActor), "Compendium.pf2e.feat-effects.Item.rJpkKaPRGaH0pLse", mm);
}
__name(bloodlineFey, "bloodlineFey");
async function bloodlineGenie(mm) {
  createDialog(mm.mainActor, "Compendium.pf2e.feat-effects.Item.9AUcoY48H5LrVZiF", targetNpcs(mm.mainActor), "Compendium.pf2e.feat-effects.Item.9AUcoY48H5LrVZiF", mm);
}
__name(bloodlineGenie, "bloodlineGenie");
async function bloodlineHag(mm) {
  const effect3 = (await fromUuid("Compendium.pf2e.feat-effects.Item.6fb15XuSV4TNuVAT")).toObject();
  effect3.system.level = { value: mm.itemLvl };
  addItemToActor(mm.mainActor, effect3);
}
__name(bloodlineHag, "bloodlineHag");
async function bloodlineHarrow(mm) {
  addItemToActor(mm.mainActor, await createItemObjectUuid(effectUUID("SbYoI8G8Ze6oE4we"), mm));
}
__name(bloodlineHarrow, "bloodlineHarrow");
async function bloodlineImperial(mm) {
  createDialog(mm.mainActor, "Compendium.pf2e.feat-effects.Item.vguxP8ukwVTWWWaA", targetCharacters(mm.mainActor), "Compendium.pf2e.feat-effects.Item.vguxP8ukwVTWWWaA", mm);
}
__name(bloodlineImperial, "bloodlineImperial");
async function bloodlineNymph(mm) {
  createDialog(mm.mainActor, "Compendium.pf2e.feat-effects.Item.SVGW8CLKwixFlnTv", targetNpcs(mm.mainActor), "Compendium.pf2e.feat-effects.Item.SVGW8CLKwixFlnTv", mm);
}
__name(bloodlineNymph, "bloodlineNymph");
async function bloodlinePhoenix(mm) {
  const damageEff = effectUUID("2yWSBNLWWYXXSfKZ");
  createDialogDamageOrTempHP(
    mm,
    damageEff,
    ["detect-magic", "see-the-unseen", "contingency", "shroud-of-flame"],
    ["remove-curse", "cleanse-affliction", "breath-of-life", "moment-of-renewal"],
    ["rejuvenating-flames"]
  );
}
__name(bloodlinePhoenix, "bloodlinePhoenix");
async function bloodlinePsychopomp(mm) {
  const damageEff = effectUUID("CUMpeosjhqDpj4KK");
  createDialogDamageOrSelfEffect(
    mm,
    damageEff,
    ["heal", "death-ward"],
    [],
    [],
    (await fromUuid("Compendium.pf2e.feat-effects.Item.7BFd8A9HFrmg6vwL")).toObject()
  );
}
__name(bloodlinePsychopomp, "bloodlinePsychopomp");
async function bloodlineShadow(mm) {
  createDialog(mm.mainActor, "Compendium.pf2e.feat-effects.Item.Nv70aqcQgCBpDYp8", targetNpcs(mm.mainActor), "Compendium.pf2e.feat-effects.Item.Nv70aqcQgCBpDYp8", mm);
}
__name(bloodlineShadow, "bloodlineShadow");
async function bloodlineUndead(mm) {
  const damageEff = effectUUID("UQEqBomwGFkTOomK");
  createDialogDamageOrTempHP(
    mm,
    damageEff,
    ["false-life", "false-vitality", "bind-undead", "talking-corpse"],
    ["remove-curse"],
    ["harm", "undeaths-blessing"]
  );
}
__name(bloodlineUndead, "bloodlineUndead");
async function bloodlineWyrmblessed(mm) {
  createDialog(mm.mainActor, "Compendium.pf2e.feat-effects.Item.fILVhS5NuCtGXfri", targetNpcs(mm.mainActor), "Compendium.pf2e.feat-effects.Item.fILVhS5NuCtGXfri", mm);
}
__name(bloodlineWyrmblessed, "bloodlineWyrmblessed");
function bloodMagicTargets(matches) {
  return (game.combat?.turns ?? []).filter((c) => c.actor && matches(c.actor) && (game.user.isGM || !c.hidden && !c.token?.hidden)).map((c) => ({ uuid: c.actor.uuid, name: c.token && !showName(c.token) ? "Unknown token" : c.actor.name }));
}
__name(bloodMagicTargets, "bloodMagicTargets");
function targetNpcs(self) {
  return bloodMagicTargets((actor) => actor.isEnemyOf(self));
}
__name(targetNpcs, "targetNpcs");
function targetCharacters(self) {
  return bloodMagicTargets((actor) => actor.isAllyOf(self));
}
__name(targetCharacters, "targetCharacters");
var bloodlineFeatMap = {
  "PF2E.SpecificRule.Sorcerer.Bloodline.BloodMagicLabel.Aberrant": bloodlineAberrant,
  "PF2E.SpecificRule.Sorcerer.Bloodline.BloodMagicLabel.Aesir": bloodlineAesir,
  "PF2E.SpecificRule.Sorcerer.Bloodline.BloodMagicLabel.Angelic": bloodlineAngelic,
  "PF2E.SpecificRule.Sorcerer.Bloodline.BloodMagicLabel.Demonic": bloodlineDemonic,
  "PF2E.SpecificRule.Sorcerer.Bloodline.BloodMagicLabel.Diabolic": bloodlineDiabolic,
  "PF2E.SpecificRule.Sorcerer.Bloodline.BloodMagicLabel.Draconic": bloodlineDraconic,
  "PF2E.SpecificRule.Sorcerer.Bloodline.BloodMagicLabel.Elemental": bloodlineElemental,
  "PF2E.SpecificRule.Sorcerer.Bloodline.BloodMagicLabel.Fey": bloodlineFey,
  "PF2E.SpecificRule.Sorcerer.Bloodline.BloodMagicLabel.Genie": bloodlineGenie,
  "PF2E.SpecificRule.Sorcerer.Bloodline.BloodMagicLabel.Hag": bloodlineHag,
  "PF2E.SpecificRule.Sorcerer.Bloodline.BloodMagicLabel.Harrow": bloodlineHarrow,
  "PF2E.SpecificRule.Sorcerer.Bloodline.BloodMagicLabel.Imperial": bloodlineImperial,
  "PF2E.SpecificRule.Sorcerer.Bloodline.BloodMagicLabel.Nymph": bloodlineNymph,
  "PF2E.SpecificRule.Sorcerer.Bloodline.BloodMagicLabel.Phoenix": bloodlinePhoenix,
  "PF2E.SpecificRule.Sorcerer.Bloodline.BloodMagicLabel.Psychopomp": bloodlinePsychopomp,
  "PF2E.SpecificRule.Sorcerer.Bloodline.BloodMagicLabel.Shadow": bloodlineShadow,
  "PF2E.SpecificRule.Sorcerer.Bloodline.BloodMagicLabel.Undead": bloodlineUndead,
  "PF2E.SpecificRule.Sorcerer.Bloodline.BloodMagicLabel.Wyrmblessed": bloodlineWyrmblessed
};
async function bloodlines(rule, mm) {
  if (!mm.content || !mm.content.includes(game.i18n.localize("PF2E.SpecificRule.Sorcerer.Bloodline.BloodMagicDescription.Title"))) {
    return;
  }
  for (const itemDesc of Object.keys(bloodlineFeatMap)) {
    if (mm.content.includes(game.i18n.localize(itemDesc))) {
      bloodlineFeatMap[itemDesc](mm);
    }
  }
}
__name(bloodlines, "bloodlines");
async function effectHagBloodMagic(rule, mm) {
  const eff = getEffectBySourceId(mm.mainActor, "Compendium.pf2e.feat-effects.Item.6fb15XuSV4TNuVAT");
  if (!eff) return;
  ui.notifications.info(`${mm.mainActor.name} has Effect: Hag Blood Magic. Attacker should take ${eff.level} damage`);
  deleteItem(eff);
}
__name(effectHagBloodMagic, "effectHagBloodMagic");

// .build/rules/src/hooks/override/checkCall.ts
function checkCall(wrapped, ...args) {
  if (!runtime.enabled) return wrapped(...args);
  const context = args[1];
  const check = args[0];
  if (!context) return wrapped(...args);
  const options2 = context?.options instanceof Set ? context.options : /* @__PURE__ */ new Set();
  if (!["gm", "blind", "self"].includes(context.messageMode)) {
    if (getSetting("blindRoll")) {
      if (["skill-check", "perception-check"].includes(context.type)) {
        const onlySkills = getSetting("onlySkillBlindRoll")?.split(",").map((a2) => a2.trim().toLowerCase()).filter((s) => !!s);
        if (onlySkills.length > 0) {
          if (context?.domains?.some((a2) => onlySkills.includes(a2))) {
            context.messageMode = getRollMode();
          }
        } else {
          const skills = getSetting("skipSkillBlindRoll")?.split(",").map((a2) => a2.trim().toLowerCase()).filter((s) => !!s);
          if (skills.length === 0 || !context?.domains?.some((a2) => skills.includes(a2))) {
            context.messageMode = getRollMode();
          }
        }
      }
    }
    if (getSetting("hiddenTokenBlindRoll") && context?.token?.hidden) {
      context.messageMode = getRollMode();
    }
  }
  if (options2.has("action:demoralize")) {
    if (context.actor && context.target?.actor) {
      const hasIntimidatingGlare = getFeatBySourceId(context.actor, "Compendium.pf2e.feats-srd.Item.xQMz6eDgX75WX2ce");
      if (!hasIntimidatingGlare && (!context.target?.actor.system.traits.languages?.value.some((lang) => context.actor.system.traits.languages?.value.includes(lang)) && !context.target?.actor.system.details.languages?.value.some((lang) => context.actor.system.details.languages?.value.includes(lang)))) {
        if (check.modifiers.find((a2) => a2.slug === "unintelligible")) {
          check.modifiers.find((a2) => a2.slug === "unintelligible").enabled = true;
          options2.add("action:demoralize:unintelligible");
        } else {
          check._modifiers.push(
            new game.pf2e.Modifier({
              label: "Unintelligible",
              modifier: -4,
              type: "circumstance",
              slug: "unintelligible",
              enabled: true
            })
          );
        }
      }
    }
  }
  if (context.item?.slug === "wilding-word") {
    if (options2.has("self:trait:animal") || options2.has("self:trait:fungus") || options2.has("self:trait:plant")) {
      check._modifiers.push(
        new game.pf2e.Modifier({
          label: "Wilding Word Vulnerability",
          modifier: -1,
          type: "circumstance",
          slug: "wilding-word-vulnerability",
          enabled: true
        })
      );
    }
  }
  if (options2.has("self:trait:dragon") && context.origin?.actor) {
    if (context.origin.actor.getRollOptions().includes("feat:irresistible-magic")) {
      if (check._modifiers.find((m) => m.type === "status" && m.predicate.includes("item:magical"))) {
        check._modifiers.push(
          new game.pf2e.Modifier({
            label: "Irresistible Magic",
            modifier: -1,
            type: "status",
            slug: "irresistible-magic",
            enabled: true
          })
        );
      }
    }
  }
  if (getSetting("incapacitation") !== "no" && (options2.has("incapacitation") || options2.has("item:trait:incapacitation") || options2.has("origin:action:trait:incapacitation"))) {
    changeIncap(check, context);
  }
  return wrapped.call(this, ...args);
}
__name(checkCall, "checkCall");
function changeIncap(check, context) {
  removeIncapacitationFromAdjustments(context);
  if (getSetting("incapacitation") === "r2H") {
    context.rollTwice = "keep-higher";
  } else if (getSetting("incapacitation") === "bloodied") {
    context.rollTwice = "keep-higher";
    let find = context.actor?.items?.find((i2) => i2.sourceId === getSetting("incapacitationCondition"));
    if (!find) {
      context.dosAdjustments.push({
        adjustments: { criticalFailure: { amount: 1, label: "PF2E.TraitIncapacitation" } },
        predicate: new game.pf2e.Predicate([])
      });
    }
  }
}
__name(changeIncap, "changeIncap");
function removeIncapacitationFromAdjustments(context) {
  const index = context.dosAdjustments?.findIndex((a2) => a2?.adjustments?.all?.label === "PF2E.TraitIncapacitation") ?? -1;
  if (index >= 0) {
    context.dosAdjustments.splice(index, 1);
  }
}
__name(removeIncapacitationFromAdjustments, "removeIncapacitationFromAdjustments");

// .build/rules/src/hooks/override/drawAdditionalLine.ts
async function drawAdditionalLine(wrapped, ...args) {
  wrapped.call(this, ...args);
  this.layer.children.filter((l) => l.specialLayer).forEach((l) => {
    l?.destroy({ children: true });
  });
  if (!canvas.tokens.highlightObjects) {
    return;
  }
  let actor = this.actor;
  if (!actor) {
    return;
  }
  if (!this.visible) {
    return;
  }
  const effects = actor.itemTypes?.effect?.map((e10) => {
    if (!e10.system?.context?.origin?.token) {
      return null;
    }
    const rr = e10.system.rules.find((r2) => r2.key === "GrantItem" && Object.keys(CONFIG.PF2E.conditionTypes).includes(r2?.flag?.replace(/([a-z])([A-Z])/g, "$1-$2")?.toLowerCase()));
    if (!rr) return null;
    return { name: rr.flag.replace(/([a-z])([A-Z])/g, "$1-$2").toLowerCase(), e: e10 };
  }).filter((b) => !!b).reduce(function(map, obj) {
    map[obj.e.system?.context?.origin?.token] ??= {};
    map[obj.e.system?.context?.origin?.token].names ??= [];
    map[obj.e.system?.context?.origin?.token].names.push(obj.name);
    return map;
  }, {});
  if (!Object.keys(effects).length) {
    return;
  }
  for (const uuid4 in effects) {
    const tokenOwnerOfEffect = fromUuidSync(uuid4)?.object;
    if (!tokenOwnerOfEffect) {
      continue;
    }
    this.layer.addChild(getLayerForEffect(this, tokenOwnerOfEffect, { conditions: effects[uuid4].names }));
  }
}
__name(drawAdditionalLine, "drawAdditionalLine");
function getLayerForEffect(token, tokenOwnerOfEffect, conditions2) {
  const color = "red";
  const _layer = new PIXI.Graphics();
  _layer.specialLayer = true;
  _layer.lineStyle(Math.round(CONFIG.Canvas.objectBorderThickness * 1.5), 0, 0.5).moveTo(token.center.x, token.center.y).lineTo(tokenOwnerOfEffect.center.x, tokenOwnerOfEffect.center.y);
  _layer.lineStyle(CONFIG.Canvas.objectBorderThickness, color, 0.5).moveTo(token.center.x, token.center.y).lineTo(tokenOwnerOfEffect.center.x, tokenOwnerOfEffect.center.y);
  _layer.beginFill(color).lineStyle(1, 0).drawCircle(token.center.x, token.center.y, CONFIG.Canvas.objectBorderThickness);
  _layer.beginFill(color).lineStyle(1, 0).drawCircle(tokenOwnerOfEffect.center.x, tokenOwnerOfEffect.center.y, CONFIG.Canvas.objectBorderThickness);
  _layer.addChild(getTextLayer(token, tokenOwnerOfEffect, color, conditions2));
  _layer.addChild(createTriangle(tokenOwnerOfEffect, token));
  return _layer;
}
__name(getLayerForEffect, "getLayerForEffect");
function getTextLayer(token, owner, color, { conditions: conditions2, label }) {
  const labelText = label ? label : conditions2.map((c) => game.i18n.localize(CONFIG.PF2E.conditionTypes[c])).join(", ");
  const mid_x = Math.round((token.center.x + owner.center.x) / 2);
  const mid_y = Math.round((token.center.y + owner.center.y) / 2);
  const vect_x = owner.center.x - token.center.x;
  const vect_y = owner.center.y - token.center.y;
  const perp_vect_x = vect_x <= -vect_x ? -vect_y : vect_y;
  const perp_vect_y = vect_x <= -vect_x ? vect_x : -vect_x;
  const offsetScale = 30 / Math.sqrt(perp_vect_x ** 2 + perp_vect_y ** 2);
  const perp_x = mid_x + Math.round(perp_vect_x * offsetScale);
  const perp_y = mid_y + Math.round(perp_vect_y * offsetScale);
  const style = CONFIG.canvasTextStyle.clone();
  const dimensions = canvas.dimensions;
  style.fontSize = dimensions.size >= 200 ? 28 : dimensions.size < 50 ? 20 : 24;
  style.fill = color;
  style.stroke = 0;
  const text = new foundry.canvas.containers.PreciseText(labelText, style);
  text.anchor.set(0.5, 0.5);
  let rotation = Math.atan2(vect_y, vect_x);
  if (rotation > Math.PI / 2) {
    rotation = rotation - Math.PI;
  } else if (rotation < -Math.PI / 2) {
    rotation = rotation + Math.PI;
  }
  text.rotation = rotation;
  text.position.set(perp_x, perp_y);
  return text;
}
__name(getTextLayer, "getTextLayer");
function createTriangle(owner, token) {
  const vect_x = token.center.x - owner.center.x;
  const vect_y = token.center.y - owner.center.y;
  const triangle = new PIXI.Graphics();
  triangle.x = token.center.x;
  triangle.y = token.center.y;
  const triangleWidth = 30;
  triangle.beginFill(16711680, 1);
  triangle.lineStyle(0, 16711680, 1);
  triangle.moveTo(0, 0);
  triangle.lineTo(-triangleWidth, triangleWidth / 2);
  triangle.lineTo(-triangleWidth, -triangleWidth / 2);
  triangle.endFill();
  const rotation = Math.atan2(vect_y, vect_x);
  triangle.rotation = rotation;
  const perp_vect_x = vect_x <= -vect_x ? -vect_y : vect_y;
  const perp_vect_y = vect_x <= -vect_x ? vect_x : -vect_x;
  const mid_x = Math.round((token.center.x + owner.center.x) / 2);
  const mid_y = Math.round((token.center.y + owner.center.y) / 2);
  const offsetScale = 0;
  const perp_x = mid_x + Math.round(perp_vect_x * offsetScale);
  const perp_y = mid_y + Math.round(perp_vect_y * offsetScale);
  triangle.position.set(perp_x, perp_y);
  return triangle;
}
__name(createTriangle, "createTriangle");
async function refreshPosition(token, flags) {
  if (getSetting("showEffectRelationship") !== "always") {
    return;
  }
  if (!token.actor || !token.visible || !flags.refreshPosition) {
    return;
  }
  const lll = canvas.interface.children.filter((l) => l.tokenId === token.document.uuid);
  if (!lll.length) {
    return;
  }
  for (const layer of lll) {
    const tokenOwnerOfEffect = fromUuidSync(layer.tokenOwnerId)?.object;
    if (!tokenOwnerOfEffect) {
      continue;
    }
    const label = layer.children[0].text;
    layer.clear();
    layer.removeChildren();
    drawConnection(layer, token, tokenOwnerOfEffect, { label });
  }
}
__name(refreshPosition, "refreshPosition");
async function refreshPositionOwner(tokenOwnerOfEffect, flags) {
  if (getSetting("showEffectRelationship") !== "always") {
    return;
  }
  if (!tokenOwnerOfEffect.actor || !tokenOwnerOfEffect.visible || !flags.refreshPosition) {
    return;
  }
  const lll = canvas.interface.children.filter((l) => l.tokenOwnerId === tokenOwnerOfEffect.document.uuid);
  if (!lll.length) {
    return;
  }
  for (const layer of lll) {
    const label = layer.children[0].text;
    layer.clear();
    layer.removeChildren();
    const token = fromUuidSync(layer.tokenId)?.object;
    if (!token) {
      continue;
    }
    drawConnection(layer, token, tokenOwnerOfEffect, { label });
  }
}
__name(refreshPositionOwner, "refreshPositionOwner");
async function refreshEffects(token, flags) {
  if (getSetting("showEffectRelationship") !== "always") {
    return;
  }
  if (!token.actor || !token.visible || !flags.redrawEffects) {
    return;
  }
  const effects = token.actor.itemTypes?.effect?.map((e10) => {
    if (!e10.system?.context?.origin?.token) {
      return null;
    }
    const rr = e10.system.rules.find((r2) => r2.key === "GrantItem" && Object.keys(CONFIG.PF2E.conditionTypes).includes(r2?.flag?.replace(/([a-z])([A-Z])/g, "$1-$2")?.toLowerCase()));
    if (!rr) return null;
    return { name: rr.flag.replace(/([a-z])([A-Z])/g, "$1-$2").toLowerCase(), e: e10 };
  }).filter((b) => !!b).reduce(function(map, obj) {
    map[obj.e.system?.context?.origin?.token] ??= {};
    map[obj.e.system?.context?.origin?.token].names ??= [];
    map[obj.e.system?.context?.origin?.token].names.push(obj.name);
    return map;
  }, {});
  canvas.interface.children.filter((l) => l.tokenId === token.document.uuid).forEach((l) => {
    l?.destroy({ children: true });
  });
  for (const uuid4 in effects) {
    const tokenOwnerOfEffect = fromUuidSync(uuid4)?.object;
    if (!tokenOwnerOfEffect) {
      continue;
    }
    const _layer = new PIXI.Graphics();
    _layer._zIndex = 300;
    _layer.specialLayer = true;
    _layer.tokenId = token.document.uuid;
    _layer.tokenOwnerId = tokenOwnerOfEffect.document.uuid;
    canvas.interface.addChild(_layer);
    drawConnection(_layer, token, tokenOwnerOfEffect, { conditions: effects[uuid4].names });
  }
}
__name(refreshEffects, "refreshEffects");
function drawConnection(_layer, token, tokenOwnerOfEffect, { conditions: conditions2, label }) {
  const color = "red";
  _layer.lineStyle(Math.round(CONFIG.Canvas.objectBorderThickness * 1.5), 0, 0.5).moveTo(token.center.x, token.center.y).lineTo(tokenOwnerOfEffect.center.x, tokenOwnerOfEffect.center.y);
  _layer.lineStyle(CONFIG.Canvas.objectBorderThickness, color, 0.5).moveTo(token.center.x, token.center.y).lineTo(tokenOwnerOfEffect.center.x, tokenOwnerOfEffect.center.y);
  _layer.beginFill(color).lineStyle(1, 0).drawCircle(token.center.x, token.center.y, CONFIG.Canvas.objectBorderThickness);
  _layer.beginFill(color).lineStyle(1, 0).drawCircle(tokenOwnerOfEffect.center.x, tokenOwnerOfEffect.center.y, CONFIG.Canvas.objectBorderThickness);
  _layer.addChild(getTextLayer(token, tokenOwnerOfEffect, color, { conditions: conditions2, label }));
  _layer.addChild(createTriangle(tokenOwnerOfEffect, token));
}
__name(drawConnection, "drawConnection");

// .build/rules/src/hooks/override/castSpell.ts
function castSpell(wrapped, ...args) {
  if (!runtime.enabled) return wrapped(...args);
  const spell2 = args[0];
  const data = args[1];
  if (spell2?.type === "spell" && ["extend-boost", "fortissimo-composition", "lingering-composition"].includes(spell2?.slug)) {
    data.consume = false;
  }
  return wrapped.call(this, ...args);
}
__name(castSpell, "castSpell");

// .build/rules/src/handlers/kineticist.ts
function armorInEarth(rule, mm) {
  applyEffectArmor(mm.item, "TDvicwRah0zBhsYg", (item2, _obj) => {
    if (item2.actor.level >= 3) {
      _obj.system.acBonus = 5;
      _obj.system.traits.value.push("bulwark");
    }
  });
}
__name(armorInEarth, "armorInEarth");
function hardwoodArmor(rule, mm) {
  applyEffectArmor(mm.item, "9jbCQQAzUbXNGzZq", null, async (item2) => {
    if (item2.actor?.rollOptions.all["hands-free:1"] || item2.actor.rollOptions.all["hands-free:2"]) {
      const confirm = await foundry.applications.api.DialogV2.confirm({
        window: { title: "Hardwood Armor" },
        content: "Do you want to create Hardwood Shield?",
        rejectClose: false
      });
      if (!confirm) {
        return;
      }
      addItemToActor(item2.actor, await createItemObjectUuid(effectUUID("iqvdFq5V1b2HSAW4"), mm));
    }
  });
}
__name(hardwoodArmor, "hardwoodArmor");
function metalCarapace(rule, mm) {
  applyEffectArmor(mm.item, "A0AP7oLqdRwOCje7", null, async (item2) => {
    if (item2.actor?.rollOptions.all["hands-free:1"] || item2.actor.rollOptions.all["hands-free:2"]) {
      const confirm = await foundry.applications.api.DialogV2.confirm({
        window: { title: "Metal Carapace" },
        content: "Do you want to create Rusty Steel Shield?",
        rejectClose: false
      });
      if (!confirm) {
        return;
      }
      addItemToActor(item2.actor, await createItemObjectUuid(effectUUID("aH805tedt3A5Suuc"), mm));
    }
  });
}
__name(metalCarapace, "metalCarapace");
function deleteArmorInEarth(rule, mm) {
  handleDeleteArmorEffect(mm.item, "NT4T6gEdEQsoHItQ", "TDvicwRah0zBhsYg");
}
__name(deleteArmorInEarth, "deleteArmorInEarth");
function deleteMetalCarapace(rule, mm) {
  handleDeleteArmorEffect(mm.item, "wITJ6L8mcbbgoCHu", "A0AP7oLqdRwOCje7");
}
__name(deleteMetalCarapace, "deleteMetalCarapace");
function deleteHardwoodArmor(rule, mm) {
  handleDeleteArmorEffect(mm.item, "mxIt7zfVKgLZ8AeC", "9jbCQQAzUbXNGzZq");
}
__name(deleteHardwoodArmor, "deleteHardwoodArmor");
async function applyEffectArmor(item2, armorUUID, handleItemLevel, afterAdd) {
  const wornArmor = item2.actor.itemTypes.armor.filter((a2) => a2.isWorn && a2.system.equipped.inSlot)[0];
  if (wornArmor?.id) {
    await item2.setFlag(moduleName, "oldArmor", wornArmor.id);
    await item2.setFlag(moduleName, "oldArmorBulk", wornArmor.system.bulk.value);
    await wornArmor.update({ "system.bulk.value": Math.max(wornArmor.system.bulk.value - 1, 0) });
  }
  const sourceId = equipmentUUID(armorUUID);
  const _obj = (await fromUuid(sourceId)).toObject();
  if (wornArmor) {
    _obj.system.runes = wornArmor.system.runes;
    _obj.system.bulk.value = 0;
  }
  const defenses = item2.actor.system.proficiencies.defenses;
  const maxCategory = Object.keys(defenses).reduce(function(a2, b) {
    return defenses[a2].value > defenses[b].value ? a2 : b;
  });
  if (maxCategory) {
    _obj.system.category = maxCategory;
  }
  if (handleItemLevel) {
    await handleItemLevel(item2, _obj);
  }
  const addedArmor = (await item2.actor.createEmbeddedDocuments("Item", [_obj]))[0];
  if (addedArmor) {
    await item2.actor.changeCarryType(addedArmor, { carryType: "worn", inSlot: true });
    if (wornArmor && wornArmor.system.equipped.invested) {
      item2.actor.toggleInvested(addedArmor.id);
    }
  }
  if (afterAdd) {
    await afterAdd(item2, addedArmor);
  }
}
__name(applyEffectArmor, "applyEffectArmor");
async function handleDeleteArmorEffect(item2, effectUuid, equipmentUuid) {
  if (item2.sourceId !== effectUUID(effectUuid)) {
    return;
  }
  await item2.actor.itemTypes.armor.find((a2) => a2.sourceId === equipmentUUID(equipmentUuid))?.delete();
  const armorId = item2.getFlag(moduleName, "oldArmor");
  const oldArmorBulk = item2.getFlag(moduleName, "oldArmorBulk");
  if (armorId) {
    const armor = item2.actor.items.get(armorId);
    if (armor) {
      await item2.actor.changeCarryType(armor, { carryType: "worn", inSlot: true });
      if (oldArmorBulk !== void 0) {
        await armor.update({ "system.bulk.value": oldArmorBulk });
      }
    }
  }
}
__name(handleDeleteArmorEffect, "handleDeleteArmorEffect");
async function metalCarapaceShield(rule, mm) {
  const sourceId = equipmentUUID("Yr9yCuJiAlFh3QEB");
  const _obj = (await fromUuid(sourceId)).toObject();
  let multiplier = Math.floor((mm.item.actor.level - 1) / 3);
  if (multiplier > 0) {
    _obj.system.hardness += multiplier;
    _obj.system.hp.value += 4 * multiplier;
    _obj.system.hp.max += 4 * multiplier;
  }
  const addedArmor = (await mm.item.actor.createEmbeddedDocuments("Item", [_obj]))[0];
  if (addedArmor) {
    mm.item.actor.changeCarryType(addedArmor, { carryType: "held", handsHeld: 1 });
  }
}
__name(metalCarapaceShield, "metalCarapaceShield");
async function hardwoodArmorShield(rule, mm) {
  const sourceId = equipmentUUID("gkqzWcFgbib1BFne");
  const _obj = (await fromUuid(sourceId)).toObject();
  let multiplier = Math.floor((mm.item.actor.level - 1) / 3);
  if (multiplier > 0) {
    _obj.system.hardness += multiplier;
    _obj.system.hp.value += 4 * multiplier;
    _obj.system.hp.max += 4 * multiplier;
  }
  const addedArmor = (await mm.item.actor.createEmbeddedDocuments("Item", [_obj]))[0];
  if (addedArmor) {
    mm.item.actor.changeCarryType(addedArmor, { carryType: "held", handsHeld: 1 });
  }
}
__name(hardwoodArmorShield, "hardwoodArmorShield");
function deleteMetalCarapaceShield(rule, mm) {
  mm.item.actor.itemTypes.shield.find((a2) => a2.sourceId === equipmentUUID("Yr9yCuJiAlFh3QEB"))?.delete();
}
__name(deleteMetalCarapaceShield, "deleteMetalCarapaceShield");
function deleteHardwoodArmorShield(rule, mm) {
  mm.item.actor.itemTypes.shield.find((a2) => a2.sourceId === equipmentUUID("gkqzWcFgbib1BFne"))?.delete();
}
__name(deleteHardwoodArmorShield, "deleteHardwoodArmorShield");
async function createSpikeSkin(rule, mm) {
  game.combat?.turns?.map((cc) => cc.actor)?.filter((a2) => a2 !== mm.item.actor)?.forEach((a2) => {
    deleteItem(getEffectBySourceId(a2, effectUUID("J3GGbKP247JWY883")));
  });
}
__name(createSpikeSkin, "createSpikeSkin");
async function spikeSkin(rule, mm) {
  if (!PHYSICAL_DAMAGE_TYPES.some((dt) => mm.roll.formula.includes(dt))) {
    return;
  }
  const target = mm.roll.formula.includes("bleed") && mm.messageFlags.pf2e?.origin?.uuid ? mm.mainActor : mm.targetActor;
  if (!target) {
    return;
  }
  const eff = getEffectBySourceId(target, effectUUID("J3GGbKP247JWY883"));
  if (!eff) {
    return;
  }
  updateItem(eff, { "system.duration.value": eff.system.duration.value - 1 });
}
__name(spikeSkin, "spikeSkin");
async function spikeSkinDamage(rule, mm) {
  if (!mm.mainActor) {
    return;
  }
  if (!getEffectBySourceId(mm?.targetActor, effectUUID("J3GGbKP247JWY883"))) {
    return;
  }
  const weapon = mm.mainActor.system.actions[mm.messageFlags.pf2e?.strike?.index]?.item;
  if (!weapon) {
    return;
  }
  if (weapon.isMelee && !weapon?.traits?.has("reach")) {
    mm.mainToken?.object?.setTarget(true, { releaseOthers: true });
    await rollDamage(mm.mainActor, mm.mainToken, `2[piercing]`);
    mm.mainToken?.object?.setTarget(false);
  }
}
__name(spikeSkinDamage, "spikeSkinDamage");

// .build/rules/src/hooks/ready.ts
var ReadyGlobalVariablesHook = class {
  static {
    __name(this, "ReadyGlobalVariablesHook");
  }
  listen() {
    updateActiveRules();
    GlobalNamespace.ALL_FUNCTIONS = {
      ...game.mau.engine.handlers,
      "mau.decreaseFrightened": /* @__PURE__ */ __name((_rule, mm) => decreaseFrightenedValue({ actor: mm.mainActor, token: mm.mainToken }, game.combat), "mau.decreaseFrightened"),
      "applySelfEffect": applySelfEffect,
      "applyBaneImmunity": applyBaneImmunity,
      "rollSavingThrowVsBane": rollSavingThrowVsBane,
      "furiousAnatomy": furiousAnatomy,
      "causticBelch": causticBelch,
      "explorationEffectIcon": explorationEffectIcon,
      "notifyExplorationActivity": notifyExplorationActivity,
      "lingeringComposition": lingeringComposition,
      "fortissimoComposition": fortissimoComposition,
      "extendBoost": extendBoost,
      "guidanceHandler": guidanceHandler,
      "addShieldEffect": addShieldEffect,
      "deleteShieldEffect": deleteShieldEffect,
      "deleteSelfishShield": deleteSelfishShield,
      "deleteShieldEffectAmp": deleteShieldEffectAmp,
      "effectHagBloodMagic": effectHagBloodMagic,
      "bloodlines": bloodlines,
      "conjureBullet": conjureBullet,
      "rollInitiative": rollInitiative,
      "rageImmunity": rageImmunity,
      "unleashPsycheBacklash": unleashPsycheBacklash,
      "doublingRings": doublingRings,
      "shieldsOfTheSpiritDamage": shieldsOfTheSpiritDamage,
      "criticalSpecializationBow": criticalSpecializationBow,
      "criticalSpecializationAxe": criticalSpecializationAxe,
      "criticalSpecializationSpear": criticalSpecializationSpear,
      "criticalSpecializationSword": criticalSpecializationSword,
      "criticalSpecializationFortitudeRollSavingThrow": criticalSpecializationFortitudeRollSavingThrow,
      "criticalSpecializationReflexRollSavingThrow": criticalSpecializationReflexRollSavingThrow,
      "disarm": disarm,
      "huntPrey": huntPrey,
      "frostbiteAmped": frostbiteAmped,
      "entropicWheel": entropicWheel,
      "buzzingBites": buzzingBites,
      "synesthesia": synesthesia,
      "blessingOfDefiance": blessingOfDefiance,
      "battleMedicineAction": battleMedicineAction,
      "treatWoundsAction": treatWoundsAction,
      "deleteFeintEffects": deleteFeintEffects,
      "feint": feint,
      "feintCriticalFailure": feintCriticalFailure,
      "demoralize": demoralize,
      "escape": escape3,
      "trueShapeBomb": trueShapeBomb,
      "masterStrike": masterStrike,
      "handleMasterStrikeResult": handleMasterStrikeResult,
      "debilitatingStrike": debilitatingStrike,
      "debilitatingStrikeAttack": debilitatingStrikeAttack,
      "grapple": grapple,
      "grabImproved": grabImproved,
      "push": push,
      "knockdown": knockdown,
      "tamper": tamper,
      "grab": grab,
      "deleteHoldingBreath": deleteHoldingBreath,
      "suffocatingEndTurn": suffocatingEndTurn,
      "petrifyEffect": petrifyEffect,
      "dehydrateEffect": dehydrateEffect,
      "bagOfDevouring": bagOfDevouring,
      "bagOfDevouringDelete": bagOfDevouringDelete,
      "bagOfWeasels": bagOfWeasels,
      "bagOfWeaselsDelete": bagOfWeaselsDelete,
      "removeEffectsWhenUnconscious": removeEffectsWhenUnconscious,
      "refocus": refocus,
      "armorInEarth": armorInEarth,
      "hardwoodArmor": hardwoodArmor,
      "metalCarapace": metalCarapace,
      "deleteArmorInEarth": deleteArmorInEarth,
      "deleteMetalCarapace": deleteMetalCarapace,
      "deleteHardwoodArmor": deleteHardwoodArmor,
      "metalCarapaceShield": metalCarapaceShield,
      "hardwoodArmorShield": hardwoodArmorShield,
      "deleteMetalCarapaceShield": deleteMetalCarapaceShield,
      "deleteHardwoodArmorShield": deleteHardwoodArmorShield,
      "createSpikeSkin": createSpikeSkin,
      "spikeSkin": spikeSkin,
      "spikeSkinDamage": spikeSkinDamage,
      ...FEAT_FUNCTIONS,
      ...ACTION_FUNCTIONS,
      ...SPELL_FUNCTIONS
    };
    GlobalNamespace.ACTIVITY_EXPLORATION_EFFECTS = {
      "avoid-notice": effectUUID("N8vpuGy4TzU10y8E"),
      "cover-tracks": effectUUID("F6vJYLZTWDpnrnCZ"),
      "defend": effectUUID("GYOyFj4ziZX060rZ"),
      "detect-magic": effectUUID("OjRHL0B4WAUUQc13"),
      "follow-the-expert": effectUUID("V347nnVBGDrVWh7k"),
      "hustle": effectUUID("vNUrKvoOSvEnqzhM"),
      "investigate": effectUUID("tDsgl8YmhZbx2May"),
      "repeat-a-spell": effectUUID("kh1QdKkvbNZ0qBsQ"),
      "scout": effectUUID("mGFBHM1lvHNZ9BsH"),
      "search": effectUUID("XiVLHjg5lQVMX8Fj"),
      "track": effectUUID("OcCXjJab7rSR3mDf"),
      "travel-mount": effectUUID("SggYzuL9NtYoktUR"),
      "refocus": effectUUID("ThF8UIN5093xtCaq")
    };
    GlobalNamespace.ACTIVITY_EXPLORATION_EFFECTS_SWAP = Object.keys(GlobalNamespace.ACTIVITY_EXPLORATION_EFFECTS).reduce((ret, key) => {
      ret[GlobalNamespace.ACTIVITY_EXPLORATION_EFFECTS[key]] = key;
      return ret;
    }, {});
    const unsorted = {
      ...CONFIG.PF2E.ancestryTraits,
      ...CONFIG.PF2E.actionTraits,
      ...CONFIG.PF2E.classTraits,
      ...CONFIG.PF2E.effectTraits
    };
    GlobalNamespace.FORM_LABELS = Object.keys(unsorted).sort().reduce(
      (obj, key) => {
        obj[key] = unsorted[key];
        return obj;
      },
      {}
    );
    GlobalNamespace.LOCALIZED_RESISTANCES = Object.entries(CONFIG.PF2E.resistanceTypes).reduce((o2, v) => {
      o2[game.i18n.localize(v[1])] = v[0];
      return o2;
    }, {});
  }
};
function overrideFunctions() {
  if (game.modules.get("lib-wrapper")?.active) {
    libWrapper.register(moduleName, "CONFIG.PF2E.Item.documentClasses.spellcastingEntry.prototype.cast", castSpell, "WRAPPER");
    libWrapper.register(moduleName, "game.pf2e.Check.roll", checkCall, "WRAPPER");
    if (getSetting("showEffectRelationship") === "press") {
      libWrapper.register(moduleName, "CONFIG.Token.objectClass.prototype._refreshVisibility", drawAdditionalLine, "WRAPPER");
    }
  } else {
    const or = CONFIG.PF2E.Item.documentClasses.spellcastingEntry.prototype.cast;
    CONFIG.PF2E.Item.documentClasses.spellcastingEntry.prototype.cast = function(...args) {
      return castSpell.call(this, or, ...args);
    };
    const rollOr = game.pf2e.Check.roll;
    game.pf2e.Check.roll = async function(...args) {
      return checkCall.call(this, rollOr, ...args);
    };
    const orVis = CONFIG.Token.objectClass.prototype._refreshVisibility;
    CONFIG.Token.objectClass.prototype._refreshVisibility = function(...args) {
      return drawAdditionalLine.call(this, orVis, ...args);
    };
  }
}
__name(overrideFunctions, "overrideFunctions");
var ReadyHook = class {
  static {
    __name(this, "ReadyHook");
  }
  async listen() {
    socketListener();
    overrideFunctions();
  }
};

// .build/rules/src/hooks/item.ts
var RuleCreateItemHook = class {
  static {
    __name(this, "RuleCreateItemHook");
  }
  async listen(item2, data, userId) {
    if (game.userId === userId) {
      const options2 = item2.getRollOptions();
      options2.push(...item2.origin?.getRollOptions() || []);
      options2.push(...item2.actor?.getSelfRollOptions("target") || []);
      const mm = new MessageForHandling(void 0, void 0, new Set(options2));
      mm.mainActor = item2.origin;
      mm.mainToken = item2.origin?.getActiveTokens()?.[0];
      mm.targetActor = item2.actor;
      mm.item = item2;
      await game.mau.engine.dispatch("create-item", mm);
    }
    if (isActiveGM() && item2.sourceId === effectUUID("1jyADLe4RLz35Kkn")) {
      const action = item2.actor?.itemTypes.action.find((a2) => a2.rules.find((r2) => r2.key === "FastHealing" && !r2.ignored && r2.type === "regeneration"));
      if (action) {
        const allRules = foundry.utils.deepClone(action._source.system.rules);
        const rule = allRules.find((r2) => r2.key === "FastHealing" && !r2.ignored && r2.type === "regeneration");
        if (rule) {
          rule.ignored = true;
          action.update({ "system.rules": allRules });
        }
      }
    }
  }
};
var RuleDeleteItemHook = class {
  static {
    __name(this, "RuleDeleteItemHook");
  }
  async listen(item2, _options, userId) {
    if (game.userId === userId) {
      const options2 = item2.getRollOptions();
      options2.push(...item2.actor?.getRollOptions() || []);
      const mm = new MessageForHandling(void 0, void 0, new Set(options2));
      mm.mainActor = item2.actor;
      mm.mainToken = item2.actor?.getActiveTokens()?.[0];
      mm.item = item2;
      await game.mau.engine.dispatch("delete-item", mm);
    }
    if (isActiveGM() && item2.sourceId === effectUUID("1jyADLe4RLz35Kkn")) {
      const action = item2.actor?.itemTypes.action.find((a2) => a2.rules.find((r2) => r2.key === "FastHealing" && r2.ignored && r2.type === "regeneration"));
      if (action) {
        const allRules = foundry.utils.deepClone(action._source.system.rules);
        const rule = allRules.find((r2) => r2.key === "FastHealing" && r2.ignored && r2.type === "regeneration");
        if (rule) {
          rule.ignored = false;
          action.update({ "system.rules": allRules });
        }
      }
    }
    if (isActiveGM() && item2.slug === "effect-delay-consequences") {
      let damage = item2.getFlag(moduleName, "delayDamage");
      if (damage) {
        ui.notifications.info("Delayed damage was triggered");
        ChatMessage.create(damage);
      }
    }
  }
};
var RulePreDeleteItemHook = class {
  static {
    __name(this, "RulePreDeleteItemHook");
  }
  async listen(item2, _options, userId) {
    if (game.userId === userId) {
      const options2 = item2.getRollOptions();
      options2.push(...item2.actor?.getRollOptions() || []);
      const mm = new MessageForHandling(void 0, void 0, new Set(options2));
      mm.mainActor = item2.actor;
      mm.mainToken = item2.actor?.getActiveTokens()?.[0];
      mm.item = item2;
      await game.mau.engine.dispatch("pre-delete-item", mm);
    }
  }
};
var RulePreUpdateItemHook = class {
  static {
    __name(this, "RulePreUpdateItemHook");
  }
  async listen(item2, data, o2, id) {
    const options2 = item2.getRollOptions();
    options2.push(...item2.actor?.getRollOptions() || []);
    const mm = new MessageForHandling(void 0, item2, new Set(options2), { itemChanges: foundry.utils.deepClone(data) });
    mm.mainActor = item2.actor;
    mm.mainToken = item2.actor?.getActiveTokens()?.[0];
    await game.mau.engine.dispatch("pre-update-item", mm);
  }
};

// .build/rules/src/hooks/damage.ts
var RegenApplyDamageToTokenHook = class {
  static {
    __name(this, "RegenApplyDamageToTokenHook");
  }
  async listen(t7, r2) {
    if (!isActiveGM()) {
      return;
    }
    const token = await fromUuid(t7);
    if (!token?.actor) {
      return;
    }
    const action = token.actor.itemTypes.action.find((a2) => a2.rules.find((r3) => r3.key === "FastHealing" && !r3.ignored && r3.type === "regeneration"));
    if (!action) {
      return;
    }
    const rule = action.system.rules.find((r3) => r3.key === "FastHealing" && !r3.ignored && r3.type === "regeneration");
    if (!rule) {
      return;
    }
    if (!rule.deactivatedBy?.length) {
      return;
    }
    const inst = r2.instances.find((i2) => rule.deactivatedBy.some((v) => i2.options.flavor.includes(v)));
    if (!inst) {
      return;
    }
    const _obj = (await fromUuid(effectUUID("1jyADLe4RLz35Kkn"))).toObject();
    _obj.flags = foundry.utils.mergeObject(_obj.flags ?? {}, { core: { sourceId: effectUUID("1jyADLe4RLz35Kkn") } });
    const cc = game.combat?.turns[game.combat?.current?.turn];
    if (cc) {
      if (game.combat.turns.findIndex((c) => c === token.combatant) > game.combat.current.turn) {
        _obj.system.duration.value -= 1;
      }
    }
    addItemToActor(token.actor, _obj);
  }
};

// .build/rules/src/hooks/actor.ts
var RulePreUpdateActorHook = class {
  static {
    __name(this, "RulePreUpdateActorHook");
  }
  async listen(actor, data, o2) {
    const options2 = actor.getRollOptions();
    const mm = new MessageForHandling(void 0, void 0, new Set(options2), {
      origin: {
        actor: actor?.uuid
      }
    });
    mm.mainActor = actor;
    mm.data = foundry.utils.deepClone(data);
    mm.previousExploration = foundry.utils.deepClone(actor.system?.exploration ?? []);
    await game.mau.engine.dispatch("pre-update-actor", mm);
  }
};

// .build/rules/src/hooks/basicActionRoll.ts
var BasicActionRollHook = class {
  static {
    __name(this, "BasicActionRollHook");
  }
  async listen(message) {
    if (!getSetting("basicActionRoll") || !message.isAuthor) {
      return;
    }
    game.pf2e.actions.get(message.item?.slug)?.use();
  }
};

// .build/rules/src/hooks/lifeLink.ts
function hpLostFromMessage(message) {
  const updates = message?.flags?.pf2e?.appliedDamage?.updates ?? [];
  return updates.filter((u) => u.path === "system.attributes.hp.value" || u.path === "system.attributes.hp.temp").reduce((sum, u) => sum + (Number(u.value) || 0), 0);
}
function lifeLinkDamage(effect3) {
  if (effect3.level >= 9) {
    return 15;
  } else if (effect3.level >= 6) {
    return 10;
  } else if (effect3.level >= 3) {
    return 5;
  }
  return 3;
}
__name(lifeLinkDamage, "lifeLinkDamage");
var LifeLinkMessageHook = class {
  static {
    __name(this, "LifeLinkMessageHook");
  }
  async listen(message) {
    if (!isActiveGM() || !message.actor) {
      return;
    }
    if (!(message?.flags?.pf2e?.appliedDamage && !message.flags.pf2e.appliedDamage.isHealing)) {
      return;
    }
    const lifeLink = message.actor.itemTypes.effect.find((e10) => e10.slug === "effect-life-link");
    const shareLife = message.actor.itemTypes.effect.find((e10) => e10.slug === "effect-share-life");
    if (lifeLink && shareLife && lifeLink.origin && shareLife.origin && lifeLink.origin.uuid !== message.actor.uuid && shareLife.origin.uuid !== message.actor.uuid && lifeLink.origin.uuid === shareLife.origin.uuid) {
      const lifeLinkDecreaseDamage = Math.min(hpLostFromMessage(message), lifeLinkDamage(lifeLink));
      const shareLifeDecreaseDamage = Math.round((hpLostFromMessage(message)) / 2);
      const decreaseDamage = Math.min(hpLostFromMessage(message), lifeLinkDecreaseDamage + shareLifeDecreaseDamage);
      ChatMessage.create({
        flags: {
          [moduleName]: {
            hpTransfer: {
              target: message.actor.uuid,
              source: lifeLink.origin.uuid,
              value: decreaseDamage
            }
          }
        },
        content: `<strong>Damage Transfer</strong><br>
                <a class="content-link life-link">
                    <i class="fa-solid fa-heart-pulse"></i>
                    Life Link ${decreaseDamage} HP to ${popupEscape(message.actor.name)}
                </a>
            `,
        whisper: ChatMessage.getWhisperRecipients("GM").map((u) => u.id),
        speaker: ChatMessage.getSpeaker(message.actor.uuid)
      });
      return;
    }
    if (lifeLink && lifeLink.origin && lifeLink.origin.uuid !== message.actor.uuid) {
      const decreaseDamage = Math.min(hpLostFromMessage(message), lifeLinkDamage(lifeLink));
      ChatMessage.create({
        flags: {
          [moduleName]: {
            hpTransfer: {
              target: message.actor.uuid,
              source: lifeLink.origin.uuid,
              value: decreaseDamage
            }
          }
        },
        content: `<strong>Damage Transfer</strong><br>
                <a class="content-link life-link">
                    <i class="fa-solid fa-heart-pulse"></i>
                    Life Link ${decreaseDamage} HP to ${popupEscape(message.actor.name)}
                </a>
            `,
        whisper: ChatMessage.getWhisperRecipients("GM").map((u) => u.id),
        speaker: ChatMessage.getSpeaker(message.actor.uuid)
      });
    }
    if (shareLife && shareLife.origin && shareLife.origin.uuid !== message.actor.uuid) {
      const decreaseDamage = Math.round((hpLostFromMessage(message)) / 2);
      ChatMessage.create({
        flags: {
          [moduleName]: {
            hpTransfer: {
              target: message.actor.uuid,
              source: shareLife.origin.uuid,
              value: decreaseDamage
            }
          }
        },
        content: `<strong>Damage Transfer</strong><br>
                <a class="content-link life-link">
                    <i class="fa-solid fa-heart-pulse"></i>
                    Life Link ${decreaseDamage} HP to ${popupEscape(message.actor.name)}
                </a>
            `,
        whisper: ChatMessage.getWhisperRecipients("GM").map((u) => u.id),
        speaker: ChatMessage.getSpeaker(message.actor.uuid)
      });
    }
  }
};

// .build/rules/src/hooks/highlight.ts
function ordinalString(value) {
  const pluralRules = new Intl.PluralRules(game.i18n.lang, { type: "ordinal" });
  const suffix = game.i18n.localize(`PF2E.OrdinalSuffixes.${pluralRules.select(value)}`);
  return game.i18n.format("PF2E.OrdinalNumber", { value, suffix });
}
__name(ordinalString, "ordinalString");
var HighlightHeightenedSpellsHook = class {
  static {
    __name(this, "HighlightHeightenedSpellsHook");
  }
  listen(message) {
    if (!getSetting("highlightSpells") || !message.item || !message.item.isOfType("spell")) {
      return;
    }
    const heightening = Object.keys(message.item.system?.heightening?.levels || {});
    if (heightening.length === 0) {
      return;
    }
    const heighteningLevel = heightening.map((a2) => Number(a2)).findLast((lvl) => lvl <= message.item.level);
    if (!heighteningLevel) {
      return;
    }
    const ord = ordinalString(heighteningLevel);
    const regExp = new RegExp(`<p><strong>Heightened \\(${ord}\\)</strong>(.*?)</p>`);
    message.updateSource({
      content: message.content.replace(regExp, `<p style="color: blue"><strong>Heightened (${ord})</strong>$1</p>`)
    });
  }
};
var DelayConsequencesHook = class {
  static {
    __name(this, "DelayConsequencesHook");
  }
  listen(message) {
    if (message.isDamageRoll) {
      if (message.target?.actor) {
        let effect3 = message.target.actor.itemTypes.effect.find((e10) => e10.slug === "effect-delay-consequences");
        if (effect3 && !effect3.getFlag(moduleName, "delayDamage")) {
          updateItem(effect3, {
            flags: {
              [moduleName]: {
                delayDamage: message.toObject()
              }
            }
          });
          ui.notifications.info("Damage was delayed");
          return false;
        }
      }
      return;
    }
    if (message?.item?.sourceId === "Compendium.pf2e.spells-srd.Item.3wmX7htzOXiHLdAn") {
      let target = game.user.targets.first()?.actor;
      let actor = message.actor;
      if (target && actor) {
        let eff = foundry.utils.deepClone(EMPTY_EFFECT);
        eff._id = foundry.utils.randomID();
        eff.name = `Effect: Delay Consequences`;
        eff.system.slug = "effect-delay-consequences";
        eff.system.duration = {
          "expiry": "turn-end",
          "sustained": true,
          "unit": "rounds",
          "value": 1
        };
        eff.system.context = foundry.utils.mergeObject(eff.system.context ?? {}, {
          origin: {
            actor: actor.uuid,
            item: message.item.uuid
          }
        });
        addItemToActor(target, eff);
      }
    }
  }
};

// .build/rules/src/hooks/token.ts
var DrawRefreshTokenHook = class {
  static {
    __name(this, "DrawRefreshTokenHook");
  }
  async listen(token, flags) {
    await refreshPosition(token, flags);
    await refreshPositionOwner(token, flags);
    await refreshEffects(token, flags);
  }
};

// .build/rules/src/hooks/renderMessage.ts
var PingRenderMessageHook = class {
  static {
    __name(this, "PingRenderMessageHook");
  }
  listen(message, html) {
    if (!getSetting("pingMessage") || !message.token) {
      return;
    }
    html.querySelector(".message-metadata .message-delete")?.before(foundry.utils.parseHTML(`<a aria-label="Ping" class="message-ping" data-token=${message.token.uuid}><i class="fa-solid fa-fw fa-signal-stream ping"></i></a>`));
    clickPing(html.querySelector(".message-metadata .message-ping"));
  }
};
var LifeLinkRenderMessageHook = class {
  static {
    __name(this, "LifeLinkRenderMessageHook");
  }
  listen(message, html) {
    html.querySelector("a.life-link")?.addEventListener("click", async (event2) => {
      const data = message.getFlag(moduleName, "hpTransfer");
      if (!data) {
        return;
      }
      const source2 = await fromUuid(data.source);
      const target = await fromUuid(data.target);
      if (!source2 || !target) {
        ui.notifications.warn("Life Link: the source or target no longer exists.");
        return;
      }
      if (message.getFlag(moduleName, "hpTransferDone")) return;
      await message.setFlag(moduleName, "hpTransferDone", true);
      const hp = (a) => a.system.attributes.hp;
      await source2.update({ "system.attributes.hp.value": Math.max(0, hp(source2).value - data.value) });
      await target.update({ "system.attributes.hp.value": Math.min(hp(target).max, hp(target).value + data.value) });
      const content = html.querySelector(".message-content");
      content?.querySelector("a.life-link")?.remove();
      content?.append(foundry.utils.parseHTML(`
            <span class="life-link-undo-data">
                ${data.value} HP transferred from ${popupEscape(source2.name)} to ${popupEscape(target.name)}
                <i class="fa-solid fa-rotate-left life-link-undo"></i>
            </span>
        `));
      await message.update({
        content: content.innerHTML
      });
    });
    html.querySelector(".life-link-undo")?.addEventListener("click", async (event2) => {
      const data = message.getFlag(moduleName, "hpTransfer");
      if (!data) {
        return;
      }
      const source2 = await fromUuid(data.source);
      const target = await fromUuid(data.target);
      if (!source2 || !target) {
        ui.notifications.warn("Life Link: the source or target no longer exists.");
        return;
      }
      await message.unsetFlag(moduleName, "hpTransferDone");
      const hp = (a) => a.system.attributes.hp;
      await source2.update({ "system.attributes.hp.value": Math.min(hp(source2).max, hp(source2).value + data.value) });
      await target.update({ "system.attributes.hp.value": Math.max(0, hp(target).value - data.value) });
      const content = html.querySelector(".message-content");
      content?.querySelector(".life-link-undo-data")?.remove();
      let text = data?.baseText || `Life Link ${data.value} HP to ${popupEscape(target.name)}`;
      content?.append(foundry.utils.parseHTML(`
            <a class="content-link life-link" style="white-space: normal;">
                <i class="fa-solid fa-heart-pulse"></i>
                ${text}
            </a>
        `));
      await message.update({
        content: content.innerHTML
      });
    });
  }
};
var SustainRenderMessageHook = class {
  static {
    __name(this, "SustainRenderMessageHook");
  }
  listen(message, html) {
    html.querySelectorAll(".sustain-spell-item").forEach((el) => el.addEventListener("click", async (event2) => {
      const item2 = $(event2.currentTarget);
      const ownerId = item2.parent().parent().data().ownerId;
      const itemId = item2.parent().parent().data().itemId;
      item2.parent().append(" was sustained");
      item2.parent().find(".dismiss-spell-item").remove();
      item2.parent().find(".sustain-spell-item").remove();
      if (ownerId) {
        const owner = await fromUuid(ownerId);
        if (owner) {
          await owner.itemTypes.action.find((a2) => a2.slug === "sustain-a-spell")?.toMessage();
        }
      }
      if (itemId) {
        const item3 = await fromUuid(itemId);
        if (item3 && item3.flags?.[moduleName]?.["sustained-damage"]) {
          const spell2 = await fromUuid(item3.flags?.[moduleName]?.["sustained-damage"]?.spell);
          const castRank = item3.flags?.[moduleName]?.["sustained-damage"]?.castRank ?? 0;
          const outcome = item3.flags?.[moduleName]?.["sustained-damage"]?.outcome;
          if (spell2 && castRank && outcome) {
            let PD = function(cm) {
              if (cm.user.id === game.userId && cm.isDamageRoll) {
                const keys = Object.keys(cm.flags?.["pf2e-target-helper"]?.["targets"] ?? {});
                for (const k of keys) {
                  cm.updateSource({
                    [`flags.pf2e-target-helper.targets.${k}.outcome`]: outcome
                  });
                }
              }
            };
            __name(PD, "PD");
            const target = item3?.actor?.combatant?.token;
            if (target) {
              target.object.setTarget(true, { releaseOthers: true });
            }
            let id = Hooks.on("preCreateChatMessage", PD);
            const variant = spell2.loadVariant({ castRank }) ?? spell2;
            await variant.rollDamage({ target: castRankElement(castRank) });
            Hooks.off("preCreateChatMessage", id);
            if (target) {
              target.object.setTarget(false);
            }
          }
        }
      }
      updateMessageContent(message, html.querySelector(".spell-message")?.outerHTML || "");
    }));
    html.querySelectorAll(".dismiss-spell-item").forEach((el) => el.addEventListener("click", async (event2) => {
      const item2 = $(event2.currentTarget);
      let li = item2.closest("li");
      const itemId = li.data().itemId;
      item2.closest(".spell-message-item-sub").append(" was dismissed");
      li.find(".dismiss-spell-item").remove();
      li.find(".sustain-spell-item").remove();
      if (itemId) {
        deleteItem(await fromUuid(itemId));
      }
      updateMessageContent(message, html.querySelector(".spell-message")?.outerHTML || "");
    }));
  }
};
function castRankElement(castRank) {
  const target = document.createElement("div");
  target.dataset.castRank = castRank.toString();
  target.closest = () => {
    return { dataset: { castRank } };
  };
  return target;
}
__name(castRankElement, "castRankElement");
var MinMaxDamageRenderMessageHook = class {
  static {
    __name(this, "MinMaxDamageRenderMessageHook");
  }
  listen(message, html) {
    if (!getSetting("minMaxDamage") || triggerType(message) !== "damage-roll" || !isActiveGM()) {
      return;
    }
    html.querySelector(".tags.modifiers")?.before(foundry.utils.parseHTML(`
        <div style="display: flex;">
            <button class="fa-solid fa-arrow-down roll-min-damage" data-tooltip="Update to min damage"></button>    
            <button class="fa-solid fa-arrow-up roll-max-damage" data-tooltip="Update to max damage"></button>    
        </div>    
    `));
    html.querySelector(".roll-min-damage")?.addEventListener("click", async (_event) => {
      setNewDamage(message, false);
    });
    html.querySelector(".roll-max-damage")?.addEventListener("click", async (_event) => {
      setNewDamage(message, true);
    });
  }
};
var HideRollMessageHook = class {
  static {
    __name(this, "HideRollMessageHook");
  }
  listen(message, html) {
    if (!getSetting("hidePrivateGMRolls") && !getSetting("hidePrivatePlayerRolls")) {
      return;
    }
    if ((game.user.isGM || !message.author?.isGM) && !getSetting("hidePrivatePlayerRolls")) {
      return;
    }
    if (!message.whisper.length || message.whisper.includes(game.user.id)) {
      return;
    }
    if (getSetting("hidePrivatePlayerRolls") && message.isOwner) {
      return;
    }
    message.sound = null;
    html.classList.add("roll-hidden");
    html.style.display = "none";
  }
};
function clickPing(html) {
  html?.addEventListener("click", async (e10) => {
    e10.stopPropagation();
    if (!canvas.ready) return;
    const obj = await fromUuid($(event.currentTarget).data().token);
    canvas.ping(obj.center);
  });
}
__name(clickPing, "clickPing");
async function setNewDamage(message, isMax) {
  const roll = message.rolls[0];
  for (const instance of roll.instances) {
    instance._evaluated = false;
    for (const die of instance.dice) {
      die._evaluated = false;
      die.results.map((a2) => {
        a2.result = isMax ? die._faces : 1;
      });
      await die.evaluate();
    }
    await instance.evaluate();
  }
  for (const t7 of roll.terms) {
    t7.results = t7.rolls.map((a2) => {
      return { active: true, result: a2.total };
    });
  }
  roll._evaluated = false;
  await roll.resetFormula();
  await roll.evaluate();
  await message.update({
    "rolls": [roll],
    content: `${roll.total}`
  });
  ui.notifications.info("Message damage updated successfully.");
}
__name(setNewDamage, "setNewDamage");

// .build/rules/src/hooks/thaum.ts
var ThaumaturgeHook = class {
  static {
    __name(this, "ThaumaturgeHook");
  }
  listen(message) {
    if (!getSetting("useAutomationThaumaturge") || externalActive("pf2e-thaum-vuln")) {
      return;
    }
    messageIntensifyVulnerability(message);
    messageBellIntensify(message);
    messageDrinkFromTheChalice(message);
    messageChaliceIntensify(message);
    messageRegaliaIntensify(message);
  }
};
async function messageIntensifyVulnerability(message) {
  if (message?.item?.sourceId !== "Compendium.pf2e.actionspf2e.Item.HAmGozJwLAal5v82") {
    return;
  }
  const thaumFlags = Object.keys(message.actor?.flags?.["pf2e-thaum-vuln"]?.["selectedImplements"] ?? {});
  if (!thaumFlags.length) {
  } else if (thaumFlags.length === 1) {
    await intensifyVulnerability(message, thaumFlags[0]);
  } else {
    let options2 = "";
    for (const value of thaumFlags) {
      options2 += `<option value=${value}>${value.titleCase()}</option>`;
    }
    const { iii } = (await foundry.applications.api.DialogV2.wait({
      window: { title: "Choose Implement" },
      content: `<select id="map">${options2}</select><hr>`,
      rejectClose: false,
      buttons: [{ action: "ok", label: "Select", icon: "<i class='fa-solid fa-hand-fist'></i>", default: true, callback: /* @__PURE__ */ __name((_event, _button, dialog) => {
            return { iii: dialog.element.querySelector("#map").value };
          }, "callback") }, { action: "cancel", label: "Cancel", icon: "<i class='fa-solid fa-ban'></i>" }]
    })) ?? {};
    if (!iii) {
      return;
    }
    await intensifyVulnerability(message, iii);
  }
}
__name(messageIntensifyVulnerability, "messageIntensifyVulnerability");
async function intensifyVulnerability(message, implementation) {
  const objs = [];
  if (implementation === "amulet") {
    let obj = await fromUuid("Compendium.pf2e-thaum-vuln.thaumaturge-effects.Item.icPIf1hOBOVmWtL1");
    obj = obj?.toObject();
    if (obj) {
      obj.flags = foundry.utils.mergeObject(obj.flags ?? {}, { core: { sourceId: "Compendium.pf2e-thaum-vuln.thaumaturge-effects.Item.icPIf1hOBOVmWtL1" } });
      obj.system.rules[0].predicate = [
        "origin:effect:primary-ev-target-" + game.pf2e.system.sluggify(message.actor.name)
      ];
      obj.system.rules[1].predicate = [
        "origin:effect:primary-ev-target-" + game.pf2e.system.sluggify(message.actor.name)
      ];
      objs.push(obj);
    }
  } else if (implementation === "bell") {
    let obj = await fromUuid(effectUUID("XBve00uwPI0FK4QP"));
    obj = obj?.toObject();
    if (obj) {
      obj.flags = foundry.utils.mergeObject(obj.flags ?? {}, { core: { sourceId: effectUUID("XBve00uwPI0FK4QP") } });
      objs.push(obj);
    }
  } else if (implementation === "chalice") {
    let obj = await fromUuid(effectUUID("TgG0ksbrYUiBNfyf"));
    obj = obj?.toObject();
    if (obj) {
      obj.flags = foundry.utils.mergeObject(obj.flags ?? {}, { core: { sourceId: effectUUID("TgG0ksbrYUiBNfyf") } });
      objs.push(obj);
    }
  } else if (implementation === "lantern") {
    let obj = await fromUuid("Compendium.pf2e-thaum-vuln.thaumaturge-effects.Item.atECc1SuDgUqNakg");
    obj = obj?.toObject();
    if (obj) {
      obj.flags = foundry.utils.mergeObject(obj.flags ?? {}, { core: { sourceId: "Compendium.pf2e-thaum-vuln.thaumaturge-effects.Item.atECc1SuDgUqNakg" } });
      objs.push(obj);
    }
    let aura2 = await fromUuid(effectUUID("hA2y0arJg3ztQnF6"));
    aura2 = aura2?.toObject();
    if (aura2) {
      aura2.flags = foundry.utils.mergeObject(aura2.flags ?? {}, { core: { sourceId: effectUUID("hA2y0arJg3ztQnF6") } });
      aura2.system.rules[0].effects[0].predicate.push("target:effect:primary-ev-target-" + game.pf2e.system.sluggify(message.actor.name));
      objs.push(aura2);
    }
  } else if (implementation === "mirror") {
    let tEff = await fromUuid(effectUUID("YdwwACq7ODGs6DdA"));
    tEff = tEff?.toObject();
    if (tEff) {
      tEff.system.rules[0].predicate.push(`target:signature:${message.actor.signature}`);
      tEff.system.rules[1].predicate.push(`target:signature:${message.actor.signature}`);
      tEff.system.context = foundry.utils.mergeObject(tEff.system.context ?? {}, {
        "origin": {
          "actor": message.actor.uuid,
          "item": message.item?.uuid,
          "token": message.token?.uuid
        },
        "roll": null,
        "target": null
      });
      message.token.scene.tokens.filter((t7) => t7.actor && t7.actor.itemTypes.effect.find((e10) => e10.slug === `effect-primary-ev-target-${game.pf2e.system.sluggify(message.actor.name)}`)).map((t7) => t7.actor).forEach((a2) => {
        addItemToActor(a2, tEff);
      });
    }
  } else if (implementation === "regalia") {
    let obj = await fromUuid("Compendium.pf2e-thaum-vuln.thaumaturge-effects.Item.qHe8lT8ROOKwFNkg");
    obj = obj?.toObject();
    if (obj) {
      obj.flags = foundry.utils.mergeObject(obj.flags ?? {}, { core: { sourceId: "Compendium.pf2e-thaum-vuln.thaumaturge-effects.Item.qHe8lT8ROOKwFNkg" } });
      objs.push(obj);
    }
  }
  if (objs.length) {
    addItemsToActor(message.actor, objs);
  }
}
__name(intensifyVulnerability, "intensifyVulnerability");
async function messageBellIntensify(message) {
  const rollOptions = await getRollOptions(message, message.item);
  if (!rollOptions.has("mType:attack-roll")) {
    return;
  }
  if (rollOptions.has("outcome:failure") || rollOptions.has("outcome:criticalFailure")) {
    return;
  }
  if (!rollOptions.has("self:effect:bell-intensify-vulnerability-activation")) {
    return;
  }
  if (!rollOptions.has(`target:effect:primary-ev-target-${game.pf2e.system.sluggify(message.actor.name)}`)) {
    return;
  }
  let obj = await fromUuid(effectUUID("vB7dCJfH7H1abldb"));
  obj = obj?.toObject();
  if (!obj) {
    return;
  }
  obj.flags = foundry.utils.mergeObject(obj.flags ?? {}, { core: { sourceId: effectUUID("vB7dCJfH7H1abldb") } });
  if (message.flags.pf2e?.context?.outcome === "criticalSuccess") {
    obj.system.rules[0].value = -3;
  }
  addItemToActor(message.target?.actor, obj);
}
__name(messageBellIntensify, "messageBellIntensify");
async function messageDrinkFromTheChalice(message) {
  if (message.item?.slug !== "drink-from-the-chalice") {
    return;
  }
  const { iii } = (await foundry.applications.api.DialogV2.wait({
    window: { title: "Choose type of drink" },
    content: `<select id="map"><option value=0>Sip</option><option value=1>Drain</option></select><hr>`,
    rejectClose: false,
    buttons: [{ action: "ok", label: "Select", icon: "<i class='fa-solid fa-hand-fist'></i>", default: true, callback: /* @__PURE__ */ __name((_event, _button, dialog) => {
          return { iii: parseInt(dialog.element.querySelector("#map").value) };
        }, "callback") }, { action: "cancel", label: "Cancel", icon: "<i class='fa-solid fa-ban'></i>" }]
  })) ?? {};
  if (iii === void 0 || iii === null) {
    return;
  }
  const target = game.user.targets.first() ? game.user.targets.first() : message.token.object;
  if (iii === 0) {
    let uuid4 = "Compendium.pf2e.feat-effects.Item.gjxSQgN3MopLxM35";
    let obj = await fromUuid(uuid4);
    obj = obj?.toObject();
    if (!obj) {
      return;
    }
    if (obj._stats) {
      obj._stats.compendiumSource = uuid4;
    }
    obj.flags = foundry.utils.mergeObject(obj.flags ?? {}, { core: { sourceId: uuid4 } });
    addItemToActor(target.actor, obj);
  } else if (iii === 1) {
    target.setTarget(true, { releaseOthers: true });
    const value = 3 * message.actor.level + (message.actor?.itemTypes?.effect?.find((e10) => e10.slug === "effect-chalice-intensify-vulnerability") ? message.actor.level : 0);
    const roll = new GlobalNamespace.DamageRoll(`${value}[healing]`);
    await roll.evaluate();
    await ChatMessage.create({
      flags: {
        [moduleName]: {}
      },
      flavor: "3 Hit Points for each level",
      content: String(value),
      rolls: [roll],
      style: CONST.CHAT_MESSAGE_STYLES.OTHER
    });
    target.setTarget(false);
  }
}
__name(messageDrinkFromTheChalice, "messageDrinkFromTheChalice");
async function messageChaliceIntensify(message) {
  const rollOptions = await getRollOptions(message, message.item);
  if (!rollOptions.has("mType:attack-roll")) {
    return;
  }
  if (rollOptions.has("outcome:failure") || rollOptions.has("outcome:criticalFailure")) {
    return;
  }
  if (!rollOptions.has("self:effect:chalice-intensify-vulnerability-activation")) {
    return;
  }
  if (!rollOptions.has(`target:effect:primary-ev-target-${game.pf2e.system.sluggify(message.actor.name)}`)) {
    return;
  }
  if (rollOptions.has("self:effect:chalice-intensify-vulnerability")) {
    return;
  }
  let obj = await fromUuid(effectUUID("IxQH4PQwhbylr5VW"));
  obj = obj?.toObject();
  if (!obj) {
    return;
  }
  obj.flags = foundry.utils.mergeObject(obj.flags ?? {}, { core: { sourceId: effectUUID("IxQH4PQwhbylr5VW") } });
  addItemToActor(message.actor, obj);
}
__name(messageChaliceIntensify, "messageChaliceIntensify");
async function messageRegaliaIntensify(message) {
  const rollOptions = await getRollOptions(message, message.item);
  if (!rollOptions.has("mType:attack-roll")) {
    return;
  }
  if (rollOptions.has("outcome:failure") || rollOptions.has("outcome:criticalFailure")) {
    return;
  }
  if (!rollOptions.has("self:effect:regalia-intensify-vulnerability") && !rollOptions.has("self:effect:intensify-vulnerability-regalia")) {
    return;
  }
  if (rollOptions.has("target:mark:personal-antithesis") || rollOptions.has("target:mark:mortal-weakness") || rollOptions.has("target:mark:breached-defenses") || rollOptions.has("target:mark:exploit-vulnerability")) {
    const allies = message.token.scene.tokens.filter((t7) => t7.actor && t7.actor.isAllyOf(message.actor)).filter((t7) => !CONFIG.Canvas.polygonBackends["sight"].testCollision(message.token.center, t7.center, {
      type: "sight",
      mode: "any"
    })).map((t7) => t7.actor);
    const options2 = allies.map((a2) => `<option value="${popupEscape(a2.uuid)}">${popupEscape(a2.name)}</option>`).join("");
    const { actorId } = (await foundry.applications.api.DialogV2.wait({
      title: "Choose ally",
      content: `<select id="map">${options2}</select><hr>`,
      buttons: [
        {
          default: true,
          action: "ok",
          label: "Select",
          icon: "<i class='fa-solid fa-hand-fist'></i>",
          callback: /* @__PURE__ */ __name((event2, button, form) => {
            return { actorId: form.element.querySelector("#map").value };
          }, "callback")
        },
        {
          action: "cancel",
          label: "Cancel",
          icon: "<i class='fa-solid fa-ban'></i>"
        }
      ]
    })) ?? {};
    if (actorId === void 0 || actorId === null) {
      return;
    }
    const sourceId = message.flags.pf2e?.context?.outcome === "criticalSuccess" ? "Compendium.pf2e-thaum-vuln.thaumaturge-effects.Item.CGANYKdu4lVXj0nk" : "Compendium.pf2e-thaum-vuln.thaumaturge-effects.Item.gEfHdas8he98C9rR";
    let obj = await fromUuid(sourceId);
    obj = obj?.toObject();
    if (obj) {
      obj.flags = foundry.utils.mergeObject(obj.flags ?? {}, { core: { sourceId } });
      obj.system.context = foundry.utils.mergeObject(obj.system.context ?? {}, {
        "origin": {
          "actor": message.actor.uuid,
          "item": message.item?.uuid,
          "token": message.token?.uuid
        },
        "roll": null,
        "target": null
      });
      addItemToActor(await fromUuid(actorId), obj);
    }
  }
}
__name(messageRegaliaIntensify, "messageRegaliaIntensify");

// .build/rules/src/hooks/app.ts
var ConditionDC = class {
  static {
    __name(this, "ConditionDC");
  }
  listen(app, _html, data) {
    if (!getSetting("conditionDC") || !isActiveGM() || !data.conditions) {
      return;
    }
    let html = $(_html);
    data.conditions.map((d) => d.effect).filter((a2) => a2.flags[moduleName]?.dc).forEach((c) => {
      const byId = html.find(`[data-item-id="${c.id}"]`);
      if (byId.find(".icon").find(".value-dc").length === 0) {
        byId.find(".icon").append(
          `<div class="value-dc"><div class="value"><strong style="display: inline;">DC: ${c.getFlag(moduleName, "dc") ?? ""}</strong></div></div>`
        );
      }
    });
  }
};
var RollApplication = class {
  static {
    __name(this, "RollApplication");
  }
  listen(app, _html, data) {
    if (app.id !== "effects-panel") {
      return;
    }
    if (!data.actor || !data?.actor?.isOfType("character")) {
      return;
    }
    if (data.effects.length === 0) {
      return;
    }
    let html = $(_html);
    const activities = data.effects.filter(
      (a2) => a2.effect?.getFlag(moduleName, "roll") || ["action-effect-investigate"].includes(a2.effect?.slug)
    ).map((a2) => a2.effect);
    activities.forEach((search) => {
      const byId = html.find(`[data-item-id="${search.id}"]`);
      byId.attr("data-badge-type", "formula");
      if (game.user.isGM) {
        if (byId.find(".icon").find(".value-wrapper").length === 0) {
          byId.find(".icon").append(
            `<div class="value-wrapper"><div class="value"><strong style="display: inline;">${search.getFlag(moduleName, "roll") ?? ""}</strong></div></div>`
          );
        }
      }
      if (search.slug === "action-effect-avoid-notice") {
        byId.find(".icon").click(async (event2) => {
          stealthRoll(data.actor, search);
        });
      } else if (search.slug === "action-effect-search") {
        byId.find(".icon").click(async (event2) => {
          searchRoll(data.actor, search);
        });
      } else if (search.slug === "action-effect-investigate") {
        byId.find(".icon").click(async (event2) => {
          investigateRoll(data.actor, search);
        });
      }
    });
  }
};

// .build/rules/src/hooks/stealth.ts
var AvoidNoticeRollPreCreateItemHook = class {
  static {
    __name(this, "AvoidNoticeRollPreCreateItemHook");
  }
  listen(item2, data, userId) {
    if (game.userId !== userId) {
      return;
    }
    const actor = item2.actor;
    if (actor && getSetting("avoidNoticeRoll") && actor?.isOfType("character")) {
      if (item2.system.slug === "action-effect-avoid-notice") {
        stealthRoll(actor, item2);
      } else if (item2.system.slug === "action-effect-search") {
        searchRoll(actor, item2);
      } else if (item2.system.slug === "action-effect-investigate") {
        investigateRoll(actor, item2);
      }
    }
  }
};
var AvoidNoticeRollPreCreateCombatantHook = class {
  static {
    __name(this, "AvoidNoticeRollPreCreateCombatantHook");
  }
  listen(combatant) {
    const roll = combatant.actor?.itemTypes.effect.find((a2) => a2.slug === "action-effect-avoid-notice")?.getFlag(moduleName, "roll");
    if (roll) {
      combatant.actor.update({ "system.initiative.statistic": "stealth" });
    }
    const defend = getEffectBySourceId(combatant.actor, GlobalNamespace.ACTIVITY_EXPLORATION_EFFECTS["defend"]);
    if (defend) {
      game.pf2e.actions.raiseAShield({ actors: [combatant.actor] });
      ChatMessage.create({
        flags: {
          [moduleName]: {}
        },
        user: game.user.id,
        content: `${combatant.name} gain the benefits of @UUID[Compendium.pf2e.actionspf2e.Item.xjGwis0uaC2305pm]{Raising a Shield} before first turn begins.`,
        style: CONST.CHAT_MESSAGE_STYLES.OTHER
      });
      defend.delete();
    }
  }
};
var AvoidNoticeRollCreateCombatantHook = class {
  static {
    __name(this, "AvoidNoticeRollCreateCombatantHook");
  }
  async listen(combatant) {
    if (!getSetting("stealthRollInitiative")) {
      return;
    }
    if (!combatant.hasPlayerOwner) {
      return;
    }
    if (!combatant.players.includes(game.user) && !(isActiveGM() && combatant.players.every((a2) => !a2.active))) {
      return;
    }
    const buttons = {
      normal: {
        label: "Roll Initiative as Normal"
      },
      stealth: {
        label: "Roll Initiative using Stealth"
      },
      "cover-standard": {
        label: "Roll Initiative using Stealth with Standard Cover"
      },
      "cover-greater": {
        label: "Roll Initiative using Stealth with Greater Cover"
      }
    };
    const rolls = lastMessages(100).filter((m) => m.actor?.uuid === combatant?.actor?.uuid).filter((m) => {
      return triggerType(m) === "skill-check" && (hasDomain(m, "stealth") || hasOption(m, "action:hide") || hasOption(m, "action:sneak"));
    });
    const lastRolls = rolls.slice(-3).filter((l) => Math.abs(Date.now() - l.timestamp) / 1e3 / 60 < 60);
    for (let i2 = 1; i2 < 4; i2++) {
      const r2 = lastRolls.pop();
      if (!r2) break;
      const label = hasOption(r2, "action:hide") ? "Hide" : hasOption(r2, "action:sneak") ? "Sneak" : "Stealth Check";
      buttons[`roll${i2}`] = {
        label: `${label}: ${r2.rolls[0].total} (${foundry.utils.timeSince(r2.timestamp)})`,
        callback: /* @__PURE__ */ __name(() => {
          return { val: r2.rolls[0].total, label };
        }, "callback")
      };
    }
    const choice = await foundry.applications.api.DialogV2.wait({
      window: { title: `Stealth's Initiative - ${combatant.actor.name}` },
      position: { width: 450 },
      content: "",
      rejectClose: false,
      buttons: Object.entries(buttons).map(([action, b]) => ({ action, label: b.label, ...b.callback ? { callback: /* @__PURE__ */ __name(() => b.callback(), "callback") } : {} }))
    });
    if (!choice) return;
    if (choice === "stealth" || choice === "cover-standard" || choice === "cover-greater") {
      await combatant.actor.update({ "system.initiative.statistic": "stealth" });
      const rollParams = eventToRollParams(event, { type: "check" });
      if (choice === "cover-standard" || choice === "cover-greater") {
        rollParams.modifiers = [
          new game.pf2e.Modifier({
            label: "Cover - " + (choice === "cover-standard" ? "Standard" : "Greater"),
            modifier: choice === "cover-standard" ? 2 : 4,
            type: "circumstance",
            slug: choice
          })
        ];
      }
      combatant.actor.initiative.roll(rollParams);
    } else if (choice === "normal") {
      await combatant.actor.update({ "system.initiative.statistic": "perception" });
      combatant.actor.initiative.roll(eventToRollParams(event, { type: "check" }));
    } else if (Number.isNumeric(choice.val)) {
      setTimeout(async () => {
        await combatant.update({ initiative: choice.val, "flags.pf2e.initiativeStatistic": "stealth" });
        createMessageInitiative(combatant.name, choice.val, choice.label);
      }, 300);
    }
  }
};
function createMessageInitiative(name, roll, reason) {
  ChatMessage.create({
    flags: {
      [moduleName]: {}
    },
    user: game.user.id,
    content: `${name} used Stealth (${roll}) for Initiative because ${reason}`,
    style: CONST.CHAT_MESSAGE_STYLES.OTHER
  });
}
__name(createMessageInitiative, "createMessageInitiative");

// .build/rules/src/hooks/flat.ts
var FlatHook = class {
  static {
    __name(this, "FlatHook");
  }
  listen(message, data, options2, userId) {
    if (getSetting("flatCheck") === "no") {
      return;
    }
    flatPreCreateChatMessage(message, data, options2, userId);
  }
};
function isSpellCard(message) {
  return triggerType(message) === "spell-cast";
}
__name(isSpellCard, "isSpellCard");
var correctTypes = ["postInfo", "spell-cast", "damage-taken"];
function flatPreCreateChatMessage(message, data, options2, userId) {
  if (!message.actor || !correctTypes.includes(triggerType(message))) {
    return;
  }
  const user = game.users.get(userId);
  if (isSpellCard(message)) {
    const stupefied = message.actor.getCondition("stupefied");
    if (stupefied) {
      const roll = rollD20();
      const dcValue = 5 + stupefied.value;
      flatMessage(message, roll, game.i18n.localize("PF2E.ConditionTypeStupefied"), dcValue, user);
      if (roll.total < dcValue) {
        skipMessageHandling(message);
      }
      return;
    }
  } else if (message?.flags?.pf2e?.appliedDamage?.uuid && !message?.flags?.pf2e?.appliedDamage?.isReverted && !message?.flags?.pf2e?.appliedDamage?.isHealing) {
    if (!message?.item || message?.item?.isOfType("melee", "ranged", "weapon", "spell")) {
      const confused = message.actor.getCondition("confused");
      if (confused) {
        const roll = rollD20();
        const dcValue = 11;
        flatMessage(message, roll, game.i18n.localize("PF2E.ConditionTypeConfused"), dcValue, user);
        if (roll.total >= dcValue) {
          confused.delete();
        }
      }
      return;
    }
  }
  const deafened = message.actor.getCondition("deafened");
  const grabbed = message.actor.getCondition("grabbed");
  if (deafened && (message.item?.traits?.has("auditory") || isSpellCard(message) && getSetting("allSpellsAuditory") && !message.item?.traits?.has("subtle"))) {
    const roll = rollD20();
    const dcValue = 5;
    flatMessage(message, roll, game.i18n.localize("PF2E.ConditionTypeDeafened"), dcValue, user);
    if (roll.total < dcValue && isSpellCard(message)) {
      skipMessageHandling(message);
    }
  } else if (grabbed && (message.item?.traits?.has("manipulate") || message.flavor?.includes('data-slug="manipulate"') || message.content?.includes('data-slug="manipulate"'))) {
    const roll = rollD20();
    const dcValue = 5;
    flatMessage(message, roll, game.i18n.localize("PF2E.ConditionTypeGrabbed"), dcValue, user);
    if (roll.total < dcValue && isSpellCard(message)) {
      skipMessageHandling(message);
    }
  } else if (hasOption(message, "concentrate") && message?.actor?.itemTypes?.effect?.find((a2) => a2.slug === "spell-effect-synesthesia")) {
    const roll = rollD20();
    const dcValue = 5;
    flatMessage(message, roll, "Synesthesia", dcValue, user);
    if (roll.total < dcValue && isSpellCard(message)) {
      skipMessageHandling(message);
    }
  }
}
__name(flatPreCreateChatMessage, "flatPreCreateChatMessage");
function randomInteger(min, max) {
  const rand = min + Math.random() * (max + 1 - min);
  return Math.floor(rand);
}
__name(randomInteger, "randomInteger");
function rollD20() {
  if (isV12()) {
    const roll = new GlobalNamespace.CheckRoll(`${randomInteger(1, 20)}`).evaluateSync();
    roll._formula = "1d20";
    return roll;
  }
  return new Roll("d20").evaluate({ async: false });
}
__name(rollD20, "rollD20");
function isV12() {
  return game.release.generation > 11;
}
__name(isV12, "isV12");
function flatMessage(message, roll, condition, dcValue, user, target = false, secret = false, isMultiple = false) {
  const isFail = roll.total < dcValue;
  if (isFail && !isMultiple) {
    message.updateSource({
      "flags.pf2e.flatCheck.result": "fail"
    });
  }
  // The check of a whispered action is whispered too, but whoever rolled may always see it.
  const whisper = secret ? ChatMessage.getWhisperRecipients("GM").map((u) => u.id) : message.whisper?.length ? [...new Set([...message.whisper, user?.id ?? game.user.id])] : null;
  const success = game.i18n.localize(`PF2E.Check.Result.Degree.Check.success`).toUpperCase();
  const failure = game.i18n.localize(`PF2E.Check.Result.Degree.Check.failure`).toUpperCase();
  ChatMessage.create(
    {
      flags: {
        [moduleName]: {}
      },
      whisper,
      blind: secret,
      rolls: [roll],
      content: `
                <div>
                    <b>${target ? "Target" : popupEscape(message.actor.name)}</b> is <b>${condition}</b></br>
                    Flat Check DC is <b>${dcValue}</b>.
                </div>
                <div class="dice-roll">
                    <div class="dice-result">
                        <h4 class="dice-total flat-check" style="color:black; background: ${isFail ? "red" : "green"}">${roll.total}</h4>
                        <h4 class="dice-total flat-check" style="color:${isFail ? "red" : "green"}">${isFail ? failure : success}</h4>
                    </div>
                </div>`,
      speaker: ChatMessage.getSpeaker({ token: message.token, actor: message.actor, user }),
      style: CONST.CHAT_MESSAGE_STYLES.OTHER
    },
    secret ? { messageMode: getRollMode() } : whisper ? {} : { messageMode: "public" }
  );
  return isFail;
}
__name(flatMessage, "flatMessage");
function skipMessageHandling(message) {
  const opts = message.flags.pf2e?.context?.options ?? [];
  opts.push("skip-handling-message");
  message.updateSource({
    flags: {
      pf2e: {
        context: {
          options: opts
        }
      }
    }
  });
}
__name(skipMessageHandling, "skipMessageHandling");
var FlatAllTargetsHook = class {
  static {
    __name(this, "FlatAllTargetsHook");
  }
  listen(message, data, options2, userId) {
    if (getSetting("flatCheck") !== "all") {
      return;
    }
    if (game.modules.get("pf2e-perception")?.active && game.settings.get("pf2e-perception", "flat-check") !== "none") {
      return;
    }
    flatAllTargetsPreCreateChatMessage(message, data, options2, userId);
  }
};
function flatAllTargetsPreCreateChatMessage(message, data, options2, userId) {
  if (message.actor?.isOfType("hazard")) {
    return;
  }
  const opts = message.flags.pf2e?.context?.options;
  const domains = message.flags.pf2e?.context?.domains;
  if (!opts || !domains) {
    return;
  }
  const targets2 = [];
  if (triggerType(message) === "attack-roll" || triggerType(message) === "skill-check" && hasOption(message, "attack")) {
    if (message.target && message.isCheckRoll) {
      targets2.push(message.target.actor);
    }
  } else if (triggerType(message) === "spell-cast") {
    if (message.item?.system?.target?.value && message.item?.system?.defense?.passive?.statistic !== "ac") {
      targets2.push(...game.user.targets.map((t7) => t7.actor));
    }
  }
  if (!targets2.length) {
    return;
  }
  const user = game.users.get(userId);
  const results = targets2.map((target) => {
    return checkActorTargetConditions(message, target, opts, domains, user);
  });
  if (results.length) {
    if (results.every((r2) => !!r2)) {
      message.updateSource({
        "flags.pf2e.flatCheck.result": "fail"
      });
    } else if (results.includes(true)) {
      message.updateSource({
        "flags.pf2e.flatCheck.result": "partial"
      });
    }
  }
}
__name(flatAllTargetsPreCreateChatMessage, "flatAllTargetsPreCreateChatMessage");
function checkActorTargetConditions(message, target, opts, domains, user, isMultiple = false) {
  const rollOptions = message.flags.pf2e?.context?.options || [];
  const blinded = rollOptions.includes("blinded") || rollOptions.includes("self:condition:blinded");
  const dazzled = rollOptions.includes("dazzled") || rollOptions.includes("self:condition:dazzled");
  const blindFight = rollOptions.includes("feat:blind-fight");
  const liminalFetchling = rollOptions.includes("heritage:liminal-fetchling");
  const whisperElf = rollOptions.includes("heritage:whisper-elf");
  const targetHidden = target.hasCondition("hidden");
  const targetConcealed = target.hasCondition("concealed");
  const targetInvisible = target.hasCondition("invisible");
  const targetUndetected = target.hasCondition("undetected");
  const archersAim = opts.includes("archers-aim") && (domains.includes("bow-group-attack-roll") || domains.includes("crossbow-group-attack-roll"));
  if (blinded || targetHidden) {
    if (!opts.includes("target:condition:hidden")) {
      opts.push("target:condition:hidden");
      message.updateSource({ "flags.pf2e.context.options": opts });
    }
  } else if ((dazzled || targetConcealed) && !blindFight) {
    if (opts && !opts.includes("target:condition:concealed")) {
      opts.push("target:condition:concealed");
      message.updateSource({ "flags.pf2e.context.options": opts });
    }
  }
  if ((opts.includes("target:condition:invisible") || targetInvisible || targetUndetected) && !opts.includes("target:condition:undetected")) {
    opts.push("target:condition:undetected");
  }
  if (opts.includes("target:condition:hidden")) {
    const roll = rollD20();
    let dcValue = blindFight || archersAim ? 5 : whisperElf ? 9 : 11;
    if (domains.includes("weapon-attack-roll")) {
      if (opts.includes("self:effect:vigilant-eye-weapon")) {
        dcValue = Math.min(dcValue, 10);
      } else if (opts.includes("self:effect:vigilant-eye-greater-weapon")) {
        dcValue = Math.min(dcValue, 9);
      } else if (opts.includes("self:effect:vigilant-eye-major-weapon")) {
        dcValue = Math.min(dcValue, 8);
      }
    }
    return flatMessage(
      message,
      roll,
      blinded ? game.i18n.localize("PF2E.ConditionTypeBlinded") : `${game.i18n.localize("PF2E.ConditionTypeHidden")}`,
      dcValue,
      user,
      true,
      false,
      isMultiple
    );
  } else if (opts.includes("target:condition:undetected")) {
    if (!opts.includes("secret")) {
      opts.push("secret");
    }
    message.updateSource({
      whisper: ChatMessage.getWhisperRecipients("GM").map((u) => u.id),
      blind: true,
      "flags.pf2e.context.messageMode": getRollMode(),
      "flags.pf2e.context.options": opts,
      "flags.pf2e.context.secret": true
    });
    const roll = rollD20();
    let dcValue = 11;
    if (domains.includes("weapon-attack-roll")) {
      if (opts.includes("self:effect:vigilant-eye-weapon")) {
        dcValue = Math.min(dcValue, 10);
      } else if (opts.includes("self:effect:vigilant-eye-greater-weapon")) {
        dcValue = Math.min(dcValue, 9);
      } else if (opts.includes("self:effect:vigilant-eye-major-weapon")) {
        dcValue = Math.min(dcValue, 8);
      }
    }
    return flatMessage(
      message,
      roll,
      `${game.i18n.localize("PF2E.ConditionTypeUndetected")}`,
      dcValue,
      user,
      true,
      true,
      isMultiple
    );
  } else if (opts.includes("target:condition:concealed") && !blindFight && !archersAim) {
    const roll = rollD20();
    let dcValue = liminalFetchling || whisperElf ? 3 : 5;
    if (domains.includes("weapon-attack-roll")) {
      if (opts.includes("self:effect:vigilant-eye-weapon")) {
        dcValue = Math.min(dcValue, 4);
      } else if (opts.includes("self:effect:vigilant-eye-greater-weapon")) {
        dcValue = Math.min(dcValue, 3);
      } else if (opts.includes("self:effect:vigilant-eye-major-weapon")) {
        dcValue = Math.min(dcValue, 2);
      }
    }
    return flatMessage(
      message,
      roll,
      dazzled ? game.i18n.localize("PF2E.ConditionTypeDazzled") : `${game.i18n.localize("PF2E.ConditionTypeConcealed")}`,
      dcValue,
      user,
      true,
      false,
      isMultiple
    );
  }
  return void 0;
}
__name(checkActorTargetConditions, "checkActorTargetConditions");
var FlatAttackHook = class {
  static {
    __name(this, "FlatAttackHook");
  }
  listen(message, data, options2, userId) {
    if (getSetting("flatCheck") !== "attack") {
      return;
    }
    if (game.modules.get("pf2e-perception")?.active && game.settings.get("pf2e-perception", "flat-check") !== "none") {
      return;
    }
    flatAttackPreCreateChatMessage(message, data, options2, userId);
  }
};
function flatAttackPreCreateChatMessage(message, data, options2, userId) {
  if (message.actor?.isOfType("hazard")) {
    return;
  }
  if (!(triggerType(message) === "attack-roll" || triggerType(message) === "skill-check" && hasOption(message, "attack"))) {
    return;
  }
  if (!(message.target && message.isCheckRoll)) {
    return;
  }
  const opts = message.flags.pf2e?.context?.options;
  const domains = message.flags.pf2e?.context?.domains;
  if (!opts || !domains) {
    return;
  }
  const user = game.users.get(userId);
  const target = message.target?.actor ?? game.user.targets.first()?.actor;
  checkActorTargetConditions(message, target, opts, domains, user);
}
__name(flatAttackPreCreateChatMessage, "flatAttackPreCreateChatMessage");
var FailFlatRenderMessageHook = class {
  static {
    __name(this, "FailFlatRenderMessageHook");
  }
  listen(message, html) {
    if (message?.flags?.pf2e?.flatCheck?.result !== "fail") {
      return;
    }
    const hint = foundry.utils.parseHTML(`<i class="flat-check-hint">${popupEscape(message.actor?.name)} tried to use action and failed the flat check</i>`);
    if (html.querySelector(".message-content .dice-roll")) {
      html.querySelector(".message-content .dice-roll").before(hint);
    } else if (html.querySelector(".card-footer")) {
      html.querySelector(".card-footer").before(hint);
    } else if (html.querySelector(".card-content")) {
      html.querySelector(".card-content").after(hint);
    } else if (html.querySelector(".message-content .action-content")) {
      html.querySelector(".message-content").after(hint);
    }
    html.classList.add("failed-flat-check");
  }
};
var PartialFailFlatRenderMessageHook = class {
  static {
    __name(this, "PartialFailFlatRenderMessageHook");
  }
  listen(message, html) {
    if (message?.flags?.pf2e?.flatCheck?.result !== "partial") {
      return;
    }
    const hint = foundry.utils.parseHTML(`<i class="partial-check-hint">${popupEscape(message.actor?.name)} tried to use action and get partial fail</i>`);
    if (html.querySelector(".message-content .dice-roll")) {
      html.querySelector(".message-content .dice-roll").before(hint);
    } else if (html.querySelector(".card-footer")) {
      html.querySelector(".card-footer").before(hint);
    } else if (html.querySelector(".card-content")) {
      html.querySelector(".card-content").after(hint);
    } else if (html.querySelector(".message-content .action-content")) {
      html.querySelector(".message-content").after(hint);
    }
    html.classList.add("partial-flat-check");
  }
};

// .build/rules/src/hooks/combatant.ts
var StartTurnHook = class {
  static {
    __name(this, "StartTurnHook");
  }
  async listen(combatant, encounter) {
    if (!combatant?.actor || !game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
    const mm = new MessageForHandling(void 0, void 0, new Set(combatant.actor.getRollOptions()));
    mm.mainActor = combatant.actor;
    mm.mainToken = combatant.token;
    await game.mau.engine.dispatch("start-turn", mm);
    combatant.actor.itemTypes?.effect?.filter((e10) => e10.flags?.[moduleName]?.damageTrigger === "start-turn")?.forEach(async (e10) => {
      let formula = e10.getFlag(moduleName, "damageFormula");
      if (formula) {
        const roll = new GlobalNamespace.DamageRoll(`${formula}`);
        await roll.evaluate({ async: true });
        roll.toMessage(
          {
            speaker: mm.speaker,
            flags: {
              pf2e: {
                target: { actor: combatant.actor.uuid, token: combatant.token.uuid },
                context: { target: { actor: combatant.actor.uuid, token: combatant.token.uuid } }
              }
            }
          }
        );
      }
    });
  }
};
var EndTurnHook = class {
  static {
    __name(this, "EndTurnHook");
  }
  async listen(combatant, encounter) {
    if (!combatant?.actor) {
      return;
    }
    if (!combatant?.actor || !game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
    const mm = new MessageForHandling(void 0, void 0, new Set(combatant.actor.getRollOptions()));
    mm.mainActor = combatant.actor;
    mm.mainToken = combatant.token;
    await game.mau.engine.dispatch("end-turn", mm);
  }
};

// .build/rules/src/hooks/tree.ts
// Each summoning module brings its own copy of the tree. Trees made by hand are recognised by name.
var PROTECTOR_TREES = new Set([
  "Compendium.pf2e-summons-helper.summons-actors.Actor.QqE1NLXmtnGBKv6H",
  "Compendium.pf2e-summons-assistant.pf2e-summons-assistant-actors.Actor.jVsAEp6bR4mXtwHQ"
]);
function isProtectorTree(actor) {
  return !!actor && (PROTECTOR_TREES.has(actor.sourceId) || ["protector tree", "timber sentinel"].includes(actor.name?.trim().toLowerCase()));
}
__name(isProtectorTree, "isProtectorTree");
// The tree of PF2e Kineticist's Companion is a hazard, and hazards have no alliance. PF2e Summons Helper can
// place it by mistake, because actors are looked up by name. Then the summoner decides whose side the tree is on.
// A tree the Companion placed itself has no such flag and gets no offer: that module moves the damage on its own.
function treeAlliance(actor) {
  return actor.alliance ?? fromUuidSync(actor.flags?.["pf2e-summons-helper"]?.owner ?? "")?.alliance;
}
__name(treeAlliance, "treeAlliance");
var ProtectorTreeMessageHook = class {
  static {
    __name(this, "ProtectorTreeMessageHook");
  }
  async listen(message) {
    let token = message.token;
    if (!isActiveGM() || !message.actor || !token) {
      return;
    }
    if (!(message?.flags?.pf2e?.appliedDamage && !message.flags.pf2e.appliedDamage.isHealing)) {
      return;
    }
    if (!message?.flags?.pf2e?.context?.options?.includes("origin:action:slug:strike")) {
      return;
    }
    let adjacentTokens = token.scene.tokens.filter((td) => isProtectorTree(td.actor)).filter((td) => treeAlliance(td.actor) === message.actor?.alliance).filter((td) => td != token && token.object && td.object && token.object.isAdjacentTo(td.object)).filter((td) => td.actor?.hitPoints.value > 0);
    if (!adjacentTokens.length) {
      return;
    }
    let tree = adjacentTokens[0];
    let decreaseDamage = Math.min(hpLostFromMessage(message), tree.actor.hitPoints.value);
    if (!decreaseDamage) {
      return;
    }
    let baseText = `Protector Tree takes ${decreaseDamage} damage for ${popupEscape(message.actor.name)}`;
    ChatMessage.create({
      flags: {
        [moduleName]: {
          hpTransfer: {
            target: message.actor.uuid,
            source: tree.actor.uuid,
            value: decreaseDamage,
            baseText
          }
        }
      },
      content: `<strong>Damage Transfer</strong><br>
                <a class="content-link life-link" style="white-space: normal;">
                    <i class="fa-solid fa-heart-pulse"></i>
                    ${baseText}
                </a>
            `,
      whisper: ChatMessage.getWhisperRecipients("GM").map((u) => u.id),
      speaker: ChatMessage.getSpeaker(message.actor.uuid)
    });
  }
};

// .build/rules/src/hooks/index.ts
function createModuleHooks() {
  return {
    init: [
      new InitGlobalVariable(),
      new InitSettings()
    ],
    setup: [
      new BaseSetup()
    ],
    ready: [
      new ReadyGlobalVariablesHook(),
      new ReadyHook()
    ],
    renderApplication: [
      new RollApplication(),
      new ConditionDC()
    ],
    preUpdateActor: [
      new RulePreUpdateActorHook()
    ],
    preCreateItem: [],
    createItem: [
      new RuleCreateItemHook(),
      new AvoidNoticeRollPreCreateItemHook()
    ],
    preUpdateItem: [
      new RulePreUpdateItemHook()
    ],
    deleteItem: [
      new RuleDeleteItemHook()
    ],
    preDeleteItem: [
      new RulePreDeleteItemHook()
    ],
    preCreateChatMessage: [
      new DelayConsequencesHook(),
      new HighlightHeightenedSpellsHook(),
      new ThaumaturgeHook(),
      new FlatHook(),
      new FlatAllTargetsHook(),
      new FlatAttackHook()
    ],
    createChatMessage: [
      new HandleRuleMessage(),
      new BasicActionRollHook(),
      new LifeLinkMessageHook(),
      new ProtectorTreeMessageHook()
    ],
    renderChatMessage: [
      new PingRenderMessageHook(),
      new MinMaxDamageRenderMessageHook(),
      new FailFlatRenderMessageHook(),
      new PartialFailFlatRenderMessageHook(),
      new SustainRenderMessageHook(),
      new LifeLinkRenderMessageHook(),
      new HideRollMessageHook()
    ],
    applyDamageToToken: [
      new RegenApplyDamageToTokenHook()
    ],
    refreshToken: [
      new DrawRefreshTokenHook()
    ],
    preCreateCombatant: [
      new AvoidNoticeRollPreCreateCombatantHook()
    ],
    createCombatant: [
      new AvoidNoticeRollCreateCombatantHook()
    ],
    startTurnHook: [
      new StartTurnHook()
    ],
    endTurnHook: [
      new EndTurnHook()
    ]
  };
}
__name(createModuleHooks, "createModuleHooks");

// .build/rules/src/index.ts
// Items are created with flags.core.sourceId at many call sites. pf2e (v14) only reads _stats.compendiumSource,
// so mirror the legacy flag there; otherwise item.sourceId is null and every lookup/stacking/removal by sourceId fails.
Hooks.on("preCreateItem", (item2, data) => {
  const legacy = data?.flags?.core?.sourceId;
  if (legacy && !item2._stats?.compendiumSource) item2.updateSource({ "_stats.compendiumSource": legacy });
});
var moduleHooks = createModuleHooks();
Hooks.on("init", () => {
  moduleHooks.init.forEach((h) => {
    h.listen();
  });
});
Hooks.on("setup", () => {
  moduleHooks.setup.forEach((h) => {
    h.listen();
  });
});
Hooks.on("ready", () => {
  moduleHooks.ready.forEach((h) => {
    h.listen();
  });
});
Hooks.on("preCreateChatMessage", (message, data, options2, userId) => {
  for (const h of moduleHooks.preCreateChatMessage) {
    if (h.listen(message, data, options2, userId) === false) {
      return false;
    }
  }
});
function safeListen(hook, ...args) {
  try {
    const result = hook.listen(...args);
    if (result?.catch) result.catch((error) => console.error("Muerte's Automation | hook failed", hook?.constructor?.name, error));
    return result;
  } catch (error) {
    console.error("Muerte's Automation | hook failed", hook?.constructor?.name, error);
  }
}
async function processMessage(message) {
  for (const h of moduleHooks.createChatMessage) {
    try {
      await h.listen(message);
    } catch (error) {
      console.error("Muerte's Automation | createChatMessage hook failed", h?.constructor?.name, error);
    }
  }
}
__name(processMessage, "processMessage");
Hooks.on("createChatMessage", processMessage);
Hooks.on(`${moduleName}.processMessage`, processMessage);
Hooks.on("renderChatMessageHTML", async (message, html) => {
  moduleHooks.renderChatMessage.forEach((h) => {
    safeListen(h, message, html);
  });
});
Hooks.on("renderCheckModifiersDialog", async (dialog, html, data) => {
  if (!getSetting("blindRoll")) {
    return;
  }
  if (dialog?.context?.type === "skill-check" || dialog?.context?.type === "perception-check") {
    const skills = getSetting("skipSkillBlindRoll")?.split(",").map((a2) => a2.trim().toLowerCase()).filter((a2) => !!a2);
    if (skills.length === 0 || !dialog.context?.domains?.some((a2) => skills.includes(a2))) {
      html.find(".roll-mode-panel").hide();
    }
  }
});
Hooks.on("preCreateItem", async (item2) => {
  moduleHooks.preCreateItem.forEach((h) => {
    safeListen(h, item2);
  });
});
Hooks.on("createItem", async (item2, data, userId) => {
  moduleHooks.createItem.forEach((h) => {
    safeListen(h, item2, data, userId);
  });
  if (getSetting("conditionDC") && isActiveGM() && item2.slug === "sickened") {
    const value = await foundry.applications.api.DialogV2.prompt({
      window: { title: "Condition DC" },
      content: `Select dc of condition</br></br>
            <input type="number" name="map"/>
        </br></br>`,
      ok: {
        label: "Set value",
        callback: /* @__PURE__ */ __name((event2, button, dialog) => button.form.elements.map.valueAsNumber, "callback")
      }
    });
    if (!value || !item2.actor?.items.has(item2.id)) {
      return;
    }
    item2.setFlag(moduleName, "dc", value);
  }
});
Hooks.on("applyDamageToToken", async (t7, r2) => {
  moduleHooks.applyDamageToToken.forEach((h) => {
    safeListen(h, t7, r2);
  });
});
Hooks.on("preUpdateActor", async (actor, data, options2) => {
  moduleHooks.preUpdateActor.forEach((h) => {
    safeListen(h, actor, data, options2);
  });
});
Hooks.on("preUpdateItem", (item2, data, options2, id) => {
  moduleHooks.preUpdateItem.forEach((h) => {
    safeListen(h, item2, data, options2, id);
  });
});
Hooks.on("deleteItem", async (item2, data, id) => {
  moduleHooks.deleteItem.forEach((h) => {
    safeListen(h, item2, data, id);
  });
});
Hooks.on("preDeleteItem", (item2, data, id) => {
  for (const h of moduleHooks.preDeleteItem) {
    safeListen(h, item2, data, id);
  }
});
Hooks.on("pf2e.startTurn", async (combatant, encounter, userId) => {
  moduleHooks.startTurnHook.forEach((h) => {
    safeListen(h, combatant, encounter);
  });
  if (getSetting("openNpcSheet") && isActiveGM() && combatant.actor?.isOfType("npc") && !combatant.actor.sheet.rendered) {
    combatant.actor.sheet.render(true);
  }
  startSustainedSpells(combatant, encounter, userId);
});
Hooks.on("pf2e.endTurn", async (combatant, encounter, userId) => {
  moduleHooks.endTurnHook.forEach((h) => {
    safeListen(h, combatant, encounter);
  });
  if (game.userId === userId && combatant.actor) {
    const actor = combatant.actor;
    actor.itemTypes.consumable.filter((i2) => i2.getFlag(moduleName, "tempEndTurn")).forEach((i2) => {
      i2.delete();
    });
  }
  if (getSetting("openNpcSheet") && isActiveGM() && combatant.actor?.isOfType("npc") && combatant.actor.sheet.rendered) {
    combatant.actor.sheet.close();
  }
  if (game.combat && isActiveGM() && combatant.actor) {
    const effects = combatant.actor.itemTypes.effect.filter((a2) => a2.flags?.[moduleName]?.rollEffect).filter((a2) => a2.flags[moduleName].rollEffect.when === "end");
    if (!effects.length) {
      return;
    }
    combatant.token?.object?.setTarget(true, { releaseOthers: true });
    for (const a1 of effects.map((a2) => a2.flags[moduleName].rollEffect.item)) {
      (await fromUuid(a1))?.toMessage();
    }
  }
});
Hooks.on("preCreateCombatant", (combatant) => {
  moduleHooks.preCreateCombatant.forEach((h) => {
    safeListen(h, combatant);
  });
});
Hooks.on("createCombatant", (combatant) => {
  moduleHooks.createCombatant.forEach((h) => {
    safeListen(h, combatant);
  });
});
Hooks.on("renderPartySheetPF2e", (partySheet, html) => {
  if (!isActiveGM() && getSetting("avoidNoticeRollSecret")) {
    return;
  }
  html.find(".activities").find(".activity-entries").find(".activity").each(async (idx, el) => {
    const item2 = await fromUuid($(el).data().activityUuid);
    if (!item2) {
      return;
    }
    const roll = item2.actor.itemTypes.effect.find((a2) => a2.slug === `action-effect-${item2?.system?.slug}`)?.getFlag(moduleName, "roll");
    if (roll) {
      $(el).find(".name").append(` (${roll})`);
    }
  });
});
Hooks.on("deleteCombat", async () => {
  if (getSetting("partyVision") && isActiveGM()) {
    setPartyVision(true);
  }
});
Hooks.on("combatStart", async (combat) => {
  if (getSetting("partyVision") && isActiveGM()) {
    setPartyVision(false);
  }
  if (getSetting("deleteExploration") && isActiveGM()) {
    for (const combatant of combat.turns) {
      if (combatant.actor?.isOfType("character")) await combatant.actor.update({ "system.exploration": [] });
    }
  }
});
Hooks.on("refreshToken", async (t7, r2) => {
  moduleHooks.refreshToken.forEach((h) => {
    safeListen(h, t7, r2);
  });
});
Hooks.on("renderEffectsPanel", async (app, html, data) => {
  moduleHooks.renderApplication.forEach((h) => {
    safeListen(h, app, html, data);
  });
});
Hooks.on("pf2e.restForTheNight", async (actor) => {
  if (!getSetting("removeExplorationActivity")) {
    return;
  }
  await actor.update({ "system.exploration": [] });
});
Hooks.on("renderAbstractSidebarTab", async (enc) => {
  // Only parts of the tracker are redrawn, so the button may still be there.
  if (enc?.id !== "combat" || enc.element.querySelector(".mau-skill-initiative")) {
    return;
  }
  const clear = foundry.utils.parseHTML(`
        <a class="combat-button combat-control mau-skill-initiative" data-tooltip="Roll With specific skill" role="button">
                <i class="fas fa-user-tag"></i>
            </a>`);
  clear.addEventListener("click", (e10) => {
    rollCombatInitiativeWithSkills(enc.viewed);
  });
  enc.element.querySelector('.encounter-controls [data-tooltip="COMBAT.RollNPC"]')?.insertAdjacentElement("afterend", clear);
});
async function rollCombatInitiativeWithSkills(combat) {
  if (!combat) {
    return;
  }
  const npcs = combat.turns.filter((c) => c?.actor?.isOfType("npc"));
  if (!npcs.length) {
    ui.notifications.info("No NPCs in combat");
    return;
  }
  const options2 = [`<option value="perception">${game.i18n.localize("PF2E.PerceptionLabel")}</option>`];
  options2.push(...Object.entries(CONFIG.PF2E.skills).map((s) => ({ value: s[0], label: s[1].label })).map((row) => `<option value=${row.value}>${game.i18n.localize(row.label)}</option>`));
  const { data } = (await foundry.applications.api.DialogV2.wait({
    window: { title: "Select skill for NPCs initiative roll" },
    content: `
                    <select id="fob1" autofocus>
                        ${options2}
                    </select>
                `,
    buttons: [{
      action: "ok",
      label: "Select",
      icon: "<i class='fa-solid fa-hand-fist'></i>",
      callback: /* @__PURE__ */ __name((event2, button, form) => {
        return {
          data: form.element.querySelector("#fob1").value
        };
      }, "callback")
    }, {
      action: "cancel",
      label: "Cancel",
      icon: "<i class='fa-solid fa-ban'></i>"
    }],
    default: "ok"
  })) ?? {};
  if (!data) {
    return;
  }
  await Promise.all(npcs.map((c) => {
    return c.actor.update({ "system.initiative.statistic": data });
  }));
  combat.rollInitiative(npcs.map((c) => c.id));
}
__name(rollCombatInitiativeWithSkills, "rollCombatInitiativeWithSkills");
async function setPartyVision(value) {
  const partyVision = await game.settings.set("pf2e", "metagame_partyVision", value);
  ChatMessage.create({
    flags: {
      [moduleName]: {}
    },
    user: game.user.id,
    whisper: ChatMessage.getWhisperRecipients("GM").map((u) => u.id),
    speaker: ChatMessage.getSpeaker(),
    content: `<h2>Party Vision is ${partyVision ? "On" : "Off"}`
  });
}
__name(setPartyVision, "setPartyVision");
function startSustainedSpells(combatant, encounter, userId) {
  if (!getSetting("sustainedSpells") || !isActiveGM() || !game.combat) {
    return;
  }
  const actors = game.combat.turns.map((a2) => a2.actor).filter((a2) => a2);
  const effects = actors.map((a2) => a2.itemTypes.effect).flat();
  const effectsByActor = effects.filter(
    (e10) => e10.system.duration.sustained && e10.system?.context?.origin?.actor === combatant.actor.uuid
  );
  if (effectsByActor.length > 0) {
    setTimeout(() => {
      createSustainMessage(combatant, effectsByActor);
    }, 300);
  }
}
__name(startSustainedSpells, "startSustainedSpells");
function createSustainMessage(combatant, effectsByActor) {
  const list2 = effectsByActor.map((m) => {
    const duration3 = m.system.expired ? game.i18n.localize("PF2E.EffectPanel.Expired") : getRemainingDurationLabel(m.remainingDuration.remaining, m.system.start.initiative ?? 0, m.system.duration.expiry);
    return `
            <li data-item-id="${m.uuid}" data-owner-id="${combatant.actor.uuid}" class="spell-message-item">
                <img src="${m.img}">
                <span class="spell-li">
                    <span class="spell-li-text">${popupEscape(m.actor.name)} - ${popupEscape(m.name)} (${duration3})</span>
                </span> &nbsp; &nbsp;
                <div class="spell-message-item-sub">
                    <a class="dismiss-spell-item" title="Dismiss"><i class="fas fa-user-slash"></i>Dismiss</a>
                    <a class="sustain-spell-item" title="Sustain"><i class="fas fa-user"></i>Sustain</a>
                </div>
            </li>`;
  });
  const content = `<div class="spell-message">
        <p>Sustain spells or dismiss</p>
        <ul>${list2.join("")}</ul>
    </div>`;
  ChatMessage.create({
    flags: {
      [moduleName]: {}
    },
    user: game.user.id,
    speaker: { alias: `${combatant.name} has sustained spells` },
    whisper: combatant.hidden || combatant.token?.hidden ? ChatMessage.getWhisperRecipients("GM").map((u) => u.id) : [],
    content,
    style: CONST.CHAT_MESSAGE_STYLES.OTHER
  });
}
__name(createSustainMessage, "createSustainMessage");
var DURATION_LABELS = [
  { value: 63072e3, labelPart: "MultipleYears", divisor: 31536e3, key: "years" },
  { value: 31536e3, labelPart: "SingleYear" },
  { value: 1209600, labelPart: "MultipleWeeks", divisor: 604800, key: "weeks" },
  { value: 604800, labelPart: "SingleWeek" },
  { value: 172800, labelPart: "MultipleDays", divisor: 86400, key: "days" },
  { value: 7200, labelPart: "MultipleHours", divisor: 3600, key: "hours" },
  { value: 120, labelPart: "MultipleMinutes", divisor: 60, key: "minutes" },
  { value: 12, labelPart: "MultipleRounds", divisor: 6, key: "rounds" },
  { value: 6, labelPart: "SingleRound" },
  { value: 2, labelPart: "MultipleSeconds", key: "seconds" },
  { value: 1, labelPart: "SingleSecond" }
];
function getRemainingDurationLabel(remaining, initiative, expiry) {
  const find = DURATION_LABELS.find((el) => remaining >= el.value);
  if (!find) {
    const key = expiry === "turn-end" ? "PF2E.EffectPanel.RemainingDuration.ZeroRoundsExpireTurnEnd" : "PF2E.EffectPanel.RemainingDuration.ZeroRoundsExpireTurnStart";
    return game.i18n.format(key, { initiative });
  } else {
    const label = `PF2E.EffectPanel.RemainingDuration.${find.labelPart}`;
    if (!find.key) {
      return game.i18n.format(label);
    } else if (!find.divisor) {
      return game.i18n.format(label, { [find.key]: remaining });
    }
    return game.i18n.format(label, { [find.key]: Math.floor(remaining / find.divisor) });
  }
}
__name(getRemainingDurationLabel, "getRemainingDurationLabel");
