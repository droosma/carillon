// Plays the game in a real browser and takes pictures on the way.
//   node tools/walk.mjs --size=1280x720 --out=/some/folder 'until:.cover .btn' 'key:n' 'shot:prologue' 'click:.btn.gold' 'eval:__c.game().week' 'wait:500'
// The clock of the game runs on between the steps, and early in a week the story may take the screen. 'eval:__c.set({speed:0})' stops the clock;
// 'eval:__c.act({do:"pass",seconds:60}).passed' lets a minute go by at once, or less when something calls.
// Steps: until:<selector>  key:<key>  click:<selector>  hover:<selector>  shot:<name>  eval:<js, printed>  wait:<ms>  calm (no waiting for animations, the default) / lively
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import './slots.mjs';
const flags = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => { const i = a.indexOf('='); return i < 0 ? [a.slice(2), '1'] : [a.slice(2, i), a.slice(i + 1)]; })), steps = process.argv.slice(2).filter(a => !a.startsWith('--'));
const root = `${homedir()}/.cache/ms-playwright`, dir = readdirSync(root).filter(d => /^chromium-\d+$/.test(d)).sort().at(-1), exe = ['chrome-linux-arm64', 'chrome-linux', 'chrome-linux64'].map(p => `${root}/${dir}/${p}/chrome`).find(existsSync), out = flags.out ?? '.cache/shots', [w, h] = (flags.size ?? '1280x720').split('x').map(Number); mkdirSync(out, { recursive: true });
const server = await createServer({ logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } }); await server.listen(); const base = flags.url ?? `http://127.0.0.1:${server.httpServer.address().port}/`;
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] }), page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: flags.touch === '1' }); let bad = 0; const t0 = Date.now(), at = () => `${((Date.now() - t0) / 1000).toFixed(1)}s`;
page.on('console', m => { if (m.type() === 'error' && !/404|GPU stall|GL Driver/.test(m.text())) { bad++; console.log('   console:', m.text().slice(0, 600)); } }); page.on('pageerror', e => { bad++; console.log('   PAGE ERROR:', String(e.stack ?? e).slice(0, 900)); });
await page.addInitScript(s => { if (!localStorage.getItem('carillon:settings')) localStorage.setItem('carillon:settings', s); }, JSON.stringify({ quality: flags.quality ?? 'low', calm: flags.lively !== '1', muted: true, sound: 0, music: 0, drawn: {}, finished: [], text: 'normal' }));
page.setDefaultTimeout(120000); await page.goto(base, { waitUntil: 'load', timeout: 120000 });
for (const s of steps) {
  const i = s.indexOf(':'), k = i < 0 ? s : s.slice(0, i), v = i < 0 ? '' : s.slice(i + 1);
  try {
    if (k === 'until') await page.waitForSelector(v, { timeout: 70000 }); else if (k === 'key') await page.keyboard.press(v); else if (k === 'click') await page.click(v, { timeout: 15000 }); else if (k === 'hover') await page.hover(v, { timeout: 15000 }); else if (k === 'wait') await page.waitForTimeout(+v); else if (k === 'eval') console.log('  ', v.slice(0, 80), '=>', JSON.stringify(await page.evaluate(v))?.slice(0, 1500)); else if (k === 'shot') { await page.waitForTimeout(350); await page.screenshot({ path: `${out}/${v}.png` }); console.log(at(), `${out}/${v}.png`); } else console.log('unknown step', s);
  } catch (e) { bad++; console.log(at(), 'FAILED', s, String(e).split('\n')[0]); await page.screenshot({ path: `${out}/failed.png` }).catch(() => {}); break; }
}
await browser.close(); await server.close(); process.exit(bad ? 1 : 0);
