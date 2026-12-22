// Pictures of the whole body while one arm moves, from the side. Usage: node tests/body-check.mjs <url> <out.png prefix>
import { chromium } from "@playwright/test";
const [, , url, out] = process.argv, b = await chromium.launch({ channel: "chrome" }), p = await b.newPage({ viewport: { width: 420, height: 560 } }); p.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
await p.goto(url + "/?input=keyboard"); await p.getByLabel("Your name").fill("Ali"); await p.getByRole("button", { name: "Practice alone" }).click(); await p.waitForFunction(() => window.boxing.game.scene?.rival && window.boxing.state().players.length); await p.waitForTimeout(500);
await p.evaluate(() => {
  document.head.insertAdjacentHTML("beforeend", "<style>main > *:not(:first-child){display:none!important}</style>"); const g = window.boxing.game, s = g.scene; g.bot.stop(); g.conn.close(); g.receive = () => {}; clearInterval(g.inputTimer); s.renderer.setAnimationLoop(null); s.running = []; s.intro = 0;
  window.clock = performance.now() + 50; const line = []; s.rivalPose = () => line[Math.max(0, line.length - 6)]; const draw = s.renderer.render.bind(s.renderer);
  s.renderer.render = (sc, cam) => { s.me.root.visible = false; cam.position.set(1.75, 1.35, 0.75); cam.lookAt(0, 0.98, -1.0); cam.fov = 33; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); draw(sc, cam); };
  window.go = (ms) => { for (let i = 0; i < ms; i += 16) { window.clock += 16; const { pose } = g.reader.read(g.sim.frame(window.clock), window.clock); line.push(pose); s.buffer = [{ at: 0, pose }]; s.renderer.shadowMap.needsUpdate = true; s.frame(window.clock); } };
  g.sim.down = [false, false]; window.go(1200);
});
let n = 0; for (const [move, hand, times] of [["straight", "R", [0, 100, 160, 240, 340, 600]], ["straight", "L", [240]], ["hook", "R", [240, 340]], ["hook", "L", [340]], ["uppercut", "R", [160, 260, 340]], ["body", "R", [240]]]) {
  await p.evaluate(([m, h]) => { window.go(900); window.boxing.game.sim.punch(h, 130, m); }, [move, hand]); let at = 0; for (const t of times) { await p.evaluate((ms) => window.go(ms), t - at); at = t; await p.screenshot({ path: `${out}${String(n++).padStart(2, "0")}.png` }); } }
await b.close();
