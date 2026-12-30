## 14.1.1

Thanks to Umek for contributing this change.

- Leave persistent damage, recovery rolls and frightened to PF2e Workbench, self-applied effects to PF2e Toolbelt, and Thaumaturge automation to PF2e Exploit Vulnerability while those modules handle them. Enable **Allow overlap with other automation modules** to run both.

## 14.1.0

Thanks to Umek for reviewing Automations and contributing fixes and test coverage.

- Recognize effects created by the module again, so they no longer stack or stay behind. Raise conditions that are already present instead of adding them a second time.
- Continue with the other rules when one fails, and leave rolls and spells unchanged while the automation is off.
- Update rules whose PF2e effects were merged, moved or renamed. Restore Bless, amped Shield, Infectious Enthusiasm, Tangle Vine at rank 2, and Deep Sight at ranks 6 and 7.
- Roll persistent damage and fast healing. Fast healing no longer hurts when the clock is turned back.
- Offer Protector Tree and Timber Sentinel transfers for trees from PF2e Summons Assistant, trees made by hand, and trees without an alliance. Make no offer when a shield blocked all damage.
- Count temporary Hit Points in Life Link, Share Life, Protector Tree and Frostbite. Let a Life Link button move its Hit Points once and within the limits.
- Undo everything the first roll did on a reroll, including conditions on the target, Demoralize and Feint, before applying the new result. Preserve notes.
- Keep secret rolls, whispered actions, and hidden creatures out of public chat and out of the choices offered to players.
- Send saves to an owner of the character. Fix raising effects through the GM. Handle every target of a save with PF2e Toolbelt.
- Recognize Shield Block. Correct flat checks for damage and attacks. Run the rules of a potion or elixir when the last one is used.
- Apply blood magic and Regalia to the chosen creature, and open the blood magic choice.
- Restore Dash of Herbs, Battle Medicine, Dehydrate, Petrify, Impose Order, Freezing Rain, First Attack, Refocus, and the Thaumaturge reminders.
- Fix the sustain reminder: every entry has working buttons, and durations are shown correctly.
- Replace the remaining old Foundry dialogs. Closing a choice with the X no longer raises an error.
- Prevent errors for missing or deleted actors, tokens, combatants, items and messages, and for scenes that are not being viewed.
- Search the world's actors for Godling grants only when a grant exists, and restore Celestial Nimbus when its source returns.
- Add the Unleash Psyche backlash and rules for six psychic feats and spells.
- Add **game.mau.selfTest()** to list compendium links and handlers that no longer exist.

## 14.0.10 — 2026-12-17

- Send embedded effects without inherited permission metadata.
- Queue cross-owner approvals, show condition and effect names, and treat a declined socket request as a normal decision.

## 14.0.9 — 2026-12-13

- Run Bless Ally expiry checks only on turn or round changes, avoiding scans of every world actor and item for combat flag writes from metrics, reactions and other modules.
- Skip expiry work when there is no active source actor; preserve cleanup of stale effects for the current source on real navigation.
- Preserve the existing compendium bytes; all 192 extracted documents match the rebuilt content.
- Add regressions for flag-only updates, source-specific expiry and navigation without an actor. Live GM turn latency and multiplayer acceptance remain unmeasured.

## 14.0.8 — 2026-12-12

- Validate authenticated remote mutation requests; require recipient approval for cross-owner operations.
- Await bulk item and condition deletions and chat undo writes; restore condition snapshots consistently, including older undo records.
- Preserve critical-failure and zero-total roll context.
- Upgrade unchanged bundled defaults using historical definitions while preserving custom edits and disabled states.
- Restore pinned dependency metadata and add release consistency checks.
- Automated regression coverage expanded; live multiplayer acceptance remains required.

## 14.0.7 — Compatibility metadata (2026-12-05)

- Declare Foundry 14.371 as the verified build so Foundry reports compatibility instead of unknown.
- Based on recorded Foundry 14.371 / PF2e 8.7.2 activation and compendium checks. Runtime files are unchanged from 14.0.6; this is not a new gameplay validation.

## 14.0.6

- Distribution packaging: Foundry v14 only; public GitHub release delivery.
- Runtime files unchanged from 14.0.5.

# Changelog

## 14.0.5 — 2026-11-01

- Remove the $10 discount pill and referral link from Home.
- Apply Taunt's existing effect to every selected actor, retaining per-target range checks and existing world rule edits.
- Add Collect Spirit Remnant with prerequisite confirmation, source level and one removable record per remnant.
- Add Hampering Stance with a 5-foot enemy aura, preferring a native system stance when available. The fallback marks difficult terrain; movement cost remains manual. End the managed stance on encounter deletion, unconsciousness or another stance.
- Enforce Eternal Legend's chosen clumsy, drained or enfeebled reduction on condition creation and increases: block value 1 and reduce higher values by 1. Existing choices work without reselection. Success upgrades remain native or manual.
- Fix the build's relocated Eternal Legend macro source path.

## 14.0.4 — 2026-10-20

- Replace the Godling’s direct Cry action with Designate Hierophant / Set Domain.
- Grant the selected domain spell to the targeted hierophant. Destruction automatically grants Cry of Destruction; other domains offer an initial focus-spell picker.
- Use the hierophant’s spellcasting/class DC and level, while spending the source Godling’s Focus Point through an active GM.
- Clean up replaced grants, migrate obsolete direct Cry actions, validate requesting ownership and serialize shared-pool spending.
- Add designation, domain, reassignment, migration, cross-owner casting and concurrent-focus tests.


## 14.0.3 — 2026-10-20

- Grant campaign ability actions from their matching source feats or Radiance, with individual library toggles.
- Add Focus/DC-aware Cry of Destruction, celestial light and fear aura, targeted Bless Ally, configurable Castle AC aura, and Shelter effects with resource/recharge checks.
- Adapt the supplied Eternal Legend choice macro to the owning character action.
- Document remaining manual mechanics and add focused grant, targeting and resource tests.

## 14.0.2 — 2026-10-20

- Keep splash icons only on the four bottom creator pills.
- Shorten the splash system badge to PF2e.
- Reduce the splash title to 20px and card headings to 16px.

## 14.0.1 — 2026-10-20

- Replace the separate source registries with one 593-group automation library, saved schema and dispatcher.
- Convert the 40 retained feature files into ordinary editable handler rules; move Frightened into the same library.
- Replace both original editors with one searchable Automations manager, with common enable/edit/import/export controls.
- Migrate existing disabled choices, custom rules and edits without overwriting them; changes refresh all clients immediately.
- Match Troops' outlined orange creator pills, blue hover treatment and action buttons; restore the matching link icons and add section/control icons.
- Remove the legacy registry/editor code and templates from the runtime release; preserve the shared effect and reroll utilities.
- Verify unified execution order, predicates, state changes, handler bindings, migration and local visual rendering.

## 14.0.0 — 2026-10-20

- Combine the supplied Assistant and Automations sources in one PF2e module.
- Assign shared features to one provider; eagerly initialize unique Assistant features.
- Rebase settings, flags, sockets, templates, translations and compendium references to the Muerte namespace.
- Add Home, startup preferences, world conflict handling and the Muerte action macro.
- Guard turn condition changes with active-GM authority; retain bundled licenses and release provenance.
- Initial preview; live multiplayer, reroll, effect timing and full feature parity tests remain required.
