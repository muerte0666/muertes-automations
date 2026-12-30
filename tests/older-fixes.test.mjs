// Fixes that came before the stand-in: each test fails without its fix.
import test, {beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as F from './foundry.mjs';
const {mod, gm, player, answer, log, errors, emitted, dialogs, config, Actor, Item, condition, token, message, settle, created, ID} = F;
const wrappers = new Map();
globalThis.libWrapper = {register: (_id, target, fn, type) => wrappers.set(target, {fn, type})};
await F.start();
beforeEach(() => { F.reset(); mod.runtime.enabled = true; for (const k of [...F.settingsStore.keys()]) if (/blindRoll|BlindRoll|avoidNotice|flatCheck/.test(k)) F.settingsStore.delete(k); });

function fight({type = 'weapon', item = 'sword', trigger = 'attack-roll', outcome = 'success', options = [], system = {}, ...extra} = {}) {
  const hero = new Actor({name: 'Hero', owner: 'player', items: [{type, slug: item, system: {slug: item, rules: [], traits: {value: []}, ...system}}]}), orc = new Actor({name: 'Orc', type: 'npc', alliance: 'opposition'});
  const ht = token(hero), ot = token(orc, 5), it = hero.items.contents[0];
  const msg = message({actor: hero, token: ht, target: ot, item: it, type: trigger, outcome, ...extra});
  return {hero, orc, ht, ot, it, msg, mm: new mod.MessageForHandling(msg, it, new Set(options), {origin: {}})};
}
const chats = () => log.filter(l => l[0] === 'chat');
const group = name => config.groups.find(g => g.name === name);
const rulesFor = (name, options, trigger) => { const g = group(name); return [...g?.baseRules ?? [], ...g?.handlerRules ?? []].filter(r => (!trigger || r.triggerType === trigger) && F.matches(r.predicate, options)); };
const hookOf = (list, name) => mod.moduleHooks[list].find(h => h.constructor.name === name);

// First, because the script builds its patterns once.
test('a shield block is recognised by the text of pf2e', () => {
  const {localize, format} = game.i18n, text = '<actor>{actor}</actor> takes {hpDamage} damage (shield absorbs {absorbedDamage}).';
  game.i18n.localize = key => /NShield|AbsorbsAll/.test(key) ? text : key;
  game.i18n.format = (key, data) => game.i18n.localize(key).replace(/\{(\w+)\}/g, (_m, k) => data?.[k] ?? '');
  try {
    assert.equal(mod.isShieldBlock({content: '<span class="target-name">Hero</span> takes 4 damage (shield absorbs 5).'}), true);
    assert.equal(mod.isShieldBlock({content: '<span class="target-name">Hero</span> takes 4 damage.'}), false);
  } finally { Object.assign(game.i18n, {localize, format}); }
});

test('an effect keeps its source, so that it is found again', async () => {
  const uuid = 'Compendium.pf2e.spell-effects.Item.Jemq5UknGdMO7b73', item = new Item({type: 'effect', name: 'X', flags: {core: {sourceId: uuid}}, system: {slug: 'x'}}, new Actor({name: 'Hero'}));
  await F.fire('preCreateItem', item, {flags: {core: {sourceId: uuid}}});
  assert.equal(item.sourceId, uuid);
});

test('a listener that fails does not stop the ones after it', async () => {
  for (const [list, hook] of [['createItem', 'createItem'], ['createChatMessage', 'createChatMessage']]) {
    const own = mod.moduleHooks[list], before = [...own], seen = [];
    own.splice(0, own.length, {listen() { throw Error('broken'); }}, {listen() { seen.push(hook); }});
    try { await F.fire(hook, message({actor: new Actor({name: 'Hero'})}), {}, gm.id).catch(() => {}); await settle(); }
    finally { own.splice(0, own.length, ...before); }
    assert.deepEqual(seen, [hook]);
  }
});

test('a switched-off automation leaves rolls and spells alone', () => {
  F.settingsStore.set(`${ID}.hiddenTokenBlindRoll`, true); mod.runtime.enabled = false;
  const context = {type: 'skill-check', options: new Set(), token: {hidden: true}}, spell = {consume: true};
  mod.checkCall(() => {}, {}, context); mod.castSpell(() => {}, {type: 'spell', slug: 'lingering-composition'}, spell);
  assert.deepEqual([context.messageMode, spell.consume], [undefined, true]);
});

test('persistent damage and fast healing are found by what pf2e says about the roll', () => {
  assert.equal(rulesFor('Persistent Damage', ['item:type:condition', 'item:persistent-damage'], 'damage-roll').length, 1);
  assert.equal(rulesFor('Persistent Healing', ['self:condition:fast-healing'], 'damage-roll').length, 1);
});

test('Tangle Vine and Deep Sight have one rule for every rank', () => {
  for (let rank = 1; rank <= 10; rank++) {
    for (const outcome of ['success', 'critical-success']) assert.equal(rulesFor('Tangle Vine', ['item:type:spell', 'item:tangle-vine', `check:outcome:${outcome}`, `item:rank:${rank}`]).length, 1, `Tangle Vine ${outcome}, rank ${rank}`);
    if (rank >= 3) assert.equal(rulesFor('Deep Sight', ['item:deep-sight', `item:rank:${rank}`]).length, 1, `Deep Sight, rank ${rank}`);
  }
});

test('a condition that is there already is raised, not added again', async () => {
  for (const [value, expected] of [[1, 2], [3, 3]]) {
    const orc = new Actor({name: 'Orc', type: 'npc', items: [condition('clumsy', 2)]});
    await game.mau.effects.addCondition(orc, 'clumsy', {value});
    assert.deepEqual(orc.itemTypes.condition.map(c => c.value), [expected]);
  }
});

test('the Slowed of Freezing Rain ends by itself', async () => {
  for (const index of [0, 1]) {
    const {orc, ot, it} = fight({type: 'spell', item: 'freezing-rain'});
    log.length = 0;
    await game.mau.engine.handlers[`mau.___data_spells_05_freezing_rain_ts.${index}`]({}, {event: {speaker: {actor: orc, token: ot}, origin: {}, targets: [], item: it, rollOptions: []}});
    const made = created('Orc');
    assert.deepEqual(made.map(d => [d.type, d.system.duration?.unit]), [['effect', 'rounds']]);
  }
});

test('damage that is passed on counts Hit Points, not what the shield lost', async () => {
  const {hero, mm} = fight({type: 'spell', item: 'frostbite', pf2e: {appliedDamage: {updates: [{path: 'system.attributes.shield.hp.value', value: 20}, {path: 'system.attributes.hp.temp', value: 2}, {path: 'system.attributes.hp.value', value: 8}]}}});
  await mod.frostbiteAmped({}, mm); await settle();
  assert.equal(created('Hero')[0].system.rules[0].value, 5);
  assert.ok(hero);
});

test('Life Link: a card moves its Hit Points once, and not beyond the limits', async () => {
  const hero = new Actor({name: 'Hero', hp: {value: 28, max: 30, temp: 0}}), orc = new Actor({name: 'Orc', hp: {value: 3, max: 30, temp: 0}}), clicks = [];
  const msg = message({actor: hero, flags: {[ID]: {hpTransfer: {source: orc.uuid, target: hero.uuid, value: 5}}}});
  const html = {querySelector: s => s === 'a.life-link' ? {addEventListener: (_e, f) => clicks.push(f)} : s === '.message-content' ? {querySelector: () => null, append() {}, innerHTML: ''} : null};
  hookOf('renderChatMessage', 'LifeLinkRenderMessageHook').listen(msg, html);
  await clicks[0]({});
  assert.deepEqual([orc.system.attributes.hp.value, hero.system.attributes.hp.value], [0, 30]);
  orc.system.attributes.hp.value = 20; hero.system.attributes.hp.value = 10;
  await clicks[0]({});
  assert.deepEqual([orc.system.attributes.hp.value, hero.system.attributes.hp.value], [20, 10]);
});

test('requests to the GM: a deleted message or item is no error, and raising an effect is not lowering it', async () => {
  const {hero, orc} = fight();
  await mod.addItemToActor(hero, {type: 'effect', name: 'X', system: {slug: 'x', rules: []}}, 'gone');
  assert.doesNotThrow(() => { mod.updateItem(undefined, {}); mod.changeCarryTypeToWorn(undefined); mod.updateMessageContent(undefined, ''); });
  assert.equal(await mod.createItemObjectUuid('Compendium.pf2e.spell-effects.Item.gone000000000000', {}), undefined);
  game.user = player; emitted.length = 0;
  mod.increaseBadgeEffect(orc, 'x'); await settle();
  assert.match(JSON.stringify(emitted), /increase/i); assert.doesNotMatch(JSON.stringify(emitted), /decrease/i);
});

test('handlers stop quietly when a target, a weapon or a spellcaster is missing', async () => {
  const {hero, mm} = fight();
  await mod.forcibleEnergy({}, mm); await mod.elementalBetrayal({}, mm);
  await mod.rollSavingThrowVsBane({}, mm);
  mm.item.isInvested = true; hero.system.actions = [{ready: true, item: {id: 'a', name: 'Sword', system: {traits: {value: []}}}}];
  await mod.doublingRings({}, mm);
  assert.equal(dialogs.length, 0);
  assert.ok(log.some(l => l[0] === 'notify' && /at least 2 weapons/.test(l[1])));
});

test('a combatant without an actor or a token causes no error', async () => {
  const {hero, ht} = fight(); hero.add(condition('frightened', 2));
  const nobody = {actor: null, token: null}, encounter = {turns: [nobody, {actor: hero, token: ht}], combatants: []}; game.combat = encounter; errors.length = 0;
  await F.fire('preCreateCombatant', {...nobody, updateSource() {}});
  await F.fire('pf2e.endTurn', {actor: hero, token: ht}, encounter, gm.id); await settle();
  assert.deepEqual(errors, []);
});

test('a secret Stealth roll says so in the way Foundry 14 reads it', async () => {
  F.settingsStore.set(`${ID}.avoidNoticeRollSecret`, true);
  const {hero} = fight(); let context; hero.skills.stealth = {roll: async c => { context = c; }};
  await mod.stealthRoll(hero, {setFlag() {}});
  assert.ok(['gm', 'blind'].includes(context.messageMode), String(context.messageMode));
});

test('a reroll is undone before the new result, and the roll is not lost when that fails', async () => {
  const {fn, type} = wrappers.get('game.pf2e.Check.rerollFromMessage'), {hero, ht, msg} = fight(), order = [];
  const effect = hero.add({name: 'Old', slug: 'old'}), remove = effect.delete.bind(effect);
  effect.delete = async () => { await settle(); order.push('undone'); return remove(); };
  msg.flags[ID] = {reroll: {[ht.id]: {removeItem: [{actor: hero.uuid, id: effect.id}], updateCondition: [], deleteChatMessage: []}}};
  hero.deleteEmbeddedDocuments = async (_t, ids) => { await settle(); order.push('undone'); for (const id of ids) hero.items.delete(id); };
  const original = async () => { order.push('rolled'); return 'result'; };
  // A listener of libWrapper is not waited for, a wrapper decides itself when to go on.
  const result = type === 'LISTENER' ? (fn(msg), await original()) : await fn(original, msg);
  await settle();
  assert.equal(order.at(-1), 'rolled'); assert.equal(result, 'result');
});

test('bonus damage of a critical specialization points at its target for PF2e Toolbelt', async () => {
  const {ot, mm} = fight(); let data; const toMessage = Roll.prototype.toMessage;
  ot.actor.getStatistic = () => ({dc: {value: 10}});
  Roll.prototype.toMessage = async d => { data = d; };
  try { await mod.handleAddDamage(mm, ot, 20, 3, 'fire'); } finally { Roll.prototype.toMessage = toMessage; }
  assert.deepEqual(data.flags['pf2e-toolbelt'], {targetHelper: {targets: [ot.uuid]}});
});

test('flat checks: applied damage makes a confused creature check, a skill check is no attack', () => {
  F.settingsStore.set(`${ID}.flatCheck`, 'all');
  const {hero, orc, ot} = fight(); hero.add(condition('confused')); orc.add(condition('concealed'));
  mod.flatPreCreateChatMessage(message({actor: hero, type: 'damage-taken', pf2e: {appliedDamage: {uuid: hero.uuid, updates: []}}}), {}, {}, gm.id);
  assert.equal(chats().length, 1);
  log.length = 0;
  mod.flatAttackPreCreateChatMessage(Object.assign(message({actor: hero, target: ot, type: 'saving-throw', options: ['attack'], domains: ['all']}), {isCheckRoll: true}), {}, {}, gm.id);
  assert.equal(chats().length, 0);
});

test('a potion that was used up is still known to its rules', async () => {
  const uuid = 'Compendium.pf2e.spell-effects.Item.Jemq5UknGdMO7b73', {msg} = fight(), seen = [], old = game.mau.engine.processEvent;
  msg.item = undefined; msg.flags.pf2e.origin = {sourceId: uuid};
  game.mau.engine.processEvent = async data => { seen.push(data.item?.uuid); };
  try { await game.mau.engine.processMessage(msg); } finally { game.mau.engine.processEvent = old; }
  assert.deepEqual(seen, [uuid]);
});

test('Thaumaturge: draining the chalice posts its healing as a roll', async () => {
  const {hero, ht, msg} = fight({type: 'action', item: 'drink-from-the-chalice'}); ht.object.setTarget = () => {};
  answer.wait = {iii: 1};
  await mod.messageDrinkFromTheChalice(Object.assign(msg, {token: ht})); await settle();
  const data = chats()[0][1];
  assert.equal(data.rolls?.length, 1); assert.equal(data.type, undefined); assert.ok(hero);
});

test('Refocus stops at the maximum', async () => {
  const {hero, mm} = fight(); hero.system.resources.focus = {value: 2, max: 2};
  await mod.refocus({}, mm);
  assert.equal(hero.system.resources.focus.value, 2);
});

test('Eternal Legend: the other changes of an update are kept', async () => {
  const old = game.settings.get(ID, 'rulesV3'), hero = new Actor({name: 'Hero', items: [{type: 'feat', slug: 'eternal-legend-dedication'}]}), item = hero.add(condition('clumsy', 1));
  hero.flags.world = {eternalLegendChoice: {condition: 'clumsy'}};
  await game.settings.set(ID, 'rulesV3', {...old, mauMythic_legend: {isActive: true, baseRules: [], complexRules: [], handlerRules: []}});
  try {
    assert.equal(mod.protectedCondition(hero), 'clumsy');
    const change = {system: {value: {value: 2}, note: 'kept'}};
    assert.notEqual(mod.protectUpdatedCondition(item, change), false); assert.deepEqual(change, {system: {value: {}, note: 'kept'}});
    assert.equal(mod.protectUpdatedCondition(item, {system: {value: {value: 2}}}), false);
  } finally { await game.settings.set(ID, 'rulesV3', old); }
});

test('a new exploration activity is announced, also when an old one no longer exists', async () => {
  const {hero, mm} = fight(), search = hero.add({type: 'action', name: 'Search', slug: 'search'}), scout = hero.add({type: 'action', name: 'Scout', slug: 'scout'});
  hero.system.exploration = [scout.id];
  Object.assign(mm, {data: {system: {exploration: [scout.id, 'deleted']}}, previousExploration: [search.id, 'gone']});
  await mod.notifyExplorationActivity({}, mm); await settle();
  assert.match(JSON.stringify(chats()), /Scout/); assert.match(JSON.stringify(chats()), /Search/);
});

test('the start of a fight clears exploration for characters only', async () => {
  F.settingsStore.set(`${ID}.deleteExploration`, true);
  const {hero, orc} = fight();
  await F.fire('combatStart', {turns: [{actor: null}, {actor: orc}, {actor: hero}]});
  assert.deepEqual(log.filter(l => l[0] === 'updateActor').map(l => l[1]), ['Hero']);
});

test('every spell in the sustain reminder has working buttons', () => {
  const buttons = [1, 2].map(() => ({n: 0, addEventListener() { this.n++; }}));
  hookOf('renderChatMessage', 'SustainRenderMessageHook').listen(message({}), {querySelector: () => buttons[0], querySelectorAll: () => buttons});
  assert.ok(buttons.every(b => b.n > 0));
});

test('Unleash Psyche takes effect, and leaves the psychic stupefied afterwards', async () => {
  assert.equal(rulesFor('Unleash Psyche', ['origin:item:unleash-psyche'], 'postInfo').length, 1);
  assert.equal(rulesFor('Unleash Psyche', ['effect:unleash-psyche'], 'delete-item').length, 1);
  const {hero, mm} = fight(); game.combat = {started: true, turns: []}; hero.combatant = {};
  await mod.unleashPsycheBacklash({}, mm); await settle();
  assert.deepEqual(created('Hero').map(d => [d.system.slug, d.system.duration.value]), [['effect-unleash-psyche-backlash', 2]]);
});

test('six psychic feats and spells have a rule', () => {
  for (const [name, ...options] of [['Psychic Rapport', 'feat:psychic-rapport', 'origin:item:trait:mental'], ['Emotional Surge', 'origin:item:emotional-surge'], ['Psi Strikes', 'origin:item:psi-strikes'], ['Glimpse Weakness', 'origin:item:glimpse-weakness'], ['Thermal Stasis', 'origin:item:thermal-stasis'], ['Ghostly Shift', 'origin:item:ghostly-shift']])
    assert.equal(rulesFor(name, options).length, 1, name);
});

test('the target choice has its texts in every language', () => {
  const dir = new URL('../languages/', import.meta.url);
  for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) {
    const texts = JSON.parse(fs.readFileSync(new URL(file, dir), 'utf8'));
    for (const key of ['SelectTarget', 'Select', 'Cancel']) assert.ok(texts[ID]?.UI?.[key] ?? texts[`${ID}.UI.${key}`], `${file}: ${key}`);
  }
  assert.doesNotMatch(F.source, /patreon-v3\.(UI|Messages)/);
});

test('the script no longer uses the old dialogs of Foundry', () => {
  assert.deepEqual(F.source.match(/(?<![\w.])Dialog\.(confirm|wait|prompt)\(/g) ?? [], []);
});

test('there is a self test for the console', () => assert.equal(typeof game.mau.selfTest, 'function'));

test('Bless cast again raises the effect that is there', () => {
  const again = ['origin:item:bless', 'self:effect:bless'];
  assert.deepEqual(rulesFor('Bless', again).map(r => r.target), ['IncreaseBadgeEffect']);
  assert.deepEqual(rulesFor('Bless', again.slice(0, 1)).map(r => r.target), ['SelfEffect']);
});

test('closing the choice of a Warding Statuette with the X is no error', async () => {
  const {hero, mm} = fight(), friend = new Actor({name: 'Friend'}); token(friend, 6); answer.wait = null;
  await mod.wardingStatuetteAttack({}, mm);
  assert.equal(dialogs.length, 1); assert.ok(hero);
});

test('Dash of Herbs finds the token of its target', async () => {
  const {hero, mm} = fight({item: 'dash-of-herbs', type: 'feat'}); hero.level = 6; answer.wait = {type: 'confused'}; delete mm.targetToken?.document;
  await assert.doesNotReject(mod.dashOfHerbs({}, mm));
});

test('Hunt Prey, Demoralize and Aura of Courage work for a character without a token', async () => {
  const {mm} = fight(); mm.mainToken = undefined;
  await mod.huntPrey({}, mm); await mod.demoralize({}, mm); mod.auraOfCourage({}, mm);
});
