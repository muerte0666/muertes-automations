# Where the changes to the bundle belong

`scripts/automation.js` is built from smaller source files, and most of them are not in this repository. The changes were made in the bundle itself, so they have to go into the source files too, or the next build undoes them. Source files that are in `scripts/` were changed along with the bundle ("done"). The rest is "open".

`current/scripts/popup.js` and `current/scripts/self-test.js` are new files. `scripts/popup.js` is here; `self-test.js` is only in the bundle, below its comment line, because it uses the handler list of the rules.

## 14.1.0

| Change | Source file | Function | In this repository |
|---|---|---|---|
| Fix effects that are never found again, stack or cannot be removed | `.build/rules/src/index.ts` | `Hooks.on("preCreateItem")` | open |
| Fix one failing rule stopping all others | `.build/rules/src/index.ts` | `safeListen`, `processMessage`, `all Hooks.on callbacks` | open |
| Fix rolls and spells being changed while the automation is switched off | `current/scripts/gate.js` | `Hooks.call`, `Hooks.callAll` | done in `scripts/gate.js` |
|  | `.build/rules/src/hooks/override/checkCall.ts` | `checkCall` | open |
|  | `.build/rules/src/hooks/override/castSpell.ts` | `castSpell` | open |
| Fix links to effects that pf2e has merged or moved | `.build/rules/src/handlers/actions.ts` | `explorationEffectIcon`, `demoralize` | open |
|  | `.build/rules/src/handlers/bloodline.ts` | `bloodlineDemonic`, `bloodlineGenie`, `bloodlineNymph`, `bloodlineShadow`, `bloodlineWyrmblessed` | open |
| Fix persistent damage and fast healing never being rolled | `.build/assistant/src/data/other/persistent-damage.ts` | `actions` | open |
|  | `.build/assistant/src/data/other/persistent-healing.ts` | `actions` | open |
| Fix Tangle Vine at rank 2 and Deep Sight at ranks 6 and 7 | `.build/assistant/src/data/spells/01/tangle-vine.ts` | `actions` | open |
|  | `.build/assistant/src/data/spells/03/deep-sight.ts` | `actions` | open |
| Fix conditions being added a second time | `.build/assistant/src/assistant/socket.ts` | `addCondition`, `removeCondition` | open |
| Fix the Slowed of Freezing Rain staying for good | `.build/assistant/src/data/spells/05/freezing-rain.ts` | `freezingRainSlowed`, `actions` | open |
| Fix damage that is passed on counting the wrong part | `.build/rules/src/handlers/spells.ts` | `frostbiteAmped` | open |
|  | `.build/rules/src/hooks/lifeLink.ts` | `hpLostFromMessage`, `listen` | open |
|  | `.build/rules/src/hooks/tree.ts` | `listen` | open |
| Fix the Life Link buttons working more than once and past the limits | `.build/rules/src/hooks/renderMessage.ts` | `listen` | open |
| Fix saves rolled by another player: who is asked, and what is sent | `.build/rules/src/global-f.ts` | `actorRollSaveThrowAsync`, `actorRollSaveThrow` | open |
| Fix effects, messages and removed items in requests to the GM | `.build/rules/src/global-f.ts` | `addItemToActor`, `increaseBadgeEffect`, `updateItem`, `changeCarryTypeToWorn`, `updateMessageContent` | open |
|  | `.build/rules/src/hooks/functions.ts` | `createItemObjectUuid` | open |
| Fix handlers that stop with an error | `.build/rules/src/global-f.ts` | `rollDamage` | open |
|  | `.build/rules/src/handlers/feats.ts` | `forcibleEnergy`, `redGoldMortalityHealing`, `stumblingStanceOffGuard`, `strategicBypass` | open |
|  | `.build/rules/src/handlers/spells.ts` | `rollSavingThrowVsBane`, `dehydrateEffect`, `elementalBetrayal` | open |
|  | `.build/rules/src/handlers/items.ts` | `doublingRings` | open |
|  | `.build/rules/src/hooks/damage.ts` | `listen` | open |
| Fix errors for combatants without an actor or token | `.build/rules/src/handlers/frightened.ts` | `decreaseFrightenedValue` | open |
|  | `.build/rules/src/hooks/stealth.ts` | `listen` | open |
|  | `.build/rules/src/index.ts` | `Hooks.on("pf2e.endTurn")` | open |
| Fix secret rolls being shown to everybody | `.build/rules/src/global-f.ts` | `stealthRoll` | open |
|  | `.build/rules/src/hooks/override/checkCall.ts` | `checkCall` | open |
|  | `.build/rules/src/hooks/flat.ts` | `flatMessage` | open |
| Fix Shield Block never being recognised | `.build/assistant/src/utils/chat-message.ts` | `isShieldBlock` | open |
| Fix rerolls: undo before the new result, and keep the notes | `.build/assistant/src/assistant/socket.ts` | `rollSave` | open |
|  | `.build/assistant/src/triggers/reroll.ts` | `Hooks.once("ready")` | open |
| Fix only the first target of a save being handled with PF2e Toolbelt | `src/engine.ts` | `processSaveEvent` | open |
|  | `.build/rules/src/handlers/actions.ts` | `handleAddDamage` | open |
| Fix flat checks for damage and attacks | `.build/rules/src/hooks/flat.ts` | `correctTypes`, `flatAttackPreCreateChatMessage` | open |
| Fix the rules of used up potions and elixirs | `src/engine.ts` | `runMessage` | open |
| Fix the Thaumaturge reminders: Mirror, Intensify and the Chalice | `.build/rules/src/hooks/thaum.ts` | `messageIntensifyVulnerability`, `intensifyVulnerability`, `messageDrinkFromTheChalice` | open |
| Fix Refocus going above the limit | `.build/rules/src/handlers/items.ts` | `refocus` | open |
| Fix the Eternal Legend protection dropping other changes | `src/legend-protection.ts` | `protectUpdatedCondition` | open |
| Fix Celestial Nimbus not coming back, and actors being searched for nothing | `src/godling.ts` | `syncGodlingGrants` | open |
|  | `src/mythic.ts` | `syncMythicActions` | open |
| Fix the message about a new exploration activity | `.build/rules/src/handlers/actions.ts` | `notifyExplorationActivity` | open |
|  | `.build/rules/src/hooks/actor.ts` | `listen` | open |
|  | `.build/rules/src/index.ts` | `Hooks.on("combatStart")` | open |
| Fix the buttons of the sustain reminder working for the first spell only | `.build/rules/src/hooks/renderMessage.ts` | `listen` | open |
| Fix Unleash Psyche, and add its backlash | `.build/rules/src/handlers/actions.ts` | `unleashPsycheBacklash` | open |
|  | `.build/rules/src/hooks/ready.ts` | `listen` | open |
| Add rules for six psychic feats and spells | `rules/config.json` | | done |
| Fix missing texts in the target choice | `.build/rules/src/handlers/actions.ts` | `wardingStatuetteAttack` | open |
| Replace the old dialogs of Foundry | `current/scripts/conflicts.js` | `resolveConflicts` | done in `scripts/conflicts.js` |
|  | `.build/rules/src/handlers/actions.ts` | `rollInitiative`, `criticalSpecializationAxe`, `confirmGrapple`, `push`, `knockdown`, `tamper` | open |
|  | `.build/rules/src/handlers/feats.ts` | `dashOfHerbs`, `channelingBlock`, `theOscillatingWave` | open |
|  | `.build/rules/src/handlers/spells.ts` | `agitateInformation` | open |
|  | `.build/rules/src/handlers/items.ts` | `doublingRings` | open |
|  | `.build/rules/src/handlers/bloodline.ts` | `createDialog`, `createDialogDamageOrSelfEffect` | open |
|  | `.build/rules/src/handlers/kineticist.ts` | `hardwoodArmor`, `metalCarapace` | open |
|  | `.build/rules/src/hooks/thaum.ts` | `messageIntensifyVulnerability`, `messageDrinkFromTheChalice` | open |
|  | `.build/rules/src/hooks/stealth.ts` | `listen` | open |
| Add a self test | `current/scripts/self-test.js` | `runSelfTest` | open |
|  | `src/main.ts` | top of the file | open |
| Fix Bless stacking a second effect | `rules/config.json` | | done |
| Fix Dehydrate and Petrify never applying their effect | `.build/rules/src/handlers/spells.ts` | `petrifyEffect`, `dehydrateEffect` | open |
| Fix error when a selection dialog is closed with the X | `.build/rules/src/handlers/actions.ts` | `disarm`, `weaponShockRune`, `wardingStatuetteAttack` | open |
|  | `.build/rules/src/handlers/feats.ts` | `dashOfHerbs`, `monsterHunter` | open |
|  | `.build/rules/src/handlers/items.ts` | `doublingRings` | open |
|  | `.build/rules/src/hooks/thaum.ts` | `messageRegaliaIntensify` | open |
|  | `.build/rules/src/index.ts` | `rollCombatInitiativeWithSkills` | open |
| Fix First Attack never switching off for the ranger | `.build/rules/src/helpers.ts` | `getAllEffectBySourceIdAndOwner` | open |
|  | `.build/rules/src/handlers/feats.ts` | `toggleFirstAttack` | open |
| Fix Battle Medicine error for medics with a twice-treated patient | `.build/rules/src/handlers/actions.ts` | `battleMedicineAction` | open |
| Fix amped Shield not being used up by Shield Block | `rules/config.json` | | done |
| Fix Dash of Herbs failing before it rolls its healing | `.build/rules/src/handlers/feats.ts` | `dashOfHerbs` | open |
| Fix rerolls leaving conditions on the target | `.build/rules/src/global-f.ts` | `addItemToActor`, `addConditionForActor` | open |
|  | `src/engine.ts` | `processSaveEvent`, `undoMessage`, `runMessage` | open |
| Fix "Self decrease condition" rules changing the target | `.build/rules/src/hooks/message.ts` | `handleSelfDecreaseCondition` | open |
| Fix fast healing hurting characters when the clock is turned back | `.build/rules/src/hooks/init.ts` | `Hooks.on("updateWorldTime")` | open |
| Fix errors for characters without a token on the scene | `.build/rules/src/handlers/actions.ts` | `huntPrey`, `demoralize` | open |
|  | `.build/rules/src/handlers/feats.ts` | `stumblingStanceOffGuard`, `auraOfCourage` | open |
| Fix Hag Blood Magic notice showing "[object Object]" | `.build/rules/src/handlers/bloodline.ts` | `effectHagBloodMagic` | open |
| Fix dead source link of the Screaming Skull rule | `rules/config.json` | | done |
| Make the self-test finish in seconds | `current/scripts/self-test.js` | `runSelfTest` | open |
| Fix Impose Order crashing | `.build/rules/src/handlers/feats.ts` | `handleRollDefDice` | open |
| Fix Protector Tree and Timber Sentinel for every kind of tree | `.build/rules/src/hooks/tree.ts` | `PROTECTOR_TREES`, `isProtectorTree`, `listen` | open |
| Fix the tree's offer for blocked damage, other scenes and names with HTML | `current/scripts/popup.js` | `popupEscape` | done in `scripts/popup.js` |
|  | `.build/rules/src/hooks/tree.ts` | `listen` | open |
| Fix Dash of Herbs never rolling its healing, and its dice ignoring the level | `.build/rules/src/handlers/feats.ts` | `dashOfHerbs` | open |
| Fix blood magic always going to the sorcerer | `.build/rules/src/handlers/bloodline.ts` | `createDialog`, `bloodMagicTargets`, `targetNpcs`, `targetCharacters` | open |
| Fix the sustain reminder: durations, hidden creatures and names with HTML | `.build/rules/src/index.ts` | `createSustainMessage`, `DURATION_LABELS` | open |
| Fix error when a creature suffocates to death | `.build/rules/src/handlers/actions.ts` | `suffocatingEndTurn` | open |
| Fix Life Link cards nesting deeper with every use, and names with HTML | `.build/rules/src/hooks/lifeLink.ts` | `listen` | open |
|  | `.build/rules/src/hooks/renderMessage.ts` | `listen` | open |
| Fix flat checks announcing whispered actions, and errors for cards without an actor | `.build/rules/src/hooks/flat.ts` | `flatPreCreateChatMessage`, `flatMessage`, `listen` | open |
| Fix the skill initiative button piling up in the combat tracker | `.build/rules/src/index.ts` | `Hooks.on("renderAbstractSidebarTab")` | open |
| Fix rerolls of Demoralize and Feint | `current/scripts/remote.js` | `schemas`, `optional` | done in `scripts/remote.js` |
|  | `.build/rules/src/socket.ts` | `socketListener` | open |
|  | `.build/rules/src/global-f.ts` | `addItemToActor` | open |
|  | `.build/rules/src/handlers/actions.ts` | `setFeintEffect`, `demoralize` | open |
| Fix the Infectious Enthusiasm rule never matching the spell | `.build/assistant/src/data/spells/01/infectious-enthusiasm.ts` | `actions` | open |
| Fix errors from tokens, combatants and items that were deleted | `.build/rules/src/handlers/actions.ts` | `criticalSpecializationAxe` | open |
|  | `.build/rules/src/handlers/feats.ts` | `extendSmite` | open |
|  | `.build/rules/src/handlers/spells.ts` | `blazingArmoryDelete` | open |
| Fix the Shock rune popup showing hidden tokens and unknown names to players | `.build/rules/src/handlers/actions.ts` | `weaponShockRune` | open |
| Fix error when sickened ends before its DC is entered | `.build/rules/src/index.ts` | `Hooks.on("createItem")` | open |
| Fix effect lines between tokens being drawn twice | `.build/rules/src/hooks/override/drawAdditionalLine.ts` | `drawAdditionalLine`, `refreshPosition`, `refreshPositionOwner`, `refreshEffects` | open |
| Fix Regalia giving its effect to the wrong copy of a creature | `.build/rules/src/hooks/thaum.ts` | `messageRegaliaIntensify` | open |
| Fix errors for creatures on a scene that is not being viewed | `.build/rules/src/helpers.ts` | `distanceIsCorrect` | open |
|  | `.build/rules/src/handlers/spells.ts` | `agitateInformation` | open |
|  | `.build/rules/src/handlers/kineticist.ts` | `spikeSkinDamage` | open |
| Offer the transfer for a tree without an alliance | `.build/rules/src/hooks/tree.ts` | `isProtectorTree`, `treeAlliance`, `listen` | open |
| Fix the blood magic popup never opening | `.build/rules/src/rule/index.ts` | `MessageForHandling`, `constructor` | open |

## 14.1.1

| Change | Source file | Function | In this repository |
|---|---|---|---|
| Leave features to Workbench, Toolbelt and Exploit Vulnerability when they provide them | `current/scripts/gate.js` | `runtime`, `moduleActive`, `externalSetting`, `overlapAllowed`, `externalHandles`, `externalActive` | done in `scripts/gate.js` |
|  | `.build/rules/src/hooks/functions.ts` | `applySelfEffect` | open |
|  | `.build/assistant/src/data/other/persistent-damage.ts` | `actions` | open |
|  | `.build/assistant/src/data/other/persistent-healing.ts` | `actions` | open |
|  | `.build/rules/src/settings/player.ts` | `settings` | open |
|  | `.build/rules/src/handlers/frightened.ts` | `decreaseFrightenedValue` | open |
|  | `.build/rules/src/hooks/thaum.ts` | `listen` | open |
