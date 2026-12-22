import { describe, expect, it } from "vitest";
import { Defence } from "@shared/contact";
import { ArmReader, calibrationFrom, type PunchEvent } from "@/tracking/arms";
import { SimBoxer, type SimMove } from "@/tracking/simBoxer";
/** One boxer punches, and the real arm reader says what it saw. */
function box(move: SimMove, hand: "L" | "R", step = 33) {
  const sim = new SimBoxer(), reader = new ArmReader(calibrationFrom([sim.frame(1)])), out: PunchEvent[] = [], d = new Defence();
  let done = false;
  for (let t = 34; t < 2000; t += step) { if (!done && t > 650 && (done = true)) sim.punch(hand, 110, move); const r = reader.read(sim.frame(t), t); out.push(...r.punches); d.add(r.pose, t); } return { out, d };
}
describe("kinds of punches", () => {
  for (const step of [16, 25, 33, 50]) for (const hand of ["L", "R"] as const) for (const [move, kind, target] of [["straight", "straight", "head"], ["body", "straight", "body"], ["hook", "hook", "head"], ["uppercut", "uppercut", "head"]] as const)
    it(`sees one ${move} punch of the ${hand} hand, one picture each ${step} ms`, () => { expect(box(move, hand, step).out.map((p) => [p.hand, p.kind, p.target])).toEqual([[hand, kind, target]]); });
  it("sees no punch when the hands only move to a guard", () => {
    for (const k of ["blocking", "low"] as const) { const sim = new SimBoxer(), reader = new ArmReader(calibrationFrom([sim.frame(1)])); let n = 0; for (let t = 34; t < 4000; t += 33) { sim[k] = t % 1000 > 500; n += reader.read(sim.frame(t), t).punches.length; } expect(n).toBe(0); }
  });
});
describe("real guard positions", () => {
  const guard = (set: (s: SimBoxer) => void) => { const { d } = (() => { const sim = new SimBoxer(), reader = new ArmReader(calibrationFrom([sim.frame(1)])), d = new Defence(); set(sim); for (let t = 34; t < 1500; t += 33) d.add(reader.read(sim.frame(t), t).pose, t); return { d }; })(); return (["head", "body"] as const).map((target) => d.judge({ hand: "R", kind: "straight", target }, 1480)); };
  it("a high guard covers the head", () => expect(guard((s) => { s.blocking = true; })[0]).toBe("block"));
  it("a low guard covers the body, not the head", () => expect(guard((s) => { s.low = true; })).toEqual(["head", "block"]));
  it("a normal stance leaves the head open", () => expect(guard(() => {})[0]).toBe("head"));
});
