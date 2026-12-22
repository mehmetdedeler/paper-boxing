import type { Outcome, PunchMsg } from "@shared/protocol";
import type { FightScene } from "@/scene3d/fight3d";
import { mirrorPose, type Thrown } from "@/tracking/arms";
import type { ArmPose } from "@/tracking/types";
import { Bot } from "./bot";
import { HIT_WAIT } from "./config";
import { sound } from "./sound";

/** Free practice in the waiting room. Nobody loses health, and nothing goes to the server. */
export class Warmup {
  private bot: Bot | null = null; private id = 0; private open = new Map<string, Thrown>(); private timers = new Set<ReturnType<typeof setTimeout>>();
  constructor(private kind: "mirror" | "coach", private scene: () => FightScene | null, private judge: (m: PunchMsg) => Outcome, private tell: (o: Outcome, mine: boolean, p: Omit<Thrown, "tired">) => void) {
    if (kind === "mirror") return;
    const bot = new Bot(); this.bot = bot;
    bot.attach((m) => {
      if (m.t === "pose") this.scene()?.pushRivalPose(m);
      else if (m.t === "punch") {
        this.scene()?.rivalSwing(m.hand, m.power, m.kind);
        this.later(() => { const outcome = this.judge(m); sound.land(outcome, m.power); this.tell(outcome, false, m); this.scene()?.iGotHit({ ...m, outcome, health: 100 }); }, HIT_WAIT);
      } else if (m.t === "hit") { const p = this.open.get(m.id); this.open.delete(m.id); if (p) this.land(p, m.outcome); }
    });
    const player = { name: "", ready: true, connected: true, health: 100 };
    bot.onMessage({ t: "room", code: "", you: "teal", phase: "fight", players: [{ ...player, side: "red" }, { ...player, side: "teal" }] });
  }
  /** My new pose and my punches. */
  mine(pose: ArmPose, punches: Thrown[]) {
    if (this.kind === "mirror") this.scene()?.pushRivalPose(mirrorPose(pose));
    for (const p of punches) if (this.bot) { const id = `warm-${this.id++}`; this.open.set(id, p); this.bot.onMessage({ t: "punch", id, ...p }); }
  }
  private land(p: Thrown, outcome: Outcome) { sound.land(outcome, p.power); this.tell(outcome, true, p); this.scene()?.rivalHit({ ...p, outcome, health: 100 }); }
  private later(f: () => void, ms: number) { const t = setTimeout(() => { this.timers.delete(t); f(); }, ms); this.timers.add(t); }
  stop() { this.bot?.stop(); for (const t of this.timers) clearTimeout(t); this.timers.clear(); }
}
