// Baking takes every core it can get. This keeps it polite: a low priority, and only a few bakes at a time on the whole machine.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { setPriority } from 'node:os';
import { setTimeout as wait } from 'node:timers/promises';

const DIR = '.cache/bake';

const alive = (pid: number): boolean => {
  try { process.kill(pid, 0); return true; } catch { return false; }
};

/** Who holds this place? Nobody, when it was left behind by a script that was stopped. */
function clearIfLeft(place: string): void {
  let pid = 0;
  try { pid = Number(readFileSync(`${place}/pid`, 'utf8')); } catch { return; }
  if (pid && !alive(pid)) rmSync(place, { recursive: true, force: true });
}

/** Waits until fewer than `most` other bakes are running. The place is free again when this script ends. */
export async function myTurn(most = 2): Promise<void> {
  setPriority(0, 10);
  mkdirSync(DIR, { recursive: true });
  for (;;) {
    for (let i = 0; i < most; i++) {
      const place = `${DIR}/${i}`;
      try { mkdirSync(place); } catch { clearIfLeft(place); continue; }
      writeFileSync(`${place}/pid`, String(process.pid));
      process.on('exit', () => rmSync(place, { recursive: true, force: true }));
      for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(signal, () => process.exit(1));
      return;
    }
    await wait(300 + Math.random() * 300);
  }
}
