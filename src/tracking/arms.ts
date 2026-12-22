import type { PunchKind, Target } from "@shared/protocol";
import { TUNING, type Tuning } from "@/game/config";
import { clamp, elbowAngle, lerp } from "./geometry";
import { OneEuro } from "./oneEuro";
import { EARL, EARR, ELL, ELR, FORE, INDEXL, INDEXR, NOSE, PINKYL, PINKYR, SHL, SHR, UPPER, WRL, WRR, type ArmPose, type Calibration, type HandSeen, type Pt, type Pt3, type RawFrame, type RestArm } from "./types";

export type Arm = "L" | "R";
/** A punch of a player, with the hand order and the energy. */
export interface Thrown extends PunchEvent { rear: boolean; tired: boolean }
export interface PunchEvent { hand: Arm; power: number; kind: PunchKind; target: Target; aim?: [number, number]; near: number }
/**
 * Puts the elbow where a real arm allows it. The fist and the shoulder are known, so the elbow is on a circle.
 * We take the place on that circle that is nearest to the elbow that the camera sees.
 */
export function solveElbow(s: Pt3, fist: Pt3, seen: Pt3): { elbow: Pt3; fist: Pt3 } {
  const sub = (a: Pt3, b: Pt3): Pt3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: Pt3, b: Pt3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const add = (a: Pt3, b: Pt3, k: number): Pt3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const d = sub(fist, s), len = Math.hypot(...d) || 1e-6, n: Pt3 = [d[0] / len, d[1] / len, d[2] / len];
  const real = clamp(len, Math.abs(FORE - UPPER) + 0.12, UPPER + FORE - 0.01), along = (UPPER ** 2 - FORE ** 2 + real ** 2) / (2 * real), out = Math.sqrt(Math.max(0, UPPER ** 2 - along ** 2));
  let h = sub(seen, s); h = add(h, n, -dot(h, n));
  if (Math.hypot(...h) < 0.05) { const down: Pt3 = [s[0] * 0.4, 1, 0]; h = add(down, n, -dot(down, n)); }
  return { elbow: add(add(s, n, along), h, out / (Math.hypot(...h) || 1)), fist: add(s, n, real) };
}
export interface ArmDebug { speed: number; angle: number; grow: number; face: number; hand: boolean; armed: boolean }

/** Without a hand from the hand model, the body model must be more sure. It guesses when the hands are out of the picture. */
const VISIBLE = 0.5, SURE = 0.65, HOLD_MS = 200;
/** Normal shoulder width and how far the fists are in front of the shoulders in a guard and in a full punch. Meters. */
const SHOULDER = 0.36, GUARD_FORWARD = 0.22, FULL_FORWARD = 0.52;
/** A normal webcam: focal length in picture heights. */
const LENS = 0.95;
/** Half the width and half the height of the face, plus a part of the glove. Body units. */
const FACE_W = 0.38, FACE_H = 0.4;
const LIMITS: Record<keyof RestArm, [number, number]> = { angle: [35, 105], drop: [0.55, 1.2], palm: [0.25, 0.75], face: [0.9, 2.2] };
const DEFAULT_PALM = 0.44;
/** A punch below this height goes to the body. The shoulders are at 0. */
const LOW = 0.22;
/** How much of the camera's perspective we take away. All of it feels wrong, because players look at the camera picture. */
const PERSPECTIVE = 0.8;
export const GUARD: Pt3[] = [[0, -0.57, 0.1], [0.5, 0, 0], [-0.5, 0, 0], [0.7, 0.7, 0.2], [-0.7, 0.7, 0.2], [0.4, -0.15, 0.7], [-0.4, -0.15, 0.7]];
/** The start position: both arms hang at the sides. */
export const HANDS_DOWN: Pt3[] = [GUARD[0], GUARD[1], GUARD[2], [0.6, 0.77, 0.02], [-0.6, 0.77, 0.02], [0.64, 1.6, 0.15], [-0.64, 1.6, 0.15]];
/** A fist below this height hangs down. */
const HANG = 0.75;
const IDX = { L: { s: SHL, e: ELL, w: WRL, pinky: PINKYL, index: INDEXL, k: 0 }, R: { s: SHR, e: ELR, w: WRR, pinky: PINKYR, index: INDEXR, k: 1 } } as const;
const ARMS: Arm[] = ["L", "R"];
const med = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

/** Middle of the fist from the body model. Picture units: heights. */
function bodyFist(f: RawFrame, h: Arm): Pt {
  const { w, pinky, index } = IDX[h], p = f.image, a = f.aspect;
  return [lerp(p[w].x, (p[pinky].x + p[index].x) / 2, 0.6) * a, lerp(p[w].y, (p[pinky].y + p[index].y) / 2, 0.6)];
}
const shoulders = (f: RawFrame) => {
  const l = f.image[SHL], r = f.image[SHR], a = f.aspect;
  return { cx: ((l.x + r.x) / 2) * a, cy: (l.y + r.y) / 2, width: Math.hypot((l.x - r.x) * a, l.y - r.y), tilt: clamp(Math.atan2(l.y - r.y, (l.x - r.x) * a), -1.2, 1.2) };
};
/** Gives each seen hand to the correct arm. The place counts more than the left or right label of the model. */
export function matchHands(f: RawFrame, at: Record<Arm, Pt>, scale: number): Record<Arm, HandSeen | null> {
  const cost = (q: HandSeen, h: Arm) => Math.hypot(q.x * f.aspect - at[h][0], q.y - at[h][1]) / scale + (q.label === h ? 0 : 0.35 * q.score);
  const [a, b] = f.hands; let out: Record<Arm, HandSeen | null> = { L: null, R: null };
  if (a && b) out = cost(a, "L") + cost(b, "R") <= cost(a, "R") + cost(b, "L") ? { L: a, R: b } : { L: b, R: a };
  else if (a) out[cost(a, "L") <= cost(a, "R") ? "L" : "R"] = a;
  for (const h of ARMS) if (out[h] && cost(out[h]!, h) > 1.3) out[h] = null;
  return out;
}
/** How far a point is below its shoulder, measured along the body. So a body that leans does not look like a punch. */
const below = (f: RawFrame, from: number, to: number, tilt: number) => (f.image[to].y - f.image[from].y) * Math.cos(tilt) - (f.image[to].x - f.image[from].x) * f.aspect * Math.sin(tilt);
/** Distance from the player to the camera in meters. */
const distance = (scale: number) => clamp((LENS * SHOULDER) / scale, 0.45, 4);
/** Things near the camera look bigger. This takes that away, so a fist at the camera keeps its true place. */
function truePlace(raw: Pt, forward: number, Z: number, c: { cx: number; cy: number }, scale: number, aspect: number, part = PERSPECTIVE): Pt {
  const big = lerp(1, Z / (Z - Math.min(forward, Z * 0.75)), part);
  return [((raw[0] - aspect / 2) / big - (c.cx - aspect / 2)) / scale, ((raw[1] - 0.5) / big - (c.cy - 0.5)) / scale];
}
/** The camera sees each point on a line. The arm part has a known length, so its end is where that line is `long` away from its start. The nearer place to the camera is right, except when the model is sure that the arm goes back. */
function along(from: Pt3, line: Pt3, long: number, back: boolean): Pt3 {
  const A = line[0] ** 2 + line[1] ** 2 + 1, B = line[0] * from[0] + line[1] * from[1] + from[2], D = B * B - A * (from[0] ** 2 + from[1] ** 2 + from[2] ** 2 - long * long), t = (B + (D > 0 ? (back ? 1 : -1) * Math.sqrt(D) : 0)) / A;
  return [line[0] * t, line[1] * t, t];
}
/** Elbow to wrist, and wrist to the middle of the fist. Body units. */
const WRIST = 0.75, HAND = 0.32;
/** The true 3D place of a fist and an elbow, from the flat points of the picture and the real arm lengths. The model's own depth is much less exact. Seen from the middle of the shoulders: x, down, to the front. */
function lift(f: RawFrame, h: Arm, scale: number, hangs: boolean): { fist: Pt3; elbow: Pt3 } {
  const { s, e, w } = IDX[h], im = f.image, W = f.world, Z = LENS / scale, line = (i: number): Pt3 => [((im[i].x - 0.5) * f.aspect) / LENS, (im[i].y - 0.5) / LENS, 1], mz = (W[SHL].z + W[SHR].z) / 2;
  const at = (i: number): Pt3 => { const d = Z + ((W[i].z - mz) / SHOULDER) * 0.8, l = line(i); return [l[0] * d, l[1] * d, d]; }, a = at(SHL), b = at(SHR), S = h === "L" ? a : b;
  const E = along(S, line(e), UPPER - 0.03, W[e].z > W[s].z + 0.12), R = along(E, line(w), WRIST, hangs), seen = (p: Pt3): Pt3 => [p[0] - (a[0] + b[0]) / 2, p[1] - (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 - p[2]];
  return { elbow: seen(E), fist: seen([0, 1, 2].map((i) => R[i] + (R[i] - E[i]) * HAND) as Pt3) };
}
/**
 * The end of an arm part, for the drawing. The camera gives the line of the point, the arm gives the length, and the 3D body model gives the direction.
 * We take the place on the line that fits the length and the direction best.
 */
function reachTo(from: Pt3, line: Pt3, long: number, dir: Pt3): Pt3 {
  let least = Infinity, out = from;
  for (let i = -31; i <= 29; i++) {
    const t = Math.max(0.15, from[2] + i * 0.04 * long), p: Pt3 = [line[0] * t, line[1] * t, t], d = [p[0] - from[0], p[1] - from[1], p[2] - from[2]], n = Math.hypot(...d) || 1e-6;
    const cost = ((n / long - 1) / 0.25) ** 2 + ((d[0] / n - dir[0]) ** 2 + (d[1] / n - dir[1]) ** 2 + (d[2] / n - dir[2]) ** 2) / 0.35 ** 2;
    if (cost < least) { least = cost; out = p; }
  }
  return out;
}
/** Shoulder, elbow and fist as the camera sees them. These numbers fit films with known arm poses best. */
function seenArm(f: RawFrame, h: Arm, scale: number, front: number): { shoulder: Pt3; elbow: Pt3; fist: Pt3 } {
  const { s, e, w } = IDX[h], im = f.image, W = f.world, Z = (LENS / scale) * 1.15, line = (i: number): Pt3 => [((im[i].x - 0.5) * f.aspect) / LENS, (im[i].y - 0.5) / LENS, 1];
  const way = (a: number, b: number, more: number): Pt3 => { const d = [W[b].x - W[a].x, W[b].y - W[a].y, (W[b].z - W[a].z) * 0.8 + more], n = Math.hypot(...d) || 1; return [d[0] / n, d[1] / n, d[2] / n]; };
  const z = Z + ((W[s].z - (W[SHL].z + W[SHR].z) / 2) / SHOULDER) * 0.8, l = line(s), S: Pt3 = [l[0] * z, l[1] * z, z], E = reachTo(S, line(e), 0.62, way(s, e, lerp(0.09, -0.2, front))), R = reachTo(E, line(w), 0.75, way(e, w, -0.04)), flip = (p: Pt3): Pt3 => [p[0], p[1], -p[2]];
  return { shoulder: flip(S), elbow: flip(E), fist: flip(R) };
}
/** A hanging arm and a low punch look almost the same in the picture. But a hanging arm stays at the side, and a punch goes to the middle. */
const looksHanging = (f: RawFrame, h: Arm, scale: number) => { const { e, w } = IDX[h], im = f.image; return f.world[w].y - f.world[e].y > 0.17 && ((h === "L" ? 1 : -1) * (im[w].x - (im[SHL].x + im[SHR].x) / 2) * f.aspect) / scale > 0.48; };
/** Distance between the ears in picture heights. */
const earsOf = (f: RawFrame) => { const l = f.image[EARL], r = f.image[EARR]; return l && r && l.v >= VISIBLE && r.v >= VISIBLE ? Math.hypot((l.x - r.x) * f.aspect, l.y - r.y) : 0; };
const faceDistance = (p: Pt, face: Pt) => Math.hypot((p[0] - face[0]) / FACE_W, (p[1] - face[1]) / FACE_H);
function facePlace(f: RawFrame, c: { cx: number; cy: number }, scale: number): Pt {
  const p = f.image, ears = p[EARL].v >= VISIBLE && p[EARR].v >= VISIBLE;
  const x = ears ? (p[NOSE].x * 2 + p[EARL].x + p[EARR].x) / 4 : p[NOSE].x, y = ears ? (p[NOSE].y * 2 + p[EARL].y + p[EARR].y) / 4 : p[NOSE].y;
  return [(x * f.aspect - c.cx) / scale, (y - c.cy) / scale];
}

/** Learns the player's size and own guard from the camera check. */
export function calibrationFrom(frames: RawFrame[]): Calibration {
  const sh = frames.map(shoulders), shoulder = med(sh.map((s) => s.width)), Z = distance(shoulder);
  const rest = (h: Arm): RestArm => {
    const { s, e, w } = IDX[h], hands = frames.map((f) => matchHands(f, { L: bodyFist(f, "L"), R: bodyFist(f, "R") }, shoulder)[h]);
    const palms = hands.filter((q) => !!q).map((q) => q.size / shoulder);
    return {
      angle: clamp(med(frames.map((f) => elbowAngle(f.world[s], f.world[e], f.world[w]))), ...LIMITS.angle),
      drop: clamp(med(frames.map((f, i) => below(f, s, e, sh[i].tilt) / shoulder)), ...LIMITS.drop),
      palm: clamp(palms.length ? med(palms) : DEFAULT_PALM, ...LIMITS.palm),
      face: clamp(med(frames.map((f, i) => {
        const q = hands[i], raw: Pt = q ? [q.x * f.aspect, q.y] : bodyFist(f, h);
        return faceDistance(truePlace(raw, GUARD_FORWARD, Z, sh[i], shoulder, f.aspect), facePlace(f, sh[i], shoulder));
      })), ...LIMITS.face),
    };
  };
  return { shoulder, ears: med(frames.map(earsOf)), cx: med(sh.map((s) => s.cx)), cy: med(sh.map((s) => s.cy)), rest: { L: rest("L"), R: rest("R") } };
}

interface Sample { angle: number; t: number; reach: number; fist: Pt; forward: number; elbow: Pt; /** The true place of the fist: outward from the middle of the body, down, and to the front. */ out: number; y: number; z: number; /** How far the elbow is to the front. */ ez: number; hang: boolean }
interface ArmState {
  rest: RestArm; armed: boolean; lastPunch: number; hist: Sample[]; peak: number;
  /** Difference between the hand model and the body model, so the glove does not jump when one is lost. */
  offset: Pt; grow: number; lastHand: number; lastRaw: Pt; vanished: number; turn: number;
  /** The rest place of the fist: outward and down. It follows the player slowly. */
  home: [number, number]; elbow: number; quiet: boolean; hungAt: number; /** Since when the arm looks like a hanging arm. */ sideAt: number;
  /** The hand went down before the camera lost it. */
  low: boolean;
  growF: OneEuro; turnF: OneEuro; reachF: OneEuro;
}
interface Reading { now: Sample | null; /** The elbow and the fist for the drawing. */ draw: { shoulder: Pt3; elbow: Pt3; fist: Pt3 } | null; fist: Pt; depth: number; reach: number; show: number; near: number; speed: number; rise: number; dropping: boolean; /** How far the fist moved in the last moments. */ shift: number; angle: number; drop: number; hand: HandSeen | null; ok: boolean }

/** Turns camera points into a clean arm pose, and finds punches and blocks. */
export class ArmReader {
  private fx = Array.from({ length: 7 }, () => new OneEuro()); private fy = Array.from({ length: 7 }, () => new OneEuro()); private fz = Array.from({ length: 7 }, () => new OneEuro());
  private lookF = [new OneEuro(1.2), new OneEuro(1.2)]; private look: Pt = [0, 0];
  private leanF = [new OneEuro(1), new OneEuro(1)]; private sizeF = new OneEuro(1.6, 1.5); private near = 0; private home = 1; private rush = 0;
  private pts: Pt3[] = HANDS_DOWN.map((p) => [...p] as Pt3); private seen = new Array<number>(7).fill(-1e9);
  private arms: Record<Arm, ArmState>; private scale: number; private lastAt = 0;
  private block = false; private blockSince = -1e9;
  debug: Record<Arm, ArmDebug> = { L: { speed: 0, angle: 0, grow: 1, face: 9, hand: false, armed: true }, R: { speed: 0, angle: 0, grow: 1, face: 9, hand: false, armed: true } };

  constructor(private cal: Calibration, private tuning: Tuning = TUNING) {
    this.scale = cal.shoulder;
    const arm = (rest: RestArm): ArmState => ({
      rest: { ...rest }, armed: true, lastPunch: -1e9, hist: [], peak: 0, offset: [0, 0], grow: 1, lastHand: -1e9, lastRaw: [0, 0], vanished: -1e9, turn: 0, low: true, home: [0.4, 0], elbow: 0.35, quiet: false, hungAt: -1e9, sideAt: 0,
      growF: new OneEuro(4, 4), turnF: new OneEuro(1.5, 0.5), reachF: new OneEuro(5, 4),
    });
    this.arms = { L: arm(cal.rest.L), R: arm(cal.rest.R) };
  }

  read(f: RawFrame | null, now: number): { pose: ArmPose; punches: PunchEvent[] } {
    const dt = Math.min(100, Math.max(1, now - this.lastAt)); this.lastAt = now;
    const punches: PunchEvent[] = [], reach: [number, number] = [0, 0]; let lean: Pt = [0, 0];
    const ok = !!f && f.image[SHL]?.v >= VISIBLE && f.image[SHR]?.v >= VISIBLE;
    let block = false;

    if (f && ok) {
      const c = shoulders(f), im = f.image, a = f.aspect;
      // A player who moves closer looks bigger. A turn of the body hides the shoulders and a turn of the head hides the ears, but not at the same time. So the larger sign is true.
      const ears = this.cal.ears ? earsOf(f) / this.cal.ears : 0, size = clamp(this.sizeF.next(Math.max(c.width / this.cal.shoulder, ears), f.at), 0.55, 2.2);
      const k = this.scale = this.cal.shoulder * size; const before = this.near;
      // A player who stays at a new place gets a new start place after some seconds.
      this.home = lerp(this.home, size, 1 - Math.exp(-dt / 7000)); this.near = clamp((distance(this.cal.shoulder) * (1 / this.home - 1 / size)) / SHOULDER, -2, 1.6); this.rush = lerp(this.rush, Math.max(0, (this.near - before) / (dt / 1000)), 0.3);
      // The place of the body, without the change of size. So a step to the camera is not a duck.
      lean = [(c.cx - a / 2) / k - (this.cal.cx - a / 2) / this.cal.shoulder, (c.cy - 0.5) / k - (this.cal.cy - 0.5) / this.cal.shoulder];
      const face = facePlace(f, c, k);
      // The body turns: one shoulder comes nearer to the camera. The model is not very exact here, so take most of it, and smooth it.
      const wl = f.world[SHL], wr = f.world[SHR], twist = clamp(Math.atan2(wr.z - wl.z, Math.hypot(wl.x - wr.x, wl.y - wr.y)) * 0.8, -0.9, 0.9);
      this.put(NOSE, [face[0], face[1], 0.1], now, f.at);
      this.put(SHL, [(im[SHL].x * a - c.cx) / k, (im[SHL].y - c.cy) / k, Math.sin(twist) * 0.5], now, f.at); this.put(SHR, [(im[SHR].x * a - c.cx) / k, (im[SHR].y - c.cy) / k, -Math.sin(twist) * 0.5], now, f.at);
      if (im[EARL].v >= VISIBLE && im[EARR].v >= VISIBLE) {
        const half = Math.max(0.12, Math.abs(im[EARL].x - im[EARR].x) * a / k / 2), mx = (im[EARL].x + im[EARR].x) / 2, my = (im[EARL].y + im[EARR].y) / 2;
        this.look = [clamp(this.lookF[0].next(Math.atan2((im[NOSE].x - mx) * a / k, half * 1.2), f.at), -1, 1), clamp(this.lookF[1].next(((im[NOSE].y - my) / k - 0.06) * 2.5, f.at), -0.6, 0.6)];
      }

      const from = (h: Arm): Pt => { const b = bodyFist(f, h), o = this.arms[h].offset; return [b[0] + o[0] * k, b[1] + o[1] * k]; };
      const hands = matchHands(f, { L: from("L"), R: from("R") }, k);
      const r = { L: this.readArm("L", f, hands.L, c, dt), R: this.readArm("R", f, hands.R, c, dt) };

      // Block: both fists cover the face, and they are clearly nearer to it than in the player's own guard.
      const near = (h: Arm, limit: number) => {
        const d = faceDistance(r[h].fist, face); this.debug[h].face = d;
        return r[h].ok && d < Math.min(limit, this.arms[h].rest.face * 0.8 * (limit / this.tuning.blockDistance));
      };
      const limit = this.tuning.blockDistance * (this.block ? 1.2 : 1), nl = near("L", limit), nr = near("R", limit);
      const covering = nl && nr && Math.abs(r.L.near - r.R.near) < 0.5;

      // In a block the elbows are up, but the arms are not open. So a punch can start straight from a block.
      if (covering) for (const h of ARMS) { const sample = this.arms[h].hist.at(-1); if (sample) sample.reach = Math.min(sample.reach, r[h].near); }
      for (const h of ARMS) {
        const q = r[h], other = r[h === "L" ? "R" : "L"], { w } = IDX[h];
        // Both arms that open together are a change of guard, not a punch.
        const together = q.near < this.tuning.punchReach && other.reach > Math.max(0.3, q.reach * 0.75) && other.speed > 1;
        const p = this.punch(h, q, other, f.at, covering || together);
        if (p) punches.push(p);
        reach[IDX[h].k] = q.show;
        if (q.draw) {
          // The elbow is where the camera sees it. The arm parts keep their directions, and the lengths of the boxer.
          const { s, e } = IDX[h], free = this.bones(this.pts[s], q.draw);
          // In a real block the hands hide the face and the wrists, so the place of the hand in the picture is more exact.
          const arm = covering ? solveElbow(this.pts[s], [q.fist[0], q.fist[1], q.depth], free.elbow) : free;
          this.put(e, arm.elbow, now, f.at); this.put(w, arm.fist, now, f.at);
        }
      }
      const striking = now - Math.max(this.arms.L.lastPunch, this.arms.R.lastPunch) < 180;
      block = covering && !striking;
    }
    // A short loss of one picture does not end a block.
    if (block) { this.block = true; this.blockSince = now; } else if (now - this.blockSince > 90) this.block = false;
    if (this.block) { reach[0] *= 0.3; reach[1] *= 0.3; }

    for (let i = 0; i < 7; i++) if (now - this.seen[i] > HOLD_MS) {
      const k = 1 - Math.exp(-dt / 180), low = i >= ELL && this.arms[i === WRL || i === ELL ? "L" : "R"].low, to: Pt3 = low ? HANDS_DOWN[i] : GUARD[i];
      this.pts[i] = [lerp(this.pts[i][0], to[0], k), lerp(this.pts[i][1], to[1], k), lerp(this.pts[i][2], to[2], k)];
    }
    const at = f?.at ?? now, { L, R } = this.arms;
    return {
      punches,
      pose: {
        pts: this.pts.map((q) => q.map((v) => Math.round(v * 1000) / 1000) as Pt3), look: [...this.look], block: this.block, near: Math.round(this.near * 1000) / 1000, turn: [L.turn, R.turn],
        lean: [clamp(this.leanF[0].next(lean[0], at), -3, 3), clamp(this.leanF[1].next(lean[1], at), -3, 3)],
        reach: [clamp(L.reachF.next(reach[0], at)), clamp(R.reachF.next(reach[1], at))],
      },
    };
  }
  /** Shoulder, elbow and fist in one chain. */
  private bones(s: Pt3, seen: { shoulder: Pt3; elbow: Pt3; fist: Pt3 }): { elbow: Pt3; fist: Pt3 } {
    const go = (from: Pt3, a: Pt3, b: Pt3, long: number): Pt3 => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], n = long / (Math.hypot(...d) || 1); return [from[0] + d[0] * n, from[1] + d[1] * n, from[2] + d[2] * n]; };
    const E = go(s, seen.shoulder, seen.elbow, UPPER); return { elbow: E, fist: go(E, seen.elbow, seen.fist, FORE) };
  }
  private put(i: number, p: Pt3, now: number, at: number) {
    this.seen[i] = now; this.fx[i].minCutoff = this.fy[i].minCutoff = this.tuning.smoothing; this.fz[i].minCutoff = this.tuning.smoothing * 0.7;
    this.pts[i] = [clamp(this.fx[i].next(p[0], at), -4, 4), clamp(this.fy[i].next(p[1], at), -4, 4), clamp(this.fz[i].next(p[2], at), -4, 4)];
  }

  private readArm(h: Arm, f: RawFrame, hand: HandSeen | null, c: { cx: number; cy: number; tilt: number }, dt: number): Reading {
    const { s, e, w } = IDX[h], st = this.arms[h], k = this.scale, t = f.at, rest = st.rest, Z = distance(k), im = f.image;
    const body = bodyFist(f, h), bodyOk = im[w].v >= SURE;
    if (hand) {
      const o: Pt = [(hand.x * f.aspect - body[0]) / k, (hand.y - body[1]) / k];
      if (bodyOk) st.offset = [lerp(st.offset[0], o[0], 0.35), lerp(st.offset[1], o[1], 0.35)];
      st.grow = st.growF.next(hand.size / k / rest.palm, t); st.lastHand = t;
      // The direction means nothing when the fist points at the camera.
      const d = hand.turn - st.turn; st.turn = clamp(st.turnF.next(st.turn + Math.atan2(Math.sin(d), Math.cos(d)), t), -Math.PI, Math.PI);
    } else {
      // The hand model often loses a fist that is very near. If the fist was growing, keep it near for a moment.
      const gone = t - st.lastHand, moved = Math.hypot(body[0] + st.offset[0] * k - st.lastRaw[0], body[1] + st.offset[1] * k - st.lastRaw[1]) / k;
      // A hand that jumps away and is lost at the same moment is a fist straight at the lens.
      if (bodyOk && f.hands.length === 1 && gone >= 60 && gone < 200 && moved > 0.3) st.vanished = t;
      const wait = st.grow > 1.15 ? 260 : 60;
      if (gone > wait) st.grow = lerp(st.grow, 1, 1 - Math.exp(-dt / 120));
      if (gone > 600) st.offset = [st.offset[0] * 0.9, st.offset[1] * 0.9];
    }
    const raw: Pt = hand ? [hand.x * f.aspect, hand.y] : [body[0] + st.offset[0] * k, body[1] + st.offset[1] * k];

    if (hand) { st.lastRaw = raw; st.vanished = -1e9; }

    // How near the fist is, from the size of the palm.
    const big = st.grow * (Z / (Z - GUARD_FORWARD)), full = clamp((Z - GUARD_FORWARD) / Math.max(0.1, Z - FULL_FORWARD), 1.25, 1.6);
    const near = Math.max(clamp((st.grow - 1.06) / (full * 0.97 - 1.06)), t - st.vanished < 350 ? 0.85 : 0);
    // How far the arm is open, from the elbow. This also finds hooks and punches to the side.
    const angle = elbowAngle(f.world[s], f.world[e], f.world[w]), elbow: Pt = [(im[e].x * f.aspect - c.cx) / k, (im[e].y - c.cy) / k];
    const drop = below(f, s, e, c.tilt) / k, height = (raw[1] - im[s].y) / k;
    if (!looksHanging(f, h, k)) st.sideAt = -1; else if (st.sideAt < 0) st.sideAt = st.hist.length ? t : 0;
    // A low punch passes this place for a short time only. An arm that hangs stays there.
    const hangs = st.sideAt >= 0 && t - st.sideAt > 120, P = lift(f, h, k, hangs).fist, side = h === "L" ? 0.5 : -0.5, long = Math.hypot(P[0] - side, P[1], P[2]) || 1e-6;
    const raised = 1 - clamp((P[1] / long - 0.76) / 0.16); // an arm that hangs down is straight too, but it is not a punch
    const open = Math.max(clamp((angle - rest.angle - 8) / 45), im[e].v >= VISIBLE ? clamp((rest.drop - drop - 0.04) / 0.5) : 0);
    const reach = raised * Math.max(near, open);
    // For the drawing: a hook opens the elbow, but the fist does not come nearer.
    const show = raised * Math.max(near, hand ? open * 0.35 : open);

    const forward = clamp(Math.max(Z * (1 - 1 / big), GUARD_FORWARD + (FULL_FORWARD - GUARD_FORWARD) * show * 0.8), 0.05, 0.62);
    const fist = truePlace(raw, forward, Z, c, k, f.aspect);

    // Depth of the fist from two signs: the palm size, and how far the elbow lets the fist go from the shoulder.
    const bent = Math.sqrt(UPPER ** 2 + FORE ** 2 - 2 * UPPER * FORE * Math.cos((angle * Math.PI) / 180)), sx = (im[s].x * f.aspect - c.cx) / k, sy = (im[s].y - c.cy) / k;
    const byElbow = Math.sqrt(Math.max(0, bent ** 2 - (fist[0] - sx) ** 2 - (fist[1] - sy) ** 2)), hang = clamp((height - 0.8) / 0.5),
      depth = lerp(lerp(forward / SHOULDER, Math.min(byElbow, 1.6), 0.3 * raised * (1 - near)), HANDS_DOWN[WRL][2], hang);

    st.hist = st.hist.filter((q) => t - q.t <= this.tuning.punchWindowMs);
    const ok = !!hand || bodyOk;
    if (!ok) { const last = st.hist.at(-1); const held = last && t - last.t < HOLD_MS ? last.reach : 0; return { now: null, draw: null, fist, depth, reach: held, show: held, near, speed: 0, rise: 0, shift: 0, dropping: false, angle, drop, hand, ok }; }
    st.low = fist[1] > 0.3 || raw[1] > 0.93;
    const sign = h === "L" ? 1 : -1;
    const now: Sample = { angle, t, reach, fist, forward: forward / SHOULDER, elbow, out: sign * P[0], y: P[1], z: P[2], ez: ((f.world[SHL].z + f.world[SHR].z) / 2 - f.world[e].z) / SHOULDER, hang: hangs };
    st.hist.push(now); if (hangs) st.hungAt = t;
    // Speed over two or more pictures, so one bad picture does not make a punch.
    const from = [...st.hist].reverse().find((q) => t - q.t >= 60) ?? st.hist[0], gap = Math.max(0.03, (t - from.t) / 1000);
    const speed = Math.max(Math.hypot(fist[0] - from.fist[0], fist[1] - from.fist[1], forward / SHOULDER - from.forward), Math.hypot(elbow[0] - from.elbow[0], elbow[1] - from.elbow[1])) / gap;
    st.peak = Math.max(speed, st.peak * 0.88);
    Object.assign(this.debug[h], { speed, angle, grow: st.grow, hand: !!hand, armed: st.armed });
    const draw = seenArm(f, h, k, near);
    return { now, draw, fist, depth, reach, show, near, speed, rise: Math.max(...st.hist.filter((p) => t - p.t <= 330).map((p) => p.fist[1])) - fist[1], shift: Math.max(...st.hist.filter((p) => t - p.t <= 250).map((p) => Math.hypot(p.out - now.out, p.y - now.y))), dropping: now.y - from.y > 0.25 && now.z - from.z < 0.1, angle, drop, hand, ok };
  }

  /** Where the glove lands. The fist still moves a little when we see the punch. Places near the edge of the picture are less exact, so they count half. */
  private end(st: ArmState, p: Sample): [number, number] {
    const from = [...st.hist].reverse().find((q) => p.t - q.t >= 45) ?? st.hist[0], dt = Math.max(0.03, (p.t - from.t) / 1000), below = st.hist.some((q) => q.y > 1.05), vy = clamp((p.y - from.y) / dt, below ? -2 : -8, 8) * 0.02;
    const y = p.y + vy; return [clamp(p.out + clamp((p.out - from.out) / dt, -8, 8) * 0.02, -1, 1), y > 0.5 ? 0.5 + (Math.min(y, 1.9) - 0.5) * 0.5 : y < -0.6 ? -0.6 + (Math.max(y, -2) + 0.6) * 0.5 : y];
  }
  private hit(h: Arm, st: ArmState, kind: PunchKind, speed: number, aim: [number, number], t: number): PunchEvent {
    st.lastPunch = t; st.armed = false; st.hist = st.hist.slice(-1); st.quiet = false;
    return { hand: h, power: clamp((speed - this.tuning.punchSpeed) / this.tuning.powerRange + Math.min(0.2, this.rush * 0.07)), kind, target: aim[1] > LOW ? "body" : "head", near: this.near, aim: [(h === "L" ? 1 : -1) * aim[0], aim[1]] };
  }
  /**
   * The way of the fist tells the kind of punch. It starts at the rest place of this fist.
   * First out and then across: a hook. First down and then up: an uppercut. Over the top and down: an overhand. Directly: a straight.
   */
  private punch(h: Arm, q: Reading, other: Reading, t: number, stop: boolean): PunchEvent | null {
    const st = this.arms[h], T = this.tuning, p = q.now; if (!q.ok || !p) return null;
    const home = st.home, away = Math.hypot(p.out - home[0], p.y - home[1]), calm = q.speed < 1.6;
    // A new punch can start when the fist came back, or when it rested for a moment.
    if (!st.armed && t - st.lastPunch >= T.minGapMs && (q.reach < T.resetReach || away < 0.16 || (calm && t - st.lastPunch > 420))) { st.armed = true; st.peak = q.speed; st.hist = st.hist.slice(-1); }
    if (calm && q.reach < T.resetReach && t - st.lastPunch > 250 && p.y < 0.8 && !stop) { st.quiet = true; const k = Math.abs(p.y - home[1]) > 0.4 ? 0.25 : 0.12; home[0] = lerp(home[0], p.out, k); home[1] = lerp(home[1], p.y, k); st.elbow = lerp(st.elbow, p.ez, k); }
    if (st.armed && !stop && st.peak >= T.punchSpeed) {
      const way = st.hist, hung = way.some((s) => s.hang || (s.y > 0.5 && s.z < 0.8 && s.out > 0.4)), last = way.at(-2) ?? p, step = Math.max(0.012, (p.t - last.t) / 1000), vOut = (p.out - last.out) / step, vy = (p.y - last.y) / step;
      const x0 = hung ? 0.36 : clamp(home[0], 0.3, 0.6), y0 = hung ? 0 : home[1], up1 = hung ? way.filter((s) => s.y < 0.55) : way, wide = up1.reduce((a, s) => (s.out > a.out ? s : a), up1[0] ?? p), high = Math.min(...way.map((s) => s.y)), top = way.filter((s) => s.y < high + 0.04).reduce((a, s) => (s.out > a.out ? s : a)), deep = way.reduce((a, s) => (s.y >= a.y ? s : a), way[0]);
      const moved = Math.max(...way.map((s) => Math.hypot(s.out - p.out, s.y - p.y))), elbowOut = wide.reach > 0.75 && wide.ez < st.elbow + 0.05, swung = wide.out > x0 + (elbowOut ? 0.06 : 0.12);
      // The arm goes to the front: the fist and the elbow come nearer.
      const thrust = q.reach > 0.75 && p.ez - st.elbow > 0.28 && p.z - Math.min(...way.map((s) => s.z)) > 0.5;
      // The palm grows fast and the arm opens: the fist comes straight at the camera.
      const lens = q.near > 0.85 && q.reach > 0.9 && p.z - Math.min(...way.map((s) => s.z)) > 0.75;
      const across = wide.out - p.out, slow = q.speed < st.peak * 0.45, hanging = st.sideAt >= 0, bent = Math.max(...way.filter((s) => p.t - s.t < 260).map((s) => s.angle)) < 128, still = other.rise < 0.35 || other.rise < q.rise * 0.6;
      const go = (kind: PunchKind) => this.hit(h, st, kind, st.peak, this.end(st, p), t);
      // Overhand: at its highest point the hand is still out to the side. Then it comes down to the middle.
      const over = top.y < -0.42 && top.y < y0 - 0.3 && top.out > x0 + 0.08;
      if (over && p.t > top.t && (p.y - high > 0.07 || top.out - p.out > 0.3 || (top.out - p.out > 0.15 && p.z > top.z + 0.25))) return go(p.y > -0.3 && top.y > -0.55 ? "hook" : "overhand");
      if (!over && (wide.out > x0 + 0.1 ? across > 0.36 : swung && across > 0.2) && p.t > wide.t && p.y < 1.05) return go("hook");
      // Uppercut: a fast way up from below the rest place, to the chin or to the belly. An arm that comes up from the leg only goes to a guard.
      const rise = deep.y - p.y, up = rise / Math.max(0.05, (p.t - deep.t) / 1000), dipped = (deep.ez < st.elbow - 0.1 ? deep.y > y0 + 0.13 : deep.y > y0 + 0.2 && deep.y > 0.1) && deep.y < 0.95 && !hung;
      if (dipped && still && !(p.z > 1.1 && q.angle > Math.min(...way.map((s) => s.angle)) + 32) && rise > 0.45 && p.y < y0 - 0.12 && up > T.punchSpeed * 0.9 && p.out < x0 + 0.1) return go("uppercut");
      if (bent && dipped && still && rise > 0.14 && p.y > y0 + 0.12 && p.y < 0.75 && vy > -2.5 && q.speed > 1.2 && p.out < x0 - 0.05) return go("uppercut");
      // An uppercut from an arm that hung down: the fist comes up to the middle of the body, and not to the front. The other hand does not do the same, so it is not a guard.
      if (t - st.hungAt < 700 && !p.hang && !swung && !over && !(other.now && other.now.out < 0.24) && p.z < 1.15 && p.ez > st.elbow - 0.1 && ((p.y < -0.2 && p.out < 0.2 && vy < -1) || (p.y > 0.15 && p.y < 0.7 && p.out < 0.15 && q.speed > 0.8 && q.reach < 0.6))) return go("uppercut");
      // A short uppercut to the belly: the arm stays bent, the elbow goes back, and only this hand works.
      if (bent && !hung && !swung && p.y > y0 + 0.2 && p.y < 0.85 && deep.y < 0.95 && t - st.hungAt > 700 && p.t - deep.t > 55 && Math.abs(vy) < 2.5 && q.reach < 0.6 && p.ez < st.elbow - 0.05 && moved > 0.2 && other.shift < q.shift * 0.5 && p.out < x0 - 0.05) return go("uppercut");
      // A punch at the height of the shoulders moves only a little in the picture. But the elbow comes to the front, and the other hand stays.
      const small = p.out < x0 - 0.09 && p.ez - st.elbow > 0.07 && away > (q.near > 0.5 ? 0.12 : 0.2) && away > other.shift * 1.5 && p.y < y0 + 0.2 && !hung;
      // A low straight: the arm is open, the fist is low, and the palm grows. An arm that only goes down does not make the palm bigger.
      if (!p.hang && p.y > y0 + 0.25 && q.angle > (hung ? 120 : 132) && q.near > (hung ? 0.6 : 0.7) && p.z > 1 && p.out < x0 + 0.2 && !swung && !other.now?.hang) return go("straight");
      if (lens && !hung && !over && !dipped && p.y < 0.4 && p.out < x0 + 0.3) return go("straight");
      // The hand goes out to the side, or it is out there: this can be the start of a hook or an overhand. Wait.
      const wait = over || p.out > x0 + 0.1 || (vOut > 0.7 && p.out > x0 - 0.05) || hanging || (hung && p.y > 0.7)
        // The arm is open but the elbow is at the side: the hand goes over the top.
        || (p.y < -0.25 && q.reach > 0.9 && p.ez < st.elbow + 0.03)
        // The fist still swings in, goes down or comes up. Look one more picture to see where it goes.
        || (!slow && (swung || (p.y > 0.3 && vy > 2.5) || (dipped && !thrust && vy < -2.5)))
        || (q.reach < T.punchReach && !small)
        // The body turns with each punch, and this moves the other hand too.
        || ((t - (h === "L" ? this.arms.R : this.arms.L).lastPunch < 330 || other.speed > q.speed * 1.4 || other.shift > q.shift * 1.25) && away < 0.42 && !thrust)
        // Hands that go down stay at the sides. A low punch goes to the middle.
        || (!thrust && p.y > y0 + 0.2 && p.out > x0 - 0.04);
      const direct = p.out < x0 - 0.02 && (p.y < y0 - 0.32 || p.y > y0 + 0.62) && Math.abs(vOut) < 14, front = q.near > 0.5 && away > 0.12;
      // A fist that comes back to its rest place is not a punch.
      const back = !hung && !thrust && away < Math.hypot(way[0].out - home[0], way[0].y - home[1]) - 0.05;
      // From hands down, the elbow first bends and then opens. When the hands only come up to a guard, it does not open.
      const raise = hung && p.y < 0.6 && q.near < 0.4 && q.angle < Math.min(...way.map((s) => s.angle)) + 18;
      const lowering = p.y > y0 + 0.2 && vy > 1 && p.z < 0.9;
      if (!wait && !raise && !lowering && !back && (moved > 0.16 || thrust) && (direct || ((slow || front) && (thrust || away > 0.24 || (front && away > 0.12))))) {
        if (bent && dipped && p.y > 0.2 && p.y < deep.y - 0.1) return go("uppercut");
        return go(swung && across > 0.2 ? "hook" : "straight");
      }
    }
    // Follow slow changes of the player's guard.
    if (q.speed < 0.6 && q.reach < T.punchReach && Math.abs(q.fist[1] - GUARD[IDX[h].w][1]) < 0.35) {
      const r = st.rest, go = (key: "angle" | "drop" | "palm", v: number) => { r[key] = clamp(lerp(r[key], v, 0.012), ...LIMITS[key]); };
      go("angle", q.angle); go("drop", q.drop); if (q.hand && Math.abs(st.grow - 1) < 0.25) go("palm", q.hand.size / this.scale);
    }
    return null;
  }
}
/** My pose as I see it in a mirror: my right hand is on the right side of the screen. */
export function mirrorPose(p: ArmPose): ArmPose {
  const m = mirrorPts(p.pts), order = [NOSE, SHR, SHL, ELR, ELL, WRR, WRL];
  return { pts: order.map((i) => m[i]), lean: [-p.lean[0], p.lean[1]], near: p.near, look: [-p.look[0], p.look[1]], reach: [p.reach[1], p.reach[0]], turn: [-p.turn[1], -p.turn[0]], block: p.block };
}
/** Flip for my own view: my right glove stays on the right side of my screen. */
export const mirrorPts = (pts: Pt3[]): Pt3[] => pts.map(([x, y, z]) => [x === 0 ? 0 : -x, y, z]);
