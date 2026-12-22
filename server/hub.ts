import type { IncomingMessage, Server } from "node:http";
import { randomInt } from "node:crypto";
import { WebSocketServer, type WebSocket } from "ws";
import { ClientMsgSchema, type ServerMsg, type Side } from "../shared/protocol.js";
import { Room } from "../shared/room.js";

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const MAX_ROOMS = 500, MAX_PER_SECOND = 90;

export function attachHub(server: Server, path: string) {
  const rooms = new Map<string, Room>();
  const wss = new WebSocketServer({ server, path, maxPayload: 130_000 });

  setInterval(() => {
    for (const [code, r] of rooms) {
      r.tick();
      if (r.emptySince !== null && Date.now() - r.emptySince > 120_000) rooms.delete(code);
    }
  }, 100).unref();

  const newCode = () => {
    for (;;) {
      const c = Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
      if (!rooms.has(c)) return c;
    }
  };

  wss.on("connection", (ws: WebSocket, _req: IncomingMessage) => {
    let room: Room | null = null, side: Side | null = null;
    let windowStart = Date.now(), count = 0;
    const send = (m: ServerMsg) => {
      if (ws.readyState !== ws.OPEN) return;
      if (m.t === "pose" && ws.bufferedAmount > 8_000) return; // slow line: drop old moves, never hits
      ws.send(JSON.stringify(m));
    };
    ws.on("message", (raw) => {
      const t = Date.now();
      if (t - windowStart > 1000) { windowStart = t; count = 0; }
      if (++count > MAX_PER_SECOND) { if (count > MAX_PER_SECOND * 4) ws.close(1008); return; }
      let json: unknown;
      try { json = JSON.parse(raw.toString()); } catch { return; }
      const parsed = ClientMsgSchema.safeParse(json);
      if (!parsed.success) return send({ t: "error", code: "bad", message: "Bad message." });
      const m = parsed.data;
      if (m.t === "join") {
        if (room) { if (m.code === room.code) side = room.join(m.token, m.name, send) ?? side; return; }
        let r = m.code ? rooms.get(m.code) : undefined;
        if (!r) {
          if (m.code && !m.resume) return send({ t: "error", code: "not-found", message: "This fight does not exist." });
          if (rooms.size >= MAX_ROOMS) return send({ t: "error", code: "full", message: "The server is full. Try again later." });
          r = new Room(m.code ?? newCode());
          rooms.set(r.code, r);
        }
        side = r.join(m.token, m.name, send);
        if (!side) return send({ t: "error", code: "full", message: "This fight already has two players." });
        room = r;
      } else if (m.t === "ping" && !room) send({ t: "pong", at: m.at });
      else if (room && side) {
        room.handle(side, m);
        if (m.t === "leave") { room = null; side = null; }
      }
    });
    ws.on("close", () => { if (room && side) room.drop(side, send); });
    ws.on("error", () => ws.terminate());
  });
  return { rooms, wss };
}
