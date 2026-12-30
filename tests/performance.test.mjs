// Lag from rule checks: counts instead of milliseconds, so the result is the same on every PC.
import test, {beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import * as F from './foundry.mjs';
await F.start();
beforeEach(() => F.reset());
let tests = 0;
const original = game.pf2e.Predicate.test;
game.pf2e.Predicate.test = (...a) => { tests++; return original(...a); };

async function saves(count) {
  const hero = new F.Actor({name: 'Hero', items: [{type: 'spell', slug: 'fireball'}]}), ht = F.token(hero);
  tests = 0; F.log.length = 0;
  for (let i = 0; i < count; i++) {
    const orc = new F.Actor({name: `Orc ${i}`, type: 'npc', alliance: 'opposition'}), ot = F.token(orc, 5);
    await F.fire('createChatMessage', F.message({actor: orc, token: ot, target: ht, item: hero.items.contents[0], type: 'saving-throw', outcome: 'failure'}));
  }
  await F.settle();
  return {tests, changes: F.log.filter(l => ['create', 'update', 'delete', 'updateActor'].includes(l[0])).length};
}

test('a save checks the rules for saves only, each of them once', async () => {
  const rules = Object.values(game.settings.get(F.ID, 'rulesV3')).filter(g => g.isActive).flatMap(g => [...(g.baseRules ?? []), ...(g.complexRules ?? []), ...(g.handlerRules ?? [])]).filter(r => r.triggerType === 'saving-throw');
  const one = await saves(1);
  assert.ok(rules.length > 100, 'the shipped rules are loaded');
  assert.ok(one.tests <= rules.length, `${one.tests} checks for ${rules.length} rules`);
});

test('an area spell: ten saves cost ten times one save, and change nothing without a matching rule', async () => {
  const one = await saves(1), ten = await saves(10);
  assert.equal(ten.tests, one.tests * 10);
  assert.equal(ten.changes, 0);
});
