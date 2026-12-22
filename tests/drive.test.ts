import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { BODY } from "@/scene3d/contract";
import { drive, zeroOffsets } from "@/scene3d/drive";
import { ArmReader, calibrationFrom, GUARD, solveElbow } from "@/tracking/arms";
import { SimBoxer } from "@/tracking/simBoxer";
import { FORE, SHL, SHR, UPPER, WRL, WRR, type ArmPose, type Pt3 } from "@/tracking/types";
import { skeleton } from "./skeleton";

const base = (pts: Partial<Record<number, Pt3>> = {}): ArmPose => ({ pts: GUARD.map((p, i) => pts[i] ?? p), lean: [0, 0], near: 0, look: [0, 0], reach: [0, 0], turn: [0, 0], block: false });
function place(pose: ArmPose) {
  const b = skeleton(); drive(b, pose, zeroOffsets()); b.root.updateWorldMatrix(true, true);
  const glove = (h: "L" | "R") => b.joints[`wrist${h}`].localToWorld(new Vector3(0, -BODY.gloveCenter, 0)), at = (j: keyof typeof b.joints) => b.joints[j].getWorldPosition(new Vector3());
  return { b, glove, at, mid: at("shoulderL").add(at("shoulderR")).multiplyScalar(0.5) };
}
describe("3D boxer", () => {
  const cases: [string, Pt3, Pt3][] = [
    ["guard", [0.4, -0.15, 0.7], [-0.4, -0.15, 0.7]], ["block", [0.13, -0.4, 0.7], [-0.13, -0.4, 0.7]], ["low guard", [0.3, 0.5, 0.6], [-0.3, 0.5, 0.6]],
    ["punch", [0.2, -0.2, 1.5], [-0.4, -0.15, 0.7]], ["high fists", [0.3, -0.7, 0.6], [-0.3, -0.7, 0.6]], ["fists to the sides", [1.4, 0, 0.5], [-1.4, 0, 0.5]],
  ];
  for (const [name, l, r] of cases) it(`puts both fists in the true 3D place: ${name}`, () => {
    const { glove, mid, b } = place(base({ [WRL]: l, [WRR]: r }));
    for (const [h, p] of [["L", l], ["R", r]] as const) { const g = glove(h).sub(mid), UNIT = b.size.unit; expect(Math.hypot(g.x - p[0] * UNIT, g.y + p[1] * UNIT, g.z - p[2] * UNIT)).toBeLessThan(0.035); }
  });
  it("bends the elbow to the front, never backward", () => { for (const [, l, r] of cases) { const { b } = place(base({ [WRL]: l, [WRR]: r })); expect(b.joints.elbowL.rotation.x).toBeLessThanOrEqual(0); expect(b.joints.elbowR.rotation.x).toBeLessThanOrEqual(0); } });
  it("keeps the feet on the floor when the player leans and ducks", () => {
    for (const lean of [[0, 0], [1, 0], [-1, 0], [0, 0.9]] as [number, number][]) { const { at } = place({ ...base(), lean }); expect(Math.abs(at("ankleL").y - 0.08)).toBeLessThan(0.03); expect(Math.abs(at("ankleR").y - 0.08)).toBeLessThan(0.035); }
  });
  it("turns and tilts the shoulders like the player", () => {
    const { at } = place(base({ [SHL]: [0.48, 0.1, 0.2], [SHR]: [-0.48, -0.1, -0.2] })), l = at("shoulderL"), r = at("shoulderR"); expect(l.z).toBeGreaterThan(r.z + 0.05); expect(l.y).toBeLessThan(r.y - 0.03);
  });
  it("lets the arms hang when they are loose", () => {
    const b = skeleton(); drive(b, base(), zeroOffsets(), 1); b.root.updateWorldMatrix(true, true); const s = b.joints.shoulderL.getWorldPosition(new Vector3()), w = b.joints.wristL.getWorldPosition(new Vector3()); expect(s.y - w.y).toBeGreaterThan(0.5);
  });
});
describe("3D points", () => {
  it("solves an elbow with real arm lengths", () => {
    const s: Pt3 = [0.5, 0, 0], r = solveElbow(s, [0.4, -0.15, 0.7], [0.75, 0.7, 0.1]), d = (a: Pt3, b: Pt3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    expect(d(s, r.elbow)).toBeCloseTo(UPPER, 3); expect(d(r.elbow, r.fist)).toBeCloseTo(FORE, 3); expect(r.elbow[1]).toBeGreaterThan(0.2);
  });
  it("gives a fist its true depth", () => {
    const sim = new SimBoxer(), reader = new ArmReader(calibrationFrom([sim.frame(0)])), z: number[] = [], real: number[] = [];
    for (let t = 33; t < 1500; t += 33) { if (t === 33 * 20) sim.punch("R", 200); const f = sim.frame(t); z.push(reader.read(f, t).pose.pts[WRR][2]); real.push(-f.world[WRR].z / 0.36); }
    expect(Math.abs(z[15] - real[15])).toBeLessThan(0.25); expect(Math.max(...z)).toBeGreaterThan(1.1); expect(Math.max(...z)).toBeLessThan(1.7);
  });
});
