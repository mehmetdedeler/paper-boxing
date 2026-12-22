import { describe, expect, it } from "vitest";
import { covered, Defence, guardOf, type Guard, type V3 } from "@shared/contact";
import type { Hand, PunchKind, Target } from "@shared/protocol";

const pose = (l: V3, r: V3, el: V3 = [0.7, 0.7, 0.2], er: V3 = [-0.7, 0.7, 0.2], lean: [number, number] = [0, 0], face: V3 = [0, -0.57, 0.1]): Guard => ({ pts: [face, [0.5, 0, 0], [-0.5, 0, 0], el, er, l, r], lean });
const open = pose([0.4, -0.15, 0.7], [-0.4, -0.15, 0.7]), high = pose([0.13, -0.4, 0.85], [-0.13, -0.4, 0.85], [0.35, 0.45, 0.5], [-0.35, 0.45, 0.5]), low = pose([0.2, 0.55, 0.7], [-0.2, 0.55, 0.7]);
const temples = pose([0.38, -0.5, 0.35], [-0.38, -0.5, 0.35], [0.5, 0.35, 0.4], [-0.5, 0.35, 0.4]), leftOnly = pose([0.12, -0.5, 0.7], [-0.6, 0.6, 0.4], [0.4, 0.3, 0.5]);
const hits = (g: Guard, kind: PunchKind, target: Target) => (["L", "R"] as Hand[]).map((hand) => (covered({ hand, kind, target }, g) ? "block" : "hit")).join(" ");
const wide = pose([0.13, -0.4, 0.85], [-0.13, -0.4, 0.85], [0.85, 0.1, 0.4], [-0.85, 0.1, 0.4]);
describe("contact", () => {
  it("lets a straight punch go through an open guard, but not through covered hands", () => {
    expect(hits(open, "straight", "head")).toBe("hit hit"); expect(hits(high, "straight", "head")).toBe("block block"); expect(hits(low, "straight", "head")).toBe("hit hit");
  });
  it("needs low hands for a body punch", () => { expect(hits(low, "straight", "body")).toBe("block block"); expect(hits(open, "straight", "body")).toBe("hit hit"); expect(hits(wide, "straight", "body")).toBe("hit hit"); });
  it("lets a hook go around hands in front of the nose, but not past hands at the temples", () => { expect(hits(high, "hook", "head")).toBe("hit hit"); expect(hits(temples, "hook", "head")).toBe("block block"); });
  it("does not call it a body block when the player does nothing", () => {
    const sides = pose([0.64, 1.6, 0.15], [-0.64, 1.6, 0.15], [0.6, 0.77, 0.02], [-0.6, 0.77, 0.02]), tucked = pose([0.3, -0.1, 0.6], [-0.3, -0.1, 0.6], [0.3, 0.7, 0.25], [-0.3, 0.7, 0.25]), one = pose([0.15, 0.6, 0.7], [-0.6, 0.6, 0.4]);
    for (const g of [sides, tucked, open, high, one]) { expect(guardOf(g).body).toBe(false); for (const kind of ["straight", "hook", "uppercut"] as const) expect(hits(g, kind, "body")).toBe("hit hit"); }
  });
  it("needs the body guard for a short time, so hands that pass the belly do not block", () => {
    const at = (ms: number) => { const d = new Defence(); for (let t = 0; t <= 600; t += 33) d.add(t > 600 - ms ? low : open, t); return d.judge({ hand: "R", kind: "straight", target: "body" }, 600); };
    expect(at(60)).toBe("body"); expect(at(300)).toBe("block");
  });
  it("counts each hand alone", () => { expect(covered({ hand: "R", kind: "straight", target: "head" }, leftOnly)).toBe(true); expect(covered({ hand: "L", kind: "hook", target: "head" }, leftOnly)).toBe(false); });
  it("shows what the guard covers", () => { expect(guardOf(open)).toEqual({ head: false, body: false }); expect(guardOf(high).head).toBe(true); expect(guardOf(low)).toEqual({ head: false, body: true }); });
  const move = (to: (k: number) => Guard) => { const d = new Defence(); for (let t = 0; t <= 600; t += 33) d.add(to(Math.min(1, Math.max(0, (t - 380) / 160))), t); return (kind: PunchKind, target: Target = "head") => d.judge({ hand: "R", kind, target }, 600); };
  it("a fast lean slips a straight punch, a duck avoids a hook", () => {
    const side = move((k) => pose(open.pts[5], open.pts[6], open.pts[3], open.pts[4], [k * 0.6, 0])), duck = move((k) => pose(open.pts[5], open.pts[6], open.pts[3], open.pts[4], [0, k * 0.6]));
    expect(side("straight")).toBe("miss"); expect(side("hook")).toBe("head"); expect(duck("hook")).toBe("miss"); expect(side("straight", "body")).toBe("body");
  });
  it("standing to the side for a long time does not slip anything", () => { const still = move(() => pose(open.pts[5], open.pts[6], open.pts[3], open.pts[4], [1, 0])); expect(still("straight")).toBe("head"); });
});
