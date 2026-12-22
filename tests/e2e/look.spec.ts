import { test } from "@playwright/test";
/** Takes pictures of moments that are hard to see in a fast fight. */
test("pictures", async ({ browser }) => {
  const mk = async (n: string, path: string) => { const p = await (await browser.newContext()).newPage(); await p.goto(path); await p.getByLabel("Your name").fill(n); return p; };
  const shot = (p: any, n: string) => p.screenshot({ path: `test-results/look/${n}.png` });
  const a = await mk("Ali", "/?input=keyboard"); await a.waitForTimeout(500); await shot(a, "home"); await a.getByRole("button", { name: "Create fight" }).click();
  const code = await a.getByTestId("code").filter({ hasText: /[A-Z]{5}/ }).textContent();
  const s = await mk("Sara", `/?input=keyboard&room=${code}`); await s.getByRole("button", { name: "Join" }).click(); await a.getByText("Sara").waitFor(); await shot(a, "lobby");
  for (const p of [a, s]) await p.getByRole("button", { name: "I am ready" }).click();
  await a.waitForTimeout(1500); await shot(a, "countdown"); await a.locator("main[data-phase=fight]").waitFor(); await a.waitForTimeout(900);
  const slow = (p: any, h: string) => p.evaluate((h: string) => (window as any).boxing.game.sim.punch(h, 110), h);
  // hold the arm out, so the picture shows a full punch
  const hold = (p: any, h: "L" | "R") => p.evaluate((h: string) => { const g = (window as any).boxing.game.sim; g.punch(h, 110); g.strikes[h === "L" ? 0 : 1].hold = 900; }, h);
  await hold(s, "R"); await a.waitForTimeout(420); await shot(a, "rival-right-punch"); await a.waitForTimeout(1300);
  await hold(a, "R"); await a.waitForTimeout(420); await shot(a, "my-right-punch"); await a.waitForTimeout(1300);
  await s.keyboard.down("Space"); await a.keyboard.down("Space"); await a.waitForTimeout(500); await shot(a, "both-block"); await s.keyboard.up("Space"); await a.keyboard.up("Space");
  await a.waitForTimeout(500); await shot(a, "guard"); void slow;
});
