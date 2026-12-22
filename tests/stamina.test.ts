import { describe, expect, it } from "vitest";
import { Stamina } from "@shared/stamina";
import { RULES } from "@shared/rules";
const cross = { kind: "straight", rear: true, power: 0.8 } as const, jab = { ...cross, rear: false };
/** Punches again and again without a break. Gives the number of punches until the player is worn out. */
const flurry = (s: Stamina, p: typeof cross | typeof jab, gap = 400, from = 0) => { let n = 0; for (let t = from; !s.tired && n < 200; t += gap, n++) { s.step(t); s.punch(p, t); } return n; };
const rest = (s: Stamina, from: number, ms: number, hold: "down" | "guard" | "open") => { for (let t = from; t <= from + ms; t += 50) s.step(t, hold); return s.value; };
const worn = () => { const s = new Stamina(); s.reset(0); const n = flurry(s, cross); return { s, at: (n - 1) * 400 }; };
describe("energy", () => {
  it("ends after many punches without a break, and jabs last longer", () => {
    const a = new Stamina(), b = new Stamina(); a.reset(0); b.reset(0); const x = flurry(a, cross), y = flurry(b, jab); expect(x).toBeGreaterThan(9); expect(x).toBeLessThan(18); expect(y).toBeGreaterThan(x);
  });
  it("lasts a whole fight at the speed of a real champion", () => { const s = new Stamina(); s.reset(0); for (let t = 0; t < RULES.fightMs; t += 180_000 / 37.6) { rest(s, t, 4700, "guard"); s.punch(cross, t + 4700); expect(s.tired).toBe(false); } });
  it("comes back only in a break", () => {
    const { s, at } = worn(); expect(s.tired).toBe(true); for (let t = at; t < at + 6000; t += 400) { s.step(t); expect(s.punch(cross, t).tired).toBe(true); }
    expect(s.value).toBeLessThan(20); rest(s, at + 6000, 4000, "open"); expect(s.tired).toBe(false);
  });
  it("comes back fastest with hands down, and slowest behind a guard", () => { const v = (["down", "open", "guard"] as const).map((h) => { const { s, at } = worn(); return rest(s, at, 3000, h); }); expect(v[0]).toBeGreaterThan(v[1]); expect(v[1]).toBeGreaterThan(v[2]); });
  it("makes tired punches weaker, and a body punch takes energy", () => { const s = new Stamina(); s.reset(0); const p = s.punch(cross, 0).power; for (let i = 1; i < 6; i++) s.punch(cross, i * 300); expect(s.punch(cross, 2000).power).toBeLessThan(p * 0.85); const v = s.value; s.bodyHit(2100); expect(s.value).toBeLessThan(v); });
});
