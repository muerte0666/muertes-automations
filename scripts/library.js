import {ID} from "./conflicts.js";

export const GROUPS = Object.freeze({action:"Actions",feat:"Feats & Class Features",spell:"Spells",equipment:"Equipment",npc:"NPC Abilities",other:"Other"});

export function validateLibrary(groups) {
  if (!Array.isArray(groups)) throw new Error("An automation library must be an array of groups.");
  const ids=new Set();
  for (const g of groups) {
    if (!g || typeof g.uuid!=="string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(g.uuid) || ["__proto__","constructor","prototype"].includes(g.uuid) || ids.has(g.uuid)) throw new Error("Every automation needs a unique ID.");
    ids.add(g.uuid);
    if (typeof g.name!=="string" || !g.name.trim() || !Object.hasOwn(GROUPS,g.group) || typeof g.isActive!=="boolean") throw new Error("Each automation needs a name, category and enabled state.");
    for (const field of ["baseRules","complexRules","handlerRules"]) {
      if (!Array.isArray(g[field]??[])) throw new Error(`${g.name}: ${field} must be an array.`);
      for (const r of g[field]??[]) {
        if (!r || typeof r.triggerType!=="string" || !r.triggerType || !Array.isArray(r.predicate)) throw new Error(`${g.name}: invalid trigger or predicate.`);
        if (field==="handlerRules" && (typeof r.value!=="string" || !r.value)) throw new Error(`${g.name}: a handler is required.`);
        if (field==="complexRules" && !Array.isArray(r.values)) throw new Error(`${g.name}: complex rule values must be an array.`);
      }
    }
  }
  return groups;
}

const definition = group => {
  const {isActive,...rest}=group;
  const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])):value;
  return JSON.stringify(canonical(rest));
};

export function mergeLibrary(current,bundled,disabled=[],previous={}) {
  const next=structuredClone(current);
  for (const group of bundled) {
    if (!Object.hasOwn(next,group.uuid)) {
      next[group.uuid]=structuredClone(group);
      if (group.legacyPath && disabled.includes(group.legacyPath)) next[group.uuid].isActive=false;
    } else if ((previous[group.uuid]??[]).some(old=>definition(old)===definition(current[group.uuid]))) {
      next[group.uuid]={...structuredClone(group),isActive:current[group.uuid].isActive};
    }
  }
  return next;
}

function oldDisabledFiles() {
  // Read the superseded world's raw value without restoring a second setting.
  const entry=game.settings.storage.get("world").get(`${ID}.disabledFiles`);
  let value=entry?.value??entry;
  if (typeof value==="string") {try {value=JSON.parse(value);} catch {return [];}}
  return Array.isArray(value)?value:[];
}

function oldFrightened() {
  const entry=game.settings.storage.get("world").get(`${ID}.decreaseFrightened`);
  let value=entry?.value??entry;
  if(typeof value==="string"){try{value=JSON.parse(value);}catch{return undefined;}}
  return typeof value==="boolean"?value:undefined;
}

export async function migrateLibrary(config) {
  validateLibrary(config.groups);
  const current=game.settings.get(ID,"rulesV3");
  const schema=game.settings.get(ID,"automationSchema");
  const saved=game.settings.get(ID,"automationDefaults")??{};
  const previous=structuredClone(config.previousDefaults??{});
  for(const [id,group] of Object.entries(saved))previous[id]=[...(previous[id]??[]),group];
  const next=mergeLibrary(current,config.groups,schema<1?oldDisabledFiles():[],previous);
  if(schema<1&&!Object.hasOwn(current,"mauFrightened001")&&oldFrightened()!==undefined)next.mauFrightened001.isActive=oldFrightened();
  // Preserve all existing rule edits, disabled states and custom groups.
  if (JSON.stringify(next)!==JSON.stringify(current)) await game.settings.set(ID,"rulesV3",next);
  if (schema<1) await game.settings.set(ID,"automationSchema",1);
  const defaults=Object.fromEntries(config.groups.map(g=>[g.uuid,g]));
  if(JSON.stringify(saved)!==JSON.stringify(defaults))await game.settings.set(ID,"automationDefaults",defaults);
  await game.settings.set(ID,"ruleVersion3",config.version);
}
