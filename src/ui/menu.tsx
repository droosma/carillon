// Everything that is not the game itself: saves, settings, and what every word and every key means.
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import './title.css';
import { BAL } from '../content/balance.ts';
import { ROLES } from '../content/crew.ts';
import { TACTICS } from '../content/foes.ts';
import { FEATURES } from '../content/biomes.ts';
import { NUMBERS, type NumberId } from '../content/numbers.ts';
import { MINORS, POWERS } from '../content/powers.ts';
import { PURPOSES } from '../content/purposes.ts';
import { ROOMS } from '../content/rooms.ts';
import { BRANCHES, TOPICS } from '../content/topics.ts';
import { WORKS } from '../content/works.ts';
import { SEASONS } from '../content/voices.ts';
import { shown, type System } from '../core/adviser.ts';
import { minorIds, powerIds } from '../core/powers.ts';
import { span, WEEK, weeks } from '../core/time.ts';
import type { GameState, RoleId, TacticId } from '../core/types.ts';
import { sound } from '../audio/sound.ts';
import { readAloud, useVoices } from './aloud.tsx';
import { SPEEDS } from './beat.ts';
import { Icon } from './icons.tsx';
import { BAND, Button, Crest, cx, Danger, Key, Sheet, SKILL_NAME } from './parts.tsx';
import { change, dropSave, importSave, leave, loadFrom, loadText, saves, saveText, saveTo, saving, set, settings, toast, type SaveInfo, type Settings, type SlotName, trial } from './session.ts';
import { forget, theatre } from './stage.ts';

// ---- saves -------------------------------------------------------------------------------------------------------------
/** "Ten minutes ago", more or less. */
export function ago(when: number): string {
  const m = Math.round((Date.now() - when) / 60_000), h = Math.round(m / 60), d = Math.round(h / 24); if (m < 2) return 'Just now'; if (m < 60) return `${m} minutes ago`; if (h < 24) return h === 1 ? 'An hour ago' : `${h} hours ago`; if (d < 14) return d === 1 ? 'Yesterday' : `${d} days ago`; return new Date(when).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}
const SLOTS: [SlotName, string][] = [['auto', 'Automatic'], ['one', 'Slot one'], ['two', 'Slot two'], ['three', 'Slot three']];
const raw = (slot: SlotName): string | null => { try { return localStorage.getItem(`carillon:save:${slot}`); } catch { return null; } };
/** A new game writes over the automatic save. Where the old one can go, if it is worth keeping and not in a slot already. */
export function rescue(): { week: number; to: SlotName | null } | null {
  const list = saves(), auto = list.find(k => k.slot === 'auto'), body = (s: SlotName) => { const t = raw(s); return t ? t.slice(t.indexOf('"state":')) : ''; }; if (!auto || auto.week < 3) return null; const own: SlotName[] = ['one', 'two', 'three']; if (own.some(s => body(s) === body('auto'))) return null; return { week: auto.week, to: own.find(s => !raw(s)) ?? null };
}
/** Put it there. */
export function setAside(): void { const r = rescue(), t = raw('auto'); if (r?.to && t) importSave(r.to, t); }
export const pageName = (slot: SlotName): string => SLOTS.find(([s]) => s === slot)![1].toLowerCase();
/** What is in a slot: enough to know which game it was. */
function About({ k }: { k: SaveInfo }) { return <span class="t-about"><b>Week {k.week}, {SEASONS[k.season as 1 | 2 | 3].title}</b><small>{k.crew} people, {k.worlds} {k.worlds === 1 ? 'planet' : 'planets'} visited. {BAL.difficulty[k.difficulty].name}. {ago(k.when)}.</small></span>; }
/** The automatic save and three slots of the player's own. `save` is there while a game is running. */
export function SaveList({ open, save }: { open: (slot: SlotName) => void; save?: boolean }) {
  const list = saves(), newest = [...list].sort((a, b) => b.when - a.when)[0], [torn, tear] = useState<{ slot: SlotName; text: string; how: string } | null>(null);
  const back = () => { if (!torn) return; dropSave(torn.slot); importSave(torn.slot, torn.text); tear(null); }, keep = (slot: SlotName) => { const old = raw(slot), had = list.some(k => k.slot === slot); if (!saveTo(slot)) return; sound.page(); tear(old && had ? { slot, text: old, how: 'Overwritten' } : null); toast('Saved', 'good'); }, drop = (slot: SlotName) => { const old = raw(slot); dropSave(slot); tear(old ? { slot, text: old, how: 'Cleared' } : null); };
  return <div class="t-saverows">{SLOTS.map(([slot, name]) => { const k = list.find(o => o.slot === slot), other = !k && !!raw(slot), own = slot !== 'auto';
    return <div key={slot} class={cx('t-saverow', !k && 'empty')}><em>{name}</em>{k ? <About k={k} /> : <span class="t-about"><small>{other ? (own ? 'A game from another version. It cannot be opened here.' : 'That game is finished.') : own ? 'Empty.' : 'Nothing yet. It saves after every decision.'}</small></span>}
      <span class="t-does">{torn?.slot === slot && <Button kind="quiet" icon="undo" class="small" onClick={back}>{torn.how}. Put it back</Button>}{save && own && <Button icon={k ? undefined : 'plus'} class="small" label={k ? `Save over ${name.toLowerCase()}` : `Save in ${name.toLowerCase()}`} onClick={() => keep(slot)}>{k ? 'Save over' : 'Save here'}</Button>}{k && <Button class="small" kind={!save && k === newest ? 'gold' : 'plain'} label={`Open ${name.toLowerCase()}, week ${k.week}`} onClick={() => open(slot)}>Open</Button>}{own && (k || other) && <Button kind="quiet" class="small" icon="close" label={`Clear ${name.toLowerCase()}`} onClick={() => drop(slot)} />}</span></div>; })}</div>;
}
/** Into the clipboard, by whichever way this browser allows. */
async function copy(box: HTMLTextAreaElement): Promise<boolean> { try { await navigator.clipboard.writeText(box.value); return true; } catch { box.focus(); box.select(); try { return document.execCommand('copy'); } catch { return false; } } }
function CopySave() {
  const text = useMemo(saveText, []), box = useRef<HTMLTextAreaElement>(null), [said, say] = useState('');
  return <div class="t-astxt"><p class="hint">The whole game as text. Keep it in a file, or send it to another machine.</p><textarea ref={box} readOnly rows={3} aria-label="This game as text" value={text} onFocus={e => e.currentTarget.select()} /><div class="t-foot"><Button icon="card" onClick={async () => say((await copy(box.current!)) ? 'Copied.' : 'This browser will not copy for us. The text is selected: copy it yourself.')}>Copy</Button><small role="status">{said || `${Math.ceil(text.length / 1024)} KB`}</small></div></div>;
}
export function PasteSave() {
  const [text, write] = useState(''), [why, say] = useState(''), go = () => { const r = loadText(text.trim()); if (r) say(r); else { forget(); toast('Opened'); } };
  return <div class="t-astxt"><p class="hint">Or paste a game that was copied as text.</p><textarea rows={2} value={text} spellcheck={false} aria-label="Paste a game here" placeholder="Paste it here" onInput={e => { write(e.currentTarget.value); say(''); }} /><div class="t-foot"><Button no={text.trim() ? undefined : 'Paste a game first.'} onClick={() => text.trim() && go()}>Open this text</Button><small class={why ? 'bad' : ''} role="alert">{why}</small></div></div>;
}

// ---- settings ------------------------------------------------------------------------------------------------------------
function Choice<T extends string>({ name, about, now, list, pick }: { name: string; about: string; now: T; list: [T, string][]; pick: (v: T) => void }) { return <div class="t-optrow"><span><b>{name}</b><small>{about}</small></span><div class="t-pickone" role="group" aria-label={name}>{list.map(([v, label]) => <button type="button" key={v} class={cx(now === v && 'on')} aria-pressed={now === v} onClick={() => pick(v)}>{label}</button>)}</div></div>; }
function Slide({ name, about, v, off, put, done }: { name: string; about: string; v: number; off: boolean; put: (v: number) => void; done?: () => void }) { const n = Math.round(v * 10); return <div class={cx('t-optrow', off && 'off')}><span><b>{name}</b><small>{about}</small></span><label class="t-slider"><input type="range" min={0} max={10} step={1} value={n} aria-label={name} aria-valuetext={`${n} of 10`} style={{ '--v': `${n * 10}%` }} onInput={e => put(Number(e.currentTarget.value) / 10)} onChange={() => done?.()} /><output>{n}</output></label></div>; }
const QUALITY: Record<Settings['quality'], string> = { auto: 'Draws less when the machine cannot keep up.', high: 'Everything, always.', low: 'Fewer trees, no glow. For old machines.' };
export function SettingsForm() {
  const s = settings, spoken = useVoices(); return <div class="t-optrows">
    <Slide name="Sound" about="Gates, alarms, boots on steel." v={s.sound} off={s.muted} put={v => change({ sound: v, muted: false })} done={() => sound.strike(2)} />
    <Slide name="Music" about="Slow, and never in the way." v={s.music} off={s.muted} put={v => change({ music: v, muted: false })} />
    {spoken && <><Slide name="Voices" about="The narrator, and everybody who speaks." v={s.voice} off={s.muted} put={v => change({ voice: v, muted: false })} />
      <Choice name="Read aloud" about={s.aloud ? 'Scenes are read to you as they open. V stops it, or starts it again.' : 'Only when you press V, or the small speaker.'} now={s.aloud ? 'on' : 'off'} list={[['on', 'By itself'], ['off', 'When asked']]} pick={v => readAloud(v === 'on')} /></>}
    <Choice name="Mute" about={s.muted ? 'Everything is silent.' : 'Turns everything off, and remembers where it was.'} now={s.muted ? 'on' : 'off'} list={[['off', 'Off'], ['on', 'On']]} pick={v => change({ muted: v === 'on' })} />
    <Choice name="Text" about="Large, for small screens and tired eyes." now={s.text} list={[['normal', 'Normal'], ['large', 'Large']]} pick={v => change({ text: v })} />
    <Choice name="Movement" about={s.calm ? 'The camera goes straight there and panels do not slide. The world itself keeps moving.' : 'The camera glides, and panels slide in.'} now={s.calm ? 'calm' : 'full'} list={[['full', 'Full'], ['calm', 'Calm']]} pick={v => { change({ calm: v === 'calm' }); if (theatre) { theatre.calm = v === 'calm'; if (v === 'calm') theatre.drift = 0; } }} />
    <Choice name="Stop the clock while I plan a mission" about={s.wait ? 'It waits until the gate opens, or the plan is closed.' : 'It runs on while you decide who goes.'}
      now={s.wait ? 'on' : 'off'} list={[['off', 'Off'], ['on', 'On']]} pick={v => change({ wait: v === 'on' })} />
    <Choice name="Picture" about={QUALITY[s.quality]} now={s.quality} list={[['auto', 'Auto'], ['high', 'High'], ['low', 'Low']]} pick={v => { change({ quality: v }); theatre?.use(v); }} />
  </div>;
}

// ---- the menu --------------------------------------------------------------------------------------------------------------
export function Menu({ s }: { s: GameState }) {
  const [text, show] = useState<'copy' | 'paste' | null>(null), open = (slot: SlotName) => { const why = loadFrom(slot); if (why) toast(why, 'bad'); else { forget(); toast('Opened'); } }, title = () => { saveTo('auto'); leave(); set({ stage: 'title', panel: null }); };
  return <Sheet title="Menu" class="t-menu" sub={<>Week {s.week}, {SEASONS[s.season].title}. {BAL.difficulty[s.difficulty].name}. Map {s.seed}.</>} onClose={() => set({ panel: null })}>
    <div class="t-halves"><section><h3>Saved games</h3><SaveList open={open} save />
      <div class="t-astext"><Button kind="quiet" class="small" icon="card" on={text === 'copy'} onClick={() => show(text === 'copy' ? null : 'copy')}>Copy as text</Button><Button kind="quiet" class="small" icon="down" on={text === 'paste'} onClick={() => show(text === 'paste' ? null : 'paste')}>Paste a game</Button></div>{text === 'copy' ? <CopySave /> : text === 'paste' ? <PasteSave /> : null}</section>
      <section><h3>Settings</h3><SettingsForm /></section></div>
    <footer><Button icon="help" hot="h" onClick={() => set({ panel: 'help' })}>Names and keys</Button><span class="hint">{saving() ? 'Everything you decide is saved at once.' : 'Nothing is saved in this browser. Copy the save as text before you leave.'}</span><Button hot="q" icon="back" onClick={title}>To the title</Button></footer>
  </Sheet>;
}

// ---- names and keys ----------------------------------------------------------------------------------------------------------
interface Word { word: string; text: ComponentChildren; plain?: string; icon?: string; mark?: ComponentChildren; /** Not on screen yet: which part of the game brings it. */ of?: System; /** Other words people might look for. */ also?: string }
interface Group { name: string; icon: string; words: Word[]; note?: string }
const A = BAL.approach, C = BAL.clash, W = BAL.openings;
const number = (id: NumberId, more: Partial<Word> = {}): Word => { const n = NUMBERS[id]; return { word: n.name, icon: n.icon, text: n.more ? `${n.text} ${n.more}` : n.text, ...more }; };
/** An amount of time that stays together on one line. */
const time = (seconds: number): string => span(seconds).replace(/ /g, '\u00a0');
export function groups(s: GameState): Group[] {
  const role = (id: RoleId): Word => ({ word: ROLES[id].name, icon: id, text: `${ROLES[id].text} Best at ${SKILL_NAME[ROLES[id].main]}. In a fight: ${TACTICS[ROLES[id].tactic as TacticId].name.toLowerCase()}.` }), met = powerIds.filter(p => s.powers[p].met), known = minorIds.filter(m => s.minors[m].met);
  return [
    { name: 'What we have', icon: 'supply', words: [
      number('supply', { also: 'money food' }),
      number('insight', { also: 'insight science' }),
      { word: 'Project', icon: 'research', of: 'research', text: 'What the lab is working on. One at a time. Changing it loses nothing.', also: 'research study topic' },
      number('influence'),
      number('bellmetal', { also: 'metal bellmetal' }),
      number('mandate', { of: 'mandate', also: 'council' }),
      number('echo', { of: 'echo', also: 'noise loud pulse' }),
      number('wall', { of: 'raids', also: 'wall repair' }),
      { word: 'Room', icon: 'station', of: 'station', text: 'The base is a ring of rooms round the gate chamber, and an outer ring that has no power yet. Some rooms do more next to each other. Moving one is cheap.', also: 'base build' },
      { word: 'Relic', icon: 'relic', text: 'Something old that a team brought back. Dismantle it for Research, keep it for what it does, or return it to whoever lost it.', also: 'find' },
      { word: 'Kit', icon: 'kit', of: 'kits', text: 'Equipment from the Engineering bay, to take on a mission. Each one helps with one kind of trouble.' },
    ] },
    { name: 'The clock', icon: 'clock', words: [
      { word: 'The clock', icon: 'clock', of: 'clock', also: 'time week day real', text: `It runs in real time. A week on the calendar takes ${time(WEEK)}. `
        + 'Research, building, healing and the reactor move every second, and so do income, Echo and Mandate.' },
      { word: 'What stops it', icon: 'pause', of: 'clock', also: 'pause stand still wait', text: 'The round button beside the week, or Space. The menu and these pages '
        + 'do too, and so does everything that wants an answer: a mission, a fight, an attack, a scene. Thinking costs nothing. Planning a mission stops it as '
        + 'well, if you say so in the settings.' },
      { word: 'While a team is out', icon: 'way', of: 'clock', also: 'mission time situation', text: 'The clock at home stands still. Once they are back it catches up: '
        + `${time(BAL.clock.situation)} for every situation they met, however long you thought about it.` },
      { word: 'While you are away', icon: 'night', of: 'clock', also: 'closed offline idle gone', text: 'When the page is closed, or nobody touches the controls for four '
        + 'minutes, research, building, healing and the reactor go on by the real clock until they are finished. The rest waits for you. Nobody attacks, and no '
        + 'message runs out.' },
      { word: 'Speeds', icon: 'speed2', of: 'clock', also: 'fast faster slow', text: `Three: ordinary, ${SPEEDS[2]} times as fast, and ${SPEEDS[3]} times. `
        + 'It falls back to ordinary by itself when something is ready, or when somebody needs you.' },
      { word: 'Skip ahead', icon: 'speed3', of: 'clock', also: 'end week turn next', text: 'The large button at the bottom: full speed to whatever comes next. '
        + 'It says what that is, and how long it still takes.' },
      { word: 'Gate window', icon: 'opening', also: 'opening action charge reactor', text: `One opening of the gate. The reactor needs ${time(W.charge)} to charge `
        + `one, and only ${time(W.charge / W.most)} with the ${ROOMS.console.name} and ${TOPICS.muffled_strokes.name}. A mission takes one, and so does setting up `
        + `an outpost or sending an envoy. What is charged stays charged: ${W.first + W.spare} at first, later ${W.most + W.spare}.` },
      { word: 'Message', icon: 'card', also: 'card', text: 'Somebody wants a decision. A countdown says how long they will wait, and the card what they do if you never '
        + 'answer. While you read it, the clock stands still.' },
      { word: 'Season', icon: 'star', text: 'There are three. Each begins by itself, and each is harder on us than the last.' },
    ] },
    { name: 'Out there', icon: 'star', words: [
      { word: 'Gate', icon: 'opening', text: 'A wheel of seven dark blades with standing water in it. Ours is under the base, and every system has one like it. Send it an address, and the water is a door.', also: 'wheel circle lattice' },
      { word: 'Call blade', icon: 'opening', text: 'One blade that stands apart from every gate but ours. With it a team opens the gate from the other side. Some enemies go for it. Where we have an outpost it is looked after.', also: 'controller way home open the gate' },
      { word: 'System', icon: 'star', text: 'One hexagon on the map: a star, a great gate, and one to three planets where somebody can stand.', also: 'hexagon star' },
      { word: 'Signal', icon: 'echo', text: 'A gate we can hear but cannot open: we do not have its address yet.' },
      { word: 'Address', icon: 'chord', text: 'A fixed point in space and time, in seven symbols out of an alphabet of twenty-eight. Three say where, three say when, and the last is the gate that calls. An eighth reaches another galaxy.', also: 'symbol sign chord frequency alphabet code' },
      { word: 'Address computer', icon: 'research', text: `Turns a signal into an address, for Research. Farther from home costs more, and so does a system without readings from next door. Up to ${BAL.address.queue} wait in line.`, also: 'calculate' },
      { word: 'Transit gate', icon: 'way', text: 'The small gate on the other planets of a system. It only answers from inside, so a team has to stand at the great gate first.', also: 'planet' },
      { word: 'Danger', mark: <Danger tier={2} />, text: 'One to four stripes: how hard the tasks are, how badly people get hurt, and how much there is to bring back. Farther out is worse.' },
      { word: 'Outpost', icon: 'station', text: `A pressurised module beside a gate, with a light and one of us in it. Setting it up takes ${time(weeks(BAL.station.weeks))}. After that it pays every week, and we can build on the ground around it.`, also: 'way station colony' },
      { word: 'Purpose', icon: 'p_trade', text: `An outpost with ${BAL.purpose.buildings} buildings can become one thing, and stays it: a research station, a way house, a listening post or a trading place. Each costs something. A second of a kind brings half, a third nothing.`, also: 'research station listening post trading place outpost' },
      { word: PURPOSES.haven.name, icon: 'p_haven', text: `${PURPOSES.haven.gives}. It costs ${BAL.purpose.haven.supply} Supply a week.`, also: 'rest heal treat' },
      { word: 'Ground', icon: 'move', text: 'Eighteen hexagons round every gate. What you build there pays every week, and more on the right ground or beside the right neighbour.', also: 'build land planet terrain' },
      { word: 'Life', icon: 'scout', text: 'On most planets something lives, on one to three hexagons. Survey one and it is named. Building on it ends it, for good.', also: 'animals plants alive' },
      { word: WORKS.field_lab.name, icon: 'research', text: `Stands beside life, not on it, one on a planet, and brings findings about that kind of planet: more beside two or three places. A team that meets life brings a few home too.`, also: 'study findings science' },
      { word: 'Findings', icon: 'research', text: `What we know of the life on each of the ten kinds of planets. It is seen at ${BAL.life.steps[0]}, understood at ${BAL.life.steps[1]} and known at ${BAL.life.steps[2]}. ${BRANCHES.life.name} under Research asks for it.`, also: 'seen understood known biology' },
      { word: FEATURES.great_bell.name, icon: 'bell', text: FEATURES.great_bell.text },
      { word: 'Question', icon: 'questions', of: 'threads', text: 'Part of the story that is waiting for us somewhere. An answer restores Mandate. The same screen shows how all this could end.', also: 'story thread' },
      { word: 'Claim', icon: 'flag', text: 'A coloured edge on the map: somebody says that this is theirs. We can still go. They will hear about it.', also: 'border owner territory' },
      { word: 'Gone dark', icon: 'silent', text: 'A system that no longer answers. Nobody can go there, and an outpost there is lost. It begins at the rim, late.', also: 'silence hush' },
    ] },
    { name: 'A mission', icon: 'way', words: [
      { word: 'Team', icon: 'crew', text: `Up to ${BAL.team} people. Whoever leads a task counts in full, the best of the others for ${BAL.share[1] * 100}%, the next for ${BAL.share[2] * 100}%.` },
      { word: A.quiet.name, icon: 'quiet', of: 'approach', text: `${A.quiet.text} Echo +${A.quiet.echo}.`, also: 'approach' },
      { word: A.standard.name, icon: 'standard', of: 'approach', text: `${A.standard.text} Echo +${A.standard.echo}.`, also: 'approach' },
      { word: A.bold.name, icon: 'bold', of: 'bold', text: `${A.bold.text} Echo +${A.bold.echo}.`, also: 'approach' },
      { word: 'Haul', icon: 'supply', text: 'What the team is carrying. It is only ours once they are back. The deeper they go, the more there is, and the harder it gets.', also: 'loot reward' },
      { word: 'Press on, or come home', icon: 'fallback', text: 'Asked between situations. Whoever comes home now keeps everything they carry.' },
      { word: 'Rescue', icon: 'rescue', text: `Somebody was left behind, with air for ${time(weeks(BAL.rescueWeeks))}. Until it runs out a team can still bring them back.`, also: 'missing' },
    ] },
    { name: 'A choice', icon: 'dice', words: [
      { word: 'The number', icon: 'dice', text: `How often it works, out of a hundred. Never below ${BAL.floor}, never above ${BAL.ceiling}. Point at it to see what it is made of.`, also: 'odds chance percent dice roll' },
      ...(['triumph', 'success', 'setback', 'failure'] as const).map((b): Word => ({ word: BAND[b].name, mark: <i class={`t-swatch ${b}`} />, text: { triumph: 'You get half as much again.', success: 'You get what it said.', setback: 'You get half of it, and somebody pays: a wound, a shock, or a louder pulse.', failure: 'You get nothing, and whoever led is hurt or shaken.' }[b], also: 'odds result' })),
      { word: 'Lessons learned', icon: 'level', text: `After every failure the next task is ${BAL.lesson} easier, up to ${BAL.lessonMost}. A success ends it.` },
      { word: 'Who leads', icon: 'hand', text: 'The face beside each choice. We put the best person there. Press the face to ask somebody else.', also: 'leader' },
    ] },
    { name: 'People', icon: 'crew', words: [
      { word: Object.values(SKILL_NAME).join(', '), icon: 'force', text: 'Fighting and lifting; finding the way; machines; understanding; talking. Every task asks for one of the five.', also: 'skill' },
      ...(['vanguard', 'pathfinder', 'wright', 'listener', 'medic', 'advocate'] as RoleId[]).map(role),
      { word: 'Colonel Haverkamp', icon: 'mandate', text: 'Your deputy, at the bottom left. She says what she would do next. Press her line to go to what it is about.', also: 'advice help adviser' },
      { word: 'Health', icon: 'heart', text: `Most people have ${BAL.health}. Each wound is about ${time(weeks(BAL.weeksPerWound))} in bed. At nothing they are down, and may not live. You see the odds before you press on.`, also: 'wound hurt down death' },
      { word: 'Strain', icon: 'strain', text: `Pale dots. Every mission and every failure adds one, and at home one wears off in about ${time(WEEK)}. From ${BAL.strain.tired} on they do everything a little worse; at ${BAL.strain.max} they will not go.`, also: 'tired stress' },
      { word: 'Promotion', icon: 'level', text: 'A small arrow on the portrait. Choose one of two things that this person will be good at from now on.', also: 'level perk experience' },
      { word: 'Training', icon: 'level', of: 'station', text: `In the Training hall somebody learns: one more in a skill, the action of another role, or, two together, a bond. It takes ${time(weeks(BAL.training.weeks.together))} to ${time(weeks(BAL.training.weeks.trade))}, and a week longer after each course they finished. Somebody of level ${BAL.training.teacher.level} at home, rested, takes a third off. Whoever trains is missed on a mission until done, or called back. Next to the Crew quarters the hall takes two.`, also: 'train course teacher learn second trade' },
      { word: 'Bond', icon: 'bond', text: `Two people who have been out together ${BAL.bond.trips} times and look out for each other. Each does better when the other is there, and takes it badly when the other is not.`, also: 'friend' },
    ] },
    { name: 'A fight', icon: 'raid', words: [
      { word: 'Resolve', mark: <i class="t-swatch resolve" />, text: `Red squares: how much more they can take before they give up. You have ${C.rounds} rounds in the field, ${C.raidRounds} at our own gate.`, also: 'enemy health' },
      ...(Object.keys(TACTICS) as TacticId[]).map((t): Word => { const d = TACTICS[t] as { name: string; text: string; role?: RoleId }; return { word: d.name, icon: t, text: `${d.text}${d.role ? ` Needs: ${ROLES[d.role].name}.` : ''}`, also: 'tactic' }; }),
      { word: 'Attack on the base', icon: 'raid', of: 'raids', text: 'Hostiles come through our own gate. The higher our Echo, the likelier. Under "Skip ahead" you see the chance of one within a week, and the chance that we hold.', also: 'raid reign' },
    ] },
    { name: 'The others', icon: 'envoys', note: met.length + known.length ? undefined : 'We have not met anybody yet. Whoever we meet is written down here.', words: [
      { word: 'Opinion', icon: 'envoys', of: 'envoys', text: 'What a power thinks of us, and why. They remember what you do on their planets, and they talk to each other.', also: 'diplomacy' },
      { word: 'Treaty', icon: 'treaty', of: 'envoys', text: 'Something they do for us for as long as they think well enough of us. Costs Influence. Breaking one costs more.', also: 'pact' },
      ...met.map((p): Word => ({ word: POWERS[p].name, mark: <Crest id={p} size={20} />, text: `${POWERS[p].text} They want ${POWERS[p].wants}.` })),
      ...known.map((m): Word => ({ word: MINORS[m].name, icon: 'hand', text: `${MINORS[m].text} As friends: ${MINORS[m].gift}.` })),
    ] },
  ];
}
export const KEYS: { name: string; keys: [string[], string][] }[] = [
  { name: 'Everywhere', keys: [[['Enter'], 'The orange button, whatever it says'], [['Escape'], 'Close, go back, or open the menu'], [['Tab'], 'The next thing that can be pressed']] },
  { name: 'The clock', keys: [[['Space'], 'Stop it, or let it run'], [['1', '3'], 'The three speeds, on the map'], [[',', '.'], 'One slower, one faster, on any screen'],
    [['E'], 'Skip ahead to whatever comes next']] },
  { name: 'Screens', keys: [[['S'], 'Base'], [['C'], 'Crew'], [['R'], 'Research'], [['V'], 'Envoys'], [['T'], 'Questions'], [['H'], 'This page']] },
  { name: 'The map', keys: [[['M'], 'Open the first message'], [['U'], 'Take back the last decision, for about 40 seconds'],
    [['N'], 'The next system worth visiting'], [['Shift', 'N'], 'The one before it'], [['\u2190', '\u2191', '\u2192', '\u2193'], 'Look around'], [['+', '\u2212'], 'Nearer, farther'], [['0'], 'The whole map']] },
  { name: 'On a mission', keys: [[['V'], 'Read this aloud, or stop'], [['1', '9'], 'Take that choice'], [['Enter'], 'Go on, or press on'], [['H'], 'Come home']] },
  ...(trial ? [{ name: 'In a battle', keys: [[['Tab'], 'The next one of ours who can still do something. With Shift, the one before'], [['1', '5'], 'Choose this person'], [['Q', 'W', 'E', 'A', 'S', 'D'], 'Move the pointer over the ground'], [['Enter'], 'Go there, or shoot'],
    [['F'], 'Aim at the best target. Again, or the arrows: the next one'], [['C'], 'Take cover'], [['X'], 'Keep watch'], [['R'], 'What the role adds'], [['G'], 'Pick up, or put down'], [['L'], 'Leave by the way out'], [['Space'], 'End the turn'], [['Z'], 'Take back a walk, a load, cover or watch'], [['Escape'], 'Stop aiming']] as [string[], string][] }] : []),
  { name: 'Mouse and fingers', keys: [[['Drag'], 'Move the map'], [['Right drag'], 'Turn it'], [['Wheel'], 'Nearer, farther. Or use two fingers'], [['Point'], 'Explain it. Or hold a finger on it']] },
];
/** The words that answer to what was typed, the closest first. */
export function lookUp(all: Group[], q: string): Word[] {
  const rank = (w: Word) => { const t = w.word.toLowerCase(); return t === q ? 3 : t.startsWith(q) ? 2 : t.includes(q) ? 1 : 0; }, fits = (w: Word) => `${w.word} ${w.also ?? ''}`.toLowerCase().includes(q) || (q.length > 3 && typeof w.text === 'string' && w.text.toLowerCase().includes(q));
  return q ? all.flatMap(g => g.words).filter(fits).sort((a, b) => rank(b) - rank(a)) : [];
}
/** Fingers first, where there is nothing else. */
if (typeof matchMedia !== 'undefined' && matchMedia('(hover: none)').matches) KEYS.unshift(KEYS.pop()!);
const KEYNAME = 'Keys';
export function Help({ s }: { s: GameState }) {
  const all = useMemo(() => groups(s), [s]), [tab, go] = useState(all[0].name), [find, look] = useState(''), input = useRef<HTMLInputElement>(null), body = useRef<HTMLDivElement>(null), q = find.trim().toLowerCase(), close = () => set({ panel: null });
  const hits = lookUp(all, q), keys = q ? KEYS.flatMap(g => g.keys).filter(([, t]) => t.toLowerCase().includes(q)) : [], here = all.find(g => g.name === tab);
  useEffect(() => { body.current?.parentElement?.scrollTo(0, 0); body.current?.querySelector('nav .on')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [tab, q]);
  return <Sheet title="Names and keys" class="t-help" sub="Every word on your desk, explained." onClose={close}>
    <div class="t-lookup" ref={body}>
      <div class="t-side"><div class="t-finder" data-hot="/" onClick={() => input.current?.focus()}><Icon name="help" size={17} /><input ref={input} type="text" value={find} placeholder="Find a word" aria-label="Find a word" spellcheck={false} onInput={e => look(e.currentTarget.value)} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); if (find) look(''); else { input.current?.blur(); } } }} /><Key k="/" /></div>
        <nav aria-label="Groups">{[...all.map(g => [g.name, g.icon]), [KEYNAME, 'menu']].map(([name, icon], i) => <button type="button" key={name} class={cx(!q && tab === name && 'on')} aria-current={!q && tab === name ? 'true' : undefined} data-hot={`${i + 1}`} onClick={() => { look(''); go(name); }}><Icon name={icon} /><span>{name}</span><Key k={`${i + 1}`} /></button>)}</nav></div>
      <div class="t-entries">{q ? hits.length + keys.length ? <><Words list={hits} s={s} />{keys.length > 0 && <div class="t-keylist"><KeyList name="Keys" list={keys} /></div>}</> : <p class="story t-none">No such word here. If the game used it, that is our mistake.</p>
        : tab === KEYNAME ? <div class="t-keylist">{KEYS.map(g => <KeyList key={g.name} name={g.name} list={g.keys} />)}</div> : here && <>{here.note && <p class="story t-none">{here.note}</p>}<Words list={here.words} s={s} /></>}</div>
    </div>
  </Sheet>;
}
function Words({ list, s }: { list: Word[]; s: GameState }) { return <dl class="t-glossary">{list.map(w => { const later = w.of && !shown(s, w.of); return <div key={w.word} class={cx(later && 't-later')}><dt>{w.mark ?? <Icon name={w.icon ?? 'star'} />}<b>{w.word}</b>{later && <em>later</em>}</dt><dd>{w.text}</dd></div>; })}</dl>; }
function KeyList({ name, list }: { name: string; list: [string[], string][] }) { return <section><h3>{name}</h3>{list.map(([k, t]) => <p key={t}><span>{k.map((c, i) => <>{i > 0 && k[0] === '1' && <i>to</i>}<Key key={c} k={c} /></>)}</span>{t}</p>)}</section>; }
