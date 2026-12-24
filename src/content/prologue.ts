// The first two minutes: a lift, a log, a wheel, and seven symbols sent by hand.
import type { PageDef } from '../core/defs.ts';

export const PROLOGUE: PageDef[] = [
  {
    picture: 'lobby',
    text: 'Eight minutes, and the lift is still falling. Officially this is a copper mine in the Atacama that closed in 1978. Officially the twelve radio telescopes above it only look up. The depth counter passes seven hundred metres. Your escort has stopped talking.',
    button: 'Watch the counter',
  },
  {
    picture: 'lobby',
    text: 'At eight hundred metres you hear it. Seven tones, low and clear, through the steel of the cage. The guard shuts her eyes until they are over. "Every four hours," she says. "For eleven days. Before that, nothing for forty-six years."',
    button: 'Ask what is making it',
  },
  {
    picture: 'lobby',
    text: 'The doors open on the control level, and the floor begins to shake. Screens rattle in their brackets. The same seven tones, much closer now. Nobody runs. Everybody looks at the clock. "That was two minutes," somebody says. "That was not four hours."',
    button: 'Find whoever is in command',
  },
  {
    picture: 'desk',
    speaker: 'griet',
    text: '"Colonel Haverkamp, your deputy. You are the fourth Director in five years." She slides a key card across the desk, and your predecessor\'s log. Page after page holds one word: nothing. The last entry is eleven days old. It says: "It moved."',
    button: 'Take the key card and the log',
  },
  {
    picture: 'chamber',
    text: 'Behind the last blast door the cavern swallows your footsteps. Floodlights, cables, forty-six years of instruments, all aimed at a wheel of dark metal six metres high. Nothing has ever scratched it. Behind it is solid rock. Your breath drifts towards it anyway.',
    button: 'Walk up to it',
  },
  {
    picture: 'chamber',
    speaker: 'maud',
    text: '"I was meant to retire last week," says Dr Maud Tichelaar, one palm flat on the metal. "So I slowed down its own hum and played it back. It answered. Seven tones, over and over, and for every tone a symbol lights up in the metal. That is no song, Director. That is an address."',
    button: 'Ask who it is addressed to',
  },
  {
    picture: 'chamber',
    speaker: 'maud',
    text: '"There are twenty-eight of them, like an alphabet. Seven open a gate. Three say where it is, and three say when, because out there nothing stands still. The seventh is always the same." She looks round the cavern, at the lamps and the cables and the three of you. "The seventh is us."',
    button: 'Give the order to send it back',
  },
  {
    picture: 'gate',
    text: 'The chamber is sealed. Three of you are inside. "The computer sent these seven all week, and the gate ignored it," says Maud. "I think it can tell when nobody is there." In the dark alloy, seven symbols begin to glow.',
    do: 'strike',
  },
  {
    picture: 'gate',
    text: 'Water fills the wheel, clear and upright, with nothing holding it. Every sound in the cavern stops. It is past midnight, under nine hundred metres of rock, and daylight is falling across your hands. It comes from another sun. "Log it," says Haverkamp.',
    button: 'Open the log',
  },
];
