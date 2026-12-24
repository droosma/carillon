// The symbols of the gates on the screen: one by one, as an address, and lighting up while a gate is being called.
import { useEffect, useState } from 'preact/hooks';
import { addressCost, addressOf, addressPoints } from '../core/address.ts';
import { codaGate, lightYears } from '../core/map.ts';
import { ALPHABET, driftOf, rhythm } from '../core/symbols.ts';
import type { GameState, World } from '../core/types.ts';
import { SIGNS, signName } from '../view/signs.ts';
import { cx, tip } from './parts.tsx';
import { settings, ui } from './session.ts';
import './signs.css';

/** One symbol, as large as we want it. */
export const Sign = ({ n, size = 22, class: cls = '' }: { n: number; size?: number; class?: string }) => <svg class={`sign ${cls}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d={SIGNS[n]} fill="currentColor" /></svg>;
/** An address in one line. */
export const Signs = ({ list, size = 18, label = 'Address' }: { list: number[]; size?: number; label?: string }) => <span class="signs" role="img" aria-label={`${label}: ${list.map(signName).join(', ')}`}>{list.map((n, i) => <Sign key={i} n={n} size={size} class={i === list.length - 1 ? 'own' : ''} />)}</span>;

// ---- what the computer is doing -------------------------------------------------------------------------------------------
const round = (n: number): string => (n >= 100 ? String(Math.round(n / 10) * 10) : n >= 10 ? String(Math.round(n)) : n.toFixed(1)).replace(/\B(?=(\d{3})+$)/g, ',');
/** A distance that nobody can imagine, in the largest unit that still says something. */
const span = (km: number): string => (km > 9.4607e12 ? `${round(km / 9.4607e12)} light-years` : km > 1e12 ? `${round(km / 1e12)} trillion km` : `${round(km / 1e9)} billion km`);
/** What each of the six says, and why it has to be worked out: we see every star as it was, not as it is. */
export function working(s: GameState, w: World): { name: string; text: string }[] {
  const years = lightYears(w), d = driftOf(w, years), over = w === codaGate(s);
  return [
    { name: 'Along', text: over ? 'How far past the rim of our galaxy it lies.' : 'Where it is along the disc of the galaxy.' },
    { name: 'Across', text: 'Where it is across the disc.' },
    { name: 'Height', text: over ? 'How far above the disc. From there you see all of it at once.' : 'How far above or below the disc it lies.' },
    { name: 'Light', text: `When it is. The light we see left it ${years.toLocaleString('en-US')} years ago.` },
    { name: 'Drift', text: `Stellar drift: at ${d.speed} km a second it has come ${span(d.gone)} since then.` },
    { name: 'Pace', text: `Relativity: its clocks lose ${d.clocks >= 0.001 ? `${(d.clocks * 1000).toFixed(1)} milliseconds` : `${Math.round(d.clocks * 1e6)} microseconds`} a day on ours.` },
  ];
}
/** How many of the six we have. */
export const foundOf = (part: number): number => (part >= 1 ? 6 : Math.max(0, Math.min(5, Math.floor(part * 6))));
/** The symbols of an address: three say where, three say when, and the last is the gate that calls. The one that is being worked out keeps turning. */
export function Symbols({ s, w, busy = false, wide = false }: { s: GameState; w: World; busy?: boolean; wide?: boolean }) {
  const all = addressOf(s, w), known = w.know >= 2 ? 6 : foundOf(addressPoints(s, w) / addressCost(s, w)), turning = busy && known < 6, [, turn] = useState(0); useEffect(() => { if (!turning || settings.calm) return; const t = setInterval(() => turn(n => n + 1), 110); return () => clearInterval(t); }, [turning]);
  const cell = (n: number, i: number) => { const has = i < known || i >= 6, now = turning && i === known; return <span key={i} class={cx('sym', has && 'on', now && 'now', i >= 6 && 'own')} {...(wide ? tip(() => <p class="why">{i === all.length - 1 ? (all[i] === 0 ? 'Our own symbol, the same in every call. It says who is calling.' : 'The symbol of the gate that calls.') : i === 6 ? 'The other galaxy. Without this one the call goes nowhere.' : `${working(s, w)[i].name}. ${working(s, w)[i].text}`}</p>) : {})}>{has ? <Sign n={n} size={wide ? 25 : 21} /> : now && !settings.calm ? <Sign n={Math.floor(Math.random() * ALPHABET)} size={wide ? 25 : 21} /> : <i />}</span>; };
  return <div class={cx('symbols', wide && 'wide', all.length > 7 && 'long')} role="img" aria-label={known === 6 ? `Address: ${all.map(signName).join(', ')}` : `${known} of 6 symbols found`}>
    <span class="part">{all.slice(0, 3).map((n, i) => cell(n, i))}{wide && <small>where</small>}</span><span class="part">{all.slice(3, 6).map((n, i) => cell(n, i + 3))}{wide && <small>when</small>}</span><span class="part">{all.slice(6).map((n, i) => cell(n, i + 6))}{wide && <small>{all.length > 7 ? 'beyond, us' : 'us'}</small>}</span>
  </div>;
}
/** What is being worked out right now, with the real numbers. */
export function Step({ s, w, busy }: { s: GameState; w: World; busy: boolean }) {
  const n = foundOf(addressPoints(s, w) / addressCost(s, w)), d = working(s, w)[Math.min(5, n)]; return <p class="step">{busy ? <><b>{`Symbol ${n + 1} of 6: ${d.name.toLowerCase()}.`}</b> {d.text}</> : n ? `${n} of 6 symbols found. The last one is always ours.` : 'Six symbols to work out: three say where, three say when. The last one is ours.'}</p>;
}

// ---- a call ----------------------------------------------------------------------------------------------------------------
/** While a gate is being called its symbols light up, one for every bell. */
export function Calling() {
  const c = ui.call; if (!c) return null; const at = rhythm(c.signs);
  return <div class={cx('calling', settings.calm && 'calm')} key={c.id} role="status" aria-label={`Calling ${c.name}`}><span>{c.signs.map((n, i) => <i key={i} class={cx(i === c.signs.length - 1 && 'own')} style={{ animationDelay: `${at[i].toFixed(2)}s` }}><Sign n={n} size={44} /></i>)}</span><b>{c.name}</b></div>;
}
