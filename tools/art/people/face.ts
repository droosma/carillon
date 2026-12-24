// Faces: small changes to the shape of the head, so that no two people look alike. Everything runs from -1 to 1, with 0 for the face as it came.
import type { Base, P } from './body.ts';

export interface Face {
  /** Wide or narrow head. */ wide?: number; /** Long or short from the eyes down. */ long?: number;
  jaw?: number; chin?: number; /** Chin forward. */ jut?: number; cheeks?: number; /** Hollow cheeks below the bone, or full ones. */ full?: number;
  /** Nose: how far it comes out, how wide, how long, a bump on the bridge. */ nose?: number; noseWide?: number; noseLong?: number; bridge?: number;
  brow?: number; /** Brows up or down. */ lift?: number; eyes?: number; /** Outer corners of the eyes up or down. */ tilt?: number; lips?: number; mouth?: number; ears?: number; neck?: number;
}
/** Where things are in the source heads, in metres. */
const MARKS: Record<Base, { eye: P; nose: P; mouth: P; chin: P; ear: P; brow: number; cheek: P }> = {
  male: { eye: [0.0315, 1.699, 0.068], nose: [0, 1.656, 0.112], mouth: [0, 1.626, 0.092], chin: [0, 1.588, 0.08], ear: [0.078, 1.688, -0.004], brow: 1.714, cheek: [0.05, 1.672, 0.06] },
  female: { eye: [0.031, 1.6565, 0.064], nose: [0, 1.616, 0.106], mouth: [0, 1.587, 0.088], chin: [0, 1.548, 0.076], ear: [0.074, 1.646, -0.006], brow: 1.673, cheek: [0.048, 1.632, 0.056] },
};
const { abs, exp, max, min } = Math, ease = (a: number, b: number, v: number) => { const t = max(0, min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** A function that moves every point of the source head a little. */
export function shaped(f: Face): (p: P, base: Base) => P {
  const { wide = 0, long = 0, jaw = 0, chin = 0, jut = 0, cheeks = 0, full = 0, nose = 0, noseWide = 0, noseLong = 0, bridge = 0, brow = 0, lift = 0, eyes = 0, tilt = 0, lips = 0, mouth = 0, ears = 0, neck = 0 } = f;
  return (p, base) => {
    const m = MARKS[base], [x0, y0, z0] = p; if (y0 < m.chin[1] - 0.14) return p; const s = x0 < 0 ? -1 : 1, ax = abs(x0); let x = ax, y = y0, z = z0;
    const near = (c: P, rx: number, ry: number, rz: number) => exp(-(((ax - c[0]) / rx) ** 2) - ((y0 - c[1]) / ry) ** 2 - ((z0 - c[2]) / rz) ** 2), head = ease(m.chin[1] - 0.05, m.chin[1] + 0.02, y0), low = head * (1 - ease(m.mouth[1] - 0.01, m.eye[1], y0)), ahead = ease(-0.01, 0.05, z0);
    x *= 1 + 0.06 * wide * head; y -= 0.011 * long * low; x *= 1 + 0.15 * jaw * low * (0.35 + 0.65 * ease(0.09, 0.03, z0) + 0.2); y -= 0.0065 * chin * near(m.chin, 0.03, 0.022, 0.05); z += 0.0075 * jut * near(m.chin, 0.032, 0.026, 0.06);
    const c = near(m.cheek, 0.024, 0.017, 0.045); x += 0.0045 * cheeks * c; z += 0.004 * cheeks * c; const h = near([m.cheek[0] - 0.002, m.mouth[1] + 0.006, 0.05], 0.022, 0.022, 0.045); x += 0.0055 * full * h; z += 0.0035 * full * h;
    const n = near(m.nose, 0.018, 0.02, 0.035); z += 0.0085 * nose * n; x *= 1 + 0.42 * noseWide * near([0.012, m.nose[1] - 0.004, m.nose[2] - 0.012], 0.014, 0.014, 0.022); y -= 0.0065 * noseLong * near([0, m.nose[1] - 0.004, m.nose[2]], 0.017, 0.014, 0.03); z += 0.005 * bridge * near([0, (m.nose[1] + m.eye[1]) / 2 + 0.006, m.nose[2] - 0.02], 0.009, 0.013, 0.03);
    z += 0.005 * brow * near([0.022, m.brow, m.eye[2] + 0.014], 0.026, 0.009, 0.03); y += 0.0045 * lift * near([0.03, m.brow + 0.004, m.eye[2] + 0.014], 0.03, 0.011, 0.035);
    const e = near(m.eye, 0.021, 0.014, 0.035); x += (ax - m.eye[0]) * 0.13 * eyes * e; y += (y0 - m.eye[1]) * 0.2 * eyes * e + 0.0045 * tilt * e * ((ax - m.eye[0]) / 0.02);
    const l = near(m.mouth, 0.026, 0.01, 0.03); z += 0.0042 * lips * l * ahead; y += (y0 - m.mouth[1]) * 0.32 * lips * l; x *= 1 + 0.15 * mouth * near(m.mouth, 0.034, 0.012, 0.035); const r = near(m.ear, 0.02, 0.034, 0.03); x += 0.005 * ears * r; y += (y0 - m.ear[1]) * 0.2 * ears * r;
    if (neck) { const k = ease(m.chin[1] - 0.13, m.chin[1] - 0.05, y0) * (1 - ease(m.chin[1] - 0.02, m.chin[1] + 0.02, y0)); x *= 1 + 0.1 * neck * k; } return [s * x, y, z];
  };
}
