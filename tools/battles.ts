// Battles on the field, many of them: `node tools/battles.ts [battles=300] [--danger=1..4] [--seed=1]`.
// Teams of real campaigns, all rested, first led on the ground and then as today's quick fight.
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import type { RoleId } from '../src/core/ids.ts';
import { giveWay } from './give-way.ts';
import { measure, WEEKS, type Fought, type Row } from './measure.ts';

const HOW = ['won', 'talked', 'fled', 'driven', 'lost'] as const;
const ROLES: [RoleId, string][] = [['vanguard', 'holds / storms'], ['pathfinder', 'slips / flanks'], ['wright', 'charge'], ['listener', 'pulse'], ['medic', 'surgery'], ['advocate', 'word']];

function print(rows: Row[], danger: number): void {
  const r = rows.filter(k => k.danger === danger), n = r.length;
  const one = (x: number) => (Math.round(x * 10) / 10).toString(), pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : '-');
  const line = (label: string, value: (f: Fought[]) => string) => console.log(`${label.padEnd(30)}${value(r.map(k => k.led)).padEnd(22)}${value(r.map(k => k.quick))}`);
  const avg = (f: Fought[], v: (k: Fought) => number) => f.reduce((m, k) => m + v(k), 0) / f.length;
  const at = (f: Fought[], p: number) => f.map(k => k.turns).sort((a, b) => a - b)[Math.floor(p * (f.length - 1))];
  console.log(`\n== danger ${danger}, week ${WEEKS[danger - 1]}, ${n} battles\n${''.padEnd(30)}${'on the field'.padEnd(22)}quick fight`);
  for (const how of HOW) line(how, f => pct(f.filter(k => k.how === how).length, n));
  line('turns: median (10%-90%)', f => `${at(f, 0.5)} (${at(f, 0.1)}-${at(f, 0.9)})`);
  line('wounds a battle', f => one(avg(f, k => k.wounds)));
  line('people down a battle', f => one(avg(f, k => k.down)));
  line('our shots / hits', f => (f.some(k => k.shots) ? `${one(avg(f, k => k.shots))} / ${one(avg(f, k => k.hits))}` : '-'));
  line('their shots / hits', f => (f.some(k => k.theirShots) ? `${one(avg(f, k => k.theirShots))} / ${one(avg(f, k => k.theirHits))}` : '-'));
  line('suits that took a hit', f => (f.some(k => k.theirShots) ? one(avg(f, k => k.suits)) : '-'));
  line('the blade broken', f => pct(f.filter(k => k.blade).length, n));
  for (const [role, what] of ROLES) {
    const there = r.filter(k => k.roles.includes(role));
    const share = (side: 'led' | 'quick') => pct(there.filter(k => k[side].used.includes(role)).length, there.length);
    console.log(`${`${what} (in ${there.length})`.padEnd(30)}${share('led').padEnd(22)}${share('quick')}`);
  }
}

if (isMainThread) {
  giveWay();
  const args = process.argv.slice(2), flag = (name: string) => args.find(a => a.startsWith(`--${name}=`))?.split('=')[1];
  const battles = Number(args.find(a => !a.startsWith('--')) ?? 300), seed = Number(flag('seed') ?? 1), dangers = flag('danger') ? [Number(flag('danger'))] : [1, 2, 3, 4];
  if (!(battles > 0) || !Number.isInteger(seed) || dangers.some(d => !WEEKS[d - 1])) throw new Error('usage: node tools/battles.ts [battles=300] [--danger=1..4] [--seed=1]');
  const cores = Math.max(1, Math.min(battles, availableParallelism() - 1)), t0 = performance.now(), seeds = Array.from({ length: battles }, (_, i) => seed + i);
  const rows = (await Promise.all(Array.from({ length: cores }, (_, c) => new Promise<Row[]>((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { seeds: seeds.filter((_, i) => i % cores === c), dangers } }); w.once('message', ok); w.once('error', no); })))).flat();
  for (const danger of dangers) print(rows, danger);
  console.log(`\n${rows.length} battles, each also as a quick fight, in ${Math.round((performance.now() - t0) / 100) / 10} s`);
} else {
  const { seeds, dangers } = workerData as { seeds: number[]; dangers: number[] }, out: Row[] = [];
  for (const seed of seeds) out.push(...measure(seed, dangers));
  parentPort!.postMessage(out);
}
