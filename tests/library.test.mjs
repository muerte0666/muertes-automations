import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as F from './foundry.mjs';
const {mod, config, documents, source, answer, dialogs, ID} = F;
await F.start();
const {mergeLibrary, validateLibrary, definition} = mod;
const all = config.groups.flatMap(g => ['baseRules', 'complexRules', 'handlerRules'].flatMap(kind => (g[kind] ?? []).map(r => ({g, kind, r}))));
const byId = list => Object.fromEntries(list.map(g => [g.uuid, structuredClone(g)]));
const exists = uuid => documents[uuid] ?? documents[uuid.replace(/^(Compendium\.[\w-]+\.[\w-]+)\.(\w{16})$/, '$1.Item.$2')] ?? documents[uuid.replace(/^(Compendium\.[\w-]+\.[\w-]+)\.(\w{16})$/, '$1.Macro.$2')];

test('the library is valid and every handler exists', () => {
  validateLibrary(config.groups);
  assert.deepEqual([...new Set(all.filter(x => x.kind === 'handlerRules').map(x => x.r.value))].filter(v => typeof mod.GlobalNamespace.ALL_FUNCTIONS[v] !== 'function'), []);
});

test('every trigger and target in the rules is one the script knows', () => {
  const triggers = new Set(['use', 'postInfo', 'spell-cast', 'consumable', 'saving-throw', 'attack-roll', 'spell-attack-roll', 'damage-roll', 'damage-taken', 'healing-taken', 'skill-check', 'perception-check', 'initiative', 'flat-check', 'self-effect', 'create-item', 'delete-item', 'pre-delete-item', 'pre-update-item', 'pre-update-actor', 'start-turn', 'end-turn', 'action']);
  assert.deepEqual(all.filter(x => !triggers.has(x.r.triggerType)).map(x => [x.g.name, x.r.triggerType]), []);
  assert.deepEqual(all.filter(x => x.kind === 'baseRules' && !mod.BASE_RULE_TARGET_HANDLERS[x.r.target]).map(x => [x.g.name, x.r.target]), []);
});

test('every compendium link in rules and script exists in pf2e 8.7 or this module', () => {
  const links = new Set(`${JSON.stringify(config.groups)}${source}`.match(/Compendium\.(?:pf2e|muertes-automations)\.[\w-]+\.(?:Item\.|Macro\.)?[A-Za-z0-9]{16}\b/g));
  assert.ok(links.size > 1000);
  assert.deepEqual([...links].filter(u => !exists(u)), []);
});

// Dirge of Doom has no pf2e effect; its rule uses the one from PF2e Workbench when that module is installed.
const optional = x => x.r.value.startsWith('Compendium.xdy-pf2e-workbench.');
test('rules that give an effect link to an effect', () => {
  const bad = all.filter(x => x.kind === 'baseRules' && /Effect$/.test(x.r.target) && !optional(x) && !['effect', 'condition'].includes(exists(x.r.value)?.type)).map(x => [x.g.name, x.r.value, exists(x.r.value)?.type]);
  assert.deepEqual(bad, []);
});

test('conditions in rules are real conditions', () => {
  const given = all.flatMap(({g, r}) => [/AddCondition|RemoveCondition|ConditionByStep/.test(r.target) ? r.value : [], ...(r.values ?? []).flatMap(v => v.conditions ?? [])].flat().map(c => [g.name, c]));
  assert.deepEqual(given.filter(([, c]) => !Object.hasOwn(CONFIG.PF2E.conditionTypes, c.split(' ')[0]) && !['confused', 'controlled', 'deafened', 'encumbered', 'fascinated', 'observed', 'petrified', 'quickened', 'broken'].includes(c.split(' ')[0])), []);
});

test('rules ask for the current names of the effects they place', () => {
  // Effects placed by the bundled rules and handlers; the roll option is the slug without its prefix.
  const names = new Set(Object.values(documents).filter(d => d.type === 'effect').map(d => (d.system.slug ?? '').replace(/^(?:[a-z]+-)?(?:effect|stance)-/, '')));
  for (const outdated of ['aura-bless', 'shield-amp']) {
    assert.ok(!names.has(outdated));
    assert.deepEqual(all.filter(x => JSON.stringify(x.r.predicate).includes(`self:effect:${outdated}"`)).map(x => x.g.name), []);
  }
  assert.ok(names.has('bless') && names.has('shield-amped'));
});

test('predicates use known operators only', () => {
  for (const {g, r} of all) assert.doesNotThrow(() => F.matches(r.predicate, []), g.name);
});

test('upgrade: every earlier version of a rule becomes the current one', () => {
  for (const [uuid, list] of Object.entries(config.previousDefaults)) for (const old of list) {
    const current = config.groups.find(g => g.uuid === uuid);
    if (!current) continue;
    const next = mergeLibrary({[uuid]: structuredClone(old)}, config.groups, [], config.previousDefaults)[uuid];
    assert.equal(definition(next), definition(current), current.name);
  }
});

test('upgrade: the user\'s switches, edits and own rules stay', () => {
  const [uuid, [old]] = Object.entries(config.previousDefaults).find(([id]) => config.groups.some(g => g.uuid === id));
  const own = {uuid: 'mine', name: 'Mine', group: 'other', isActive: true, baseRules: [], complexRules: [], handlerRules: []};
  const off = mergeLibrary({[uuid]: {...old, isActive: false}, mine: own}, config.groups, [], config.previousDefaults);
  assert.equal(off[uuid].isActive, false);
  assert.deepEqual(off.mine, own);
  const edited = {...old, name: 'Edited by me'};
  assert.deepEqual(mergeLibrary({[uuid]: edited}, config.groups, [], config.previousDefaults)[uuid], edited);
});

test('upgrade: switched-off files from version 1 stay off; running it twice changes nothing', () => {
  const g = config.groups.find(x => x.legacyPath), next = mergeLibrary({}, config.groups, [g.legacyPath]);
  assert.equal(next[g.uuid].isActive, false);
  assert.equal(Object.keys(next).length, config.groups.length);
  assert.deepEqual(mergeLibrary(next, config.groups, [g.legacyPath], config.previousDefaults), next);
});

test('a broken library file is refused', () => {
  const g = config.groups[0];
  for (const bad of [{}, [null], [{...g, uuid: '__proto__'}], [g, g], [{...g, name: ' '}], [{...g, isActive: 1}], [{...g, group: 'toString'}], [{...g, baseRules: [{}]}], [{...g, handlerRules: [{triggerType: 'use', predicate: []}]}]]) assert.throws(() => validateLibrary(bad));
});

test('self-test: reports nothing on this library, quickly, and names what is missing', async () => {
  const real = globalThis.fromUuid; let open = 0, most = 0, calls = 0;
  globalThis.fromUuid = async u => { calls++; most = Math.max(most, ++open); await new Promise(r => setTimeout(r, 1)); open--; return real(u); };
  try {
    let report = await mod.runSelfTest();
    assert.deepEqual([report.missingUuids, report.missingHandlers, report.errors], [[], [], []]);
    assert.ok(calls < 1300, `${calls} lookups: old rule versions are not checked`);
    assert.ok(most > 1 && most <= 50, `${most} at a time`);
    globalThis.fromUuid = async u => u === config.groups.flatMap(g => g.baseRules)[0].value ? null : real(u);
    report = await mod.runSelfTest();
    assert.equal(report.missingUuids.length, 1);
    assert.match(dialogs.at(-1).window.title, /problems/);
  } finally { globalThis.fromUuid = real; }
});
