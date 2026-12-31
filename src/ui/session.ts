// The game in progress, and everything around it that is not a rule: undo, saves, settings, what is open on screen.
// Screens read `game()` and `ui`, and change things with `act()` and `set()`.
import { useEffect, useState } from 'preact/hooks';
import { front, newGame, run, UNDOABLE, upgrade, VERSION, type Command } from '../core/game.ts';
import { stillHeard, toMeet, type System } from '../core/adviser.ts';
import { type NumberId } from '../content/numbers.ts';
import type { BattleAct, BattleEvent } from '../core/battle/battle.ts';
import { underWay } from '../core/labour.ts';
import { byId } from '../core/people.ts';
import { now } from '../core/time.ts';
import type { Approach, Change, Difficulty, GameState, KitId, News, PurposeId, Reply, WorkId } from '../core/types.ts';

/** Whether an address asks for battles. A link out of a sentence takes the comma or the full stop behind it along, and that has to work too. */
export const asksForBattle = (address: string): boolean => /[?&#]battle(?![a-z])/i.test(address);
/** Battles on the ground are being tried out: only with ?battle in the address of the page. */
export const trial: boolean = typeof location !== 'undefined' && [location.search, location.hash].some(asksForBattle);

// ---- what is on screen -------------------------------------------------------------------------------------------
export type Panel = 'station' | 'crew' | 'research' | 'envoys' | 'questions' | 'menu' | 'help' | 'purpose';
export interface Plan { world: number; /** Which of its planets. */ planet: number; team: string[]; approach: Approach; kits: KitId[]; /** The player has changed something: from then on the clock waits for them. */ own?: boolean }
/** Does the clock wait for a plan? Only for one the player is working on. */
export const planning = (): boolean => settings.wait && ui.world >= 0 && !!ui.plan?.own;
export interface Toast { id: number; text: string; tone: Change['tone'] }
export interface Ui {
  stage: 'loading' | 'title' | 'prologue' | 'game' | /** The last pages. The picture belongs to them. */ 'epilogue'; panel: Panel | null;
  /** The world whose panel is open, or -1, and what is planned for it. */ world: number; plan: Plan | null;
  /** What each full panel is showing: a room slot, a crew member, a power, a topic. */ slot: number | null; /** The choice of who trains and what, in the base: '' asks who, an id asks what that one learns. */ train: string | null; person: string; power: string; topic: string; /** Who is about to defend the gate chamber. */ guard: string[];
  /** Who should lead each choice, when the player picked somebody else than suggested. */ leads: Record<string, string>;
  /** Something is moving; choices wait. */ busy: boolean;
  toasts: Toast[]; /** Rule number of advice that was waved away, and in which week. */ quiet: Record<number, number>;
  /** Seen for the first time this session, to make new things light up. */ fresh: Partial<Record<System, boolean>>;
  hover: number; error: string;
  /** The number of the top bar whose explanation was asked for. */ explain: NumberId | '';
  battle: { chosen: string; doing: '' | 'shoot' | 'charge' | 'talk' | 'patch' | 'lift'; at: string; why?: boolean };
  hurried: boolean;
  /** Looking at the ground of a planet: which one, and which hexagon is chosen. */ land: { world: number; planet: number; at: number; /** What is looked at for that hexagon, and whether all of it is listed. */ pick?: WorkId; all?: boolean; sure?: string; choice?: number } | null;
  /** The choice of what an outpost becomes: where, which card waits for a second press, and who would live there. */ purpose: { world: number; sure: PurposeId | ''; lives: string };
  /** Worlds that lit up on the last trip, to be shown when the team is home, and the gate it came home from. */ found: number[]; from: number;
  /** How fast the clock runs: 0 stands still, 1 is a second for a second. */ speed: 0 | 1 | 2 | 3;
  /** What happened lately, newest last. */ feed: FeedItem[];
  /** What went on while the player was gone, until it has been read. `worked`: for how long, if the base ran out of orders before it was done. */ back: { seconds: number; lines: News[]; worked: number } | null;
  /** Nobody has touched anything for a while: only the work goes on. */ idle: boolean;
  /** A gate that is being called right now: its symbols are on the screen. */ call: { id: number; signs: number[]; name: string } | null;
  /** The team stands at a gate and looks at the map: where it would go on to, and how. */ leap: { world: number; planet: number; approach: Approach } | null;
  /** The same game has gone on in another tab. This one stands still until somebody decides. */ elsewhere: boolean;
}
export interface FeedItem extends News { id: number }
export const ui: Ui = { stage: 'loading', panel: null, world: -1, plan: null, slot: null, train: null, person: '', power: '', topic: '', guard: [], leads: {}, busy: false, toasts: [], quiet: {}, fresh: {}, hover: -1, error: '', explain: '', battle: { chosen: '', doing: '', at: '' }, hurried: false, purpose: { world: 0, sure: '', lives: '' }, found: [], from: 0, land: null, speed: 1, feed: [], back: null, idle: false, call: null, leap: null, elsewhere: false };

const subs = new Set<() => void>(); let turn = 0, asked = false;
/** Draw everything again, once, soon. */
export function redraw(): void { turn++; if (asked) return; asked = true; queueMicrotask(() => { asked = false; for (const f of [...subs]) f(); }); }
export function set(part: Partial<Ui>): void { Object.assign(ui, part); redraw(); }
/** Used once, by the root of the screen. Everything below it follows. */
export function useSession(): number { const [n, go] = useState(turn); useEffect(() => { const f = () => go(turn); subs.add(f); f(); return () => { subs.delete(f); }; }, []); return n; }
let count = 0;
export function toast(text: string, tone: Change['tone'] = 'plain', ms = 3600): void { const t = { id: ++count, text, tone }; ui.toasts = [...ui.toasts.filter(o => o.text !== text).slice(-3), t]; redraw(); setTimeout(() => { ui.toasts = ui.toasts.filter(o => o !== t); redraw(); }, ms); }

// ---- the game ------------------------------------------------------------------------------------------------------
let state: GameState | null = null; const past: { text: string; name: string; at: number }[] = [];
export const game = (): GameState => { if (!state) throw new Error('No game is running'); return state; };
export const playing = (): boolean => !!state;
const NAMES: Partial<Record<Command['do'], string>> = { build: 'building', move_room: 'moving a room', clear_room: 'clearing a room', repair: 'the repairs', study: 'the choice of project', relic: 'the decision about a relic', craft: 'making kit', recruit: 'hiring', dismiss: 'sending somebody home', perk: 'a promotion', way_station: 'the outpost', purpose: 'what the outpost became', settle_in: 'the move', call_back: 'calling them back', work: 'construction', clear_work: 'dismantling', compute: 'the address computer', compute_first: 'the address computer', compute_share: 'the share of Research', treaty: 'a treaty', break_treaty: 'breaking a treaty', gift: 'a gift' };
type Done = Reply & { lines?: Change[]; events?: BattleEvent[] };
const listeners: ((c: Command, r: Done) => void)[] = [];
const askers: ((c: Command) => void)[] = [];
export const onBefore = (f: (typeof askers)[number]): void => { askers.push(f); };
/** Told when the rules say no. */
let refused: () => void = () => {}; export const onRefuse = (f: () => void): void => { refused = f; };
/** Told after every command that went through. */
export const onAct = (f: (typeof listeners)[number]): void => { listeners.push(f); };
/** What can be taken back in a battle, and how the button names it. */
const KEPT: Partial<Record<BattleAct['a'], (name: string, load: string) => string>> = { move: n => `${n} walked`, lift: (n, load) => `${n} picked up ${load}`, drop: (n, load) => `${n} put ${load} down`, duck: n => `${n} took cover`, watch: n => `${n} kept watch` };
const battlePast: { before: string; name: string; who: string }[] = [];
function deedName(s: GameState, a: BattleAct): string {
  const b = s.field?.clash?.battle, say = KEPT[a.a]; if (!b || !say || !('who' in a)) return '';
  const load = a.a === 'lift' ? a.whom : b.who.find(q => q.id === a.who)?.carries;
  return say(byId(s, a.who)?.short ?? '', (load && byId(s, load)?.short) || '');
}
/** Carry out a command. A refusal is shown to the player in the rules' own words. */
export function act(c: Command): Done {
  const s = game(), deed = c.do === 'battle' && c.act.a in KEPT ? c.act as Extract<BattleAct, { who: string }> : null, before = UNDOABLE.has(c.do) || deed ? JSON.stringify(s) : '', rng = s.rng, name = deed ? deedName(s, deed) : ''; let r: Done;
  try { for (const f of askers) f(c); r = run(s, c); } catch (e) { console.error(e); toast('Something went wrong, and nothing was changed. The last save is safe.', 'bad', 6000); if (before) state = JSON.parse(before) as GameState; redraw(); return { ok: false, why: String(e) }; }
  if (!r.ok) { refused(); toast(r.why, 'bad'); return r; } if (c.do === 'lead') ui.battle = { chosen: '', doing: '', at: '' }; if (c.do === 'meet' || c.do === 'seen_ground' || c.do === 'life_told') { for (const f of listeners) f(c, r); keep(); redraw(); return r; } if (UNDOABLE.has(c.do)) { past.push({ text: before, name: NAMES[c.do] ?? 'that', at: now(s) }); if (past.length > 30) past.shift(); } else past.length = 0; if (deed && s.rng === rng && s.field?.clash?.battle && !s.field.clash.over) battlePast.push({ before, name, who: deed.who }); else battlePast.length = 0; for (const f of listeners) f(c, r); keep(); redraw(); return r;
}
/** Anything without dice can be taken back for this long, in seconds of the clock. */
const REGRET = 40;
export const undoName = (): string => past.at(-1)?.name ?? '';
/** Take back the last thing. The time that has gone by since then stays gone: it is played again without it. */
export function undo(): boolean {
  const p = past.pop(); if (!p || !state) return false; const until = now(state), after = state; state = JSON.parse(p.text) as GameState; stillHeard(after, state);
  while (now(state) < until) { const r = run(state, { do: 'pass', seconds: until - now(state) }); if (!r.ok || !r.passed) break; }
  toast(`Took back ${p.name}`); keep(); redraw(); return true;
}

let tookBack: () => void = () => {};
/** Told when a move in a battle has been taken back: the picture is behind. */
export const onTakeBack = (f: () => void): void => { tookBack = f; };
export const takeBackName = (): string => battlePast.at(-1)?.name ?? '';
/** Put back the state from before the last walk, load, cover or watch of a battle. */
export function takeBack(): boolean {
  const battle = state?.field?.clash?.battle, last = battle && battlePast.pop(); if (!battle || !last) return false;
  const kept = JSON.parse(last.before) as GameState, clash = kept.field!.clash!;
  // the battle and its field stay the same objects: the picture holds on to them
  clash.battle = Object.assign(battle, clash.battle, { field: Object.assign(battle.field, clash.battle!.field) }); state = kept;
  ui.battle = { chosen: last.who, doing: '', at: '' };
  tookBack(); toast(`Took back: ${last.name}`); keep(); redraw(); return true;
}

// ---- numbers of the top bar --------------------------------------------------------------------------------------
/** Not in the middle of anything: a mission, a scene, an animation, the news of an absence. */
const atLeisure = (s: GameState): boolean => ui.stage === 'game' && !ui.busy && !ui.elsewhere && !s.field && !front(s) && !s.ending;
/** A card that is due, when there is room for it. It does not come over the menu or the help. */
export const newNumber = (): NumberId | '' => (state && atLeisure(state) && !ui.back && ui.panel !== 'menu' && ui.panel !== 'help' ? toMeet(state) ?? '' : '');
/** The number that is being explained now, or nothing. */
export const explaining = (): NumberId | '' => (state && atLeisure(state) ? ui.explain : '') || newNumber();

// ---- time ------------------------------------------------------------------------------------------------------------
let news = 0, saved = 0;
/** Put it where the player sees it, for a while. */
export function tellNews(lines: News[]): void { if (lines.length) ui.feed = [...ui.feed, ...lines.map(l => ({ ...l, id: ++news }))].slice(-30); }
/** So many seconds go by in the game. `gone`: only the work goes on, because nobody is at the controls. */
export function elapse(seconds: number, gone = false): { passed: number; lines: News[] } {
  const s = game(); let r: ReturnType<typeof run>; try { r = run(s, gone ? { do: 'away', seconds } : { do: 'pass', seconds }); } catch (e) { console.error(e); ui.speed = 0; toast('Something went wrong with the clock, so it has been stopped. The last save is safe.', 'bad', 6000); return { passed: 0, lines: [] }; }
  if (!r.ok) return { passed: 0, lines: [] }; const lines = (r.lines ?? []) as News[], t = Date.now();
  while (past.length && now(s) - past[0].at > REGRET) past.shift(); if (s.queue.length || (gone && r.passed)) past.length = battlePast.length = 0; // what was done in our absence is not undone
  if (lines.length || t - saved > 10000) { saved = t; keep(); } return { passed: r.passed ?? 0, lines };
}
/** Back after so many real seconds: the labs have worked on, and nothing else has moved. */
export function comeBack(seconds: number): void {
  if (!state || state.ending || !(seconds >= 1)) return; const r = elapse(Math.min(seconds, 3e6), true); if (!r.lines.length) return; const worked = state.alone < 1 && underWay(state) ? r.passed : 0;
  // in the middle of a mission or a scene there is no place for a card: then it is ordinary news
  if (ui.back) ui.back = { seconds: ui.back.seconds + seconds, lines: [...ui.back.lines, ...r.lines], worked: worked || ui.back.worked };
  else if (seconds >= 60 && !state.field && !state.queue.length) ui.back = { seconds, lines: r.lines, worked }; else tellNews(r.lines); redraw();
}
export function begin(difficulty: Difficulty, veteran: boolean, seed = (Math.random() * 2 ** 31) | 0): GameState { state = newGame(seed, difficulty, veteran, settings.drawn); past.length = battlePast.length = 0; clean(); mine = Date.now(); redraw(); return state; }
function clean(): void { tried = false; Object.assign(ui, { explain: '', panel: null, world: -1, plan: null, land: null, leads: {}, quiet: {}, fresh: {}, slot: null, train: null, person: '', power: '', topic: '', battle: { chosen: '', doing: '', at: '' }, speed: 1, feed: [], back: null, idle: false, call: null, leap: null, elsewhere: false }); }
let tried = false;
/** Is this a game that is only being tried? Nothing of it is ever saved. */
export const trying = (): boolean => tried;
export function tryOut(s: GameState): void { clearTimeout(timer); state = s; past.length = battlePast.length = 0; clean(); tried = true; Object.assign(ui, { stage: 'game', busy: false }); redraw(); }
export function leave(): void { state = null; tried = false; past.length = battlePast.length = 0; redraw(); }

// ---- settings and saves ----------------------------------------------------------------------------------------------
export interface Settings { sound: number; music: number; /** How loud the voices are. */ voice: number; /** Read the story aloud by itself. */ aloud: boolean; muted: boolean; calm: boolean; quality: 'auto' | 'high' | 'low'; text: 'normal' | 'large'; /** Stop the clock once a mission plan has been changed. */ wait: boolean; drawn: Record<string, number>; finished: string[] }
const FRESH: Settings = { sound: 0.7, music: 0.5, voice: 0.85, aloud: true, muted: false, calm: false, quality: 'auto', text: 'normal', wait: true, drawn: {}, finished: [] };
/** Local storage can be switched off, full, or forbidden. The game goes on without it. */
const box = { get(k: string): string | null { try { return localStorage.getItem(`carillon:${k}`); } catch { return null; } }, put(k: string, v: string): boolean { try { localStorage.setItem(`carillon:${k}`, v); return true; } catch { return false; } }, drop(k: string): void { try { localStorage.removeItem(`carillon:${k}`); } catch { /* nothing to drop */ } } };
export const settings: Settings = { ...FRESH, ...parse<Partial<Settings>>(box.get('settings')) };
export function change(part: Partial<Settings>): void { Object.assign(settings, part); box.put('settings', JSON.stringify(settings)); redraw(); }
function parse<T>(text: string | null): T | null { if (!text) return null; try { return JSON.parse(text) as T; } catch { return null; } }

export type SlotName = 'auto' | 'one' | 'two' | 'three';
export interface SaveInfo { slot: SlotName; week: number; season: number; when: number; crew: number; worlds: number; difficulty: Difficulty }
interface Save { version: number; when: number; state: GameState }
/** A second home for saves, when the page is hosted somewhere that offers one. Set by main. */
export const cloud: { put: ((slot: SlotName, text: string) => void) | null } = { put: null };
let timer = 0, /** When this tab last wrote or opened the automatic save. */ mine = 0, works = true;
const whenOf = (text: string | null): number => Number(/"when":(\d+)/.exec(text ?? '')?.[1] ?? 0);
/** Does saving work here? Some browsers forbid it. */
export const saving = (): boolean => works;
/** Somebody went on with this game in another tab: do not write over it. */
function overtaken(text: string | null): boolean { if (!state || tried || whenOf(text) <= mine) return false; Object.assign(ui, { speed: 0, elsewhere: true }); redraw(); return true; }
if (typeof addEventListener === 'function') addEventListener('storage', e => { if (e.key === 'carillon:save:auto' && ui.stage === 'game') overtaken(e.newValue); });
/** Go on in this tab after all. */
export function goOnHere(): void { mine = Math.max(Date.now(), whenOf(box.get('save:auto'))); set({ elsewhere: false }); saveTo('auto'); }
const wrap = (): string => JSON.stringify({ version: VERSION, when: Date.now(), state } satisfies Omit<Save, 'state'> & { state: GameState | null });
/** Save by itself, a moment after things have settled. */
function keep(): void { clearTimeout(timer); timer = setTimeout(() => saveTo('auto'), 400) as unknown as number; }
export function saveTo(slot: SlotName): boolean { if (!state || tried || (slot === 'auto' && (ui.elsewhere || overtaken(box.get('save:auto'))))) return false; if (state.ending) { settings.finished = [...new Set([...settings.finished, state.ending])]; change({ drawn: { ...state.drawn } }); } const text = wrap(), ok = box.put(`save:${slot}`, text); cloud.put?.(slot, text); if (ok && slot === 'auto') mine = whenOf(text); if (!ok && (slot !== 'auto' || works)) toast('This browser will not let us save. Copy the save as text from the menu before you leave.', 'bad', 9000); works = ok; return ok; }
export const saveText = (): string => wrap();
/** What the page keeps for itself when a new version of it arrives. */
export const snapshot = (): { save?: string; speed?: Ui['speed'] } => (playing() && !trying() ? { save: saveText(), speed: ui.speed } : {});
/** Take in a save from anywhere. Says what is wrong with it, if anything. */
export function loadText(text: string, resume = false): string { const v = parse<Save>(text); if (!v?.state?.worlds || !v.state.crew) return 'That is not a save of this game.'; if (!upgrade(v.state)) return 'That save is from another version of the game.'; state = v.state; tried = false; past.length = battlePast.length = 0; Object.assign(ui, { stage: 'game', explain: '', panel: null, world: -1, plan: null, land: null, train: null, leads: {}, quiet: {}, busy: false, battle: { chosen: '', doing: '', at: '' }, speed: 0, feed: [], back: null, idle: false, call: null, leap: null, elsewhere: false }); mine = Date.now(); if (resume) comeBack((Date.now() - (v.when || Date.now())) / 1000); redraw(); return ''; }
export function loadFrom(slot: SlotName): string { const t = box.get(`save:${slot}`); return t ? loadText(t, slot === 'auto') : 'There is nothing in that slot.'; }
export const importSave = (slot: SlotName, text: string): void => { const have = parse<Save>(box.get(`save:${slot}`)), v = parse<Save>(text); if (v?.state && v.when > (have?.when ?? 0)) box.put(`save:${slot}`, text); redraw(); };
export function saves(): SaveInfo[] { return (['auto', 'one', 'two', 'three'] as SlotName[]).flatMap(slot => { const v = parse<Save>(box.get(`save:${slot}`)); if (!v?.state?.worlds || v.version < 4 || (slot === 'auto' && v.state.ending)) return []; const s = v.state; return [{ slot, week: s.week, season: s.season, when: v.when, crew: s.crew.filter(c => c.state !== 'dead').length, worlds: s.worlds.filter(w => w.know === 3).length, difficulty: s.difficulty }]; }); }
export const dropSave = (slot: SlotName): void => { box.drop(`save:${slot}`); redraw(); };
/** Has this machine finished a campaign, or got well into one? */
export const knowsTheGame = (): boolean => settings.finished.length > 0 || Object.keys(settings.drawn).length > 0;
