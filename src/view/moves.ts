// The movements people can make: rotations for every bone, a number of times a second. Made by tools/art/people/moves.ts.
import * as THREE from 'three';
import { BONES } from './bones.ts';

export interface Move {
  name: string; seconds: number; frames: number;
  /** A loop goes round, `once` ends by itself, `hold` stays on its last frame. */ how: 'loop' | 'once' | 'hold';
  /** For walking: metres a second at normal pace. */ speed: number;
  /** Four numbers a bone a frame. */ q: Int16Array; /** The hips, moved from where they rest, in tenths of a millimetre. */ p: Int16Array;
}
const moves = new Map<string, Move>();
/** How every bone is turned in the rest pose, in the space of the figure. */
export const REST: THREE.Quaternion[] = [];
/** Height of the hips of the body the movements were made with. */
let hips = 0.92;
export const hipHeight = (): number => hips;

export async function loadMoves(blob: Blob): Promise<void> {
  const buf = await new Response(blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer(), pad = (n: number) => n + ((4 - (n % 4)) % 4);
  const len = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))) as { rest: number[][]; moves: Omit<Move, 'q' | 'p'>[] };
  REST.length = 0; for (const r of head.rest) REST.push(new THREE.Quaternion(r[3], r[4], r[5], r[6])); hips = head.rest[0][1];
  let at = 4 + pad(len);
  for (const m of head.moves) {
    const q = new Int16Array(buf, at, m.frames * BONES.length * 4), p = new Int16Array(buf, at + q.byteLength, m.frames * 3);
    at += pad(q.byteLength + p.byteLength); moves.set(m.name, { ...m, q, p });
  }
}
export function move(name: string): Move { const m = moves.get(name); if (!m) throw new Error(`no movement called "${name}"`); return m; }
export const hasMoves = (): boolean => moves.size > 0;
