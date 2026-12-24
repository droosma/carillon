// Everybody else: who they are, what they hold against us, what they would sign, and who would raise a hand.
import './envoys.css';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren, CSSProperties } from 'preact';
import { BAL } from '../content/balance.ts';
import { BIOMES } from '../content/biomes.ts';
import { RELICS } from '../content/gear.ts';
import { DEEDS, MINORS, POWERS, TREATIES } from '../content/powers.ts';
import { LASTING } from '../content/story.ts';
import { TOPICS } from '../content/topics.ts';
import { shown } from '../core/adviser.ts';
import type { MinorDef, PowerDef, TreatyDef } from '../core/defs.ts';
import { apply } from '../core/fx.ts';
import { envoyOdds, envoyReply } from '../core/game.ts';
import { common } from '../core/mods.ts';
import { ready } from '../core/people.ts';
import { breakTreaty, gift, giftReply, ledger, minorIds, opinion, powerIds, say, sign, stance, treatyCost, treatyReply, votes, type Stance } from '../core/powers.ts';
import { relic, relicReply } from '../core/station.ts';
import { endingsShown, handsNeeded, routes } from '../core/story.ts';
import { list, signed } from '../core/text.ts';
import { now, span, weeks } from '../core/time.ts';
import type { Change, Crew, Deed, GameState, LastingId, MinorId, Mod, PowerId, RelicId, TreatyId, World } from '../core/types.ts';
import { holdOdds, nextWindow, raidOdds } from '../core/week.ts';
import { Left, Live } from './clock.tsx';
import { Icon } from './icons.tsx';
import { back, openPanel, openWorld } from './map.tsx';
import { away, BAND, Bar, Button, Changes, Crest, cx, Dots, Face, Key, Mask, OddsBar, OddsSum, RES_NAME, ResTag, roleName, Sheet, tip } from './parts.tsx';
import { act, set, ui, undo, undoName } from './session.ts';

type Who = PowerId | MinorId;
const STANCE: Record<Stance, string> = { hostile: 'Hostile', wary: 'Wary', neutral: 'Undecided', friendly: 'Friendly', allied: 'Close friends' };
const NUMBER = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const word = (n: number): string => NUMBER[n] ?? `${n}`, big = (t: string): string => t[0].toUpperCase() + t.slice(1);
const isPower = (id: string): id is PowerId => id in POWERS;
const plain = (name: string): string => name.replace(/^The /, ''), choose = (id: Who): void => set({ power: id });
const tone = (n: number): string => (n > 0 ? 'up' : n < 0 ? 'down' : '');

// ---- what would happen if: asked of the rules themselves, on a copy ----------------------------------------------------------
interface Effect { id: PowerId; v: number }
/** `quiet`: for how many seconds nobody there would talk to us. */
interface What { opinions: Effect[]; strength: Effect[]; quiet: number }
function what(s: GameState, f: (c: GameState) => void): What {
  const own = { powers: s.powers, minors: s.minors, relics: s.relics, study: s.study }, met = powerIds.filter(p => s.powers[p].met);
  const c: GameState = { ...s, ...structuredClone(own), res: { ...s.res }, flags: { ...s.flags }, log: [] }; f(c);
  return {
    opinions: met.map(id => ({ id, v: opinion(c, id) - opinion(s, id) })).filter(e => e.v),
    strength: met.map(id => ({ id, v: c.powers[id].strength - s.powers[id].strength })).filter(e => e.v),
    quiet: Math.max(0, ...met.map(p => (c.powers[p].until.talk ?? 0) - now(s))),
  };
}
/** Everything the answers rest on. The clock is not in it: what has an end is written down as a moment, and moments stay where they are. */
const facts = (s: GameState): string => JSON.stringify([
  s.seed, s.week, s.season, s.echo, s.lessons, s.study.done.length, s.powers, s.minors, s.relics, Object.keys(s.lasting),
  s.rooms.map(r => r && r.left <= 0 && r.broken <= 0 && r.id),
  s.crew.map(c => [c.id, c.state, c.hp, c.strain, c.level, c.perks.length, c.traits.length, c.friend]),
]);
let basis = ''; const answers = new Map<string, unknown>();
/** Forget what the rules said, if anything but the clock has moved since. */
function refresh(s: GameState): void { const k = facts(s); if (k !== basis) { basis = k; answers.clear(); } }
/** Copying the game and trying something on it is too much work for every second, so an answer is kept until a fact changes. */
function ask<T>(question: string, f: () => T): T { if (!answers.has(question)) answers.set(question, f()); return answers.get(question) as T; }
const ifSigned = (s: GameState, id: PowerId, t: TreatyId): What => what(s, c => { apply(c, sign(c, id, t).filter(f => f[0] === 'opinion' || f[0] === 'power'), { team: [] }); });
/** Where one mood ends and the next begins, found by asking. */
const MOODS: { stance: Stance; from: number; to: number }[] = [];
function moods(s: GameState): typeof MOODS {
  if (!MOODS.length) { const p = s.powers.longtow, at = (v: number): Stance => stance({ ...s, echo: 0, powers: { ...s.powers, longtow: { ...p, treaties: [], opinions: [{ text: '', v: v - POWERS.longtow.start, week: 0, fades: false }] } } }, 'longtow'); for (let v = -100; v <= 100; v++) { const k = at(v), last = MOODS.at(-1); if (last?.stance === k) last.to = v; else MOODS.push({ stance: k, from: v, to: v }); } } return MOODS;
}

// ---- in plain words ------------------------------------------------------------------------------------------------------------
const often = (v: number): string => (v < 1 ? `${signed(1)} RES every ${v === 0.5 ? 'second' : `${Math.round(1 / v)}th`} week` : `${signed(v)} RES a week`);
function inWords(m: Mod): string {
  switch (m.on) { case 'income': return often(m.v).replace('RES', RES_NAME[m.res]); case 'defence': return `${signed(m.v)} when the base is attacked`; case 'raid_odds': return m.v <= -100 ? 'Nobody comes to collect' : `Raids ${Math.abs(m.v)}% ${m.v < 0 ? 'rarer' : 'likelier'}`; case 'hush_sound': return `Echo fades ${Math.round((100 * m.v) / BAL.echo.fade)}% faster`; default: return `${signed(m.v)} ${m.on}`; }
}
function brings(t: TreatyId): string[] { const d = TREATIES[t] as TreatyDef; return [...(d.mods ?? []).map(inWords), ...(d.sign ?? []).flatMap(f => (f[0] === 'chords' ? [`${big(word(f[1]))} new addresses`] : []))]; }
const offers = (id: PowerId): TreatyId[] => (Object.keys(TREATIES) as TreatyId[]).filter(t => { const d = TREATIES[t] as TreatyDef; return (!d.only || d.only === id) && !d.not?.includes(id); });
const quarrel = (v: number): string => (v >= 80 ? 'cannot share a room' : v >= 50 ? 'old enemies' : v >= 25 ? 'bad blood' : v > 0 ? 'a small grudge' : 'no quarrel');
const holds = (s: GameState, id: PowerId): number => s.worlds.filter(w => w.owner === id && !w.silent).length;

/** The last thing we received from them. The Stillwrights hardly ever use words, so somebody writes down what came in instead. */
const MESSAGE: Record<PowerId, Partial<Record<Stance, string>>> = {
  escheat: { hostile: 'Your silence has been counted. So have your doors.', wary: 'Your answer has been received. It was not an answer.', neutral: 'Your case is open. Keep your gate where it is.', friendly: 'Your cooperation has been entered. Few subjects write back.' },
  longtow: { hostile: 'Everything we hear about you is for sale. This month the Reign is buying.', wary: 'A third party sold us a story about you. We would have paid more for your version.', neutral: 'Our nearest ship is nine months out. Send news now, and it will still be worth something.', friendly: 'A clan ship is altering course for you. It costs them two years. They asked us not to mention it.', allied: 'Every ship has been told that you are kin. Your debts are now ours. We looked at them first.' },
  colloquy: { hostile: 'You are cited eleven million times today, as a warning. We stand by the citation.', wary: 'Your last message holds one claim and no evidence. We have recorded both facts.', neutral: 'Question four thousand and twelve. When one of you is alone, who answers? Take your time.', friendly: 'All of us heard your transmission at once. Nobody spoke for nine seconds.', allied: 'There is a place open in the connection. It has your outline. There is no obligation.' },
  stillwright: { hostile: 'No words. Every speaker in the control room went dead for a minute. It was aimed.', wary: 'No words. One tone, falling, until our instruments lost it. Signals thinks it is a request.', neutral: 'No words. The channel opened, listened to us for an hour, and closed.', friendly: 'No words. The channel stays open at night now. The gate hums lower while it does.', allied: 'No words. They are in the room with us. Nobody heard them come in.' },
  quittance: { hostile: 'We moved. You will not find the new place. Stop looking.', wary: 'This channel dies in a minute. Leave the outer lock open and nobody on it. Then we talk.', neutral: 'Got your signal. Cannot stay on. Do your patrols ever check the ducts?', friendly: 'Nine of us slept in your cargo lock. You never noticed. We fixed the seal on the way out.', allied: 'There is a light on for you in the wreck. If it is red, keep flying.' },
};
const greeting = (s: GameState, id: PowerId): string => (id !== 'escheat' ? '' : s.choices.standing === 'tenant' ? 'To our subject. ' : s.choices.standing === 'keeper' ? 'To our subject, or keeper. ' : 'To the occupants. ');

// ---- the panel -------------------------------------------------------------------------------------------------------------------
/** What came of the last thing we did here, until the player looks at somebody else. */
interface News { of: PowerId; about: 'envoy' | TreatyId; who?: Crew; lines: Change[] }
export function Envoys({ s }: { s: GameState }) {
  refresh(s);
  const [tab, turn] = useState<'table' | 'hands'>('table'), [news, tell] = useState<News | null>(null), [side, face] = useState<'them' | 'us'>('them');
  const met: Who[] = [...powerIds.filter(p => s.powers[p].met), ...minorIds.filter(m => s.minors[m].met)], at = met.find(k => k === ui.power) ?? met[0];
  const hands = endingsShown(s), page = hands ? tab : 'table', took = undoName();
  const step = (n: number) => choose(met[(met.indexOf(at) + n + met.length) % met.length]);
  const sub = page === 'hands' ? 'Everybody in one room, and one question.' : 'Who is out there, and what they think of us.';
  return <Sheet class={cx('envoys', page)} title="Envoys" sub={sub} onClose={back}>
    <div class="evtabs">{took && <Button kind="quiet" icon="undo" hot="u" onClick={undo}>Take back {took}</Button>}{hands && <>
      <Button kind="quiet" icon="envoys" on={page === 'table'} hot="1" onClick={() => turn('table')}>Contacts</Button>
      <Button kind="quiet" icon="hand" on={page === 'hands'} hot="2" onClick={() => turn('hands')}>Who stands with us</Button></>}</div>
    {page === 'hands' ? <Hands s={s} open={id => { choose(id); turn('table'); }} /> : <div class={cx('correspondence', `see-${side}`)}>
      <Seats s={s} at={at} many={met.length} />
      {met.length > 1 && <><button type="button" class="sr" tabIndex={-1} aria-hidden="true" data-hot="ArrowDown" onClick={() => step(1)} /><button type="button" class="sr" tabIndex={-1} aria-hidden="true" data-hot="ArrowUp" onClick={() => step(-1)} /></>}
      {at && isPower(at) && <div class="turn" role="group" aria-label="Which side"><button type="button" aria-pressed={side === 'them'} onClick={() => face('them')}>Who they are</button><button type="button" aria-pressed={side === 'us'} onClick={() => face('us')}>What we can do</button></div>}
      {!at ? <Nobody /> : isPower(at) ? <Power key={at} s={s} id={at} news={news?.of === at ? news : null} tell={tell} /> : <Minor key={at} s={s} id={at} />}
    </div>}
  </Sheet>;
}

// ---- left: who we have met ---------------------------------------------------------------------------------------------------------
function Seats({ s, at, many }: { s: GameState; at?: Who; many: number }) {
  const powers = powerIds.filter(p => s.powers[p].met), minors = minorIds.filter(m => s.minors[m].met), far = powerIds.length - powers.length, small = minorIds.length - minors.length;
  const bar = useRef<HTMLElement>(null); useEffect(() => { const n = bar.current; n?.closest('.body')?.scrollTo(0, 0); const on = n?.querySelector<HTMLElement>('.on'); if (n && on && n.scrollWidth > n.clientWidth) n.scrollLeft = on.offsetLeft - (n.clientWidth - on.offsetWidth) / 2; }, [at]);
  return <nav class="places" ref={bar} aria-label="Who we have met">
    <div class="row">
      {powers.map(p => { const o = opinion(s, p), k = stance(s, p); return <button type="button" key={p} class={cx('place', k, at === p && 'on')} aria-current={at === p ? 'true' : undefined} onClick={() => choose(p)}><span class="who"><Mask id={p} size={42} /><Crest id={p} size={20} /></span><span class="say"><b>{plain(POWERS[p].name)}</b><em>{STANCE[k]}</em></span><i class={tone(o)}>{signed(o)}</i></button>; })}
      {far > 0 && <p class="unmet"><Icon name="envoys" size={16} /><span>{far === powerIds.length ? 'No power has made contact yet.' : `${big(word(far))} more ${far === 1 ? 'power' : 'powers'} we have only heard of.`}</span></p>}
    </div>
    <h3>Small cultures</h3>
    <div class="row small">
      {minors.map(m => { const k = s.minors[m]; return <button type="button" key={m} class={cx('place', at === m && 'on', k.lost && 'gone')} aria-current={at === m ? 'true' : undefined} onClick={() => choose(m)} {...tip(() => <p class="why">{k.lost ? 'Their world is lost' : k.friend ? 'Friends' : warmth(k.steps)}</p>)}><span class="who"><Mask id={m} size={30} /></span><span class="say"><b>{plain(MINORS[m].name)}</b></span>{k.lost ? <em>lost</em> : k.friend ? <Icon name="hand" size={17} class="friend" label="A friend" /> : k.steps < 0 ? <Icon name="danger" size={15} class="sore" label="Angry with us" /> : <Dots n={k.steps} of={BAL.powers.friendSteps} />}</button>; })}
      {small > 0 && <p class="unmet"><Icon name="hand" size={16} /><span>{small === minorIds.length ? 'None yet. Each lives on a planet of its own.' : `${big(word(small))} more, each on a planet of its own.`}</span></p>}
    </div>
    {many > 1 && <p class="keys" aria-hidden="true"><Key k={'\u2191'} /> <Key k={'\u2193'} /> the next one</p>}
  </nav>;
}
const warmth = (steps: number): string => (steps < 0 ? 'Angry with us' : steps === 0 ? 'We have met' : 'They remember us');

function Nobody() {
  return <div class="nobody"><article class="paper letter blank"><small>Outgoing, to every gate <Carrier id="earth" /></small><p class="story">Carillon Base, Earth, to anyone receiving. We have a gate, and it has started to answer. We would like to know who it was talking to.</p><p class="story">We are armed. We would prefer not to need to be.</p><p class="sign">Colonel Haverkamp, deputy director<small>Not sent. We have no address to send it to.</small></p></article>
    <div><h3>No contact yet</h3><p>Every people we meet gets a file here: what they want, what they hold against us, what they would sign. The first one opens when a team stands face to face with somebody.</p><Button icon="opening" onClick={back}>Back to the stars</Button></div></div>;
}

// ---- a power ---------------------------------------------------------------------------------------------------------------------------
function Power({ s, id, news, tell }: { s: GameState; id: PowerId; news: News | null; tell: (n: News | null) => void }) {
  const d = POWERS[id] as PowerDef, hue = { '--c': d.color } as CSSProperties, p = s.powers[id], k = stance(s, id), n = holds(s, id), seat = s.worlds[p.seat], others = powerIds.filter(o => o !== id && s.powers[o].met), sore = others.map(o => ({ o, v: Math.max(p.rival[o] ?? 0, s.powers[o].rival[id] ?? 0) })).filter(k => k.v > 0).sort((a, b) => b.v - a.v), low = endingsShown(s) && id === 'escheat';
  return <>
    <section class="them" style={hue} aria-label={d.name}>
      <header><Mask id={id} size={92} /><div><h2>{d.name}</h2><p>{big(d.people)}</p></div></header>
      <p class="story">{d.text}</p>
      <dl>
        <dt>They want</dt><dd>{d.wants}</dd><dt>They hate</dt><dd>{d.hates}</dd>
        <dt>Strength</dt><dd class="strength" tabIndex={0} {...tip(() => <div class="sum"><b>Strength {p.strength} of 100</b><small>How far their arm reaches. The stronger side takes worlds from the weaker, and it grows a little by itself.{id === 'escheat' ? ' It goes down when we win fights against them, hold the base, and help the people who owe them.' : ''}{low ? ` The mark is ${BAL.finale.breakAt}: below that, their Citadel could be broken.` : ''}</small></div>)}><Bar v={p.strength} tone={id === 'escheat' ? 'red' : 'stone'} marks={low ? [BAL.finale.breakAt] : []} label="Strength" /><b>{p.strength}</b><span>{n ? `${word(n)} ${n === 1 ? 'system' : 'systems'}` : 'no systems left'}</span>{seat && seat.know >= 2 && !seat.silent && <button type="button" class="evlink" onClick={() => openWorld(seat.i)}>{seat.name}<Icon name="next" size={12} /></button>}</dd>
        {others.length > 0 && <><dt>The others</dt><dd class="others">{!sore.length && 'no quarrel with anybody we know'}{sore.map(({ o, v }) => { return <span key={o} class={v >= 50 ? 'sharp' : ''} tabIndex={0} {...tip(() => <p class="why">{big(d.the)} and {POWERS[o].the}: {quarrel(v)}.{v >= 50 ? ' Whatever we sign with one is held against us by the other.' : ''}</p>)}><Crest id={o} size={19} />{quarrel(v)}</span>; })}</dd></>}
      </dl>
      <Book s={s} id={id} />
    </section>
    <section class="us" style={hue} aria-label="What we can do">
      <article class="paper letter"><small>Last received <Carrier id={id} /></small><p class="story">{greeting(s, id)}{MESSAGE[id][k]}{id === 'escheat' ? ' The Regnant is in good health.' : ''}</p><Crest id={id} size={40} /></article>
      {id === 'escheat' && <Debt s={s} />}
      <Treaties s={s} id={id} news={news} tell={tell} />
      <Send s={s} id={id} news={news?.about === 'envoy' ? news : null} tell={tell} />
    </section>
  </>;
}

/** Nobody's carrier wave looks like anybody else's. */
function Carrier({ id }: { id: string }) { const w = 132, n = [...id].slice(0, 5).map(c => c.charCodeAt(0) - 96), pts = Array.from({ length: 67 }, (_, i) => { const x = i / 66, y = n.reduce((sum, k, j) => sum + Math.sin(x * (k + 3) * 2.1 + j) / 5, 0) * Math.sin(Math.PI * x); return `${(x * w).toFixed(1)} ${(8 - y * 9).toFixed(1)}`; }); return <svg class="carrier" width={w} height="16" viewBox={`0 0 ${w} 16`} fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><path d={`M${pts.join('L')}`} /></svg>; }

/** Their file. One page about us, and one about what counts. */
function Book({ s, id }: { s: GameState; id: PowerId }) {
  const [page, flip] = useState<'us' | 'counts'>('us'), [all, more] = useState(false), lines = ledger(s, id), o = opinion(s, id), d = POWERS[id] as PowerDef, room = all ? 99 : innerWidth <= 760 ? 6 : innerHeight < 780 ? 3 : innerHeight < 860 ? 4 : 6, top = lines.length <= room + 1 ? lines : lines.slice(0, room), rest = lines.slice(top.length), entry = (t: string, v: number) => s.powers[id].opinions.find(e => e.text === t && e.v === v), taste = (Object.entries(d.taste) as [Deed, number][]).filter(([, v]) => v).sort((a, b) => b[1] - a[1]), both = innerWidth > 760 && innerHeight >= 900 && lines.length + taste.length < 9,
    counts = <ol class="taste">{taste.map(([k, v]) => <li key={k}><span>{DEEDS[k]}</span><i class={tone(v)}>{signed(v)}</i></li>)}{d.noise !== 0 && <li><span>{d.noise < 0 ? 'Our gate, when Echo is at its highest' : 'Hearing our gate at all'}</span><i class={tone(d.noise)}>{d.noise < 0 ? 'down to ' : 'up to '}{signed(d.noise)}</i></li>}</ol>;
  return <article class={cx('paper', 'book', all && 'all')}>
    <div class="pages" role="tablist"><button type="button" role="tab" aria-selected={both || page === 'us'} onClick={() => flip('us')}>Their file on us</button>{!both && <button type="button" role="tab" aria-selected={page === 'counts'} onClick={() => flip('counts')}>What counts</button>}</div>
    <Scale s={s} id={id} />
    {both || page === 'us' ? <>
      <ol>{top.map((l, i) => {
        const e = entry(l.text, l.v);
        return <li key={i} class={cx(e?.fades && 'fades')}><small>{e ? `week ${e.week}` : ''}</small>
          <span>{l.text}</span><i class={tone(l.v)}>{signed(l.v)}</i></li>;
      })}
        {rest.length > 0 && <li><small /><button type="button" onClick={() => more(true)}>{word(rest.length)} smaller entries</button><i>{signed(rest.reduce((n, l) => n + l.v, 0))}</i></li>}
        <li class="total"><small /><span>Together</span><i>{signed(o)}</i></li></ol>
      {lines.some(l => entry(l.text, l.v)?.fades) && <p class="foot">Entries in italics fade by themselves.</p>}
    {both && <><h4>What counts with them</h4>{counts}</>}
    </> : counts}
    <span class="blanks" aria-hidden="true" />
  </article>;
}
/** From hostile to friendly, with a peg for every paper they would sign. */
function Scale({ s, id }: { s: GameState; id: PowerId }) {
  const o = opinion(s, id), end = 60, x = (v: number) => (100 * (Math.max(-end, Math.min(end, v)) + end)) / (2 * end), k = stance(s, id), list = moods(s), pegs = [...new Set(offers(id).map(t => TREATIES[t].needs).filter(n => n > -100))];
  return <div class="scale" role="img" aria-label={`${STANCE[k]}, ${signed(o)}`} tabIndex={0} {...tip(() => <div class="sum"><b>{STANCE[k]}, {signed(o)}</b>{offers(id).filter(t => TREATIES[t].needs > -100).sort((a, b) => TREATIES[a].needs - TREATIES[b].needs).map(t => <p key={t} class={o >= TREATIES[t].needs ? 'good' : ''}><span>{TREATIES[t].name}</span><i>from {TREATIES[t].needs}</i></p>)}{endingsShown(s) && id !== 'escheat' && <p class={o >= BAL.finale.voteAt ? 'good' : ''}><span>A raised hand</span><i>from {BAL.finale.voteAt}</i></p>}</div>)}>
    <div>{list.map(m => { const a = x(m.from), b = x(m.to + 1), here = o >= m.from && o <= m.to; return <span key={m.stance} class={cx(m.stance, here && 'here')} style={{ left: `${a}%`, width: `${b - a}%` }}>{here && k === 'allied' ? STANCE.allied : STANCE[m.stance]}</span>; })}</div>
    {pegs.map(n => <u key={n} class={o >= n ? 'past' : ''} style={{ left: `${x(n)}%` }} />)}<i style={{ left: `${x(o)}%` }}><b>{signed(o)}</b></i>
  </div>;
}

// ---- papers ----------------------------------------------------------------------------------------------------------------------------
const Effects = ({ of, but }: { of: What; but?: PowerId }) => <>{[...of.opinions.filter(e => e.id !== but).map(e => ({ ...e, good: e.v > 0, unit: '', why: `What ${POWERS[e.id].the} would think of us: ${signed(e.v)}.` })), ...of.strength.map(e => ({ ...e, good: (e.v < 0) === (e.id === 'escheat'), unit: ' strength', why: `How far the arm of ${POWERS[e.id].the} reaches: ${signed(e.v)}.` }))].map((e, i) => <span key={i} class={cx('effect', e.good ? 'good' : 'bad')} tabIndex={0} {...tip(() => <p class="why">{e.why}</p>)}><Crest id={e.id} size={17} />{plain(POWERS[e.id].name)} {signed(e.v)}{e.unit}</span>)}</>;
function Treaties({ s, id, news, tell }: { s: GameState; id: PowerId; news: News | null; tell: (n: News | null) => void }) {
  const p = s.powers[id], wait = (p.until.talk ?? 0) - now(s), all = offers(id);
  const many = all.length > 4 || all.length - p.treaties.length > 3 || theirs(s, id).length > 0;
  const order = [...all.filter(t => p.treaties.includes(t)), ...all.filter(t => !p.treaties.includes(t))];
  return <div class="papers"><h3>{id !== 'escheat' && p.treaties.length ? 'Signed, and what else there is to sign' : 'What they would sign'}</h3>
    {wait > 0 && <p class="shut"><Icon name="lock" size={17} /><span>They have closed the channel. They will talk again in <Left s={wait} />.</span></p>}
    <div class={cx('slips', all.length === 1 && 'one', all.length > 4 && 'five', many && 'many')}>
      {order.map(t => <Slip key={t} s={s} id={id} t={t} shut={wait > 0} lines={news?.about === t ? news.lines : undefined} tell={tell} />)}</div></div>;
}
interface SlipProps { s: GameState; id: PowerId; t: TreatyId; shut: boolean; lines?: Change[]; tell: (n: News | null) => void }
function Slip({ s, id, t, shut, lines, tell }: SlipProps) {
  const d = TREATIES[t] as TreatyDef, p = s.powers[id], term = weeks(d.weeks ?? 0), gives = brings(t);
  if (p.treaties.includes(t)) {
    const left = (p.until[t] ?? 0) - now(s), stopped = t === 'trade' ? s.lasting.trade_frozen : undefined;
    const gone = term ? null : ask(`break ${id} ${t}`, () => what(s, c => breakTreaty(c, id, t)));
    return <article class="slip signed"><header><Icon name="treaty" size={18} /><b>{d.name}</b><em>signed</em></header>
      {lines?.length ? <Changes list={lines} /> : stopped === undefined ? <p class="gives">{gives.join('. ') || d.text}</p>
      : <p class="gives off">{LASTING.trade_frozen.name}{stopped > 0 ? <> for <Left s={stopped - now(s)} /></> : ': nothing for now'}</p>}
      {left > 0 && <><p class="gives"><small>{d.mods ? 'for another' : 'again in'} <Left s={left} /></small></p>
        <Live v={left} of={term} tone="bronze" label={`${d.name}: time left`} /></>}
      {gone && <p class="end"><button type="button" class="evlink" onClick={() => act({ do: 'break_treaty', power: id, treaty: t })}>Break it</button>
        <span><i class="bad">{signed(gone.opinions.find(e => e.id === id)?.v ?? 0)}</i> with them, and no talks for {span(gone.quiet)}</span></p>}</article>;
  }
  const price = treatyCost(s, t), r = treatyReply(s, id, t), learn = d.topic && !s.study.done.includes(d.topic) ? d.topic : null;
  const then = ask(`sign ${id} ${t}`, () => ifSigned(s, id, t));
  const put = () => { const a = act({ do: 'treaty', power: id, treaty: t }); if (a.ok && a.lines?.length) tell({ of: id, about: t, lines: a.lines }); };
  return <article class={cx('slip', !r.ok && 'not')} {...tip(() => <p class="why">{d.text}</p>)}>
    <header><b>{d.name}</b>{price.influence > 0 && <ResTag res="influence" n={price.influence} />}
      {price.supply > 0 && <ResTag res="supply" n={price.supply} />}</header>
    <p class="text">{d.text}</p>
    <div class="foot"><p class="gives">{gives.join('. ')}{term > 0 && <small>{d.mods ? 'for ' : 'again after '}{span(term)}</small>}
      <Effects of={then} but={id} /></p>
      {r.ok ? <Button class="small" icon="treaty" onClick={put}>Sign</Button>
      : learn ? <button type="button" class="evlink lack" onClick={() => openPanel('research', { topic: learn })}>
        <Icon name="research" size={15} />Needs {TOPICS[learn].name}<Icon name="next" size={12} /></button>
      : !shut && <p class="lack"><Icon name="lock" size={14} />{r.why}</p>}</div></article>;
}

// ---- people and presents ---------------------------------------------------------------------------------------------------------------------
const theirs = (s: GameState, id: Who): RelicId[] => s.relics.filter(r => RELICS[r.id].belongs === id && relicReply(s, r.id, 'return').ok).map(r => r.id);
function Return({ s, id }: { s: GameState; id: Who }) {
  return <>{theirs(s, id).map(r => {
    const v = ask(`return ${r}`, () => what(s, c => void relic(c, r, 'return'))).opinions.find(e => e.id === id)?.v;
    return <div key={r} class="present"><p><Icon name="relic" size={17} /><b>{RELICS[r].name}</b></p><small>It is theirs. We have it.</small>
      <Button class="small" onClick={() => act({ do: 'relic', relic: r, what: 'return' })}>Give it back{v ? `, ${signed(v)}` : ''}</Button></div>;
  })}</>;
}
type Said = keyof typeof BAL.envoy.gain;
function Send({ s, id, news, tell }: { s: GameState; id: PowerId; news: News | null; tell: (n: News | null) => void }) {
  // whoever stands in line stays in place, and whoever comes home joins at the end: nobody moves away under the pointer
  const [pick, to] = useState(''), line = useRef<string[]>([]), place = (c: Crew): number => { const i = line.current.indexOf(c.id); return i < 0 ? 99 : i; };
  const crew = ready(s).map(c => ({ c, o: ask(`talk ${c.id}`, () => envoyOdds(s, c.id)) })).sort((a, b) => place(a.c) - place(b.c) || b.o.chance - a.o.chance);
  line.current = news ? [] : crew.map(k => k.c.id);
  const thinks = (f: (c: GameState) => void): number => what(s, f).opinions.find(e => e.id === id)?.v ?? 0;
  const poss = ask(`envoy ${id}`, () => (Object.keys(BAL.envoy.gain) as Said[]).map(b => ({ b, v: thinks(c => say(c, id, BAL.envoy.gain[b], 'talk')) })));
  const at = crew.find(k => k.c.id === pick) ?? crew[0], ok = envoyReply(s, id, at?.c.id), charge = s.openings < 1 ? nextWindow(s) : Infinity;
  const next = s.crew.filter(c => c.state === 'resting' || c.state === 'hurt').sort((a, b) => a.left - b.left)[0];
  const { talk = 0, aid = 0 } = s.powers[id].until, rest = aid - now(s), g = giftReply(s, id), worth = ask(`gift ${id}`, () => thinks(c => gift(c, id)));
  const go = () => {
    const r = act({ do: 'envoy', power: id, crew: at.c.id }); if (!r.ok || !r.lines) return;
    to(''); tell({ of: id, about: 'envoy', who: at.c, lines: r.lines });
  };
  return <div class="people"><div class="talk"><h3>Send somebody to talk<small>a gate window, {BAL.envoy.supply} Supply, {span(weeks(1))} of rest</small></h3>
    {news?.who ? <div class="came"><Face of={news.who} size={56} /><div><p class="story">{news.lines[0].text}</p><Changes list={news.lines.slice(1)} /></div>
      <Button kind="quiet" class="small" onClick={() => tell(null)}>
        {crew.length && envoyReply(s, id, crew[0].c.id).ok ? 'Send somebody else' : 'Close the report'}</Button></div>
    : !at ? <p class="hint">Nobody is free to go.{next ? ` ${next.short}: ${away(next)}.` : ''}</p>
    : <><div class={cx('goers', crew.length > 8 && 'crowd')} role="radiogroup" aria-label="Who goes">{crew.map(({ c, o }) =>
        <button type="button" key={c.id} role="radio" aria-checked={c === at.c} class={cx('goer', c === at.c && 'on')}
          aria-label={`${c.name}, ${roleName(c)}, ${o.chance}%`} onClick={() => to(c.id)} {...tip(() => <OddsSum odds={o} skill="accord" />)}>
          <Face of={c} size={40} /><b>{c.short}</b><i class={o.chance >= 65 ? 'good' : o.chance < 45 ? 'bad' : ''}>{o.chance}%</i></button>)}</div>
      <div class="chance" tabIndex={0} {...tip(() => <div class="sum"><b>What they think of us afterwards</b>
        {poss.map(({ b, v }) => <p key={b} class={v < 0 ? 'bad' : 'good'}><span>{BAND[b].name}</span><i>{signed(v)}</i></p>)}
        <small>When it goes well there is some Influence in it too.</small></div>)}>
        <OddsBar odds={at.o} /><p>{poss.map(({ b, v }) => <span key={b}><em class={`k ${b}`} />{signed(v)}</span>)}</p></div>
      <div class="go"><Button kind="gold" icon="envoys" hot="Enter" no={ok.ok ? undefined : ok.why} onClick={go}>Send {at.c.short}</Button></div>
      {!ok.ok && talk <= now(s) && <p class="lack">{ok.why}{Number.isFinite(charge) && <Left s={charge} />}</p>}</>}
    </div><div class="presents"><h3>Or send something</h3>
      <div class="present"><p><Icon name="gift" size={17} /><b>A container</b></p>
        {rest > 0 ? <small>Another gift this soon would look like fear. Wait <Left s={rest} />.</small>
        : (!g.ok || !theirs(s, id).length) && <small>{g.ok ? 'No message with it. They will know.' : g.why}</small>}
        <Button class="small" hot="g" no={g.ok ? undefined : g.why} onClick={() => act({ do: 'gift', power: id })}>
          <ResTag res="supply" n={BAL.powers.gift} /> for {signed(worth)}</Button></div>
      <Return s={s} id={id} /></div>
  </div>;
}

// ---- the Reign ------------------------------------------------------------------------------------------------------------------------------
const STANDING: Record<string, string> = { tenant: 'We signed as their subject, and they will use it.', keeper: 'We crossed out "subject" and wrote "keeper". They have not decided what that makes us.', unsigned: 'We signed nothing. To them that changes nothing.' };
/** Why nobody is coming, and for how long. */
function Calm({ s }: { s: GameState }) {
  const { treaties, until } = s.powers.escheat, more = (at: number) => <Left s={at - now(s)} />;
  const k = (['truce', 'no_orders'] as LastingId[]).find(l => s.lasting[l] !== undefined);
  if (treaties.includes('stay')) return <>{TREATIES.stay.name}: nobody comes for another {more(until.stay ?? now(s))}.</>;
  if (k) return <>{LASTING[k].name}: {LASTING[k].text}{s.lasting[k]! > 0 && <>, for another {more(s.lasting[k]!)}</>}.</>;
  if (s.raidRest > 0) return <>They are regrouping after the last attack, for another <Left s={s.raidRest} />.</>;
  if (s.week < BAL.raid.earliest) return <>They know that we exist, but not yet how to reach us. That takes them a while.</>;
  return <>Echo is {s.echo}. Up to {BAL.raid.from} they cannot trace our gate.</>;
}
function Debt({ s }: { s: GameState }) {
  const odds = raidOdds(s), hold = ask('hold', () => holdOdds(s)), held = s.crew.filter(c => c.state === 'held');
  const about = tip(() => {
    const may = raidOdds(s), why = common(s).flatMap(c => c.mods.filter(m => m.on === 'raid_odds').map(m => ({ label: c.label, v: m.v })));
    return <div class="sum"><b>The chance of an attack within a week</b>
      {may > 0 && <p class="bad"><span>Echo {s.echo}, heard from {BAL.raid.from}</span><i>they can hear us</i></p>}
      {why.map((l, i) => <p key={i} class={l.v < 0 ? 'good' : 'bad'}><span>{l.label}</span><i>{signed(l.v)}%</i></p>)}
      <small>{may > 0 ? 'Quiet missions keep Echo down. So do dampers, a truce, and tribute.' : <Calm s={s} />}
        {' '}Whoever is at home defends the base.</small></div>;
  });
  return <div class="debt"><h3>What they say we owe</h3>
    <p>{s.done.includes('the_bill') ? 'One crossing in December 1287, two hundred and twelve people, and the interest since. The Earth is not worth that much. ' : s.choices.standing ? 'No tribute has been received since December 1287, they say. ' : 'Our gate is on a list of theirs. We do not know yet what the list is for. '}{STANDING[s.choices.standing ?? ''] ?? ''}</p>
    {s.lasting.instalments !== undefined && <p class="lack"><Icon name="supply" size={16} />{LASTING.instalments.name}: {LASTING.instalments.text}.</p>}
    {held.length > 0 && <p class="lack"><Icon name="held" size={16} />They are holding {list(held.map(c => c.short))}.</p>}
    {shown(s, 'raids') && <div class="threat" tabIndex={0} {...about}>
      <p class={odds >= 15 ? 'bad' : odds ? '' : 'good'}><Icon name="raid" size={20} /><b>{odds}%</b><span>an attack within a week</span></p>
      <p class={hold < 50 ? 'bad' : hold >= 70 ? 'good' : ''}><Icon name="hold" size={20} /><b>{hold}%</b><span>we hold the base</span></p>
      {odds === 0 && <small><Calm s={s} /></small>}</div>}
  </div>;
}

// ---- a small culture -----------------------------------------------------------------------------------------------------------------------------
function where(s: GameState, w: World, lost: boolean): string {
  if (w.silent) return 'Nothing answers there any more.'; if (lost) return w.owner && w.owner !== 'earth' ? `Taken by ${POWERS[w.owner].the}.` : 'Their world is not theirs any more.'; if (w.know < 2) return 'We do not have the chord of their world yet. A team on a system next to it could work it out.';
  return `${BIOMES[w.planets[0].biome].name}, ${w.ring === 1 ? 'one step' : `${word(w.ring)} steps`} from home.`; void s;
}
function Minor({ s, id }: { s: GameState; id: MinorId }) {
  const d = MINORS[id] as MinorDef, m = s.minors[id], w = s.worlds[m.world], need = BAL.powers.friendSteps, friend = m.friend && !m.lost, open = w.know >= 2 && !w.silent;
  return <section class={cx('neighbour', m.lost && 'gone')} aria-label={d.name}>
    <Mask id={id} size={232} />
    <div class="evtale"><h2>{d.name}</h2><p class="story">{d.text}</p>
      <article class="paper letter"><small>{m.lost ? 'Last received' : friend ? 'Since then' : 'What they ask'}</small><p class="story">{m.lost ? 'The channel is still open. Nobody is on it.' : friend ? d.friend : d.asks}</p></article>
      <dl>
        <dt>Between us</dt><dd class="path">{Array.from({ length: need + 1 }, (_, i) => <span key={i} class={cx(!m.lost && (friend || m.steps >= i) && 'on')}><i>{i === need ? <Icon name="hand" size={16} /> : null}</i>{i === 0 ? 'We have met' : i === need ? 'Friends' : 'They remember us'}</span>)}</dd>
        <dt>{friend ? 'They give' : m.lost ? 'They gave' : 'As friends'}</dt><dd class={friend ? 'good' : ''}>{big(d.gift)}{endingsShown(s) && !m.lost ? ', and a hand when it is asked for' : ''}.</dd>
        <dt>They live</dt><dd>{open && <b>{w.name}. </b>}{where(s, w, m.lost)}</dd>
      </dl>
      {m.steps < 0 && !m.lost && <p class="lack"><Icon name="danger" size={15} />Something we did there has not been forgiven. The next visit has to mend that first.</p>}
      {!friend && !m.lost && <p class="hint">Friends are made in person. A team that goes there and gives them what they ask is most of the way.</p>}
      {m.lost && !w.silent && <p class="hint">What they gave us stopped when their planet was taken.</p>}
      <div class="row">{open && <Button kind={friend || m.lost ? 'plain' : 'gold'} icon="opening" hot="Enter" onClick={() => openWorld(w.i)}>{friend || m.lost ? `Look at ${w.name}` : `Go to ${w.name}`}</Button>}</div>
      <Return s={s} id={id} /></div>
  </section>;
}

// ---- a show of hands --------------------------------------------------------------------------------------------------------------------------------
interface Chair { key: string; name: string; up: boolean; n: number; why: string; face: ComponentChildren; id?: Who }
/** One side of the table. */
function Side({ of, low, open }: { of: Chair[]; low?: boolean; open: (id: Who) => void }) {
  return <div class={cx('side-of', low && 'low')}>{of.map(c => {
    const inside = <><span class="chair">{c.face ?? <span class="face vacantface" />}{c.up && <span class="up"><Raised n={c.n} /></span>}</span>
      <b>{c.name ? plain(c.name) : 'Empty'}</b><small>{c.why}</small></>, id = c.id;
    if (!id) return <div key={c.key} class={cx('sitter', c.up ? 'yes' : 'vacant')}>{inside}</div>;
    return <button type="button" key={c.key} class={cx('sitter', c.up && 'yes')} aria-label={`${c.name}: ${c.up ? 'hand up' : 'hand down'}. ${c.why}`}
      onClick={() => open(id)}>{inside}</button>;
  })}</div>;
}
function Hands({ s, open }: { s: GameState; open: (id: Who) => void }) {
  const v = votes(s), need = handsNeeded(s), route = routes(s).find(r => r.id === 'quiet_title')!, raised = new Map(v.from.map(f => [f.name, f.n]));
  const chairs: Chair[] = [
    ...powerIds.filter(p => p !== 'escheat').map((p): Chair => { const o = opinion(s, p), name = POWERS[p].name, up = raised.has(name); return s.powers[p].met ? { key: p, id: p, name, up, n: 1, why: up ? `${STANCE[stance(s, p)]}, ${signed(o)}` : `${signed(o)}, needs ${signed(BAL.finale.voteAt)}`, face: <Mask id={p} size={76} /> } : { key: p, name: '', up: false, n: 1, why: 'Not met yet', face: null }; }),
    ...minorIds.map((m): Chair => { const k = s.minors[m], name = MINORS[m].name, up = raised.has(name); return k.met ? { key: m, id: m, name, up, n: 1, why: up ? 'Friends' : k.lost ? 'Their world is lost' : 'Not friends yet', face: <Mask id={m} size={76} /> } : { key: m, name: '', up: false, n: 1, why: 'Not met yet', face: null }; }),
    ...v.from.filter(f => ![...powerIds.map(p => POWERS[p].name as string), ...minorIds.map(m => MINORS[m].name as string)].includes(f.name)).map((f): Chair => ({ key: f.name, name: f.name, up: true, n: f.n, why: f.n > 1 ? `Counts as ${word(f.n)}` : 'They will stand up', face: f.name === 'The Custodians' ? <Mask id="jack" size={76} /> : <span class="face self"><Icon name="crew" size={34} /></span> })),
  ].sort((a, b) => Number(b.up) - Number(a.up) || Number(!!b.id) - Number(!!a.id)), half = Math.ceil(chairs.length / 2), short = Math.max(0, need - v.total);
  return <div class="hands">
    <Side of={chairs.slice(0, half)} open={open} />
    <div class="board"><p><strong>{v.total}</strong><span>{v.total === 1 ? 'hand' : 'hands'} would go up. It takes <b>{need}</b>.</span></p>
      <span class="tally" aria-hidden="true">{Array.from({ length: Math.max(need, v.total) }, (_, i) => <i key={i} class={cx(i < v.total && 'on', i >= need && 'extra')} />)}</span>
      <p class="story">{short === 0 ? 'If somebody asked now, the room would be ours.' : v.total === 0 ? 'Nobody yet. The room would be very quiet.'
        : `${big(word(short))} short. The rest would look away.`}</p></div>
    <Side of={chairs.slice(half)} low open={open} />
    <footer><p><b>{route.name}.</b> {route.line} <span>A power raises a hand when it thinks {signed(BAL.finale.voteAt)} of us or better. A small culture does when we are friends. The Reign does not get one.</span></p><Button icon="questions" onClick={() => openPanel('questions')}>What else it takes</Button></footer>
  </div>;
}
/** An open hand, held up. */
const Raised = ({ n }: { n: number }) => <>{Array.from({ length: n }, (_, i) => <svg key={i} class="icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 12.500V6a1.300 1.300 0 0 1 2.600 0v5M10.600 10.500V4.300a1.300 1.300 0 0 1 2.600 0v6.200M13.200 10.800V5.500a1.300 1.300 0 0 1 2.600 0v6.300M15.800 11.500V8a1.300 1.300 0 0 1 2.600 0v6.500c0 3.500-2 6-5.400 6-2.700 0-4-1.200-5.300-3.400L5 13.300c-.8-1.500 1-2.500 2-1.400l1 1.200" /></svg>)}</>;
