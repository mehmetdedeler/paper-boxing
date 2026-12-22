import { otherSide, type ClientMsg, type Phase, type PunchMsg, type ServerMsg, type Side, type Stats } from "./protocol.js";
import type { Look } from "./look.js";
import { damageFor, RULES } from "./rules.js";

interface Player {
  side: Side; name: string; token: string; ready: boolean; health: number; stats: Stats;
  send: ((m: ServerMsg) => void) | null; lostAt: number | null; lastPunchAt: number; look: Look | null;
}
const emptyStats = (): Stats => ({ landed: 0, blocked: 0, slipped: 0, thrown: 0 });

/** One fight room. It has no network code, so the server and practice mode both use it. */
export class Room {
  phase: Phase = "lobby";
  fight = 0;
  private players = new Map<Side, Player>();
  private punches = new Map<string, { p: PunchMsg; from: Side; at: number }>();
  private countdownLeft = 0;
  private leftMs: number = RULES.fightMs;
  private lastTick: number;
  private lastClock = 0;
  emptySince: number | null = null;

  constructor(readonly code: string, private now: () => number = Date.now) { this.lastTick = now(); }

  join(token: string, name: string, send: (m: ServerMsg) => void): Side | null {
    let p = [...this.players.values()].find((x) => x.token === token);
    if (!p) {
      const side: Side | null = !this.players.has("red") ? "red" : !this.players.has("teal") ? "teal" : null;
      if (!side) return null;
      p = { side, name, token, ready: false, health: RULES.health, stats: emptyStats(), send, lostAt: null, lastPunchAt: 0, look: null };
      this.players.set(side, p);
    }
    p.send = send; p.lostAt = null; p.name = name;
    this.emptySince = null;
    this.sendRoom();
    const seen = this.players.get(otherSide(p.side))?.look; if (seen) send({ t: "look", look: seen });
    if (this.phase === "fight") this.sendClock();
    return p.side;
  }

  /** The connection closed. In a fight the player gets time to come back. */
  drop(side: Side, send: (m: ServerMsg) => void) {
    const p = this.players.get(side);
    if (!p || p.send !== send) return; // a newer connection already took over
    p.send = null; p.lostAt = this.now();
    if (![...this.players.values()].some((x) => x.send)) this.emptySince = this.now();
    this.broadcast({ t: "left", side, graceMs: RULES.graceMs });
    this.sendRoom();
  }

  leave(side: Side) {
    if (!this.players.has(side)) return;
    if (this.phase === "fight" || this.phase === "countdown") this.end(otherSide(side), "left");
    this.players.delete(side);
    const rest = this.players.get(otherSide(side));
    if (rest) rest.ready = false; else this.emptySince = this.now();
    if (this.phase !== "result") this.phase = "lobby";
    this.sendRoom();
  }

  handle(side: Side, m: ClientMsg) {
    const p = this.players.get(side);
    if (!p) return;
    const rival = this.players.get(otherSide(side));
    switch (m.t) {
      case "ping": p.send?.({ t: "pong", at: m.at }); break;
      case "leave": this.leave(side); break;
      case "ready":
        if (this.phase === "fight" || this.phase === "countdown") return;
        p.ready = m.ready;
        if (p.ready && rival?.ready && rival.send) this.start(); else this.sendRoom();
        break;
      case "look": p.look = m.look; rival?.send?.({ t: "look", look: m.look }); break;
      case "pose": rival?.send?.(m); break;
      case "punch": {
        const t = this.now();
        if (this.phase !== "fight" || this.paused || this.punches.has(m.id) || t - p.lastPunchAt < RULES.minPunchGapMs) return;
        p.lastPunchAt = t; p.stats.thrown++;
        this.punches.set(m.id, { p: m, from: side, at: t });
        rival?.send?.(m);
        break;
      }
      case "hit": {
        // Only the player who got hit may answer, and only once for each punch.
        const e = this.punches.get(m.id);
        if (this.phase !== "fight" || !e || e.from === side || !rival) return;
        this.punches.delete(m.id);
        if (this.now() - e.at > 2000) return;
        const damage = damageFor({ ...e.p, outcome: m.outcome });
        p.health = Math.max(0, p.health - damage);
        if (m.outcome === "block") p.stats.blocked++; else if (m.outcome === "miss") p.stats.slipped++; else rival.stats.landed++;
        this.broadcast({ t: "hit", id: m.id, target: side, hand: e.p.hand, kind: e.p.kind, rear: e.p.rear, power: e.p.power, ...(e.p.aim && { aim: e.p.aim }), outcome: m.outcome, damage, health: p.health });
        if (p.health === 0) this.end(rival.side, "knockout");
        break;
      }
    }
  }

  tick() {
    const t = this.now(), dt = t - this.lastTick;
    this.lastTick = t;
    for (const p of [...this.players.values()]) {
      if (p.lostAt !== null && t - p.lostAt > RULES.graceMs) this.leave(p.side);
    }
    if (this.paused) { if (t - this.lastClock > 1000) this.sendClock(); return; }
    if (this.phase === "countdown") {
      this.countdownLeft -= dt;
      if (this.countdownLeft <= 0) { this.phase = "fight"; this.sendRoom(); this.sendClock(); }
    } else if (this.phase === "fight") {
      this.leftMs -= dt;
      if (t - this.lastClock >= 1000) this.sendClock();
      if (this.leftMs <= 0) {
        const r = this.players.get("red")?.health ?? 0, b = this.players.get("teal")?.health ?? 0;
        this.end(r === b ? null : r > b ? "red" : "teal", "time");
      }
    }
  }

  get isFull() { return this.players.size === 2; }
  private get paused() {
    return (this.phase === "fight" || this.phase === "countdown") && [...this.players.values()].some((p) => !p.send);
  }
  private start() {
    this.fight++;
    this.phase = "countdown"; this.countdownLeft = RULES.countdownMs; this.leftMs = RULES.fightMs;
    this.punches.clear();
    for (const p of this.players.values()) { p.ready = false; p.health = RULES.health; p.stats = emptyStats(); }
    this.sendRoom();
    this.broadcast({ t: "start", fight: this.fight, countdownMs: RULES.countdownMs });
  }
  private end(winner: Side | null, reason: "knockout" | "time" | "left") {
    this.phase = "result";
    this.broadcast({ t: "end", winner, reason, stats: {
      red: this.players.get("red")?.stats ?? emptyStats(), teal: this.players.get("teal")?.stats ?? emptyStats() } });
    this.sendRoom();
  }
  private sendClock() { this.lastClock = this.now(); this.broadcast({ t: "clock", leftMs: Math.max(0, this.leftMs), paused: this.paused }); }
  private sendRoom() {
    const players = [...this.players.values()].map((p) => ({ side: p.side, name: p.name, ready: p.ready, connected: !!p.send, health: p.health }));
    for (const p of this.players.values()) p.send?.({ t: "room", code: this.code, you: p.side, phase: this.phase, players });
  }
  private broadcast(m: ServerMsg) { for (const p of this.players.values()) p.send?.(m); }
}
