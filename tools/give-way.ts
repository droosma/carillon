import { readdirSync } from 'node:fs';
import { setPriority } from 'node:os';

export function giveWay(): void {
  let started: number[] = [];
  try { started = readdirSync('/proc/self/task').map(Number); } catch {}
  for (const thread of [0, ...started]) try { setPriority(thread, 19); } catch {}
}
