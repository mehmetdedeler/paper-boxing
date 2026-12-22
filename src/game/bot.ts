import { Defence } from "@shared/contact";
import type { ClientMsg, PunchMsg, ServerMsg } from "@shared/protocol";
import { ArmReader, calibrationFrom } from "@/tracking/arms";
import { Stamina } from "@shared/stamina";
import { natural, SimBoxer, type SimMove } from "@/tracking/simBoxer";
import { HIT_WAIT } from "./config";

type Blow = [hand: "L" | "R", move: SimMove, low?: boolean];
/** Series that real boxers use. The coach is right-handed: L is the front hand. */
const SERIES: Blow[][] = [
  [["L", "straight"]], [["L", "straight"], ["L", "straight"]], [["L", "straight"], ["R", "straight"]], [["L", "straight"], ["R", "straight"], ["L", "hook"]], [["L", "body", true]], [["L", "straight"], ["R", "body", true]],
  [["L", "hook", true], ["L", "hook"]], [["R", "uppercut"], ["L", "hook"]], [["R", "overhand"]], [["L", "straight"], ["R", "overhand"]], [["R", "uppercut", true], ["L", "hook"]], [["R", "straight"], ["L", "hook"], ["R", "straight"]], [["L", "hook"]], [["R", "hook", true]],
];
/** Practice rival. It moves like a real player, sends the same messages, and the same contact rules decide its blocks. */
export class Bot {
  private sim = new SimBoxer(); private reader: ArmReader; private send: (m: ClientMsg) => void = () => {}; private defence = new Defence();
  private timer: ReturnType<typeof setInterval>; private seq = 0; private id = 0; private next = 0; private guardUntil = 0; private guard: "high" | "low" = "high"; private dodgeUntil = 0; private dodge: [number, number] = [0, 0]; private phase = "lobby"; private plan: Blow[] = []; private stepUntil = 0; private place = 0; private energy = new Stamina(); private restUntil = 0;
  constructor() {
    this.reader = new ArmReader(calibrationFrom([this.sim.frame(performance.now())]));
    this.timer = setInterval(() => this.step(), 33);
  }
  attach(send: (m: ClientMsg) => void) { this.send = send; }
  onMessage(m: ServerMsg) {
    if (m.t === "room") {
      if (m.phase === "fight" && this.phase !== "fight") { this.next = performance.now() + 1400; this.energy.reset(performance.now()); this.restUntil = 0; }
      this.phase = m.phase;
      const bot = m.players.find((p) => p.side === m.you), human = m.players.find((p) => p.side !== m.you);
      if ((m.phase === "lobby" || m.phase === "result") && human?.ready && !bot?.ready) queueMicrotask(() => this.send({ t: "ready", ready: true }));
    } else if (m.t === "punch") this.react(m);
  }
  /** It sees some punches in time. Then it covers the right place, or it moves the head away. */
  private react(m: PunchMsg) {
    const now = performance.now(), luck = Math.random() + (now < this.restUntil ? 0.25 : 0); // a tired coach reacts late
    if (luck < 0.3) { this.guard = m.target === "body" ? "low" : "high"; this.guardUntil = now + 520; }
    else if (luck < 0.36) { this.place = -0.36; this.stepUntil = now + 500; } // a step back
    else if (luck < 0.44 && m.target === "head") { this.dodge = m.kind === "hook" ? [0, 1] : [Math.random() < 0.5 ? 1 : -1, 0.3]; this.dodgeUntil = now + 380; }
    setTimeout(() => { const outcome = this.defence.judge(m, performance.now()); if (outcome === "body") this.energy.bodyHit(performance.now()); this.send({ t: "hit", id: m.id, outcome }); }, HIT_WAIT);
  }
  private step() {
    const now = performance.now(), s = this.sim;
    // Low energy: the coach stops, lets the arms hang and breathes. This is the best moment to attack.
    if (this.energy.value < 28 && now > this.restUntil) this.restUntil = now + 2600 + Math.random() * 900;
    const rest = now < this.restUntil, guards = now < this.guardUntil; s.down = (rest || this.phase !== "fight") && !guards ? [true, true] : [false, false]; this.energy.step(now, s.down[0] ? "down" : guards ? "guard" : "open");
    if (this.phase === "fight" && now > this.next && !rest) {
      if (!this.plan.length) this.plan = [...SERIES[Math.floor(Math.random() * SERIES.length)]];
      const [hand, move, low] = this.plan.shift()!; this.guardUntil = 0; s.blocking = s.low = false;
      // It steps in with the punch. Short punches need to be nearer. After the series it goes out again.
      this.place = (move === "straight" ? 0.06 : 0.16) + Math.random() * 0.1; this.stepUntil = now + 700;
      s.punch(hand, 95 + Math.random() * 60, move, natural(move, low));
      this.next = now + (this.plan.length ? 430 + Math.random() * 180 : 1100 + Math.random() * 1700);
    } else { const on = now < this.guardUntil; s.blocking = on && this.guard === "high"; s.low = on && this.guard === "low"; }
    s.near = now < this.stepUntil ? this.place : 0.09 * Math.sin(now / 900) - 0.05; // it never stands still
    const away = now < this.dodgeUntil; s.sway = away ? this.dodge[0] * 3 : Math.sin(now / 1300) * 0.8; s.duck = away ? this.dodge[1] : 0;
    const { pose, punches } = this.reader.read(s.frame(now), now); this.defence.add(pose, now);
    this.send({ t: "pose", seq: this.seq++, ...pose });
    if (this.phase === "fight") for (const p of punches) { const q = { ...p, power: p.power * 0.75, rear: p.hand === "R" }; this.send({ t: "punch", id: `bot-${this.id++}`, ...q, ...this.energy.punch(q, now) }); }
  }
  stop() { clearInterval(this.timer); }
}
