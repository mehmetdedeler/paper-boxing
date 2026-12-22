import { ACESFilmicToneMapping, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from "three";
import { COACH_LOOK, DEFAULT_LOOK, type Look } from "@shared/look";
import type { Outcome, PunchKind, Side } from "@shared/protocol";
import { damageLevel } from "@shared/rules";
import { INTERPOLATION_MS } from "@/game/config";
import { GUARD, HANDS_DOWN } from "@/tracking/arms";
import { noGraphicsChip } from "@/tracking/armModels";
import { clamp, lerp } from "@/tracking/geometry";
import { WRL, type ArmPose, type Pt3 } from "@/tracking/types";
import { BodyMotion, longer } from "./body";
import { createRing, loadArena } from "./arena";
import type { Boxer, Effect, FightContext, PunchInfo, Rival, Ring } from "./contract";
import { drive, zeroOffsets } from "./drive";
import { effects as fx } from "./effects";
import { createBoxer, loadKit, type Kit } from "./fighter";

export const GUARD_POSE: ArmPose = { pts: GUARD.map((p) => [...p] as Pt3), lean: [0, 0], near: 0, look: [0, 0], reach: [0, 0], turn: [0, 0], block: false };
/** Before the first camera picture, and before the friend moves: the arms hang down. */
export const REST_POSE: ArmPose = { ...GUARD_POSE, pts: HANDS_DOWN.map((p) => [...p] as Pt3) };
export type View = "eyes" | "behind";
export interface Landed { hand: "L" | "R"; kind: PunchKind; power: number; outcome: Outcome; health: number; aim?: [number, number] }
/** The rival stands here. My eyes are above z = 0. */
const RIVAL_Z = -1.08, EYE_BACK = 0.34, STEP = 0.14, STEP_IN = 0.36, /** The bodies come this much nearer together, not more. */ CLOSEST = 0.5, INTRO_MS = 2300;
const angle = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const mix = (a: ArmPose, b: ArmPose, k: number): ArmPose => ({
  pts: a.pts.map((p, i) => p.map((v, j) => lerp(v, b.pts[i][j], k)) as Pt3), look: [lerp(a.look[0], b.look[0], k), lerp(a.look[1], b.look[1], k)],
  lean: [lerp(a.lean[0], b.lean[0], k), lerp(a.lean[1], b.lean[1], k)], near: lerp(a.near, b.near, k), reach: [lerp(a.reach[0], b.reach[0], k), lerp(a.reach[1], b.reach[1], k)],
  turn: [angle(a.turn[0], b.turn[0], k), angle(a.turn[1], b.turn[1], k)], block: b.block,
});
const soft = (v: number, a: number, b: number) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), want = new Vector3(), eye = new Vector3(), aimAt = new Vector3();

/**
 * Makes a punch really touch the other fighter. The glove goes a little to the head or the body, and it stops at the skin,
 * or at a glove that is in the way. So the picture shows the same thing as the rules.
 */
function touch(from: Boxer, to: Boxer, pose: ArmPose, strike: [number, number]): ArmPose {
  if (Math.max(...pose.reach) < 0.4 && !strike[0] && !strike[1]) return pose;
  const pts = pose.pts.map((p) => [...p] as Pt3), unit = from.size.unit, mid = v1.setFromMatrixPosition(from.joints.shoulderL.matrixWorld).add(v2.setFromMatrixPosition(from.joints.shoulderR.matrixWorld)).multiplyScalar(0.5); from.root.worldToLocal(mid);
  for (const k of [0, 1] as const) {
    const hit = strike[k], pull = Math.max(soft(pose.reach[k], 0.45, 0.95), hit); if (!pull) continue; const p = pts[WRL + k], low = p[1] > 0.22; if (p[1] < -1.08 || p[1] > 1.25) continue; // over the head, or too low
    want.setFromMatrixPosition(to.joints[low ? "spine" : "head"].matrixWorld); want.y += low ? 0.02 : 0.05; let front = low ? 0.15 : 0.115;
    from.root.worldToLocal(want); want.sub(mid); want.y += clamp(-p[1] * unit - want.y, low ? -0.12 : -0.09, low ? 0.19 : 0.09); // the true height counts
    const x = lerp(p[0] * unit, want.x, pull * 0.7), y = lerp(-p[1] * unit, want.y, pull * 0.65);
    for (const h of ["wristL", "wristR"] as const) { v3.set(0, -0.1, 0).applyMatrix4(to.joints[h].matrixWorld); from.root.worldToLocal(v3).sub(mid); if (Math.hypot(v3.x - x, v3.y - y) < 0.15) front = Math.max(front, want.z - v3.z + 0.09); }
    p[0] = x / unit; p[1] = -y / unit; const skin = (want.z - front - 0.1) / unit; p[2] = lerp(p[2], hit ? lerp(Math.min(p[2], skin), skin, hit) : Math.min(p[2], skin), pull);
  }
  return { ...pose, pts };
}

/** A punch that the rules counted. Real hooks and uppercuts are short, so the fighter steps in until the glove lands. */
class Strike {
  private at = [1e9, 1e9]; private far = [0, 0];
  start(hand: "L" | "R", kind: PunchKind) { const k = hand === "L" ? 0 : 1; this.at[k] = 0; this.far[k] = kind === "straight" ? 0.75 : kind === "hook" ? 3.6 : 3; }
  /** How much each glove goes to the target, and how far the body steps in. */
  step(dt: number): { pull: [number, number]; step: number } {
    const pull = this.at.map((t, k) => { this.at[k] = t + dt; return t < 90 ? soft(t, 0, 90) : 1 - soft(t, 170, 400); }) as [number, number]; return { pull, step: Math.max(pull[0] * this.far[0], pull[1] * this.far[1]) };
  }
}

const AHEAD_MS = 30;
/** The 3D fight. I see it from my own eyes, or from behind my own fighter. */
export class FightScene implements FightContext {
  readonly reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  fps = 0; scene = new Scene(); camera = new PerspectiveCamera(60, 16 / 9, 0.05, 40);
  private renderer: WebGLRenderer | null = null; private ring: Ring | null = null; private me: Boxer | null = null; private rival: Rival | null = null;
  private none = zeroOffsets(); private running: Effect[] = []; private shakes: { strength: number; ms: number; left: number }[] = []; private freezeLeft = 0;
  private buffer: { at: number; pose: ArmPose }[] = []; private my = REST_POSE; private shown = REST_POSE; private level = 0; private dead = false; private loose = 0; private live = true; private down = 0; private out = false;
  private jolt = [0, 0, 0, 0, 0, 0]; private last = 0; private watcher: ResizeObserver | null = null; private sharp = 1; private slow = 0; private capped = false; private fpsBefore = 0; private aim = REST_POSE; private seenAt = 0; private odd = false; private lean = 0;
  private kits: { me: Kit | null; rival: Kit | null } = { me: null, rival: null }; private wants = { me: DEFAULT_LOOK, rival: COACH_LOOK }; private side: Side = "red"; private mirror = false; private health = 100;
  private view: View = "eyes"; private viewK = 0; private intro = 0; private armsOnly = false; private strikes = { me: new Strike(), rival: new Strike() }; private hold = [0, 0] as [number, number]; private rivalStep = 0;

  async init(parent: HTMLElement) {
    const [me, rival] = await Promise.all([loadKit(this.wants.me), loadKit(this.wants.rival), loadArena()]); if (this.dead) return;
    this.kits.me ??= me; this.kits.rival ??= rival;
    const r = new WebGLRenderer({ antialias: true, powerPreference: "high-performance" }); this.renderer = r;
    r.domElement.setAttribute("aria-hidden", "true"); r.domElement.style.cssText = "display:block;width:100%;height:100%"; parent.appendChild(r.domElement);
    this.ring = createRing(this.scene, r); this.scene.add(this.ring.root); r.toneMapping = ACESFilmicToneMapping;
    const fit = () => {
      const w = parent.clientWidth, h = parent.clientHeight; if (!w || !h) return; const ratio = Math.min(1.25, devicePixelRatio || 1) * this.sharp;
      r.setPixelRatio(ratio); r.setSize(w, h, false); this.camera.aspect = w / h;
      this.camera.fov = clamp(60 * Math.max(1, 1.25 / this.camera.aspect), 60, 80); this.camera.updateProjectionMatrix();
    };
    this.refit = fit; this.watcher = new ResizeObserver(fit); this.watcher.observe(parent); fit();
    if (noGraphicsChip()) { this.sharp = 0.4; r.shadowMap.enabled = false; this.refit(); }
    // 60 pictures per second are smooth. More pictures only take the graphics chip away from the arm models.
    r.shadowMap.autoUpdate = false; r.setAnimationLoop((t) => { if (t - this.last < 12.6) return; if ((this.odd = !this.odd)) r.shadowMap.needsUpdate = true; this.frame(t); });
  }
  private refit = () => {};
  /** Changes how a fighter looks. It works before and during a fight. */
  async dress(who: "me" | "rival", look: Look) {
    if (this.wants[who] === look) return; this.wants[who] = look; const kit = await loadKit(look).catch(() => null);
    if (!kit || this.dead || this.wants[who] !== look) return; this.kits[who] = kit; if (this.me) this.build();
  }
  setView(v: View) { this.view = v; }
  /** Two fresh fighters. With `mirror`, the other fighter looks like me. */
  reset(me: Side, mirror = false, intro = false) {
    if (!this.ring) return;
    this.clear(); this.side = me; this.mirror = mirror; this.level = 0; this.health = 100; this.buffer = []; this.loose = 0; this.live = true; this.down = 0; this.out = false; this.intro = intro && !this.reducedMotion ? INTRO_MS : 0; this.build();
  }
  private build() {
    const { me, rival } = this.kits; if (!me || !rival || !this.ring) return; this.clear();
    for (const b of [this.me, this.rival?.boxer]) if (b) { this.scene.remove(b.root); b.dispose(); }
    this.me = createBoxer(this.side, me); this.me.root.rotation.y = Math.PI; this.armsOnly = false; // I look the other way
    const boxer = createBoxer(this.mirror ? this.side : this.side === "red" ? "teal" : "red", this.mirror ? me : rival); boxer.setView("full"); boxer.setDamage(this.level as 0 | 1 | 2 | 3); boxer.setFace("normal"); this.me.setDamage(damageLevel(this.health) as 0 | 1 | 2 | 3);
    this.rival = { boxer, offsets: zeroOffsets(), setLive: (on) => { this.live = on; } };
    this.scene.add(this.me.root, boxer.root); if (!this.out) this.run(fx.idle(this.rival, this));
  }
  /**
   * The camera gives about 30 poses per second, and each pose is a little old. The drawing looks a short time ahead and moves smoothly.
   * This changes only the drawing. The rules use the real pose.
   */
  setMyPose(p: ArmPose) {
    const now = performance.now(), gap = now - this.seenAt, old = this.real; this.seenAt = now; this.real = p;
    if (gap < 8 || gap > 150) { this.aim = p; return; }
    const k = AHEAD_MS / Math.max(gap, 25), pts = p.pts.map((q, i) => { const d = q.map((v, j) => (v - old.pts[i][j]) * k), len = Math.hypot(...d), cut = len > 0.22 ? 0.22 / len : 1; return q.map((v, j) => v + d[j] * cut); }) as ArmPose["pts"];
    this.aim = { ...p, pts };
  }
  private real = REST_POSE;
  /** The arm models and the drawing use the same graphics chip. The arms come first: if they are late, the drawing gets less sharp. */
  armsFirst(ms: number) {
    this.late = ms > 34 ? this.late + 1 : Math.max(0, this.late - 1); if (this.late > 45) { this.late = 0; this.lessSharp(); }
  }
  private late = 0; private myBody = new BodyMotion(REST_POSE); private rivalBody = new BodyMotion(REST_POSE);
  private lessSharp() { if (this.sharp > 0.55) { this.sharp -= 0.2; this.refit(); } }
  pushRivalPose(pose: ArmPose) { this.buffer.push({ at: performance.now(), pose }); if (this.buffer.length > 30) this.buffer.shift(); }
  mySwing(hand: "L" | "R", power: number, kind: PunchKind = "straight") { this.strikes.me.start(hand, kind); if (this.me) this.run(fx.swing(this.me.joints[`wrist${hand}`], this, { power })); }
  rivalSwing(hand: "L" | "R", power: number, kind: PunchKind = "straight") { this.strikes.rival.start(hand, kind); if (this.rival) this.run(fx.swing(this.rival.boxer.joints[`wrist${hand}`], this, { power })); }
  rivalHit(o: Landed) {
    if (!this.rival || !this.me || o.outcome === "miss") return; const blocked = o.outcome === "block";
    const info: PunchInfo = { from: o.hand === "L" ? "left" : "right", power: o.power, point: this.where(this.me, this.rival.boxer, o), kind: o.kind, body: o.outcome === "body" };
    this.run((blocked ? fx.blocked : fx.hit)(this.rival, this, info));
    const level = damageLevel(o.health); if (level > this.level) { this.level = level; this.run(fx.damageUp(this.rival, this, { level: level as 1 | 2 | 3 })); }
  }
  iGotHit(o: Landed) {
    if (o.outcome === "miss") return; this.health = o.health; this.me?.setDamage(damageLevel(o.health) as 0 | 1 | 2 | 3);
    this.run(fx.hurt(this, { power: o.power, blocked: o.outcome === "block", kind: o.kind, body: o.outcome === "body", from: o.hand === "L" ? "left" : "right", addCamera: (...v) => { if (!this.reducedMotion) v.forEach((n, i) => { this.jolt[i] += n; }); } }));
  }
  finish(rivalLost: boolean | null, knockout: boolean) {
    if (!this.rival || rivalLost === null) return;
    if (rivalLost && knockout) { this.out = true; this.clear(); this.run(fx.knockout(this.rival, this)); } else if (!rivalLost) this.run(fx.win(this.rival, this));
  }
  shake(strength: number, ms: number) { if (!this.reducedMotion) this.shakes.push({ strength, ms, left: ms }); }
  freeze(ms: number) { this.freezeLeft = Math.max(this.freezeLeft, ms); }
  cheer(power: number) { this.ring?.cheer(power); }

  /** The place where a glove lands: the skin of the head or body, or the glove that stopped it. */
  private where(from: Boxer, to: Boxer, o: Landed) {
    const glove = new Vector3(0, -0.17, 0).applyMatrix4(from.joints[`wrist${o.hand}`].matrixWorld), J = to.joints;
    if (o.outcome === "block") { const [a, b] = (["wristL", "wristR"] as const).map((h) => new Vector3(0, -0.1, 0).applyMatrix4(J[h].matrixWorld)); const near = a.distanceTo(glove) < b.distanceTo(glove) ? a : b; return near.lerp(glove, clamp(0.11 / Math.max(0.11, near.distanceTo(glove)))); }
    const low = o.outcome === "body", high = o.aim ? -o.aim[1] * to.size.unit : null, c = new Vector3().setFromMatrixPosition(J[low ? "spine" : "head"].matrixWorld); c.y += low ? 0.1 : 0.05; if (high !== null) { const s = new Vector3().setFromMatrixPosition(J.shoulderL.matrixWorld).y / 2 + new Vector3().setFromMatrixPosition(J.shoulderR.matrixWorld).y / 2; c.y += clamp(s + high - c.y, low ? -0.2 : -0.09, low ? 0.11 : 0.09); } const d = glove.sub(c); if (high !== null) d.y *= 0.3; d.z = Math.max(d.z, 0.06); return c.addScaledVector(d.normalize(), low ? 0.16 : 0.12);
  }
  private run(e: Effect) { this.running.push(e); }
  private clear() { for (const e of this.running) e.destroy(); this.running = []; this.shakes = []; this.freezeLeft = 0; this.jolt.fill(0); }
  private rivalPose(): ArmPose {
    const b = this.buffer, t = performance.now() - INTERPOLATION_MS; if (!b.length) return REST_POSE;
    for (let i = b.length - 1; i >= 0; i--) if (b[i].at <= t) { const n = b[i + 1]; return n ? mix(b[i].pose, n.pose, (t - b[i].at) / Math.max(1, n.at - b[i].at)) : b[i].pose; }
    return b[0].pose;
  }
  private frame(t: number) {
    const dt = clamp(t - this.last, 1, 100); this.last = t; if (!this.renderer || !this.ring) return;
    this.fps = lerp(this.fps || 60, 1000 / dt, 0.1); this.watchSpeed(dt); this.my = mix(this.my, this.aim, 1 - Math.exp(-dt / 16));
    if (this.me && this.rival) {
      const { me, rival } = this, mine = this.strikes.me.step(dt), push = Math.max(this.my.reach[0], this.my.reach[1], this.mirror ? 0 : mine.step), x = -clamp(this.my.lean[0] * 0.32, -0.45, 0.45), sink = clamp(this.my.lean[1] * 0.32, -0.03, 0.4);
      // After a knockout I lower my arms and look down at the rival.
      if (this.out && this.freezeLeft <= 0) this.down = Math.min(1, this.down + dt / 1500);
      const look = this.down * this.down * (3 - 2 * this.down);
      // How far each fighter stepped in or back. Together they never go through each other.
      const ways = [this.my.near, this.shown.near].map((v) => clamp(v * STEP_IN, -0.55, 0.3)), sum = ways[0] + ways[1]; if (sum > 0.3) { ways[0] -= ((sum - 0.3) * Math.max(0, ways[0])) / (Math.max(0, ways[0]) + Math.max(0, ways[1])); ways[1] = Math.min(ways[1], 0.3 - ways[0]); }
      const room = Math.max(0, CLOSEST - Math.max(0, sum)), into = Math.min(push * STEP, room);
      this.intro = Math.max(0, this.intro - dt); const show = soft(this.intro, 0, 900); this.viewK = lerp(this.viewK, this.view === "behind" ? 1 : 0, 1 - Math.exp(-dt / 160)); const away = Math.max(show, this.viewK), only = away < 0.04;
      if (only !== this.armsOnly) { this.armsOnly = only; me.setView(only ? "arms" : "full"); }
      const mb = this.myBody.step(this.my, this.aim, dt), far = longer(this.my, mb, me.size.unit); me.root.position.set(0, only ? -look * 0.75 : 0, -into - ways[0]); this.myBody.walk(into + ways[0], dt); drive(me, this.mirror ? far : touch(me, rival.boxer, far, mine.pull), this.none, 0, mb); me.update(dt); // my arms never freeze
      if (this.freezeLeft > 0) this.freezeLeft -= dt;
      else {
        for (const o of Object.values(rival.offsets)) o.x = o.y = o.z = o.px = o.py = o.pz = 0;
        this.running = this.running.filter((e) => { if (e.update(dt)) return true; e.destroy(); return false; });
        this.loose = lerp(this.loose, this.live ? 0 : 1, 1 - Math.exp(-dt / 140));
        const p = this.rivalPose(), s = this.strikes.rival.step(dt); if (this.live) { this.shown = p; this.hold = s.pull; this.rivalStep = s.step; } else this.hold = [0, 0];
        const go = ((this.mirror ? 0 : Math.min(room, Math.max(this.shown.reach[0], this.shown.reach[1], this.rivalStep) * STEP)) + ways[1]) * (1 - this.loose); rival.boxer.root.position.set(0, 0, RIVAL_Z + go); this.rivalBody.walk(go, dt);
        const rb = this.rivalBody.step(this.shown, this.live ? this.buffer.at(-1)?.pose ?? this.shown : this.shown, dt), far = longer(this.shown, rb, rival.boxer.size.unit); drive(rival.boxer, this.mirror ? far : touch(rival.boxer, me, far, this.hold), rival.offsets, this.loose, rb); rival.boxer.update(dt);
      }
      let sx = 0, sy = 0; this.shakes = this.shakes.filter((s) => { s.left -= dt; const k = Math.max(0, s.left / s.ms) * s.strength; sx += Math.sin(t * 0.071) * k; sy += Math.cos(t * 0.093) * k; return s.left > 0; });
      const j = this.jolt; this.lean = clamp(this.my.lean[0] * 0.03, -0.05, 0.05);
      const B = this.reducedMotion ? { x: 0, z: 0, drop: 0, chest: 0 } : this.myBody.now; // my head moves a little with my body
      eye.set(x + B.x * 0.5, me.size.eyeY + 0.01 - sink + look * 0.2 - B.drop * 0.6, EYE_BACK - into * 0.35 - B.z * 0.6 - ways[0] * 0.85); aimAt.copy(eye).add(v1.set(0, -Math.tan(0.1 + look * 0.42), -1));
      // "Copy me" is a mirror: the camera stands still and shows the whole body, and no gloves are in front of it.
      const glass = this.mirror && away < 0.5; me.root.visible = !glass; this.fitGlass(glass);
      if (glass) { eye.set(0, 1.32, 1.02); aimAt.set(0, 0.98, RIVAL_Z); eye.sub(aimAt).multiplyScalar(this.glassAway).add(aimAt); }
      if (away > 0.001) {
        const spin = (1 - this.intro / INTRO_MS) * 1.5 - 0.35; // the intro goes around both fighters, then into my eyes
        v2.set(0.62 + x * 0.5, 1.88, 1.42); v3.set(-0.12, 1.32, -1.1); if (show > 0) { v2.lerp(v1.set(Math.cos(spin) * 2.7, 1.62, RIVAL_Z / 2 + Math.sin(spin) * 2.7), show); v3.lerp(v1.set(0, 1.25, RIVAL_Z / 2), show); }
        eye.lerp(v2, away); aimAt.lerp(v3, away);
      }
      this.camera.position.set(eye.x + j[0] + sx, eye.y + j[1] + sy, eye.z + j[2]); this.camera.lookAt(v1.set(aimAt.x + j[0] + sx, aimAt.y + j[1] + sy, aimAt.z + j[2])); this.camera.rotateX(j[3]); this.camera.rotateY(j[4]); this.camera.rotateZ(glass ? 0 : (this.lean + B.chest * 0.045) * (1 - away) + j[5]);
    }
    this.ring.update(dt); this.renderer.render(this.scene, this.camera);
  }
  /** The box at the top must never hide the head in the mirror. So the picture goes down, and the camera goes back when the window is low. */
  private glassAway = 1; private glassSize = "";
  private fitGlass(on: boolean) {
    const el = this.renderer!.domElement, w = el.clientWidth, h = el.clientHeight, size = on && h > 0 ? `${w}x${h}` : ""; if (size === this.glassSize) return; this.glassSize = size;
    if (!size) { this.camera.clearViewOffset(); return; }
    const top = 135, bottom = 60; this.glassAway = clamp((0.92 * h) / Math.max(120, h - top - bottom), 1, 2.2); this.camera.setViewOffset(w, h, 0, -(top - bottom) / 2, w, h);
  }
  /** A slow computer loses some sharpness, so the movement stays smooth. On battery, Chrome draws only 30 pictures per second. Less sharpness does not help then, so it comes back. */
  private watchSpeed(dt: number) {
    if (this.capped) return;
    this.slow = dt > 24 ? this.slow + Math.min(4, dt / 17) : Math.max(0, this.slow - 0.5); if (this.slow <= 60) return; this.slow = 0;
    if (this.sharp === 1) this.fpsBefore = this.fps;
    if (this.sharp > 0.55) this.lessSharp();
    else if (this.fpsBefore) { this.capped = true; if (this.fps < this.fpsBefore * 1.15) { this.sharp = 1; this.refit(); } }
  }
  destroy() {
    if (this.dead) return; this.dead = true; this.watcher?.disconnect(); this.clear();
    this.me?.dispose(); this.rival?.boxer.dispose(); this.ring?.dispose();
    if (this.renderer) { this.renderer.setAnimationLoop(null); this.renderer.dispose(); this.renderer.domElement.remove(); }
  }
}
