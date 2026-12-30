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

test('Blood magic goes to the creature chosen in the popup', async () => {
  for (const [name, side] of [['bloodlineAberrant', 'opposition'], ['bloodlineAngelic', 'party']]) for (const self of [false, true]) {
    F.reset();
    const {hero, mm} = fight({type: 'spell', item: 'spirit-blast', trigger: 'spell-cast'}), other = new Actor({name: 'Other', type: 'npc', alliance: side});
    game.combat = {turns: [{actor: hero}, {actor: other, token: token(other)}, {actor: null}]};
    answer.wait = o => {
      const choices = [...o.content.matchAll(/<option([^>]*)>([^<]*)</g)].map(m => ({label: m[2], value: /value="([^"]*)"/.exec(m[1])?.[1] ?? m[2], dataset: {effect: /data-effect="([^"]*)"/.exec(m[1])[1]}}));
      const pick = choices.find(c => c.label === (self ? 'Self' : 'Other'));
      return o.buttons[0].callback({}, {}, {element: {querySelector: () => ({value: pick.value, selectedOptions: [pick]})}});
    };
    await mod[name](mm); await settle();
    assert.deepEqual([created('Hero').length, created('Other').length], self ? [1, 0] : [0, 1], `${name} ${self}`);
  }
});

test('a spell card with the bloodline text opens the blood magic popup', async () => {
  const {it, orc, ot, hero} = fight({type: 'spell', item: 'spirit-blast', trigger: 'spell-cast'});
  game.combat = {turns: [{actor: hero}, {actor: orc, token: ot}]};
  const cast = async content => mod.bloodlines({}, new mod.MessageForHandling(Object.assign(message({actor: hero, item: it, type: 'spell-cast'}), {content}), it, new Set(), {origin: {}}));
  const key = 'PF2E.SpecificRule.Sorcerer.Bloodline.';
  await cast('<p>Another spell</p>'); await settle();
  assert.equal(F.dialogs.length, 0);
  await cast(`<p>${game.i18n.localize(`${key}BloodMagicDescription.Title`)}</p><p>${game.i18n.localize(`${key}BloodMagicLabel.Aberrant`)}</p>`); await settle();
  assert.equal(F.dialogs.length, 1);
  assert.match(F.dialogs[0].content, /Orc/);
});

test('Blood magic does not tell a player about hidden enemies or names they do not know', async () => {
  const {hero, orc, ot, mm} = fight({type: 'spell', item: 'spirit-blast', trigger: 'spell-cast'}), ghost = new Actor({name: 'Ghost', type: 'npc', alliance: 'opposition'});
  F.settingsStore.set('pf2e.metagame_tokenSetsNameVisibility', true); ot.playersCanSeeName = false;
  game.combat = {turns: [{actor: hero}, {actor: orc, token: ot}, {actor: ghost, hidden: true, token: token(ghost)}]};
  game.user = player;
  await mod.bloodlineAberrant(mm); await settle();
  assert.doesNotMatch(F.dialogs[0].content, />(Ghost|Orc)/);
  assert.match(F.dialogs[0].content, /Unknown token/);
  game.user = gm;
  await mod.bloodlineAberrant(mm); await settle();
  assert.match(F.dialogs[1].content, /Orc[\s\S]*Ghost/);
});

test('the sustain reminder says how long an effect lasts', () => {
  const format = game.i18n.format;
  game.i18n.format = (key, data) => `${key.split('.').at(-1)} ${JSON.stringify(data ?? {})}`;
  try {
    assert.deepEqual([7200, 600, 60, 6, 3].map(s => mod.getRemainingDurationLabel(s, 0, 'turn-end')), ['MultipleHours {"hours":2}', 'MultipleMinutes {"minutes":10}', 'MultipleRounds {"rounds":10}', 'SingleRound {}', 'MultipleSeconds {"seconds":3}']);
  } finally { game.i18n.format = format; }
});

test('the sustain reminder of a hidden creature goes to the GM only, and names are plain text', () => {
  const {orc, hero} = fight(), effect = hero.add({name: 'Effect <b>x</b>', slug: 'x', live: {remainingDuration: {remaining: 60}}});
  for (const [hidden, whisper] of [[true, [gm.id]], [false, []]]) {
    log.length = 0;
    mod.createSustainMessage({name: 'Orc', actor: orc, hidden, token: {hidden: false}}, [effect]);
    const [chat] = chats();
    assert.deepEqual(chat.whisper ?? [], whisper);
    assert.doesNotMatch(chat.content, /<b>x/);
  }
});

test('Suffocating: death removes the effect and nothing touches it afterwards', async () => {
  for (const [degree, expected] of [[0, ['delete']], [1, ['update']], [2, ['update']]]) {
    F.reset();
    const {hero, mm} = fight(), effect = hero.add({name: 'Effect: Suffocating', slug: 'effect-suffocating', system: {badge: {value: 2}}});
    hero.saves = {fortitude: {roll: async () => ({degreeOfSuccess: degree})}};
    await mod.suffocatingEndTurn({}, mm); await settle();
    assert.deepEqual(log.filter(l => l[2] === effect.slug).map(l => l[0]), expected);
  }
});

test('Life Link: the card keeps its shape however often it is used and undone, names are plain text', async () => {
  const {hero, orc} = fight(), parse = foundry.utils.parseHTML, shown = [];
  hero.name = 'Hero <b>x</b>'; orc.name = 'Orc <b>x</b>';
  foundry.utils.parseHTML = html => { shown.push(html); return {}; };
  try {
    for (const selector of ['a.life-link', '.life-link-undo']) {
      const msg = message({actor: hero, flags: {[F.ID]: {hpTransfer: {source: orc.uuid, target: hero.uuid, value: 3}}}}), clicks = [];
      const content = {querySelector: () => null, append() {}, innerHTML: 'inside', outerHTML: '<div class="message-content">inside</div>'};
      const html = {querySelector: s => s === selector ? {addEventListener: (_e, f) => clicks.push(f)} : s === '.message-content' ? content : null};
      mod.moduleHooks.renderChatMessage.find(h => h.constructor.name === 'LifeLinkRenderMessageHook').listen(msg, html);
      await clicks[0]({});
      assert.equal(msg.content, 'inside');
    }
    for (const slug of ['effect-life-link', 'effect-share-life']) {
      hero.add({name: slug, slug, live: {}});
      Object.defineProperty(hero.items.contents.at(-1), 'origin', {value: orc});
      log.length = 0;
      await mod.moduleHooks.createChatMessage.find(h => h.constructor.name === 'LifeLinkMessageHook').listen(message({actor: hero, pf2e: {appliedDamage: {updates: [{path: 'system.attributes.hp.value', value: 8}]}}}));
      shown.push(...chats().map(c => c.content));
      assert.equal(chats().length, 1);
    }
  } finally { foundry.utils.parseHTML = parse; }
  assert.equal(shown.length, 4);
  for (const html of shown) assert.doesNotMatch(html, /<b>x/);
});

const flat = (name, msg) => mod.moduleHooks.preCreateChatMessage.find(h => h.constructor.name === name).listen(msg, {}, {}, game.user.id);
test('flat checks: a card without an actor is left alone', () => {
  F.settingsStore.set(`${F.ID}.flatCheck`, 'all');
  const msg = message({item: new Item({type: 'action', name: 'Stride', system: {slug: 'stride', traits: {value: []}}})});
  assert.doesNotThrow(() => flat('FlatHook', msg));
  assert.deepEqual(chats(), []);
});

test('flat checks: a whispered action does not give itself away', () => {
  F.settingsStore.set(`${F.ID}.flatCheck`, 'all');
  const {orc} = fight(); orc.name = 'Orc <b>x</b>'; orc.add(condition('grabbed'));
  const item = orc.add({type: 'action', name: 'Trick', slug: 'trick', system: {slug: 'trick', rules: [], traits: {value: ['manipulate']}}});
  for (const whisper of [[], [gm.id]]) {
    log.length = 0;
    const msg = message({actor: orc, item}); msg.whisper = whisper;
    flat('FlatHook', msg);
    const [, chat, options] = log.find(l => l[0] === 'chat');
    assert.deepEqual(chat.whisper ?? [], whisper);
    assert.equal(options?.messageMode, whisper.length ? undefined : 'public', 'a public mode would clear the whisper');
    assert.doesNotMatch(chat.content, /<b>x/);
  }
});

test('the combat tracker gets its skill initiative button once', async () => {
  const parse = foundry.utils.parseHTML, buttons = [];
  foundry.utils.parseHTML = html => ({html, addEventListener() {}});
  try {
    const enc = {id: 'combat', element: {querySelector: s => s.includes('COMBAT.RollNPC') ? {insertAdjacentElement: (_p, b) => buttons.push(b)} : buttons.find(b => b.html.includes(s.replace(/^\./, ''))) ?? null}};
    await F.fire('renderAbstractSidebarTab', enc); await F.fire('renderAbstractSidebarTab', enc);
  } finally { foundry.utils.parseHTML = parse; }
  assert.equal(buttons.length, 1);
});

test('a reroll can take back everything Demoralize and Feint did', async () => {
  for (const [name, outcome, options] of [['demoralize', 'failure', []], ['demoralize', 'success', ['feat:decry-thief']], ['feint', 'success', []], ['feint', 'criticalSuccess', []]]) {
    F.reset();
    const {hero, orc, msg, mm} = fight({trigger: 'skill-check', outcome, options});
    await mod.GlobalNamespace.ALL_FUNCTIONS[name]({}, mm); await settle();
    const made = [...hero.items.contents.slice(1), ...orc.items.contents].map(i => i.uuid).sort();
    assert.ok(made.length, name);
    assert.deepEqual(Object.values(msg.getFlag('pf2e', F.ID)?.addedItems ?? {}).sort(), made, `${name} ${outcome}`);
  }
});

test('the GM keeps note of what a player\'s roll added, so that a reroll can take it back', () => {
  const {orc, msg} = fight({trigger: 'attack-roll'});
  game.user = player;
  mod.addItemToActor(orc, {name: 'Effect: X', type: 'effect', system: {}}, msg.id);
  const [{type, payload}] = F.emitted;
  assert.equal(payload.messageId, msg.id);
  assert.doesNotThrow(() => mod.validateRemotePayload(type, payload));
  assert.doesNotThrow(() => mod.validateRemotePayload(type, {actorId: orc.uuid, itemData: {}}));
});

test('rules ask for items by a name that pf2e can produce', () => {
  // pf2e slugs have no underscores, so "item:infectious_enthusiasm" never matches.
  const all = F.config.groups.flatMap(g => ['baseRules', 'complexRules', 'handlerRules'].flatMap(k => (g[k] ?? []).map(r => [g.name, JSON.stringify(r.predicate)])));
  assert.deepEqual(all.filter(([, p]) => /"(?:[a-z]+:)*item:(?:slug:)?[a-z-]*_/.test(p)), []);
  assert.doesNotMatch(F.source, /"item:[a-z-]+_[a-z_-]+"/);
});

test('tokens and combatants whose actor was deleted do not stop an automation', async () => {
  const {hero, orc, ht, ot, it, mm} = fight({trigger: 'damage-roll'}), lost = {...token(new Actor({name: 'Lost'}), 5), actor: null};
  lost.object = new foundry.canvas.placeables.Token(lost); F.scene.tokens.set('lost', lost);
  hero.attributes.reach = {base: 5}; hero.combatant = orc.combatant = {initiative: 5};
  const attack = message({actor: hero, token: ht, target: ot, item: it, type: 'attack-roll', content: '25'});
  messages.set(attack.id, attack);
  game.combat = {active: true, turns: [{actor: null}, {actor: hero}, {actor: orc}]};
  await assert.doesNotReject(mod.criticalSpecializationAxe({}, mm));
  assert.doesNotThrow(() => mod.extendSmite({}, mm));
  mm.item = {getFlag: () => ({gone: {id: 'deleted'}})};
  assert.doesNotThrow(() => mod.blazingArmoryDelete({}, mm));
});

test('the Shock rune does not tell a player about hidden tokens or names they do not know', async () => {
  const {ot, mm} = fight({trigger: 'damage-roll'});
  const ghost = token(new Actor({name: 'Ghost', type: 'npc'}), 5), goblin = token(new Actor({name: 'Goblin', type: 'npc'}), 5);
  ghost.hidden = true; goblin.playersCanSeeName = ot.playersCanSeeName = false;
  F.settingsStore.set('pf2e.metagame_tokenSetsNameVisibility', true);
  mm.roll = {instances: [{options: {flavor: 'electricity'}, total: 4}]};
  game.user = player;
  await mod.weaponShockRune({}, mm);
  assert.doesNotMatch(F.dialogs[0].content, />(?:Ghost|Goblin|Orc)/);
  assert.match(F.dialogs[0].content, /Unknown token/);
  game.user = gm;
  await mod.weaponShockRune({}, mm);
  assert.match(F.dialogs[1].content, /Ghost/);
});

test('the DC of sickened is not written to a condition that is gone by then', async () => {
  F.settingsStore.set(`${F.ID}.conditionDC`, true);
  const {hero} = fight(), sick = hero.add(condition('sickened'));
  answer.prompt = async () => { await sick.delete(); return 20; };
  await F.fire('createItem', sick, {}, 'someone');
  assert.deepEqual(log.filter(l => l[0] === 'update'), []);
  const again = hero.add(condition('sickened'));
  answer.prompt = 20;
  await F.fire('createItem', again, {}, 'someone'); await settle();
  assert.equal(again.getFlag(F.ID, 'dc'), 20);
  F.settingsStore.delete(`${F.ID}.conditionDC`);
});

test('effect lines are drawn once, also when a token is refreshed twice in a row', async () => {
  const chain = target => new Proxy(target, {get: (t, k, r) => k in t || typeof k === 'symbol' ? Reflect.get(t, k, r) : () => r});
  class Container { constructor() { this.children = []; this.position = {set() {}}; this.anchor = {set() {}}; return chain(this); } addChild(c) { this.children.push(c); c.parent = this; return c; } removeChildren() { this.children = []; } destroy() { const all = this.parent?.children, i = all?.findIndex(c => c === this || c.key === this.key) ?? -1; if (i >= 0) all.splice(i, 1); } then = undefined; key = Math.random(); tokenId = undefined; specialLayer = undefined; }
  const saved = {PIXI: globalThis.PIXI, containers: foundry.canvas.containers, iface: canvas.interface, high: canvas.tokens.highlightObjects, config: CONFIG.Canvas.objectBorderThickness, style: CONFIG.canvasTextStyle};
  globalThis.PIXI = {Graphics: Container}; foundry.canvas.containers = {PreciseText: class extends Container { constructor(text) { super(); this.text = text; } }};
  canvas.interface = new Container(); canvas.tokens.highlightObjects = true; CONFIG.Canvas.objectBorderThickness = 4; CONFIG.canvasTextStyle = {clone: () => ({})};
  try {
    const {orc, ot, ht} = fight();
    orc.add({name: 'Held', slug: 'held', system: {context: {origin: {token: ht.uuid}}, rules: [{key: 'GrantItem', flag: 'grabbed'}]}});
    const drawn = Object.assign(ot.object, {visible: true, layer: new Container()});
    F.settingsStore.set(`${F.ID}.showEffectRelationship`, 'always');
    await Promise.all([1, 2].map(() => mod.refreshEffects(drawn, {redrawEffects: true})));
    assert.equal(canvas.interface.children.length, 1);
    await Promise.all([1, 2].map(() => mod.drawAdditionalLine.call(drawn, () => {})));
    assert.equal(drawn.layer.children.length, 1);
  } finally {
    F.settingsStore.delete(`${F.ID}.showEffectRelationship`);
    globalThis.PIXI = saved.PIXI; foundry.canvas.containers = saved.containers; canvas.interface = saved.iface; canvas.tokens.highlightObjects = saved.high; CONFIG.Canvas.objectBorderThickness = saved.config; CONFIG.canvasTextStyle = saved.style;
  }
});

test('Regalia goes to the chosen token, not to another creature made from the same actor', async () => {
  const {hero, ht, ot, it} = fight(), base = new Actor({name: 'Guard', type: 'npc'}), copy = new Actor({name: 'Guard Two', type: 'npc'});
  copy.id = base.id; game.actors.set(base.id, base); token(copy, 5);
  const link = 'Compendium.pf2e-thaum-vuln.thaumaturge-effects.Item.gEfHdas8he98C9rR';
  F.documents[link] = {type: 'effect', name: 'Effect: Regalia', system: {slug: 'effect-regalia', rules: []}};
  answer.wait = F.pressOk;
  await mod.messageRegaliaIntensify(message({actor: hero, token: ht, target: ot, item: it, type: 'attack-roll', outcome: 'success', options: ['self:effect:regalia-intensify-vulnerability', 'target:mark:exploit-vulnerability']})); await settle();
  delete F.documents[link];
  assert.deepEqual([base.items.size, copy.items.size], [0, 1]);
});

test('a creature on a scene the GM is not looking at does not cause errors', async () => {
  const {hero, orc, ht, ot, mm} = fight();
  ht.object = null;
  assert.equal(mod.distanceIsCorrect(ht, ot, 10), false);
  assert.equal(mod.distanceIsCorrect(undefined, ot, 10), false);
  assert.equal(mod.distanceIsCorrect(ht, ot, null), true);
  const spell = {rolled: 0, loadVariant() { return this; }, async rollDamage() { this.rolled++; }};
  hero.add({name: 'Agitate', slug: 'agitate', _stats: {compendiumSource: 'Compendium.muertes-automations.effects.Item.NXzdAozn7oODIdai'}, system: {context: {origin: {item: 'spell'}}}});
  const find = globalThis.fromUuid; globalThis.fromUuid = async u => u === 'spell' ? spell : find(u);
  answer.confirm = true;
  try { await mod.agitateInformation({}, mm); } finally { globalThis.fromUuid = find; }
  assert.equal(spell.rolled, 1);
});
