import { clamp, lerp } from "./geometry";
import type { P3, RawFrame } from "./types";

type V = [number, number, number];
const S = 0.18, L1 = 0.28, L2 = 0.35, HAND = 0.085; // shoulder, upper arm, elbow to fist, wrist to fist
const GUARD: V = [0.12, 0.0, -0.24], BLOCK: V = [0.05, -0.2, -0.22], LOW: V = [0.06, 0.2, -0.24], DOWN: V = [0.23, 0.58, -0.06];
export type SimMove = "straight" | "body" | "hook" | "uppercut" | "overhand";
/** No two real punches are the same. These numbers change one punch. All are optional. */
export interface Shape {
  /** End height below the shoulders, in shoulder widths. -0.55 is the face, 0.7 is the belly. */
  aim?: number;
  /** End place to the side, and how far the arm goes out: 0.7 is short, 1 is long. */
  side?: number; long?: number;
  /** How wide the way of a hook or an overhand is, and how far the hand goes down before an uppercut. 1 is normal. */
  wide?: number;
  /** Turn of the shoulders. Radians. */
  twist?: number;
}
const any = (a: number, b: number) => a + Math.random() * (b - a);
/** A natural punch: each one is a little different in height, side, length, way and turn. */
export function natural(move: SimMove, low = move === "body"): Shape {
  const up = Math.random() < 0.25; // sometimes to the forehead, mostly to the chin and nose
  const aim = low ? (move === "uppercut" ? any(0.3, 0.42) : any(0.42, 0.95)) : move === "uppercut" ? any(-0.62, -0.38) : up ? any(-0.75, -0.6) : any(-0.6, -0.22);
  return { aim, side: any(-0.15, 0.18), long: any(0.92, 1.02), wide: any(0.8, 1.25), twist: any(0.15, 0.55) };
}
interface Strike { hand: 0 | 1; move: SimMove; t: number; out: number; hold: number; back: number; way: V[]; twist: number }
const UNIT = 0.36, NORMAL: Record<SimMove, number> = { straight: -0.28, body: 0.39, hook: -0.28, uppercut: -0.44, overhand: -0.42 };
/** The places that the fist goes through. The last one is the hit. */
function wayOf(move: SimMove, o: Shape): V[] {
  const y = (o.aim ?? NORMAL[move]) * UNIT, w = o.wide ?? 1, x = (o.side ?? 0) * UNIT, far = o.long ?? 1;
  if (move === "hook") return [[0.12 + 0.22 * w, y * 0.6, -0.24], [-0.02 + x, y, -0.3 * far]];
  if (move === "uppercut") return [[0.12, Math.max(0.2, y + 0.16) * (0.6 + 0.4 * w), -0.22], [0.03 + x, y, -0.34 * far]];
  if (move === "overhand") return [[0.18 + 0.06 * w, -0.3, -0.2], [0.02 + x, y, -0.54 * far]];
  return [[0.06 + x, y, (move === "body" ? -0.56 : -0.6) * far]];
}

/** Makes the same points as a real camera. Keyboard mode, practice mode and tests use it. */
export class SimBoxer {
  blocking = false; low = false; sway = 0; duck = 0;
  /** How far the body is in front of its start place. Meters. The body needs a short time to get there. */
  near = 0; private nearK = 0;
  camera: CameraPlace = { up: 0, tilt: 0, away: AWAY };
  /** Arms that hang at the sides: left, right. */
  down: [boolean, boolean] = [false, false]; private downK = [0, 0];
  private strikes: (Strike | null)[] = [null, null]; private blockK = 0; private lowK = 0; private last = 0;

  punch(hand: "L" | "R", outMs = 110, move: SimMove = "straight", shape: Shape = {}) {
    const k = hand === "L" ? 0 : 1, way = wayOf(move, shape);
    if (!this.strikes[k]) this.strikes[k] = { hand: k, move, way, twist: shape.twist ?? 0, t: 0, out: outMs * way.length, hold: 60, back: 190 };
  }
  frame(now: number): RawFrame {
    const dt = this.last ? Math.min(100, now - this.last) : 16; this.last = now;
    this.blockK = lerp(this.blockK, this.blocking ? 1 : 0, 1 - Math.exp(-dt / 45));
    this.lowK = lerp(this.lowK, this.low ? 1 : 0, 1 - Math.exp(-dt / 45)); this.nearK = lerp(this.nearK, this.near, 1 - Math.exp(-dt / 130));
    const world: P3[] = Array.from({ length: 7 }, () => ({ x: 0, y: 0, z: 0, v: 1 }));
    const bob = Math.sin(now / 420) * 0.008, ends = [0, 0], fists: V[] = []; let twist = 0;
    world[0] = { x: 0, y: -0.27 + bob, z: -0.1, v: 1 };
    ([0, 1] as const).forEach((k) => {
      this.downK[k] = lerp(this.downK[k], this.down[k] ? 1 : 0, 1 - Math.exp(-dt / (this.down[k] ? 160 : 45)));
      const rest = GUARD.map((g, i) => lerp(lerp(lerp(g, DOWN[i], this.downK[k]), BLOCK[i], this.blockK), LOW[i], this.lowK)) as V;
      let e = 0, q: V = rest; const st = this.strikes[k];
      if (st) {
        st.t += dt;
        if (st.t < st.out) e = 1 - (1 - st.t / st.out) ** 2;
        else if (st.t < st.out + st.hold) e = 1;
        else if (st.t < st.out + st.hold + st.back) e = 1 - (st.t - st.out - st.hold) / st.back;
        else this.strikes[k] = null;
        const goal = st.way.at(-1)!;
        if (st.way.length > 1 && st.t < st.out) { const u = (st.t / st.out) * 2, first = u < 1, a = first ? rest : st.way[0], b = first ? st.way[0] : goal; q = [0, 1, 2].map((i) => lerp(a[i], b[i], first ? u : u - 1)) as V; }
        else q = [0, 1, 2].map((i) => lerp(rest[i], goal[i], e)) as V;
        twist += (k ? 1 : -1) * st.twist * e;
      }
      ends[k] = e; fists.push(q);
    });
    ([0, 1] as const).forEach((k) => {
      const side = k === 0 ? 1 : -1, q = fists[k], st = this.strikes[k]; // the left arm has positive x, because the picture is not mirrored
      const sh: V = [side * S * Math.cos(twist), 0, side * S * Math.sin(twist)]; // a right punch brings the right shoulder nearer to the camera
      let w: V = [side * q[0], q[1] + bob, q[2]];
      const d = Math.hypot(w[0] - sh[0], w[1] - sh[1], w[2] - sh[2]); if (st && d > L1 + L2) w = w.map((v, i) => sh[i] + ((v - sh[i]) * (L1 + L2)) / d) as V;
      const el = elbow(sh, w, side, st?.move === "hook" ? 0.15 : st?.move === "overhand" ? 0.3 : 1, st ? 0 : this.downK[k]);
      world[1 + k] = pt(sh); world[3 + k] = pt(el); world[5 + k] = pt(w.map((v, i) => lerp(v, el[i], HAND / L2)) as V);
    });
    return see({ at: now, image: [], world, hands: [], aspect: ASPECT }, this.sway, this.duck, this.nearK, this.camera);
  }
}
/** Where the webcam is: above the shoulders in meters, looking down in radians, and how far away. */
export interface CameraPlace { up: number; tilt: number; away: number }
const ASPECT = 4 / 3, LENS = 0.95, AWAY = 1.2;
/** Fills in what a camera and the hand model would see for the seven body points. */
export function see(f: RawFrame, sway = 0, duck = 0, near = 0, cam: CameraPlace = { up: 0, tilt: 0, away: AWAY }): RawFrame {
  const cos = Math.cos(cam.tilt), sin = Math.sin(cam.tilt);
  const deep = (y: number, z: number) => Math.max(0.12, (cam.away + z - near) * cos + (y + duck * 0.14 + cam.up) * sin);
  const zoom = (z: number, y = 0) => LENS / deep(y, z); // things near the camera look bigger
  const spot = (x: number, y: number, z: number): P3 => { const k = zoom(z, y), h = (y + duck * 0.14 + cam.up) * cos - (cam.away + z - near) * sin; return { x: (0.5 * ASPECT + (x + sway * 0.1) * k) / ASPECT, y: 0.5 + h * k, z, v: 1 }; };
  const w = f.world, at = (i: number, dx = 0, dy = 0, dz = 0) => spot(w[i].x + dx, w[i].y + dy, w[i].z + dz);
  /** The middle of the fist, in line with the lower arm. */
  const fist = (i: 5 | 6, dx = 0) => { const a = w[i], b = w[i - 2], n = HAND / (L2 - HAND); return spot(a.x + (a.x - b.x) * n + dx, a.y + (a.y - b.y) * n, a.z + (a.z - b.z) * n); };
  f.image = [...w.slice(0, 7).map((_, i) => at(i)), at(0, 0.08, 0, 0.08), at(0, -0.08, 0, 0.08), spot(0.12, 0.5, 0), spot(-0.12, 0.5, 0), fist(5, 0.03), fist(6, -0.03), fist(5, -0.03), fist(6, 0.03)];
  f.hands = ([5, 6] as const).map((i) => { const p = fist(i); return { x: p.x, y: p.y, size: 0.14 * zoom(w[i].z, w[i].y), turn: 0, label: i === 5 ? "L" as const : "R" as const, score: 1, pts: [] }; });
  return f;
}
const pt = (a: V): P3 => ({ x: a[0], y: a[1], z: a[2], v: 1 });
function elbow(s: V, w: V, side: number, down = 1, hang = 0): V {
  const d: V = [w[0] - s[0], w[1] - s[1], w[2] - s[2]];
  const len = clamp(Math.hypot(...d), 0.05, L1 + L2 - 0.002), n = d.map((c) => c / Math.hypot(...d)) as V;
  const a = (L1 * L1 - L2 * L2 + len * len) / (2 * len), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const pole: V = [side * (down < 1 ? 1 : lerp(0.45, 0.25, hang)), lerp(down, 0.2, hang), lerp(0.1, 1, hang)], dot = pole[0] * n[0] + pole[1] * n[1] + pole[2] * n[2];
  const q = pole.map((c, i) => c - dot * n[i]) as V, ql = Math.hypot(...q) || 1;
  return [0, 1, 2].map((i) => s[i] + n[i] * a + (q[i] / ql) * h) as V;
}
