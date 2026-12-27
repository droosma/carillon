// The address computer: a signal on the map, six symbols to work out, and the Research that finds them one by one.
import { BAL } from '../content/balance.ts';
import { TOPICS } from '../content/topics.ts';
import { addressCost, addressPoints, addressReply, readings, signals } from '../core/address.ts';
import { targets } from '../core/field.ts';
import { neighbours } from '../core/hex.ts';
import { signalTime } from '../core/labour.ts';
import { lightYears, withheld } from '../core/map.ts';
import { clock, span } from '../core/time.ts';
import type { GameState, World } from '../core/types.ts';
import { incomeOf } from '../core/week.ts';
import { Left, Live } from './clock.tsx';
import { Icon } from './icons.tsx';
import { Button, cx, ResTag, tip } from './parts.tsx';
import { act, set } from './session.ts';
import { Step, Symbols } from './signs.tsx';

/** What a signal costs, how far we are, and how much of our Research it gets. */
export function AddressBox({ s, w }: { s: GameState; w: World }) {
  const cost = addressCost(s, w), have = addressPoints(s, w), at = s.computer.list.indexOf(w.i), ok = addressReply(s, w), per = incomeOf(s, 'insight'), time = signalTime(s, w), project = s.study.current;
  if (w.silent || withheld(s, w)) return null;
  return <div class="computer">
    <Symbols s={s} w={w} busy={at === 0 && Number.isFinite(time)} wide />
    <Step s={s} w={w} busy={at === 0 && Number.isFinite(time)} />
    <Live v={have} of={cost} tone="beam" label="Research invested in this address" />
    <p class="row"><span><ResTag res="insight" n={`${Math.floor(have)} of ${cost}`} /></span><span class={cx(at === 0 && 'running')}>{!Number.isFinite(time) ? 'no Research coming in' : at < 0 ? `would take ${span(time)}` : <>{at > 0 && `${['', 'second', 'third'][at] ?? 'last'} in line, `}<Left s={time} /></>}</span></p>
    {!w.coda && <p class="hint" tabIndex={0} {...tip(() => <p class="why">Further from home costs more. Seen from two places a star gives away how it moves, so a team that has stood next door brings back readings. Without those it is {Math.round((BAL.address.blind - 1) * 100)}% dearer.</p>)}>{readings(s, w) ? 'We have seen it from next door as well.' : 'Seen from Earth only: dearer.'}</p>}
    {project && <div class="share" role="radiogroup" aria-label="Share of our Research for addresses"><span>Computer gets</span>{BAL.address.shares.map(n => <button type="button" role="radio" key={n} aria-checked={s.computer.share === n} class={cx(s.computer.share === n && 'on')} onClick={() => act({ do: 'compute_share', share: n })} {...tip(() => <p class="why">{fine((per * n) / 100)} Research a week for addresses, {fine(per - (per * n) / 100)} for {TOPICS[project].name}.</p>)}>{n}%</button>)}</div>}
    {at < 0 ? <Button kind="gold" wide icon="chord" hot="Enter" no={ok.ok ? undefined : ok.why} onClick={() => act({ do: 'compute', world: w.i })}>Calculate this address</Button> : <div class="two">{at > 0 ? <Button icon="next" hot="Enter" onClick={() => act({ do: 'compute_first', world: w.i })}>Do this first</Button> : <span class="busy"><Icon name="chord" size={17} /> Calculating</span>}<Button kind="quiet" icon="close" onClick={() => act({ do: 'compute', world: w.i })}>{at > 0 ? 'Take it out' : 'Stop'}</Button></div>}
  </div>;
}

// ---- every signal at once, for the research screen -------------------------------------------------------------------------------
/** Filled in by the map: glide to a system. */
export const door: { show: (world: number) => void } = { show: () => {} };
/** Shares of a small number are often halves. */
const fine = (n: number): string => `${Math.round(n * 10) / 10}`;
const near = (s: GameState, w: World): string => neighbours(w.i).map(i => s.worlds[i]).filter(n => n.know >= 2 && n.kind !== 'void').map(n => n.name).slice(0, 2).join(' and ');

/** What the computer is doing on the right, what it could do on the left. */
export function Addresses({ s }: { s: GameState }) {
  const list = signals(s).sort((a, b) => a.ring - b.ring || addressCost(s, a) - addressCost(s, b)), line = s.computer.list.map(i => s.worlds[i]), per = incomeOf(s, 'insight'), project = s.study.current, share = project ? s.computer.share : 100, open = s.worlds.reduce((n, w) => n + targets(s, w).length, 0), protectedOnes = s.worlds.filter(w => w.know === 1 && !w.silent && withheld(s, w)).length;
  return <>
    <div class="rs-left signals">
      <p class="hint">A signal is a gate we can hear and cannot open. An address is a point in space and time: three symbols say where, three say when, and the seventh is ours. Research works out the six. Only we have to: every other gate has a call blade that does it by itself. We have {open} {open === 1 ? 'planet' : 'planets'} left to visit with the addresses we already know.</p>
      {!list.length && <p class="story">No new signals. A team on the edge of what we know will pick up the gates beyond it.</p>}
      <ul>{list.map((w, k) => { const at = s.computer.list.indexOf(w.i), cost = addressCost(s, w), have = addressPoints(s, w), ok = addressReply(s, w), time = signalTime(s, w); return <li key={w.i} class={cx('sig', at >= 0 && 'busy')}>
        <button type="button" class="find" data-roam tabIndex={k ? -1 : 0} onClick={() => { set({ panel: null, topic: '' }); door.show(w.i); }} aria-label={`Unknown signal, ${lightYears(w)} light-years away. Show it on the map`}><b>Signal {String(w.i).padStart(2, '0')}</b><small>{`${lightYears(w)} light-years`}{near(s, w) && `, next to ${near(s, w)}`}</small></button>
        <Symbols s={s} w={w} busy={at === 0 && Number.isFinite(time)} />
        <span class="cost"><ResTag res="insight" n={have >= 1 ? `${Math.floor(have)} of ${cost}` : cost} />{at >= 0 ? <Left s={time} /> : <small>{!readings(s, w) ? 'no readings' : Number.isFinite(time) ? `in ${clock(time)}` : ''}</small>}</span>
        {at < 0 ? <Button kind={line.length ? 'plain' : 'gold'} no={ok.ok ? undefined : ok.why} onClick={() => act({ do: 'compute', world: w.i })}>{line.length ? 'Add to the line' : 'Calculate'}</Button> : <Button kind="quiet" icon="close" onClick={() => act({ do: 'compute', world: w.i })}>{at ? `Number ${at + 1} in line` : 'Calculating'}</Button>}
      </li>; })}</ul>
      {protectedOnes > 0 && <p class="hint"><Icon name="lock" size={15} /> {protectedOnes} more {protectedOnes === 1 ? 'signal answers' : 'signals answer'} to nobody. Somebody has taken {protectedOnes === 1 ? 'that address' : 'those addresses'} out of every record.</p>}
    </div>
    <div class="rs-card"><div class="rs-scroll">
      <h2>Address computer</h2>
      <p class="story">{line.length ? 'We see every star where it was, not where it is. The computer brings each of them up to date: stellar drift first, then relativity, until one gate answers.' : 'Idle. Out there everything keeps moving, and nobody is keeping up.'}</p>
      {line.length > 0 && Number.isFinite(signalTime(s, line[0])) && <Step s={s} w={line[0]} busy />}
      {line.length > 0 && <ol class="queue">{line.map((w, i) => <li key={w.i}><span><b>Signal {String(w.i).padStart(2, '0')}</b>{Number.isFinite(signalTime(s, w)) ? <Left s={signalTime(s, w)} /> : <small>nothing coming in</small>}</span><Live v={addressPoints(s, w)} of={addressCost(s, w)} tone="beam" />{i > 0 && <Button kind="quiet" class="small" onClick={() => act({ do: 'compute_first', world: w.i })}>First</Button>}</li>)}</ol>}
      <h3>Our Research</h3>
      <p>{per} a week. {project ? <>{fine((per * (line.length ? share : 0)) / 100)} for addresses, {fine(per - (per * (line.length ? share : 0)) / 100)} for {TOPICS[project].name}.</> : line.length ? 'All of it goes into addresses: there is no project.' : 'Nobody is using it.'}</p>
      {project && <div class="share" role="radiogroup" aria-label="Share of our Research for addresses"><span>Computer gets</span>{BAL.address.shares.map(n => <button type="button" role="radio" key={n} aria-checked={s.computer.share === n} class={cx(s.computer.share === n && 'on')} onClick={() => act({ do: 'compute_share', share: n })}>{n}%</button>)}</div>}
      <p class="hint">Cheaper: readings from a team that has stood next door, Harmonic Analysis, and the Lattice core in the base.</p>
    </div></div>
  </>;
}
