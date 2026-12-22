import type { Punch } from "./protocol.js";
import { styleOf } from "./rules.js";

/** The energy of one player. Punches use it. Only a real break brings it back fast. */
export const STAMINA = {
  max: 100,
  /** A hard punch costs the full number. A light one costs 60 percent of it. */
  cost: { jab: 6, cross: 9, hook: 11, uppercut: 11, overhand: 12 },
  /** A punch in the air, and a punch that I take to the body. */
  miss: 3, bodyShot: 9,
  /** Energy for each second: while boxing, after a short break, and after a long break. */
  boxing: 2, rest: 15, longRest: 25, restMs: 900, longRestMs: 2600,
  /** Hands down is the best rest, but nothing covers the head. Holding the arms up makes them tired. */
  handsDown: 1.4, guarding: 0.65,
  /** At zero the player is worn out, and stays worn out until this much is back. */
  recovered: 40,
} as const;
export type Hold = "down" | "guard" | "open";

export class Stamina {
  value: number = STAMINA.max; tired = false; private lastEffort = -1e9; private at = 0;
  reset(now: number) { this.value = STAMINA.max; this.tired = false; this.lastEffort = -1e9; this.at = now; }
  step(now: number, hold: Hold = "open") {
    const s = Math.min(1000, Math.max(0, now - this.at)) / 1000, S = STAMINA, still = now - this.lastEffort; this.at = now;
    const rate = still < S.restMs ? S.boxing : (still < S.longRestMs ? S.rest : S.longRest) * (hold === "down" ? S.handsDown : hold === "guard" ? S.guarding : 1);
    this.value = Math.min(S.max, this.value + rate * s); if (this.tired && this.value >= S.recovered) this.tired = false;
  }
  /** Pays for a punch. A player with less energy hits less hard. A worn out player hits very softly, and the break starts again. */
  punch(p: Pick<Punch, "kind" | "rear" | "power">, now: number): { power: number; tired: boolean } {
    const was = this.tired, power = p.power * (0.55 + 0.45 * (this.value / STAMINA.max)); this.lastEffort = now;
    if (!was) this.use(STAMINA.cost[styleOf(p)] * (0.6 + 0.4 * p.power));
    return { power, tired: was };
  }
  missed() { this.use(STAMINA.miss); }
  bodyHit(now: number) { this.use(STAMINA.bodyShot); this.lastEffort = now; }
  private use(n: number) { this.value = Math.max(0, this.value - n); if (this.value <= 0) this.tired = true; }
}
