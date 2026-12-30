// Foundry and pf2e stand-in: just enough to run the bundled script and every handler in Node.
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
const at = p => fileURLToPath(new URL(p, import.meta.url));
export const ID = 'muertes-automations';
export const source = fs.readFileSync(at('../scripts/automation.js'), 'utf8');
export const config = JSON.parse(fs.readFileSync(at('../rules/config.json'), 'utf8'));
export const documents = JSON.parse(fs.readFileSync(at('./fixtures/documents.json'), 'utf8'));

const plain = v => v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
const get = (o, path) => path.split('.').reduce((n, k) => n?.[k], o);
function set(o, path, v) { const keys = path.split('.'), last = keys.pop(); let n = o; for (const k of keys) n = n[k] = plain(n[k]) || Array.isArray(n[k]) ? n[k] : {}; n[last] = v; return true; }
const expand = o => { if (Array.isArray(o)) return o.map(expand); if (!plain(o)) return o; const r = {}; for (const [k, v] of Object.entries(o)) { const e = expand(v); set(r, k, plain(e) && plain(get(r, k)) ? merge(get(r, k), e) : e); } return r; };
export function merge(a, b, {inplace = true} = {}) { if (!inplace) a = clone(a); for (const [k, v] of Object.entries(expand(b))) a[k] = plain(a[k]) && plain(v) ? merge(a[k], v) : v; return a; }
const clone = v => Array.isArray(v) ? v.map(clone) : plain(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clone(x)])) : v;
const flatten = (o, p = '') => Object.assign({}, ...Object.entries(o).map(([k, v]) => plain(v) && Object.keys(v).length ? flatten(v, `${p}${k}.`) : {[p + k]: v}));
const slugify = s => String(s).toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export class Collection extends Map {
  get contents() { return [...this.values()]; }
  [Symbol.iterator]() { return this.values(); }
  filter(f) { return this.contents.filter(f); } find(f) { return this.contents.find(f); } some(f) { return this.contents.some(f); } every(f) { return this.contents.every(f); }
  map(f) { return this.contents.map(f); } reduce(f, i) { return this.contents.reduce(f, i); }
}
let ids = 0;
const randomID = () => `id${String(++ids).padStart(14, '0')}`;

/** Everything the code changed, in order: ['create'|'update'|'delete'|'chat'|..., ...]. */
export const log = [];
export const errors = [];
export const dialogs = [];
/** Answer for DialogV2.wait/confirm/prompt; set by a test. */
export const answer = {wait: null, confirm: false, prompt: null};
/** Press the first button of a dialog, with the first choice in every list. */
export function pressOk(o) {
  const lists = Object.fromEntries([...(o.content ?? '').matchAll(/<select[^>]*?(?:id|name)="(\w+)"[^>]*>([\s\S]*?)<\/select>/g)].map(m => { const values = [...m[2].matchAll(/value="?([^">\s]+)/g)].map(v => v[1]); return [m[1], {value: values[0], selectedOptions: values.slice(0, 1).map(value => ({value})), options: values.map((value, i) => ({value, selected: !i})), checked: true, valueAsNumber: Number(values[0])}]; }));
  const element = {querySelector: q => lists[q.replace(/^#|^\[name="?|"?\]$/g, '')] ?? {value: '1', checked: true, valueAsNumber: 1, selectedOptions: [], options: []}, querySelectorAll: () => []};
  const button = o.buttons?.[0] ?? o.ok, form = {...element, elements: new Proxy(lists, {get: (t, k) => t[k] ?? {value: '1', valueAsNumber: 1, checked: true}})};
  return button?.callback ? button.callback({}, {form}, {element, form}) : button?.action;
}
const registry = new Map();
const PERSISTENT = {system: {persistent: null}};

export class Item {
  constructor(data, parent) {
    this._source = clone(data); this._source._id ??= randomID(); this.parent = this.actor = parent ?? null;
    this.id = this._id = this._source._id; this.uuid = parent ? `${parent.uuid}.Item.${this.id}` : data.uuid; this.documentName = 'Item';
    this._stats = this._source._stats ??= {compendiumSource: null}; this.flags = this._source.flags ??= {}; this.rules = [];
    Object.assign(this, data.live ?? {});
  }
  get type() { return this._source.type; } get name() { return this._source.name; } get img() { return this._source.img; } get system() { return this._source.system; }
  get slug() { return this.system.slug ?? slugify(this.name); } get sourceId() { return this._source._stats?.compendiumSource ?? null; }
  get value() { return this.system.value?.value ?? null; } get badge() { return this.system.badge ?? null; } get level() { return this.system.level?.value ?? 1; } get rank() { return this.level; }
  get isLocked() { return false; } get active() { return true; } get isMelee() { return true; } get isRanged() { return false; } get quantity() { return this.system.quantity ?? 1; }
  get traits() { return new Set(this.system.traits?.value ?? []); } get isEquipped() { return true; } get isWorn() { return true; } get isHeld() { return true; } get spellcasting() { return this.type === 'spell' ? {tradition: 'arcane', attribute: 'cha', statistic: {dc: {value: 20}, attributeModifier: {value: 4}}} : null; }
  get attribute() { return 'cha'; } get origin() { return null; } get baseType() { return this.system.baseItem ?? null; } get group() { return this.system.group ?? null; } get handsHeld() { return 1; }
  isOfType(...t) { return t.includes(this.type); } getFlag(s, k) { return get(this.flags, `${s}.${k}`); } async setFlag(s, k, v) { return this.update({[`flags.${s}.${k}`]: v}); } async unsetFlag(s, k) { return this.update({[`flags.${s}.${k}`]: undefined}); }
  toObject() { return clone(this._source); } updateSource(d) { merge(this._source, d); } getRollOptions(p = 'item') { return [`${p}:${this.slug}`, `${p}:slug:${this.slug}`, `${p}:type:${this.type}`]; } getOriginData() { return {uuid: this.uuid, rollOptions: this.getRollOptions('origin:item')}; }
  canUserModify(u) { return u.isGM || !!this.parent?.canUserModify(u); } testUserPermission(u) { return this.canUserModify(u); }
  async update(d) { log.push(['update', this.parent?.name, this.slug, clone(d)]); merge(this._source, d); return this; }
  async delete() { log.push(['delete', this.parent?.name, this.slug]); this.parent?.items.delete(this.id); return this; }
  async increase() { return this.update({'system.badge.value': (this.badge?.value ?? 0) + 1}); } async decrease() { return this.update({'system.badge.value': (this.badge?.value ?? 0) - 1}); }
  async toMessage() { log.push(['message', this.slug]); } async toChat() { return this.toMessage(); } clone(d) { return new Item(merge(this.toObject(), d ?? {}), this.parent); }
}
export class Actor {
  constructor({name, type = 'character', alliance = 'party', owner = null, items = [], options = [], hp = {value: 20, max: 30, temp: 0}, parties = []}) {
    Object.assign(this, {name, type, alliance, owner, id: `actor${name.replace(/\W/g, '')}`.padEnd(16, '0'), documentName: 'Actor', level: 5, options, _parties: parties, combatant: null, token: null, img: 'x.webp', flags: {}, isToken: false, synthetics: {}});
    this.uuid = `Actor.${this.id}`; this.items = new Collection(); registry.set(this.uuid, this);
    const mod = {mod: 3}; this.abilities = {str: mod, dex: mod, con: mod, int: mod, wis: mod, cha: mod};
    this.system = {attributes: {hp, immunities: [], weaknesses: [], resistances: [], ac: {value: 20}, classDC: {value: 21}}, abilities: this.abilities, details: {level: {value: 5}}, actions: [], exploration: [], resources: {heroPoints: {value: 1, max: 3}, focus: {value: 1, max: 1}}, traits: {value: []}, skills: Object.fromEntries(['acrobatics', 'arcana', 'athletics', 'crafting', 'deception', 'diplomacy', 'intimidation', 'medicine', 'nature', 'occultism', 'performance', 'religion', 'society', 'stealth', 'survival', 'thievery'].map(s => [s, {rank: 3}])), proficiencies: {defenses: {unarmored: {value: 2}, light: {value: 4}}}, movement: {speeds: {land: {value: 25}}}};
    this.attributes = {...this.system.attributes, shield: {itemId: 'none', icon: 's.webp', raised: true}, classDC: {value: 21}}; this.signature = `sig-${this.id}`; this.primaryUser = null; this.hitPoints = hp; this.rollOptions = {all: Object.fromEntries(options.map(o => [o, true]))};
    this.classDC = {dc: {value: 21}, value: 21}; this.spellcasting = new Collection(); this.spellcasting.collections = new Collection(); this.conditions = {bySlug: s => this.itemTypes.condition.filter(c => c.slug === s), active: []};
    const stat = {roll: async p => { log.push(['roll', this.name, clone({...p, item: p?.item?.uuid, origin: p?.origin?.uuid})]); return {degreeOfSuccess: 1, total: 10}; }, dc: {value: 20}, rank: 3, mod: 10};
    this.saves = {fortitude: stat, reflex: stat, will: stat}; this.skills = Object.fromEntries(Object.keys(this.system.skills).map(s => [s, stat])); this.perception = stat; this.sheet = {rendered: false, render() {}, close() {}};
    this.getStatistic = () => stat; this.heldShield = null; this.primaryUpdater = null; this.traits = new Set(); this.heldItems = []; this.inventory = this.items;
    for (const i of items) this.add(i);
  }
  add(data) { const i = data instanceof Item ? data : new Item({type: 'effect', name: data.name ?? data.slug, ...clone(data), system: {slug: data.slug ?? null, rules: [], traits: {value: []}, duration: {value: -1, unit: 'unlimited'}, start: {value: 0}, ...(data.system ?? {})}, live: data.live}, this); i.parent = i.actor = this; registry.set(i.uuid, i); this.items.set(i.id, i); return i; }
  get itemTypes() { return new Proxy({}, {get: (_t, k) => this.items.filter(i => i.type === k)}); } get parties() { return new Set(this._parties); } get hasPlayerOwner() { return !!this.owner; } get itemTypesList() { return []; }
  isOfType(...t) { return t.some(x => x === this.type || x === 'creature' && ['character', 'npc', 'familiar'].includes(this.type)); } isEnemyOf(a) { return a.alliance !== this.alliance; } isAllyOf(a) { return a !== this && a.alliance === this.alliance; }
  getRollOptions() { return [...this.options, ...this.items.map(i => `self:${i.type}:${i.slug.replace(/^(spell-)?effect-/, '')}`)]; } getSelfRollOptions(p = 'self') { return this.getRollOptions().map(o => o.replace(/^self/, p)); }
  canUserModify(u) { return u.isGM || u.id === this.owner; } testUserPermission(u) { return this.canUserModify(u); } getActiveTokens() { return this.tokens ?? []; } hasCondition(...s) { return s.some(x => this.getCondition(x)); } getCondition(s) { return this.itemTypes.condition.find(c => c.slug === s) ?? null; }
  getResource() { return null; } getFlag(s, k) { return get(this.flags, `${s}.${k}`); } async setFlag(s, k, v) { return this.update({[`flags.${s}.${k}`]: v}); } async unsetFlag() {} getContextualClone() { return this; } isImmuneTo() { return false; }
  async update(d) { log.push(['updateActor', this.name, clone(d)]); merge(this, d); return this; }
  async createEmbeddedDocuments(_t, list) { return list.map(d => { log.push(['create', this.name, d.system?.slug ?? slugify(d.name), clone(d)]); return this.add(new Item({...clone(d), _id: randomID()}, this)); }); }
  async deleteEmbeddedDocuments(_t, list) { for (const id of list) await this.items.get(id)?.delete(); } async updateEmbeddedDocuments(_t, list) { for (const d of list) await this.items.get(d._id)?.update(d); }
  async increaseCondition(slug, {value, max} = {}) { const c = this.getCondition(slug); log.push(['increase', this.name, slug, value, max]); if (c) c._source.system.value.value = Math.min(c.value + (value ?? 1), max ?? 99); else this.add(condition(slug, value ?? 1)); }
  async decreaseCondition(slug, {forceRemove} = {}) { const c = this.getCondition(slug); log.push(['decrease', this.name, slug, !!forceRemove]); if (!c) return; if (forceRemove || !(c.value > 1)) this.items.delete(c.id); else c._source.system.value.value--; }
  async toggleRollOption(d, o) { log.push(['toggle', this.name, o]); this.rollOptions.all[o] = !this.rollOptions.all[o]; } async toggleInvested(id) { log.push(['invest', this.name, id]); } async applyDamage(p) { log.push(['damage', this.name]); } async changeCarryType(i, o) { log.push(['carry', this.name, i.slug, o]); }
}
const VALUED = new Set(['clumsy', 'doomed', 'drained', 'dying', 'enfeebled', 'frightened', 'sickened', 'slowed', 'stunned', 'stupefied', 'wounded', 'cursebound']);
export const condition = (slug, value = 1) => new Item({type: 'condition', name: slug, uuid: `Compendium.pf2e.conditionitems.Item.${slug}`, _stats: {compendiumSource: `Compendium.pf2e.conditionitems.Item.${slug}`}, system: {slug, value: {isValued: VALUED.has(slug), value: VALUED.has(slug) ? value : null}, ...clone(PERSISTENT.system)}});

class PlaceableToken { constructor(doc) { this.document = doc; this.actor = doc.actor; this.name = doc.name; this.scene = doc.scene; this.center = doc.center; } distanceTo(o) { return Math.hypot(this.document.x - o.document.x, this.document.y - o.document.y); } setTarget() {} control() {} release() {} }
export function token(actor, x = 0, y = 0) {
  const t = {id: `token${actor.id}`, uuid: `Scene.scene1.Token.token${actor.id}`, documentName: 'Token', name: actor.name, actor, scene, x, y, center: {x, y}, elevation: 0, hidden: false, disposition: 1, texture: {src: 't.webp'}, playersCanSeeName: true, flags: {}, combatant: null, auras: new Map([['champions-aura', {containsToken: () => true}]]), getFlag() {}, async setFlag() {}, async update(d) { log.push(['updateToken', actor.name, d]); }, canUserModify: u => actor.canUserModify(u)};
  t.object = new PlaceableToken(t); actor.tokens = [t.object]; scene.tokens.set(t.id, t); registry.set(t.uuid, t); return t;
}
export const scene = {id: 'scene1', uuid: 'Scene.scene1', tokens: new Collection(), grid: {distance: 5, size: 100}, async createEmbeddedDocuments(t, d) { log.push(['scene', t]); return d; }};

// pf2e predicate semantics.
function test(stmt, options) {
  if (typeof stmt === 'string') return options.has(stmt);
  const num = v => typeof v === 'number' ? v : Number([...options].find(o => o.startsWith(`${v}:`))?.slice(v.length + 1) ?? NaN);
  const op = {and: v => v.every(s => test(s, options)), or: v => v.some(s => test(s, options)), nand: v => !v.every(s => test(s, options)), nor: v => !v.some(s => test(s, options)), xor: v => v.filter(s => test(s, options)).length === 1, not: v => !test(v, options), if: () => !test(stmt.if, options) || test(stmt.then, options), then: () => true,
    eq: ([a, b]) => options.has(`${a}:${b}`), gt: ([a, b]) => num(a) > num(b), gte: ([a, b]) => num(a) >= num(b), lt: ([a, b]) => num(a) < num(b), lte: ([a, b]) => num(a) <= num(b)};
  return Object.entries(stmt).every(([k, v]) => { if (!op[k]) throw Error(`Unknown predicate operator ${k}`); return op[k](v); });
}
export const matches = (predicate, options) => predicate.every(s => test(s, new Set(options)));

const listeners = new Map();
globalThis.Hooks = {on(n, f) { listeners.set(n, [...(listeners.get(n) ?? []), f]); return ids++; }, once(n, f) { return this.on(n, f); }, off() {}, call() { return true; }, callAll() { return true; }};
/** Fire a hook and wait for its listeners; returns their results. */
export async function fire(name, ...args) { const out = []; for (const f of listeners.get(name) ?? []) out.push(await f(...args)); return out; }
class App { static DEFAULT_OPTIONS = {}; static PARTS = {}; async render() { return this; } _onRender() {} async close() {} }
class Roll { constructor(f) { this.formula = this._formula = String(f); this.terms = []; this.dice = []; this.options = {}; } async evaluate() { this.total = 7; return this; } evaluateSync({strict = true} = {}) { if (strict && /\dd\d|\)d\d/.test(this.formula)) throw Error('Dice cannot be rolled synchronously'); this.total = 7; return this; } async toMessage(d) { log.push(['rollMessage', this.formula, d]); return {}; } static async create() {} }
class DamageRoll extends Roll {} class CheckRoll extends Roll {}
globalThis.foundry = {
  applications: {api: {ApplicationV2: App, HandlebarsApplicationMixin: B => class extends B {}, DialogV2: {wait: async o => { dialogs.push(o); return typeof answer.wait === 'function' ? answer.wait(o) : answer.wait; }, confirm: async o => { dialogs.push(o); return typeof answer.confirm === 'function' ? answer.confirm(o) : answer.confirm; }, prompt: async o => { dialogs.push(o); return typeof answer.prompt === 'function' ? answer.prompt(o) : answer.prompt; }}}, handlebars: {renderTemplate: async () => ''}, sidebar: {apps: {ModuleManagement: {SETTING: 'moduleConfiguration'}}}, instances: new Map(), ux: {TextEditor: {implementation: {enrichHTML: async s => s}}}},
  documents: {collections: {CompendiumCollection: class {}}, TokenDocument: class {}}, abstract: {Document: Object, DataModel: class {}}, data: {fields: {}}, canvas: {placeables: {Token: PlaceableToken}}, dice: {terms: {}},
  utils: {deepClone: clone, mergeObject: merge, getProperty: get, setProperty: set, flattenObject: flatten, expandObject: expand, randomID, duplicate: clone, isEmpty: o => !o || !Object.keys(o).length, debounce: f => () => f(), escapeHTML: s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`), parseHTML: () => ({addEventListener() {}, querySelector() { return null; }}), Semaphore: class { async add(f, ...a) { return f(...a); } }, fromUuidSync: u => globalThis.fromUuidSync(u), hasProperty: (o, p) => get(o, p) !== undefined, parseUuid: u => ({id: u.split('.').at(-1)})}
};
const lookup = u => { if (registry.has(u)) return registry.get(u); const d = documents[u] ?? documents[u?.replace(/^(Compendium\.[\w-]+\.[\w-]+)\.(\w{16})$/, '$1.Item.$2')] ?? documents[u?.replace(/^(Compendium\.[\w-]+\.[\w-]+)\.(\w{16})$/, '$1.Macro.$2')]; if (!d) return null; return d.type && u.includes('.') && !('command' in d) ? new Item({...clone(d), uuid: u}) : {...d, execute() { log.push(['macro', u]); }, toObject: () => clone(d)}; };
globalThis.fromUuid = async u => lookup(u); globalThis.fromUuidSync = u => lookup(u);
globalThis.Math.clamp = (v, a, b) => Math.min(Math.max(v, a), b); globalThis.Number.isNumeric = v => v !== null && v !== undefined && v !== '' && !Array.isArray(v) && Number.isFinite(Number(v));
Object.assign(globalThis, {Roll, Macro: class { constructor(d) { Object.assign(this, d); this.ownership = {}; } execute() { log.push(['macro', this.name]); } static async create() {} }, CONST: {CHAT_MESSAGE_STYLES: {OTHER: 0, OOC: 1, IC: 2, EMOTE: 3}, DOCUMENT_OWNERSHIP_LEVELS: {OWNER: 3, OBSERVER: 2, NONE: 0}, TOKEN_DISPOSITIONS: {FRIENDLY: 1, NEUTRAL: 0, HOSTILE: -1}}, canvas: {ready: true, scene, tokens: {placeables: [], controlled: []}, grid: {size: 100, distance: 5}, templates: {}, dimensions: {distance: 5, size: 100}},
  ChatMessage: {create: async (d, o) => { log.push(['chat', d, o]); return {id: randomID(), ...d}; }, getWhisperRecipients: () => [gm], getSpeaker: o => ({alias: o?.actor?.name})}, window: globalThis, $: () => ({find: () => ({each() {}, append() {}, on() {}, hide() {}}), each() {}}), document: {createElement: () => ({}), querySelector: () => null}});
globalThis.libWrapper = {register() {}};
globalThis.ui = {notifications: {info: m => log.push(['notify', m]), warn: m => log.push(['notify', m]), error: m => log.push(['notify', m])}, chat: {element: {querySelector: () => null}}};

export const emitted = [];
let socketHandler;
class User { constructor(id, name, isGM) { Object.assign(this, {id, name, isGM, active: true, targets: new Targets(), settings: {}, character: null}); } async query(name, data) { emitted.push({query: name, data, to: this.id}); const asker = game.user; game.user = this; try { return await CONFIG.queries[name]?.(data, {user: asker}); } finally { game.user = asker; } } hasRole() { return this.isGM; } can() { return true; } }
class Targets extends Set { first() { return [...this][0]; } filter(f) { return [...this].filter(f); } map(f) { return [...this].map(f); } some(f) { return [...this].some(f); } get ids() { return [...this].map(t => t.document.id); } }
export const gm = new User('gm', 'GM', true), player = new User('player', 'Robin', false), other = new User('other', 'Mallory', false);
const users = new Collection([gm, player, other].map(u => [u.id, u])); users.activeGM = gm; users.players = [player, other];
const settings = new Map(), definitions = new Map();
export const settingsStore = settings;
export const messages = new Collection();
const spellcastingEntry = class {}; spellcastingEntry.prototype.cast = async () => {};
globalThis.CONFIG = {queries: {},  Dice: {rolls: [DamageRoll, CheckRoll]}, Item: {documentClass: Object.assign(class extends Item {}, {createDocuments: async (d, {parent}) => parent.createEmbeddedDocuments('Item', d)})}, Canvas: {polygonBackends: {move: {testCollision: () => false}, sight: {testCollision: () => false}}}, Token: {objectClass: class { _refreshVisibility() {} }}, PF2E: {conditionTypes: Object.fromEntries([...VALUED, 'blinded', 'concealed', 'dazzled', 'fatigued', 'fleeing', 'grabbed', 'immobilized', 'invisible', 'off-guard', 'paralyzed', 'persistent-damage', 'prone', 'restrained', 'unconscious', 'hidden', 'undetected'].map(s => [s, s])), damageTypes: {}, resistanceTypes: {fire: 'Fire', cold: 'Cold'}, weaknessTypes: {}, immunityTypes: {}, skills: {}, magicTraditions: {arcane: 'Arcane', divine: 'Divine', occult: 'Occult', primal: 'Primal'}, Item: {documentClasses: {spellcastingEntry}}, spellTraits: {}, actionTraits: {}}, time: {roundTime: 6}};
globalThis.game = {
  user: gm, get userId() { return this.user.id; }, users, system: {id: 'pf2e'}, release: {generation: 14}, time: {worldTime: 1000, advance() {}}, combat: null, combats: new Collection(), actors: new Collection(), messages, macros: new Collection(), items: new Collection(), packs: new Collection(), scenes: new Collection([['scene1', scene]]), ready: true,
  modules: new Map([[ID, {version: 'test', active: true, id: ID}]]), i18n: {lang: 'en', localize: k => k, format: k => k, has: () => true},
  settings: {settings: definitions, register(m, k, d) { definitions.set(`${m}.${k}`, d); }, registerMenu() {}, get(m, k) { const key = `${m}.${k}`; return settings.has(key) ? settings.get(key) : definitions.get(key)?.default; }, async set(m, k, v) { settings.set(`${m}.${k}`, clone(v)); await fire('updateSetting', {key: `${m}.${k}`}); return v; }, storage: {get: () => new Map()}, sheet: {render() {}}},
  socket: {on(_n, f) { socketHandler = f; }, emit(_n, data) { emitted.push(data); }},
  pf2e: {RuleElements: {builtin: {ChoiceSet: class { async preCreate() {} }}, all: {}}, Predicate: {test: (p, o) => matches(p, o)}, ConditionManager: {getCondition: s => condition(s), async updateConditionValue(id, actor, v) { const c = actor.items.get(id); log.push(['conditionValue', actor.name, c.slug, v]); if (v) c._source.system.value.value = v; else actor.items.delete(id); }}, system: {sluggify: slugify}, actions: new Proxy(Object.assign(new Map(), {}), {get: (t, k) => k === 'get' ? () => ({use: async () => log.push(['action'])}) : async () => log.push(['action', k])}), Check: {roll: async () => ({}), rerollFromMessage: async () => {}}, settings: {variants: {}}}
};
/** Deliver what a player's client emitted to the GM's client. */
export async function deliver(data, sender) { const previous = game.user; game.user = gm; try { await socketHandler(data, sender.id); } finally { game.user = previous; } }

const names = [...source.matchAll(/^(?:async )?function (\w+)\(/gm)].map(m => m[1]).concat(['GlobalNamespace', 'GROUPS', 'schemas', 'optional', 'BASE_RULE_TARGET_HANDLERS', 'MessageForHandling', 'BaseRule', 'ComplexRule', 'HandlerRule', 'definition', 'runtime', 'requestedHandlers', 'features', 'moduleHooks', 'approvalQueue']);
globalThis.fetch = async () => ({ok: true, json: async () => clone(config), text: async () => JSON.stringify(config)});
export const mod = new Function(`${source}\n;return {${[...new Set(names)].filter(n => new RegExp(`(function|var|let|const|class) ${n}\\b`).test(source)).join(',')}}`)();
for (const e of ['error']) { const old = console[e]; console[e] = (...a) => errors.push(a.map(x => x?.stack ?? String(x)).join(' ')); process.on('exit', () => { console[e] = old; }); }
console.log = () => {}; console.warn = () => {};
let started;
export const start = () => started ??= (async () => { await fire('init'); await fire('setup'); game.actors = new Collection(); await fire('ready'); await game.mau.engine.initialize(); })();
/** Let promises that the code does not wait for finish. */
export const settle = async () => { for (let i = 0; i < 30; i++) await new Promise(r => setImmediate(r)); };
export function reset() { log.length = errors.length = dialogs.length = emitted.length = 0; answer.wait = null; answer.confirm = false; answer.prompt = null; game.user = gm; game.combat = null; messages.clear(); scene.tokens.clear(); for (const u of users) u.targets.clear(); registry.clear(); game.actors.clear(); }
export const created = name => log.filter(l => l[0] === 'create' && l[1] === name).map(l => l[3]);
let mids = 0;
/** A chat message as pf2e makes it. */
export function message({actor, token: t, target, item, type, options = [], outcome, domains = [], author = game.user, isReroll = false, rolls = [], content = '', pf2e = {}, flags = {}}) {
  const m = {id: `msg${++mids}`, author, actor, token: t, item, isReroll, rolls, content, speaker: {actor: actor?.id, token: t?.id}, documentName: 'ChatMessage', target: target ? {actor: target.actor, token: target} : null,
    flags: {pf2e: {...(type ? {context: {type, options, outcome, domains, dc: null}} : {}), origin: item ? {uuid: item.uuid, type: item.type, rollOptions: item.getRollOptions('origin:item')} : undefined, ...pf2e}, ...flags}, get isAuthor() { return author === game.user; }, isCheckRoll: true, isDamageRoll: type === 'damage-roll',
    getFlag(s, k) { return get(this.flags, `${s}.${k}`); }, async setFlag(s, k, v) { return this.update({[`flags.${s}.${k}`]: v}); }, async unsetFlag(s, k) { delete this.flags[s]?.[k]; }, async update(d) { log.push(['updateMessage', this.id, clone(d)]); merge(this, d); return this; }, async delete() { log.push(['deleteMessage', this.id]); messages.delete(this.id); }, canUserModify: u => u.isGM || u === author, updateSource(d) { merge(this, d); }};
  if (!m.flags.pf2e.origin) delete m.flags.pf2e.origin;
  m.uuid = `ChatMessage.${m.id}`; messages.set(m.id, m); registry.set(m.uuid, m); return m;
}
