import { Group, Object3D } from "three";
import { BODY, sizeOf, type Boxer, type JointName } from "@/scene3d/contract";
/** Only the joints of the boxer, for tests. */
export function skeleton(): Boxer {
  const root = new Group(), joints = {} as Record<JointName, Object3D>;
  const add = (n: JointName, to: Object3D, x: number, y: number) => { const o = new Object3D(); o.position.set(x, y, 0); to.add(o); joints[n] = o; return o; };
  const hips = add("hips", root, 0, BODY.hipsY), chest = add("chest", add("spine", hips, 0, BODY.spine), 0, BODY.chest); add("head", add("neck", chest, 0, BODY.neck), 0, BODY.head);
  for (const h of ["L", "R"] as const) {
    const s = h === "L" ? 1 : -1;
    add(`wrist${h}`, add(`elbow${h}`, add(`shoulder${h}`, chest, s * BODY.shoulderX, BODY.shoulderY), 0, -BODY.upper), 0, -BODY.fore);
    add(`ankle${h}`, add(`knee${h}`, add(`hip${h}`, hips, s * BODY.hipX, 0), 0, -BODY.thigh), 0, -BODY.shin);
  }
  const y = BODY.hipsY + BODY.spine + BODY.chest, sh = y + BODY.shoulderY, k = BODY.hipsY - BODY.thigh, at = (s: number) => ({ shoulder: [s * BODY.shoulderX, sh, 0], elbow: [s * BODY.shoulderX, sh - BODY.upper, 0], wrist: [s * BODY.shoulderX, sh - BODY.upper - BODY.fore, 0], hip: [s * BODY.hipX, BODY.hipsY, 0], knee: [s * BODY.hipX, k, 0], ankle: [s * BODY.hipX, k - BODY.shin, 0] });
  const places = { hips: [0, BODY.hipsY, 0], spine: [0, BODY.hipsY + BODY.spine, 0], chest: [0, y, 0], neck: [0, y + BODY.neck, 0], head: [0, y + BODY.neck + BODY.head, 0], ...Object.fromEntries((["L", "R"] as const).flatMap((h) => Object.entries(at(h === "L" ? 1 : -1)).map(([n, p]) => [n + h, p]))) } as unknown as Record<JointName, [number, number, number]>;
  return { size: sizeOf(places), update() {}, root, joints, setFace() {}, setDamage() {}, setView() {}, dispose() {} };
}
