// Makes the home page picture from the real 3D boxers. Usage: node tests/hero.mjs <url> <out.png>
import { chromium } from "@playwright/test";
const [, , url, out] = process.argv, b = await chromium.launch({ channel: "chrome" }), p = await b.newPage({ viewport: { width: 900, height: 1000 }, deviceScaleFactor: 2 });
p.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
await p.goto(url + "/?input=keyboard"); await p.getByLabel("Your name").fill("Ali"); await p.getByRole("button", { name: "Practice alone" }).click();
await p.waitForFunction(() => window.boxing.game.scene?.rival && window.boxing.state().players.length); await p.waitForTimeout(700);
await p.evaluate(() => {
  const g = window.boxing.game, s = g.scene; g.bot.stop(); g.conn.close(); s.renderer.setAnimationLoop(null);
  document.head.insertAdjacentHTML("beforeend", "<style>main > *:not(:first-child){display:none!important}</style>");
  s.me.setView("full"); const c = s.camera; c.position.set(2.1, 1.35, 0.75); c.lookAt(0, 1.22, -0.55); c.fov = 38; c.updateProjectionMatrix(); s.composer.render();
});
await p.screenshot({ path: out }); await b.close();
