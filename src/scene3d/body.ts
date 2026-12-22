import { clamp } from "@/tracking/geometry";
import { ELL, SHL, SHR, UPPER, WRL, type ArmPose, type Pt3 } from "@/tracking/types";

/**
 * The camera sees the arms well, but it does not see how the rest of the body helps. A real arm never moves alone:
 * the legs push, the hips turn, the back turns, the shoulder blade slides, and then the arm goes out.
 * This file adds that chain. The hips start first and the chest comes after, on springs, so the body has weight.
 */
export interface Body {
  /** Turn of the hips, the back and the chest. Radians. Plus: the right shoulder goes to the front. */
  hips: number; spine: number; chest: number;
  /** Bend to the front and to the side. Radians. */
  pitch: number; roll: number;
  /** The weight moves: to the side, to the front, and down. Meters. */
  x: number; z: number; drop: number;
  /** Each shoulder slides to the front and up. Meters. Left, right. */
  frontL: number; frontR: number; upL: number; upR: number;
  /** How far each heel is up. 0 to 1. */
  heelL: number; heelR: number;
  /** Each foot stays on the floor when the body moves, and then it takes a step: place to the front and height. Meters. */
  feet?: { L: [number, number]; R: [number, number] };
}
const KEYS = ["hips", "spine", "chest", "pitch", "roll", "x", "z", "drop", "frontL", "frontR", "upL", "upR", "heelL", "heelR"] as const;
type Key = (typeof KEYS)[number];
/** How fast each part follows (times per second), and how much it swings after the stop. 1 is no swing. */
const SPRING: Record<Key, [number, number]> = {
  hips: [5, 0.8], spine: [4.4, 0.7], chest: [4, 0.62], pitch: [3.4, 0.62], roll: [3.4, 0.65], x: [2.8, 0.75], z: [3.4, 0.7], drop: [3.2, 0.6],
  frontL: [6, 0.7], frontR: [6, 0.7], upL: [5, 0.75], upR: [5, 0.75], heelL: [4.5, 0.8], heelR: [4.5, 0.8],
};
const soft = (v: number) => { const k = clamp(v); return k * k * (3 - 2 * k); };

/** What one arm asks from the body. */
function pull(p: ArmPose, k: 0 | 1, push = 0) {
  const s = k ? -1 : 1, fist = p.pts[WRL + k], elbow = p.pts[ELL + k], shoulder = p.pts[SHL + k];
  const lifted = 1 - clamp((fist[1] - 0.7) / 0.5), front = soft((fist[2] - 0.72) / 0.85), over = clamp((0.1 - s * fist[0]) / 0.35) * lifted, back = clamp((0.42 - fist[2]) / 0.4) * lifted;
  return {
    /** How much the arm goes out, to the front or across the body. */
    out: clamp(Math.max(front + 0.7 * over, push * 0.95 * lifted)), back: back * (1 - push), over,
    /** 0: the upper arm hangs. 1: it points up. */
    up: clamp((0.8 - (elbow[1] - shoulder[1]) / UPPER) / 1.6), low: clamp((fist[1] - 0.05) / 0.45) * lifted,
  };
}
/** The body that belongs to a pose, without springs. `push` is the force of each fist now: a fast fist needs the legs and the hips. */
export function settled(p: ArmPose, push: readonly [number, number] = [0, 0]): Body {
  // Two fast hands together are a change of guard. They do not turn the body.
  const alone = Math.abs(push[0] - push[1]), l = pull(p, 0, push[0] > push[1] ? alone : 0), r = pull(p, 1, push[1] > push[0] ? alone : 0),
    // One fist lower than the other, with a bent arm: the body sinks to that side and loads the legs.
    load = clamp((Math.abs(p.pts[WRL][1] - p.pts[WRL + 1][1]) - 0.3) / 0.6) * (1 - clamp((Math.max(p.pts[WRL][1], p.pts[WRL + 1][1]) - 0.8) / 0.4)), loadSide = p.pts[WRL][1] > p.pts[WRL + 1][1] ? -1 : 1, seen = -Math.atan2(p.pts[SHL][2] - p.pts[SHR][2], p.pts[SHL][0] - p.pts[SHR][0]);
  // The rear hand turns the body more than the front hand. The camera sees a part of the turn too.
  const turn = clamp(0.8 * r.out - 0.58 * l.out - 0.22 * r.back + 0.22 * l.back + seen * 0.35, -0.95, 0.95), most = Math.max(l.out, r.out), low = Math.max(l.out * l.low, r.out * r.low), both = Math.min(l.up, r.up);
  return {
    hips: turn * 0.36, spine: turn * 0.26, chest: turn * 0.38, pitch: 0.13 * most + 0.34 * low - 0.05 * both, roll: (l.up - r.up) * 0.2 + (l.out - r.out) * 0.05 + load * loadSide * 0.17,
    x: 0.045 * (r.out - 0.6 * l.out) - load * loadSide * 0.03, z: 0.075 * most, drop: 0.03 * most + 0.075 * low + 0.06 * load,
    frontL: 0.06 * l.out - 0.035 * l.back, frontR: 0.06 * r.out - 0.035 * r.back, upL: 0.05 * soft(l.up) + 0.01 * l.out, upR: 0.05 * soft(r.up) + 0.01 * r.out,
    heelL: 0.8 * soft(l.over * 2 + push[0]) * l.out * (1 - r.out), heelR: soft(r.out * 1.1),
  };
}
/** Gives the body weight. The hips use a pose that is a little newer, so they lead and the arm follows. */
export class BodyMotion {
  readonly now: Body; private speed = Object.fromEntries(KEYS.map((k) => [k, 0])) as Record<Key, number>;
  private foot = { L: { at: 0, from: 0, t: 1 }, R: { at: 0, from: 0, t: 1 } };
  /** `front` is how far the whole fighter is in front of the start place. A foot that is too far away takes a step. Only one foot is in the air. */
  walk(front: number, dt: number) {
    const F = this.foot, go = front > (F.L.at + F.R.at) / 2 ? (["L", "R"] as const) : (["R", "L"] as const); // the foot on that side goes first
    for (const h of go) {
      const f = F[h], other = F[h === "L" ? "R" : "L"]; if (f.t >= 1 && other.t > 0.86 && Math.abs(front - f.at) > 0.07) { f.t = 0; f.from = f.at; }
      if (f.t < 1) { f.t = Math.min(1, f.t + dt / 170); f.at = f.from + (front - f.from) * soft(f.t); }
    }
    const show = (h: "L" | "R"): [number, number] => [clamp(F[h].at - front, -0.3, 0.3), F[h].t < 1 ? 0.045 * Math.sin(Math.PI * F[h].t) : 0]; this.now.feet = { L: show("L"), R: show("R") };
  }
  private old: ArmPose; private push: [number, number] = [0, 0];
  constructor(p: ArmPose) { this.now = settled(p); this.old = p; }
  /** The speed of each fist to the front, up or across the body. Coming back does not count. */
  private feel(p: ArmPose, dt: number) {
    for (const k of [0, 1] as const) {
      const a = this.old.pts[WRL + k], b = p.pts[WRL + k], s = k ? 1 : -1, v = Math.hypot(Math.max(0, b[2] - a[2]), Math.max(0, a[1] - b[1]) * 0.8, Math.max(0, s * (b[0] - a[0]))) / (dt / 1000);
      this.push[k] = Math.max(this.push[k] * Math.exp(-dt / 170), soft((v - 1.5) / 5.5));
    }
    this.old = p;
  }
  step(p: ArmPose, ahead: ArmPose, dt: number): Body {
    this.feel(p, dt); const late = settled(p, this.push), early = settled(ahead, this.push), n = Math.max(1, Math.ceil(dt / 6)), h = dt / n / 1000;
    for (const k of KEYS) {
      const goal = k === "hips" || k === "x" || k === "drop" || k.startsWith("heel") ? early[k] : k === "spine" || k === "z" ? (early[k] + late[k]) / 2 : late[k], w = SPRING[k][0] * 2 * Math.PI, z = SPRING[k][1];
      for (let i = 0; i < n; i++) { this.speed[k] += (w * w * (goal - this.now[k]) - 2 * z * w * this.speed[k]) * h; this.now[k] += this.speed[k] * h; }
    }
    return this.now;
  }
}
/** The shoulder comes to the front with the punch, so the fist goes farther than the arm alone. */
export function longer(p: ArmPose, b: Body, unit: number): ArmPose {
  const turn = b.hips + b.spine + b.chest, pts = p.pts.map((q) => [...q] as Pt3);
  for (const k of [0, 1] as const) pts[WRL + k][2] += Math.max(0, (k ? 1 : -1) * Math.sin(turn) * 0.5 + (k ? b.frontR : b.frontL) / unit) * pull(p, k).out;
  return { ...p, pts };
}
