import { armModels, dropArmModels, type ArmModels } from "./armModels";
import type { RawFrame } from "./types";

export type FrameListener = (f: RawFrame | null) => void;
export class CameraError extends Error {}

/** Reads the webcam and sends only the newest picture to the arm models. Pictures never leave this computer. */
export class CameraSource {
  readonly video = document.createElement("video");
  fps = 0;
  /** Time for one picture, and how light the models are. 0 is the best. */
  ms = 0; level = 0;
  private models: ArmModels | null = null; private busy = false; private stopped = false;
  private stream: MediaStream | null = null; private listeners = new Set<FrameListener>(); private stamps: number[] = [];

  async start(deviceId?: string) {
    void armModels().catch(() => {}); // load while the browser asks for the camera
    if (!navigator.mediaDevices?.getUserMedia) throw new CameraError("This browser cannot use the camera here. Open the game with https.");
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 }, ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: "user" }) },
      });
    } catch (e) {
      const name = e instanceof DOMException ? e.name : "";
      throw new CameraError(
        name === "NotAllowedError" ? "The camera is blocked. Allow the camera in your browser, then try again."
        : name === "NotFoundError" || name === "OverconstrainedError" ? "We cannot find a camera. Connect one, then try again."
        : name === "NotReadableError" ? "Another app uses the camera. Close that app, then try again."
        : "The camera did not start. Try again.");
    }
    if (this.stopped) { this.stream.getTracks().forEach((t) => t.stop()); return; }
    this.video.muted = true; this.video.playsInline = true; this.video.srcObject = this.stream;
    await this.video.play();
    await this.loadModels(); if (this.stopped) return;
    this.loop();
  }
  private async loadModels() {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, no) => { timer = setTimeout(() => no(new CameraError("The arm reader took too long to load. Check your internet, then try again.")), 45_000); });
    try { this.models = await Promise.race([armModels(), late]); }
    catch (e) { if (e instanceof CameraError) throw e; console.error("Arm reader:", e); throw new CameraError("The arm reader did not start. Use a new version of Chrome or Edge."); }
    finally { clearTimeout(timer); }
  }
  private loop() {
    const v = this.video; let errors = 0;
    const step = async () => {
      if (this.stopped) return; next();
      if (this.busy || v.readyState < 2 || !this.models) return;
      this.busy = true; const at = performance.now();
      try {
        const { frame, ms } = await this.models.read(v, at); if (this.stopped) return; errors = 0;
        this.ms = this.ms ? this.ms * 0.9 + ms * 0.1 : ms; this.level = this.models.level;
        const t = performance.now(); this.stamps.push(t); while (this.stamps.length && t - this.stamps[0] > 1000) this.stamps.shift(); this.fps = this.stamps.length;
        for (const l of this.listeners) l(frame);
      } catch (e) {
        // Many errors in a row: the browser lost the graphics chip. Load the models again.
        if (++errors === 5 && !this.stopped) { console.error("Arm reader:", e); dropArmModels(); this.models = null; await this.loadModels().catch(() => {}); errors = 0; }
      } finally { this.busy = false; }
    };
    const next = () => { if ("requestVideoFrameCallback" in v) v.requestVideoFrameCallback(() => void step()); else setTimeout(() => void step(), 33); };
    next();
  }
  onFrame(l: FrameListener) { this.listeners.add(l); return () => { this.listeners.delete(l); }; }
  stop() {
    this.stopped = true; this.models = null;
    this.stream?.getTracks().forEach((t) => t.stop()); this.video.srcObject = null; this.listeners.clear();
  }
}
export async function listCameras() {
  const all = await navigator.mediaDevices?.enumerateDevices?.() ?? [];
  return all.filter((d) => d.kind === "videoinput" && d.deviceId).map((d, i) => ({ id: d.deviceId, label: d.label || `Camera ${i + 1}` }));
}
