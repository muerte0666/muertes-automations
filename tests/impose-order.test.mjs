import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from './foundry.mjs';
await F.start();

test('Impose Order sets every damage die to its fixed value, without the old global Die class', async () => {
  const die = (faces, result) => ({constructor: {name: 'Die'}, faces, results: [{result, active: true}]});
  const d6 = die(6, 1), d8 = die(8, 8), plus = {constructor: {name: 'OperatorTerm'}, operator: '+'};
  const instance = {constructor: {name: 'DamageInstance'}, terms: [{constructor: {name: 'Grouping'}, term: {operands: [d6, plus]}}, d8]};
  let evaluated = 0;
  const roll = {terms: [{rolls: [instance]}], total: 9, async evaluate() { evaluated++; }};
  await F.mod.GlobalNamespace.ALL_FUNCTIONS.imposeOrderPsy({}, {roll, messageId: 'none'});
  assert.equal(evaluated, 1);
  assert.deepEqual([d6.results[0].result, d8.results[0].result], [4, 5]);
});
