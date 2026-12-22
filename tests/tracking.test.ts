import { describe, expect, it } from "vitest";
import { ArmReader, calibrationFrom, mirrorPose, mirrorPts, type PunchEvent } from "@/tracking/arms";
import { elbowAngle } from "@/tracking/geometry";
import { see, SimBoxer } from "@/tracking/simBoxer";
import webcam from "./fixtures/webcam.json";
import { SHL, SHR, WRL, WRR, type RawFrame } from "@/tracking/types";

const v = (x: number, y: number, z = 0) => ({ x, y, z, v: 1 });
function run(make: (sim: SimBoxer, t: number) => void, ms: number, change: (f: RawFrame, t: number) => RawFrame = (f) => f, step = 33) {
  const sim = new SimBoxer(), cal = calibrationFrom([sim.frame(0)]), reader = new ArmReader(cal);
  const punches: PunchEvent[] = []; let last = reader.read(sim.frame(1), 1).pose; const poses = [last];
  for (let t = step; t < ms; t += step) {
    make(sim, t);
    const r = reader.read(change(sim.frame(t), t), t); punches.push(...r.punches); last = r.pose; poses.push(last);
  }
  return { punches, last, poses };
}
const once = (at: number, f: () => void) => { let done = false; return (t: number) => { if (!done && t >= at) { done = true; f(); } }; };

describe("points", () => {
  it("measures the elbow", () => {
    expect(elbowAngle(v(0, 0), v(1, 0), v(2, 0))).toBeCloseTo(180);
    expect(elbowAngle(v(0, 0), v(1, 0), v(1, 1))).toBeCloseTo(90);
  });
  it("uses body units: the shoulders are 1 unit apart", () => {
    const { last } = run(() => {}, 600);
    expect(last.pts[SHL][0] - last.pts[SHR][0]).toBeCloseTo(1, 1);
  });
  it("keeps left and right correct in both views", () => {
    const { last } = run(() => {}, 600);
    expect(last.pts[WRR][0]).toBeLessThan(0);              // rival view: their right glove is on my left
    expect(mirrorPts(last.pts)[WRR][0]).toBeGreaterThan(0); // my view: my right glove is on my right
    expect(last.pts[WRL][0]).toBeGreaterThan(0);
  });
});

describe("copying the arms", () => {
  /** Turns the whole picture, like a body that leans to the side. */
  const lean = (f: RawFrame, a: number): RawFrame => {
    const turn = <T extends { x: number; y: number }>(p: T): T => { const x = (p.x - 0.5) * f.aspect, y = p.y - 0.5; return { ...p, x: 0.5 + (x * Math.cos(a) - y * Math.sin(a)) / f.aspect, y: 0.5 + x * Math.sin(a) + y * Math.cos(a) }; };
    return { ...f, image: f.image.map(turn), hands: f.hands.map(turn) };
  };
  it("does not call a fast lean to the side a punch", () => {
    for (const way of [1, -1]) expect(run(() => {}, 2500, (f, t) => lean(f, way * 0.6 * Math.min(1, Math.max(0, (t - 500) / 200)))).punches).toEqual([]);
  });
  it("a small mistake of the hand model does not move the arm", () => {
    const { last } = run(() => {}, 900, (f) => { f.hands[0].y -= 0.05; return f; }), plain = run(() => {}, 900).last;
    expect(last.pts[WRL][1]).toBeCloseTo(plain.pts[WRL][1], 1); expect(last.pts[WRR][1]).toBeCloseTo(plain.pts[WRR][1], 1);
  });
  it("does not jump when the hand model loses a hand", () => {
    const { poses } = run(() => {}, 1500, (f, t) => { if (t > 700) f.hands = f.hands.slice(1); return f; });
    for (let i = 12; i < poses.length; i++) expect(Math.abs(poses[i].pts[WRL][1] - poses[i - 1].pts[WRL][1])).toBeLessThan(0.05);
  });
  it("gives each hand to the correct arm, even with a wrong label", () => {
    const { last } = run(() => {}, 900, (f) => { f.hands.forEach((h) => { h.label = "L"; }); f.hands.reverse(); return f; });
    expect(last.pts[WRL][0]).toBeGreaterThan(0.2); expect(last.pts[WRR][0]).toBeLessThan(-0.2);
  });
  it("follows the fist with little delay", () => {
    let sim!: SimBoxer; const go = once(600, () => { sim.blocking = true; }), { poses } = run((s, t) => { sim = s; go(t); }, 1500);
    const top = poses.at(-1)!.pts[WRL][1], start = poses[15].pts[WRL][1], at = poses.findIndex((p, i) => i > 18 && p.pts[WRL][1] < start + (top - start) * 0.6);
    expect((at - 19) * 33).toBeLessThanOrEqual(135); // the movement itself needs about 45 ms for this part
  });
  it("mirrors a pose: my right hand becomes the hand on the right side", () => {
    let sim!: SimBoxer; const go = once(500, () => sim.punch("R")), { poses } = run((s, t) => { sim = s; go(t); }, 700), p = poses.at(-1)!, m = mirrorPose(p);
    expect(m.reach).toEqual([p.reach[1], p.reach[0]]); expect(m.pts[WRL][0]).toBeCloseTo(-p.pts[WRR][0]); expect(m.pts[SHL][0]).toBeGreaterThan(0);
  });
});

describe("punches", () => {
  for (const hand of ["L", "R"] as const) for (const step of [33, 50])
    it(`finds one fast ${hand} punch toward the camera at ${Math.round(1000 / step)} pictures per second`, () => {
      let sim!: SimBoxer; const go = once(500, () => sim.punch(hand));
      const { punches } = run((s, t) => { sim = s; go(t); }, 1500, undefined, step);
      expect(punches.map((p) => p.hand)).toEqual([hand]);
    });
  for (const hidden of [1, 2]) for (const start of [500, 520])
    it(`finds the punch when the wrist hides for ${hidden} pictures (start ${start})`, () => {
      let sim!: SimBoxer, n = 0; const go = once(start, () => sim.punch("R"));
      const hide = (f: RawFrame, t: number) => { if (t > start + 20 && n < hidden) { n++; f.image[WRR].v = 0.1; f.hands = []; } return f; };
      expect(run((s, t) => { sim = s; go(t); }, 1500, hide).punches.map((p) => p.hand)).toEqual(["R"]);
    });
  it("finds a fast punch to the side", () => {
    const side = (f: RawFrame, t: number) => {
      const e = t < 500 ? 0 : t < 610 ? (t - 500) / 110 : t < 700 ? 1 : Math.max(0, 1 - (t - 700) / 200);
      f.world[WRR] = v(-0.18 - 0.05 - e * 0.45, -0.03, -0.1 * (1 - e)); f.world[4] = v(-0.18 - 0.1 - e * 0.17, 0.2 * (1 - e), -0.1 * (1 - e));
      see(f); return f;
    };
    expect(run(() => {}, 1400, side).punches.map((p) => p.hand)).toEqual(["R"]);
  });
  // From a quick jab to a slow push. Each one must count once.
  for (const out of [90, 150, 220, 300]) it(`finds a punch that takes ${out} ms`, () => {
    let sim!: SimBoxer; const go = once(500, () => sim.punch("R", out));
    expect(run((s, t) => { sim = s; go(t); }, 1800).punches.map((p) => p.hand)).toEqual(["R"]);
  });
  for (const wait of [0, 100, 250]) for (const hand of ["L", "R"] as const) it(`finds a ${hand} punch straight out of a block, after ${wait} ms`, () => {
    let sim!: SimBoxer; const open = once(1000, () => { sim.blocking = false; }), go = once(1000 + wait, () => sim.punch(hand));
    expect(run((s, t) => { sim = s; if (t < 1000) s.blocking = true; open(t); go(t); }, 2200, undefined, 25).punches.map((p) => p.hand)).toEqual([hand]);
  });
  it("ignores a slow stretch", () => {
    let sim!: SimBoxer; const go = once(500, () => sim.punch("R", 1400));
    expect(run((s, t) => { sim = s; go(t); }, 2600).punches).toEqual([]);
  });
  it("ignores shaking hands", () => {
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
    const shake = (f: RawFrame) => { for (const p of f.world) { p.x += rnd() * 0.03; p.y += rnd() * 0.03; p.z += rnd() * 0.05; } see(f); return f; };
    expect(run(() => {}, 30_000, shake).punches).toEqual([]);
  });
  it("ignores arms that drop down", () => {
    const drop = (f: RawFrame, t: number) => {
      const e = Math.min(1, Math.max(0, (t - 500) / 200));
      for (const [s, w, el, x] of [[1, 5, 3, 0.18], [2, 6, 4, -0.18]]) {
        f.world[w] = v(x, 0.0 + e * 0.52, -0.24 * (1 - e)); f.world[el] = v(x, 0.24 + e * 0.02, -0.05); void s;
      }
      see(f);
      return f;
    };
    expect(run(() => {}, 1500, drop).punches).toEqual([]);
  });
  it("finds each punch in a fast series", () => {
    let n = 0;
    const { punches } = run((s, t) => { if (t > 500 + n * 420 && n < 8) { s.punch(n % 2 ? "L" : "R"); n++; } }, 4500);
    expect(punches.length).toBe(8);
  });
  it("moves reach from guard to a full punch", () => {
    let sim!: SimBoxer; const go = once(500, () => sim.punch("R"));
    const { poses } = run((s, t) => { sim = s; go(t); }, 1500);
    expect(Math.max(...poses.map((p) => p.reach[1]))).toBeGreaterThan(0.8);
    expect(poses.at(-1)!.reach[1]).toBeLessThan(0.3);
  });
});

describe("block and lost points", () => {
  it("sees a block and an open guard", () => {
    expect(run((s) => { s.blocking = true; }, 800).last.block).toBe(true);
    expect(run(() => {}, 800).last.block).toBe(false);
  });
  it("does not call a fast block a punch", () => {
    let n = 0; expect(run((s, t) => { s.blocking = Math.floor(t / 500) % 2 === 1; n++; }, 6000).punches).toEqual([]); expect(n).toBeGreaterThan(100);
  });
  it("goes back to guard when the camera loses the player", () => {
    const { last } = run((s) => { s.blocking = true; }, 2500, (f, t) => { if (t > 800) { f.image.forEach((p) => (p.v = 0)); f.hands = []; } return f; });
    expect(last.block).toBe(false);
    expect(last.pts[WRL][1]).toBeCloseTo(-0.15, 1);
  });
});

describe("generated webcam pictures through the real arm model", () => {
  // Four generated pictures of an invented person, shown in turn: right punch, left punch, block, again and again.
  it("finds every punch with the correct hand, and the blocks", () => {
    const frames = webcam.frames as RawFrame[], first = frames[0].at, reader = new ArmReader(calibrationFrom(frames.filter((f) => f.at - first < 2500)));
    const events: string[] = []; let blocking = false;
    for (const f of frames) {
      const { pose, punches } = reader.read(f, f.at);
      events.push(...punches.map((p) => p.hand)); if (pose.block && !blocking) events.push("block"); blocking = pose.block;
    }
    const text = events.join(" ");
    expect(text.split("block").length - 1).toBeGreaterThanOrEqual(3);
    expect(text.startsWith("R L block R L block R L block")).toBe(true);
  });
});
