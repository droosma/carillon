// What a player reads before they shoot or move, beside the place it is about: the odds with every reason, who can hit a hexagon,
// whom a charge would hit. Every number is asked of the rules. docs/BATTLES.md, "The first battle, in full".
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { moves, why } from '../core/battle/battle.ts';
import { next as around } from '../core/battle/field.ts';
import { blast } from '../core/battle/loud.ts';
import { aim, targets, theirChance, toll, type Aim } from '../core/battle/shots.ts';
import { cover } from '../core/battle/sight.ts';
import { check, HEALS, NERVES, TALK } from '../core/battle/words.ts';
import { byId } from '../core/people.ts';
import { list } from '../core/text.ts';
import type { Fighter, GameState } from '../core/types.ts';
import { BARS, layoutOf } from '../view/battle-view.ts';
import { cx, OddsSum } from './parts.tsx';
import { ui } from './session.ts';
import { theatre } from './stage.ts';

export function name(s: GameState, q: Fighter): string {
  if (q.side === 'ours') return byId(s, q.id)!.short;
  return q.head ? 'Warden leader' : `Warden ${s.field!.clash!.battle!.who.filter(p => p.side === 'theirs').indexOf(q) + 1}`;
}

const COVER = ['in the open', 'half cover', 'full cover'] as const;
const or = (a: number, b: number): string => (a === b ? `${a}` : `${a}, or ${b}`);
const strained = (n: number): string => (n === 1 ? 'a Strain' : `${n} Strain`);
/** How high above the ground a chance hangs, over the head of whoever it is about. */
const OVERHEAD = 0.14;

/** What a shot does when it works, and better than hoped: their health and their resolve. */
export function effect(s: GameState, a: Aim, t: Fighter): { hurt: string; resolve: string } {
  const b = s.field!.clash!.battle!, [works, better] = a.damage.map(d => toll(t, a.cover, d)), left = (n: number): number => Math.min(n, b.resolve);
  return { hurt: or(works.hurt, better.hurt), resolve: or(left(works.loss), left(better.loss)) };
}

export interface Danger {
  /** Every warden who can shoot at this one there, the surest first. */
  from: { foe: Fighter; chance: number; cover: 0 | 1 | 2 }[];
  most: number;
  /** The best shot from there, or why there is none. */
  best: { foe: Fighter; chance: number } | string;
  /** Getting there takes the last action. */
  later: boolean;
  /** What stands next to it. */
  low: number; tall: number;
}

/** What it would be to stand on a hexagon that can be reached. Null when it cannot be. */
export function dangerAt(s: GameState, p: Fighter, hex: number): Danger | null {
  const b = s.field!.clash!.battle!, cost = moves(s, p.id).get(hex); if (cost === undefined) return null;
  const foes = b.who.filter(q => q.side === 'theirs' && !q.out);
  const from = foes.flatMap(foe => { const { chance } = theirChance(s, foe.at, p.id, hex); return chance ? [{ foe, chance, cover: cover(b.field, hex, foe.at) }] : []; }).sort((x, y) => y.chance - x.chance);
  const shots = foes.flatMap(foe => { const a = aim(s, p.id, foe.id, hex); return 'why' in a ? [] : [{ foe, chance: a.odds.chance }]; }).sort((x, y) => y.chance - x.chance);
  const beside = around(hex).map(n => (n < 0 ? 0 : b.field.kind[n]));
  return { from, most: from[0]?.chance ?? 0, best: p.carries ? 'Hands full: no shot from there' : shots[0] ?? 'Nobody to shoot at from there', later: cost >= p.actions, low: beside.filter(k => k === 1).length, tall: beside.filter(k => k === 2).length };
}

function Panel({ hex, kind, label, children }: { hex: number; kind: string; label: string; children: ComponentChildren }) {
  return <section class={cx('aim-panel', kind)} data-hex={hex} role="status" aria-label={label}>{children}</section>;
}

interface Props {
  s: GameState; p: Fighter;
  /** The hexagon under the pointer, and the one that is looked at: that, or the one that was touched once. */
  over: () => number; hex: () => number;
  listen: (changed: () => void) => void;
  foe: (t: Fighter) => void; next: (way: 1 | -1) => void;
}

function Shot({ s, p, t, many, next }: { s: GameState; p: Fighter; t: Fighter; many: boolean; next: Props['next'] }) {
  const a = aim(s, p.id, t.id); if ('why' in a) return null;
  const does = effect(s, a, t);
  return <Panel hex={t.at} kind="shot" label={`A shot at ${name(s, t)}`}>
    <header><strong>{a.odds.chance}%</strong><span><b>{name(s, t)}</b>Health −{does.hurt}<br />Resolve −{does.resolve}</span></header>
    <OddsSum odds={a.odds} skill="force" />
    {many && <p class="aim-turn"><button type="button" class="btn plain small" aria-label="The warden before" onClick={() => next(-1)}>‹</button><button type="button" class="btn plain small" aria-label="The next warden" onClick={() => next(1)}>›</button></p>}
  </Panel>;
}

function Word({ s, p, t }: { s: GameState; p: Fighter; t: Fighter }) {
  const o = check(s, 'talk', p.id); if ('why' in o) return null;
  const left = s.field!.clash!.battle!.resolve, falls = (n: number): number => Math.min(n, left);
  return <Panel hex={t.at} kind="word" label={`A word with ${name(s, t)}`}>
    <header><strong>{o.chance}%</strong><span><b>{name(s, t)}</b>Resolve −{or(falls(TALK.success), falls(TALK.triumph))}<br />At a price −{falls(TALK.setback)} and {strained(NERVES.setback)}<br />Gone wrong: {strained(NERVES.failure)}</span></header>
    <OddsSum odds={o} />
  </Panel>;
}

function Surgery({ s, p, q }: { s: GameState; p: Fighter; q: Fighter }) {
  const o = check(s, 'patch', p.id); if ('why' in o) return null;
  return <Panel hex={q.at} kind="surgery" label={`Surgery for ${name(s, q)}`}>
    <header><strong>{o.chance}%</strong><span><b>{name(s, q)}</b>Health +{or(HEALS.success, HEALS.triumph)}</span></header>
    <OddsSum odds={o} />
  </Panel>;
}

function Charge({ s, p, to }: { s: GameState; p: Fighter; to: number }) {
  const b = s.field!.clash!.battle!, no = why(s, { a: 'charge', who: p.id, to });
  if (no) return <Panel hex={to} kind="charge" label="A charge"><p class="bad">{no}</p></Panel>;
  const { hurt, gone } = blast(s, to), hit = b.who.filter(q => hurt.includes(q.id)), ours = hit.filter(q => q.side === 'ours'), foes = hit.filter(q => q.side === 'theirs');
  const tall = gone.filter(i => b.field.kind[i] === 2).length, low = gone.length - tall;
  return <Panel hex={to} kind="charge" label="What the charge does">
    {ours.length > 0 && <p class="bad"><b>Hits our own: {list(ours.map(q => name(s, q)))}</b></p>}
    <p>{foes.length ? `Hits ${list(foes.map(q => name(s, q)))}, 1 each` : 'No warden is hit'}</p>
    <p>{gone.length ? `Gone: ${list([...(low ? [`${low} low`] : []), ...(tall ? [`${tall} tall`] : [])])} cover` : 'No cover is gone'}</p>
  </Panel>;
}

function Stand({ s, p, hex }: { s: GameState; p: Fighter; hex: number }) {
  const d = dangerAt(s, p, hex); if (!d) return null;
  const beside = [...(d.tall ? [`${d.tall} tall`] : []), ...(d.low ? [`${d.low} low`] : [])];
  return <Panel hex={hex} kind="stand" label="What it is to stand there">
    <p class={d.from.length ? 'bad' : 'good'}><b>{d.from.length ? `${d.from.length} can hit you there, at most ${d.most}%` : 'Nobody can hit you there'}</b></p>
    {d.from.map(f => <p key={f.foe.id} class="aim-line"><span>{name(s, f.foe)}, {COVER[f.cover]}</span><i>{f.chance}%</i></p>)}
    <p>{beside.length ? `Beside it: ${list(beside)} cover` : 'No cover beside it'}</p>
    <p>{typeof d.best === 'string' ? d.best : <><b>Best shot {d.best.chance}%</b>, {name(s, d.best.foe)}{d.later && ', next turn'}</>}</p>
  </Panel>;
}

export interface Box { left: number; top: number; right: number; bottom: number }
/** Between a panel and its point, and between one panel and another. */
const GAP = 34, APART = 6;
/** Where a panel goes that is about a point: right of it, else left of it, else above or below, and always within the room. */
export function beside(at: { x: number; y: number }, size: { w: number; h: number }, room: Box): { x: number; y: number } {
  const within = (v: number, low: number, high: number): number => Math.max(low, Math.min(high, v));
  const right = at.x + GAP, left = at.x - GAP - size.w, middle = within(at.y - size.h / 2, room.top, room.bottom - size.h);
  if (right + size.w <= room.right) return { x: right, y: middle };
  if (left >= room.left) return { x: left, y: middle };
  const above = at.y - GAP - size.h, y = above >= room.top || at.y > (room.top + room.bottom) / 2 ? above : at.y + GAP;
  return { x: within(at.x - size.w / 2, room.left, room.right - size.w), y: within(y, room.top, room.bottom - size.h) };
}

/** Where a second panel goes so that it leaves the first one free: beside its point, else beside the first. Null when there is no room for both. */
export function clearOf(at: { x: number; y: number }, size: { w: number; h: number }, room: Box, taken: Box): { x: number; y: number } | null {
  const want = beside(at, size, room);
  const free = ({ x, y }: { x: number; y: number }): boolean => x >= room.left && x + size.w <= room.right && y >= room.top && y + size.h <= room.bottom
    && (x + size.w <= taken.left || x >= taken.right || y + size.h <= taken.top || y >= taken.bottom);
  return [want, { x: at.x - GAP - size.w, y: want.y }, { x: taken.right + APART, y: want.y }, { x: taken.left - APART - size.w, y: want.y },
    { x: want.x, y: taken.bottom + APART }, { x: want.x, y: taken.top - APART - size.h }].find(free) ?? null;
}

/** Keep everything beside its hexagon while the camera moves. */
function follow(layer: HTMLElement): () => void {
  let frame = 0;
  const step = (): void => {
    frame = requestAnimationFrame(step);
    const width = innerWidth, height = innerHeight, bars = BARS[layoutOf(width, height)], room: Box = { left: 6, top: bars.top, right: width - 6, bottom: height - bars.bottom };
    let taken: Box | undefined;
    for (const el of layer.querySelectorAll<HTMLElement>('[data-hex]')) {
      const tag = el.classList.contains('aim-tag'), at = theatre?.screenOf(Number(el.dataset.hex), tag ? OVERHEAD : 0);
      el.classList.toggle('on', !!at); if (!at) continue;
      const size = { w: el.offsetWidth, h: el.offsetHeight }, to = tag ? { x: at.x - size.w / 2, y: at.y - size.h } : taken ? clearOf(at, size, room, taken) : beside(at, size, room);
      if (!to) { el.classList.remove('on'); continue; }
      if (!tag) taken = { left: to.x, top: to.y, right: to.x + size.w, bottom: to.y + size.h };
      el.style.transform = `translate(${Math.round(to.x)}px,${Math.round(to.y)}px)`;
    }
  };
  step();
  return () => cancelAnimationFrame(frame);
}

export function AimLayer({ s, p, over, hex, listen, foe, next }: Props) {
  const [, turn] = useState(0), layer = useRef<HTMLDivElement>(null);
  listen(() => turn(n => n + 1));
  useEffect(() => (layer.current ? follow(layer.current) : undefined), []);
  const b = s.field!.clash!.battle!, { doing, at } = ui.battle, q = b.who.find(k => k.id === at), looked = hex();
  const open = doing === 'shoot' ? targets(s, p.id) : [], thrown = doing === 'charge' ? (at ? Number(at) : over()) : -1;
  return <div class="battle-aim" ref={layer}>
    {open.map(t => { const k = b.who.find(w => w.id === t.at)!; return <button type="button" key={k.id} class={cx('aim-tag', k.id === at && 'picked')} data-hex={k.at} aria-label={`${name(s, k)}: ${t.aim.odds.chance}% to hit`} onClick={() => foe(k)}>{t.aim.odds.chance}%</button>; })}
    {q && doing === 'shoot' && <Shot s={s} p={p} t={q} many={open.length > 1} next={next} />}
    {q && doing === 'talk' && <Word s={s} p={p} t={q} />}
    {q && doing === 'patch' && <Surgery s={s} p={p} q={q} />}
    {thrown >= 0 && <Charge s={s} p={p} to={thrown} />}
    {(doing === '' || doing === 'shoot') && looked >= 0 && <Stand s={s} p={p} hex={looked} />}
  </div>;
}
