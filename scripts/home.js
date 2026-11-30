import {ID} from "./conflicts.js";
import {runtime} from "./gate.js";
const {ApplicationV2, HandlebarsApplicationMixin} = foundry.applications.api;

export class AutomationHome extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "mau-home", classes: ["mau", "mau-home"], tag: "section",
    position: {width: 860, height: "auto"},
    window: {title: "Muerte's Automation", resizable: true}
  };
  static PARTS = {main: {template: `modules/${ID}/templates/home.hbs`}};
  async _prepareContext() {
    return {version: game.modules.get(ID).version, isGM: game.user.isGM,
      status: runtime.enabled ? "Ready" : "Waiting — see GM notification",
      system: "PF2e"};
  }
  _onRender(context, options) {
    super._onRender(context, options);
    this.element.querySelector('[data-action="settings"]')?.addEventListener("click", () => game.settings.sheet.render({force: true}));
    this.element.querySelector('[data-action="automations"]')?.addEventListener("click", () => game.mau.openAutomations());
    this.element.querySelector('[data-action="close"]')?.addEventListener("click", () => this.close());
  }
}

export function registerHome() {
  game.settings.registerMenu(ID, "home", {name: "Home", label: "Open Muerte's Automation", icon: "fas fa-gears", type: AutomationHome, restricted: false});
  game.settings.register(ID, "startupHome", {name: "Show Home on startup", scope: "client", config: true, type: String,
    choices: {version: "Once per release", always: "Every startup", never: "Never"}, default: "version"});
  game.settings.register(ID, "lastHomeVersion", {scope: "client", config: false, type: String, default: ""});
}

export async function maybeShowHome() {
  if (!game.user.isGM) return;
  const policy = game.settings.get(ID, "startupHome");
  const version = game.modules.get(ID).version;
  if (policy === "never" || (policy === "version" && game.settings.get(ID, "lastHomeVersion") === version)) return;
  await new AutomationHome().render({force: true});
  await game.settings.set(ID, "lastHomeVersion", version);
}
