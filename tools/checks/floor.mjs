// The path-finder on floors like those of a planet: 0.05 squares, gentle hills, things standing about. The queue is limited so that this ends.
//   node tools/checks/floor.mjs [half=5] [--single]     a second. --single also shows how it went when costs were kept in single precision: 40 seconds.
import { Floor } from '../../src/view/life-ground.ts';
const LIMIT = 4_000_000, HALF = +(process.argv.slice(2).find(a => !a.startsWith('--')) ?? 5); let bad = 0;
for (const kind of process.argv.includes('--single') ? ['game', 'single'] : ['game']) {
  let away = 0, found = 0, none = 0, worst = 0, ms = 0; const t0 = performance.now(), where = [];
  for (let seed = 1; seed <= 60; seed++) {
    const f = new Floor(HALF, 0.05, -9); let q = seed * 7919 + 1; const r = () => (q = (q * 48271) % 2147483647) / 2147483647, a = r() * 9, b = r() * 9, tall = r() < 0.4 ? 0 : r() * 0.05;
    for (let i = 0; i < f.high.length; i++) { const x = f.x(i), z = f.z(i); f.high[i] = tall * (Math.sin(x * 1.7 + a) + Math.cos(z * 2.1 + b)); if (Math.hypot(x, z) > 4.3) f.shut[i] = 1; }
    for (let i = 0; i < 25; i++) f.block((r() - 0.5) * 7, (r() - 0.5) * 7, 0.03 + r() * 0.12); f.settle(); if (kind === 'single') f.cost = new Float32Array(f.cost.length);
    let n = 0; const push = f.push.bind(f); f.push = (x, v) => { if (++n > LIMIT) throw new Error('ran away'); push(x, v); };
    for (let k = 0; k < 12; k++) { n = 0; const from = [(r() - 0.5) * 6, (r() - 0.5) * 6], to = [(r() - 0.5) * 6, (r() - 0.5) * 6]; try { if (f.way(...from, ...to, 0.055, 0.42, 0.25)) found++; else none++; } catch { away++; if (where.length < 3) where.push(`seed ${seed}, route ${k}, hills ${tall.toFixed(3)}`); } worst = Math.max(worst, n); }
  }
  ms = performance.now() - t0; console.log(`${kind.padEnd(7)} squares ${(Math.round(HALF * 2 / 0.05) + 1) ** 2}: found ${found}, no way ${none}, RAN AWAY ${away}, most pushes ${worst}, ${Math.round(ms)} ms`, where.join(' | '));
  if (kind === 'game') bad = away;
}
process.exit(bad ? 1 : 0);
