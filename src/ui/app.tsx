// The root of the screen. Decides what the player is looking at; every screen reads the game and calls `act`.
import { Component, type ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import { front } from '../core/game.ts';
import { sound } from '../audio/sound.ts';
import { Crew } from './crew.tsx';
import { Ending, SeasonCard } from './ending.tsx';
import { Envoys } from './envoys.tsx';
import { BattleScreen } from './battle.tsx';
import { FieldFight, RaidScreen } from './fight.tsx';
import { LandScreen } from './land.tsx';
import { Back, Elsewhere, Feed, Paused } from './clock.tsx';
import { Calling } from './signs.tsx';
import { Asked, Seals, Strip, SystemPanel, Tags, Top } from './map.tsx';
import { Help, Menu } from './menu.tsx';
import { Explain } from './numbers.tsx';
import { Button, cx, TipLayer } from './parts.tsx';
import { PurposeChoice } from './purpose.tsx';
import { Questions } from './questions.tsx';
import { Research } from './research.tsx';
import { Field, StationScene } from './scene.tsx';
import { game, playing, set, settings, ui, useSession } from './session.ts';
import { sync, theatre, whole } from './stage.ts';
import { Station } from './station.tsx';
import { Loading, Prologue, Title } from './title.tsx';

/** If drawing a screen ever goes wrong, the game itself is still fine: say so, and offer the way back instead of an empty picture. */
class Net extends Component<{ children: ComponentChildren }, { broken: boolean }> {
  override state = { broken: false };
  override componentDidCatch(e: unknown): void { console.error('A screen could not be drawn:', e); this.setState({ broken: true }); }
  private readonly mend = (): void => { set({ panel: null, world: -1, plan: null, land: null, person: '' }); this.setState({ broken: false }); };
  override render(): ComponentChildren {
    if (!this.state.broken) return this.props.children;
    return <section class="system slim mishap" role="alert"><h2>That screen failed to open</h2><p class="story">Your game is safe, and saved. This one page of it could not be drawn.</p><Button kind="gold" wide hot="Enter" onClick={this.mend}>Back to the map</Button><Button wide onClick={() => location.reload()}>Start the page again</Button></section>;
  }
}
export function App() {
  useSession(); useEffect(() => { sync(); document.body.classList.toggle('large', settings.text === 'large'); document.body.classList.toggle('calm', settings.calm); if (theatre) theatre.calm = settings.calm; });
  return <>{ui.stage === 'loading' || (ui.stage !== 'title' && !whole) ? <Loading /> : ui.stage === 'title' ? <Title /> : ui.stage === 'prologue' ? <Prologue /> : playing() ? <Net><Game /></Net> : <Title />}<Calling /><div class="toasts" role="status">{ui.toasts.map(t => <p key={t.id} class={cx('toast', t.tone)}>{t.text}</p>)}</div><TipLayer /></>;
}
function Game() {
  const s = game(), q = front(s), f = s.field; useEffect(() => { const wide = innerWidth > 760; theatre?.shift(!wide ? 0 : f || q ? -0.17 : ui.land || ui.world >= 0 ? -0.12 : ui.panel === 'station' ? -0.15 : 0, wide ? 0 : ui.land && !f && !q ? 0.14 : f || q || ui.world >= 0 ? 0.2 : 0); }, [!!f, !!q, !!ui.land, ui.panel, ui.world >= 0]); useEffect(() => { if (q?.type === 'raid') sound.alarm(); }, [q?.type]);
  if (f) return <div class={cx('game', ui.busy && 'busy')} key="field">{f.step !== 'clash' ? <Field s={s} /> : f.clash?.battle ? <BattleScreen s={s} /> : <FieldFight s={s} />}</div>;
  if (q) return <div class={cx('game', ui.busy && 'busy')} key="front">{q.type === 'scene' ? <StationScene s={s} run={q.run} card={q.card} /> : q.type === 'raid' ? <RaidScreen s={s} /> : q.type === 'season' ? <SeasonCard n={q.n} /> : <Ending s={s} id={q.id} />}</div>;
  if (s.ending) return <div class="game" key="end"><Ending s={s} id={s.ending} /></div>;
  const map = !ui.land && ui.panel !== 'station';
  return <div class={cx('game', ui.busy && 'busy', ui.world >= 0 && ui.plan && 'planning')} key="map">
    {map && <Tags s={s} />}{ui.land && ui.panel !== 'station' && <LandScreen s={s} />}
    {!ui.panel && !ui.land && <><Asked s={s} /><Seals s={s} /></>}
    {ui.world >= 0 && <SystemPanel s={s} />}{!ui.panel && !ui.back && <Feed s={s} />}<Paused />
    {!ui.panel && !ui.land && <Strip s={s} />}<Top s={s} />
    {ui.panel === 'station' && <Station s={s} />}{ui.panel === 'crew' && <Crew s={s} />}{ui.panel === 'research' && <Research s={s} />}{ui.panel === 'envoys' && <Envoys s={s} />}{ui.panel === 'questions' && <Questions s={s} />}{ui.panel === 'menu' && <Menu s={s} />}{ui.panel === 'help' && <Help s={s} />}{ui.panel === 'purpose' && <PurposeChoice s={s} />}{ui.elsewhere ? <Elsewhere /> : <Back />}<Explain s={s} />
  </div>;
}
