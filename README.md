# Carillon

**Play it here: <https://droosma.github.io/carillon/>**

A strategy game that runs in the browser: an ancient gate network, star systems, planets to settle, teams to send, a secret base, and a story in three
seasons with eight endings. The galaxy and the base run in real time, and the labs work on while you are away. Missions and fights are turn-based, and
the clock waits for them. TypeScript, Three.js and Preact; no server.

```
npm install
npm run dev      # play
npm test         # rules, texts and whole campaigns
npm run build    # the version that goes online, in dist/
```

How the game works is in `docs/DESIGN.md`; the clock, the story, the voice and the art each have their own file beside it.

**Working on it:** start with `AGENTS.md`. The plan is in the issues: five milestones in a proposed order, epics with their tickets, and what waits for what. Nothing is under way
at the moment. How a version gets online: `docs/RELEASING.md`.

## Made with

- Surface photographs from [Poly Haven](https://polyhaven.com), CC0. Everything you see is sculpted in code in `tools/art` and painted with them.
- People: the bare bodies, faces, some of the hair and the recorded movements come from the Universal Base Characters and the Universal Animation Library 1 and 2 by [Quaternius](https://quaternius.com), CC0. The clothes, the gear, the shapes of the faces and every creature are ours.
- Maps of our own planets, the Moon and Earth's clouds: [Solar System Scope](https://www.solarsystemscope.com/textures/), based on NASA data, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); scaled down and packed into one picture. All other planets are made up in code.
- Chakra Petch (Cadson Demak) and Exo 2 (Natanael Gama), SIL Open Font License 1.1. The licences are in `public/fonts`.
- The voices were invented from written descriptions with [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS), Apache 2.0. None of them belongs to a real person. See `docs/VOICES.md`.
- three.js and Preact, MIT.

All names, characters, texts and sounds, and all models except the sources named above, are original to this game.
