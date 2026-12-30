import test, {beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import * as F from './foundry.mjs';
const {mod, gm, player, answer, log, errors, Actor, Item, condition, token, message, messages, settle, created} = F;
await F.start();
beforeEach(() => { F.reset(); F.settingsStore.delete('pf2e.metagame_tokenSetsNameVisibility'); });

function fight({trigger, item = 'sword', type = 'weapon', options = [], outcome = 'success'} = {}) {
  const hero = new Actor({name: 'Hero', owner: 'player', items: [{type, slug: item}]}), orc = new Actor({name: 'Orc', type: 'npc', alliance: 'opposition'});
  const ht = token(hero), ot = token(orc, 5), it = hero.items.contents[0];
  const msg = message({actor: hero, token: ht, target: ot, item: it, type: trigger, outcome});
  const mm = new mod.MessageForHandling(msg, it, new Set([`outcome:${outcome}`, ...options]), {origin: {}});
  return {hero, orc, ht, ot, it, msg, mm};
}
const chats = () => log.filter(l => l[0] === 'chat').map(l => l[1]);

test('Dash of Herbs rolls its healing, with more dice at higher levels', async () => {
  for (const [level, type, formula] of [[6, 'confused', '(2d8+4)[healing]'], [14, 'confused', '(6d8+4)[healing]'], [9, 'injuries', '(3d10+4)[healing]']]) {
    F.reset();
    const {hero, mm} = fight({item: 'dash-of-herbs', type: 'feat'});
    hero.level = level; answer.wait = {type};
    await mod.dashOfHerbs({}, mm); await settle();
    assert.deepEqual(log.filter(l => l[0] === 'rollMessage').map(l => l[1]), [formula]);
  }
});

const flat = (name, msg) => mod.moduleHooks.preCreateChatMessage.find(h => h.constructor.name === name).listen(msg, {}, {}, game.user.id);
