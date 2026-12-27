// Clicks its way through the real interface for a while, with the clock of the game running, and reports errors and dead ends.
//   node tools/soak.mjs [seconds=45] [seed=1] [--start=12] [--until=20] [--album=2]
// --start: begin with a game that the bot has already played up to this week. --until: stop as soon as this week is reached; if no number
// of seconds is given it may take a minute for every week. --album: take so many pictures of every kind of screen it meets, and put them
// together in .cache/shots/soak/album-<seed>.png.
// A week is 150 seconds of the game, and at the fastest speed twelve and a half of ours. Only seconds in which the page answers are counted,
// so that a busy computer makes the run longer instead of poorer.
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { createServer } from 'vite';
import './slots.mjs';
const flag = k => +(process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? 0), args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const start = flag('start'), until = flag('until'), album = flag('album'), seed = +(args[1] ?? 1), out = '.cache/shots/soak', pictures = [];
const seconds = +(args[0] ?? (until ? 60 * Math.max(1, until - Math.max(1, start)) : 45)); mkdirSync(out, { recursive: true });
const root = `${homedir()}/.cache/ms-playwright`, dir = readdirSync(root).filter(d => /^chromium-\d+$/.test(d)).sort().at(-1), exe = ['chrome-linux-arm64', 'chrome-linux', 'chrome-linux64'].map(p => `${root}/${dir}/${p}/chrome`).find(existsSync);
const server = await createServer({ logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } }); await server.listen(); const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] }), page = await browser.newPage({ viewport: { width: 1100, height: 640 } }); const errors = [];
page.on('console', m => { if (m.type() === 'error' && !/404|GPU|GL Driver/.test(m.text())) errors.push(m.text().slice(0, 500)); }); page.on('pageerror', e => errors.push(String(e.stack ?? e).slice(0, 700)));
await page.addInitScript(() => localStorage.setItem('carillon:settings', JSON.stringify({ quality: 'low', calm: true, muted: true, sound: 0, music: 0, drawn: {}, finished: [], text: 'normal' })));
const stop = async bad => {
  for (const e of [...new Set(errors)].slice(0, 6)) console.log('   ERROR', e);
  await browser.close(); await server.close(); process.exit(bad ? 1 : 0);
};
try {
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/`, { timeout: 120000 });
  await page.waitForFunction('window.__ready === true', null, { timeout: 170000 });
} catch (e) { console.log(`seed ${seed}: the game did not start. ${String(e).split('\n')[0]}`); await stop(true); }
await page.exposeFunction('__picture', async name => { pictures.push({ name, image: await page.screenshot({ timeout: 60000 }) }); });
const done = await page.evaluate(async ({ seconds, seed, start, until, album }) => {
  const c = window.__c, wait = ms => new Promise(r => setTimeout(r, ms)), game = () => { try { return c.game(); } catch { return null; } };
  let q = seed * 7919 + 1; const r = () => (q = (q * 48271) % 2147483647) / 2147483647, any = l => l[Math.floor(r() * l.length)];
  /** What can be pressed now. Not the two settings that make everything else slow, and not an older game: that would take us back in time. */
  const no = '[aria-label="Picture"], [aria-label="Movement"], [aria-label^="Open slot"]';
  const free = b => b.offsetParent !== null && b.getAttribute('aria-disabled') !== 'true' && !b.closest(no);
  const all = sel => [...document.querySelectorAll(sel)].filter(free), count = {}, tick = k => { count[k] = (count[k] ?? 0) + 1; };
  const trail = [], seen = {}; let steps = 0, games = 0;
  /** A new game, or one that the bot has already played up to a week. */
  const begin = async n => {
    c.begin(n); if (start < 2) return;
    const [{ play }, { loadText }] = await Promise.all([import('/tools/bot.ts'), import('/src/ui/session.ts')]);
    const state = play(n, 'steady', 'standard', {}, start - 1);
    loadText(JSON.stringify({ version: state.version, when: Date.now(), state })); c.set({ speed: 1 });
  };
  /** A click by a script is not a hand on the controls, and without one the calendar stops after four minutes. */
  const hand = what => dispatchEvent(new PointerEvent(what, { pointerType: 'mouse' }));
  /** Off to another tab for three minutes, and back. The labs go on, and tell us so. */
  const leave = () => {
    const now = Date.now, tab = hidden => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
      document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    };
    tab(true); Date.now = () => now() + 180_000; tab(false); Date.now = now; delete document.hidden;
  };
  /** Which kind of screen this is, for the album. */
  const kind = () => {
    const s = game(), f = s?.field, u = c.ui; if (!s || u.stage !== 'game') return u.stage;
    if (f) return `mission ${f.step}${f.step === 'scene' && f.run?.last ? ' result' : ''}`; if (s.queue[0]) return `at home ${s.queue[0].type}`;
    return u.panel ? `panel ${u.panel}` : u.land ? 'ground' : u.world >= 0 ? 'system' : u.back ? 'while we were gone' : 'map';
  };
  /** Without a graphics card a picture takes long, so most of the time there are only two a second. The rest is for the clock and the screens. */
  const th = c.theatre; th.freeze(true); setInterval(() => th.still && th.frame(0.1), 500);
  const picture = async () => {
    const eye = () => (th.place === 'world' ? th.close : th.place === 'station' ? th.base : th.rig); th.freeze(false);
    await wait(1300); for (let i = 0; i < 90 && eye().away > 0.03; i++) await wait(100);
    await window.__picture(`${kind()}, week ${game()?.week}`); th.freeze(true);
  };
  await begin(seed); await wait(600); let used = 0, last = performance.now(), before = '', same = 0, moved = 0;
  while (used < seconds * 1000 && !(until && (game()?.week ?? 0) >= until)) {
    // Either the clock moves or the screen does. When neither has for a while, whatever was tried, there is no way on from here.
    const s = game(), u = c.ui, t = performance.now(), sign = `${s?.week} ${s?.second} ${u.stage} ${document.querySelector('#app').textContent}`;
    used += Math.min(250, t - last); last = t; if (sign !== before) { before = sign; same = 0; moved = used; } else same++;
    if (same > 25 && used - moved > 8000)
      return { stuck: trail.slice(-12), at: kind(), busy: u.busy, speed: u.speed, screen: sign.slice(0, 300), count, steps, week: s?.week };
    if (u.stage === 'title') { // it pressed "To the title", or the story is over
      const door = all('.t-door.first')[0]; tick(door ? 'continue' : 'another game');
      if (door) door.click(); else await begin(seed + 100 * ++games); await wait(400); continue;
    }
    hand('pointermove'); if (u.busy) { if (r() < 0.1) hand('pointerdown'); await wait(40); continue; } // now and then it is too impatient to watch
    if (album) { const k = kind(); seen[k] = (seen[k] ?? 0) + 1; if (seen[k] <= album) await picture(); }
    let b = null, name = ''; const pick = (k, sel, odds = 1) => { if (b || r() > odds) return; const l = all(sel); if (l.length) { b = any(l); name = k; } };
    pick('result', '.result .btn.gold'); pick('fight', '.tactic .choose'); pick('option', '.option .choose'); pick('between', '.between .two .btn');
    if (!b && document.querySelector('.scene.leap')) {
      const back = '.scene.leap .launch .btn:not(.gold)';
      pick('back', back, 0.1); pick('launch', '.scene.leap .btn.gold', 0.8); pick('another stop', '.scene.leap .stop:not(.on)', 0.5); pick('how', '.scene.leap .approach button:not(.on)', 0.5); pick('back', back);
    }
    pick('scene button', '.scene .btn.gold'); pick('season', '.seasoncard .btn'); pick('last pages', '.ending .btn.gold'); pick('last pages', '.ending .btn');
    pick('while we were gone', '.back .btn.gold'); pick('launch', '.system .launch .btn.gold', 0.8); pick('calculate', '.computer .btn.gold', 0.5);
    pick('build here', '.work', 0.9); pick('plot', '.landpanel .btn.wide', 0.4); pick('card', '.asked .card', 0.15);
    if (u.panel) { pick('close', '.sheet header .btn', 0.35); pick('in a sheet', '.sheet .body button', 0.8); pick('close', '.sheet header .btn'); }
    if (u.land) pick('up', '.landpanel header .btn');
    if (!b && u.stage === 'game' && !s.ending && !s.field && !s.queue.length && !u.panel && !u.land) {
      const k = r(), known = s.worlds.filter(w => w.kind === 'world' && w.know >= 1);
      if (k < 0.3) { c.openWorld(any(known).i); tick('look at a system'); steps++; await wait(60); continue; }
      if (k < 0.303 && all('.dial').length) { leave(); trail.push('another tab'); tick('another tab'); await wait(60); continue; }
      if (k < 0.37) pick('tab', '.top nav .btn'); else if (k < 0.42) pick('advice', '.advice .say'); else if (k < 0.47) pick('mate', '.crew .mate');
      else if (k < 0.53) pick('ground', '.system .ground'); else if (k < 0.56) pick('news', '.feed .news');
      else if (k < 0.58) pick('take back', '.endweek .btn.quiet');
      // Mostly in a hurry. Now and then it stops the clock, or lets it walk.
      else if (u.speed < 3) { pick('skip ahead', '.goon', 0.85); pick('speed', '.speeds button', 0.7); pick('paused', '.stopped', 0.7); pick('dial', '.dial'); }
      else if (k > 0.97) { pick('stop here', '.goon', 0.3); pick('speed', '.speeds button', 0.6); pick('dial', '.dial'); }
    }
    if (!b) { await wait(40); continue; }
    trail.push(`${name}: ${b.textContent.slice(0, 40)}`); tick(name); b.click(); steps++; await wait(30);
  }
  const s = game(), left = s?.worlds.filter(w => w.kind === 'world' && !w.silent).length;
  return { count, steps, week: s?.week, second: s?.second, ending: s?.ending, left };
}, { seconds, seed, start, until, album }).catch(e => ({ stuck: [String(e.stack ?? e).slice(0, 700)] }));
if (pictures.length) {
  const w = 640, h = 372, across = 3, label = text => Buffer.from(`<svg width="${w}" height="${h}"><rect y="${h - 24}" width="${w}" height="24" fill="#000a"/><text x="8" y="${h - 7}" font-family="sans-serif" font-size="15" fill="#fff">${text}</text></svg>`);
  const tiles = await Promise.all(pictures.map(async (p, i) => ({ input: await sharp(p.image).resize(w, h).composite([{ input: label(p.name) }]).toBuffer(), left: (i % across) * (w + 4), top: Math.floor(i / across) * (h + 4) })));
  await sharp({ create: { width: across * (w + 4), height: Math.ceil(tiles.length / across) * (h + 4), channels: 3, background: '#333' } }).composite(tiles).png().toFile(`${out}/album-${seed}.png`);
}
await page.screenshot({ path: `${out}/end-${seed}.png`, timeout: 60000 }).catch(() => {});
console.log(`seed ${seed}:`, JSON.stringify(done)); await stop(errors.length || done.stuck);
