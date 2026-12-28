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
import { set, ui } from './session.ts';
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
/** How tall somebody stands, and how high the line of a shot leaves them and arrives. */
const TALL = 0.11, CHEST = 0.065;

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

function Panel({ hex, from, kind, label, children }: { hex: number; from?: number; kind: string; label: string; children: ComponentChildren }) {
  return <section class={cx('aim-panel', kind, from !== undefined && !ui.battle.why && 'shut')} data-hex={hex} data-from={from} role="status" aria-label={label}>{children}</section>;
}

/** On a narrow screen a panel about two people shows its first line only, until this is touched. The choice is kept for the battle. */
function Why() {
  return <button type="button" class="btn plain small aim-why" aria-expanded={!!ui.battle.why} onClick={() => set({ battle: { ...ui.battle, why: !ui.battle.why } })}>why</button>;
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
  return <Panel hex={t.at} from={p.at} kind="shot" label={`A shot at ${name(s, t)}`}>
    <header><strong>{a.odds.chance}%</strong><span><b>{name(s, t)}</b>Health −{does.hurt}<br />Resolve −{does.resolve}</span><Why /></header>
    <OddsSum odds={a.odds} skill="force" />
    {many && <p class="aim-turn"><button type="button" class="btn plain small" aria-label="The warden before" onClick={() => next(-1)}>‹</button><button type="button" class="btn plain small" aria-label="The next warden" onClick={() => next(1)}>›</button></p>}
  </Panel>;
}

function Word({ s, p, t }: { s: GameState; p: Fighter; t: Fighter }) {
  const o = check(s, 'talk', p.id); if ('why' in o) return null;
  const left = s.field!.clash!.battle!.resolve, falls = (n: number): number => Math.min(n, left);
  return <Panel hex={t.at} from={p.at} kind="word" label={`A word with ${name(s, t)}`}>
    <header><strong>{o.chance}%</strong><span><b>{name(s, t)}</b>Resolve −{or(falls(TALK.success), falls(TALK.triumph))}<br />At a price −{falls(TALK.setback)} and {strained(NERVES.setback)}<br />Gone wrong: {strained(NERVES.failure)}</span><Why /></header>
    <OddsSum odds={o} />
  </Panel>;
}

function Surgery({ s, p, q }: { s: GameState; p: Fighter; q: Fighter }) {
  const o = check(s, 'patch', p.id); if ('why' in o) return null;
  return <Panel hex={q.at} from={p.at} kind="surgery" label={`Surgery for ${name(s, q)}`}>
    <header><strong>{o.chance}%</strong><span><b>{name(s, q)}</b>Health +{or(HEALS.success, HEALS.triumph)}</span><Why /></header>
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
    {!!p.suit && <p>Your suit still takes one hit</p>}
    {d.from.map(f => <p key={f.foe.id} class="aim-line"><span>{name(s, f.foe)}, {COVER[f.cover]}</span><i>{f.chance}%</i></p>)}
    <p>{beside.length ? `Beside it: ${list(beside)} cover` : 'No cover beside it'}</p>
    <p>{typeof d.best === 'string' ? d.best : <><b>Best shot {d.best.chance}%</b>, {name(s, d.best.foe)}{d.later && ', next turn'}</>}</p>
  </Panel>;
}

export interface Box { left: number; top: number; right: number; bottom: number }
interface Point { x: number; y: number }
interface Size { w: number; h: number }
/** What a panel must leave free while somebody is aimed at. The one who is aimed at matters most, then the shooter and the line, then other chances. */
export interface Keep { target: Box[]; shooter: Box; line: [Point, Point]; others: Box[] }
/** Between a panel and its point, and between one panel and another. */
const GAP = 34, APART = 6;
const within = (v: number, low: number, high: number): number => Math.max(low, Math.min(high, v));
const boxAt = ({ x, y }: Point, { w, h }: Size): Box => ({ left: x, top: y, right: x + w, bottom: y + h });
const shared = (a: Box, b: Box): number => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

/** How long the part of a line is that lies under a box. */
export function under([a, b]: [Point, Point], box: Box): number {
  let from = 0, to = 1;
  for (const [start, way, low, high] of [[a.x, b.x - a.x, box.left, box.right], [a.y, b.y - a.y, box.top, box.bottom]]) {
    if (!way) { if (start <= low || start >= high) return 0; continue; }
    const one = (low - start) / way, two = (high - start) / way;
    from = Math.max(from, Math.min(one, two)); to = Math.min(to, Math.max(one, two));
  }
  return Math.max(0, to - from) * Math.hypot(b.x - a.x, b.y - a.y);
}

/** How much a box hides of what must be seen. 0 when it hides nothing. */
export function hides(box: Box, keep: Keep): number {
  const of = (list: Box[]): number => list.reduce((n, k) => n + shared(box, k), 0);
  return of(keep.target) * 1e6 + of([keep.shooter]) * 4 + under(keep.line, box) * 100 + of(keep.others);
}

const hidesShot = (box: Box, keep: Keep): boolean => shared(box, keep.shooter) > 0 || under(keep.line, box) > 0;

/** Where somebody stands on the screen, from their feet to their head. */
export function figure(feet: Point, head: Point): Box {
  const half = Math.max(8, (feet.y - head.y) * 0.35);
  return { left: Math.min(feet.x, head.x) - half, top: head.y - half / 2, right: Math.max(feet.x, head.x) + half, bottom: feet.y + half / 2 };
}

/** What has to stay free of a shot from one hexagon to another. `tags` are the chances above heads, `picked` the one of who is aimed at. */
export function shotKeep(screenOf: (hex: number, high: number) => Point | null, from: number, to: number, picked?: Box, others: Box[] = []): Keep | null {
  const [a, b, c, d, e, f] = [[from, 0], [from, TALL], [from, CHEST], [to, 0], [to, TALL], [to, CHEST]].map(([hex, high]) => screenOf(hex, high));
  if (!a || !b || !c || !d || !e || !f) return null;
  return { shooter: figure(a, b), target: [figure(d, e), ...(picked ? [picked] : [])], line: [c, f], others };
}

/** The places a panel may take, in the order in which they are tried: right, left, above, below, the corners of the room, then around what has to be seen. */
function places(at: Point, size: Size, room: Box, keep: Keep): (Point | null)[] {
  const { w, h } = size, x = (v: number): number => within(v, room.left, room.right - w), y = (v: number): number => Math.max(room.top, Math.min(room.bottom - h, v));
  const fitting = (p: Point): Point | null => (p.x >= room.left && p.x + w <= room.right && p.y >= room.top && p.y + h <= room.bottom ? p : null);
  const all = [...keep.target, keep.shooter], left = Math.min(...all.map(k => k.left)), top = Math.min(...all.map(k => k.top)), right = Math.max(...all.map(k => k.right)), bottom = Math.max(...all.map(k => k.bottom));
  const t = keep.target, high = Math.min(...t.map(k => k.top)), low = Math.max(...t.map(k => k.bottom));
  return [
    fitting({ x: at.x + GAP, y: y(at.y - h / 2) }), fitting({ x: at.x - GAP - w, y: y(at.y - h / 2) }),
    fitting({ x: x(at.x - w / 2), y: at.y - GAP - h }), fitting({ x: x(at.x - w / 2), y: at.y + GAP }),
    { x: room.left, y: room.top }, { x: x(room.right), y: room.top }, { x: room.left, y: y(room.bottom) }, { x: x(room.right), y: y(room.bottom) },
    fitting({ x: right + APART, y: y(at.y - h / 2) }), fitting({ x: left - APART - w, y: y(at.y - h / 2) }),
    fitting({ x: x(at.x - w / 2), y: top - APART - h }), fitting({ x: x(at.x - w / 2), y: bottom + APART }),
    fitting({ x: x(at.x - w / 2), y: high - APART - h }), fitting({ x: x(at.x - w / 2), y: low + APART }),
  ];
}

/**
 * Where a panel goes that is about a point, always within the room. About two people: the first place that hides nothing of them, else the one that
 * hides the least; `was` is the place it has, which it keeps unless it hides something and another place would not, or it hides the shooter or the line
 * and another place hides less than half as much. Else: right of the point, else left of it, else above or below.
 */
export function beside(at: Point, size: Size, room: Box, keep?: Keep | null, was?: number): Point & { side?: number } {
  if (keep) {
    const found = places(at, size, room, keep).flatMap((p, side) => (p ? [{ ...p, side, cost: hides(boxAt(p, size), keep) }] : []));
    const best = found.reduce((a, b) => (b.cost < a.cost ? b : a)), had = found.find(p => p.side === was);
    const stays = had && (had.cost === 0 || (best.cost > 0 && had.cost < 1e6 && !(hidesShot(boxAt(had, size), keep) && best.cost < had.cost / 2)));
    const { x, y, side } = stays ? had : best;
    return { x, y, side };
  }
  const right = at.x + GAP, left = at.x - GAP - size.w, middle = within(at.y - size.h / 2, room.top, room.bottom - size.h);
  if (right + size.w <= room.right) return { x: right, y: middle };
  if (left >= room.left) return { x: left, y: middle };
  const above = at.y - GAP - size.h, y = above >= room.top || at.y > (room.top + room.bottom) / 2 ? above : at.y + GAP;
  return { x: within(at.x - size.w / 2, room.left, room.right - size.w), y: within(y, room.top, room.bottom - size.h) };
}

/** Where a second panel goes so that it leaves the first one free: beside its point, else beside the first. Null when there is no room for both. */
export function clearOf(at: Point, size: Size, room: Box, taken: Box, keep?: Keep | null): Point | null {
  const want = beside(at, size, room);
  const free = (p: Point): boolean => p.x >= room.left && p.x + size.w <= room.right && p.y >= room.top && p.y + size.h <= room.bottom && !shared(boxAt(p, size), taken);
  const found = [want, { x: at.x - GAP - size.w, y: want.y }, { x: taken.right + APART, y: want.y }, { x: taken.left - APART - size.w, y: want.y },
    { x: want.x, y: taken.bottom + APART }, { x: want.x, y: taken.top - APART - size.h }].filter(free);
  if (!keep) return found[0] ?? null;
  const rated = found.map(p => ({ p, box: boxAt(p, size) })).filter(r => !hidesShot(r.box, keep)).map(r => ({ p: r.p, cost: hides(r.box, keep) })).filter(r => r.cost < 1e6).sort((a, b) => a.cost - b.cost);
  return rated[0]?.p ?? null;
}

/**
 * How far up each chance above a head has to move so that all can be read. The one who is aimed at stays, then the nearer ones; a farther one moves up,
 * at most two heights, until hardly any of it lies under another.
 */
export function stack(tags: { x: number; y: number; w: number; h: number; picked: boolean }[]): number[] {
  const lifts = tags.map(() => 0), placed: Box[] = [];
  for (const i of tags.map((_, i) => i).sort((a, b) => +tags[b].picked - +tags[a].picked || tags[b].y - tags[a].y)) {
    const t = tags[i], box = (up: number): Box => boxAt({ x: t.x - t.w / 2, y: t.y - t.h - up }, t), worst = (up: number): number => Math.max(0, ...placed.map(p => shared(p, box(up))));
    if (!t.picked) {
      const ups = Array.from({ length: 13 }, (_, k) => (k * t.h) / 6);
      lifts[i] = ups.find(up => worst(up) <= (t.w * t.h) / 8) ?? ups.reduce((a, b) => (worst(b) < worst(a) ? b : a));
    }
    placed.push(box(lifts[i]));
  }
  return lifts;
}

/** Keep everything beside its hexagon while the camera moves. */
function follow(layer: HTMLElement): () => void {
  let frame = 0, shot = '', side: number | undefined;
  const screenOf = (hex: number, high: number): Point | null => theatre?.screenOf(hex, high) ?? null;
  const step = (): void => {
    frame = requestAnimationFrame(step);
    const width = innerWidth, height = innerHeight, bars = BARS[layoutOf(width, height)], room: Box = { left: 6, top: bars.top, right: width - 6, bottom: height - bars.bottom };
    const move = (el: HTMLElement, to: Point): void => { el.style.transform = `translate(${Math.round(to.x)}px,${Math.round(to.y)}px)`; };
    const tags = [...layer.querySelectorAll<HTMLElement>('.aim-tag')].flatMap(el => {
      const at = screenOf(Number(el.dataset.hex), OVERHEAD);
      el.classList.toggle('on', !!at);
      return at ? [{ el, hex: el.dataset.hex, x: at.x, y: at.y, w: el.offsetWidth, h: el.offsetHeight, picked: el.classList.contains('picked') }] : [];
    });
    const boxes = stack(tags).map((up, i) => { const t = tags[i], to = { x: t.x - t.w / 2, y: t.y - t.h - up }; move(t.el, to); return { hex: t.hex, box: boxAt(to, t) }; });
    let taken: Box | undefined, keep: Keep | null = null;
    for (const el of layer.querySelectorAll<HTMLElement>('.aim-panel')) {
      const { hex, from } = el.dataset, at = screenOf(Number(hex), 0);
      el.classList.toggle('on', !!at); if (!at) continue;
      const size = { w: el.offsetWidth, h: el.offsetHeight };
      if (from !== undefined) {
        keep = shotKeep(screenOf, Number(from), Number(hex), boxes.find(b => b.hex === hex)?.box, boxes.filter(b => b.hex !== hex).map(b => b.box));
        if (shot !== `${from}>${hex}`) { shot = `${from}>${hex}`; side = undefined; }
      }
      const to = taken ? clearOf(at, size, room, taken, keep) : beside(at, size, room, from !== undefined ? keep : null, side);
      if (!to) { el.classList.remove('on'); continue; }
      if (from !== undefined) side = (to as { side?: number }).side;
      taken = boxAt(to, size);
      move(el, to);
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
