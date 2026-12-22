import { SRGBColorSpace, Texture, TextureLoader, type Group } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { JointName } from "../contract";

type Arr = Float32Array | Uint16Array | Uint8Array;
export interface BodyData { joints: Record<JointName, [number, number, number]>; parts: Record<string, { picture: string | null }>; hair: string[]; count: number; f(name: string): Float32Array; i(name: string): Uint16Array; b(name: string): Uint8Array; has(name: string): boolean }
const DIR = "/models/v3/";
const bodies = new Map<string, Promise<BodyData>>(), pictures = new Map<string, Promise<Texture>>(), models = new Map<string, Promise<Group>>();
const once = <T>(m: Map<string, Promise<T>>, key: string, make: () => Promise<T>) => { let p = m.get(key); if (!p) { p = make(); m.set(key, p); p.catch(() => m.delete(key)); } return p; };

export const loadBody = (name: "man" | "woman") => once(bodies, name, async () => {
  const r = await fetch(`${DIR}${name}.bin`); if (!r.ok || !r.body) throw new Error(`The body did not load (${r.status}).`);
  const buf = await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(), n = new DataView(buf).getUint32(0, true);
  const { arrays, ...head } = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as Omit<BodyData, "f" | "i" | "b" | "has"> & { arrays: [string, string, number, number][] };
  const all = new Map<string, Arr>(arrays.map(([k, t, at, len]) => [k, new ({ f4: Float32Array, u2: Uint16Array, u1: Uint8Array } as const)[t as "f4" | "u2" | "u1"](buf, 4 + n + at, len)]));
  const get = (k: string) => { const a = all.get(k); if (!a) throw new Error(`The body has no part "${k}".`); return a; };
  return { ...head, f: (k) => get(k) as Float32Array, i: (k) => get(k) as Uint16Array, b: (k) => get(k) as Uint8Array, has: (k) => all.has(k) };
});
/** Shared pictures. They stay in memory, because each new fight uses them again. */
export const loadPicture = (name: string, color = true) => once(pictures, name, async () => {
  const t = await new TextureLoader().loadAsync(name.startsWith("data:") ? name : `${DIR}${name}.webp`); if (color) t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t;
});
export const loadModel = (name: string) => once(models, name, async () => (await new GLTFLoader().loadAsync(`${DIR}${name}.glb`)).scene);
export async function facePicture(url: string) { const t = await new TextureLoader().loadAsync(url); t.colorSpace = SRGBColorSpace; return t; }
