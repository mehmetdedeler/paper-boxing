import { expect, test, type Browser, type Page } from "@playwright/test";

const shot = (p: Page, n: string) => p.screenshot({ path: `test-results/look/${n}.png` });
const errors = new Map<Page, string[]>();
async function open(b: Browser, path: string, name: string) {
  const p = await (await b.newContext()).newPage(); const list: string[] = []; errors.set(p, list);
  p.on("pageerror", (e) => list.push(e.message)); p.on("console", (m) => { if (m.type() === "error") list.push(m.text()); });
  await p.goto(path); await p.getByLabel("Your name").fill(name); return p;
}
async function pair(b: Browser) {
  const a = await open(b, "/?input=keyboard", "Ali"); await a.getByRole("button", { name: "Create fight" }).click();
  await expect(a.getByTestId("code")).toHaveText(/^[A-Z]{5}$/); const code = await a.getByTestId("code").textContent();
  const s = await open(b, `/?input=keyboard&room=${code}`, "Sara"); await s.getByRole("button", { name: "Join" }).click();
  await expect(a.getByText("Sara")).toBeVisible();
  await a.getByRole("button", { name: "I am ready" }).click(); await s.getByRole("button", { name: "I am ready" }).click();
  for (const p of [a, s]) await expect(p.locator("main[data-phase=fight]")).toBeVisible({ timeout: 12_000 });
  return { a, s, code };
}
const health = (p: Page, who: "my" | "rival") => p.getByTestId(`${who}-health`).getAttribute("data-health").then(Number);

test("two players: hit, block, knockout, rematch", async ({ browser }) => {
  const { a, s } = await pair(browser);
  await a.waitForTimeout(800); await a.keyboard.press("KeyJ");
  await expect.poll(() => health(s, "my")).toBeLessThan(100); await a.waitForTimeout(80); await shot(a, "fight-hit");
  const h1 = await health(s, "my"); expect(await health(a, "rival")).toBe(h1);
  await s.keyboard.down("Space"); await s.waitForTimeout(500); await a.keyboard.press("KeyF");
  await expect.poll(() => health(s, "my")).toBe(h1 - 1); await shot(a, "fight-block"); await s.keyboard.up("Space"); await s.waitForTimeout(400);
  for (let i = 0; i < 90 && (await health(a, "rival")) > 0; i++) { if (await a.getByTestId("rest").isVisible()) await expect(a.getByTestId("rest")).toHaveCount(0, { timeout: 9000 }); await a.keyboard.press(i % 2 ? "KeyL" : "KeyS"); await a.waitForTimeout(520); if (i === 9) await shot(a, "fight-damage"); }
  await a.waitForTimeout(700); await shot(a, "knockout");
  await expect(a.getByTestId("result")).toHaveText("You win"); await expect(s.getByTestId("result")).toHaveText("You lose"); await shot(a, "result");
  await a.getByRole("button", { name: /ematch/ }).click(); await s.getByRole("button", { name: "Accept rematch" }).click();
  for (const p of [a, s]) { await expect(p.locator("main[data-phase=fight]")).toBeVisible({ timeout: 8000 }); expect(await health(p, "my")).toBe(100); }
  expect([...errors.get(a)!, ...errors.get(s)!]).toEqual([]);
});
test("a lost player comes back, and a player who leaves loses", async ({ browser }) => {
  const { a, s } = await pair(browser);
  await s.evaluate(() => { const c = (window as any).boxing.game.conn; (window as any).oldLine = c.ws; c.ws.close(); });
  const from = Date.now(); await expect.poll(() => s.evaluate(() => { const c = (window as any).boxing.game.conn; return !!c.ws && c.ws !== (window as any).oldLine; }), { intervals: [50], timeout: 10_000 }).toBe(true);
  console.log("came back after ms", Date.now() - from); await a.waitForTimeout(500);
  await expect(a.locator("main[data-phase=fight]")).toBeVisible(); await a.keyboard.press("KeyJ"); await expect.poll(() => health(s, "my")).toBeLessThan(100);
  await s.getByRole("button", { name: "Menu" }).click(); await s.getByRole("button", { name: "Leave" }).click();
  await expect(a.getByTestId("result")).toHaveText("You win");
});
test("practice, screens and wrong code", async ({ browser }) => {
  const p = await open(browser, "/?input=keyboard&debug=1", "Ali"); await shot(p, "home");
  await p.getByRole("button", { name: "Practice alone" }).click(); await expect(p.locator("main[data-phase=fight]")).toBeVisible({ timeout: 12_000 });
  await expect.poll(() => health(p, "my"), { timeout: 15_000 }).toBeLessThan(100); await shot(p, "practice");
  const fps = await p.evaluate(() => (window as any).boxing.game.sceneFps); console.log("scene pictures per second", fps.toFixed(0));
  expect(errors.get(p)).toEqual([]);
  const w = await open(browser, "/?input=keyboard&room=ZZZZZ", "Ali"); await w.getByRole("button", { name: "Join" }).click();
  await expect(w.getByText("This fight does not exist.")).toBeVisible({ timeout: 20_000 });
});
test("the camera and the arm reader start", async ({ browser }) => {
  const p = await open(browser, "/", "Ali"); await p.getByRole("button", { name: "Practice alone" }).click();
  await expect(p.getByText("Sit or stand so the camera sees your face.")).toBeVisible({ timeout: 40_000 });
  await expect.poll(() => p.evaluate(() => (window as any).boxing.game.camera.fps)).toBeGreaterThan(10); await shot(p, "camera");
  console.log("camera pictures per second", await p.evaluate(() => (window as any).boxing.game.camera.fps));
});
test("practice while waiting: the 3D fighter copies me, then the coach boxes", async ({ browser }) => {
  const a = await open(browser, "/?input=keyboard", "Ali"); await a.getByRole("button", { name: "Create fight" }).click();
  await expect(a.getByTestId("code")).toHaveText(/^[A-Z]{5}$/); await expect(a.getByRole("button", { name: "Copy me", exact: true })).toBeEnabled({ timeout: 15_000 });
  const copy = () => a.evaluate(() => { const g = (window as any).boxing.game, rival = g.scene.rivalPose(); return { mine: g.pose.pts[6], rival: rival.pts[5], block: rival.block }; });
  await a.keyboard.down("Space"); await expect(a.getByTestId("block")).toBeVisible(); await a.waitForTimeout(400);
  const c = await copy(); expect(c.block).toBe(true); expect(c.rival[0]).toBeCloseTo(-c.mine[0], 1); expect(c.rival[1]).toBeCloseTo(c.mine[1], 1); await a.keyboard.up("Space");
  await a.keyboard.press("KeyJ"); await expect.poll(() => a.evaluate(() => (window as any).boxing.game.punchLog.length)).toBe(1); await shot(a, "waiting");
  await a.getByRole("button", { name: "Box the coach" }).click(); await a.waitForTimeout(3500); await shot(a, "waiting-coach");
  await a.getByRole("button", { name: "Leave" }).click(); await expect(a.getByText("Start a fight")).toBeVisible();
  expect(await a.evaluate(() => (window as any).boxing.game.warmup)).toBeNull(); expect(errors.get(a)).toEqual([]);
});

test("the place of the gloves decides: body guard, hook, slip, and the friend sees my look", async ({ browser }) => {
  const { a, s } = await pair(browser); await a.waitForTimeout(700);
  // Each case: what Sara holds, what Ali throws, and what must happen.
  const cases: [string, string, string | RegExp][] = [["KeyB", "KeyK", "They blocked it"], ["KeyB", "KeyJ", "Cross to the head"], ["Space", "KeyU", "They blocked it"], ["", "KeyD", /^Jab to the (chest|belly)$/], ["", "KeyL", "Hook to the head"]];
  for (const [hold, hit, text] of cases) {
    if (hold) await s.keyboard.down(hold); await s.waitForTimeout(450); await a.keyboard.press(hit); await expect(a.getByTestId("call"), `${hold} ${hit}`).toHaveText(text, { timeout: 2500 }); if (hold) await s.keyboard.up(hold); await a.waitForTimeout(1000);
  }
  const before = await health(s, "my"); await a.keyboard.press("KeyJ"); await s.keyboard.down("ArrowDown"); await expect(s.getByTestId("call")).toHaveText("You avoided it", { timeout: 2500 }); await s.keyboard.up("ArrowDown"); expect(await health(s, "my")).toBe(before);
  // Sara does nothing: her hands hang down, and nothing is covered. Ali punches without a break until he is worn out. Then he rests.
  await s.waitForTimeout(2500); expect(await s.evaluate(() => (window as any).boxing.game.pose.pts[5][1])).toBeGreaterThan(1); await expect(s.getByTestId("block")).toHaveCount(0); await shot(s, "hands-down");
  for (let i = 0; i < 40 && !(await a.getByTestId("rest").isVisible()); i++) { await a.keyboard.press(i % 2 ? "KeyL" : "KeyS"); await a.waitForTimeout(330); }
  await expect(a.getByTestId("rest")).toBeVisible(); await shot(a, "worn-out"); await expect(a.getByTestId("rest")).toHaveCount(0, { timeout: 7000 }); expect(Number(await a.getByTestId("energy").getAttribute("data-energy"))).toBeGreaterThan(35);
  await a.evaluate(() => { const b = (window as any).boxing, l = b.state().look; b.game.conn.send({ t: "look", look: { ...l, hair: "afro01" } }); });
  await expect.poll(() => s.evaluate(() => (window as any).boxing.game.scene.kits.rival.look.hair)).toBe("afro01"); expect([...errors.get(a)!, ...errors.get(s)!]).toEqual([]);
});
