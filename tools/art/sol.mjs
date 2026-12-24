// Packs the maps of our own planets into one picture, one under the other, in the order of SOL_LAYERS in src/view/planets.ts. Earth's clouds come last.
//   node tools/art/sol.mjs
import sharp from 'sharp';
const dir = new URL('./source/sol/', import.meta.url).pathname, W = 1024, H = 512, names = ['earth daymap', 'mercury', 'venus atmosphere', 'moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'earth clouds'];
const parts = await Promise.all(names.map((n, i) => sharp(`${dir}${n}.jpg`).resize(W, H).removeAlpha().toBuffer().then(input => ({ input, left: 0, top: i * H }))));
const info = await sharp({ create: { width: W, height: H * names.length, channels: 3, background: '#000' } }).composite(parts).webp({ quality: 80 }).toFile('public/art/sol.webp');
console.log(`sol.webp ${info.width}x${info.height}, ${Math.round(info.size / 1024)} KB`);
