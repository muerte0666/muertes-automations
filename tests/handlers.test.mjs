import test, {beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import * as F from './foundry.mjs';
const {mod, gm, player, answer, log, errors, Actor, token, message, settle, created} = F;
await F.start();
const handlers = mod.GlobalNamespace.ALL_FUNCTIONS;
const rules = F.config.groups.flatMap(g => (g.handlerRules ?? []).map(r => ({...r, group: g.name})));
beforeEach(F.reset);

function setup({name = 'x', trigger = 'postInfo', target = true, hasToken = true, item = 'sword', type = 'weapon', options = [], outcome = 'success', orcItems = [], heroItems = []} = {}) {
  const hero = new Actor({name: 'Hero', owner: 'player', items: [{type, slug: item}, ...heroItems]}), orc = new Actor({name: 'Orc', type: 'npc', alliance: 'opposition', items: orcItems});
  const ht = token(hero), ot = token(orc, 5), it = hero.items.contents[0];
  for (const a of [hero, orc]) game.actors.set(a.id, a);
  if (target) gm.targets.add(ot.object);
  const msg = message({actor: hero, token: hasToken ? ht : undefined, target: target ? ot : undefined, item: it, type: trigger.includes('-') ? trigger : undefined, outcome});
  const mm = new mod.MessageForHandling(msg, it, new Set([`outcome:${outcome}`, ...options]), {origin: {}});
  mm.roll = {formula: '1d6', total: 12, terms: [], dice: [], instances: [], options: {}, degreeOfSuccess: 2};
  mm.event = {trigger, rollOptions: [], targets: target ? [{actor: orc, token: ot}] : [], speaker: hasToken ? {actor: hero, token: ht} : undefined, item: it, domains: []};
  mm.data = {system: {attributes: {hp: {value: 5}}}};
  return {hero, orc, ht, ot, it, msg, mm};
}
const run = async (name, mm, rule = {}) => { await handlers[name](mod.HandlerRule.fromObj(rule), mm); await settle(); };

const unhandled = [];
process.on('unhandledRejection', e => unhandled.push(e.stack));
for (const [label, options] of Object.entries({
  'every dialog confirmed': {ok: true},
  'every dialog closed with the X': {ok: false},
  'nobody targeted': {target: false},
  'an actor without a token': {hasToken: false}
})) test(`no handler of the bundled rules crashes with ${label}`, async () => {
  const failures = [];
  for (const rule of new Map(rules.map(r => [r.value, r])).values()) {
    const needsTarget = JSON.stringify(rule.predicate).includes('"target');
    if (options.target === false && needsTarget) continue;
    F.reset(); unhandled.length = 0;
    if (options.ok) { answer.wait = F.pressOk; answer.confirm = true; }
    const {mm} = setup({trigger: rule.triggerType, ...options});
    if (options.ok && rule.value === 'mau.collectRemnant') continue;
    try { await handlers[rule.value](mod.HandlerRule.fromObj(rule), mm); } catch (e) { failures.push(`${rule.value}: ${e.message}`); }
    await settle();
    failures.push(...[...unhandled, ...errors].map(e => `${rule.value}: ${e.split('\n')[0]}`));
  }
  assert.deepEqual(failures, []);
});

test('Dehydrate and Petrify put their effect on the creature that failed', async () => {
  for (const [name, slug] of [['dehydrateEffect', 'effect-dehydrate'], ['petrifyEffect', 'effect-petrify-failure']]) {
    F.reset();
    const {mm, it} = setup({outcome: 'criticalFailure', trigger: 'saving-throw', type: 'spell', item: 'petrify'});
    await run(name, mm);
    const [e] = created('Hero');
    assert.equal(e?.system.slug, slug);
    assert.equal(e.system.context.origin.item, it.uuid);
    assert.equal(typeof e.flags[F.ID].rollEffect.item, 'string', 'the end-of-turn reminder looks the spell up by its link');
  }
});

test('Dehydrate damage grows every second rank', async () => {
  for (const [rank, formula] of [[1, '1d6'], [2, '1d6'], [3, '4d6'], [4, '4d6'], [5, '7d6'], [9, '13d6']]) {
    F.reset();
    const {mm} = setup({type: 'spell', item: 'dehydrate'});
    Object.defineProperty(mm.item, 'rank', {value: rank});
    await run('dehydrateEffect', mm);
    assert.equal(created('Hero')[0].system.rules[0].alterations[0].value.formula, formula);
  }
});

test('Dash of Herbs points its healing at the target', async () => {
  answer.wait = F.pressOk;
  const {mm, ot} = setup();
  await run('dashOfHerbs', mm);
  assert.equal(log.find(l => l[0] === 'rollMessage')[2].flags.pf2e.context.target.token, ot.uuid);
});

test('First Attack is switched off after attacking your own hunted prey only', async () => {
  const mark = actor => ({slug: 'effect-hunt-prey-hero', _stats: {compendiumSource: 'Compendium.muertes-automations.effects.Item.a51AN6VfpW9b4ttm'}, system: {context: {origin: {actor}}}});
  let s = setup();
  s.orc.add(mark(s.hero.uuid));
  await run('toggleFirstAttack', s.mm);
  assert.ok(log.some(l => l[0] === 'toggle' && l[2] === 'first-attack'));
  F.reset(); s = setup();
  s.orc.add(mark('Actor.someoneElse'));
  await run('toggleFirstAttack', s.mm);
  assert.ok(!log.some(l => l[0] === 'toggle'));
});

test('Battle Medicine: a medic may treat the same patient again once', async () => {
  game.combat = {started: true};
  const immune = {slug: 'effect-battle-medicine-immunity', _stats: {compendiumSource: 'Compendium.pf2e.feat-effects.Item.2XEYQNZTCGpdkyR6'}};
  for (const [immunities, options, age, expected] of [[0, [], 0, 1], [1, [], 0, 0], [1, ['feat:medic-dedication'], 0, 1], [2, ['feat:medic-dedication'], 0, 0], [2, ['feat:medic-dedication'], 3600, 1]]) {
    F.reset(); game.combat = {started: true};
    const s = setup({options: ['feat:battle-medicine', ...options]});
    s.mm.roll = new mod.GlobalNamespace.CheckRoll('1d20');
    for (let i = 0; i < immunities; i++) s.orc.add({...immune, system: {start: {value: game.time.worldTime - age}, context: {origin: {actor: s.hero.uuid}}}});
    await run('battleMedicineAction', s.mm);
    assert.equal(created('Orc').length, expected, JSON.stringify([immunities, options, age]));
  }
});

test('Shield: blocking uses up the cantrip and leaves the immunity', async () => {
  const s = setup({heroItems: [{slug: 'spell-effect-shield', _stats: {compendiumSource: 'Compendium.pf2e.spell-effects.Item.Jemq5UknGdMO7b73'}}]});
  await run('deleteShieldEffect', s.mm);
  assert.ok(log.some(l => l[0] === 'delete' && l[2] === 'spell-effect-shield'));
  assert.equal(created('Hero').length, 1);
});

test('Hag Blood Magic names the character', async () => {
  const s = setup({heroItems: [{slug: 'effect-hag-blood-magic', _stats: {compendiumSource: 'Compendium.pf2e.feat-effects.Item.6fb15XuSV4TNuVAT'}, system: {level: {value: 3}}}]});
  await run('effectHagBloodMagic', s.mm);
  assert.match(log.find(l => l[0] === 'notify')[1], /^Hero has .* 3 damage/);
});

test('Demoralize: frightened, a day of immunity, and nothing against mindless creatures', async () => {
  for (const [outcome, value] of [['success', 1], ['criticalSuccess', 2], ['failure', null]]) {
    F.reset();
    const s = setup({outcome});
    await run('demoralize', s.mm);
    assert.equal(s.orc.getCondition('frightened')?.value ?? null, value, outcome);
    assert.ok(created('Orc').some(e => e.type === 'effect'), 'immunity');
  }
  F.reset();
  const s = setup();
  s.orc.attributes.immunities.push({type: 'mental'});
  await run('demoralize', s.mm);
  assert.equal(s.orc.getCondition('frightened'), null);
});

test('frightened goes down at the end of the turn', async () => {
  const cases = [[2, [], 1], [1, [], null], [3, [{type: 'feat', slug: 'dwarven-doughtiness'}], 1], [1, [{slug: 'spell-effect-spiral-of-horrors'}], 1], [2, [{slug: 'spell-effect-spiral-of-horrors'}], 1]];
  for (const [value, items, expected] of cases) {
    F.reset();
    const s = setup({heroItems: items});
    s.hero.options = items.filter(i => i.slug.startsWith('spell')).map(() => 'self:effect:spiral-of-horrors');
    s.hero.add(F.condition('frightened', value));
    game.combat = {started: true, turns: []};
    await run('mau.decreaseFrightened', s.mm);
    assert.equal(s.hero.getCondition('frightened')?.value ?? null, expected, `${value} ${JSON.stringify(items)}`);
  }
});

test('dread runes keep an enemy frightened', async () => {
  for (const [rune, start, degree, expected] of [['lesserDread', 1, 1, 1], ['lesserDread', 3, 1, 2], ['moderateDread', 2, 1, 2], ['greaterDread', 4, 1, 4], ['greaterDread', 4, 2, 3], ['lesserDread', 1, 3, null]]) {
    F.reset();
    const s = setup({orcItems: [{type: 'armor', slug: 'plate', system: {runes: {property: [rune]}}, live: {isInvested: true}}]});
    s.hero.saves.will = {roll: async () => ({degreeOfSuccess: degree})};
    s.hero.add(F.condition('frightened', start));
    game.combat = {started: true, turns: [{actor: s.orc, token: s.ot}]};
    await run('mau.decreaseFrightened', s.mm);
    assert.equal(s.hero.getCondition('frightened')?.value ?? null, expected, `${rune} from ${start}, degree ${degree}`);
  }
});

test('fast healing over time heals up to the maximum and never hurts', async () => {
  class FastHealingRuleElement { value = 1; test() { return true; } resolveValue(v) { return v; } }
  await game.settings.set(F.ID, 'fastHealingTime', true);
  const hero = new Actor({name: 'Hero', hp: {value: 10, max: 30, temp: 0}, items: [{slug: 'fh', live: {rules: [new FastHealingRuleElement()]}}]});
  const party = new Actor({name: 'Party', type: 'party'}); party.members = [hero];
  for (const a of [hero, party]) game.actors.set(a.id, a);
  const hp = async seconds => { log.length = 0; await F.fire('updateWorldTime', 0, seconds); await settle(); return log.filter(l => l[0] === 'updateActor').map(l => l[2]['system.attributes.hp.value']); };
  assert.deepEqual(await hp(6), [17]);
  hero.system.attributes.hp.value = 25; assert.deepEqual(await hp(60), [30]);
  hero.system.attributes.hp.value = 10; assert.deepEqual(await hp(-600), [], 'turning the clock back');
  await game.settings.set(F.ID, 'fastHealingTime', false);
});
