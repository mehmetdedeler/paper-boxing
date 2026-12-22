import type { Outcome, PunchKind } from "./protocol.js";
/** Fight numbers used by the server and the app. */
export const RULES = {
  health: 100,
  fightMs: 90_000,
  countdownMs: 3_000,
  graceMs: 10_000,
  /**
   * Damage of the hardest punch to the head. In studies of amateur boxers the rear straight hits about 1.45 times as hard as the jab,
   * and the rear hook about 1.6 times. We found no force number for the uppercut, so it is the same as the hook.
   */
  damage: { jab: 4, cross: 5.8, hook: 6.4, uppercut: 6.4, overhand: 6.4, lightest: 0.4, body: 0.55, block: 0.12, tired: 0.25 },
  minPunchGapMs: 120,
} as const;

export type Style = "jab" | "cross" | "hook" | "uppercut" | "overhand";
/** A straight punch of the front hand is a jab. One of the rear hand is a cross. */
export const styleOf = (p: { kind: PunchKind; rear: boolean }): Style => (p.kind === "straight" ? (p.rear ? "cross" : "jab") : p.kind);
/** Harder punches do more damage, without steps. The head hurts much more than the body. */
export function damageFor(p: { power: number; tired: boolean; kind: PunchKind; rear: boolean; outcome: Outcome }): number {
  if (p.outcome === "miss") return 0;
  const D = RULES.damage, full = D[styleOf(p)] * (D.lightest + (1 - D.lightest) * p.power) * (p.tired ? D.tired : 1);
  return Math.max(1, Math.round(full * (p.outcome === "block" ? D.block : p.outcome === "body" ? D.body : 1)));
}
export const damageLevel = (health: number): 0 | 1 | 2 | 3 => (health > 70 ? 0 : health > 40 ? 1 : health > 15 ? 2 : 3);
