// Saves what the arm reader sees in a webcam video. Usage: node tests/record-camera.mjs <video.y4m> <url> <out.json> [seconds]
import { writeFileSync } from "node:fs"; import { chromium } from "@playwright/test";
const [, , file, url, out, secs = "13"] = process.argv;
const b = await chromium.launch({ channel: "chrome", args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${file}`] });
const p = await b.newPage(); await p.goto(url); await p.getByLabel("Your name").fill("Ali"); await p.getByRole("button", { name: "Practice alone" }).click();
await p.getByRole("button", { name: "Continue" }).waitFor({ timeout: 45000 });
const r = await p.evaluate((ms) => new Promise((ok) => { const g = window.boxing.game, frames = []; const off = g.camera.onFrame((f) => frames.push(f)); setTimeout(() => { off(); ok({ cal: g.reader.cal, frames }); }, ms); }), Number(secs) * 1000);
const n = (v) => Math.round(v * 1000) / 1000, pt = (q) => ({ x: n(q.x), y: n(q.y), z: n(q.z), v: n(q.v) });
writeFileSync(out, JSON.stringify({ cal: r.cal, frames: r.frames.map((f) => f && { at: Math.round(f.at), aspect: f.aspect, image: f.image.map(pt), world: f.world.map(pt), hands: f.hands.map((h) => ({ ...h, x: n(h.x), y: n(h.y), size: n(h.size), turn: n(h.turn), score: n(h.score), pts: [] })) }) })); console.log(r.frames.length, "pictures"); await b.close();
