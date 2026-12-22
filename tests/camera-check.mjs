// Plays a webcam video through the real arm reader. Usage: node tests/camera-check.mjs <video.y4m> <url> [seconds]
import { chromium } from "@playwright/test";
const [, , file, url, secs = "24"] = process.argv;
const b = await chromium.launch({ channel: "chrome", args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${file}`] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on("pageerror", (e) => console.log("PAGE ERROR", e.message)); p.on("console", (m) => m.type() === "error" && !m.text().includes("INFO:") && console.log("CONSOLE", m.text().slice(0, 200)));
const hosts = new Set(); p.context().on("request", (r) => { const h = new URL(r.url()).host; if (h && h !== new URL(url).host) hosts.add(h); });
await p.goto(url); await p.getByLabel("Your name").fill("Ali"); const t0 = Date.now(); await p.getByRole("button", { name: "Practice alone" }).click();
await p.getByRole("button", { name: "Continue" }).waitFor({ timeout: 45000 }); console.log("camera check done after", ((Date.now() - t0) / 1000).toFixed(1), "s"); await p.screenshot({ path: "test-results/look/cam-check.png" });
await p.getByRole("button", { name: "Continue" }).click(); await p.getByText("Put your own face").waitFor(); await p.getByRole("button", { name: "Continue" }).click();
await p.evaluate(() => { const g = window.boxing.game, log = (window.log = []), orig = g.reader.read.bind(g.reader), t0 = performance.now(); let was = "";
  g.reader.read = (f, n) => { const r = orig(f, n), d = g.reader.debug, t = ((n - t0) / 1000).toFixed(2);
    for (const x of r.punches) log.push(`${t} PUNCH ${x.hand} ${x.kind} ${x.target} power ${x.power.toFixed(2)}`);
    const s = `block=${r.pose.block} ` + ["L", "R"].map((h, i) => `${h}[ang ${d[h].angle.toFixed(0)} size ${d[h].grow.toFixed(2)} reach ${r.pose.reach[i].toFixed(1)}]`).join(" ");
    const key = `${r.pose.block}${r.pose.reach.map((x) => x > 0.5)}`; if (key !== was) { was = key; log.push(`${t}   ${s} sp ${d.L.speed.toFixed(1)}/${d.R.speed.toFixed(1)} vis ${f ? f.image.map((q) => q.v.toFixed(1)) : "none"}`); } return r; }; });
for (let i = 0; i < 4; i++) { await p.waitForTimeout((Number(secs) * 1000) / 4); await p.screenshot({ path: `test-results/look/cam-fight-${i}.png` }); }
console.log((await p.evaluate(() => window.log)).join("\n")); console.log("camera per second", await p.evaluate(() => window.boxing.game.camera.fps), "scene", await p.evaluate(() => window.boxing.game.sceneFps.toFixed(0)));
console.log("other hosts:", [...hosts].join(", ") || "none"); await b.close();
