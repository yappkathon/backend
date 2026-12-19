// PRD 14 · Run with Chrome and the preview in docs/RESULTS_PREVIEW.md.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser = await chromium.launch({ channel: "chrome" });
const url = "http://127.0.0.1:3042/preview/results";

try {
  for (const reduced of [false, true]) {
    const page = await browser.newPage({
      viewport: reduced ? { width: 320, height: 568 } : { width: 390, height: 844 },
      reducedMotion: reduced ? "reduce" : "no-preference",
    });
    const requests = [];
    page.on("request", request => requests.push(new URL(request.url()).pathname));
    const response = await page.goto(url);
    assert.doesNotMatch(await response.text(), /actualSanta|identityCorrect|roleCorrect|giverId/);

    const box = page.getByRole("button", { name: "선물 상자 열기" });
    const replay = page.getByRole("button", { name: "선물 상자 다시 열기" });
    const svg = page.locator("button svg");
    // Only the clock layer of gift-to-clock.json uses a 260px image.
    const clock = svg.locator('image[width="260"], image[width="260px"]');
    await clock.waitFor({ state: "attached" });
    assert(await clock.isHidden());
    assert.equal((await box.boundingBox()).height, 160);
    if (reduced) await box.press("Enter");
    else await box.click();
    await clock.waitFor({ state: "visible", timeout: reduced ? 700 : 4000 });
    if (!reduced) {
      await replay.click();
      await page.waitForTimeout(200);
      assert(await clock.isVisible(), "재생 중에는 다시 시작하지 않는다");
      await page.waitForTimeout(2000);
      assert(await clock.isVisible(), "시계에서 멈춘다");
      await replay.press("Space");
      await clock.waitFor({ state: "hidden", timeout: 700 });
    }
    assert.equal(await svg.count(), 1);
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
    assert.equal(requests.filter(path => path === "/lottie/gift-to-clock.json").length, 1);
    assert(!requests.some(path => path.startsWith("/api/")));

    await page.route("**/gift-to-clock.json", route => route.abort());
    await page.reload();
    await page.getByRole("img", { name: "선물 상자" }).waitFor();
    assert(await page.getByRole("heading", { name: /도망가는 알람시계/ }).isVisible());
    await page.close();
  }
} finally {
  await browser.close();
}
