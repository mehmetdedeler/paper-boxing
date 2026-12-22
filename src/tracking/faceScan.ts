import type { FaceLandmarker } from "@mediapipe/tasks-vision";
import type { Look } from "@shared/look";
import { skinColor } from "@/scene3d/fighter/face";

/** Middle color of each skin picture in linear light. */
const line = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), rgb = (c: number[]) => c.map(line) as [number, number, number];
const SKINS = { man: { caucasian: rgb([242, 189, 156]), asian: rgb([217, 172, 144]), african: rgb([91, 60, 41]) }, woman: { caucasian: rgb([232, 194, 169]), asian: rgb([243, 199, 172]), african: rgb([108, 64, 43]) } };
let model: Promise<FaceLandmarker> | null = null;
const load = () => (model ??= (async () => {
  const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision"), files = await FilesetResolver.forVisionTasks("/mediapipe");
  return FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: "/mediapipe/face_landmarker.task", delegate: "CPU" }, runningMode: "IMAGE", numFaces: 1 });
})().catch((e) => { model = null; throw e; }));
const SIZE = 384;
/** The edge of each eye, and the skin under it. */
const EYES = [[[33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7], [228, 229, 230, 231]], [[263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249], [448, 449, 450, 451]]] as const;
export type Scan = Pick<Look, "face" | "skin" | "tint"> & { hairColor: string | null };
const hex = (c: number[]) => `#${c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`;

/** Picks the nearest skin and the tint that make the body fit the face. */
export function matchSkin(c: [number, number, number], body: Look["body"]): Pick<Look, "skin" | "tint"> {
  const lum = (a: readonly number[]) => a[0] * 0.21 + a[1] * 0.72 + a[2] * 0.07, all = SKINS[body];
  const skin = (Object.keys(all) as Look["skin"][]).reduce((a, b) => (Math.abs(Math.log(lum(c) / lum(all[b]))) < Math.abs(Math.log(lum(c) / lum(all[a]))) ? b : a));
  return { skin, tint: c.map((v, i) => Math.min(2.4, Math.max(0.25, v / all[skin][i]))) as [number, number, number] };
}
/** Reads the player's face from the camera. All of this happens on this computer. */
export async function scanFace(video: HTMLVideoElement | HTMLCanvasElement | HTMLImageElement, body: Look["body"]): Promise<Scan> {
  const W = video instanceof HTMLVideoElement ? video.videoWidth : video instanceof HTMLImageElement ? video.naturalWidth : video.width, H = video instanceof HTMLVideoElement ? video.videoHeight : video instanceof HTMLImageElement ? video.naturalHeight : video.height;
  const full = new OffscreenCanvas(W, H), fc = full.getContext("2d", { willReadFrequently: true })!; fc.drawImage(video, 0, 0); // one still picture for all steps
  const p = (await load()).detect(full as unknown as HTMLCanvasElement).faceLandmarks[0]; if (!p) throw new Error("We cannot see your face. Look at the camera.");
  const at = (i: number) => [p[i].x * W, p[i].y * H, p[i].z * W], l = at(234), r = at(454), nose = at(1), width = Math.hypot(r[0] - l[0], r[1] - l[1]);
  if (width < 50) throw new Error("Come closer to the camera."); const side = (nose[0] - l[0]) / (r[0] - l[0]); if (side < 0.36 || side > 0.64) throw new Error("Look straight at the camera.");
  const xs = p.map((q) => q.x * W), ys = p.map((q) => q.y * H), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), size = Math.max(x1 - x0, y1 - y0) * 1.16, left = (x0 + x1 - size) / 2, top = (y0 + y1 - size) / 2;
  const small = new OffscreenCanvas(SIZE, SIZE), sc = small.getContext("2d", { willReadFrequently: true })!; sc.imageSmoothingQuality = "high"; sc.drawImage(full, left, top, size, size, 0, 0, SIZE, SIZE);
  const pts = p.slice(0, 468).flatMap((q) => [(q.x * W - left) / size, (q.y * H - top) / size, (q.z * W) / size]).map((v) => Math.round(v * 4096));
  let px = sc.getImageData(0, 0, SIZE, SIZE), c = skinColor(px, pts); const bright = c[0] * 0.21 + c[1] * 0.72 + c[2] * 0.07;
  // A dark room makes a dark picture. Lift it a little, but keep the player's own color.
  const lift = Math.min(1.5, Math.max(1, 0.16 / Math.max(0.02, bright))); if (lift > 1.02) { const g = lift ** (1 / 2.2); for (let i = 0; i < px.data.length; i++) if (i % 4 !== 3) px.data[i] = Math.min(255, px.data[i] * g); sc.putImageData(px, 0, 0); px = sc.getImageData(0, 0, SIZE, SIZE); c = skinColor(px, pts); }
  // The 3D eyes replace the eyes of the photo, so skin goes over them. Otherwise two pupils show.
  for (const [ring, below] of EYES) {
    const q = ring.map((i) => [(pts[i * 3] / 4096) * SIZE, (pts[i * 3 + 1] / 4096) * SIZE]), cx = q.reduce((s, a) => s + a[0], 0) / q.length, cy = q.reduce((s, a) => s + a[1], 0) / q.length, m = [0, 0, 0];
    for (const i of below) { const o = (Math.round((pts[i * 3 + 1] / 4096) * SIZE) * SIZE + Math.round((pts[i * 3] / 4096) * SIZE)) * 4; for (let k = 0; k < 3; k++) m[k] += px.data[o + k] / below.length; }
    sc.save(); sc.filter = "blur(2.5px)"; sc.fillStyle = `rgb(${m.map(Math.round).join(",")})`; sc.beginPath(); q.forEach(([x, y], n) => { const a = cx + (x - cx) * 1.18, b = cy + (y - cy) * 1.45; if (n) sc.lineTo(a, b); else sc.moveTo(a, b); }); sc.fill(); sc.restore();
  }
  // The hair is just above the forehead.
  const top10 = at(10), chin = at(152), up = [(top10[0] - chin[0]) * 0.13, (top10[1] - chin[1]) * 0.13], hx = Math.round(top10[0] + up[0]), hy = Math.round(top10[1] + up[1]); let hairColor: string | null = null;
  if (hy > 4 && hx > 12 && hx < W - 12) { const d = fc.getImageData(hx - 10, hy - 4, 20, 8).data, m = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) m[k] += d[i + k] / (d.length / 4); if ((m[0] + m[1] + m[2]) / 3 < 170) hairColor = hex(m); }
  const blob = await small.convertToBlob({ type: "image/webp", quality: 0.86 }), url = await new Promise<string>((ok) => { const f = new FileReader(); f.onload = () => ok(f.result as string); f.readAsDataURL(blob); });
  return { face: { pts, picture: url.replace("image/png", "image/webp") }, ...matchSkin(c, body), hairColor };
}
