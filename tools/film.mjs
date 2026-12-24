// Plays a scene step by step and puts the moments side by side in one picture.
//   node tools/film.mjs out.png '/dev/stage.html?at=world&biome=rime&foe=bailiffs&n=3&film&act=assault' [frames=8] [seconds between=0.35] [--size=640x380]
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname } from 'node:path';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { createServer } from 'vite';
import './slots.mjs';
const args = process.argv.slice(2).filter(a => !a.startsWith('--')), [out, url] = args, frames = +(args[2] ?? 8), gap = +(args[3] ?? 0.35), [w, h] = (process.argv.find(a => a.startsWith('--size='))?.slice(7) ?? '640x380').split('x').map(Number);
const root = `${homedir()}/.cache/ms-playwright`, dir = readdirSync(root).filter(d => /^chromium-\d+$/.test(d)).sort().at(-1), exe = ['chrome-linux-arm64', 'chrome-linux', 'chrome-linux64'].map(p => `${root}/${dir}/${p}/chrome`).find(existsSync);
const server = await createServer({ logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } }); await server.listen();
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] }), page = await browser.newPage({ viewport: { width: w, height: h } });
page.on('console', m => { if (m.type() === 'error' && !/404|GPU/.test(m.text())) console.log(m.text().slice(0, 700)); }); page.on('pageerror', e => console.log('PAGE ERROR', String(e.stack ?? e).slice(0, 700)));
await page.goto(`http://127.0.0.1:${server.httpServer.address().port}${url}`); await page.waitForFunction('window.__ready === true', null, { timeout: 120000 });
const shots = []; for (let i = 0; i < frames; i++) { await page.evaluate(s => window.__step(s), gap); shots.push(await page.screenshot({ timeout: 60000 })); }
await browser.close(); await server.close(); const across = Math.min(4, Math.ceil(Math.sqrt(frames))), down = Math.ceil(frames / across); mkdirSync(dirname(out), { recursive: true });
await sharp({ create: { width: across * (w + 4), height: down * (h + 4), channels: 3, background: '#000' } }).composite(shots.map((input, i) => ({ input, left: (i % across) * (w + 4), top: Math.floor(i / across) * (h + 4) }))).png().toFile(out); console.log(`${out}: ${frames} moments, ${gap}s apart`); process.exit(0);
