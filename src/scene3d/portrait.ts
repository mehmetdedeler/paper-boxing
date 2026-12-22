import { ACESFilmicToneMapping, Color, DirectionalLight, PerspectiveCamera, PMREMGenerator, Scene, WebGLRenderer } from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { Look } from "@shared/look";
import { GUARD_POSE } from "./fight3d";
import type { Boxer } from "./contract";
import { drive, zeroOffsets } from "./drive";
import { createBoxer, loadKit } from "./fighter";

/** A small picture of one fighter that turns slowly. */
export class Portrait {
  private r: WebGLRenderer; private scene = new Scene(); private camera = new PerspectiveCamera(26, 1, 0.1, 20); private boxer: Boxer | null = null; private dead = false; private turn = 0; private last = 0; private wanted: Look | null = null; private watch: ResizeObserver;
  /** The player can turn the fighter by dragging. */
  drag = 0; private hold = 0;
  constructor(box: HTMLElement) {
    const r = (this.r = new WebGLRenderer({ antialias: true, alpha: true })); r.toneMapping = ACESFilmicToneMapping; r.setPixelRatio(Math.min(1.5, devicePixelRatio)); r.domElement.style.cssText = "display:block;width:100%;height:100%;touch-action:none;cursor:grab"; box.appendChild(r.domElement);
    this.scene.background = new Color(0x14161c); const g = new PMREMGenerator(r); this.scene.environment = g.fromScene(new RoomEnvironment(), 0.04).texture; g.dispose(); this.scene.environmentIntensity = 0.45;
    const key = new DirectionalLight(0xfff1e2, 2.4), rim = new DirectionalLight(0x8fc2ff, 1.8); key.position.set(1.5, 2.6, 2.5); rim.position.set(-2, 2, -2); this.scene.add(key, rim);
    const fit = () => { const w = box.clientWidth, h = box.clientHeight; if (w && h) { r.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); } }; this.watch = new ResizeObserver(fit); this.watch.observe(box); fit();
    r.domElement.addEventListener("pointermove", (e) => { if (e.buttons) { this.drag += e.movementX * 0.01; this.hold = 2500; } });
    r.setAnimationLoop((t) => { if (t - this.last < 12.6) return; const dt = Math.min(100, t - this.last); this.last = t; this.hold -= dt; if (this.hold < 0) { this.turn += dt; this.drag *= Math.exp(-dt / 600); } if (this.boxer) { this.boxer.root.rotation.y = Math.sin(this.turn / 1700) * 0.55 + this.drag; this.boxer.update(dt); const y = this.boxer.size.eyeY; this.camera.position.set(0, y - 0.02, 2.05); this.camera.lookAt(0, y - 0.16, 0); r.render(this.scene, this.camera); } });
  }
  async show(look: Look) {
    this.wanted = look; const kit = await loadKit(look); if (this.dead || this.wanted !== look) return; this.boxer?.dispose();
    this.boxer = createBoxer("red", kit); this.scene.add(this.boxer.root); drive(this.boxer, { ...GUARD_POSE, pts: GUARD_POSE.pts.map((p, i) => (i >= 5 ? [p[0] * 1.15, 0.75, 0.75] : p)) }, zeroOffsets());
  }
  destroy() { this.dead = true; this.watch.disconnect(); this.r.setAnimationLoop(null); this.boxer?.dispose(); this.r.dispose(); this.r.domElement.remove(); }
}
