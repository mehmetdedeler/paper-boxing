import { CONTACT, Defence, guardOf } from "@shared/contact";
import type { Outcome, PunchMsg, ServerMsg } from "@shared/protocol";
import { RULES, styleOf } from "@shared/rules";
import { Stamina } from "@shared/stamina";
import { OnlineConnection, PracticeConnection, type Connection } from "@/net/connection";
import { REST_POSE, type FightScene } from "@/scene3d/fight3d";
import { COACH_LOOK, DEFAULT_LOOK, type Look } from "@shared/look";
import { get, save, set, type InputKind, type Screen } from "@/state/store";
import { ArmReader, calibrationFrom, type Thrown } from "@/tracking/arms";
import { CameraError, CameraSource } from "@/tracking/camera";
import { natural, SimBoxer, type SimMove } from "@/tracking/simBoxer";
import { SHL, SHR, WRL, WRR, type ArmPose, type Calibration, type RawFrame } from "@/tracking/types";
import { Bot } from "./bot";
import { HIT_WAIT, POSE_RATE, TUNING } from "./config";
import { sound, unlockSound } from "./sound";
import { Warmup } from "./warmup";

/** Keyboard punches: left hand, right hand. */
const KEYS: Record<string, ["L" | "R", SimMove]> = { KeyF: ["L", "straight"], KeyJ: ["R", "straight"], KeyD: ["L", "body"], KeyK: ["R", "body"], KeyS: ["L", "hook"], KeyL: ["R", "hook"], KeyR: ["L", "uppercut"], KeyU: ["R", "uppercut"], KeyE: ["L", "overhand"], KeyI: ["R", "overhand"] };

/** Joins the arms, the connection and the scene. */
class Game {
  camera: CameraSource | null = null; reader: ArmReader | null = null; lastFrame: RawFrame | null = null; pose: ArmPose = REST_POSE;
  punchLog: string[] = []; conn: Connection | null = null;
  private sim: SimBoxer | null = null; private bot: Bot | null = null; private scene: FightScene | null = null; private warmup: Warmup | null = null;
  private timers = new Set<ReturnType<typeof setInterval>>(); private inputTimer: ReturnType<typeof setInterval> | null = null; private offFrame: (() => void) | null = null;
  private stamina = new Stamina(); private lastKey = 0; private defence = new Defence(); private lastSend = 0; private seq = 0; private token = crypto.randomUUID(); private punchId = 0;
  private countTimer: ReturnType<typeof setInterval> | null = null;

  applySettings() {
    const s = get().settings;
    TUNING.punchSpeed = 3.7 - s.sensitivity * 0.3; // 5 gives 2.2
    TUNING.smoothing = 3.7 - s.smoothing * 0.3;     // 5 gives 2.2
    this.scene?.setView(s.view); save();
  }

  // ---- arms ----
  async startCamera(): Promise<void> {
    this.stopInput(); const cam = new CameraSource(); this.camera = cam;
    try { await cam.start(get().settings.cameraId || undefined); }
    catch (e) {
      cam.stop(); if (this.camera === cam) this.camera = null;
      if (get().settings.cameraId && e instanceof CameraError && e.message.startsWith("We cannot find")) { set((s) => ({ settings: { ...s.settings, cameraId: "" } })); return this.startCamera(); }
      throw e;
    }
    this.offFrame = cam.onFrame((f) => { this.lastFrame = f; this.scene?.armsFirst(cam.ms); if (this.reader) this.read(f); });
  }
  /** Learns the player's size while they hold their fists up. */
  async calibrate(onProgress: (p: number, hint: string) => void, signal: AbortSignal) {
    const good: RawFrame[] = []; let started = 0, lastGood = 0, handless = 0;
    this.reader = null;
    return new Promise<void>((ok, no) => {
      // Then the hands go down. This is the start position of each fight. A player who does not do it can go on too.
      const lower = () => {
        const from = performance.now(); let down = 0;
        const end = this.camera?.onFrame(() => {
          const now = performance.now(), low = this.pose.pts[WRL][1] > 0.75 && this.pose.pts[WRR][1] > 0.75; down = low ? down || now : 0;
          onProgress(0.9, "Now let both arms hang at your sides."); if ((down && now - down > 500) || now - from > 5000) { end?.(); onProgress(1, ""); ok(); }
        });
        signal.addEventListener("abort", () => end?.());
      };
      const off = this.camera?.onFrame((f) => {
        const now = performance.now(), noHands = calibrationHint(f, false) === null; handless = noHands ? handless || now : 0;
        // Boxing gloves hide the hands from the hand model. Then the body model alone is enough.
        const hint = calibrationHint(f, !handless || now - handless < 4000);
        // One bad picture does not start the check again. Only half a second of bad pictures does.
        if (hint) { if (started && now - lastGood < 500) return; good.length = 0; started = 0; onProgress(0, hint); return; }
        if (!started) started = now; lastGood = now;
        good.push(f!); const p = Math.min(1, (now - started) / 2200); onProgress(p * 0.8, "Good. Hold still.");
        if (p >= 1 && good.length >= 10) { off?.(); this.useCalibration(calibrationFrom(good)); lower(); }
      });
      if (!off) { no(new CameraError("The camera is off.")); return; }
      signal.addEventListener("abort", () => { off(); no(new DOMException("stopped", "AbortError")); });
    });
  }
  /** Saves the arm points in a file, to make the arm reader better. No pictures and no video. */
  async recordPoints(ms: number) {
    const frames: RawFrame[] = [], off = this.camera?.onFrame((f) => { if (f) frames.push(f); }); if (!off) return;
    await new Promise((ok) => setTimeout(ok, ms)); off();
    const url = URL.createObjectURL(new Blob([JSON.stringify({ frames })], { type: "application/json" })), a = document.createElement("a");
    a.href = url; a.download = "boxing-points.json"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  private useCalibration(c: Calibration) { this.reader = new ArmReader(c); }
  startKeyboard() {
    this.stopInput(); const sim = new SimBoxer(); this.sim = sim; this.lastKey = 0;
    this.useCalibration(calibrationFrom([sim.frame(performance.now())]));
    // The hands hang down until a key is used, and again after a short time without keys.
    this.inputTimer = setInterval(() => { const idle = performance.now() - this.lastKey > 1800 && !sim.blocking && !sim.low; if (idle) sim.down = [true, true]; else if (performance.now() - this.lastKey > 400) sim.down = [false, false]; const f = sim.frame(performance.now()); this.lastFrame = f; this.read(f); }, 1000 / 40);
    addEventListener("keydown", this.key); addEventListener("keyup", this.key);
  }
  private key = (e: KeyboardEvent) => {
    if (!this.sim || (e.target instanceof HTMLElement && e.target.closest("input,[role=dialog]"))) return;
    const down = e.type === "keydown";
    if (e.code === "Space" && (get().screen === "lobby" || (get().screen === "fight" && !get().result))) { this.sim.blocking = down; e.preventDefault(); }
    else if (e.code === "ArrowLeft") this.sim.sway = down ? 1 : 0; else if (e.code === "ArrowRight") this.sim.sway = down ? -1 : 0;
    else if (e.code === "ArrowDown") { this.sim.duck = down ? 1 : 0; e.preventDefault(); } else if (e.code === "KeyB") this.sim.low = down;
    else if (e.code === "KeyW") this.sim.near = down ? 0.28 : 0; else if (e.code === "KeyX") this.sim.near = down ? -0.42 : 0;
    else if (down && !e.repeat && KEYS[e.code]) {
      const [hand, move] = KEYS[e.code], k = hand === "L" ? 0 : 1, sim = this.sim, hung = sim.down[k], shape = natural(move, move === "body" || (e.shiftKey && move !== "straight" && move !== "overhand")); sim.down[k] = false; this.lastKey = performance.now();
      // An uppercut starts at the belly, so a hanging hand comes up first.
      if (hung && move === "uppercut") this.later(() => sim.punch(hand, 110, move, shape), 430); else sim.punch(hand, 110, move, shape);
    }
  };
  stopInput() {
    this.offFrame?.(); this.offFrame = null; this.camera?.stop(); this.camera = null; this.sim = null; this.reader = null; this.lastFrame = null;
    if (this.inputTimer) clearInterval(this.inputTimer); this.inputTimer = null; removeEventListener("keydown", this.key); removeEventListener("keyup", this.key);
  }
  private read(f: RawFrame | null) {
    const now = performance.now(), { pose, punches } = this.reader!.read(f, now); this.pose = pose; this.scene?.setMyPose(pose);
    this.defence.add(pose, now);
    const s = get(), guard = guardOf(pose); if (s.guard.head !== guard.head || s.guard.body !== guard.body) set({ guard, blocking: guard.head || guard.body });
    const down = pose.pts[WRL][1] > 0.75 && pose.pts[WRR][1] > 0.75, using = this.warmup ? s.warmup === "coach" : s.phase === "fight" && !s.paused;
    if (using) this.stamina.step(now, down ? "down" : guard.head || guard.body ? "guard" : "open");
    // Each punch takes energy. With less energy the punch is weaker.
    const thrown: Thrown[] = punches.map((p) => { const q = { ...p, rear: p.hand !== s.settings.front }; return { ...q, ...(using ? this.stamina.punch(q, now) : { tired: false }) }; });
    if (Math.abs(s.energy - this.stamina.value) > 0.7 || s.tired !== this.stamina.tired) set({ energy: this.stamina.value, tired: this.stamina.tired });
    if (this.warmup) {
      this.warmup.mine(pose, thrown);
      for (const p of thrown) { this.punchLog = [`${p.hand} ${p.kind} ${p.target} ${p.power.toFixed(2)}`, ...this.punchLog].slice(0, 8); sound.swing(); this.scene?.mySwing(p.hand, p.power, p.kind); }
    }
    if (s.screen !== "fight") return;
    if (now - this.lastSend >= 1000 / POSE_RATE - 4) { this.lastSend = now; this.conn?.send({ t: "pose", seq: this.seq++, ...pose }); }
    for (const p of thrown) {
      this.punchLog = [`${p.hand} ${p.kind} ${p.target} ${p.power.toFixed(2)}`, ...this.punchLog].slice(0, 8); sound.swing(); this.scene?.mySwing(p.hand, p.power, p.kind);
      if (s.phase !== "fight" || s.paused || s.lost) continue;
      this.conn?.send({ t: "punch", id: `${this.token.slice(0, 8)}-${this.punchId++}`, ...p });
    }
  }

  // ---- practice while waiting ----
  startWarmup(kind: "mirror" | "coach") {
    this.stopWarmup(); this.stamina.reset(performance.now()); set({ warmup: kind, energy: 100, tired: false }); this.scene?.reset(get().me, kind === "mirror");
    void this.scene?.dress("rival", COACH_LOOK); this.warmup = new Warmup(kind, () => this.scene, this.judge, this.tell);
  }
  stopWarmup() { this.warmup?.stop(); this.warmup = null; }

  // ---- play ----
  connect(mode: "online" | "practice", code: string | null) {
    this.conn?.close(); this.bot?.stop(); this.bot = null; this.token = crypto.randomUUID();
    this.rivalLook = null; set({ mode, connecting: mode === "online", error: null, players: [], result: null, phase: "lobby", code: null, lost: false, countdown: null });
    const h = {
      onMessage: (m: ServerMsg) => this.receive(m),
      onLost: () => { if (get().screen !== "home") set({ lost: true }); },
      onFailed: (reason: string) => { this.toHome(); set({ error: reason }); },
    };
    const name = get().name.trim() || "Player";
    if (mode === "practice") { this.bot = new Bot(); this.conn = new PracticeConnection(name, h, this.bot); if (this.scene) this.ready(true); }
    else this.conn = new OnlineConnection(code, name, this.token, h);
  }
  ready(ready: boolean) { unlockSound(); setTimeout(() => this.conn?.send({ t: "ready", ready }), get().mode === "practice" ? 60 : 0); }
  toHome() {
    this.stopWarmup();
    this.conn?.close(); this.conn = null; this.bot?.stop(); this.bot = null; this.stopInput(); this.stopCount();
    for (const t of this.timers) clearTimeout(t); this.timers.clear();
    history.replaceState(null, "", location.pathname + keepQuery());
    set({ screen: "home", code: null, players: [], result: null, phase: "lobby", joinCode: null, connecting: false, lost: false, countdown: null });
  }
  setScene(s: FightScene | null) { this.scene = s; if (s) { s.setView(get().settings.view); void s.dress("me", get().look); this.dressRival(); s.reset(get().me); s.setMyPose(this.pose); if (get().mode === "practice" && get().phase === "lobby") this.ready(true); } }
  get sceneFps() { return this.scene?.fps ?? 0; }

  /** What a punch does to me: the 3D place of my gloves, arms and head decides. */
  private judge = (m: PunchMsg): Outcome => this.defence.judge(m, performance.now());
  private callId = 0;
  private tell = (o: Outcome, mine: boolean, p: Pick<Thrown, "kind" | "rear" | "aim">) => {
    const name = { jab: "Jab", cross: "Cross", hook: "Hook", uppercut: "Uppercut", overhand: "Overhand" }[styleOf(p)];
    const text = o === "block" ? (mine ? "They blocked it" : "You blocked it") : o === "miss" ? (mine ? (p.aim && p.aim[1] < -1 ? "Too high" : p.aim && p.aim[1] > CONTACT.belt ? "Too low" : "You missed") : "You avoided it") : `${name} to the ${o === "body" && p.aim ? (p.aim[1] < 0.5 ? "chest" : "belly") : o}`;
    set({ call: { text, good: mine ? o === "head" || o === "body" : o === "block" || o === "miss", id: this.callId++ } });
  };
  /** The friend's fighter. The coach has its own look. */
  private rivalLook: Look | null = null;
  private dressRival() { if (!this.warmup) void this.scene?.dress("rival", get().mode === "practice" ? COACH_LOOK : this.rivalLook ?? DEFAULT_LOOK); }
  private sendLook() { const { look, shareFace, mode } = get(); if (mode === "online") this.conn?.send({ t: "look", look: shareFace ? look : { ...look, face: null } }); }

  private receive(m: ServerMsg) {
    const s = get();
    switch (m.t) {
      case "room":
        if (s.connecting || s.lost) queueMicrotask(() => this.sendLook());
        if (this.warmup && m.you !== s.me) queueMicrotask(() => this.scene?.reset(m.you, get().warmup === "mirror"));
        set({ code: m.code, me: m.you, phase: m.phase, players: m.players, connecting: false, lost: false });
        if (s.mode === "online" && s.screen !== "home") {
          const q = keepQuery(); history.replaceState(null, "", `${location.pathname}?room=${m.code}${q ? "&" + q.slice(1) : ""}`);
        }
        break;
      case "start":
        this.stopWarmup();
        this.stamina.reset(performance.now()); this.punchLog = [];
        set({ screen: "fight", result: null, energy: 100, tired: false, leftMs: RULES.fightMs, paused: false, countdown: Math.ceil(m.countdownMs / 1000) });
        this.dressRival(); this.scene?.reset(get().me, false, true); this.count(m.countdownMs);
        break;
      case "look": this.rivalLook = m.look; this.dressRival(); break;
      case "clock": set({ leftMs: m.leftMs, paused: m.paused }); break;
      case "pose": this.scene?.pushRivalPose(m); break;
      case "punch": {
        this.scene?.rivalSwing(m.hand, m.power, m.kind);
        this.later(() => this.conn?.send({ t: "hit", id: m.id, outcome: this.judge(m) }), HIT_WAIT);
        break;
      }
      case "hit": {
        set({ players: s.players.map((p) => (p.side === m.target ? { ...p, health: m.health } : p)) });
        sound.land(m.outcome, m.power); this.tell(m.outcome, m.target !== s.me, m);
        if (m.target === s.me) { this.scene?.iGotHit(m); if (m.outcome === "body") this.stamina.bodyHit(performance.now()); if (m.outcome === "head" || m.outcome === "body") set({ hurtAt: Date.now() }); }
        else { if (m.outcome === "miss") this.stamina.missed(); this.scene?.rivalHit(m); }
        break;
      }
      case "end": {
        this.stopCount(); sound.bell(3);
        const { me } = s; this.scene?.finish(m.winner === null ? null : m.winner === me, m.reason === "knockout");
        set({ countdown: null });
        this.later(() => { if (get().phase === "result" || get().phase === "lobby") set({ result: m }); }, m.reason === "knockout" ? 2300 : 900);
        break;
      }
      case "left": case "error": case "pong": break;
    }
  }
  private later(f: () => void, ms: number) { const t = setTimeout(() => { this.timers.delete(t); f(); }, ms); this.timers.add(t); }
  private count(ms: number) {
    this.stopCount(); const end = performance.now() + ms; sound.tick();
    this.countTimer = setInterval(() => {
      const left = end - performance.now(), n = Math.ceil(left / 1000), old = get().countdown;
      if (left <= -600) { this.stopCount(); set({ countdown: null }); } else if (n !== old && n >= 0) { set({ countdown: n }); if (n > 0) sound.tick(); else sound.bell(); }
    }, 50);
  }
  private stopCount() { if (this.countTimer) clearInterval(this.countTimer); this.countTimer = null; }
}
export function calibrationHint(f: RawFrame | null, needHands = true): string | null {
  if (!f || f.image[0].v < 0.5) return "Sit or stand so the camera sees your face.";
  if (f.image[SHL].v < 0.6 || f.image[SHR].v < 0.6) return "Move back. We must see both shoulders.";
  const w = Math.abs(f.image[SHL].x - f.image[SHR].x);
  if (w > 0.56) return "Move back a little."; if (w < 0.12) return "Come closer.";
  if (f.image[WRL].v < 0.5 || f.image[WRR].v < 0.5) return "Hold both fists up, in the picture.";
  const chest = f.image[SHL].y + w * f.aspect * 0.75;
  if (f.image[WRL].y > chest || f.image[WRR].y > chest) return "Raise your fists to your chin.";
  if (needHands && f.hands.length < 2) return "Turn your fists a little, so the camera sees both hands.";
  return null;
}
function keepQuery() {
  const q = new URLSearchParams(location.search), out = new URLSearchParams();
  for (const k of ["input", "debug"]) { const v = q.get(k); if (v) out.set(k, v); }
  const s = out.toString(); return s ? "?" + s : "";
}
export const game = new Game();
game.applySettings();
export async function beginInput(kind: InputKind) { unlockSound(); set({ input: kind }); if (kind === "keyboard") game.startKeyboard(); else await game.startCamera(); }
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
declare global { interface Window { boxing?: { game: Game; state: typeof get; show(s: Screen): void } } }
window.boxing = { game, state: get, show: (screen) => set({ screen }) };
