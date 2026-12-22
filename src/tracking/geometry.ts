import type { P3 } from "./types";
export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const dist3 = (a: P3, b: P3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** Angle at the elbow in degrees. A straight arm is 180. */
export function elbowAngle(s: P3, e: P3, w: P3): number {
  const a = [s.x - e.x, s.y - e.y, s.z - e.z], b = [w.x - e.x, w.y - e.y, w.z - e.z];
  const la = Math.hypot(...a), lb = Math.hypot(...b);
  if (la < 1e-6 || lb < 1e-6) return 0;
  return (Math.acos(clamp((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb), -1, 1)) * 180) / Math.PI;
}
