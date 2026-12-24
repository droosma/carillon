// The painted faces of the two base bodies (Quaternius, CC0) as one small picture: every point as a share of the colour of the skin, so that
// any skin can be laid under it. Half grey means exactly that colour.     node tools/art/people/faces.mjs
import sharp from 'sharp';
const dir = new URL('../source/body/', import.meta.url).pathname, S = 512, CROP = Math.round(2048 * 0.52), halves = [];
for (const [i, name] of ['male', 'female'].entries()) {
  const img = sharp(`${dir}${name}.png`).extract({ left: 0, top: 0, width: CROP, height: CROP }).resize(S, S).removeAlpha(), { data } = await img.raw().toBuffer({ resolveWithObject: true });
  // the colour of a cheek is the colour of the skin
  const at = (x, y) => { const n = [0, 0, 0]; for (let v = -9; v <= 9; v++) for (let u = -9; u <= 9; u++) for (let c = 0; c < 3; c++) n[c] += data[((y + v) * S + x + u) * 3 + c] / 361; return n; }, brow = at(Math.round(S * 0.354), Math.round(S * 0.2)), cheek = at(Math.round(S * 0.2), Math.round(S * 0.42)), skin = brow.map((v, c) => (v + cheek[c]) / 2); console.log(name, 'skin', skin.map(Math.round));
  const out = Buffer.alloc(data.length); for (let k = 0; k < data.length; k++) { const r = data[k] / skin[k % 3], soft = r < 1 ? 1 - (1 - r) * (name === 'female' ? 0.62 : 0.72) : 1 + (r - 1) * 0.8; out[k] = Math.max(0, Math.min(255, Math.round(soft * 127.5))); }
  // wrinkles: a drawing of its own, kept in the fourth channel
  const mx = name === 'male' ? 0.359 : 0.352, my = name === 'male' ? 0.514 : 0.506, P = (u, v) => `${(u * S).toFixed(1)} ${(v * S).toFixed(1)}`, both = f => [-1, 1].map(s => f(s)).join(''), eyeX = 0.094, line = (w, o, d) => `<path d="${d}" fill="none" stroke="#fff" stroke-opacity="${o}" stroke-width="${w}" stroke-linecap="round"/>`;
  const lines = [0.165, 0.198, 0.23].map((v, k) => line(5, 0.7 - k * 0.1, `M${P(mx - 0.1 + k * 0.012, v + 0.008)}Q${P(mx - 0.05, v - 0.006)} ${P(mx, v + 0.004)}T${P(mx + 0.1 - k * 0.012, v + 0.006)}`)).join('') + both(s => line(7, 0.95, `M${P(mx + s * 0.036, my - 0.07)}Q${P(mx + s * 0.062, my - 0.035)} ${P(mx + s * 0.063, my + 0.012)}`) + line(5, 0.6, `M${P(mx + s * 0.05, my + 0.02)}L${P(mx + s * 0.054, my + 0.062)}`) + line(5, 0.7, `M${P(mx + s * (eyeX - 0.034), 0.372)}Q${P(mx + s * eyeX, 0.392)} ${P(mx + s * (eyeX + 0.036), 0.37)}`) + line(4, 0.6, `M${P(mx + s * 0.012, 0.283)}L${P(mx + s * 0.01, 0.318)}`) + [-0.022, 0, 0.022].map(d => line(4, 0.75, `M${P(mx + s * (eyeX + 0.05), 0.338 + d * 0.5)}L${P(mx + s * (eyeX + 0.082), 0.336 + d * 1.5)}`)).join(''));
  const age = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}"><rect width="100%" height="100%" fill="#000"/>${lines}</svg>`)).blur(2.2).extractChannel(0).raw().toBuffer(), four = Buffer.alloc(S * S * 4); for (let k = 0; k < S * S; k++) { four[k * 4] = out[k * 3]; four[k * 4 + 1] = out[k * 3 + 1]; four[k * 4 + 2] = out[k * 3 + 2]; four[k * 4 + 3] = 255 - Math.round(age[k] * 0.8); }
  halves.push(four);
}
// side by side, row by row
const all = Buffer.alloc(S * 2 * S * 4); for (let y = 0; y < S; y++) halves.forEach((h, i) => h.copy(all, (y * S * 2 + i * S) * 4, y * S * 4, (y + 1) * S * 4));
const info = await sharp(all, { raw: { width: S * 2, height: S, channels: 4 } }).webp({ quality: 90, alphaQuality: 90, exact: true }).toFile('public/art/faces.webp'); console.log(`faces.webp ${info.width}x${info.height}, ${Math.round(info.size / 1024)} KB`);
