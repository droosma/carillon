# Putting a version online

The game is a page on GitHub Pages: https://droosma.github.io/carillon/. The workflow `.github/workflows/release.yml` puts it there when a release `vMAJOR.MINOR.PATCH` is
**published**. Nothing else does: not a merge, not a tag, not a manual run. So publishing the release is the word of the owner, and nobody else does it, agents included.

## The cycle
1. **Merge** what belongs in the version into `main`.
2. **Try it.** Actions, "release", "Run workflow". It runs all checks and keeps the build for a week (`carillon`, and pictures in `smoke`). Nothing goes online.
   To play it: unpack it as `dist/`, run `node tools/checks/serve.mjs`, and open http://127.0.0.1:4179/carillon/.
3. **Write the release** as a draft, with what changed in words for players:
   `gh release create v0.2.0 --draft --target main --title "..." --notes "..."`. Anybody may do this; a draft starts nothing.
4. **The owner publishes it**, on the page of the release. The workflow checks everything again, puts the version online and adds the exact files to the release as `carillon-v0.2.0.zip`.
   When a check fails, the page stays as it was.

Numbers: the last one for repairs, the middle one for something new to play. `1.0.0` is for the owner to give.

**Going back.** Publish a new release on an older commit of `main` (`--target <commit>`). Mind the saved games: an older version refuses a game that was saved in a newer one, when `VERSION` in
`src/core/game.ts` went up in between.

## Voices
`tools/voice/online.txt` names the release with the recordings that go along, such as `voices-story-1`. That release has to be published, not a draft. Without a name the game goes online
without voices and hides everything about them. When a name is there and the files are not, the workflow stops. Pages allows 1 GB for the whole site; all voices were estimated at 141 MB.

## The checks, on your own computer
```
npm run typecheck && npm test && node tools/check-content.ts
npm run build                     # dist/. Takes public/voice along if it is there
sh tools/checks/smoke.sh low      # plays the build under /carillon/, as on Pages
```
`tools/build.mjs` turns the packs of models into text (`.bin` to `.json`). The first host needed that; Pages does not, but it does no harm.

## Settings on GitHub
The repository is public since 2026-12-24, because Pages needs that on the free plan. Settings, Pages, Source is "GitHub Actions".

## The old page
Until 2026-12-24 the game was a page on claude.ai. The owner had it removed: nobody else played there. Its last version, `1798105312-2642`, is kept in the release `online-2026-12-24`.
