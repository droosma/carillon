// From Blender to the game: puts the models that kit.py wrote in one pack, in the same form as mesher.ts makes them.
//   node tools/art/blender/pack.ts out.bin model.json [more.json]
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { SURFACES, type Surface } from '../surfaces.ts';

type Row = [number, number, number, number, number, number, number, number, number, number, number, number, number, Surface];
const [out, ...files] = process.argv.slice(2), align = (b: Uint8Array): Buffer => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]), u8 = (v: number): number => Math.max(0, Math.min(255, Math.round(v * 255)));
const made = files.map(f => {
  const { name, verts, index } = JSON.parse(readFileSync(f, 'utf8')) as { name: string; verts: Row[]; index: number[] }, axis = [0, 1, 2], min = axis.map(k => Math.min(...verts.map(v => v[k] as number))), max = axis.map(k => Math.max(...verts.map(v => v[k] as number)));
  const center = min.map((v, k) => (v + max[k]) / 2), scale = Math.max(...max.map((v, k) => v - min[k])) / 2, pal = [...new Set(verts.map(v => v[13]))]; if (pal.length > 4) throw new Error(`${name}: ${pal.length} surfaces, at most 4: ${pal.join(', ')}`);
  const bytes = new Uint8Array(verts.length * 28), dv = new DataView(bytes.buffer);
  verts.forEach((v, i) => {
    const q = i * 28, n = v.slice(3, 6) as number[], l = Math.hypot(...n) || 1; for (const k of axis) { dv.setInt16(q + k * 2, Math.round((((v[k] as number) - center[k]) / scale) * 32767), true); dv.setInt8(q + 8 + k, Math.round((n[k] / l) * 127)); }
    bytes[q + 11] = u8(v[6]); for (const k of axis) bytes[q + 12 + k] = u8(v[7 + k] as number); bytes[q + 15] = u8(v[10]);
    for (let k = 0; k < 4; k++) { bytes[q + 16 + k] = pal[k] === v[13] ? 255 : 0; bytes[q + 20 + k] = SURFACES.indexOf(pal[k] ?? pal[0]); } bytes[q + 24] = u8(v[11]); bytes[q + 26] = v[12];
  });
  return { head: { name, verts: verts.length, tris: index.length / 3, scale, center, min, max, wide: verts.length < 65536 ? 2 : 4 }, bytes, index: verts.length < 65536 ? Uint16Array.from(index) : Uint32Array.from(index) };
});
const head = Buffer.from(JSON.stringify(made.map(m => m.head))), lead = Buffer.alloc(4); lead.writeUInt32LE(head.length);
writeFileSync(out, deflateRawSync(Buffer.concat([lead, align(head), ...made.flatMap(m => [align(m.bytes), align(new Uint8Array(m.index.buffer))])]), { level: 9 })); console.log(`${out}: ${made.map(m => `${m.head.name} ${m.head.tris}`).join(', ')}`);
