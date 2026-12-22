// Plays a film with known punches to the real camera models, and counts right answers. Usage: node tests/film-check.mjs <film.json> <url>
import fs from "node:fs"; import { chromium } from "@playwright/test";
const [, , file, url] = process.argv, film = JSON.parse(fs.readFileSync(file, "utf8"));
const b = await chromium.launch({ channel: "chrome" }), p = await b.newPage({ viewport: { width: 1000, height: 640 } }); p.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
await p.addInitScript(() => {
  const c = document.createElement("canvas"); c.width = 640; c.height = 480; const g = c.getContext("2d"); window.film = []; window.from = -1; window.idx = 0;
  setInterval(() => { const F = window.film; if (!F.length) return; let i = Math.min(20, F.length - 1); if (window.from >= 0) i = Math.min(F.length - 1, 40 + Math.floor((performance.now() - window.from) / 33.3)); window.idx = i; g.drawImage(F[i], 0, 0); }, 16);
  navigator.mediaDevices.getUserMedia = async () => c.captureStream(30);
});
await p.goto(url); for (let i = 0; i < film.frames.length; i += 150) await p.evaluate(async (l) => { for (const s of l) { const im = new Image(); im.src = s; await im.decode(); window.film.push(await createImageBitmap(im)); } }, film.frames.slice(i, i + 150));
await p.getByLabel("Your name").fill("Ali"); await p.getByRole("button", { name: "Practice alone" }).click();
try { await p.getByRole("button", { name: "Continue" }).click({ timeout: 18000 }); } catch { console.log("camera check says:", (await p.evaluate(() => document.body.innerText)).slice(0, 300).replace(/\n/g, " | ")); await p.screenshot({ path: "test-results/film-stop.png" }); await b.close(); process.exit(1); }
await p.getByText("Put your own face").waitFor(); await p.getByRole("button", { name: "Continue" }).click(); await p.waitForFunction(() => window.boxing.state().screen === "fight" && window.boxing.game.scene?.rival);
await p.evaluate(() => { const g = window.boxing.game, o = g.reader.read.bind(g.reader); window.cal = g.reader.cal; g.bot.stop(); window.hits = []; window.raw = []; g.reader.read = (f, n) => { const r = o(f, n); for (const x of r.punches) window.hits.push({ ...x, i: window.idx }); window.raw.push({ i: window.idx, f, near: r.pose.near }); return r; }; window.from = performance.now(); });
await p.waitForTimeout((film.frames.length - 40) * 33.3 + 400);
const { hits, raw } = await p.evaluate(() => ({ hits: window.hits, raw: window.raw })); fs.writeFileSync(file.replace(".json", "-seen.json"), JSON.stringify({ truth: film.truth, points: film.points, hits, raw, cal: await p.evaluate(() => window.cal) })); let ok = 0;
for (const t of film.truth) { const mine = hits.filter((h) => h.i >= t.at - 2 && h.i < t.at + 26), kind = t.m === "body" ? "straight" : t.m, target = t.aim > 0.22 ? "body" : "head", good = mine.length === 1 && mine[0].hand === t.h && mine[0].kind === kind && mine[0].target === target; ok += good;
  console.log(good ? "ok   " : "WRONG", `${t.h} ${kind} ${target} ${t.aim} step ${t.near}`.padEnd(38), "->", mine.map((h) => `${h.hand} ${h.kind} ${h.target} ${h.aim?.[1].toFixed(2)}`).join(" + ") || "nothing"); }
console.log(`${ok} of ${film.truth.length} right.`, "near seen", film.truth.filter((_, i) => i % 13 === 5).map((t) => `${t.near}: ${raw.findLast((r) => r.i <= t.at)?.near}`).join(", ")); console.log("camera pictures per second", (raw.length / (film.frames.length - 40) * 30).toFixed(0)); await b.close();
