import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { BodyMotion, longer, settled } from "@/scene3d/body";
import { drive, zeroOffsets } from "@/scene3d/drive";
import { ArmReader, calibrationFrom, GUARD, HANDS_DOWN } from "@/tracking/arms";
import { SimBoxer, type SimMove } from "@/tracking/simBoxer";
import { WRL, WRR, type ArmPose, type Pt3 } from "@/tracking/types";
import { skeleton } from "./skeleton";
const pose = (pts: Partial<Record<number, Pt3>> = {}, from = GUARD): ArmPose => ({ pts: from.map((p, i) => pts[i] ?? p), lean: [0, 0], near: 0, look: [0, 0], reach: [0, 0], turn: [0, 0], block: false });
/** Plays one move with the real arm reader and gives the body and the joints at each moment. */
function play(move: SimMove, hand: "L" | "R") {
  const sim = new SimBoxer(), r = new ArmReader(calibrationFrom([sim.frame(1)])), m = new BodyMotion(pose()), b = skeleton(), out: { t: number; hips: number; chest: number; drop: number; ankles: number[]; fist: number }[] = []; let old = pose(), done = false;
  for (let t = 17; t < 2600; t += 16) { if (!done && t > 1000 && (done = true)) sim.punch(hand, 130, move); const p = r.read(sim.frame(t), t).pose, now = m.step(old, p, 16); old = p;
    drive(b, longer(p, now, b.size.unit), zeroOffsets(), 0, now); b.root.updateWorldMatrix(true, true); const y = (j: "ankleL" | "ankleR") => b.joints[j].getWorldPosition(new Vector3()).y; out.push({ t, hips: now.hips, chest: now.chest, drop: now.drop, ankles: [y("ankleL"), y("ankleR")], fist: p.pts[hand === "L" ? WRL : WRR][2] }); }
  return out;
}
describe("the body moves with the arm", () => {
  it("is calm in a guard and with the hands down", () => { for (const from of [GUARD, HANDS_DOWN]) { const b = settled(pose({}, from)); for (const k of ["hips", "chest", "roll", "drop", "heelL", "heelR"] as const) expect(Math.abs(b[k])).toBeLessThan(0.03); } });
  for (const move of ["straight", "hook", "uppercut", "body"] as const) for (const hand of ["L", "R"] as const) it(`turns the hips and the chest into a ${move} of the ${hand} hand, and comes back`, () => {
    const s = play(move, hand), way = hand === "R" ? 1 : -1, top = (k: "hips" | "chest") => Math.max(...s.filter((q) => q.t > 1000 && q.t < 1600).map((q) => way * q[k]));
    expect(top("hips")).toBeGreaterThan(0.1); expect(top("chest")).toBeGreaterThan(0.12); expect(Math.abs(s.at(-1)!.chest)).toBeLessThan(0.04); expect(Math.max(...s.map((q) => q.drop))).toBeGreaterThan(0.02);
    for (const q of s) for (const y of q.ankles) { expect(y).toBeGreaterThan(0.04); expect(y).toBeLessThan(0.19); }
  });
  it("starts with the hips, then the chest", () => { const s = play("straight", "R"), part = (k: "hips" | "chest") => { const max = Math.max(...s.map((q) => q[k])); return s.map((q) => q[k] / max); }, hips = part("hips"), chest = part("chest"), i = s.findIndex((q, n) => q.t > 1000 && chest[n] > 0.4); expect(hips[i]).toBeGreaterThan(chest[i]); });
  it("does not turn when both hands go up together", () => { const m = new BodyMotion(pose({}, HANDS_DOWN)); let top = 0; for (let t = 0; t < 900; t += 16) { const k = Math.min(1, t / 250), p = pose({}, HANDS_DOWN.map((a, i) => a.map((v, j) => v + (GUARD[i][j] - v) * k) as Pt3)); top = Math.max(top, Math.abs(m.step(p, p, 16).chest)); } expect(top).toBeLessThan(0.05); });
  it("lifts the shoulder of a raised arm, not the other one", () => { const b = settled(pose({ [WRL]: [0.7, -1.3, 0.2], 3: [0.8, -0.6, 0.1] }, HANDS_DOWN)); expect(b.upL).toBeGreaterThan(0.03); expect(b.upR).toBeLessThan(0.01); });
  it("stays stable after a long pause", () => { const m = new BodyMotion(pose()), p = pose({ [WRR]: [-0.1, -0.3, 1.7] }); for (let i = 0; i < 60; i++) m.step(p, p, 100); expect(Math.abs(m.now.chest - settled(p).chest)).toBeLessThan(0.01); });
});
