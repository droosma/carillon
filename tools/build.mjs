// Makes the game that is put online: `npm run build`. Checks the types, bundles, and turns the model packs into text.
import { execSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { build } from 'vite';
if (!process.argv.includes('--quick')) execSync('npx tsc --noEmit', { stdio: 'inherit' });
await build({ logLevel: 'warn' }); const out = 'dist', art = join(out, 'art'); let was = 0, now = 0;
for (const f of readdirSync(art)) if (f.endsWith('.bin')) { const raw = readFileSync(join(art, f)); was += raw.length; const text = JSON.stringify(raw.toString('base64')); now += text.length; writeFileSync(join(art, f.replace('.bin', '.json')), text); rmSync(join(art, f)); }
const all = []; (function walk(d) { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) walk(p); else all.push({ as: relative(out, p), path: join(process.cwd(), p), size: statSync(p).size }); } })(out); all.sort((a, b) => (a.as === 'index.html' ? -1 : b.as === 'index.html' ? 1 : a.as.localeCompare(b.as)));
console.log(`${all.length} files, ${(all.reduce((n, f) => n + f.size, 0) / 1e6).toFixed(1)} MB (models ${(was / 1e6).toFixed(1)} MB, as text ${(now / 1e6).toFixed(1)} MB)`); mkdirSync('.cache', { recursive: true }); writeFileSync('.cache/publish.json', JSON.stringify(all.map(({ as, path }) => ({ as, path })), null, 0));
