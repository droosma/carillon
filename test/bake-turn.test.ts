import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { getPriority, tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const turn = new URL('../tools/art/turn.ts', import.meta.url).href;
const bake = `
  import { readdirSync, readFileSync } from 'node:fs';
  import { Worker } from 'node:worker_threads';
  const { myTurn } = await import(${JSON.stringify(turn)});
  await myTurn();
  const worker = new Worker('setInterval(() => {}, 1000)', { eval: true });
  await new Promise(up => worker.on('online', up));
  console.log(JSON.stringify(readdirSync('/proc/self/task').map(t => Number(readFileSync('/proc/self/task/' + t + '/stat', 'utf8').split(') ').pop().split(' ')[16]))));
  process.exit(0);
`;

/** The niceness of every thread of a bake that was started with this one. */
function threads(asked: number): number[] {
  const cwd = mkdtempSync(join(tmpdir(), 'bake-'));
  try {
    const node = [process.execPath, '--input-type=module', '-e', bake], [cmd, ...args] = asked ? ['nice', '-n', String(asked), ...node] : node;
    return JSON.parse(execFileSync(cmd, args, { cwd, encoding: 'utf8' })) as number[];
  } finally { rmSync(cwd, { recursive: true, force: true }); }
}

describe.skipIf(process.platform !== 'linux' || getPriority() !== 0)('a bake', () => {
  it('gives way with every thread, those of its workers too', () => {
    const all = threads(0);
    expect(all.length).toBeGreaterThan(1);
    expect(new Set(all)).toEqual(new Set([19]));
  });

  it('keeps the priority that was asked for', () => {
    expect(new Set(threads(5))).toEqual(new Set([5]));
  });
});
