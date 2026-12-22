/// <reference lib="webworker" />
import { FilesetResolver, HandLandmarker, PoseLandmarker, type NormalizedLandmark } from "@mediapipe/tasks-vision";
import { MP_INDEX, type HandSeen, type P3, type RawFrame } from "./types";

/** One worker reads one thing: the body or the hands. Two workers run side by side, so a picture is ready sooner. */
export type Job = { part: "body"; size: "full" | "lite"; on: "GPU" | "CPU" } | { part: "hands"; on: "GPU" | "CPU" };
export type BodySeen = Pick<RawFrame, "image" | "world" | "aspect"> | null;

let base = "", job: Job | null = null, body: PoseLandmarker | null = null, hands: HandLandmarker | null = null, loads = 0;
/** Each model needs the loader file to run again. The browser runs a file only once for each address, so the address changes. */
const files = async () => { const f = await FilesetResolver.forVisionTasks(`${base}/mediapipe`, true); return { ...f, wasmLoaderPath: `${f.wasmLoaderPath}?load=${loads++}` }; };

async function load(j: Job) {
  const set = await files(), options = (file: string) => ({ baseOptions: { modelAssetPath: `${base}/mediapipe/${file}.task`, delegate: j.on }, runningMode: "VIDEO" as const });
  if (j.part === "body") {
    const next = await PoseLandmarker.createFromOptions(set, { ...options(`pose_landmarker_${j.size}`), numPoses: 1, minPoseDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
    body?.close(); body = next;
  } else {
    const next = await HandLandmarker.createFromOptions(set, { ...options("hand_landmarker"), numHands: 2, minHandDetectionConfidence: 0.4, minHandPresenceConfidence: 0.4, minTrackingConfidence: 0.4 });
    hands?.close(); hands = next;
  }
  job = j;
  // The first picture is always slow. So an empty picture goes first, before the player waits for it.
  const c = new OffscreenCanvas(640, 480); c.getContext("2d")!.fillRect(0, 0, 640, 480); (body ?? hands)!.detectForVideo(c as unknown as ImageBitmap, performance.now());
}

function readHand(p: NormalizedLandmark[], label: string, score: number, aspect: number): HandSeen {
  const d = (a: number, b: number) => Math.hypot((p[a].x - p[b].x) * aspect, p[a].y - p[b].y);
  const palm = [0, 5, 9, 13, 17], mean = (k: "x" | "y") => palm.reduce((s, i) => s + p[i][k], 0) / palm.length;
  return {
    x: mean("x"), y: mean("y"), size: d(0, 9) + d(5, 17), turn: Math.atan2((p[9].x - p[0].x) * aspect, -(p[9].y - p[0].y)),
    label: label === "Left" ? "L" : "R", score, pts: p.map((q) => [q.x, q.y]),
  };
}
const pick = (a: NormalizedLandmark[], idx: number[]): P3[] => idx.map((i) => ({ x: a[i].x, y: a[i].y, z: a[i].z, v: a[i].visibility ?? 1 }));

let last = 0;
self.onmessage = async (ev: MessageEvent) => {
  const m = ev.data;
  if (m.type === "load") {
    base = m.base;
    try { await load(m.job); self.postMessage({ type: "ready" }); }
    catch (e) {
      // No graphics chip for the models: use the processor.
      try { if (job || m.job.on === "CPU") throw e; await load({ ...m.job, on: "CPU" }); self.postMessage({ type: "ready" }); }
      catch (e2) { self.postMessage({ type: job ? "ready" : "failed", message: String(e2) }); }
    }
  } else if (m.type === "frame") {
    const bmp: ImageBitmap = m.bitmap, aspect = bmp.width / bmp.height, at = (last = Math.max(last + 1, performance.now())), t0 = performance.now();
    try {
      let seen: BodySeen | HandSeen[] = null;
      if (body) { const r = body.detectForVideo(bmp, at), im = r.landmarks[0], wo = r.worldLandmarks[0]; if (im && wo) seen = { image: pick(im, MP_INDEX), world: pick(wo as NormalizedLandmark[], MP_INDEX.slice(0, 7)), aspect }; }
      else if (hands) { const h = hands.detectForVideo(bmp, at); seen = h.landmarks.map((p, i) => readHand(p, h.handedness[i][0].categoryName, h.handedness[i][0].score, aspect)); }
      self.postMessage({ type: "seen", seen, ms: performance.now() - t0 });
    } catch (e) { self.postMessage({ type: "failed", message: String(e) }); }
    finally { bmp.close(); }
  }
};
