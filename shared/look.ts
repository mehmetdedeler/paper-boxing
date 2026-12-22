import { z } from "zod";
/** How a player's fighter looks. The rival's computer gets the same data. */
export const HAIR = { man: ["short01", "short02", "short03", "short04", "afro01", "none"], woman: ["ponytail01", "short03", "bob01", "braid01", "rehmanpolanski_hair_bun_brown", "afro01", "none"] } as const;
export const LookSchema = z.object({
  body: z.enum(["man", "woman"]), hair: z.string().max(40), hairColor: z.string().regex(/^#[0-9a-f]{6}$/i), skin: z.enum(["caucasian", "asian", "african"]),
  /** Changes the skin color a little: red, green, blue. */
  tint: z.tuple([z.number().min(0.2).max(3), z.number().min(0.2).max(3), z.number().min(0.2).max(3)]), eyes: z.enum(["brown", "darkbrown", "blue", "green", "grey", "brownlight"]),
  /** 468 face points (x, y, z, times 4096) in a small square picture of the face. Only with the player's OK. */
  face: z.object({ pts: z.array(z.number().int().min(-20000).max(20000)).length(1404), picture: z.string().max(90_000).regex(/^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/=]+$/) }).nullable(),
});
export type Look = z.infer<typeof LookSchema>;
export const DEFAULT_LOOK: Look = { body: "man", hair: "short02", hairColor: "#2a1d16", skin: "caucasian", tint: [1, 1, 1], eyes: "darkbrown", face: null };
export const COACH_LOOK: Look = { body: "man", hair: "short04", hairColor: "#17120f", skin: "african", tint: [1, 1, 1], eyes: "darkbrown", face: null };
