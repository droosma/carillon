// Clicks its way through the real interface for a while, with the clock of the game running, and reports errors and dead ends.
//   node tools/soak.mjs [seconds=45] [seed=1] [--start=12] [--until=20] [--album=2] [--battle]
// --battle: open the page with ?battle and play "Try a battle", one after the other, choosing at random what to press. --start and --until
// do not count then. A seed that can be divided by 3 plays on a screen as narrow as a phone, which has a button of its own.
// --start: begin with a game that the bot has already played up to this week. --until: stop as soon as this week is reached; if no number
// of seconds is given it may take a minute for every week. --album: take so many pictures of every kind of screen it meets, and put them
// together in .cache/shots/soak/album-<seed>.png.
// A week is 150 seconds of the game, and at the fastest speed twelve and a half of ours. Only seconds in which the page answers are counted,
// so that a busy computer makes the run longer instead of poorer. The run has the lowest priority and others go first, so its
// limits count drawn frames where they can: the start of the game may take START of them, and a dead end needs frames as well as seconds. The
// browser, the address and a screenshot have only seconds to go by, and may take LOAD.
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { createServer } from 'vite';
import './slots.mjs';
const LOAD = 2 * 3600_000, START = 36_000;
const flag = k => +(process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? 0), args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const battle = process.argv.includes('--battle'), start = battle ? 0 : flag('start'), until = battle ? 0 : flag('until'), album = flag('album'), seed = +(args[1] ?? 1), out = '.cache/shots/soak', pictures = [];
const seconds = +(args[0] ?? (until ? 60 * Math.max(1, until - Math.max(1, start)) : 45)); mkdirSync(out, { recursive: true });
const root = `${homedir()}/.cache/ms-playwright`, dir = readdirSync(root).filter(d => /^chromium-\d+$/.test(d)).sort().at(-1), exe = ['chrome-linux-arm64', 'chrome-linux', 'chrome-linux64'].map(p => `${root}/${dir}/${p}/chrome`).find(existsSync);
const server = await createServer({ logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } }); await server.listen(); const browser = await chromium.launch({ timeout: LOAD, executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] }), page = await browser.newPage({ viewport: battle && seed % 3 === 0 ? { width: 390, height: 740 } : { width: 1100, height: 640 } }); const errors = [];
page.on('console', m => { if (m.type() === 'error' && !/404|GPU|GL Driver/.test(m.text())) errors.push(m.text().slice(0, 500)); }); page.on('pageerror', e => errors.push(String(e.stack ?? e).slice(0, 700)));
await page.addInitScript(() => localStorage.setItem('carillon:settings', JSON.stringify({ quality: 'low', calm: true, muted: true, sound: 0, music: 0, drawn: {}, finished: [], text: 'normal' })));
const stop = async bad => {
  for (const e of [...new Set(errors)].slice(0, 6)) console.log('   ERROR', e);
  await browser.close(); await server.close(); process.exit(bad ? 1 : 0);
};
try {
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/${battle ? '?battle' : ''}`, { timeout: LOAD });
  await page.waitForFunction(`window.__ready === true || (window.__frames = (window.__frames ?? 0) + 1) > ${START}`, null, { timeout: 0, polling: 'raf' });
  if (!(await page.evaluate('window.__ready === true'))) throw new Error(`not ready after ${START} frames`);
} catch (e) { console.log(`seed ${seed}: the game did not start. ${String(e).split('\n')[0]}`); await stop(true); }
await page.exposeFunction('__picture', async name => { pictures.push({ name, image: await page.screenshot({ timeout: LOAD }) }); });
const done = await page.evaluate(async ({ seconds, seed, start, until, album, battle }) => {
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
  let drawn = 0; const th = c.theatre, frame = th.frame.bind(th); th.frame = dt => { frame(dt); drawn++; }; th.freeze(true); setInterval(() => th.still && th.frame(0.1), 500);
  const picture = async () => {
    const eye = () => (th.place === 'world' ? th.close : th.place === 'station' ? th.base : th.rig); th.freeze(false);
    await wait(1300); for (let i = 0; i < 90 && eye().away > 0.03; i++) await wait(100);
    await window.__picture(`${kind()}, week ${game()?.week}`); th.freeze(true);
  };
  // ---- a battle --------------------------------------------------------------------------------------------------------------------
  const player = async () => {
    const [{ moves }, { steps: apart, HEXES, WAY_OUT }, { chosenOf }] = await Promise.all([import('/src/core/battle/battle.ts'), import('/src/core/battle/field.ts'), import('/src/ui/battle.tsx')]);
    const pressed = Object.fromEntries(['Try a battle', 'Lead it yourself', 'Auto resolve before', 'Tactic by tactic', 'a person', 'Shoot', 'a chance above a warden', 'the warden before', 'the next warden', 'why', 'Take cover', 'Keep watch', 'Charge', 'Pulse', 'Surgery', 'Open a channel', 'Pick up', 'Put down', 'Leave', 'Take back', 'End turn', 'Skip', 'Auto resolve', 'Another one', 'To the first screen'].map(k => [k, 0]));
    const ended = [], counted = new WeakSet(), moods = ['bold', 'home', 'any']; let mood = 'any', fought = 0, how = '';
    const press = (name, b) => { pressed[name] = (pressed[name] ?? 0) + 1; trail.push(name); steps++; hand('pointerdown'); b.click(); };
    /** The less it has had its turn, the likelier. */
    const rare = (list, had = pressed) => { const odds = ([name]) => 1 / (1 + (had[name] ?? 0)) ** 2; let k = r() * list.reduce((n, o) => n + odds(o), 0); return list.find(o => (k -= odds(o)) <= 0) ?? list.at(-1); };
    /** Each of ours in turn, more or less: what somebody can do is only on the screen while they are the one. */
    const asked = {}, mate = () => { const l = all('.card-mate').map(e => [e.querySelector('b').textContent, e]); if (!l.length) return; const [who, card] = rare(l, asked); asked[who] = (asked[who] ?? 0) + 1; press('a person', card); };
    const named = (name, sel) => all(sel).map(b => [name, b]);
    /** What hangs over the picture has no offsetParent, and the screen itself says when it is up: `on`. Its `visibility` follows only with the next frame. */
    const over = (name, sel) => [...document.querySelectorAll(sel)].filter(b => b.closest('.aim-tag.on, .aim-panel.on') && b.getClientRects().length).map(b => [name, b]);
    const hex = (i, how = 'click') => { trail.push(`hexagon ${i} ${how}`); steps++; if (how !== 'hover') hand('pointerdown'); th.onHex(i, how); };
    /** Where to walk: each battle has a mind of its own, or nobody would ever get hurt, carry anybody or leave. */
    const walk = (b, p, reach) => {
      const down = b.who.filter(q => q.side === p.side && q.out === 'down'), foes = b.who.filter(q => q.side !== p.side && !q.out);
      const crew = q => game().crew.find(m => m.id === q.id), hurt = crew(p).role === 'medic' && !game().field.clash.used.includes('patch') ? b.who.filter(q => q.side === p.side && q !== p && !q.out && crew(q).hp < crew(q).maxHp) : [];
      const to = hurt.length ? hurt.map(q => q.at) : p.carries || mood === 'home' ? WAY_OUT : down.length ? down.map(q => q.at) : mood === 'bold' ? foes.map(q => q.at) : [];
      const list = [...reach.keys()], far = i => Math.min(...to.map(t => apart(i, t)));
      if (!to.length || r() < 0.25) return any(list);
      const best = Math.min(...list.map(far)); return any(list.filter(i => far(i) === best));
    };
    /** What is chosen wants a second click to happen. */
    const confirm = (s, b) => {
      const { doing, at } = c.ui.battle, foes = b.who.filter(q => q.side === 'theirs' && !q.out);
      if (doing === 'charge') return hex(at ? +at : any([...HEXES.keys()].filter(i => foes.some(q => apart(i, q.at) <= 1))));
      if (doing === 'lift') { const down = b.who.filter(q => q.side === 'ours'), l = all('.card-mate.down'); return l.length ? press('a person', any(l)) : hex(any(down).at); }
      const q = b.who.find(k => k.id === at) ?? any(doing === 'patch' ? b.who.filter(k => k.side === 'ours' && !k.out) : foes);
      const card = q.side === 'ours' && all('.card-mate')[b.who.filter(k => k.side === 'ours').indexOf(q)];
      if (doing === 'shoot' && at && r() < 0.3) { const l = all('[data-act="shoot"]'); if (l.length) return press('Shoot', l[0]); }
      if (card) press('a person', card); else hex(q.at);
    };
    const act = s => {
      const b = s.field.clash.battle, p = chosenOf(s), k = r();
      const buttons = [...all('.battle-acts .deed:not(.end)').map(e => [e.querySelector('b').textContent, e]), ...over('why', '.aim-why'), ...over('the warden before', '.aim-turn [aria-label="The warden before"]'), ...over('the next warden', '.aim-turn [aria-label="The next warden"]'), ...over('a chance above a warden', '.aim-tag'), ...named('Take back', '.battle-back')];
      const spent = !b.who.some(q => q.side === 'ours' && !q.out && q.actions > 0), end = () => { const l = all('[data-act="end"]'); if (l.length) press('End turn', l[0]); };
      // now and then, whatever the battle: so much that each run sees one end
      if (r() < 0.004) { const l = all('.battle-auto'); if (l.length) { how = ' by Auto resolve halfway'; return press('Auto resolve', l[0]); } }
      if (spent && k < 0.8) return end();
      if (c.ui.battle.doing && r() < 0.4) return confirm(s, b);
      if (k < 0.45 && buttons.length) return press(...rare(buttons));
      if (k < 0.68 && p) { const reach = moves(s, p.id); if (reach.size) { const to = walk(b, p, reach), how = r() < 0.2 ? 'touch' : 'click'; hex(to, 'hover'); hex(to, how); if (how === 'touch' && r() < 0.8) hex(to, how); return; } }
      if (k < 0.8) return mate();
      if (k < 0.87) return hex(any(b.who.filter(q => !q.out || q.out === 'down')).at, any(['hover', 'click', 'touch']));
      if (k < 0.89) return hex(Math.floor(r() * HEXES.length), any(['hover', 'click']));
      if (k < 0.95) { // the camera
        trail.push('camera'); const way = r(); if (way < 0.3) th.close.turn((r() - 0.5) * 300, (r() - 0.5) * 100); else if (way < 0.5) th.close.pan((r() - 0.5) * 200, (r() - 0.5) * 200);
        else th.canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: r() < 0.5 ? 100 : -100, bubbles: true, cancelable: true })); return;
      }
      end();
    };
    /** A person presses what they see. Sooner than that, a screen is not done with being drawn: #220. */
    const drawn = async () => { await wait(50); await wait(0); }; // the screen library runs its effects 35 ms after it has drawn, at the latest
    return {
      pressed, ended,
      /** The part of the screen that belongs to a battle. True when this screen was it. */
      async turn() {
        await drawn();
        for (let i = 0; i < 30 && c.ui.battle.doing === 'shoot' && !document.querySelector('.aim-tag.on'); i++) await wait(100); // the chances are hung up a frame or two later
        const s = game(), clash = s?.field?.clash;
        if (clash?.over && !counted.has(clash)) { counted.add(clash); ended.push(`${clash.over}${how}`); }
        if (c.ui.stage === 'title') { const l = all('.t-door[data-hot="b"]'); if (l.length) press('Try a battle', l[0]); await wait(400); return true; }
        if (document.querySelector('.scene.before')) {
          const l = [...all('.before .two .btn:not(.gold)').map(e => ['Lead it yourself', e]), ...named('Auto resolve before', '.before .two .btn.gold'), ...named('Tactic by tactic', '.before .by-tactic')];
          // each of them once, then mostly lead
          if (l.length) { const [name, e] = l.find(([n]) => !pressed[n]) ?? (r() < 0.8 ? l[0] : any(l)); if (name === 'Lead it yourself') mood = moods[(seed + fought++) % 3]; how = { 'Auto resolve before': ' by Auto resolve at once', 'Tactic by tactic': ' tactic by tactic' }[name] ?? ''; press(name, e); }
        } else if (clash?.battle && !clash.over) act(s);
        else if (clash?.over) { const l = [...named('Another one', '.scene.fight .two .btn.gold'), ...named('To the first screen', '.scene.fight .two .btn:not(.gold)')]; if (l.length) press(...rare(l)); else return false; }
        else return false;
        await wait(60); return true;
      },
      skip() { const l = all('.battle-hint button'); if (l.length && r() < 0.05) press('Skip', l[0]); },
    };
  };
  const fight = battle ? await player() : null;
  /** Until somebody has been put to training, it goes to the Training hall whenever it can, if there is one that works. */
  const { trainPlaces } = await import('/src/core/training.ts'); let tries = 0;
  const school = () => !count['put to training'] && !!game() && trainPlaces(game()) > 0 && tries < 40;
  const labs = () => (game()?.worlds ?? []).flatMap(w => w.planets.flatMap(p => p.works)).filter(k => k.id === 'field_lab').length;
  if (!fight) await begin(seed); await wait(600); const had = labs(); let used = 0, last = performance.now(), before = '', same = 0, moved = 0, movedAt = 0;
  while (used < seconds * 1000 && !(until && (game()?.week ?? 0) >= until)) {
    // Either the clock moves or the screen does. When neither has for a while, whatever was tried, there is no way on from here.
    const s = game(), u = c.ui, t = performance.now(), now = s?.field?.clash?.battle, field = now ? JSON.stringify([now.turn, now.who.map(p => [p.actions, p.at, p.out])]) : '';
    const sign = `${s?.week} ${s?.second} ${u.stage} ${field} ${document.querySelector('#app').textContent}`;
    used += Math.min(250, t - last); last = t; if (sign !== before) { before = sign; same = 0; moved = used; movedAt = drawn; } else same++;
    if (same > 25 && used - moved > 8000 && drawn - movedAt > 16)
      return { stuck: trail.slice(-12), at: kind(), busy: u.busy, speed: u.speed, screen: sign.slice(0, 300), count, steps, week: s?.week, ...(fight && { battles: fight.ended, pressed: fight.pressed }) };
    if (fight && !u.busy && (hand('pointermove'), await fight.turn())) continue;
    if (u.stage === 'title') { // it pressed "To the title", or the story is over
      const door = all('.t-door.first')[0]; tick(door ? 'continue' : 'another game');
      if (door) door.click(); else await begin(seed + 100 * ++games); await wait(400); continue;
    }
    hand('pointermove'); if (u.busy) { fight?.skip(); if (r() < 0.1) hand('pointerdown'); await wait(40); continue; } // now and then it is too impatient to watch
    if (album) { const k = kind(); seen[k] = (seen[k] ?? 0) + 1; if (seen[k] <= album) await picture(); }
    let b = null, name = ''; const pick = (k, sel, odds = 1) => { if (b || r() > odds) return; const l = all(sel); if (l.length) { b = any(l); name = k; } };
    pick('a new number', '.meet .btn.gold');
    // an outpost that can become something is seen to at once, or a run may never meet the choice
    if (u.panel === 'purpose') pick('choose a purpose', '.p-choose'); else if (!u.panel) { pick('a word from an outpost', '.asked .card.can-become', 0.8); pick('decide', '.decide', 0.8); }
    if (school() && u.stage === 'game' && !s.ending && !s.field && !s.queue.length && !u.back) {
      if (u.panel !== 'station' || (u.train === null && u.slot !== null)) { c.set({ panel: 'station', slot: null, train: null, world: -1, plan: null, land: null }); tries++; await wait(60); continue; }
      pick('put to training', '.tr-course'); pick('who trains', '.tr-who'); pick('to training', '.tr-put'); pick('call back', '.tr-back');
    }
    pick('result', '.result .btn.gold'); pick('fight', '.tactic .choose'); pick('option', '.option .choose'); pick('between', '.between .two .btn');
    if (!b && document.querySelector('.scene.leap')) {
      const back = '.scene.leap .launch .btn:not(.gold)';
      pick('back', back, 0.1); pick('launch', '.scene.leap .btn.gold', 0.8); pick('another stop', '.scene.leap .stop:not(.on)', 0.5); pick('how', '.scene.leap .approach button:not(.on)', 0.5); pick('back', back);
    }
    pick('scene button', '.scene .btn.gold'); pick('season', '.seasoncard .btn'); pick('last pages', '.ending .btn.gold'); pick('last pages', '.ending .btn');
    pick('while we were gone', '.back .btn.gold'); pick('launch', '.system .launch .btn.gold', 0.8); pick('calculate', '.computer .btn.gold', 0.5);
    pick('a lab', '.lifebox .btn'); pick('build', '.landpanel .btn.next', 0.5);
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
  if (fight) return { steps, battles: fight.ended.length, ended: fight.ended, pressed: fight.pressed };
  const s = game(), left = s?.worlds.filter(w => w.kind === 'world' && !w.silent).length, purposes = s?.worlds.flatMap(w => (w.purpose ? [w.purpose.id] : []));
  return { count, steps, purposes, week: s?.week, second: s?.second, ending: s?.ending, left, labs: { atStart: had, atEnd: labs() } };
}, { seconds, seed, start, until, album, battle }).catch(e => ({ stuck: [String(e.stack ?? e).slice(0, 700)] }));
if (pictures.length) {
  const w = 640, h = 372, across = 3, label = text => Buffer.from(`<svg width="${w}" height="${h}"><rect y="${h - 24}" width="${w}" height="24" fill="#000a"/><text x="8" y="${h - 7}" font-family="sans-serif" font-size="15" fill="#fff">${text}</text></svg>`);
  const tiles = await Promise.all(pictures.map(async (p, i) => ({ input: await sharp(p.image).resize(w, h).composite([{ input: label(p.name) }]).toBuffer(), left: (i % across) * (w + 4), top: Math.floor(i / across) * (h + 4) })));
  await sharp({ create: { width: across * (w + 4), height: Math.ceil(tiles.length / across) * (h + 4), channels: 3, background: '#333' } }).composite(tiles).png().toFile(`${out}/album-${seed}.png`);
}
await page.screenshot({ path: `${out}/end-${seed}.png`, timeout: LOAD }).catch(() => {});
console.log(`seed ${seed}:`, JSON.stringify(done)); await stop(errors.length || done.stuck);
