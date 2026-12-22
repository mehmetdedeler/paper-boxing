import type { BodySeen, Job } from "./poseWorker";
import type { HandSeen, RawFrame } from "./types";

/** From the most exact to the lightest. A computer that is too slow goes one step down. */
const STEPS: [Job, Job][] = [
  [{ part: "body", size: "full", on: "GPU" }, { part: "hands", on: "GPU" }],
  [{ part: "body", size: "lite", on: "CPU" }, { part: "hands", on: "GPU" }],
  [{ part: "body", size: "lite", on: "CPU" }, { part: "hands", on: "CPU" }],
];
const TOO_SLOW = 45;
/** True when the browser has no graphics chip, or when graphics acceleration is off. Then the processor must do all the work. */
export const noGraphicsChip = (() => {
  let known: boolean | null = null;
  return () => {
    if (known !== null) return known; const c = document.createElement("canvas").getContext("webgl2"); if (!c) return (known = true);
    const e = c.getExtension("WEBGL_debug_renderer_info"), name = String(c.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : c.RENDERER)); c.getExtension("WEBGL_lose_context")?.loseContext();
    return (known = /swiftshader|llvmpipe|software|basic render/i.test(name));
  };
})();

/** One model in its own worker. */
class Reader<T> {
  private w = new Worker(new URL("./poseWorker.ts", import.meta.url), { type: "module" }); private done: ((m: { type: string; seen?: T; message?: string }) => void) | null = null;
  constructor() { this.w.onmessage = (e) => { const d = this.done; this.done = null; d?.(e.data); }; this.w.onerror = () => { const d = this.done; this.done = null; d?.({ type: "failed", message: "worker" }); }; }
  private ask(m: object, move: Transferable[] = []) { return new Promise<T | null>((ok, no) => { this.done = (r) => (r.type === "failed" ? no(new Error(r.message)) : ok(r.seen ?? null)); this.w.postMessage(m, move); }); }
  load(job: Job) { return this.ask({ type: "load", base: location.origin, job }); }
  read(bitmap: ImageBitmap) { return this.ask({ type: "frame", bitmap }, [bitmap]); }
  end() { this.w.terminate(); }
}

/** Reads the body and the hands of one picture at the same time. */
export class ArmModels {
  level = noGraphicsChip() ? STEPS.length - 1 : 0;
  private body = new Reader<BodySeen>(); private hands = new Reader<HandSeen[]>();
  private times: number[] = []; private streak = 0; private skip = 30; private before = 0; private fixed = false; private change: Promise<unknown> | null = null;
  async load() { await Promise.all([this.body.load(STEPS[this.level][0]), this.hands.load(STEPS[this.level][1])]); return this; }

  async read(source: CanvasImageSource & ImageBitmapSource, at: number): Promise<{ frame: RawFrame | null; ms: number }> {
    if (this.change) { await this.change; this.change = null; }
    const [a, b] = await Promise.all([createImageBitmap(source), createImageBitmap(source)]), t0 = performance.now();
    const [body, hands] = await Promise.all([this.body.read(a), this.hands.read(b)]), ms = performance.now() - t0;
    this.adapt(ms);
    return { frame: body ? { at, ...body, hands: hands ?? [] } : null, ms };
  }
  /** Only a computer that is slow for some seconds goes down. If the lighter step does not help, it goes back. */
  private adapt(ms: number) {
    if (this.fixed || (this.skip -= ms > 150 ? 6 : 1) > 0) return; this.times.push(ms); if (this.times.length < (ms > 150 ? 6 : 25)) return;
    const typical = this.times.sort((a, b) => a - b)[this.times.length >> 1]; this.times = [];
    if (this.before) { const worse = typical > this.before * 0.92; this.before = 0; if (worse) { this.fixed = true; this.go(this.level - 1); return; } }
    this.streak = typical > TOO_SLOW ? this.streak + 1 : 0;
    if (this.streak >= 3 && this.level < STEPS.length - 1) { this.before = typical; this.go(this.level + 1); }
  }
  private go(level: number) {
    const from = STEPS[this.level], to = STEPS[level]; this.level = level; this.streak = 0; this.skip = 20;
    this.change = Promise.all([from[0] !== to[0] && this.body.load(to[0]), from[1] !== to[1] && this.hands.load(to[1])]).catch(() => { this.fixed = true; });
  }
  end() { this.body.end(); this.hands.end(); }
}

let ready: Promise<ArmModels> | null = null;
/** Loads the models once. They stay loaded, so the camera starts at once the next time. */
export function armModels() {
  if (!ready) { const m = new ArmModels(); ready = m.load().catch((e) => { m.end(); ready = null; throw e; }); }
  return ready;
}
export function dropArmModels() { void ready?.then((m) => m.end(), () => {}); ready = null; }
