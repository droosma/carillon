// Takes screenshots of a page in a headless browser.
//   node tools/shoot.mjs out.png '/dev/look.html?shot&view=gate' [more pairs: out.png path ...]   (options: --size=1440x810 --js='code' --wait=ms)
// Starts its own dev server on a free port. The page says it is done by setting window.__ready.
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

import './slots.mjs';

const flags = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => { const i = a.indexOf('='); return i < 0 ? [a.slice(2), '1'] : [a.slice(2, i), a.slice(i + 1)]; })), args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const root = `${homedir()}/.cache/ms-playwright`, dir = existsSync(root) ? readdirSync(root).filter(d => /^chromium-\d+$/.test(d)).sort().at(-1) : null;
const exe = process.env.CHROME ?? (dir && ['chrome-linux-arm64', 'chrome-linux', 'chrome-linux64'].map(p => `${root}/${dir}/${p}/chrome`).find(existsSync));
const [w, h] = (flags.size ?? '1440x810').split('x').map(Number), server = await createServer({ logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } }); await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}`, browser = await chromium.launch({ executablePath: exe || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
const pairs = []; for (let i = 0; i < args.length; i += 2) pairs.push([args[i], args[i + 1]]);
await Promise.all(pairs.map(async ([out, path]) => {
  const page = await browser.newPage({ viewport: { width: w, height: h } }), t = Date.now(), log = [];
  page.on('console', m => log.push(`${m.type()}: ${m.text()}`)); page.on('pageerror', e => log.push(`PAGE ERROR: ${e.stack ?? e}`));
  try {
    await page.goto(base + path, { waitUntil: 'load', timeout: 90000 }); await page.waitForFunction('window.__ready === true', null, { timeout: 120000 });
    if (flags.js) await page.evaluate(flags.js); if (flags.wait) await page.waitForTimeout(+flags.wait); await page.screenshot({ path: out }); console.log(`${out}  ${((Date.now() - t) / 1000).toFixed(1)}s`);
  } catch (e) { failed++; console.log(`FAILED ${path}: ${String(e).split('\n')[0]}`); await page.screenshot({ path: out }).catch(() => {}); }
  const noise = /GPU stall|GL Driver Message|vite\]|DevTools/; for (const l of log.filter(l => !noise.test(l)).slice(0, 12)) console.log('   ', l.slice(0, 700));
}));
await browser.close(); await server.close(); process.exit(failed ? 1 : 0);
