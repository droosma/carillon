// The small pieces every screen is made of: buttons, portraits, bars, tooltips.
import type { ComponentChildren, CSSProperties } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { POWERS } from '../content/powers.ts';
import { ROLES, SKILL_NAME } from '../content/crew.ts';
import type { Odds } from '../core/checks.ts';
import { sound } from '../audio/sound.ts';
import { signed } from '../core/text.ts';
import { clock } from '../core/time.ts';
import type { Band, Change, Crew, PowerId, Res, Skill, World } from '../core/types.ts';
import { Icon, hasIcon } from './icons.tsx';
import { crewPicture, facePicture } from './pictures.ts';

export const RES_NAME: Record<Res, string> = { supply: 'Supply', insight: 'Research', influence: 'Influence', bellmetal: 'Alloy' };
export { SKILL_NAME };
export const cx = (...list: (string | false | null | undefined)[]): string => list.filter(Boolean).join(' ');

// ---- tooltips ------------------------------------------------------------------------------------------------------
interface TipState { box: DOMRect; /** What it explains: when that goes, so does the explanation. */ at: Element; body: () => ComponentChildren }
let showTip: (t: TipState | null) => void = () => {}, waiting = 0;
const later = (f: () => void, ms: number): void => { clearTimeout(waiting); waiting = window.setTimeout(f, ms); };
export const hideTip = (): void => { clearTimeout(waiting); showTip(null); };
/** Spread this on anything to explain it: on hover, on keyboard focus, or by holding a finger on it. */
export function tip(body: () => ComponentChildren): Record<string, unknown> {
  const open = (e: Event) => showTip({ box: (e.currentTarget as HTMLElement).getBoundingClientRect(), at: e.currentTarget as HTMLElement, body });
  return {
    onPointerEnter: (e: PointerEvent) => { if (e.pointerType === 'mouse') { const at = e.currentTarget as HTMLElement; later(() => { if (at.isConnected) showTip({ box: at.getBoundingClientRect(), at, body }); }, 220); } },
    onPointerLeave: hideTip,
    onPointerDown: (e: PointerEvent) => { if (e.pointerType !== 'mouse') { const at = e.currentTarget as HTMLElement; later(() => { if (at.isConnected) showTip({ box: at.getBoundingClientRect(), at, body }); }, 420); } else hideTip(); },
    onPointerUp: (e: PointerEvent) => { if (e.pointerType !== 'mouse') later(() => showTip(null), 1800); },
    onFocus: (e: FocusEvent) => { if ((e.currentTarget as HTMLElement).matches(':focus-visible')) open(e); },
    onBlur: hideTip,
  };
}
/** Drawn once, above everything. */
export function TipLayer() {
  const [t, set] = useState<TipState | null>(null), ref = useRef<HTMLDivElement>(null); showTip = set;
  useLayoutEffect(() => {
    const el = ref.current; if (!el || !t) return; const w = el.offsetWidth, h = el.offsetHeight, b = t.box, gap = 10;
    const x = Math.max(8, Math.min(innerWidth - w - 8, b.left + b.width / 2 - w / 2)), above = b.top - h - gap > 8, y = above ? b.top - h - gap : Math.min(innerHeight - h - 8, b.bottom + gap); el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; el.classList.add('on');
  }, [t]);
  useEffect(() => { if (!t) return; const watch = setInterval(() => { if (!t.at.isConnected) set(null); }, 300); return () => clearInterval(watch); }, [t]);
  useEffect(() => { const off = () => set(null); addEventListener('blur', off); addEventListener('wheel', off, { passive: true }); return () => { removeEventListener('blur', off); removeEventListener('wheel', off); }; }, []);
  return t ? <div class="tip" ref={ref} role="tooltip">{t.body()}</div> : null;
}
/** A sum, line by line. */
export function Sum({ title, lines, total, unit = '', note }: { title: string; lines: { text?: string; label?: string; v: number }[]; total?: number; unit?: string; note?: ComponentChildren }) {
  return <div class="sum"><b>{title}</b>{lines.map((l, i) => <p key={i} class={l.v < 0 ? 'bad' : l.v > 0 ? 'good' : ''}><span>{l.text ?? l.label}</span><i>{signed(Math.round(l.v * 100) / 100)}{unit}</i></p>)}{total !== undefined && <p class="total"><span>Together</span><i>{signed(total)}{unit}</i></p>}{note && <small>{note}</small>}</div>;
}

// ---- buttons -------------------------------------------------------------------------------------------------------
export interface ButtonProps { children?: ComponentChildren; onClick?: (e: MouseEvent) => void; kind?: 'gold' | 'plain' | 'quiet' | 'red'; icon?: string; /** Key that presses it. */ hot?: string; /** Why it cannot be pressed. Said out loud when somebody tries. */ no?: string; class?: string; label?: string; on?: boolean; tip?: () => ComponentChildren; wide?: boolean }
export function Button({ children, onClick, kind = 'plain', icon, hot, no, class: cls, label, on, tip: about, wide }: ButtonProps) {
  const extra = no ? tip(() => <p class="why">{no}</p>) : about ? tip(about) : {};
  return <button type="button" class={cx('btn', kind, wide && 'wide', on && 'on', cls)} aria-disabled={no ? 'true' : undefined} aria-pressed={on === undefined ? undefined : on} aria-label={label} data-hot={hot} {...extra} onClick={e => { hideTip(); if (!no) sound.click(); onClick?.(e as unknown as MouseEvent); }}>{icon && <Icon name={icon} />}{children && <span>{children}</span>}{hot && <Key k={hot} />}</button>;
}
export const Key = ({ k }: { k: string }) => <kbd aria-hidden="true">{k === 'Enter' ? '\u23ce' : k === 'Space' ? 'space' : k === 'Escape' ? 'esc' : k.toUpperCase()}</kbd>;

// ---- people --------------------------------------------------------------------------------------------------------
export function Face({ of, size = 44, class: cls }: { of: Pick<Crew, 'id' | 'role' | 'look'> & { state?: Crew['state'] }; size?: number; class?: string }) {
  const src = crewPicture(of); return <span class={cx('face', cls, of.state === 'dead' && 'gone')} style={{ width: `${size}px`, height: `${Math.round(size * 1.1)}px` }}>{src ? <img src={src} alt="" draggable={false} /> : <Icon name={hasIcon(of.role) ? of.role : 'crew'} size={size * 0.5} />}</span>;
}
/** Whoever a scene is about: a power, a small culture, an enemy, somebody with a name. */
export function Mask({ id, size = 60, class: cls }: { id: string; size?: number; class?: string }) { const src = facePicture(id); return src ? <span class={cx('face', cls)} style={{ width: `${size}px`, height: `${Math.round(size * 1.1)}px` }}><img src={src} alt="" draggable={false} /></span> : null; }
export function Health({ of }: { of: Crew }) { return <span class="health" role="img" aria-label={`${of.hp} of ${of.maxHp} health`}>{Array.from({ length: of.maxHp }, (_, i) => <i key={i} class={i < of.hp ? 'on' : ''} />)}</span>; }
export function Strain({ of }: { of: Crew }) { return of.strain > 0 ? <span class={cx('strain', of.strain >= 3 && 'much')} role="img" aria-label={`Strain ${of.strain} of 5`}>{Array.from({ length: of.strain }, (_, i) => <i key={i} />)}</span> : null; }
export const roleName = (c: Crew): string => ROLES[c.role].name;
/** Why somebody is not here, in two or three words. */
export function away(c: Crew, worlds?: World[]): string { const w = c.left > 0 ? clock(c.left) : ''; switch (c.state) { case 'ready': return c.strain >= 3 ? 'tired' : ''; case 'resting': return w ? `back in ${w}` : 'resting'; case 'hurt': return `hurt, ${w || 'mending'}`; case 'training': return 'training'; case 'posted': return worlds?.[c.post!] ? `lives on ${worlds[c.post!].name}` : 'at a research station'; case 'away': return w ? `away, ${w}` : 'away'; case 'missing': return 'missing'; case 'held': return 'held'; case 'dead': return 'died'; } }

// ---- numbers -------------------------------------------------------------------------------------------------------
export function Bar({ v, of = 100, tone = '', marks = [], label }: { v: number; of?: number; tone?: string; marks?: number[]; label?: string }) {
  return <span class={cx('bar', tone)} role="meter" aria-label={label} aria-valuenow={v} aria-valuemin={0} aria-valuemax={of}><i style={{ width: `${Math.max(0, Math.min(100, (100 * v) / of))}%` }} />{marks.map(m => <u key={m} style={{ left: `${(100 * m) / of}%` }} class={v >= m ? 'past' : ''} />)}</span>;
}
export const Dots = ({ n, of, class: cls }: { n: number; of: number; class?: string }) => <span class={cx('dots', cls)} aria-hidden="true">{Array.from({ length: of }, (_, i) => <i key={i} class={i < n ? 'on' : ''} />)}</span>;
export function Danger({ tier }: { tier: number }) { return <span class={`danger d${tier}`} role="img" aria-label={`Danger ${tier} of 4`}>{[1, 2, 3, 4].map(n => <i key={n} class={n <= tier ? 'on' : ''} />)}</span>; }
export function ResTag({ res, n, plus }: { res: Res; n: number | string; plus?: boolean }) { return <span class={`res ${res}`}><Icon name={res} size={17} label={RES_NAME[res]} /><b>{typeof n === 'number' && plus ? signed(n) : n}</b></span>; }

/** What can happen, as four parts of one bar: better than hoped, good, good at a price, wrong. `roll` puts the needle on it. */
export function OddsBar({ odds, roll }: { odds: Pick<Odds, 'chance' | 'triumph' | 'setback'>; roll?: number }) {
  const t = odds.triumph, s = odds.chance, k = Math.max(s, odds.setback);
  return <span class={cx('odds', roll !== undefined && 'rolled')} aria-hidden="true"><i class="triumph" style={{ width: `${t}%` }} /><i class="success" style={{ width: `${s - t}%` }} /><i class="setback" style={{ width: `${k - s}%` }} /><i class="failure" style={{ width: `${100 - k}%` }} />{roll !== undefined && <u style={{ '--roll': `${roll - 0.5}%` } as CSSProperties} />}</span>;
}
export const BAND: Record<Band, { name: string; text: string }> = { triumph: { name: 'Better than hoped', text: 'half as much again' }, success: { name: 'It works', text: '' }, setback: { name: 'At a price', text: 'half of it, and it costs something' }, failure: { name: 'It goes wrong', text: '' } };
/** Where a chance comes from. */
export function OddsSum({ odds, skill }: { odds: Odds; skill?: Skill | null }) {
  const k = Math.max(odds.chance, odds.setback);
  return <div class="sum"><b>{odds.lead.short} leads{skill ? `, with ${SKILL_NAME[skill]}` : ''}</b>{odds.parts.map((p, i) => <p key={i} class={p.v < 0 ? 'bad' : p.v > 0 ? 'good' : ''}><span>{p.label}</span><i>{signed(Math.round(p.v))}</i></p>)}<p class="total"><span>Chance</span><i>{odds.chance}%</i></p><small><em class="k triumph" /> {odds.triumph}% better than hoped <em class="k success" /> {odds.chance - odds.triumph}% it works <em class="k setback" /> {k - odds.chance}% at a price <em class="k failure" /> {100 - k}% it goes wrong</small></div>;
}

// ---- changes and powers --------------------------------------------------------------------------------------------
const CHANGE: Record<string, string> = { supply: 'supply', insight: 'insight', influence: 'influence', bellmetal: 'bellmetal', wound: 'heart', heal: 'heart', strain: 'strain', death: 'dead', missing: 'missing', crew: 'crew', level: 'level', bond: 'bond', relic: 'relic', kit: 'kit', chord: 'chord', chords: 'chord', opinion: 'envoys', deed: 'envoys', friend: 'hand', power: 'escheat', raid: 'raid', story: 'story', echo: 'echo', mandate: 'mandate', wall: 'wall', hush: 'silent', card: 'card', rout: 'fallback', armour: 'hold', clash: 'raid', room: 'station', station: 'way', opening: 'opening', lasting: 'clock' };
export function Changes({ list, class: cls }: { list: Change[]; class?: string }) { return <ul class={cx('changes', cls)}>{list.map((c, i) => { const icon = CHANGE[c.kind] ?? c.kind; return <li key={i} class={c.tone} style={{ '--n': i } as CSSProperties}>{hasIcon(icon) ? <Icon name={icon} size={16} /> : <i class="bullet" />}<span>{c.text}</span></li>; })}</ul>; }
/** A power's sign: a round seal in its colour with its first letter. */
export function Crest({ id, size = 26, v }: { id: PowerId; size?: number; v?: number }) { return <span class="crest" style={{ '--c': POWERS[id].color, width: `${size}px`, height: `${size}px`, fontSize: `${size * 0.62}px` } as CSSProperties}><b>{POWERS[id].name.replace(/^The /, '')[0]}</b>{v !== undefined && v !== 0 && <i class={v > 0 ? 'good' : 'bad'}>{v > 0 ? '+' : '\u2212'}</i>}</span>; }

// ---- panels --------------------------------------------------------------------------------------------------------
/** A full panel over the picture, with a title and a way out. */
export function Sheet({ title, sub, onClose, children, class: cls, side }: { title: ComponentChildren; sub?: ComponentChildren; onClose: () => void; children: ComponentChildren; class?: string; side?: boolean }) {
  return <section class={cx('sheet', side && 'side', cls)} role="dialog" aria-label={typeof title === 'string' ? title : undefined}><header><div><h2>{title}</h2>{sub && <p>{sub}</p>}</div><Button kind="quiet" icon="close" hot="Escape" label="Close" onClick={onClose} /></header><div class="body">{children}</div></section>;
}
/** A number that runs to its new value instead of jumping. */
export function Count({ v }: { v: number }) {
  const [n, set] = useState(v), at = useRef(v), [way, turn] = useState('');
  useEffect(() => { const from = at.current; if (from === v) return; at.current = v; turn(v > from ? 'up' : 'down'); const t0 = performance.now(), ms = Math.min(700, 180 + Math.abs(v - from) * 40); let id = 0; const step = (t: number) => { const k = Math.min(1, (t - t0) / ms); set(Math.round(from + (v - from) * (1 - (1 - k) ** 3))); if (k < 1) id = requestAnimationFrame(step); else window.setTimeout(() => turn(''), 500); }; id = requestAnimationFrame(step); return () => cancelAnimationFrame(id); }, [v]);
  return <b class={cx('count', way)}>{n}</b>;
}

/** The width up to which everything is arranged for a phone. */
export const PHONE = '(max-width:760px)';
/** Does this hold for the window right now? Follows along when the window changes. */
export function useMedia(query: string): boolean {
  const [on, turn] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query), follow = (): void => turn(m.matches);
    m.addEventListener('change', follow); follow();
    return () => m.removeEventListener('change', follow);
  }, [query]);
  return on;
}
