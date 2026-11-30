import {ID} from "./conflicts.js";
import {GROUPS, validateLibrary} from "./library.js";
const {ApplicationV2,HandlebarsApplicationMixin}=foundry.applications.api;

export class AutomationsApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS={id:"mau-automations",classes:["mau","mau-library"],tag:"section",position:{width:1080,height:740},window:{title:"Muerte's Automation — Automations",resizable:true}};
  static PARTS={main:{template:`modules/${ID}/templates/automations.hbs`}};
  selected=null;
  filter="";
  category="all";
  scrollTop=0;
  library(){return game.settings.get(ID,"rulesV3");}
  async _prepareContext(){
    const library=this.library();
    const groups=Object.values(library).sort((a,b)=>a.name.localeCompare(b.name));
    if(!library[this.selected])this.selected=groups[0]?.uuid??null;
    const current=library[this.selected];
    const rules=current?[...(current.baseRules??[]),...(current.complexRules??[]),...(current.handlerRules??[])]:[];
    return {total:groups.length,enabled:groups.filter(g=>g.isActive).length,
      categories:Object.entries(GROUPS).map(([id,label])=>({id,label})),
      groups:groups.map(g=>({...g,categoryName:GROUPS[g.group],selected:g.uuid===this.selected})),
      current:current?{...current,categories:Object.entries(GROUPS).map(([id,label])=>({id,label,selected:id===current.group})),
        rules:rules.map(r=>({trigger:r.triggerType.replaceAll('-',' '),behavior:r.type==='handler'?'Resolve ability':(r.target??'Apply effect').replace(/([a-z])([A-Z])/g,'$1 $2'),conditions:r.predicate?.length??0})),
        json:JSON.stringify({baseRules:current.baseRules??[],complexRules:current.complexRules??[],handlerRules:current.handlerRules??[]},null,2)}:null};
  }
  _onRender(context,options){
    super._onRender(context,options);
    this.element.querySelector('[data-filter="search"]').value=this.filter;
    this.element.querySelector('[data-filter="category"]').value=this.category;
    this.element.querySelector('[data-filter="search"]').addEventListener("input",e=>{this.filter=e.target.value;this.filterRows();});
    this.element.querySelector('[data-filter="category"]').addEventListener("change",e=>{this.category=e.target.value;this.filterRows();});
    this.element.querySelectorAll('[data-select]').forEach(button=>button.addEventListener("click",()=>{this.selected=button.dataset.select;this.render({force:true});}));
    this.element.querySelectorAll('[data-enable]').forEach(input=>input.addEventListener("change",()=>this.toggle(input.dataset.enable,input.checked)));
    this.element.querySelector('[data-editor]')?.addEventListener("submit",e=>{e.preventDefault();this.save();});
    for(const action of ["export","import","new","restore"]){this.element.querySelector(`[data-action="${action}"]`)?.addEventListener("click",()=>this[action]());}
    this.filterRows();
    const list=this.element.querySelector('.mau-rule-list');list.scrollTop=this.scrollTop;
    list.addEventListener('scroll',()=>{this.scrollTop=list.scrollTop;});
  }
  filterRows(){
    const query=this.filter.trim().toLocaleLowerCase();let visible=0;
    for(const row of this.element.querySelectorAll('[data-row]')){
      row.hidden=!(row.dataset.search.toLocaleLowerCase().includes(query)&&(this.category==="all"||row.dataset.category===this.category));
      if(!row.hidden)visible++;
    }
    this.element.querySelector('[data-visible-count]').textContent=`${visible} automations shown`;
  }
  async toggle(id,active){
    if(!game.user.isGM)return;
    const groups=structuredClone(this.library());groups[id].isActive=active;
    await game.settings.set(ID,"rulesV3",groups);this.render({force:true});
  }
  async save(){
    if(!game.user.isGM)return;
    try{
      const form=this.element.querySelector('[data-editor]');
      const definition=JSON.parse(form.elements.definition.value);
      const group={...structuredClone(this.library()[this.selected]),
        baseRules:definition.baseRules,complexRules:definition.complexRules,handlerRules:definition.handlerRules,
        name:form.elements.automationName.value.trim(),group:form.elements.category.value,isActive:form.elements.enabled.checked};
      validateLibrary([group]);
      const groups=structuredClone(this.library());groups[group.uuid]=group;
      await game.settings.set(ID,"rulesV3",groups);
      ui.notifications.info("Automation saved. Changes are active immediately.");this.render({force:true});
    }catch(error){ui.notifications.error(error.message);}
  }
  export(){
    const text=JSON.stringify({schema:1,version:game.modules.get(ID).version,groups:Object.values(this.library())},null,2);
    const url=URL.createObjectURL(new Blob([text],{type:"application/json"}));
    const anchor=document.createElement("a");anchor.href=url;anchor.download="muertes-automations.json";anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  async import(){
    if(!game.user.isGM)return;
    await foundry.applications.api.DialogV2.prompt({window:{title:"Import Automations"},
      content:'<p>Import a Muerte automation library or an array of rule groups. Matching IDs replace their current definitions; other automations are preserved.</p><input name="library" type="file" accept=".json,application/json">',
      ok:{label:"Import",callback:async(_event,button)=>{
        try{
          const file=button.form.elements.library.files[0];if(!file)return;
          const value=JSON.parse(await file.text());const groups=validateLibrary(value.groups??value);
          const next=structuredClone(this.library());for(const g of groups)next[g.uuid]=g;
          await game.settings.set(ID,"rulesV3",next);this.render({force:true});
          ui.notifications.info(`Imported ${groups.length} automations.`);
        }catch(error){ui.notifications.error(error.message);}
      }}});
  }
  async new(){
    if(!game.user.isGM)return;
    const group={uuid:foundry.utils.randomID(),name:"New Automation",group:"other",labels:[],source:[],isActive:false,baseRules:[],complexRules:[],handlerRules:[]};
    const next=structuredClone(this.library());next[group.uuid]=group;
    await game.settings.set(ID,"rulesV3",next);this.selected=group.uuid;this.render({force:true});
  }
  async restore(){
    if(!game.user.isGM||!this.selected)return;
    const response=await fetch(`modules/${ID}/rules/config.json`);if(!response.ok)throw Error("Bundled automations could not be loaded.");
    const config=await response.json();const group=config.groups.find(g=>g.uuid===this.selected);
    if(!group){ui.notifications.warn("This is a custom automation with no bundled default.");return;}
    const yes=await foundry.applications.api.DialogV2.confirm({window:{title:"Restore Automation"},content:"<p>Replace this automation with its bundled default? Export your library first if you need to keep your edits.</p>"});
    if(!yes)return;
    const next=structuredClone(this.library());next[group.uuid]=group;
    await game.settings.set(ID,"rulesV3",next);this.render({force:true});
  }
}
