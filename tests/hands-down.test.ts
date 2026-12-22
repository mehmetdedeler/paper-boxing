import { describe, expect, it } from "vitest";
import { Defence, guardOf } from "@shared/contact";
import { ArmReader, calibrationFrom, type PunchEvent } from "@/tracking/arms";
import { SimBoxer, type SimMove } from "@/tracking/simBoxer";
import { WRL, WRR } from "@/tracking/types";
/** Starts with the arms at the sides. `act` runs once after one second. */
function start(act: (s: SimBoxer) => void, step = 33) {
  const sim = new SimBoxer(), reader = new ArmReader(calibrationFrom([sim.frame(1)])), out: PunchEvent[] = [], d = new Defence(), covers: string[] = []; sim.down = [true, true]; let done = false, pose = reader.read(sim.frame(2), 2).pose;
  for (let t = 34; t < 2600; t += step) { if (!done && t > 1000 && (done = true)) act(sim); const r = reader.read(sim.frame(t), t); pose = r.pose; out.push(...r.punches); d.add(pose, t); const g = guardOf(pose); if (g.head || g.body) covers.push(`${t}`); }
  return { out: out.map((p) => `${p.hand} ${p.kind} ${p.target}`), pose, d, covers };
}
describe("the fight starts with the hands down", () => {
  it("shows hanging arms that cover nothing", () => {
    const { pose, covers, d, out } = start(() => {}); expect(pose.pts[WRL][1]).toBeGreaterThan(1); expect(pose.pts[WRR][1]).toBeGreaterThan(1); expect(covers).toEqual([]); expect(out).toEqual([]);
    for (const kind of ["straight", "hook", "uppercut"] as const) for (const target of ["head", "body"] as const) expect(d.judge({ hand: "R", kind, target }, 2590)).toBe(target);
  });
  for (const step of [16, 33, 50]) {
    it(`raising the hands is not a punch, one picture each ${step} ms`, () => {
      expect(start((s) => { s.down = [false, false]; }, step).out).toEqual([]); expect(start((s) => { s.down = [false, true]; }, step).out).toEqual([]); expect(start((s) => { s.down = [true, false]; }, step).out).toEqual([]);
      expect(start((s) => { s.blocking = true; }, step).out).toEqual([]); expect(start((s) => { s.low = true; }, step).out).toEqual([]);
    });
    for (const hand of ["L", "R"] as const) for (const [move, seen] of [["straight", "straight head"], ["body", "straight body"], ["hook", "hook head"]] as [SimMove, string][])
      it(`a ${move} of the ${hand} hand works from the side, one picture each ${step} ms`, () => { expect(start((s) => { s.down[hand === "L" ? 0 : 1] = false; s.punch(hand, 130, move); }, step).out).toEqual([`${hand} ${seen}`]); });
  }
  it("lowering the hands is not a punch", () => { const sim = new SimBoxer(), r = new ArmReader(calibrationFrom([sim.frame(1)])); let n = 0; for (let t = 34; t < 6000; t += 33) { sim.down = t % 2000 > 1000 ? [true, true] : [false, false]; n += r.read(sim.frame(t), t).punches.length; } expect(n).toBe(0); });
});
