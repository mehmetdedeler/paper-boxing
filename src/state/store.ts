import { create } from "zustand";
import { DEFAULT_LOOK, LookSchema, type Look } from "@shared/look";
import type { Phase, PlayerInfo, Side, Stats } from "@shared/protocol";

export type Screen = "home" | "camera" | "fighter" | "lobby" | "fight";
export type InputKind = "camera" | "keyboard";
export interface Settings { sensitivity: number; smoothing: number; cameraId: string; sound: boolean; preview: boolean; view: "eyes" | "behind"; /** The hand that is in front in the stance. */ front: "L" | "R" }
export interface Result { winner: Side | null; reason: "knockout" | "time" | "left"; stats: Record<Side, Stats> }
export interface Store {
  screen: Screen; mode: "online" | "practice"; input: InputKind; name: string; joinCode: string | null;
  code: string | null; me: Side; phase: Phase; players: PlayerInfo[]; leftMs: number; paused: boolean; energy: number; /** No energy left: the player must take a break. */ tired: boolean; blocking: boolean;
  /** What my hands cover now, and the last thing that happened. */
  guard: { head: boolean; body: boolean }; call: { text: string; good: boolean; id: number } | null;
  /** My own fighter. `made` is true after the player saw the fighter screen once. */
  look: Look; made: boolean; shareFace: boolean;
  /** Who stands in the ring while you wait: a 3D fighter that copies you, or the coach. */
  warmup: "mirror" | "coach";
  countdown: number | null; result: Result | null; lost: boolean; error: string | null; connecting: boolean; settings: Settings; hurtAt: number;
}
const saved = (): Partial<Settings> & { name?: string } => { try { return JSON.parse(localStorage.getItem("paper-boxing") ?? "{}"); } catch { return {}; } };
const { name = "", ...old } = saved();
/** The fighter is only in this browser. */
const old2 = ((): { look?: unknown; made?: boolean; shareFace?: boolean } => { try { return JSON.parse(localStorage.getItem("paper-boxing-fighter") ?? "{}"); } catch { return {}; } })();
const savedLook = (): Look => { const r = LookSchema.safeParse(old2.look); return r.success ? r.data : DEFAULT_LOOK; };
const query = new URLSearchParams(location.search);
const room = query.get("room")?.toUpperCase() ?? "";
export const useStore = create<Store>(() => ({
  screen: "home", mode: "online", input: query.get("input") === "keyboard" ? "keyboard" : "camera", name, joinCode: /^[A-Z]{5}$/.test(room) ? room : null,
  code: null, me: "red", phase: "lobby", players: [], leftMs: 90_000, paused: false, energy: 100, tired: false, blocking: false, guard: { head: false, body: false }, call: null, look: savedLook(), made: old2.made === true, shareFace: old2.shareFace === true, warmup: "mirror", countdown: null, result: null, lost: false, error: null, connecting: false, hurtAt: 0,
  settings: { sensitivity: 5, smoothing: 5, cameraId: "", sound: true, preview: true, view: "eyes", front: "L", ...old },
}));
export const set = useStore.setState, get = useStore.getState;
export function save() { const s = get(); try { localStorage.setItem("paper-boxing", JSON.stringify({ ...s.settings, name: s.name })); localStorage.setItem("paper-boxing-fighter", JSON.stringify({ look: s.look, made: s.made, shareFace: s.shareFace })); } catch { /* private window */ } }
export const isDebug = query.get("debug") === "1";
