// Portraits and little planets, made one at a time between two frames, so that nothing stutters. Until one is ready the screen shows an icon.
import type { Crew } from '../core/types.ts';
import { redraw } from './session.ts';
import { theatre } from './stage.ts';

const done = new Map<string, string>(), queue: { key: string; make: () => string }[] = []; let busy = false;
function work(): void { const job = queue.shift(); if (!job) { busy = false; return; } if (theatre.portraits) { try { done.set(job.key, job.make()); } catch (e) { console.warn('No picture', job.key, e); done.set(job.key, ''); } redraw(); } else queue.unshift(job); setTimeout(() => requestAnimationFrame(work), theatre.portraits ? 0 : 200); }
function want(key: string, make: () => string): string { const had = done.get(key); if (had !== undefined) return had; if (!queue.some(q => q.key === key)) { queue.push({ key, make }); if (!busy) { busy = true; requestAnimationFrame(work); } } return ''; }
export const crewPicture = (c: Pick<Crew, 'id' | 'role' | 'look'>): string => want(`c:${c.id}:${c.role}`, () => theatre.portraits.of(c));
export const facePicture = (id: string): string => want(`f:${id}`, () => theatre.portraits.face(id));
export const globePicture = (model: string, seed = 1): string => want(`g:${model}:${seed}`, () => theatre.portraits.globe(model, seed));
