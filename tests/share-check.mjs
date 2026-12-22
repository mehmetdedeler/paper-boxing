// Checks that a friend gets my face only when I allow it. Usage: node tests/share-check.mjs <picture.png> <url> [out.png]
import fs from "node:fs"; import { chromium } from "@playwright/test";
const [, , file, url, out] = process.argv, b = await chromium.launch({ channel: "chrome" }), src = "data:image/png;base64," + fs.readFileSync(file).toString("base64");
for (const share of [false, true]) {
  const a = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage(), s = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  await a.addInitScript((src) => { const c = document.createElement("canvas"); c.width = 640; c.height = 480; const i = new Image(); i.src = src; setInterval(() => { if (i.complete) c.getContext("2d").drawImage(i, Math.random(), Math.random(), 640, 480); }, 33); navigator.mediaDevices.getUserMedia = async () => c.captureStream(30); }, src);
  await a.goto(url); await a.getByLabel("Your name").fill("Ali"); await a.getByRole("button", { name: "Create fight" }).click(); await a.getByRole("button", { name: "Continue" }).click({ timeout: 40000 }); await a.getByRole("button", { name: "Scan my face" }).click(); await a.getByText("Scan my face again").waitFor({ timeout: 25000 });
  if (share) await a.getByRole("switch").click(); await a.getByRole("button", { name: "Continue" }).click(); const code = await a.getByTestId("code").filter({ hasText: /^[A-Z]{5}$/ }).textContent();
  await s.goto(`${url}/?input=keyboard&room=${code}`); await s.getByLabel("Your name").fill("Sara"); await s.getByRole("button", { name: "Join" }).click(); await a.getByText("Sara").waitFor({ timeout: 20000 });
  for (const p of [a, s]) await p.getByRole("button", { name: "I am ready" }).click(); await s.locator("main[data-phase=fight]").waitFor({ timeout: 20000 }); await s.waitForTimeout(700);
  const r = await s.evaluate(() => { const l = window.boxing.game.rivalLook; return { got: !!l, face: !!l?.face, shown: !!window.boxing.game.scene.kits.rival.photo }; }); console.log(`switch ${share ? "on" : "off"}:`, JSON.stringify(r), r.got && r.face === share && r.shown === share ? "OK" : "WRONG"); if (share && out) await s.screenshot({ path: out }); await a.close(); await s.close();
}
await b.close();
