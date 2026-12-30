# Working on Carillon

For people and for agents. Read this first, then the ticket, then the files the ticket names.

## The rules that never change
1. **Everything is our own invention.** Names, people, creatures, ships, art, music, voices, texts and rules. Nothing copied or lightly changed from a film, series,
   game or book, and no voice that imitates a real person or a known character. `docs/STORY.md`, `docs/WRITING.md` and `docs/ART.md` are binding.
2. **The public page belongs to the owner.** Nothing goes online without their word: only they publish a release `v*`. See `docs/RELEASING.md`.
3. **No personal data** in the game, the texts, the tickets or requests to outside services.

## What the owner wants from the game
A sharp picture without noise. Everything moves. People "realistic but cartoony". Slow worlds. A gate that is a full circle. Gates connect directly. Fog that thins with
progress. Science fiction, never "farmery". An address is made of **symbols**, never "frequencies". It plays in the browser, from one link.

## Picking up work
- Work is in the issues. An **epic** has sub-issues; a ticket that waits for another says so under "Blocked by". Take one that is open, not blocked and not assigned.
- `needs-decision` means the owner has to choose first. Do not choose for them. `proposal` means the owner has not seen the idea yet: ask before you start.
- `main` can go online at any moment. What is not finished or not approved stays out of reach of the player there: offered on no screen, or only with an extra word in the address of the page.
- Assign yourself, make a branch, open a pull request with `Closes #...`. If you learn something the next person needs, put it in the ticket or in `docs/`.
- Outside the ticket you found something? Make a new ticket and link it.

## With the factory
[xms-factory](https://github.com/xebia/xms-factory) can work on tickets by itself: a worker builds one ticket in a folder of its own, another model reviews it, and the owner merges. The settings are in
`factory.toml`. **Only the owner says when it starts.**
- It takes only open tickets with the label `type:task` that wait for nothing. Without that label a ticket is not for the factory.
- Never put `type:task` on a ticket with `needs-decision`, `proposal`, `needs-a-person`, `needs-gpu` or `release`, or on one whose plan the owner has not agreed to.
- Nothing merges without the owner: `approval` stays `"required"`. Nothing goes online: a worker never publishes a release.
- Commits are not signed in this project (the owner, 2026-12-24): a locked 1Password would stop every worker. In a new copy: `git config commit.gpgsign false`.
- The raw recordings (`.cache/voice`) are only in the main folder. A worker stays in its own folder, and never touches that one.
- The version is 0.14.0, with the skills that belong to it: `apm install`, once after cloning. `apm.yml` names the revision: change it together with the program (`factory version`).
- The loop: `factory start`, `factory status`, `factory pause`, `factory stop`; one ticket by hand: `factory dispatch <number>`; what happened: `factory log`. A worker calls `factory` by its name and gets the first one in the
  PATH of the loop. When the computer has more than one version, start the loop with the folder of the right one first: `PATH=<folder>:$PATH factory start --detach`.
- The instructions of the workers, the reviewer and the auditor are a part of the factory. Workers read our own rules here. **The reviewer does not:** it starts in an empty folder and sees only the ticket and the
  change. So whoever merges checks the rules at the top of this file. A rule for the reviewer goes into its command in `factory.toml`, with `--append-system-prompt "<rule>"`; try it from an empty folder first.

## Around the code
Rules in `src/core` (plain data in, plain data out, no drawing), content in `src/content`, screens in `src/ui`, pictures in `src/view`, sound in `src/audio`, models in
`tools/art`, recordings in `tools/voice`. How the game works: `docs/DESIGN.md`. The clock: `docs/CLOCK.md`.

```
npm install                       # Node 26: the tools run TypeScript directly
npm run dev                       # play
npm run typecheck && npm test     # types, rules and whole campaigns
node tools/check-content.ts       # texts: 0 errors; 4 warnings are known
node tools/sim.ts 40 steady standard    # bots play whole campaigns: compare before and after a change of the rules
                                  # it and tools/battles.ts give way to other work on the computer (tools/give-way.ts)
node tools/battles.ts 300         # the computer fights battles on the ground: compare before and after a change of BAL.battle
node tools/soak.mjs 60 1 --battle # clicks through "Try a battle" in the browser: errors and dead ends (needs Chromium, see below)
sh tools/checks/smoke.sh          # plays the build in dist/ the way GitHub Pages serves it
```
Pictures and play-throughs need a Chromium from Playwright (`npx playwright-core install chromium`), and Linux or WSL: the scripts look for it only there.
Every script that draws in a browser imports `tools/slots.mjs`: it gives way to other work and waits for its turn.

A change of the saved data needs a higher `VERSION` and a step in `upgrade()` in `src/core/game.ts`: people have games they want to go on with.
A recording is found by the exact words of its text: change a text and it falls silent until it is recorded again (`docs/VOICES.md`).
