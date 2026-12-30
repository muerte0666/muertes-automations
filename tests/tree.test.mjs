// Protector Tree (spell, Tree's Ward) and Timber Sentinel (kineticist impulse): the tree takes the damage of a Strike first.
import test, {beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import * as F from './foundry.mjs';
const {log, Actor, token, message, scene} = F;
await F.start();
beforeEach(F.reset);

const HELPER = 'Compendium.pf2e-summons-helper.summons-actors.Actor.QqE1NLXmtnGBKv6H';
const ASSISTANT = 'Compendium.pf2e-summons-assistant.pf2e-summons-assistant-actors.Actor.jVsAEp6bR4mXtwHQ';
const STRIKE = ['origin:action:slug:strike'];

function tree({name = 'Protector Tree', sourceId = null, hp = 10, x = 5, alliance = 'party'} = {}) {
  const actor = new Actor({name, type: 'npc', alliance, hp: {value: hp, max: 10, temp: 0}});
  actor.sourceId = sourceId;
  return {actor, doc: token(actor, x)};
}
/** An ally was hit; returns the transfers offered to the GM. */
async function hit({lost = 8, options = STRIKE, onScreen = true, name = 'Ally'} = {}) {
  const ally = new Actor({name}), doc = token(ally);
  for (const t of scene.tokens) { t.object.isAdjacentTo = o => t.object.distanceTo(o) === 5; if (!onScreen) t.object = null; }
  const updates = lost ? [{path: 'system.attributes.hp.value', value: lost}] : [];
  const msg = message({actor: ally, token: doc, type: 'damage-taken', options, pf2e: {appliedDamage: {uuid: ally.uuid, isHealing: false, updates, persistent: [], shield: null}}});
  await F.fire('createChatMessage', msg, {}, 'gm');
  await F.settle();
  return log.filter(l => l[0] === 'chat').map(l => l[1]).filter(c => c.flags?.[F.ID]?.hpTransfer);
}
const transfer = c => c.flags[F.ID].hpTransfer;

for (const [label, options] of Object.entries({
  'summoned with PF2e Summons Helper': {sourceId: HELPER},
  'summoned with PF2e Summons Assistant': {sourceId: ASSISTANT},
  'made by hand': {},
  'made by hand and named after the impulse': {name: 'Timber Sentinel'},
  'renamed after summoning': {sourceId: ASSISTANT, name: 'Old Oak'}
})) test(`a tree ${label} offers to take the damage`, async () => {
  const {actor} = tree(options), offers = await hit();
  assert.equal(offers.length, 1);
  assert.equal(transfer(offers[0]).value, 8);
  assert.equal(transfer(offers[0]).source, actor.uuid);
});

test('the tree takes no more than its Hit Points', async () => {
  tree({sourceId: HELPER, hp: 3});
  assert.equal(transfer((await hit())[0]).value, 3);
});

for (const [label, make, blow] of [
  ['a dead tree', {hp: 0}], ['a tree further away', {x: 10}], ['a tree of the enemies', {alliance: 'opposition'}],
  ['another creature', {name: 'Awakened Tree', sourceId: 'Compendium.pf2e.pathfinder-monster-core.Actor.0Dsy2I3mu86Czjm0'}],
  ['damage that is not from a Strike', {}, {options: ['origin:action:slug:cast-a-spell']}]
]) test(`no offer for ${label}`, async () => {
  tree({sourceId: HELPER, ...make});
  assert.deepEqual(await hit(blow), []);
});

test('no offer when a shield took all the damage', async () => {
  tree({sourceId: HELPER});
  assert.deepEqual(await hit({lost: 0}), []);
});

test('damage on a scene the GM is not looking at raises no error', async () => {
  tree({sourceId: HELPER});
  assert.deepEqual(await hit({onScreen: false}), []);
  assert.deepEqual(F.errors, []);
});

test('names are escaped in the offer', async () => {
  tree({sourceId: HELPER});
  const [offer] = await hit({name: '<img src=x>'});
  assert.ok(!offer.content.includes('<img'));
});

// Seen live: PF2e Summons Helper placed the tree of PF2e Kineticist's Companion, a hazard without an alliance.
const COMPANION = 'Compendium.pf2e-kineticists-companion.actors.Actor.EaXKh9W9jU3g1xdy';
function hazardTree(summoner) {
  const {actor} = tree({sourceId: COMPANION, hp: 30});
  Object.assign(actor, {type: 'hazard', alliance: null});
  if (summoner) actor.flags['pf2e-summons-helper'] = {owner: summoner.uuid};
  return actor;
}

test('a tree without an alliance belongs to the side of its summoner', async () => {
  const actor = hazardTree(new Actor({name: 'Kineticist'})), offers = await hit();
  assert.equal(offers.length, 1);
  assert.equal(transfer(offers[0]).source, actor.uuid);
});

test('no offer for the tree of an enemy summoner', async () => {
  hazardTree(new Actor({name: 'Enemy Kineticist', alliance: 'opposition'}));
  assert.deepEqual(await hit(), []);
});

test('no offer for a tree that Kineticist\'s Companion handles itself', async () => {
  hazardTree();
  assert.deepEqual(await hit(), []);
});

test('an ally in the square of the tree is protected too', async () => {
  tree({sourceId: HELPER, x: 0});
  const offers = await hit();
  assert.equal(offers.length, 1); assert.equal(transfer(offers[0]).value, 8);
});

test('with a tree in the same square and one beside it, there is one offer', async () => {
  tree({sourceId: HELPER, x: 0}); tree({sourceId: HELPER, x: 5});
  assert.equal((await hit()).length, 1);
});
