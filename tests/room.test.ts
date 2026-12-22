import { beforeEach, describe, expect, it } from "vitest";
import { ClientMsgSchema, type ServerMsg } from "@shared/protocol";
import { DEFAULT_LOOK } from "@shared/look";
import { Room } from "@shared/room";
import { damageFor, damageLevel, RULES } from "@shared/rules";

let t = 0, room: Room, a: ServerMsg[], b: ServerMsg[]; const sa = (m: ServerMsg) => { a.push(m); }, sb = (m: ServerMsg) => { b.push(m); };
const pass = (ms: number) => { for (let i = 0; i < ms; i += 100) { t += 100; room.tick(); } };
const punch = (id: string, power = 0.2, tired = false) => ({ t: "punch", id, hand: "R", power, tired, kind: "straight", target: "head", rear: true, near: 0 }) as const;
const last = <T extends ServerMsg["t"]>(l: ServerMsg[], k: T) => l.filter((m) => m.t === k).at(-1) as Extract<ServerMsg, { t: T }> | undefined;
const begin = () => { room.handle("red", { t: "ready", ready: true }); room.handle("teal", { t: "ready", ready: true }); pass(3200); };
beforeEach(() => { t = 1000; room = new Room("ABCDE", () => t); a = []; b = []; room.join("token-red", "Ali", sa); room.join("token-teal", "Sara", sb); });

describe("room", () => {
  it("accepts two players only", () => { expect(room.join("token-x", "Third", () => {})).toBeNull(); expect(last(a, "room")!.players.length).toBe(2); });
  it("starts when both are ready", () => {
    room.handle("red", { t: "ready", ready: true }); expect(room.phase).toBe("lobby");
    room.handle("teal", { t: "ready", ready: true }); expect(room.phase).toBe("countdown"); pass(3200); expect(room.phase).toBe("fight");
  });
  it("uses each punch id once, and only the target answers", () => {
    begin(); room.handle("red", punch("p1"));
    room.handle("red", { t: "hit", id: "p1", outcome: "head" }); expect(last(a, "hit")).toBeUndefined();
    room.handle("teal", { t: "hit", id: "p1", outcome: "head" }); room.handle("teal", { t: "hit", id: "p1", outcome: "head" });
    pass(400); room.handle("red", punch("p1")); expect(last(a, "hit")!.health).toBe(97);
    expect(a.filter((m) => m.t === "hit").length).toBe(1);
  });
  it("ends with the same knockout for both, then allows a rematch", () => {
    begin(); for (let i = 0; i < 17; i++) { pass(400); room.handle("red", punch("k" + i, 1)); room.handle("teal", { t: "hit", id: "k" + i, outcome: "head" }); }
    expect(last(a, "end")).toMatchObject({ winner: "red", reason: "knockout" }); expect(last(b, "end")).toEqual(last(a, "end"));
    begin(); expect(room.phase).toBe("fight"); expect(last(b, "room")!.players.every((p) => p.health === 100)).toBe(true);
  });
  it("ends in a draw when the time ends and health is equal", () => { begin(); pass(RULES.fightMs + 200); expect(last(a, "end")).toMatchObject({ winner: null, reason: "time" }); });
  it("pauses for a lost player, lets them back, and ends if they stay away", () => {
    begin(); room.drop("teal", sb); pass(5000); expect(last(a, "clock")!.paused).toBe(true); expect(room.phase).toBe("fight");
    const left = last(a, "clock")!.leftMs; room.join("token-teal", "Sara", sb); expect(last(b, "clock")!.leftMs).toBe(left);
    room.drop("teal", sb); pass(11_000); expect(last(a, "end")).toMatchObject({ winner: "red", reason: "left" });
  });
  it("ignores the close of an old line after a player came back", () => { room.join("token-teal", "Sara", () => {}); room.drop("teal", sb); expect(last(a, "room")!.players[1].connected).toBe(true); });
});
describe("rules", () => {
  it("gives the right damage", () => {
    const d = (outcome: "head" | "body" | "block" | "miss", power = 1, tired = false, kind: "straight" | "hook" | "uppercut" = "straight", rear = true) => damageFor({ power, tired, kind, rear, outcome });
    expect([d("head", 0), d("head"), d("body"), d("block"), d("miss")]).toEqual([2, 6, 3, 1, 0]); expect(d("head", 1, true)).toBe(1); expect(d("head", 1, false, "straight", false)).toBe(4); expect(d("head", 1, false, "hook")).toBe(6);
    for (const kind of ["straight", "hook", "uppercut"] as const) for (const rear of [true, false]) expect(d("head", 1, false, kind, rear)).toBeGreaterThan(d("body", 1, false, kind, rear));
    expect([100, 70, 40, 15].map(damageLevel)).toEqual([0, 1, 2, 3]);
  });
  it("sends the look of a player to the other player, also to one who joins later", () => {
    const look = { ...DEFAULT_LOOK, hair: "short01" }; room.handle("red", { t: "look", look }); expect(last(b, "look")!.look.hair).toBe("short01"); expect(last(a, "look")).toBeUndefined();
    const again: ServerMsg[] = []; room.join("token-teal", "Sara", (m) => { again.push(m); }); expect(last(again, "look")!.look.hair).toBe("short01");
  });
  it("rejects bad messages", () => {
    expect(ClientMsgSchema.safeParse({ t: "punch", id: "x", hand: "R", power: 9, tired: false }).success).toBe(false);
    expect(ClientMsgSchema.safeParse({ t: "join", code: "ab", name: "x", token: "12345678" }).success).toBe(false);
  });
});
