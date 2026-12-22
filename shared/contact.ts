import type { Hand, PunchKind, Target } from "./protocol.js";

/**
 * Real 3D contact between a punch and a body. All numbers are in body units of the player who gets the punch:
 * the shoulders are 1 unit apart, x points to the player's own left, y points down, z points to the rival.
 */
export type V3 = readonly [number, number, number];
/** The parts of a pose that matter here: face, shoulders, elbows and fists (see PoseSchema), and how far the body moved. */
export interface Guard { pts: readonly V3[]; lean: readonly [number, number]; near?: number }
export interface Blow { hand: Hand; kind: PunchKind; target: Target; aim?: readonly [number, number]; near?: number }
export type Outcome = "head" | "body" | "block" | "miss";

export const CONTACT = {
  glove: 0.21,        // half the size of a boxing glove
  forearm: 0.13,
  /** The head must move this far, in the time between seeing the punch and the hit, to slip it. */
  slip: 0.36,
  /** The time that counts for a slip and for a block, around the moment of the hit. Milliseconds. */
  slipMs: 260, guardMs: 80,
  /** A hand guards the head only when it is up here. */
  handUp: -0.28,
  /** A body guard is something you do on purpose: both gloves in front of the belly, for this time. Elbows at the sides do not count. */
  belly: { side: 0.45, top: 0.27, bottom: 1.1, apart: 0.65 }, bellyMs: 150,
  /** A fist above this place, measured from the middle of the face, goes over the head. A fist below `belt` is too low. */
  overHead: -0.52, belt: 1.2,
  /** Both players together may be this far back before a punch is too short. A bent arm is shorter. */
  reach: { straight: -1, overhand: -0.9, hook: -0.65, uppercut: -0.65 },
} as const;

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Shortest distance between two lines with ends. */
export function gap(p: V3, q: V3, r: V3, s: V3): number {
  const u = sub(q, p), v = sub(s, r), w = sub(p, r), a = dot(u, u), b = dot(u, v), c = dot(v, v), d = dot(u, w), e = dot(v, w), det = a * c - b * b;
  let t = a > 1e-9 ? clamp01(det > 1e-9 ? (b * e - c * d) / det : 0) : 0, k = c > 1e-9 ? clamp01((b * t + e) / c) : 0;
  t = a > 1e-9 ? clamp01((b * k - d) / a) : 0; k = c > 1e-9 ? clamp01((b * t + e) / c) : 0;
  return Math.hypot(w[0] + u[0] * t - v[0] * k, w[1] + u[1] * t - v[1] * k, w[2] + u[2] * t - v[2] * k);
}
/** The way of the glove: from the rival to the skin of the target. */
export function path(blow: Blow, g: Guard): { from: V3; to: V3 } {
  // The rival looks at me, so the rival's right hand comes from my left side.
  const side = blow.hand === "R" ? 1 : -1, head = blow.target === "head", c: [number, number, number] = head ? [g.pts[0][0], g.pts[0][1], 0.1] : [g.pts[0][0] * 0.3 + side * 0.1, 0.72, 0.1];
  const r = head ? 0.24 : 0.3;
  // The glove goes to the height where the fist really went.
  if (blow.aim) c[1] = head ? c[1] + Math.min(0.2, Math.max(-0.2, blow.aim[1] - c[1])) : Math.min(1.05, Math.max(0.3, blow.aim[1]));
  if (blow.kind === "overhand") return { from: [c[0] + side * 0.6, c[1] - 0.85, 1.3], to: [c[0] + side * 0.1, c[1] - r * 0.6, c[2] + r * 0.8] };
  if (blow.kind === "hook") return { from: [c[0] + side * 1.3, c[1] + 0.05, c[2] + 0.75], to: [c[0] + side * r * 0.9, c[1], c[2] + r * 0.5] };
  if (blow.kind === "uppercut") return { from: [c[0] + side * 0.2, c[1] + 1.1, c[2] + 0.95], to: [c[0], c[1] + r, c[2] + r] };
  return { from: [c[0] + side * 0.4, c[1] + (head ? 0.15 : -0.35), 2.1], to: [c[0] + side * 0.05, c[1], c[2] + r] };
}
/** Both gloves together in front of the belly. */
export function bellyGuard(g: Guard): boolean {
  const l = g.pts[5], r = g.pts[6], B = CONTACT.belly, inside = (p: V3) => Math.abs(p[0]) < B.side && p[1] > B.top && p[1] < B.bottom;
  return inside(l) && inside(r) && Math.abs(l[0] - r[0]) < B.apart;
}
/** True when a glove or a forearm is in the way of the punch. */
export function covered(blow: Blow, g: Guard): boolean {
  const { from, to } = path(blow, g), [, , , el, er, fl, fr] = g.pts;
  if (blow.target === "body") return bellyGuard(g) && [fl, fr].some((fist) => gap(from, to, fist, fist) < CONTACT.glove * 2);
  return ([[fl, el], [fr, er]] as const).some(([fist, elbow]) => fist[1] < CONTACT.handUp && (gap(from, to, fist, fist) < CONTACT.glove * 1.8 || gap(from, to, fist, elbow) < CONTACT.glove + CONTACT.forearm * 0.6));
}
/** Remembers the last moments of a player, and decides what a punch does. */
export class Defence {
  private past: { at: number; g: Guard }[] = []; private stand: number | null = null; private seen = 0;
  add(g: Guard, at: number) {
    // The normal height of this player. It follows slowly, so a player who sits lower later is not "ducking" all the time.
    this.stand = this.stand === null ? g.lean[1] : this.stand + (g.lean[1] - this.stand) * (1 - Math.exp(-Math.max(0, at - this.seen) / 4000)); this.seen = at;
    this.past.push({ at, g }); while (this.past.length > 2 && at - this.past[0].at > 700) this.past.shift(); }
  /** `at` is the moment when the glove arrives. */
  judge(blow: Blow, at: number): Outcome {
    const last = this.past.at(-1); if (!last) return blow.target;
    if ((blow.near ?? 0) + (last.g.near ?? 0) < CONTACT.reach[blow.kind]) return "miss";
    if (blow.aim) { const down = last.g.lean[1] - (this.stand ?? 0); if (blow.target === "head" ? blow.aim[1] < last.g.pts[0][1] + down + CONTACT.overHead : blow.aim[1] > CONTACT.belt) return "miss"; }
    const before = [...this.past].reverse().find((p) => at - p.at >= CONTACT.slipMs) ?? this.past[0];
    if (blow.target === "head") {
      // Only a movement across the way of the punch helps. A hook comes from the side, so only a duck avoids it.
      const dx = last.g.lean[0] + last.g.pts[0][0] - before.g.lean[0] - before.g.pts[0][0], dy = last.g.lean[1] + last.g.pts[0][1] - before.g.lean[1] - before.g.pts[0][1];
      const away = blow.kind === "straight" || blow.kind === "overhand" ? Math.hypot(dx, dy) : blow.kind === "hook" ? Math.abs(dy) : Math.abs(dx);
      if (away > CONTACT.slip) return "miss";
    }
    if (blow.target === "body") return this.past.every((p) => at - p.at > CONTACT.bellyMs || covered(blow, p.g)) && covered(blow, last.g) ? "block" : "body";
    return this.past.some((p) => Math.abs(at - p.at) <= CONTACT.guardMs && covered(blow, p.g)) || covered(blow, last.g) ? "block" : blow.target;
  }
}
/** What the player's guard covers now: a straight punch from each side to the head and to the body. */
export const guardOf = (g: Guard) => {
  const safe = (target: Target) => covered({ hand: "L", kind: "straight", target }, g) && covered({ hand: "R", kind: "straight", target }, g);
  return { head: safe("head"), body: safe("body") };
};
