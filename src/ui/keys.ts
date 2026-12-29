// Every button that has a key says so itself (data-hot). A key presses the topmost visible button that carries it, and a button may carry more than one, with spaces between.
import { front } from '../core/game.ts';
import { sound } from '../audio/sound.ts';
import { shown } from '../core/adviser.ts';
import { shift } from './beat.ts';
import { battleKey, countsOnce } from './battle.tsx';
import { back, nextWorld, openPanel } from './map.tsx';
import { hideTip } from './parts.tsx';
import { explaining, game, playing, ui } from './session.ts';
import { skip, theatre } from './stage.ts';

const typing = (): boolean => { const a = document.activeElement; return a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement || a instanceof HTMLSelectElement; };
function press(hot: string): boolean { const all = [...document.querySelectorAll<HTMLElement>('[data-hot]')].filter(b => b.dataset.hot!.toLowerCase().split(' ').includes(hot.toLowerCase()) && b.offsetParent !== null); const b = all.at(-1); if (!b) return false; b.click(); return true; }
export function listen(): void {
  addEventListener('pointerdown', () => { sound.wake(); ui.hurried = ui.busy; if (ui.busy) skip(); }, true);
  // a button that was clicked with the mouse does not keep the focus, or the next Enter would press it again instead of what the screen offers
  addEventListener('click', e => {
    const b = (e.target as Element | null)?.closest('button');
    if (e.detail > 0 && b && b === document.activeElement && !b.matches('[data-roam]')) b.blur();
  });
  addEventListener('keydown', e => {
    sound.wake(); ui.hurried = false; if (e.ctrlKey || e.metaKey || e.altKey || typing()) return;
    const k = e.key === ' ' ? 'Space' : /^Digit\d$/.test(e.code) ? e.code.slice(5) : e.key, fight = playing() && ui.stage === 'game' ? game().field?.clash : undefined;
    if (e.repeat && fight?.battle && countsOnce(k)) { e.preventDefault(); return; }
    if (ui.busy) { if (skip()) e.preventDefault(); return; }
    // an explanation is answered first: no other key reaches past it, but Tab moves to its buttons and they answer for themselves
    if (explaining()) {
      if (k === 'Tab' || ((k === 'Enter' || k === 'Space') && document.activeElement?.closest('.meet'))) return;
      if (k === 'Enter' || k === 'Escape') press('Enter'); if (k === 'Enter' || k === 'Escape' || k === 'Space') e.preventDefault(); return;
    }
    if ((k === 'Enter' || (k === 'Space' && !document.activeElement?.matches('[data-roam]'))) && document.activeElement instanceof HTMLButtonElement && document.activeElement.matches(':focus-visible')) return;
    if (fight?.battle && !fight.over && battleKey(game(), k, e.shiftKey, press)) {
      // a button that keeps the focus would take the next Enter or Space for itself
      if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
      e.preventDefault(); return;
    }
    if (press(k === 'Backspace' ? 'Escape' : k)) { e.preventDefault(); return; } if (!playing() || ui.stage !== 'game') return; const map = !game().field && !front(game());
    if (k === 'Escape' || k === 'Backspace') { hideTip(); if (map) { if (ui.panel || ui.world >= 0) back(); else openPanel('menu'); } e.preventDefault(); return; }
    if (map && (k === '.' || k === ',') && shown(game(), 'clock')) { shift(k === '.' ? 1 : -1); e.preventDefault(); return; }
    if (!theatre?.film) return; const rig = theatre.place === 'map' ? theatre.rig : theatre.place === 'world' ? theatre.close : theatre.base, move: Record<string, [number, number]> = { ArrowLeft: [90, 0], ArrowRight: [-90, 0], ArrowUp: [0, 90], ArrowDown: [0, -90] };
    if (move[k]) { rig.pan(...move[k]); e.preventDefault(); } else if (k === '+' || k === '=') theatre.zoom(0.82); else if (k === '-' || k === '_') theatre.zoom(1.22); else if (k === '0' && theatre.place === 'map') theatre.toMap(0, 0, 7.6); else if (map && !ui.panel && !ui.land && k.toLowerCase() === 'n') nextWorld(e.shiftKey ? -1 : 1);
  });
}
