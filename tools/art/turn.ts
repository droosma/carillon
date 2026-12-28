// Baking takes every core it can get. This keeps it polite: it gives way to other programs, unless it was started with a priority of its own,
// and only a few bakes run at a time on the whole machine.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { getPriority } from 'node:os';
import { setTimeout as wait } from 'node:timers/promises';
import { giveWay } from '../give-way.ts';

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
  if (getPriority() === 0) giveWay();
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
