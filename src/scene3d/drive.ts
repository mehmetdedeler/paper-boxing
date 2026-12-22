import { Euler, Matrix4, Object3D, Quaternion, Vector3 } from "three";
import { clamp, lerp } from "@/tracking/geometry";
import { ELL, ELR, NOSE, SHL, SHR, WRL, WRR, type ArmPose, type Pt3 } from "@/tracking/types";
import { settled, type Body } from "./body";
import { BODY, type Boxer, type JointName, type JointOffset } from "./contract";

export const JOINTS: JointName[] = ["hips", "spine", "chest", "neck", "head", "shoulderL", "elbowL", "wristL", "shoulderR", "elbowR", "wristR", "hipL", "kneeL", "ankleL", "hipR", "kneeR", "ankleR"];
export const zeroOffsets = () => Object.fromEntries(JOINTS.map((j) => [j, { x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0 }])) as Record<JointName, JointOffset>;
const FOOT_X = 0.16, FOOT_Z = 0.13;

const a = new Vector3(), b = new Vector3(), c = new Vector3(), S = new Vector3(), T = new Vector3(), H = new Vector3(), E = new Vector3(), up = new Vector3(), fo = new Vector3(), X = new Vector3(), Y = new Vector3(), Z = new Vector3();
const m = new Matrix4(), q = new Quaternion(), world = new Quaternion(), probe = new Object3D();
/** The last elbow axis of each fighter. */
const axes = new WeakMap<Boxer, { L: Vector3; R: Vector3 }>();

/**
 * Puts the 3D boxer in the player's real pose. The fists go to the true 3D place of the player's fists.
 * Then it adds the offsets of the animations on top. `loose` is 0 for the live arms and 1 for arms that hang free.
 */
export function drive(boxer: Boxer, pose: ArmPose, off: Record<JointName, JointOffset>, loose = 0, body: Body = settled(pose)) {
  const J = boxer.joints, p = pose.pts, live = 1 - loose;
  const tilt = Math.atan2(p[SHL][1] - p[SHR][1], p[SHL][0] - p[SHR][0]) * live, turn = (body.hips + body.spine + body.chest) * live;
  const pitch = body.pitch * live, roll = body.roll * live, side = clamp(pose.lean[0] * 0.32, -0.45, 0.45) * live, sink = clamp(pose.lean[1] * 0.32, -0.03, 0.4) * live;

  // The body follows the shoulders: the hips take a part of each move, and the spine takes the rest.
  const r = boxer.size.rest; J.hips.position.set(side * 0.55 + body.x * live, r.hips[1] - 0.025 - sink * 0.8 - body.drop * live, r.hips[2] + body.z * live); J.hips.rotation.set(0, body.hips * live, 0);
  J.spine.rotation.set(pitch * 0.6 + sink * 0.3, body.spine * live, -tilt * 0.4 - side * 0.5 + roll * 0.55); J.chest.rotation.set(pitch * 0.4 + sink * 0.2, body.chest * live, -tilt * 0.5 - side * 0.45 + roll * 0.45);
  // The shoulder blades slide on the back. The collar bone goes with them.
  J.shoulderL.position.set(r.shoulderL[0] - Math.abs(body.frontL) * 0.25 * live, r.shoulderL[1] + body.upL * live, r.shoulderL[2] + body.frontL * live); J.shoulderR.position.set(r.shoulderR[0] + Math.abs(body.frontR) * 0.25 * live, r.shoulderR[1] + body.upR * live, r.shoulderR[2] + body.frontR * live);
  const nod = pose.look[1] * live, tip = clamp(p[NOSE][0] - Math.sin(tilt) * 0.57, -0.6, 0.6) * live;
  // The eyes stay on the rival, so the neck turns against the body.
  J.neck.rotation.set(nod * 0.4 - pitch * 0.4, pose.look[0] * 0.4 * live - turn * 0.44, -tip * 0.5 + tilt * 0.3 - roll * 0.4); J.head.rotation.set(nod * 0.5 - pitch * 0.4, pose.look[0] * 0.5 * live - turn * 0.46, -tip * 0.4 + tilt * 0.2 - roll * 0.4);
  const feet = body.feet ?? { L: [0, 0], R: [0, 0] };
  leg(boxer, "L", FOOT_X, FOOT_Z + feet.L[0], body.heelL * live, feet.L[1]); leg(boxer, "R", -FOOT_X, -FOOT_Z + feet.R[0], body.heelR * live, feet.R[1]);

  J.hips.updateWorldMatrix(true, true);
  arm(boxer, "L", p[WRL], p[ELL], pose.reach[0], pose.turn[0], loose); arm(boxer, "R", p[WRR], p[ELR], pose.reach[1], pose.turn[1], loose);

  for (const j of JOINTS) {
    const o = off[j], n = J[j]; n.rotation.x += o.x; n.rotation.y += o.y; n.rotation.z += o.z;
    if (j === "hips") { n.position.x += o.px; n.position.y += o.py; n.position.z += o.pz; } else if (j === "shoulderL" || j === "shoulderR") { n.position.x += o.px; n.position.y += o.py; n.position.z += o.pz; } else { const z = r[j]; n.position.set(z[0] + o.px, z[1] + o.py, z[2] + o.pz); }
  }
}

/** Keeps each foot on its place on the floor. When the heel goes up, the toes stay, and the foot turns with the hips. */
function leg(boxer: Boxer, h: "L" | "R", fx: number, fz: number, heel: number, lift: number) {
  const J = boxer.joints, { rest, thigh, shin, ankleY } = boxer.size, hips = J.hips, yaw = hips.rotation.y, [ox, oy, oz] = rest[`hip${h}`];
  const hx = hips.position.x + ox * Math.cos(yaw) + oz * Math.sin(yaw), hy = hips.position.y + oy, hz = hips.position.z - ox * Math.sin(yaw) + oz * Math.cos(yaw);
  const dx = fx - hx, dy = ankleY + heel * 0.07 + lift - hy, dz = fz + heel * 0.035 - hz, len = clamp(Math.hypot(dx, dy, dz), 0.3, thigh + shin - 0.002);
  const knee = Math.PI - Math.acos(clamp((thigh ** 2 + shin ** 2 - len ** 2) / (2 * thigh * shin), -1, 1)), pitch = Math.atan2(dz, -dy), half = knee / 2;
  const roll = Math.asin(clamp(dx / len, -0.9, 0.9));
  // The way of the leg is in the space of the root, so take the turn of the hips away.
  turned.set(-pitch - half, 0, roll); J[`hip${h}`].quaternion.setFromEuler(turned).premultiply(q.setFromAxisAngle(up.set(0, 1, 0), -yaw));
  J[`knee${h}`].rotation.set(knee, 0, 0); J[`ankle${h}`].rotation.set(pitch - half + heel * 0.5, (h === "L" ? 1 : -1) * 0.25 + yaw * heel, -roll);
}
const turned = new Euler();

function arm(boxer: Boxer, h: "L" | "R", fist: Pt3, elbow: Pt3, reach: number, turn: number, loose: number) {
  const { upper: U, fore, unit: UNIT } = boxer.size, FORE = fore + BODY.gloveCenter; let last = axes.get(boxer); if (!last) axes.set(boxer, (last = { L: new Vector3(1, 0, 0), R: new Vector3(1, 0, 0) }));
  const J = boxer.joints, shoulder = J[`shoulder${h}`], root = boxer.root, sign = h === "L" ? 1 : -1;
  // All sums are in the space of the boxer. The middle of the two shoulders is the start point of the tracked points.
  a.setFromMatrixPosition(J.shoulderL.matrixWorld); b.setFromMatrixPosition(J.shoulderR.matrixWorld); c.addVectors(a, b).multiplyScalar(0.5); root.worldToLocal(c);
  S.setFromMatrixPosition(shoulder.matrixWorld); root.worldToLocal(S);
  T.set(c.x + fist[0] * UNIT, c.y - fist[1] * UNIT, c.z + fist[2] * UNIT); H.set(c.x + elbow[0] * UNIT, c.y - elbow[1] * UNIT, c.z + elbow[2] * UNIT);
  if (loose > 0) { a.set(S.x + sign * 0.06, S.y - U - FORE + 0.02, S.z + 0.03); T.lerp(a, loose); a.set(S.x + sign * 0.1, S.y - U, S.z); H.lerp(a, loose); }

  const d = a.subVectors(T, S), real = d.length() || 1e-6, len = clamp(real, Math.abs(FORE - U) + 0.09, U + FORE - 0.004); d.multiplyScalar(1 / real); T.copy(S).addScaledVector(d, len);
  const along = (U ** 2 - FORE ** 2 + len ** 2) / (2 * len), out = Math.sqrt(Math.max(0, U ** 2 - along ** 2));
  b.subVectors(H, S); b.addScaledVector(d, -b.dot(d)); if (b.length() < 0.01) b.set(sign * 0.4, -1, 0).addScaledVector(d, -b.dot(d)); b.normalize();
  E.copy(S).addScaledVector(d, along).addScaledVector(b, out); up.subVectors(E, S).normalize(); fo.subVectors(T, E).normalize();

  // The elbow is a hinge. Its axis is square to both arm parts. A straight arm keeps the last axis.
  X.crossVectors(fo, up); if (X.length() > 0.12) last[h].copy(X.normalize()); else { X.copy(last[h]).addScaledVector(up, -last[h].dot(up)); if (X.length() < 0.1) X.set(1, 0, 0); X.normalize(); }
  Y.copy(up).negate(); Z.crossVectors(X, Y).normalize(); m.makeBasis(X, Y, Z); q.setFromRotationMatrix(m);
  probe.matrixWorld.copy(root.matrixWorld).invert().multiply(shoulder.parent!.matrixWorld); world.setFromRotationMatrix(probe.matrixWorld).invert();
  shoulder.quaternion.copy(world.multiply(q)); J[`elbow${h}`].rotation.set(-Math.acos(clamp(up.dot(fo), -1, 1)), 0, 0);
  // The fist turns with the punch, like in real boxing: the back of the hand goes up. A small side bend follows the seen hand.
  const seen = Math.atan2(fo.x, fo.y), bend = Math.atan2(Math.sin(turn - seen), Math.cos(turn - seen)), upright = clamp(1 - Math.abs(fo.z) * 1.4);
  J[`wrist${h}`].rotation.set(0, sign * lerp(-0.25, -1.35, reach) * (1 - loose), clamp(bend, -0.45, 0.45) * upright * (1 - loose));
}
