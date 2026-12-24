# Putting a version online

The game is a public page on claude.ai: https://claude.ai/artifact/MJBhREbYCs3FRqfJWbjcaj (slug `a45d026c-3325-4dcb-865f-c65a31f66ea0`). Only the owner's account can update it,
and only when the owner says so. Online since 2026-12-24: version `1798105312-2642`, kept as an asset of the release `online-2026-12-24`.

## Before
```
npm run typecheck && npm test && node tools/check-content.ts
npm run build                     # dist/. Takes public/voice along if it is there
sh tools/checks/smoke.sh low      # the built game under the rules of the host
```
With recordings in `public/voice` the game shows its voice settings; without them it hides them. So decide whether they belong in this version, and move the folder away if not.

## Updating the page
With the tools of the claude.ai artifacts server:
1. `list_files` for what is online. Its live version is the `base_version`.
2. `publish_files` with the files that differ, `remove` for the old hashed files in `assets/`, `shared_live: "public"`, `artifact_title: "Carillon"`.
   Limits: 256 files, 32 MiB a file, 64 MiB a call. The limit for the whole page is not known. Sound has to be MP3 or WAV.
3. Tag the commit, make a GitHub release and attach `dist/` as a zip: that is how we know later what was online.

`tools/build.mjs` turns the packs of models into text (`.bin` to `.json`), because the page does not serve plain binary files.
