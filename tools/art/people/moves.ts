// Turns the animation libraries (Quaternius, CC0) into one small file with only the movements the game uses.
//   node tools/art/people/moves.ts
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { BONES, PARENT } from '../../../src/view/bones.ts';
import { inv, mul, norm, restPose, Source, type P, type Q } from './gltf.ts';

/** Our name, theirs, and how to play it. `loop` goes round, `hold` stays on its last frame. */
const WANTED: [ours: string, library: 1 | 2, theirs: string, how: 'loop' | 'once' | 'hold'][] = [
  ['idle', 1, 'Idle_Loop', 'loop'], ['talk', 1, 'Idle_Talking_Loop', 'loop'], ['walk', 1, 'Walk_Loop', 'loop'], ['stroll', 1, 'Walk_Formal_Loop', 'loop'], ['jog', 1, 'Jog_Fwd_Loop', 'loop'], ['sprint', 1, 'Sprint_Loop', 'loop'],
  ['crouch', 1, 'Crouch_Idle_Loop', 'loop'], ['sneak', 1, 'Crouch_Fwd_Loop', 'loop'], ['fix', 1, 'Fixing_Kneeling', 'loop'], ['use', 1, 'Interact', 'once'], ['pick', 1, 'PickUp_Table', 'once'], ['push', 1, 'Push_Loop', 'loop'],
  ['die', 1, 'Death01', 'hold'], ['hit_chest', 1, 'Hit_Chest', 'once'], ['hit_head', 1, 'Hit_Head', 'once'], ['roll', 1, 'Roll', 'once'],
  ['aim', 1, 'Pistol_Idle_Loop', 'loop'], ['shoot', 1, 'Pistol_Shoot', 'once'], ['reload', 1, 'Pistol_Reload', 'once'], ['punch', 1, 'Punch_Cross', 'once'], ['swing', 1, 'Sword_Attack', 'once'],
  ['sit_down', 1, 'Sitting_Enter', 'hold'], ['sit', 1, 'Sitting_Idle_Loop', 'loop'], ['sit_talk', 1, 'Sitting_Talking_Loop', 'loop'], ['stand_up', 1, 'Sitting_Exit', 'once'],
  ['cast_in', 1, 'Spell_Simple_Enter', 'hold'], ['cast', 1, 'Spell_Simple_Idle_Loop', 'loop'], ['cast_go', 1, 'Spell_Simple_Shoot', 'once'],
  ['arms', 2, 'Idle_FoldArms_Loop', 'loop'], ['lantern', 2, 'Idle_Lantern_Loop', 'loop'], ['no', 2, 'Idle_No_Loop', 'loop'], ['yes', 2, 'Yes', 'once'], ['radio', 2, 'Idle_TalkingPhone_Loop', 'loop'], ['rail', 2, 'Idle_Rail_Loop', 'loop'], ['call', 2, 'Idle_Rail_Call', 'once'],
  ['get_up', 2, 'LayToIdle', 'once'], ['throw', 2, 'OverhandThrow', 'once'], ['carry', 2, 'Walk_Carry_Loop', 'loop'], ['knocked', 2, 'Hit_Knockback', 'once'], ['shield', 2, 'Idle_Shield_Loop', 'loop'], ['bash', 2, 'Shield_OneShot', 'once'],
  ['shuffle', 2, 'Zombie_Walk_Fwd_Loop', 'loop'], ['sway', 2, 'Zombie_Idle_Loop', 'loop'], ['claw', 2, 'Zombie_Scratch', 'once'], ['gather', 2, 'Farm_Harvest', 'once'], ['chop', 2, 'TreeChopping_Loop', 'loop'], ['open', 2, 'Chest_Open', 'once'],
];
const RATE = 24, dir = new URL('../source/moves/', import.meta.url).pathname, libs = { 1: new Source(`${dir}one.glb`), 2: new Source(`${dir}two.glb`) };

const slerp = (a: Q, b: Q, t: number): Q => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; return norm([0, 1, 2, 3].map(k => a[k] * (1 - t) + b[k] * s * t) as Q); };
/** The rest pose of both libraries is the same; every figure takes over its rotations, so that movements fit without changes. */
export function libraryRest(): { p: P; q: Q }[] { const r = restPose(libs[1]); return BONES.map(b => r.get(b)!); }

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const rest = libraryRest(), heads: object[] = [], parts: Buffer[] = []; let total = 0;
  for (const [ours, lib, theirs, how] of WANTED) {
    const src = libs[lib], a = src.doc.animations!.find(x => x.name === theirs);
    if (!a) throw new Error(`no movement called ${theirs}`);
    const tracks = new Map<string, { t: Float32Array; v: Float32Array; n: number }>(); let long = 0;
    for (const c of a.channels) { const s = a.samplers[c.sampler], t = src.read(s.input); long = Math.max(long, t[t.length - 1]); tracks.set(`${c.target.node}.${c.target.path}`, { t, v: src.read(s.output), n: c.target.path === 'rotation' ? 4 : 3 }); }
    const at = (node: number, path: string, time: number): number[] | undefined => {
      const k = tracks.get(`${node}.${path}`); if (!k) return undefined; let i = 0; while (i < k.t.length - 1 && k.t[i + 1] <= time) i++;
      const j = Math.min(i + 1, k.t.length - 1), f = j === i ? 0 : (time - k.t[i]) / (k.t[j] - k.t[i]), A = [...k.v.subarray(i * k.n, i * k.n + k.n)], B = [...k.v.subarray(j * k.n, j * k.n + k.n)];
      return k.n === 4 ? slerp(A as Q, B as Q, f) : A.map((v, q) => v + (B[q] - v) * f);
    };
    const frames = Math.max(2, Math.round(long * RATE) + 1), q16 = new Int16Array(frames * BONES.length * 4), p16 = new Int16Array(frames * 3), feet: P[][] = [[], []], last: Q[] = [];
    for (let f = 0; f < frames; f++) {
      const time = (f / (frames - 1)) * long, pose = restPose(src, (n, path) => at(n, path, time)), base = restPose(src);
      BONES.forEach((b, i) => {
        // through world space, in case the rest poses of the two libraries differ a little
        const fix = (n: string, k: number) => mul(inv(base.get(n)!.q), rest[k].q), me = mul(pose.get(b)!.q, fix(b, i)), up = PARENT[i] < 0 ? ([0, 0, 0, 1] as Q) : mul(pose.get(BONES[PARENT[i]])!.q, fix(BONES[PARENT[i]], PARENT[i]));
        let q = norm(mul(inv(up), me)); if (last[i] && q[0] * last[i][0] + q[1] * last[i][1] + q[2] * last[i][2] + q[3] * last[i][3] < 0) q = q.map(v => -v) as Q; last[i] = q; for (let k = 0; k < 4; k++) q16[(f * BONES.length + i) * 4 + k] = Math.round(q[k] * 32767);
      });
      const hip = pose.get('pelvis')!.p, was = base.get('pelvis')!.p; for (let k = 0; k < 3; k++) p16[f * 3 + k] = Math.round((hip[k] - was[k]) * 10000); // tenths of a millimetre, from the rest pose
      for (const [k, n] of ['ball_l', 'ball_r'].entries()) feet[k].push(pose.get(n)!.p);
    }
    // how fast the ground goes by under a foot that stands on it
    let speed = 0; if (how === 'loop' && /walk|stroll|jog|sprint|sneak|carry|push|shuffle/.test(ours)) { const v: number[] = []; for (const foot of feet) { const low = Math.min(...foot.map(p => p[1])); for (let f = 1; f < frames; f++) if (foot[f][1] < low + 0.03 && foot[f - 1][1] < low + 0.03) v.push(((foot[f - 1][2] - foot[f][2]) * (frames - 1)) / long); } v.sort((x, y) => x - y); speed = v[Math.floor(v.length * 0.5)] ?? 0; }
    heads.push({ name: ours, seconds: +long.toFixed(3), frames, how, speed: +speed.toFixed(3) }); const b = Buffer.concat([Buffer.from(q16.buffer), Buffer.from(p16.buffer)]); parts.push(b, Buffer.alloc((4 - (b.length % 4)) % 4)); total += b.length;
  }
  const head = Buffer.from(JSON.stringify({ rest: rest.map(r => [...r.p, ...r.q].map(v => +v.toFixed(5))), moves: heads })), lead = Buffer.alloc(4); lead.writeUInt32LE(head.length);
  mkdirSync('public/art', { recursive: true }); const zip = deflateRawSync(Buffer.concat([lead, head, Buffer.alloc((4 - (head.length % 4)) % 4), ...parts]), { level: 9 }); writeFileSync('public/art/moves.bin', zip);
  console.log(`${heads.length} movements, ${Math.round(total / 1024)} KB, ${Math.round(zip.length / 1024)} KB packed`); for (const h of heads as { name: string; seconds: number; speed: number }[]) if (h.speed) console.log(`  ${h.name}: ${h.speed} m/s, ${h.seconds}s`);
}
