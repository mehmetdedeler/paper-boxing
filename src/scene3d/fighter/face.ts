import type { Look } from "@shared/look";
import { FACE_VERTEX, FACE_WEIGHT, similarityAlign } from "./align";

const OVAL = new Set([10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]);
/** How much of the measured shape we use, the largest move of a point, and how far a face point pulls its neighbors. Meters. */
const STRENGTH = 0.92, MOST = 0.028, NEAR = 0.011, FAR = 0.05;
export interface FaceFit {
  /** The body points with the player's own face shape. */
  points: Float32Array;
  /** For each body point: place in the photo (0 to 1), and how much of the photo we show there. */
  photo: Float32Array;
}
/** Moves the 3D head to the shape of the player's face, and finds the place of each point in the photo. */
export function fitFace(base: Float32Array, face: NonNullable<Look["face"]>, neckY: number): FaceFit {
  const n = FACE_VERTEX.length, src = new Float64Array(n * 3), dst = new Float64Array(n * 3), w = Float64Array.from(FACE_WEIGHT);
  for (let i = 0; i < n; i++) {
    src[i * 3] = face.pts[i * 3] / 4096; src[i * 3 + 1] = -face.pts[i * 3 + 1] / 4096; src[i * 3 + 2] = -face.pts[i * 3 + 2] / 4096;
    for (let k = 0; k < 3; k++) dst[i * 3 + k] = base[FACE_VERTEX[i] * 3 + k];
  }
  const { s, R, t, apply } = similarityAlign(src, dst, w), want = apply(src), move = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) {
    const d = [0, 1, 2].map((k) => (want[i * 3 + k] - dst[i * 3 + k]) * STRENGTH * w[i]); d[2] *= 0.8; // depth is the least exact number
    const len = Math.hypot(...d), cut = len > MOST ? MOST / len : 1; for (let k = 0; k < 3; k++) move[i * 3 + k] = d[k] * cut;
  }
  const points = base.slice(), photo = new Float32Array((base.length / 3) * 3);
  for (let v = 0; v < base.length / 3; v++) {
    const x = base[v * 3], y = base[v * 3 + 1], z = base[v * 3 + 2]; if (y < neckY - 0.02 || Math.abs(x) > 0.14) continue;
    let sum = 0, mx = 0, my = 0, mz = 0, inside = 0, best = 1e9;
    for (let i = 0; i < n; i++) {
      const dx = x - dst[i * 3], dy = y - dst[i * 3 + 1], dz = z - dst[i * 3 + 2], q = dx * dx + dy * dy + dz * dz; if (q > FAR * FAR) continue;
      best = Math.min(best, q); const g = Math.exp(-q / (2 * NEAR * NEAR)) + 1e-9; sum += g; mx += move[i * 3] * g; my += move[i * 3 + 1] * g; mz += move[i * 3 + 2] * g; if (!OVAL.has(i)) inside += g;
    }
    if (!sum) continue;
    const k = 1 - Math.sqrt(best) / FAR, fall = k * k * (3 - 2 * k) / sum; points[v * 3] += mx * fall; points[v * 3 + 1] += my * fall; points[v * 3 + 2] += mz * fall;
    // From the 3D point back to the photo.
    const a = points[v * 3] - t[0], b = points[v * 3 + 1] - t[1], c = points[v * 3 + 2] - t[2];
    photo[v * 3] = (R[0] * a + R[3] * b + R[6] * c) / s; photo[v * 3 + 1] = -(R[1] * a + R[4] * b + R[7] * c) / s;
    const m = Math.min(1, Math.max(0, (inside / sum - 0.7) / 0.29)) * Math.min(1, Math.max(0, 1 - (Math.sqrt(best) - 0.008) / 0.012)); photo[v * 3 + 2] = m * m * (3 - 2 * m);
  }
  return { points, photo };
}
const linear = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
/** Middle skin color of the face in linear light, from quiet places: cheeks, forehead, nose and chin. */
export function skinColor(px: ImageData, pts: number[]): [number, number, number] {
  const all: number[][] = [];
  for (const i of [50, 280, 101, 330, 151, 9, 5, 199, 205, 425, 108, 337]) for (let a = -3; a <= 3; a += 2) for (let b = -3; b <= 3; b += 2) {
    const x = Math.round((pts[i * 3] / 4096) * px.width) + a, y = Math.round((pts[i * 3 + 1] / 4096) * px.height) + b, o = (y * px.width + x) * 4; if (x < 0 || y < 0 || x >= px.width || y >= px.height) continue;
    all.push([linear(px.data[o]), linear(px.data[o + 1]), linear(px.data[o + 2])]);
  }
  all.sort((p, q) => p[0] + p[1] + p[2] - q[0] - q[1] - q[2]); const mid = all.slice(Math.floor(all.length * 0.3), Math.ceil(all.length * 0.8));
  return [0, 1, 2].map((k) => mid.reduce((s, c) => s + c[k], 0) / Math.max(1, mid.length)) as [number, number, number];
}
