import type { CSSProperties } from 'preact';
import { useEffect, useMemo } from 'preact/hooks';
import { BAL } from '../content/balance.ts';
import { FOES, TACTICS } from '../content/foes.ts';
import { autoChance } from '../core/battle/auto.ts';
import { moves, why, type BattleAct } from '../core/battle/battle.ts';
import { HEXES, hexAt, next, onField, steps } from '../core/battle/field.ts';
import { blast } from '../core/battle/loud.ts';
import { aim, targets } from '../core/battle/shots.ts';
import { check } from '../core/battle/words.ts';
import { standing } from '../core/field.ts';
import { byId } from '../core/people.ts';
import { list } from '../core/text.ts';
import type { Battle, Fighter, GameState } from '../core/types.ts';
import { BARS } from '../view/battle-view.ts';
import { AimLayer, name } from './battle-aim.tsx';
import { mark, onField as inBattle, seen, type Seen } from './battle-stage.ts';
import { leaveReport, OVER, Round } from './fight.tsx';
import { Icon } from './icons.tsx';
import { Bar, Button, cx, Dots, Face, Health, hideTip, Key, Strain, tip } from './parts.tsx';
import { Haul } from './scene.tsx';
import { act, game, playing, set, takeBack, takeBackName, toast, ui } from './session.ts';
import { skip, theatre } from './stage.ts';
import './battle.css';

type Doing = typeof ui.battle.doing;
let pointed = -1, theirs = false, looked = (): void => {}, turned = 0;
/** A wheel or a pad sends many steps for one movement of the hand. */
const WHEEL = 160;
const before = new Map<string, Action[]>();
let odds: { of: Battle; win: number } | null = null;

const battleOf = (s: GameState): Battle => s.field!.clash!.battle!;
/** For whatever runs later than the drawing it belongs to: by then the battle, or the whole game, can be gone. */
const current = (s: GameState): boolean => playing() && game() === s && inBattle(s);
const ourOwn = (b: Battle): Fighter[] => b.who.filter(p => p.side === 'ours');
const canAct = (p: { out?: Fighter['out']; actions: number }): boolean => !p.out && p.actions > 0;

export function chosenOf(s: GameState): Fighter | undefined {
  const ours = ourOwn(battleOf(s)), { who } = seen(s);
  return ours.find(p => p.id === ui.battle.chosen && !who[p.id].out) ?? ours.find(p => canAct(who[p.id])) ?? ours.find(p => !who[p.id].out);
}

function after(b: Battle, who: string): string {
  const ours = ourOwn(b), from = ours.findIndex(p => p.id === who);
  return [...ours.slice(from), ...ours.slice(0, from)].find(canAct)?.id ?? who;
}

const choose = (part: Partial<typeof ui.battle>): void => set({ battle: { ...ui.battle, doing: '', at: '', ...part } });

function order(s: GameState, a: BattleAct): void {
  theirs = a.a === 'end'; pointed = -1;
  before.clear(); for (const p of ourOwn(battleOf(s))) if (!p.out) before.set(p.id, actionsOf(s, p).map(a => ({ ...a, on: false })));
  if (!act({ do: 'battle', act: a }).ok) { theirs = false; return; }
  choose({ chosen: !('who' in a) ? '' : battleOf(s).who.find(p => p.id === a.who)!.out === 'down' ? a.who : after(battleOf(s), a.who) });
}

function mean(doing: Doing, at: string, refusal: string, go: () => void): void {
  if (ui.battle.doing === doing && ui.battle.at === at) return go();
  if (refusal) return toast(refusal, 'bad');
  choose({ chosen: ui.battle.chosen, doing, at });
}

/** The hexagon that is looked at: the one that was touched once, or the one under the pointer. */
const over = (): number => (!ui.battle.doing && ui.battle.at ? Number(ui.battle.at) : pointed);

/** On to the next warden who can be shot at. */
export function nextTarget(s: GameState, way: 1 | -1): void {
  const p = chosenOf(s); if (!p || ui.busy) return;
  const open = targets(s, p.id), i = open.findIndex(t => t.at === ui.battle.at); if (!open.length) return;
  choose({ chosen: p.id, doing: 'shoot', at: open[(i + way + open.length) % open.length].at });
}

export function wheel(s: GameState, way: 1 | -1): boolean {
  if (!current(s) || ui.battle.doing !== 'shoot') return false;
  const now = performance.now(), rested = now - turned >= WHEEL;
  turned = now; if (rested) nextTarget(s, way);
  return true;
}

function atFoe(s: GameState, p: Fighter, t: Fighter): void {
  if (ui.battle.doing === 'talk') { const a: BattleAct = { a: 'talk', who: p.id, at: t.id }; return mean('talk', t.id, why(s, a), () => order(s, a)); }
  const shot = aim(s, p.id, t.id), a: BattleAct = { a: 'shoot', who: p.id, at: t.id };
  mean('shoot', t.id, p.actions < 1 || 'why' in shot ? why(s, a) : '', () => order(s, a));
}

export function person(s: GameState, id: string): void {
  if (ui.busy || ui.hurried) return;
  const b = battleOf(s), p = chosenOf(s), q = ourOwn(b).find(k => k.id === id)!;
  if (p && q.out === 'down') return order(s, { a: 'lift', who: p.id, whom: q.id });
  if (p && q !== p && !q.out && ui.battle.doing === 'patch') { const a: BattleAct = { a: 'patch', who: p.id, whom: q.id }; return mean('patch', q.id, why(s, a), () => order(s, a)); }
  if (!q.out) choose({ chosen: q.id });
}

export function onHex(s: GameState, hex: number, how: 'hover' | 'click' | 'touch'): void {
  if (!current(s)) return;
  const c = s.field!.clash!;
  if (how === 'hover') { pointed = hex; paint(s); return looked(); }
  if (how === 'touch') pointed = -1;
  if (ui.busy || ui.hurried || c.over || hex < 0) return;
  const b = c.battle!, p = chosenOf(s); if (!p) return;
  if (ui.battle.doing === 'charge') { const a: BattleAct = { a: 'charge', who: p.id, to: hex }; return mean('charge', String(hex), why(s, a), () => order(s, a)); }
  const here = b.who.filter(q => q.at === hex && onField(q)), q = here.find(k => !k.out) ?? here[0];
  if (q?.side === 'ours') return person(s, q.id);
  if (q && !q.out) return atFoe(s, p, q);
  if (moves(s, p.id).has(hex)) {
    if (how === 'touch' && (ui.battle.doing || ui.battle.at !== String(hex))) return choose({ chosen: p.id, at: String(hex) });
    return order(s, { a: 'move', who: p.id, to: hex });
  }
  if (!ui.battle.doing) toast(why(s, { a: 'move', who: p.id, to: hex }), 'bad');
  choose({ chosen: p.id });
}

/** The six keys and where each points on the screen, in degrees: 90 is away from the player. */
const SIX: Record<string, number> = { e: 30, w: 90, q: 150, a: 210, s: 270, d: 330 };
/** The neighbour that lies the way of this key, seen by a camera that is turned by `yaw`. Stays put at the edge of the field. */
export function stepOn(at: { x: number; z: number }[], yaw: number, from: number, key: string): number {
  const middle = hexAt(0, 0), around = next(middle), angle = (i: number): number => { const x = at[around[i]].x - at[middle].x, z = at[around[i]].z - at[middle].z; return Math.atan2(-x * Math.sin(yaw) - z * Math.cos(yaw), x * Math.cos(yaw) - z * Math.sin(yaw)); };
  // whole sixths from the first direction, so that six keys are always six different ways; the little extra settles a tie the same way for all
  const first = angle(0), way = Math.sign(Math.sin(angle(1) - first)), sixths = Math.round(((SIX[key] * Math.PI) / 180 - first) / (Math.PI / 3) + 1e-6);
  const to = next(from)[(((way * sixths) % 6) + 6) % 6];
  return to < 0 ? from : to;
}

function movePointer(s: GameState, p: Fighter, key: string): void {
  const view = theatre?.battle; if (!view) return;
  pointed = stepOn(view.arena.at, theatre.close.goal.yaw, pointed >= 0 ? pointed : p.at, key);
  theatre.follow(pointed);
  const { doing } = ui.battle, side = doing === 'patch' ? 'ours' : doing === 'shoot' || doing === 'talk' ? 'theirs' : '';
  const there = battleOf(s).who.find(q => q.side === side && q.at === pointed && !q.out && q !== p);
  choose({ chosen: p.id, doing, at: there?.id ?? '' });
}

/** Enter: what is aimed at, or else the hexagon under the pointer. */
function enter(s: GameState): void {
  const { doing, at } = ui.battle;
  const hex = !at ? pointed : !doing || doing === 'charge' ? Number(at) : battleOf(s).who.find(q => q.id === at)!.at;
  onHex(s, hex, 'click');
}

/** The next or the one before of ours who can still do something. */
function turnTo(s: GameState, way: 1 | -1): void {
  const ours = ourOwn(battleOf(s)), from = ours.findIndex(p => p.id === chosenOf(s)?.id), n = ours.length;
  const found = ours.map((_, i) => ours[(((from + way * (i + 1)) % n) + n) % n]).find(canAct);
  if (found) { pointed = -1; choose({ chosen: found.id }); }
}

/** A key that gives an order or chooses. Holding it down counts once. */
export const countsOnce = (key: string): boolean => /^([1-5cxrglfz]|Enter|Space)$/i.test(key);

/** A key in a battle. True when it belongs to the battle, so that nothing else happens with it. `press` clicks the button that carries a key. */
export function battleKey(s: GameState, key: string, shift: boolean, press: (hot: string) => void): boolean {
  const k = key.length === 1 ? key.toLowerCase() : key, p = chosenOf(s), aiming = ui.battle.doing === 'shoot';
  if (k === 'Tab') turnTo(s, shift ? -1 : 1);
  else if (k === 'Escape' || k === 'Backspace') {
    if (!ui.battle.doing && !ui.battle.at && pointed < 0) return false;
    hideTip(); pointed = -1; choose({ chosen: p?.id ?? '' });
  }
  else if (p && k in SIX) movePointer(s, p, k);
  else if (k === 'Enter') enter(s);
  else if (aiming && k.startsWith('Arrow')) nextTarget(s, k === 'ArrowLeft' || k === 'ArrowDown' ? -1 : 1);
  else if (aiming && k === 'f') nextTarget(s, 1);
  else if (/^([1-5cxrglfz]|Space)$/.test(k)) {
    const no = p && actionsOf(s, p).find(a => a.hot === k)?.no;
    const mate = /^[1-5]$/.test(k) ? ourOwn(battleOf(s))[Number(k) - 1] : undefined;
    if (mate && !mate.out) pointed = -1;
    if (no) toast(no, 'bad'); else press(k);
  }
  else return false;
  return true;
}

function paint(s: GameState): void {
  if (!current(s) || ui.busy || !theatre?.battle) return;
  const { doing, at } = ui.battle;
  mark(s, chosenOf(s)?.id ?? '', over(), doing === 'shoot' || doing === 'talk' ? at : null, doing === 'charge' ? (at ? Number(at) : pointed) : -1, doing);
}

interface Action { id: string; hot: string; label: string; icon: string; cost: string; no: string; on?: boolean; press: () => void }

const nearest = (p: Fighter, group: Fighter[]): Fighter[] => [...group].sort((x, y) => steps(p.at, x.at) - steps(p.at, y.at));

function shootAction(s: GameState, p: Fighter): Action {
  const who = p.id, open = targets(s, who), foe = nearest(p, battleOf(s).who.filter(q => q.side === 'theirs' && !q.out))[0];
  const no = open.length ? '' : why(s, { a: 'duck', who }) || why(s, { a: 'shoot', who, at: foe?.id ?? '' });
  const on = ui.battle.doing === 'shoot';
  return { id: 'shoot', hot: 'f', label: 'Shoot', icon: 'assault', cost: '1 action, ends the turn', no, on, press: () => (on && ui.battle.at ? order(s, { a: 'shoot', who, at: ui.battle.at }) : choose({ chosen: who, doing: 'shoot', at: open[0].at })) };
}

function roleAction(s: GameState, p: Fighter): Action | null {
  const who = p.id, role = byId(s, who)!.role, b = battleOf(s), doing = ui.battle.doing;
  const toggle = (d: Doing, at = '') => () => choose({ chosen: who, doing: doing === d ? '' : d, at: doing === d ? '' : at });
  if (role === TACTICS.charge.role) return { id: 'charge', hot: 'r', label: 'Charge', icon: 'charge', cost: '1 action, once, loud', no: why(s, { a: 'charge', who, to: p.at }), on: doing === 'charge', press: toggle('charge') };
  if (role === TACTICS.tone.role) return { id: 'pulse', hot: 'r', label: 'Pulse', icon: 'tone', cost: '1 action, once, loud', no: why(s, { a: 'pulse', who }), press: () => order(s, { a: 'pulse', who }) };
  if (role === TACTICS.patch.role) {
    const o = check(s, 'patch', who), hurt = ourOwn(b).filter(q => q !== p && !q.out && !why(s, { a: 'patch', who, whom: q.id }));
    return { id: 'patch', hot: 'r', label: 'Surgery', icon: 'patch', cost: '1 action, once', no: 'why' in o ? o.why : '', on: doing === 'patch', press: toggle('patch', hurt[0]?.id) };
  }
  if (role === TACTICS.parley.role) {
    const o = check(s, 'talk', who), hears = nearest(p, b.who.filter(q => q.side === 'theirs' && !q.out && !why(s, { a: 'talk', who, at: q.id })));
    return { id: 'talk', hot: 'r', label: 'Open a channel', icon: 'parley', cost: '1 action', no: 'why' in o ? o.why : '', on: doing === 'talk', press: toggle('talk', hears[0]?.id) };
  }
  return null;
}

function liftAction(s: GameState, p: Fighter): Action {
  const who = p.id;
  if (p.carries) return { id: 'drop', hot: 'g', label: 'Put down', icon: 'down', cost: 'free', no: why(s, { a: 'drop', who }), press: () => order(s, { a: 'drop', who }) };
  const down = nearest(p, ourOwn(battleOf(s)).filter(q => q.out === 'down')), refusals = down.map(q => why(s, { a: 'lift', who, whom: q.id })), can = down.filter((_, i) => !refusals[i]);
  const no = can.length ? '' : refusals[0] ?? why(s, { a: 'lift', who, whom: '' });
  return { id: 'lift', hot: 'g', label: 'Pick up', icon: 'hand', cost: '1 action', no, on: ui.battle.doing === 'lift', press: () => (can.length === 1 ? order(s, { a: 'lift', who, whom: can[0].id }) : choose({ chosen: who, doing: 'lift' })) };
}

export function actionsOf(s: GameState, p: Fighter): Action[] {
  const who = p.id, plain = (a: 'duck' | 'watch' | 'leave', hot: string, label: string, icon: string, cost: string): Action => ({ id: a, hot, label, icon, cost, no: why(s, { a, who }), press: () => order(s, { a, who }) });
  const role = roleAction(s, p);
  return [shootAction(s, p), plain('duck', 'c', 'Take cover', 'hold', 'all that is left'), plain('watch', 'x', 'Keep watch', 'scout', byId(s, who)!.role === 'vanguard' ? 'all that is left, two shots' : 'all that is left'),
    ...(role ? [role] : []), liftAction(s, p), plain('leave', 'l', 'Leave', 'way', 'free')];
}

/** A finger has no Enter. */
const byKey = (words: string): string => (globalThis.matchMedia?.('(pointer: fine)').matches ? words : '');

function hint(s: GameState, p: Fighter | undefined): string {
  const { doing, at } = ui.battle, b = battleOf(s), q = b.who.find(k => k.id === at);
  if (!p) return 'Nobody of ours can stand.';
  if (doing === 'shoot' && q) { const a = aim(s, p.id, q.id); if (!('why' in a)) return `Click again${byKey(' or Enter')} to shoot. ${name(s, q)}: ${a.odds.chance}% to hit.`; }
  if (doing === 'talk') { const o = check(s, 'talk', p.id); return q && !('why' in o) ? `Click them again${byKey(' or Enter')} to speak. ${name(s, q)}: ${o.chance}% to be heard.` : `Click the warden to speak to${byKey(', or point and press Enter')}.`; }
  if (doing === 'patch') { const o = check(s, 'patch', p.id); return q && !('why' in o) ? `Click them again${byKey(' or Enter')} to operate. ${name(s, q)}: ${o.chance}% to mend a wound.` : `Click who to treat${byKey(', or point and press Enter')}.`; }
  if (doing === 'charge') {
    if (!at || !HEXES[Number(at)]) return `Click where the charge goes${byKey(', or point and press Enter')}.`;
    const { hurt, gone } = blast(s, Number(at)), hit = b.who.filter(k => hurt.includes(k.id));
    return `Click again${byKey(' or Enter')} to throw. Hits ${hit.length ? list(hit.map(k => name(s, k))) : 'nobody'}. Clears ${gone.length} ${gone.length === 1 ? 'hexagon' : 'hexagons'} of cover.`;
  }
  if (doing === 'lift') return `Click who to pick up${byKey(', or press their number')}.`;
  if (!doing && at) return 'Touch it again to walk there.';
  return seen(s).who[p.id].actions ? `${name(s, p)}: click a hexagon to walk, a warden to aim.` : `${name(s, p)} has no actions left.`;
}

const OUT = { down: 'down', carried: 'carried', left: 'through the gate', ran: 'gone' } as const;

function Cards({ s, chosen, now }: { s: GameState; chosen: string; now: Seen }) {
  return <div class="battle-cards" role="group" aria-label="The team">{ourOwn(battleOf(s)).map((p, i) => { const { hp, strain, actions, suit, out } = now.who[p.id], coat = suit ? 'suit whole' : 'suit broken', who = { ...byId(s, p.id)!, hp, strain, state: 'away' as const }; return <button type="button" key={p.id} class={cx('card-mate', p.id === chosen && 'on', out, !actions && 'spent')} aria-pressed={p.id === chosen} data-hot={`${i + 1}`} aria-label={`${who.short}, ${out ? OUT[out] : `${actions} actions left`}, ${coat}`} onClick={() => person(s, p.id)}>
    <Face of={who} size={42} /><b>{who.short}</b><span class="row"><Icon name={who.role} size={13} /><span class={cx('suit', !suit && 'broken')} title={coat}><Health of={who} /></span><Strain of={who} /></span>{out ? <em>{OUT[out]}</em> : <Dots n={actions} of={2} class="acts" />}<Key k={`${i + 1}`} />
  </button>; })}</div>;
}

function Actions({ s, p, locked, now }: { s: GameState; p: Fighter | undefined; locked: string; now: Seen }) {
  const left = ourOwn(battleOf(s)).filter(q => canAct(now.who[q.id])).length;
  return <div class="battle-acts" role="toolbar" aria-label={p ? `What ${name(s, p)} can do` : 'What can be done'}>
    {p && ((ui.busy && before.get(p.id)) || actionsOf(s, p)).map(a => { const no = locked || a.no; return <button type="button" key={a.id} class={cx('btn', 'plain', 'deed', a.on && 'on')} data-act={a.id} data-hot={a.hot} aria-disabled={no ? 'true' : undefined} aria-pressed={a.on} onClick={() => { hideTip(); if (!no && !ui.hurried) a.press(); }} {...(no ? tip(() => <p class="why">{no}</p>) : {})}>
      <Icon name={a.icon} size={20} /><b>{a.label}</b><small>{a.cost}</small>{a.no && <i>{a.no}</i>}<Key k={a.hot} />
    </button>; })}
    <button type="button" class={cx('btn', left ? 'plain' : 'gold', 'deed', 'end')} data-act="end" data-hot="Space" aria-disabled={locked ? 'true' : undefined} onClick={() => { hideTip(); if (!locked && !ui.hurried) order(s, { a: 'end' }); }}>
      <Icon name="end" size={20} /><b>End turn</b><small>{left ? `${left} can still do something` : 'Nobody has an action left'}</small><Key k="Space" />
    </button>
  </div>;
}

function End({ s }: { s: GameState }) {
  const c = s.field!.clash!;
  return <section class="scene fight battle-over" role="dialog" aria-label="How it ended"><header><p class="where"><b>{standing(s).name}</b><span>a fight</span></p><Haul f={s.field!} /></header><h2>{OVER[c.over]}</h2><Round s={s} c={c} />{leaveReport(() => { choose({ chosen: '' }); act({ do: 'field_next' }); })}</section>;
}

export function chanceKey(s: GameState): string {
  const c = s.field!.clash!, b = c.battle!;
  return JSON.stringify([b.turn, b.resolve, c.over, c.used, ourOwn(b).map(p => { const who = byId(s, p.id)!; return [p.out, who.hp, who.strain]; })]);
}

export function BattleScreen({ s }: { s: GameState }) {
  const c = s.field!.clash!, b = c.battle!;
  if (!ui.busy) theirs = false;
  const win = useMemo(() => (c.over || ui.busy ? 0 : autoChance(s)), [ui.busy || chanceKey(s)]);
  if (!ui.busy) { odds = { of: b, win }; before.clear(); }
  useEffect(() => {
    if (!theatre) return;
    theatre.onHex = (hex, how) => onHex(s, hex, how);
    theatre.onWheel = way => wheel(s, way);
    return () => { theatre.onHex = () => {}; theatre.onWheel = () => false; pointed = -1; };
  }, [s]);
  useEffect(() => { const t = setTimeout(() => paint(s)); return () => clearTimeout(t); });
  if (c.over && !ui.busy) return <End s={s} />;
  const taken = c.over ? '' : takeBackName(), back = (): void => { hideTip(); if (!locked && !ui.hurried && takeBack()) pointed = -1; };
  const p = chosenOf(s), now = seen(s), locked = theirs ? 'It is their turn.' : ui.busy ? 'Wait until it has happened.' : '';
  const size = Object.fromEntries(Object.entries(BARS).flatMap(([k, v]) => { const end = k === 'wide' ? '' : `-${k}`; return [[`--top${end}`, `${v.top}px`], [`--bottom${end}`, `${v.bottom}px`]]; })) as CSSProperties;
  return <div class="battle" style={size} role="region" aria-label={`A battle with ${FOES[c.foe].name}`}>
    <header class="battle-head">
      <p class="battle-score">
        <b class={cx('turn', theirs && 'theirs')} role="status">{theirs ? 'Their turn' : 'Your turn'}</b>
        <span>Turn {now.turn} of {BAL.battle.turns}</span>
        <span class="morale">Their resolve <Bar v={now.resolve} of={b.full} label="Their resolve" /> <b>{now.resolve}</b></span>
        {now.blade !== null && <span class="blade">{now.blade ? `Call blade takes ${now.blade} more` : 'Call blade broken'}</span>}
      </p>
      <p class="battle-hint">{theirs ? <>Click anywhere to hurry. <Button kind="quiet" class="small" onClick={() => { skip(); }}>Skip</Button></> : hint(s, p)}</p>
      {(!c.over || ui.busy) && <Button kind="quiet" class="small battle-auto" no={locked || undefined} onClick={() => { if (!locked && !ui.hurried) act({ do: 'auto' }); }}>Auto resolve{odds?.of === b ? `, ${odds.win}% to win` : ''}</Button>}
    </header>
    {p && !locked && !c.over && <AimLayer s={s} p={p} over={() => pointed} hex={over} listen={f => { looked = f; }} foe={t => atFoe(s, p, t)} next={way => nextTarget(s, way)} />}
    <Cards s={s} chosen={p?.id ?? ''} now={now} />
    <Actions s={s} p={p} locked={locked} now={now} />
    {taken && <button type="button" class="btn plain small battle-back" data-act="back" data-hot="z" aria-disabled={locked ? 'true' : undefined} onClick={back}><Icon name="undo" size={16} /><span>Take back: {taken}</span><Key k="z" /></button>}
  </div>;
}
