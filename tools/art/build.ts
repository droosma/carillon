// Bakes the models in tools/art/models/*.ts into public/art/<file>.bin, one pack per source file.
//   node tools/art/build.ts              everything that changed
//   node tools/art/build.ts terrain      just these packs
// Each model is cached by the text of its source and the kit, so only edited files are rebuilt.
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile, access } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { deflateRawSync } from 'node:zlib';
import type { Baked, Model } from './mesher.ts';
import type { BakedPerson, Person } from './people/bake.ts';
import { lighten } from './people/lite.ts';
import { myTurn } from './turn.ts';

/** Somebody of thirty thousand triangles is a few hundred pixels tall in the game. Clothes can lose more than half of them, a face less. */
const light = async (m: Baked | BakedPerson): Promise<Baked | BakedPerson> => {
  if (!('skin' in m) || m.tris < 4000) return m;
  return lighten(m, Math.max(4000 / m.tris, /^face_/.test(m.name) ? 0.63 : /^suit_/.test(m.name) ? 0.42 : 0.5));
};

const DIR = new URL('./models/', import.meta.url), OUT = 'public/art', CACHE = '.cache/models';
if (!isMainThread) {
  const { bake } = await import('./mesher.ts'), { bakePerson } = await import('./people/bake.ts'); const { models } = (await import(new URL(`${workerData.pack}.ts`, DIR).href)) as { models: (Model | Person)[] };
  parentPort!.on('message', async (i: number) => { const t = performance.now(); try { parentPort!.postMessage({ i, baked: await ('body' in models[i] ? bakePerson(models[i] as Person) : bake(models[i] as Model)), ms: performance.now() - t }); } catch (e) { parentPort!.postMessage({ i, error: String((e as Error).message ?? e) }); } });
  parentPort!.postMessage({ ready: models.map(m => m.name) });
} else {
  await mkdir(OUT, { recursive: true }); await mkdir(CACHE, { recursive: true });
  const only = process.argv.slice(2).filter(a => !a.startsWith('--')), packs = (await readdir(DIR)).filter(f => f.endsWith('.ts')).map(f => f.slice(0, -3)).filter(p => !only.length || only.includes(p));
  if (!packs.length) throw new Error(`no such pack: ${only.join(', ')}`);
  const kit = (await Promise.all(['sdf.ts', 'mesher.ts', 'surfaces.ts', 'parts.ts'].map(f => readFile(new URL(f, import.meta.url))))).join(''), wheel = String(await readFile(new URL('../../src/view/gate-shape.ts', import.meta.url)));
  let bad = 0, turn: Promise<void> | null = null;
  await Promise.all(packs.map(async pack => {
    const own = String(await readFile(new URL(`${pack}.ts`, DIR))), people = own.includes('../people/') ? (await Promise.all((await readdir(new URL('./people/', import.meta.url))).filter(f => f !== 'moves.ts').map(f => readFile(new URL(`./people/${f}`, import.meta.url))))).join('') : '', key = createHash('sha1').update(kit + (own.includes('gate-shape') ? wheel : '') + people + own).digest('hex'), stamp = `${CACHE}/${pack}.key`, file = `${OUT}/${pack}.bin`;
    if ((await readFile(stamp, 'utf8').catch(() => '')) === key && (await access(file).then(() => true, () => false))) return console.log(`${pack.padEnd(12)} unchanged`);
    await (turn ??= myTurn());
    const t0 = performance.now(), out: (Baked | BakedPerson)[] = [], width = Math.max(2, Math.min(10, Math.floor(availableParallelism() / Math.min(4, packs.length))));
    await new Promise<void>((done, fail) => {
      let names: string[] = [], next = 0, live = 0; const step = (w: Worker) => { if (next < names.length) w.postMessage(next++); else { w.terminate(); if (--live === 0) done(); } };
      const start = () => { const w = new Worker(new URL(import.meta.url), { workerData: { pack } }); live++; w.on('error', fail); w.on('message', m => { if (m.ready) { if (!names.length) { names = m.ready; for (let k = 1; k < Math.min(width, names.length); k++) start(); } return step(w); } if (m.error) { bad++; console.error(`  FAILED ${names[m.i]}: ${m.error}`); } else out[m.i] = m.baked; step(w); }); }; start();
    });
    const ok = await Promise.all(out.filter(Boolean).map(light)), head = Buffer.from(JSON.stringify(ok.map(({ vertex, index, ground, ...h }) => ({ ...h, skin: 'skin' in h ? 1 : undefined, wide: index.BYTES_PER_ELEMENT, walk: ground ? 1 : undefined })))), lead = Buffer.alloc(4); lead.writeUInt32LE(head.length);
    const align = (b: Uint8Array) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]);
    const body = Buffer.concat([lead, align(head), ...ok.flatMap(m => [align(m.vertex), align(new Uint8Array(m.index.buffer, m.index.byteOffset, m.index.byteLength)), ...(m.ground ? [align(new Uint8Array(m.ground.buffer, m.ground.byteOffset, m.ground.byteLength))] : []), ...('skin' in m ? [align(m.skin)] : [])])]), zip = deflateRawSync(body, { level: 9 });
    await writeFile(file, zip); if (ok.length === out.length && !bad) await writeFile(stamp, key);
    for (const m of ok) if (process.argv.includes('--list')) console.log(`  ${m.name.padEnd(22)} ${String(m.tris).padStart(6)} triangles  ${m.min.map(v => v.toFixed(2)).join(' ')} .. ${m.max.map(v => v.toFixed(2)).join(' ')}`);
    console.log(`${pack.padEnd(12)} ${ok.length} models, ${ok.reduce((n, m) => n + m.tris, 0)} triangles, ${Math.round(zip.length / 1024)} KB, ${((performance.now() - t0) / 1000).toFixed(1)}s`);
  }));
  if (bad) process.exitCode = 1;
}
