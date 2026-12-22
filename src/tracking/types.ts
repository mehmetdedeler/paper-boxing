export interface P3 { x: number; y: number; z: number; v: number }
/** Order for all point lists in the app. The first seven are also sent to the rival. */
export const NOSE = 0, SHL = 1, SHR = 2, ELL = 3, ELR = 4, WRL = 5, WRR = 6;
/** More body points, only used on this computer. */
export const EARL = 7, EARR = 8, HIPL = 9, HIPR = 10, PINKYL = 11, PINKYR = 12, INDEXL = 13, INDEXR = 14;
/** MediaPipe index for each of our body points. */
export const MP_INDEX = [0, 11, 12, 13, 14, 15, 16, 7, 8, 23, 24, 17, 18, 19, 20];

/** One hand from the hand model. x and y are from 0 to 1 in the picture. */
export interface HandSeen {
  /** Middle of the palm, or of the fist. */
  x: number; y: number;
  /** Palm size in picture heights. It grows when the fist comes nearer. */
  size: number;
  /** Which way the hand points. 0 is up. Radians, not mirrored. */
  turn: number;
  label: "L" | "R"; score: number;
  /** The 21 hand points, for the preview. */
  pts: [number, number][];
}
/** One camera picture after the models. Never mirrored. y points down, smaller z is nearer to the camera. */
export interface RawFrame {
  at: number;
  /** x and y from 0 to 1 in the picture. */
  image: P3[];
  /** Meters. */
  world: P3[];
  hands: HandSeen[];
  aspect: number;
}
/** One arm in the player's own guard: elbow angle, elbow height below the shoulder, palm size, and distance from the face. */
export interface RestArm { angle: number; drop: number; palm: number; face: number }
export interface Calibration { shoulder: number; cx: number; cy: number; /** Distance between the ears in picture heights. 0 when the camera does not see them. */ ears?: number; rest: { L: RestArm; R: RestArm } }
export type Pt = [number, number];
/** x, y and z in body units. y points down. z points from the player to the camera. */
export type Pt3 = [number, number, number];
/** Real arm lengths in body units: shoulder to elbow, and elbow to the middle of the fist. */
export const UPPER = 0.78, FORE = 0.98;
/**
 * pts are 3D points around the middle of the shoulders. The shoulders are 1 unit apart. WRL and WRR are the middle of each fist.
 * look is the turn of the head: to the side and up or down, in radians.
 */
export interface ArmPose { pts: Pt3[]; lean: Pt; /** How far the body moved to the camera. Below 0 is back. Body units. */ near: number; look: Pt; reach: [number, number]; turn: [number, number]; block: boolean }
