import test, {beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import * as F from './foundry.mjs';
const {mod, gm, player, other, answer, log, errors, emitted, dialogs, Actor, token, message, settle, created, ID} = F;
await F.start();
beforeEach(async () => { F.reset(); await useRules([]); });
const EFFECT = 'Compendium.pf2e.spell-effects.Item.Jemq5UknGdMO7b73';
let n = 0;
const rule = (o, kind = 'baseRules') => ({uuid: `test${++n}`, name: 'Test', group: 'other', isActive: true, baseRules: [], complexRules: [], handlerRules: [], [kind]: [{triggerType: 'attack-roll', predicate: [], target: 'SelfEffect', value: EFFECT, ...o}]});
async function useRules(list) { await game.settings.set(ID, 'rulesV3', Object.fromEntries(list.map(g => [g.uuid, g]))); }
function cast({user = gm, ...o} = {}) {
  game.user = user;
  const hero = new Actor({name: 'Hero', owner: 'player', items: [{type: 'weapon', slug: 'sword'}]}), orc = new Actor({name: 'Orc', type: 'npc', alliance: 'opposition'});
  const ht = token(hero), ot = token(orc, 5);
  return {hero, orc, ht, ot, send: (extra = {}) => message({actor: hero, token: ht, target: ot, item: hero.items.contents[0], type: 'attack-roll', outcome: 'success', ...o, ...extra})};
}
const process = async m => { await F.fire('createChatMessage', m); await settle(); };

test('each kind of rule does what it says, to the right creature', async () => {
  const cases = {
    SelfEffect: s => created('Hero').length === 1 && !created('Orc').length,
    TargetEffect: s => created('Orc').length === 1 && !created('Hero').length,
    SelfOrTargetEffect: s => created('Orc').length === 1,
    TargetsEffect: s => created('Orc').length === 1
  };
  for (const [target, ok] of Object.entries(cases)) {
    F.reset(); await useRules([rule({target})]);
    const s = cast(); gm.targets.add(s.ot.object);
    await process(s.send());
    assert.ok(ok(s), target);
  }
});

test('conditions are given to and taken from the right creature', async () => {
  for (const [target, value, before, hero, orc] of [
    ['SelfAddCondition', 'frightened 2', {}, 2, null], ['TargetAddCondition', 'frightened 2', {}, null, 2], ['TargetAddCondition', 'frightened 1', {orc: 2}, null, 2], ['TargetAddCondition', 'frightened 3', {orc: 1}, null, 3],
    ['SelfRemoveCondition', 'frightened', {hero: 2, orc: 2}, null, 2], ['TargetRemoveCondition', 'frightened', {hero: 2, orc: 2}, 2, null],
    ['IncreaseConditionByStep', 'frightened 1', {hero: 1, orc: 1}, 2, 1], ['IncreaseTargetConditionByStep', 'frightened 1', {hero: 1, orc: 1}, 1, 2],
    ['SelfDecreaseCondition', 'frightened 1', {hero: 2, orc: 2}, 1, 2]
  ]) {
    F.reset(); await useRules([rule({target, value})]);
    const s = cast();
    for (const [who, v] of Object.entries(before)) s[who].add(F.condition('frightened', v));
    await process(s.send());
    assert.deepEqual([s.hero.getCondition('frightened')?.value ?? null, s.orc.getCondition('frightened')?.value ?? null], [hero, orc], `${target} ${value} ${JSON.stringify(before)}`);
  }
});

test('a rule only runs for its trigger, its conditions and its author', async () => {
  await useRules([rule({predicate: ['outcome:criticalSuccess', {not: 'target:condition:prone'}]})]);
  const s = cast();
  await process(s.send()); await process(s.send({type: 'skill-check', outcome: 'criticalSuccess'}));
  await process(s.send({outcome: 'criticalSuccess', author: player}));
  assert.equal(created('Hero').length, 0);
  await process(s.send({outcome: 'criticalSuccess'}));
  assert.equal(created('Hero').length, 1);
  s.orc.options.push('self:condition:prone');
  await process(s.send({outcome: 'criticalSuccess'}));
  assert.equal(created('Hero').length, 1);
});

test('a switched-off rule does nothing', async () => {
  await useRules([{...rule({}), isActive: false}]);
  await process(cast().send());
  assert.equal(log.length, 0);
});

test('the same message is handled once', async () => {
  await useRules([rule({})]);
  const m = cast().send();
  await process(m); await process(m);
  assert.equal(created('Hero').length, 1);
});

test('one broken rule does not stop the others', async () => {
  await useRules([rule({value: 'thereIsNoSuchHandler', target: 'none'}, 'handlerRules'), rule({})]);
  await process(cast().send());
  assert.equal(created('Hero').length, 1);
  assert.equal(errors.splice(0).length, 1);
});

test('created effects remember where they came from', async () => {
  await useRules([rule({target: 'TargetEffect'})]);
  const s = cast(); await process(s.send());
  const [e] = created('Orc');
  assert.equal(e.system.context.origin.actor, s.hero.uuid);
  assert.equal(e.system.context.origin.item, s.hero.items.contents[0].uuid);
  assert.equal(e._stats?.compendiumSource ?? e.flags?.core?.sourceId, EFFECT);
});

test('timed conditions and immunities become effects with that duration', async () => {
  const values = [{conditions: ['frightened 2'], effects: [], immunities: ['aura'], duration: {unit: 'minutes', value: 1, expiry: 'turn-end'}}];
  await useRules([rule({values, value: undefined}, 'complexRules')]);
  await process(cast().send());
  const [cond, immunity] = created('Hero');
  assert.deepEqual([cond.system.duration.unit, cond.system.duration.value, cond.system.duration.expiry], ['minutes', 1, 'turn-end']);
  assert.equal(cond.system.rules[0].alterations[0].value, 2);
  assert.equal(immunity.system.slug, 'aura-immunity');
});

test('a reroll takes back what the first roll did, on the target too', async () => {
  for (const [target, value, before] of [['SelfAddCondition', 'prone', {}], ['TargetAddCondition', 'prone', {}], ['TargetAddCondition', 'frightened 2', {orc: 1}], ['TargetAddCondition', 'frightened 2', {}]]) {
    F.reset(); await useRules([rule({target, value, predicate: ['outcome:success']})]);
    const s = cast(), slug = value.split(' ')[0];
    for (const [who, v] of Object.entries(before)) s[who].add(F.condition(slug, v));
    const state = () => [s.hero, s.orc].map(a => a.getCondition(slug)?.value ?? !!a.getCondition(slug));
    const start = state(), first = s.send();
    await process(first);
    assert.notDeepEqual(state(), start);
    await process(s.send({outcome: 'failure', isReroll: true, pf2e: {[ID]: structuredClone(first.flags.pf2e[ID])}}));
    assert.deepEqual(state(), start, `${target} ${value}`);
  }
});

test('a reroll takes back every condition when several were given at once', async () => {
  await useRules([rule({target: 'TargetAddCondition', value: 'prone', predicate: ['outcome:success']}), rule({target: 'TargetAddCondition', value: 'dazzled', predicate: ['outcome:success']}), rule({target: 'SelfAddCondition', value: 'off-guard', predicate: ['outcome:success']})]);
  const s = cast(), first = s.send();
  await process(first);
  assert.equal(s.orc.items.size, 2);
  await process(s.send({outcome: 'failure', isReroll: true, pf2e: {[ID]: structuredClone(first.flags.pf2e[ID])}}));
  assert.equal(s.orc.items.size, 0);
  assert.equal(s.hero.itemTypes.condition.length, 0);
});

test('undo data written by the previous version still works', async () => {
  const s = cast(), c = s.hero.add(F.condition('prone')), f = s.hero.add(F.condition('frightened', 3));
  await process(s.send({outcome: 'failure', isReroll: true, pf2e: {[ID]: {addedItems: [c.id], updateConditions: [{id: f.id, value: 1}]}}}));
  assert.equal(s.hero.getCondition('prone'), null);
  assert.equal(f.value, 1);
});

test('requests: a player changes their own character without asking', async () => {
  await useRules([rule({})]);
  const s = cast({user: player});
  await process(s.send({author: player}));
  assert.equal(created('Hero').length, 1);
  assert.equal(emitted.length + dialogs.length, 0);
});

test('requests: changing an enemy asks the GM, who can decline or approve', async () => {
  for (const approve of [false, true]) {
    F.reset(); await useRules([rule({target: 'TargetEffect'})]);
    const s = cast({user: player});
    await process(s.send({author: player}));
    assert.equal(created('Orc').length, 0);
    const request = emitted.find(e => e.type === 'addItemToActor');
    answer.confirm = approve;
    await F.deliver(request, player); await settle();
    assert.equal(dialogs.length, 1);
    assert.equal(created('Orc').length, approve ? 1 : 0);
    assert.deepEqual(errors, []);
  }
});

test('requests: forged, unknown, malformed or oversized ones are refused without a popup', async () => {
  const s = cast();
  const ok = {actorId: s.orc.uuid, itemData: {name: 'x', type: 'effect', system: {}}};
  answer.confirm = true;
  for (const [type, payload, sender = player] of [
    ['addItemToActor', ok, {id: 'nobody'}], ['deleteWorld', {}], ['constructor', {}], ['addItemToActor', {...ok, extra: 1}], ['addItemToActor', {actorId: s.orc.uuid}],
    ['addItemToActor', {...ok, actorId: 'Actor.missing'}], ['addItemToActor', {...ok, actorId: s.hero.items.contents[0].uuid}],
    ['addItemToActor', {...ok, itemData: {...ok.itemData, ownership: {default: 3}}}], ['updateItem', {itemId: s.hero.items.contents[0].uuid, data: {'ownership.default': 3}}],
    ['updateItem', {itemId: s.hero.items.contents[0].uuid, data: JSON.parse('{"__proto__":{"x":1}}')}], ['addItemToActor', {...ok, itemData: {name: 'x'.repeat(1e5)}}],
    ['muertes-automations.actorRollSaveThrow', {target: s.orc.uuid, save: 'luck', params: {}}], ['sendGMNotification', 'x'.repeat(2001)]
  ]) {
    log.length = errors.length = 0;
    await F.deliver({type, payload}, sender); await settle();
    assert.equal(log.length, 0, type); assert.equal(dialogs.length, 0, type); assert.equal(errors.length, 1, type);
  }
});

test('requests: a user who has left is refused', async () => {
  const s = cast(); other.active = false;
  try { await F.deliver({type: 'removeConditionFromActor', payload: {actorId: s.orc.uuid, condition: 'prone'}}, other); } finally { other.active = true; }
  assert.equal(errors.splice(0).length, 1);
  assert.equal(dialogs.length, 0);
});

test('requests: only the active GM answers', async () => {
  const s = cast(), second = game.users.activeGM; game.users.activeGM = {id: 'gm2'};
  try { await F.deliver({type: 'removeConditionFromActor', payload: {actorId: s.hero.uuid, condition: 'prone'}}, player); } finally { game.users.activeGM = second; }
  assert.equal(log.length, 0);
});

test('approval popup: raw data is folded away, and closing it means no', async () => {
  const s = cast(); answer.confirm = null;
  await F.deliver({type: 'addConditionToActor', payload: {actorId: s.orc.uuid, condition: 'prone'}}, player); await settle();
  assert.equal(s.orc.items.size, 0);
  assert.doesNotMatch(dialogs[0].content, /<details[^>]*\bopen\b/);
  assert.equal(dialogs[0].no.default, true);
});

test('several requests are asked one after another', async () => {
  const s = cast(); let open = 0, most = 0;
  answer.confirm = async () => { most = Math.max(most, ++open); await new Promise(r => setImmediate(r)); open--; return true; };
  await Promise.all(['prone', 'dazzled', 'blinded'].map(condition => F.deliver({type: 'addConditionToActor', payload: {actorId: s.orc.uuid, condition}}, player))); await settle();
  assert.equal(most, 1);
  assert.equal(s.orc.items.size, 3);
});

test('other modules: a feature someone else provides is not applied twice', async () => {
  game.modules.set('pf2e-toolbelt', {active: true}); game.settings.settings.set('pf2e-toolbelt.actionable.apply', {default: true});
  assert.equal(mod.externalHandles('pf2e-toolbelt', 'actionable.apply'), true);
  assert.equal(mod.externalHandles('pf2e-toolbelt', 'unknown.setting'), false);
  await game.settings.set(ID, 'allowModuleOverlap', true);
  assert.equal(mod.externalHandles('pf2e-toolbelt', 'actionable.apply'), false);
  await game.settings.set(ID, 'allowModuleOverlap', false); game.modules.delete('pf2e-toolbelt');
});
