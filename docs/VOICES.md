# The voices

*The story is read aloud: a narrator, and whoever speaks in a voice of their own. Recordings are made beforehand on our own computer and shipped as small mp3 files.*

## Where the voices come from

Every voice was **invented from a description** in `tools/voice/voices.json` (age, temper, accent, and one line to set the tone) with the speech model
[Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) (Apache 2.0). None of them is, or is meant to sound like, a real person or a character from somewhere else. Keep it so.

## In the game

- `src/audio/lines.ts`: the key of a line is made from its words. Change a text and its old recording is no longer found: silence, never the wrong words.
- `src/audio/voice.ts`: finds the recordings for the lines on the screen, fetches the one file they are in, and plays them part by part while the music steps back.
- `src/ui/aloud.tsx`: `useAloud(...)` reads a text when it appears; `<Aloud />` is the button to hear it again or to stop (V). In the menu: how loud, and whether scenes are read by themselves.
- Names are only known in the game. A sentence like "{lead} looks up" is recorded with the stand-in name Kit, which begins and ends with closed lips, cut out silently, and the real name, recorded
  separately in four intonations, takes its place. What a team member says is recorded in every voice it could be.

## Making recordings

Everything lives in `.cache/voice` (its own Python, the models, the recordings), which is not in the repository. On a new machine: `sh tools/voice/setup.sh`, then unpack
the files of the release `voices-story-1`:

- `voices-refs.tar` into `.cache/voice`: one sample of every invented voice. **Keep these.** Without them the voices would be invented again and sound different.
- `voices-public.tar` into `public`: the finished files. This alone is enough to hear the voices in the game.

The raw recordings (`.cache/voice/clips`, 556 MB for the story) are not on GitHub, by choice: they stay on the computer they were made on. `pack.py` always makes the whole
set and needs all of them. So on another computer, before you change or add a line, make the story again with the steps below: `speak` makes everything that is missing. The
voices stay the same, because they come from the samples in `voices-refs.tar`; every line comes out a little different, so listen to a few before the result goes online.

Measured on an RTX Spark N1X (Blackwell): 155 minutes of speech in 21 minutes, 5.9 GB of its memory. With the second takes, the cutting and the packing the whole story took 48 minutes.
`BATCH` sets how many sentences at once (10; larger was not tried),
`KBPS` the quality of the mp3 files (32 for the story).

After changing or adding texts:

```
node tools/voice/script.ts                        who says what (cast.json gives every quotation a voice)
node tools/voice/jobs.ts [story card world fight] the list of recordings; say.json holds names and numbers as they are said
P=.cache/voice/env/bin/python
$P tools/voice/speak.py speak .cache/voice/jobs.json .cache/voice/clips     makes what is missing
$P tools/voice/speak.py mend  .cache/voice/clips .cache/voice/jobs.json     listens to everything, and makes again what is not understood
$P tools/voice/cut.py .cache/voice/clips          takes the stand-in name out
$P tools/voice/pack.py .cache/voice/clips         writes public/voice
```

A recogniser listens to every recording. Whatever it does not understand after several tries is left out, and the game shows that line without a voice.

Who speaks a quotation is in `tools/voice/cast.json`, under a key made from the words of the whole text. Change a text with quotations and its entries have to move to the new key,
or the narrator will read them.
