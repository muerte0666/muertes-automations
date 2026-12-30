// Sender identities come from Foundry's query metadata or socket callback,
// never from fields supplied inside the request payload.
let approvalQueue = Promise.resolve();
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const string = v => typeof v === 'string' && v.length > 0 && v.length <= 512;
const list = v => Array.isArray(v) && v.length <= 100;
const schemas = {
  addEmbeddedItem: {actorUuid:string,itemUuid:string,data:object},
  createEmbeddedItem: {actorUuid:string,data:object},
  deleteEmbeddedItem: {itemUuid:string}, updateEmbeddedItem: {itemUuid:string,data:object},
  decreaseCondition: {actorUuid:string,conditionSlug:string,options:object},
  increaseCondition: {actorUuid:string,conditionSlug:string,options:object},
  toggleCondition: {actorUuid:string,conditionSlug:string,options:object},
  addCondition: {actorUuid:string,conditionSlug:string,options:object},
  removeCondition: {actorUuid:string,conditionSlug:string},
  rollSave: {actorUuid:string,save:string,args:object},
  deleteChatMessage: {chatMessageUuid:string},
  updateChatMessage: {chatMessageUuid:string,tokenId:string,reroll:object},
  promptChoice: {actorUuid:string,param:object},
  addItemToActor: {actorId:string,itemData:object,messageId:string},
  addItemsToActor: {actorId:string,itemData:list},
  removeEffect: {actorId:string,effect:string},
  removeConditionFromActor: {actorId:string,condition:string},
  addConditionToActor: {actorId:string,condition:string,messageId:string},
  increaseConditionToActor: {actorId:string,condition:string},
  decreaseConditionToActor: {actorId:string,condition:string},
  decreaseEffectForActor: {actorId:string,effect:string},
  increaseEffectForActor: {actorId:string,effect:string},
  'muertes-automations.actorRollSaveThrow': {target:string,save:string,params:object},
  createDocumentsParent: {parent:string,data:list},
  updateItem: {itemId:string,data:object}, deleteItem: {itemId:string},
  changeCarryTypeToWorn: {itemId:string},
  updateMessageContent: {messageId:string,content:v=>typeof v==='string'},
  updateMessageFlags: {messageId:string,flags:object}
};
const optional = new Set(['addEmbeddedItem.data','addItemToActor.messageId','addConditionToActor.messageId']);
const escape = v => String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// Embedded items inherit their permissions from the receiving actor.
export function embeddedItemSource(source) {
  const {ownership, permission, ...data} = source;
  return data;
}

export class AutomationDeclined extends Error {}

async function confirmAutomation(name, payload, user, documents) {
  const target = escape(documents[0].token?.name ?? documents[0].name ?? documents[0].documentName);
  const items = [payload.itemData ?? payload.data].flat().filter(object);
  let action = escape(name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase());
  if (name === 'addConditionToActor') action = `apply <strong>${escape(payload.condition)}</strong>`;
  if (['addItemToActor','addItemsToActor','createEmbeddedItem','createDocumentsParent'].includes(name)) {
    action = `add <strong>${items.map(item => escape(item.name || item.type || 'item')).join(', ')}</strong>`;
  }
  const approved = await foundry.applications.api.DialogV2.confirm({
    window: {title: 'Approve automation request'},
    content: `<p><strong>${escape(user.name)}</strong> wants to ${action} on <strong>${target}</strong>.</p>
      <details><summary>Request details</summary>
        <p>Affected documents: ${documents.map(doc => escape(doc.token?.name ?? doc.name ?? doc.uuid)).join(', ')}</p>
        <pre style="max-height:240px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere">${escape(JSON.stringify(payload,null,2))}</pre>
      </details>`,
    rejectClose: false,
    yes: {label: 'Approve', default: false},
    no: {label: 'Decline', default: true}
  });
  if (approved !== true) throw new AutomationDeclined('Automation request declined.');
}

export function validateRemotePayload(name, payload) {
  if(name==='sendGMNotification'){
    if(typeof payload!=='string'||payload.length>2000)throw Error('Invalid notification.');
    return payload;
  }
  const schema=Object.hasOwn(schemas,name)?schemas[name]:undefined;
  if (!schema || !object(payload)) throw Error('Unknown or malformed automation request.');
  if (JSON.stringify(payload).length>100000) throw Error('Automation request is too large.');
  const inspect=(value,depth=0)=>{
    if(depth>20)throw Error('Automation request is too deeply nested.');
    if(value&&typeof value==='object')for(const [key,child] of Object.entries(value)){
      if(key.split('.').some(k=>['__proto__','constructor','prototype','ownership','permission'].includes(k)))throw Error('Unsafe automation request field.');
      inspect(child,depth+1);
    }
  };
  inspect(payload);
  for(const key of Object.keys(payload))if(!Object.hasOwn(schema,key))throw Error(`Unexpected request field: ${key}`);
  for(const [key,check] of Object.entries(schema)){
    if(payload[key]===undefined&&optional.has(`${name}.${key}`))continue;
    if(!check(payload[key]))throw Error(`Invalid request field: ${key}`);
  }
  if(payload.save&&!['fortitude','reflex','will'].includes(payload.save))throw Error('Invalid saving throw.');
  if(payload.conditionSlug&&!Object.hasOwn(CONFIG.PF2E.conditionTypes??{},payload.conditionSlug))throw Error('Invalid condition.');
  return payload;
}

export async function authorizeRemote(name,payload,user) {
  if(!game.mau?.status.enabled || !user?.id || game.users.get(user.id)!==user || !user.active)throw Error('Unauthenticated automation request.');
  validateRemotePayload(name,payload);
  if(name==='sendGMNotification'){
    if(!game.user.isGM)throw Error('Notifications require a GM recipient.');
    return;
  }
  const documents=[];
  for(const key of ['actorUuid','actorId','itemUuid','itemId','chatMessageUuid','target','parent']){
    if(!payload[key])continue;
    // itemUuid is a read-only compendium source for addEmbeddedItem.
    if(key==='itemUuid'&&name==='addEmbeddedItem')continue;
    const doc=await fromUuid(payload[key]);
    const expected=key.startsWith('actor')||key==='target'||key==='parent'?'Actor':key.startsWith('item')?'Item':'ChatMessage';
    if(!doc||doc.documentName!==expected)throw Error('Automation target is missing or has the wrong document type.');
    documents.push(doc);
  }
  if(payload.messageId){const doc=game.messages.get(payload.messageId);if(!doc)throw Error('Automation message is missing.');documents.push(doc);}
  if(payload.reroll){
    for(const key of ['updateCondition','removeItem','addItem','deleteChatMessage']){
      if(!list(payload.reroll[key]))throw Error('Invalid reroll records.');
      for(const record of payload.reroll[key]){
        const uuid=key==='deleteChatMessage'?record:record?.actor;
        if(!string(uuid))throw Error('Invalid reroll target.');
        const doc=await fromUuid(uuid);if(!doc)throw Error('Reroll target is missing.');documents.push(doc);
      }
    }
  }
  if(!documents.length)throw Error('An automation target is required.');
  const action=name.startsWith('delete')?'delete':'update';
  if(documents.some(doc=>!doc.canUserModify(game.user,action)))throw Error('This recipient cannot modify the automation target.');
  if(user.isGM||documents.every(doc=>doc.canUserModify(user,action)))return;
  const approval = approvalQueue.then(() => confirmAutomation(name, payload, user, documents));
  approvalQueue = approval.catch(() => {});
  await approval;
}

export function secureQuery(name,handler) {
  return async(payload,{user}={})=>{
    await authorizeRemote(name,payload,user);
    return handler(payload);
  };
}
