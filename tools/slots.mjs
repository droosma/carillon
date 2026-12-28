// One queue for every script that renders.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, getPriority, loadavg, setPriority } from 'node:os';

if (getPriority() < 10) setPriority(0, 10); // whatever else this computer is doing goes first; the browser that a script starts inherits this. Lower than that already: only an administrator may raise it

// Software rendering is heavy, so only a few of these run at a time on one machine, and fewer when it is busy; the rest wait their turn.
const most = () => (loadavg()[0] > cpus().length * 4 ? 1 : loadavg()[0] > cpus().length * 1.2 ? 2 : 4);
const slots = '.cache/shoot'; let mine = ''; mkdirSync(slots, { recursive: true }); const alive = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };
for (const t0 = Date.now(); !mine; ) { for (let i = 0; i < most() && !mine; i++) { const d = `${slots}/${i}`; try { mkdirSync(d); writeFileSync(`${d}/pid`, String(process.pid)); mine = d; } catch { let pid = 0; try { pid = +readFileSync(`${d}/pid`, 'utf8'); } catch {} if (pid && !alive(pid)) rmSync(d, { recursive: true, force: true }); } } if (!mine) { if (Date.now() - t0 > 400000) { console.log('gave up waiting for a free slot'); process.exit(1); } await new Promise(r => setTimeout(r, 400 + Math.random() * 400)); } }
const free = () => { if (mine) rmSync(mine, { recursive: true, force: true }); mine = ''; }; process.on('exit', free); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(1));
