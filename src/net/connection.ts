import type { ClientMsg, ServerMsg } from "@shared/protocol";
import { Room } from "@shared/room";

export interface Connection { send(m: ClientMsg): void; close(): void; delayMs: number }
export interface Handlers { onMessage(m: ServerMsg): void; onLost(): void; onFailed(reason: string): void }

const wsUrl = () => `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/ws`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Knock = { ws: WebSocket; first: ServerMsg } | { error: string; retry: boolean };

function knock(code: string | null, name: string, token: string): Promise<Knock> {
  return new Promise((ok) => {
    const ws = new WebSocket(wsUrl());
    const timer = setTimeout(() => { ws.close(); ok({ error: "The server did not answer.", retry: true }); }, 8000);
    const done = (k: Knock) => { clearTimeout(timer); ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null; ok(k); };
    ws.onopen = () => ws.send(JSON.stringify({ t: "join", code, name, token } satisfies ClientMsg));
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data) as ServerMsg;
      if (m.t === "room") done({ ws, first: m });
      else if (m.t === "error") { ws.close(); done({ error: m.message, retry: m.code === "not-found" }); }
    };
    ws.onerror = ws.onclose = () => done({ error: "We cannot reach the server.", retry: true });
  });
}
/** The host can run several server copies. If our room is not on this copy, knock again. */
async function findRoom(code: string | null, name: string, token: string, maxMs: number, active: () => boolean): Promise<Knock> {
  let last = await knock(code, name, token);
  const end = Date.now() + maxMs;
  while ("error" in last && last.retry && Date.now() < end && active()) {
    await sleep(250);
    const all = await Promise.all([knock(code, name, token), knock(code, name, token), knock(code, name, token)]);
    const good = all.filter((k): k is Extract<Knock, { ws: WebSocket }> => "ws" in k);
    if (good.length) {
      // Every knock took the same seat. Join once more, so the line we keep owns the seat.
      const keep = good[0];
      if (good.length > 1) keep.ws.send(JSON.stringify({ t: "join", code, name, token } satisfies ClientMsg));
      for (const g of good) if (g !== keep) g.ws.close();
      return keep;
    }
    last = all.find((k) => "error" in k && !k.retry) ?? all[0];
  }
  return last;
}

/** Online play. It comes back by itself after a lost line, and it renews an old line between fights. */
export class OnlineConnection implements Connection {
  delayMs = 0;
  private ws: WebSocket | null = null; private closed = false; private bornAt = 0; private code: string | null;
  private calm = true; private renewing = false; private timer: ReturnType<typeof setInterval>;
  constructor(code: string | null, private name: string, private token: string, private h: Handlers) {
    this.code = code;
    this.timer = setInterval(() => this.beat(), 2000);
    void this.open(code ? 10_000 : 4_000);
  }
  private async open(maxMs: number) {
    const k = await findRoom(this.code, this.name, this.token, maxMs, () => !this.closed);
    if (this.closed) { if ("ws" in k) k.ws.close(); return; }
    if ("error" in k) { this.h.onFailed(k.error); return; }
    this.adopt(k.ws, k.first);
  }
  private adopt(ws: WebSocket, first: ServerMsg) {
    const old = this.ws; this.ws = ws; this.bornAt = Date.now();
    if (old) { old.onmessage = old.onclose = null; old.close(); }
    ws.onmessage = (ev) => this.receive(JSON.parse(ev.data) as ServerMsg);
    ws.onclose = () => {
      if (this.closed || this.ws !== ws) return;
      this.ws = null; this.h.onLost(); void this.open(9_000);
    };
    this.receive(first);
  }
  private receive(m: ServerMsg) {
    if (m.t === "pong") { this.delayMs = Math.round(performance.now() - m.at); return; }
    if (m.t === "room") { this.code = m.code; this.calm = m.phase === "lobby" || m.phase === "result"; }
    this.h.onMessage(m);
  }
  private beat() {
    this.send({ t: "ping", at: performance.now() });
    // The host closes each line after 5 minutes, so get a new one while nobody fights.
    if (this.calm && this.ws && !this.renewing && Date.now() - this.bornAt > 120_000) {
      this.renewing = true;
      void knock(this.code, this.name, this.token).then((k) => {
        this.renewing = false;
        if ("error" in k) { this.bornAt = Date.now() - 100_000; return; }
        if (this.closed) k.ws.close(); else this.adopt(k.ws, k.first);
      });
    }
  }
  send(m: ClientMsg) {
    const ws = this.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (m.t === "pose" && ws.bufferedAmount > 4000) return;
    ws.send(JSON.stringify(m));
  }
  close() { this.send({ t: "leave" }); this.closed = true; clearInterval(this.timer); this.ws?.close(); }
}

/** Practice mode. The same fight rules run in this browser. */
export class PracticeConnection implements Connection {
  delayMs = 0;
  private room = new Room("LOCAL", () => performance.now()); private timer: ReturnType<typeof setInterval>;
  constructor(name: string, h: Handlers, bot: { onMessage(m: ServerMsg): void; attach(send: (m: ClientMsg) => void): void }) {
    this.timer = setInterval(() => this.room.tick(), 100);
    queueMicrotask(() => {
      this.room.join("practice-me", name, (m) => queueMicrotask(() => h.onMessage(m)));
      bot.attach((m) => this.room.handle("teal", m));
      this.room.join("practice-bot", "Coach Fold", (m) => queueMicrotask(() => bot.onMessage(m)));
    });
  }
  send(m: ClientMsg) { this.room.handle("red", m); }
  close() { clearInterval(this.timer); }
}
