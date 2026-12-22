// Shows still pictures of a person to the real game, one after the other. It writes the result and a side-by-side picture for each.
// The rival copies the same arms, so one picture shows both views. Usage: node tests/pose-check.mjs <picture folder> <url> <guard picture> <pictures...>
import fs from "node:fs"; import { chromium } from "@playwright/test";
const [, , dir, url, guard, ...names] = process.argv, out = "test-results/poses"; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome" }), p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
await p.addInitScript(() => {
  const c = document.createElement("canvas"); c.width = 640; c.height = 480; const g = c.getContext("2d"); let im = null; const all = {};
  window.addPicture = async (n, src) => { const i = new Image(); i.src = src; await i.decode(); all[n] = i; }; window.show = (n) => { im = all[n]; };
  setInterval(() => { if (im) g.drawImage(im, Math.random(), Math.random(), 640, 480); }, 33);
  navigator.mediaDevices.getUserMedia = async () => c.captureStream(30);
});
await p.goto(url);
for (const n of [guard, ...names]) await p.evaluate(([n, s]) => window.addPicture(n, s), [n, "data:image/png;base64," + fs.readFileSync(`${dir}/${n}.png`).toString("base64")]);
await p.evaluate((n) => window.show(n), guard);
await p.getByLabel("Your name").fill("Ali"); await p.getByRole("button", { name: "Practice alone" }).click();
await p.getByRole("button", { name: "Continue" }).click({ timeout: 30000 }); await p.getByText("Put your own face").waitFor(); await p.getByRole("button", { name: "Continue" }).click();
await p.waitForFunction(() => window.boxing.state().screen === "fight" && window.boxing.game.scene?.rival && window.boxing.state().players.length);
await p.evaluate(() => { const g = window.boxing.game; g.bot.stop(); g.scene.rivalPose = () => g.pose; window.hits = []; const o = g.reader.read.bind(g.reader); g.reader.read = (f, n) => { const r = o(f, n); for (const x of r.punches) window.hits.push(`${x.hand}:${x.kind}:${x.target}`); return r; }; });
await p.waitForTimeout(3200);
for (const n of names) {
  await p.evaluate((n) => { window.hits.length = 0; window.show(n); }, n); await p.waitForTimeout(450); await p.screenshot({ path: `${out}/${n}.png` });
  const r = await p.evaluate(() => { const { pose, reader } = window.boxing.game, f = (v) => v.toFixed(2); const G = window.boxing.state().guard; return { guard: `${G.head ? "head" : ""}${G.body ? "+body" : ""}` || "open", punches: window.hits.join(" ") || "-", reach: pose.reach.map(f).join("/"), L: pose.pts[5].map(f).join(","), R: pose.pts[6].map(f).join(","), size: `${f(reader.debug.L.grow)}/${f(reader.debug.R.grow)}`, face: `${f(reader.debug.L.face)}/${f(reader.debug.R.face)}`, hands: `${reader.debug.L.hand ? "L" : "-"}${reader.debug.R.hand ? "R" : "-"}` }; });
  console.log(n.padEnd(12), Object.entries(r).map(([k, v]) => `${k} ${v}`).join("  "));
  await p.evaluate((n) => window.show(n), guard); await p.waitForTimeout(550);
}
console.log("camera per second", await p.evaluate(() => window.boxing.game.camera.fps), "ms", await p.evaluate(() => window.boxing.game.camera.ms.toFixed(1)), "level", await p.evaluate(() => window.boxing.game.camera.level));
await b.close();
