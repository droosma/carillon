// Choosing a hexagon: it comes whole into the part of the picture that the panel leaves free, and a picture that shows it already stays.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { CELLS } from '../src/core/hex.ts';
import { loadPack } from '../src/view/models.ts';
import { freeBox, freeOf } from '../src/ui/land.tsx';
import type { Box, Rig } from '../src/view/camera.ts';
import type { Ground } from '../src/view/landing.ts';
import { Theatre } from '../src/view/theatre.ts';

// the soft spot of light is painted on a canvas, which there is none of here
vi.mock('../src/view/glow.ts', () => ({ glow: () => new THREE.Texture() }));
beforeAll(async () => { for (const pack of ['gate', 'terrain']) await loadPack(new Blob([readFileSync(`public/art/${pack}.bin`)])); });

const ground: Ground = { home: false, biome: 'meadow', look: 7, silent: false, marks: [], sky: [], plots: CELLS.slice(0, 19).map(([q, r], i) => ({ q, r, look: 7 + i * 131, land: i ? 'open' : 'gate', seen: true, core: '' })) };
/** The two screens, with the panel at its largest as the style sheets put it, and the shift that makes room for it. */
const SCREENS = [
  { w: 1280, h: 720, bar: 52, panel: { left: 852, top: 62 }, shift: { x: -0.12, y: 0 }, dist: 9.6 },
  { w: 390, h: 844, bar: 130, panel: { left: 0, top: 456 }, shift: { x: 0, y: 0.14 }, dist: 13 },
];
function look(screen: (typeof SCREENS)[number]) {
  const t = new Theatre({ style: {}, clientWidth: screen.w, clientHeight: screen.h } as unknown as HTMLCanvasElement), free = freeBox(screen.w, screen.h, screen.bar, screen.panel);
  t.land.show(ground); t.size(); for (const r of [t.rig, t.close, t.base]) r.size(screen.w, screen.h); t.shift(screen.shift.x, screen.shift.y);
  const rig: Rig = t.close; rig.limits = { dist: [2, 13], pitch: [0.42, 1.25], reach: 2.8 };
  const home = () => rig.to({ x: 0, y: 0, z: 0.25, dist: screen.dist, yaw: 0, pitch: 0.84 }, true);
  home();
  return { t, rig, free, home };
}
const whole = (rig: Rig, screen: { w: number; h: number }, corners: THREE.Vector3[], free: Box): boolean => {
  const cam = rig.would(rig.goal);
  return corners.length === 6 && corners.every(c => { const p = c.clone().project(cam), x = ((p.x + 1) / 2) * screen.w, y = ((1 - p.y) / 2) * screen.h; return x >= free.left && x <= free.right && y >= free.top && y <= free.bottom; });
};

describe.each(SCREENS)('a chosen hexagon at $w by $h', screen => {
  it('stays where the player has moved the picture to, until something is chosen again', () => {
    const { t, rig, free, home } = look(screen), lower = { ...free, bottom: free.bottom - 40 }; home();
    t.toPlot(7, [], free, 'first'); t.toPlot(7, [], lower, 'first'); expect(whole(rig, screen, t.land.corners(7), lower)).toBe(true);
    rig.pan(260, 120); const stood = { ...rig.goal }; t.toPlot(7, [], free, 'first'); t.toPlot(7, [], lower, 'first'); expect(rig.goal).toEqual(stood);
    t.toPlot(7, [], lower, 'second'); expect(whole(rig, screen, t.land.corners(7), lower)).toBe(true);
    rig.pan(260, 120); t.toPlot(-1); t.toPlot(7, [], free, 'second'); expect(whole(rig, screen, t.land.corners(7), free)).toBe(true);
  });
  it('is whole in the picture and clear of the panel, whichever it is', () => {
    const { t, rig, free, home } = look(screen);
    for (let i = 0; i < 19; i++) { home(); t.toPlot(i, [], free); expect(whole(rig, screen, t.land.corners(i), free), `hexagon ${i}`).toBe(true); }
  });
  it('leaves the picture where it is when it is in sight already', () => {
    const { t, rig, free, home } = look(screen);
    for (let i = 0; i < 19; i++) { home(); t.toPlot(i, [], free); const stood = { ...rig.goal }; t.toPlot(i, [], free); expect(rig.goal).toEqual(stood); }
    home(); const stood = { ...rig.goal }; t.toPlot(0, [], free); expect(rig.goal).toEqual(stood);
  });
  it('brings the lit hexagons into the picture with it, and never fewer than were there', () => {
    const { t, rig, free, home } = look(screen), count = (list: number[]) => list.filter(k => whole(rig, screen, t.land.corners(k), free)).length;
    const lit = [1, 3, 5, 8, 12, 16];
    for (let i = 0; i < 19; i++) {
      const rest = lit.filter(k => k !== i);
      home(); t.toPlot(i, [], free); const alone = count(rest);
      home(); t.toPlot(i, rest, free); expect(whole(rig, screen, t.land.corners(i), free)).toBe(true); expect(count(rest)).toBeGreaterThanOrEqual(alone);
      const stood = { ...rig.goal }; t.toPlot(i, rest, free); expect(rig.goal).toEqual(stood);
    }
    home(); t.toPlot(0, [1, 2, 3, 4, 5, 6], free); expect(count([0, 1, 2, 3, 4, 5, 6])).toBe(7);
  });
});

describe('the search for a view when not everything fits', () => {
  it.each(SCREENS)('stays small at $w by $h', screen => {
    const { t, rig, free } = look(screen), would = vi.spyOn(rig, 'would');
    t.toPlot(1, Array.from({ length: 18 }, (_, k) => k + 1), free);
    expect(would.mock.calls.length).toBeLessThan(1500);
  });
});

describe('the free part of the screen', () => {
  it('is nothing for a panel that is hidden or gone, which changes its size as well', () => {
    const rect = (left: number, top: number, bottom = 0) => ({ getBoundingClientRect: () => ({ left, top, bottom }) }), page = { querySelector: () => rect(0, 0, 52) };
    vi.stubGlobal('innerWidth', 1280); vi.stubGlobal('innerHeight', 720); const panel = { offsetParent: rect(0, 0), offsetLeft: 852, offsetTop: 62, closest: () => page };
    expect(freeOf(panel as unknown as HTMLElement)).toEqual(freeBox(1280, 720, 52, { left: 852, top: 62 }));
    expect(freeOf({ ...panel, offsetParent: null } as unknown as HTMLElement)).toBeNull(); expect(freeOf({ ...panel, closest: () => null } as unknown as HTMLElement)).toBeNull(); vi.unstubAllGlobals();
  });
  it('is left of a panel at the side, and above one at the bottom', () => {
    expect(freeBox(1280, 720, 52, { left: 852, top: 62 })).toEqual({ left: 8, top: 60, right: 844, bottom: 712 });
    expect(freeBox(390, 844, 130, { left: 0, top: 456 })).toEqual({ left: 8, top: 138, right: 382, bottom: 448 });
  });
});
