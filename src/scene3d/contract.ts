import type { PunchKind } from "@shared/protocol";
import type { Group, Object3D, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from "three";

/**
 * Units are meters. y is up. A boxer stands on y = 0 and faces +z.
 * L is the boxer's own left side, at +x, because the boxer faces +z.
 */
export type JointName =
  | "hips" | "spine" | "chest" | "neck" | "head"
  | "shoulderL" | "elbowL" | "wristL" | "shoulderR" | "elbowR" | "wristR"
  | "hipL" | "kneeL" | "ankleL" | "hipR" | "kneeR" | "ankleR";
export type Face = "normal" | "blink" | "effort" | "hit" | "tired" | "out" | "happy";

/**
 * Tree: root > hips > spine > chest > neck > head, chest > shoulder > elbow > wrist, hips > hip > knee > ankle.
 * Rest pose: every joint has zero rotation. Arms and legs hang straight down (-y). Elbow, wrist, knee and ankle lie exactly on the -y axis of their parent.
 * The glove is fixed to the wrist. Its middle is GLOVE_CENTER below the wrist (-y), the knuckles point to -y, and the thumb looks to the middle of the body and +z when the arm hangs.
 */
export const BODY = {
  hipsY: 0.98, spine: 0.14, chest: 0.2, neck: 0.25, head: 0.1,
  shoulderX: 0.2, shoulderY: 0.17,   // from the chest joint
  upper: 0.29, fore: 0.27, gloveCenter: 0.1,
  hipX: 0.1, thigh: 0.45, shin: 0.45,
} as const;
type V = [number, number, number];
/** The real sizes of one fighter. Each body has other sizes. */
export interface Size { rest: Record<JointName, V>; upper: number; fore: number; thigh: number; shin: number; ankleY: number; shoulderY: number; eyeY: number; /** One body unit (the real shoulder width) in meters. */ unit: number }
/** Finds the sizes from the joint places of a standing body. Arm and leg joints hang exactly under each other. */
export function sizeOf(j: Record<JointName, V>): Size {
  const d = (a: JointName, b: JointName): V => [j[b][0] - j[a][0], j[b][1] - j[a][1], j[b][2] - j[a][2]], len = (a: JointName, b: JointName) => Math.hypot(...d(a, b));
  const upper = len("shoulderL", "elbowL"), fore = len("elbowL", "wristL"), thigh = len("hipL", "kneeL"), shin = len("kneeL", "ankleL"), down = (v: number): V => [0, -v, 0];
  return {
    rest: { hips: j.hips, spine: d("hips", "spine"), chest: d("spine", "chest"), neck: d("chest", "neck"), head: d("neck", "head"), shoulderL: d("chest", "shoulderL"), shoulderR: d("chest", "shoulderR"), elbowL: down(upper), elbowR: down(upper), wristL: down(fore), wristR: down(fore), hipL: d("hips", "hipL"), hipR: d("hips", "hipR"), kneeL: down(thigh), kneeR: down(thigh), ankleL: down(shin), ankleR: down(shin) },
    upper, fore, thigh, shin, ankleY: j.ankleL[1], shoulderY: j.shoulderL[1], eyeY: j.head[1] + 0.045, unit: (upper + fore + BODY.gloveCenter) / 1.7,
  };
}

export interface Boxer {
  size: Size;
  /** Moves the face softly to its new mood. dt in milliseconds. */
  update(dt: number): void;
  root: Group;
  joints: Record<JointName, Object3D>;
  setFace(face: Face): void;
  /** 0 is fresh, 3 is very hurt: red marks, a swollen eye, sweat, messy hair. */
  setDamage(level: 0 | 1 | 2 | 3): void;
  /** "arms" shows only the forearms and gloves, for the player's own view. The camera is then inside the head. */
  setView(view: "full" | "arms"): void;
  dispose(): void;
}

export interface Ring {
  root: Group;
  /** Moves the crowd, the lights and the dust. */
  update(dt: number): void;
  /** The crowd jumps and lights flash. 0 to 1. */
  cheer(power: number): void;
  dispose(): void;
}
/** Also sets the background, fog, lights and shadows of the scene. The fight happens at x = 0, z from -1.6 to 0.3. The camera is near z = 0 and looks to -z. */
export type MakeRing = (scene: Scene, renderer: WebGLRenderer) => Ring;

/** Added on top of the live pose. All zero before each frame. Rotations are Euler XYZ in radians. px, py and pz are meters. */
export interface JointOffset { x: number; y: number; z: number; px: number; py: number; pz: number }

export interface FightContext {
  scene: Scene; camera: PerspectiveCamera; reducedMotion: boolean;
  shake(strength: number, ms: number): void;   // strength in meters, about 0.005 to 0.05
  freeze(ms: number): void;                    // hit stop. The scene owns it.
  cheer(power: number): void;
}
export interface Rival {
  boxer: Boxer; offsets: Record<JointName, JointOffset>;
  /** false only during a knockout: the arms fall loose and follow only the animation. */
  setLive(on: boolean): void;
}
export interface Effect { update(dt: number): boolean; destroy(): void }
export interface PunchInfo { from: "left" | "right"; power: number; point: Vector3; kind?: PunchKind; body?: boolean }
/** Every effect returns false from update when it is finished. dt is in milliseconds. */
export interface Effects3D {
  idle(r: Rival, c: FightContext): Effect;
  swing(glove: Object3D, c: FightContext, o: { power: number }): Effect;
  hit(r: Rival, c: FightContext, o: PunchInfo): Effect;
  blocked(r: Rival, c: FightContext, o: PunchInfo): Effect;
  damageUp(r: Rival, c: FightContext, o: { level: 1 | 2 | 3 }): Effect;
  knockout(r: Rival, c: FightContext): Effect;
  win(r: Rival, c: FightContext): Effect;
  /** I get hit: the camera jolts. Restore the camera offsets at the end. */
  hurt(c: FightContext, o: { power: number; blocked: boolean; kind?: PunchKind; body?: boolean; from?: "left" | "right"; addCamera(x: number, y: number, z: number, rx: number, ry: number, rz: number): void }): Effect;
}
