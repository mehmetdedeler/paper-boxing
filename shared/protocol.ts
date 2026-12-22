import { z } from "zod";
import { LookSchema, type Look } from "./look.js";

export type Side = "red" | "teal";
export type Hand = "L" | "R";
export type PunchKind = "straight" | "hook" | "uppercut" | "overhand";
export type Target = "head" | "body";
export const OutcomeSchema = z.enum(["head", "body", "block", "miss"]);
export type Outcome = z.infer<typeof OutcomeSchema>;
export const otherSide = (s: Side): Side => (s === "red" ? "teal" : "red");

const n = z.number().finite().min(-20).max(20);
const unit = z.number().min(0).max(1);
/** Order: face, shoulderL, shoulderR, elbowL, elbowR, fistL, fistR. 3D body units, not mirrored, y points down, z points to the camera. */
export const PoseSchema = z.object({
  t: z.literal("pose"),
  seq: z.number().int().nonnegative(),
  pts: z.array(z.tuple([n, n, n])).length(7),
  /** How far the body moved from its place in the camera check. */
  lean: z.tuple([n, n]),
  /** How far the body is in front of its place in the camera check. Below 0 is back. */
  near: n.default(0),
  /** Head turn to the side and up or down. Radians. */
  look: z.tuple([n, n]),
  reach: z.tuple([unit, unit]),
  /** Direction of each fist. 0 is up. Radians. */
  turn: z.tuple([n, n]),
  block: z.boolean(),
});
export type PoseMsg = z.infer<typeof PoseSchema>;

const PunchSchema = z.object({
  t: z.literal("punch"), id: z.string().min(1).max(40), hand: z.enum(["L", "R"]), power: unit, tired: z.boolean(),
  kind: z.enum(["straight", "hook", "uppercut", "overhand"]), target: z.enum(["head", "body"]),
  /** Where the fist ends: to the side and below the shoulders of the player who punches. Body units. */
  aim: z.tuple([n, n]).optional(),
  /** How far the player stepped in (more than 0) or back at this moment. */
  near: n.default(0),
  /** The hand that is behind in the stance. It has a longer way, so it hits harder. */
  rear: z.boolean().default(false),
});
export type PunchMsg = z.infer<typeof PunchSchema>;
export type Punch = Omit<PunchMsg, "t" | "id" | "tired">;

export const ClientMsgSchema = z.discriminatedUnion("t", [
  z.object({
    t: z.literal("join"), code: z.string().regex(/^[A-Z]{5}$/).nullable(),
    name: z.string().trim().min(1).max(16), token: z.string().min(8).max(64),
    resume: z.boolean().optional(),
  }),
  z.object({ t: z.literal("ready"), ready: z.boolean() }),
  z.object({ t: z.literal("leave") }),
  z.object({ t: z.literal("look"), look: LookSchema }),
  z.object({ t: z.literal("ping"), at: z.number() }),
  PoseSchema,
  PunchSchema,
  z.object({ t: z.literal("hit"), id: z.string().min(1).max(40), outcome: OutcomeSchema }),
]);
export type ClientMsg = z.infer<typeof ClientMsgSchema>;

export type Phase = "lobby" | "countdown" | "fight" | "result";
export interface PlayerInfo { side: Side; name: string; ready: boolean; connected: boolean; health: number; }
export interface Stats { landed: number; blocked: number; slipped: number; thrown: number; }

export type ServerMsg =
  | { t: "room"; code: string; you: Side; phase: Phase; players: PlayerInfo[] }
  | { t: "start"; fight: number; countdownMs: number }
  | { t: "clock"; leftMs: number; paused: boolean }
  | { t: "look"; look: Look }
  | PoseMsg
  | PunchMsg
  | { t: "hit"; id: string; target: Side; hand: Hand; kind: PunchKind; rear: boolean; power: number; aim?: [number, number]; outcome: Outcome; damage: number; health: number }
  | { t: "end"; winner: Side | null; reason: "knockout" | "time" | "left"; stats: Record<Side, Stats> }
  | { t: "left"; side: Side; graceMs: number }
  | { t: "error"; code: "not-found" | "full" | "bad"; message: string }
  | { t: "pong"; at: number };
