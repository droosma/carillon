// Fetches the CC0 source textures once, then makes the two texture strips the game loads.
// Colours are evened out to neutral so a model's tint decides its colour, and lightly painted over
// (edge-preserving smoothing) so photographs sit well next to cartoon shapes.
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import sharp from 'sharp';
import { SURFACE_INFO, SURFACES } from './surfaces.ts';

const SIZE = 512, CACHE = '.cache/textures', OUT = 'public/art', AGENT = 'asset-fetch/1.0';
const has = (p: string) => access(p).then(() => true, () => false);
await mkdir(CACHE, { recursive: true }); await mkdir(OUT, { recursive: true });

/** The library's file index for one asset. Fetched once, shared by all its maps. */
const indexes = new Map<string, Promise<any>>();
const indexOf = (id: string) => {
  let job = indexes.get(id);
  if (!job) indexes.set(id, job = (async () => {
    const file = `${CACHE}/${id}.json`;
    if (await has(file)) return JSON.parse(await readFile(file, 'utf8'));
    const res = await fetch(`https://api.polyhaven.com/files/${id}`, { headers: { 'user-agent': AGENT } });
    if (!res.ok) throw new Error(`${id}: http ${res.status}`);
    const text = await res.text(); await writeFile(file, text); return JSON.parse(text);
  })());
  return job;
};
/** Downloads one map of an asset, or null if it has none of the wanted kinds. */
async function source(id: string, kinds: string[]): Promise<string | null> {
  const files = await indexOf(id), kind = kinds.find(k => files[k]?.['1k']?.jpg?.url);
  if (!kind) return null;
  const file = `${CACHE}/${id}_${kind}.jpg`;
  if (!(await has(file))) {
    const res = await fetch(files[kind]['1k'].jpg.url, { headers: { 'user-agent': AGENT } });
    if (!res.ok) throw new Error(`${id} ${kind}: http ${res.status}`); await writeFile(file, Buffer.from(await res.arrayBuffer()));
  }
  return file;
}
const raw = async (file: string, ch: 1 | 3) => {
  const img = sharp(await readFile(file)).resize(SIZE, SIZE, { kernel: 'lanczos3' });
  return new Uint8Array((await (ch === 1 ? img.greyscale().extractChannel(0) : img.removeAlpha().toColourspace('srgb')).raw().toBuffer()));
};
/** Kuwahara filter: smooths into brush-like patches, keeps edges. Wraps, so tiles stay seamless. */
function painterly(src: Uint8Array, r: number): Float32Array {
  const n = SIZE, out = new Float32Array(n * n * 3), at = (x: number, y: number) => (((y + n) % n) * n + ((x + n) % n)) * 3;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let bestV = 1e12, R = 0, G = 0, B = 0;
    for (const [sx, sy] of [[-r, -r], [0, -r], [-r, 0], [0, 0]]) {
      let a = 0, b = 0, c = 0, l1 = 0, l2 = 0, k = 0;
      for (let j = 0; j <= r; j++) for (let i = 0; i <= r; i++) { const p = at(x + sx + i, y + sy + j), q = src[p], u = src[p + 1], v = src[p + 2], l = q + u + v; a += q; b += u; c += v; l1 += l; l2 += l * l; k++; }
      const v = l2 / k - (l1 / k) ** 2; if (v < bestV) { bestV = v; R = a / k; G = b / k; B = c / k; }
    }
    const o = (y * n + x) * 3; out[o] = R; out[o + 1] = G; out[o + 2] = B;
  }
  return out;
}
const colour = new Uint8Array(SIZE * SIZE * 3 * SURFACES.length), detail = new Uint8Array(SIZE * 3 * SIZE * SURFACES.length);
await Promise.all(SURFACES.map(async (name, layer) => {
  const id = SURFACE_INFO[name].from;
  const [d, nrm, rgh, ao] = await Promise.all([source(id, ['Diffuse', 'diffuse', 'col_01', 'col_1', 'coll1']), source(id, ['nor_gl']), source(id, ['Rough']), source(id, ['AO'])]);
  if (!d || !nrm || !rgh) throw new Error(`${name} (${id}) is missing maps: ${[!d && 'colour', !nrm && 'normal', !rgh && 'rough'].filter(Boolean)}`);
  const src = await raw(d, 3), pnt = painterly(src, 3), N = await raw(nrm, 3), Rr = await raw(rgh, 1), A = ao ? await raw(ao, 1) : null;
  let mr = 0, mg = 0, mb = 0; const px = SIZE * SIZE;
  for (let i = 0; i < px; i++) { mr += pnt[i * 3]; mg += pnt[i * 3 + 1]; mb += pnt[i * 3 + 2]; } mr /= px; mg /= px; mb /= px;
  for (let i = 0; i < px; i++) {
    const x = i % SIZE, y = (i / SIZE) | 0, cav = A ? 0.55 + 0.45 * (A[i] / 255) : 1, l = (pnt[i * 3] + pnt[i * 3 + 1] + pnt[i * 3 + 2]) / (mr + mg + mb);
    const lum = Math.pow(l, 0.85) * cav;
    for (let c = 0; c < 3; c++) { const m = [mr, mg, mb][c], hue = pnt[i * 3 + c] / m / Math.max(l, 0.05); colour[(layer * px + i) * 3 + c] = Math.max(0, Math.min(255, 128 * lum * (1 + (hue - 1) * SURFACE_INFO[name].hue))); }
    const row = (layer * SIZE + y) * SIZE * 3; detail[row + x] = N[i * 3]; detail[row + SIZE + x] = N[i * 3 + 1]; detail[row + SIZE * 2 + x] = Rr[i];
  }
}));
await sharp(colour, { raw: { width: SIZE, height: SIZE * SURFACES.length, channels: 3 } }).webp({ quality: 80, smartSubsample: true }).toFile(`${OUT}/colour.webp`);
await sharp(detail, { raw: { width: SIZE * 3, height: SIZE * SURFACES.length, channels: 1 } }).webp({ quality: 78 }).toFile(`${OUT}/detail.webp`);
const kb = async (f: string) => Math.round((await readFile(f)).length / 1024);
console.log(`${SURFACES.length} surfaces: colour.webp ${await kb(`${OUT}/colour.webp`)} KB, detail.webp ${await kb(`${OUT}/detail.webp`)} KB`);
