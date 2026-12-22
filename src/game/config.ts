/** Start values for finding punches. The debug panel can change them while you play. */
export const TUNING = {
  punchSpeed: 2.2,      // body units per second, for the wrist or the elbow
  punchReach: 0.6,      // how far the arm must open: 0 is guard, 1 is a full punch
  resetReach: 0.35,     // the arm must come back below this before the next punch
  punchWindowMs: 450,   // the arm must open in this time
  minGapMs: 300,
  powerRange: 6,        // speed above punchSpeed that gives full power
  blockDistance: 1.1,   // fist to face: 1 is the edge of the face
  smoothing: 2.2,       // One Euro minimum cutoff; lower is smoother
};
export type Tuning = typeof TUNING;

export const POSE_RATE = 30;
/** Time between seeing a punch and the moment the glove arrives. Milliseconds. */
export const HIT_WAIT = 110;
export const INTERPOLATION_MS = 80;
export const DESIGN = { width: 1600, height: 900 };
