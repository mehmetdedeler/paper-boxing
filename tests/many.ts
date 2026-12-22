// A simulated person who never does the same punch two times. The answer is known, so we can count mistakes.
import { ArmReader, calibrationFrom, type PunchEvent } from "@/tracking/arms";
import { SimBoxer, type SimMove } from "@/tracking/simBoxer";
import { WRL, type RawFrame } from "@/tracking/types";
export function dice(seed: number) { let a = seed >>> 0; const r = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; return { r, in: (a: number, b: number) => a + (b - a) * r(), normal: () => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.283 * r()), pick: <T>(x: T[]) => x[Math.floor(r() * x.length)] }; }
export type Dice = ReturnType<typeof dice>;
/** The small mistakes of real models: points shake, depth is not exact, a near or fast fist is sometimes lost, pictures come late. */
export function blur(f: RawFrame, d: Dice, k = 1): RawFrame {
  const j = (s: number) => d.normal() * s * k;
  return { ...f, image: f.image.map((p) => ({ ...p, x: p.x + j(0.0025), y: p.y + j(0.0035) })), world: f.world.map((p) => ({ ...p, x: p.x + j(0.008), y: p.y + j(0.008), z: p.z * 0.9 + j(0.02) })),
    hands: f.hands.filter((h) => d.r() > (h.size > 0.2 ? 0.45 : 0.06) * k).map((h) => ({ ...h, x: h.x + j(0.003), y: h.y + j(0.003), size: h.size * (1 + j(0.04)) })) };
}
export interface Trial { move: SimMove; hand: "L" | "R"; aim: number; near: number; seen: PunchEvent[]; truth: number; at: number; hitAt: number }
export function trial(seed: number, move: SimMove, aim: number, o: { near?: number; noise?: number } = {}): Trial {
  const d = dice(seed), sim = new SimBoxer(), hand = d.pick(["L", "R"] as const), near = o.near ?? 0, noise = o.noise ?? 1;
  sim.camera = { up: d.in(-0.15, 0.3), tilt: d.in(-0.1, 0.12), away: d.in(0.95, 1.6) }; let t = 1; const step = () => (t += d.r() < 0.04 ? 66 : d.in(28, 40)), first: RawFrame[] = []; while (first.length < 30) { first.push(blur(sim.frame(t), d, noise)); step(); }
  const reader = new ArmReader(calibrationFrom(first)), seen: PunchEvent[] = [], start = t + 1300; let done = false, truth = 0, deep = 0, at = 0, hitAt = 0; sim.near = near;
  while (t < start + 1100) {
    if (!done && t >= start) { done = true; sim.punch(hand, d.in(85, 170), move, { aim, side: d.in(-0.15, 0.2), long: d.in(0.86, 1.02), wide: d.in(0.75, 1.3), twist: d.in(0.1, 0.6) }); }
    const f = sim.frame(t), i = WRL + (hand === "L" ? 0 : 1), A = f.world[i], B = f.world[i - 2], w = { y: A.y + (A.y - B.y) * 0.32, z: A.z + (A.z - B.z) * 0.32 }; if (done && (move === "uppercut" ? -w.y : -w.z) > deep + (move === "uppercut" ? -9 : 0) && t < start + 420) { if (move === "uppercut" ? t < start + 420 && (truth === 0 || w.y / 0.36 < truth) : true) { deep = move === "uppercut" ? deep : -w.z; truth = w.y / 0.36; hitAt = t; } }
    const p = reader.read(d.r() < 0.02 * noise ? null : blur(f, d, noise), t).punches; if (p.length && !at) at = t; seen.push(...p); step();
  }
  return { move, hand, aim, near, seen, truth: move === "uppercut" ? aim : truth, at, hitAt };
}
/** Things that people do without a punch. The answer must be: no punch. */
export const QUIET = { guard: (s: SimBoxer, t: number) => { s.blocking = t % 1400 > 700; }, belly: (s, t) => { s.low = t % 1400 > 700; }, hands: (s, t) => { s.down = t % 2000 > 1000 ? [true, true] : [false, false]; }, one: (s, t) => { s.down = [t % 1800 > 900, true]; }, step: (s, t) => { s.near = t % 1600 > 800 ? 0.3 : -0.25; }, sway: (s, t) => { s.sway = 3 * Math.sin(t / 250); }, duck: (s, t) => { s.duck = t % 1200 > 600 ? 1 : 0; }, mix: (s, t) => { s.near = 0.25 * Math.sin(t / 500); s.sway = 2 * Math.sin(t / 340); s.blocking = t % 1700 > 1000; } } satisfies Record<string, (s: SimBoxer, t: number) => void>;
export function quiet(seed: number, what: keyof typeof QUIET, ms = 6000): PunchEvent[] {
  const d = dice(seed), sim = new SimBoxer(); sim.camera = { up: d.in(-0.15, 0.3), tilt: d.in(-0.1, 0.12), away: d.in(0.95, 1.6) }; let t = 1; const step = () => (t += d.r() < 0.04 ? 66 : d.in(28, 40)), first: RawFrame[] = []; while (first.length < 30) { first.push(blur(sim.frame(t), d)); step(); }
  const reader = new ArmReader(calibrationFrom(first)), seen: PunchEvent[] = [], end = t + ms; while (t < end) { QUIET[what](sim, t); seen.push(...reader.read(blur(sim.frame(t), d), t).punches); step(); } return seen;
}
