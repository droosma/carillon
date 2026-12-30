// A camera that glides. The player pushes a goal around; the camera follows it with a soft spring.
import * as THREE from 'three';

export interface Aim { x: number; y: number; z: number; dist: number; yaw: number; pitch: number }
export interface Limits { dist: [number, number]; pitch: [number, number]; reach: number }
export interface Box { left: number; top: number; right: number; bottom: number }
export class Rig {
  readonly cam: THREE.PerspectiveCamera; readonly now: Aim; readonly goal: Aim; limits: Limits; /** Bigger is quicker. */ haste = 5;
  /** Shift the picture sideways and up, as a share of the screen, to make room for panels. */ readonly shift = { x: 0, y: 0 }; private readonly eased = { x: 0, y: 0 }; private w = 1; private h = 1; private readonly at = new THREE.Vector3(); private ghost: THREE.PerspectiveCamera | null = null;
  private readonly lens: number;
  constructor(aim: Aim, limits: Limits, fov = 32) { this.lens = fov; this.now = { ...aim }; this.goal = { ...aim }; this.limits = limits; this.cam = new THREE.PerspectiveCamera(fov, 1, 0.03, 200); }
  /** On a narrow screen the lens gets wider, so that the same things stay in the picture. */
  size(w: number, h: number): void { this.w = w; this.h = h; const a = w / h, half = Math.tan((this.lens * Math.PI) / 360) * Math.max(1, 1.25 / a) ** 0.72; this.cam.fov = Math.min(74, (Math.atan(half) * 360) / Math.PI); this.cam.aspect = a; this.cam.updateProjectionMatrix(); }
  /** Go there. `now` skips the glide. */
  to(a: Partial<Aim>, now = false): void { Object.assign(this.goal, a); this.fence(); if (now) Object.assign(this.now, this.goal); }
  private fence(): void { const g = this.goal, l = this.limits, d = Math.hypot(g.x, g.z); g.dist = Math.max(l.dist[0], Math.min(l.dist[1], g.dist)); g.pitch = Math.max(l.pitch[0], Math.min(l.pitch[1], g.pitch)); if (d > l.reach) { g.x *= l.reach / d; g.z *= l.reach / d; } }
  /** Drag the ground under the finger, in pixels. */
  pan(dx: number, dy: number): void { const k = (this.now.dist * 2 * Math.tan((this.cam.fov * Math.PI) / 360)) / this.h, c = Math.cos(this.goal.yaw), s = Math.sin(this.goal.yaw), v = dy / Math.max(0.4, Math.sin(this.goal.pitch)); this.goal.x -= (dx * c + v * s) * k; this.goal.z -= (v * c - dx * s) * k; this.fence(); }
  turn(dx: number, dy: number): void { this.goal.yaw -= dx * 0.005; this.goal.pitch += dy * 0.004; this.fence(); }
  zoom(f: number): void { this.goal.dist *= f; this.fence(); }
  tick(dt: number): void {
    const k = 1 - Math.exp(-dt * this.haste), slow = 1 - Math.exp(-dt * this.haste * 0.7), n = this.now, g = this.goal; n.x += (g.x - n.x) * k; n.y += (g.y - n.y) * k; n.z += (g.z - n.z) * k; n.dist += (g.dist - n.dist) * slow; n.yaw += (g.yaw - n.yaw) * k; n.pitch += (g.pitch - n.pitch) * k;
    this.eased.x += (this.shift.x - this.eased.x) * k; this.eased.y += (this.shift.y - this.eased.y) * k; this.stand(this.cam, n, this.eased);
  }
  private stand(c: THREE.PerspectiveCamera, n: Aim, shift: { x: number; y: number }): void {
    c.setViewOffset(this.w, this.h, -shift.x * this.w, shift.y * this.h, this.w, this.h);
    c.position.set(n.x + Math.sin(n.yaw) * Math.cos(n.pitch) * n.dist, n.y + Math.sin(n.pitch) * n.dist, n.z + Math.cos(n.yaw) * Math.cos(n.pitch) * n.dist); c.lookAt(this.at.set(n.x, n.y, n.z)); c.updateMatrixWorld();
  }
  /** The picture as it will be once the camera has arrived there. Good until the next question. */
  would(a: Aim): THREE.PerspectiveCamera { const c = (this.ghost ??= this.cam.clone()); c.copy(this.cam); this.stand(c, a, this.shift); return c; }
  /**
   * Where to go so that all of `must` is inside the box, in pixels, and as many of `also` with it as can be. The shortest way there, and from
   * further off only when that shows more. Null when there is nowhere better than where it is going already.
   */
  bring(must: THREE.Vector3[], also: THREE.Vector3[][], box: Box): { x: number; z: number; dist: number } | null {
    const from = this.goal, [, far] = this.limits.dist, { reach } = this.limits, p = new THREE.Vector3(), coarse = 0.4, fine = 0.1;
    const away = (x: number, z: number): number => Math.hypot(x - from.x, z - from.z);
    const around = (cx: number, cz: number, step: number, n: number): [number, number][] => {
      const ways: [number, number][] = [];
      for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) if (Math.hypot(cx + i * step, cz + j * step) <= reach) ways.push([cx + i * step, cz + j * step]);
      return ways.sort((a, b) => away(...a) - away(...b));
    };
    const shows = (x: number, z: number, dist: number): number => {
      const cam = this.would({ ...from, x, z, dist });
      const inside = (at: THREE.Vector3): boolean => {
        p.copy(at).project(cam);
        const px = ((p.x + 1) / 2) * this.w, py = ((1 - p.y) / 2) * this.h;
        return p.z < 1 && px >= box.left && px <= box.right && py >= box.top && py <= box.bottom;
      };
      return must.every(inside) ? also.filter(h => h.every(inside)).length : -1;
    };
    let best: { x: number; z: number; dist: number } | null = null, most = -1;
    const sweep = (step: number): void => {
      const ways = around(from.x, from.z, step, Math.ceil((2 * reach) / step));
      for (let dist = from.dist; most < also.length; dist = Math.min(far, dist + 0.6)) {
        for (const [x, z] of ways) {
          const count = shows(x, z, dist);
          if (count > most) { most = count; best = { x, z, dist }; }
          if (most === also.length) break;
        }
        if (dist >= far) break;
      }
    };
    sweep(coarse);
    const rough = best as { x: number; z: number; dist: number } | null;
    if (!rough) sweep(fine);
    else for (const [x, z] of around(rough.x, rough.z, fine, coarse / fine - 1)) {
      const count = shows(x, z, rough.dist);
      if (count > most || (count === most && away(x, z) < away(best!.x, best!.z))) { most = count; best = { x, z, dist: rough.dist }; }
    }
    const to = best as { x: number; z: number; dist: number } | null;
    return to && (to.x !== from.x || to.z !== from.z || to.dist !== from.dist) ? to : null;
  }
  /** How far the camera still is from where it is going, 0 when it has arrived. */
  get away(): number { const n = this.now, g = this.goal; return Math.abs(n.x - g.x) + Math.abs(n.y - g.y) + Math.abs(n.z - g.z) + Math.abs(n.dist - g.dist) * 0.5 + Math.abs(n.yaw - g.yaw) + Math.abs(n.pitch - g.pitch); }
}
