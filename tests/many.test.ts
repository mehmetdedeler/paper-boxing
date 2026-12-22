import { describe, expect, it } from "vitest";
import { Defence, type Guard } from "@shared/contact";
import type { PunchKind } from "@shared/protocol";
import { BodyMotion } from "@/scene3d/body";
import { GUARD, HANDS_DOWN } from "@/tracking/arms";
import type { RawFrame } from "@/tracking/types";
import { ArmReader, calibrationFrom } from "@/tracking/arms";
import { SimBoxer } from "@/tracking/simBoxer";
import films from "./fixtures/moves.json";
import { QUIET, quiet, trial } from "./many";
import type { SimMove } from "@/tracking/simBoxer";
// 40 different punches for each line, with camera noise, other sizes, speeds, camera places and distances. These numbers were not used to build the reader.
const CASES: [SimMove, PunchKind, "head" | "body", number][] = [
  ["straight", "straight", "head", -0.75], ["straight", "straight", "head", -0.5], ["straight", "straight", "head", -0.1], ["straight", "straight", "body", 0.45], ["straight", "straight", "body", 0.8],
  ["hook", "hook", "head", -0.6], ["hook", "hook", "head", -0.25], ["hook", "hook", "body", 0.6], ["uppercut", "uppercut", "head", -0.55], ["uppercut", "uppercut", "body", 0.35], ["overhand", "overhand", "head", -0.6], ["overhand", "overhand", "head", -0.4],
];
// The hardest place: the player is less than one meter from a camera that can be low and tilted. The way of the fist is short in the picture.
const HARD = ["uppercut 0.35 0", "hook 0.6 0.25", "uppercut 0.35 0.25", "overhand -0.6 0.25", "overhand -0.4 0.25"];
// Three films of a 3D person with bare fists, seen by the real camera models. Only the points are saved. The reader was tuned on these films.
describe("known punches through the real camera models", () => {
  films.forEach((film, n) => it(`film ${n + 1}`, () => {
    const reader = new ArmReader(film.cal as never), hits: { i: number; k: string }[] = []; let at = 0;
    for (const [i, t, aspect, image, world, hands] of film.frames as unknown as [number, number | null, number, number[][], number[][], [number, number, number, number, "L" | "R", number][]][]) {
      const p = (q: number[]) => ({ x: q[0], y: q[1], z: q[2], v: q[3] }); at = t ?? at + 33;
      const f: RawFrame | null = t === null ? null : { at, aspect, image: image.map(p), world: world.map(p), hands: hands.map(([x, y, size, turn, label, score]) => ({ x, y, size, turn, label, score, pts: [] })) };
      hits.push(...reader.read(f, at).punches.map((h) => ({ i, k: `${h.hand} ${h.kind} ${h.target}` })));
    }
    const right = film.truth.filter((t) => { const mine = hits.filter((h) => h.i >= t.at && h.i < t.at + 27); return mine.length === 1 && mine[0].k === `${t.h} ${t.m} ${t.aim > 0.22 ? "body" : "head"}`; }).length;
    expect(right).toBeGreaterThanOrEqual(33);
  }));
});
describe("many different punches with camera noise", () => {
  for (const near of [0, 0.25, -0.3]) for (const [move, kind, target, aim] of CASES) it(`${move} to ${aim}, body moved ${near} m`, () => {
    let ok = 0, off = 0, n = 0; for (let i = 0; i < 40; i++) { const r = trial(9001 + i * 53, move, aim, { near }), p = r.seen[0]; if (r.seen.length === 1 && p.hand === r.hand && p.kind === kind && p.target === target) ok++; if (p?.aim) { off += Math.abs(p.aim[1] - r.truth); n++; } }
    expect(ok).toBeGreaterThanOrEqual(HARD.includes(`${move} ${aim} ${near}`) ? 23 : 32); expect(off / n).toBeLessThan(0.22);
  });
});
describe("moves that are not punches", () => { for (const what of Object.keys(QUIET) as (keyof typeof QUIET)[]) it(what, () => { let n = 0; for (let i = 0; i < 20; i++) n += quiet(7000 + i * 17, what).length; expect(n).toBeLessThanOrEqual(3); }); });
describe("height and distance decide", () => {
  const g = (near = 0, duck = 0, pts = HANDS_DOWN): Guard => ({ pts, lean: [0, duck], near });
  const judge = (blow: { kind?: PunchKind; y: number; near?: number }, at: (t: number) => Guard = () => g()) => { const d = new Defence(); for (let t = 0; t <= 1500; t += 33) d.add(at(t), t); return d.judge({ hand: "R", kind: blow.kind ?? "straight", target: blow.y > 0.22 ? "body" : "head", aim: [0, blow.y], near: blow.near }, 1500); };
  it("misses over the head and below the belt", () => { expect(judge({ y: -1.25 })).toBe("miss"); expect(judge({ y: -0.6 })).toBe("head"); expect(judge({ y: 0.7 })).toBe("body"); expect(judge({ y: 1.35 })).toBe("miss"); });
  it("goes over a player who ducks, but a low punch still lands", () => { const down = (t: number) => g(0, t > 1000 ? 0.7 : 0); expect(judge({ y: -0.6 }, down)).toBe("miss"); expect(judge({ y: 0.6 }, down)).toBe("body"); });
  it("a step back avoids a hook first, then a straight punch", () => { expect(judge({ y: -0.5, kind: "hook" }, () => g(-0.8))).toBe("miss"); expect(judge({ y: -0.5 }, () => g(-0.8))).toBe("head"); expect(judge({ y: -0.5 }, () => g(-1.2))).toBe("miss"); expect(judge({ y: -0.5, near: 0.6 }, () => g(-1.2))).toBe("head"); });
  it("hands in front of the face do not stop a punch to the chest", () => { const high = GUARD.map((p, i) => (i === 5 ? [0.13, -0.45, 0.8] : i === 6 ? [-0.13, -0.45, 0.8] : p)) as typeof GUARD; expect(judge({ y: 0.4 }, () => g(0, 0, high))).toBe("body"); expect(judge({ y: -0.5 }, () => g(0, 0, high))).toBe("block"); });
});
describe("steps", () => { it("the feet stay, then step, and end under the body", () => { const m = new BodyMotion({ pts: GUARD, lean: [0, 0], near: 0, look: [0, 0], reach: [0, 0], turn: [0, 0], block: false }); let up = 0; for (let t = 0; t < 900; t += 16) { m.walk(Math.min(0.3, t / 1000), 16); const f = m.now.feet!; up = Math.max(up, f.L[1], f.R[1]); expect(f.L[1] > 0.02 && f.R[1] > 0.02).toBe(false); expect(Math.abs(f.L[0])).toBeLessThan(0.25); } expect(up).toBeGreaterThan(0.03); expect(Math.abs(m.now.feet!.L[0])).toBeLessThan(0.08); expect(Math.abs(m.now.feet!.R[0])).toBeLessThan(0.08); }); });

describe("a punch while the hands go down", () => { for (const move of ["straight", "body"] as const) for (const wait of [30, 100, 200, 300, 450]) it(`${move}, ${wait} ms after the hands start to go down`, () => {
  let ok = 0; for (let n = 0; n < 9; n++) { const sim = new SimBoxer(), r = new ArmReader(calibrationFrom([new SimBoxer().frame(1)])), seen: string[] = []; let done = false; const aim = move === "body" ? 0.45 + n * 0.05 : -0.25 - n * 0.05;
    for (let t = 34; t < 2800; t += 25) { if (t > 1500 && !done) sim.down = [true, true]; if (!done && t > 1500 + wait) { done = true; sim.down = [false, true]; sim.punch("L", 110, move, { aim, twist: 0.3 }); } if (t > 1900 + wait) sim.down = [false, false]; seen.push(...r.read(sim.frame(t), t).punches.map((p) => `${p.hand} ${p.kind} ${p.target}`)); }
    if (seen.join() === `L straight ${move === "body" ? "body" : "head"}`) ok++; }
  expect(ok).toBeGreaterThanOrEqual(8);
}); });
