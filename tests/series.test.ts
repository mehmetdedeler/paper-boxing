import { describe, expect, it } from "vitest";
import { ArmReader, calibrationFrom } from "@/tracking/arms";
import { SimBoxer, type SimMove } from "@/tracking/simBoxer";
/** The same punch again and again with changing hands, from hands down, like a player at the keyboard. */
function series(move: SimMove, gap: number, step: number, n = 10) {
  const sim = new SimBoxer(), r = new ArmReader(calibrationFrom([sim.frame(1)])), out: string[] = []; sim.down = [true, true]; let i = 0;
  for (let t = 34; t < 1200 + n * gap; t += step) {
    if (t > 1450) sim.down = [false, false]; if (t > 1000 + i * gap && i < n) { const k = i % 2; sim.down[k] = false; sim.punch(k ? "R" : "L", 110, move); i++; }
    out.push(...r.read(sim.frame(t), t).punches.map((p) => p.kind));
  }
  return out;
}
describe("a series of the same punch keeps its name", () => {
  for (const step of [25, 33]) for (const gap of [430, 520, 700]) for (const [move, kind] of [["straight", "straight"], ["hook", "hook"]] as const)
    it(`${move}, one each ${gap} ms, one picture each ${step} ms`, () => { const s = series(move, gap, step); expect(s.length).toBeGreaterThanOrEqual(9); expect(new Set(s)).toEqual(new Set([kind])); });
});
