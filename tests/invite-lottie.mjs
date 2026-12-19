// PRD 03 · Start the preview with pnpm start --hostname 127.0.0.1 --port 3140.
// Copy to a temporary directory with playwright-core installed, as in docs/COMMON_UI.md.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser = await chromium.launch({ channel: "chrome" });

async function check(width, fail) {
  const page = await browser.newPage({
    viewport: { width, height: width === 320 ? 568 : 844 },
    reducedMotion: width === 320 ? "reduce" : "no-preference",
  });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  if (fail) await page.route("**/lottie/santa-sleigh.json", route => route.abort());
  await page.goto("http://127.0.0.1:3140/join/SOLO24");
  if (fail) {
    await page.getByText("초대장이 도착했어요").waitFor();
  } else {
    const svg = page.locator('.invite-art svg');
    await svg.waitFor();
    const transform = () => svg.locator("g[transform]").first().getAttribute("transform");
    const start = await transform();
    await page.waitForTimeout(900);
    assert.equal(await transform() === start, width === 320);
  }
  assert.match(await page.locator("h1").innerText(), /민지/);
  assert.match(await page.locator("dl").innerText(), /20,000원/);
  assert.deepEqual(await page.locator("dl dt").allTextContents(), ["방장", "1인당 예산"]);
  assert.doesNotMatch(await page.locator("body").innerText(), /참여 중/);
  const input = page.getByLabel("내 닉네임");
  const join = page.getByRole("button", { name: "입장하기" });
  await input.fill("민지");
  await join.click();
  await page.getByRole("alert").filter({ hasText: "이미 쓰는 이름" }).waitFor();
  assert.equal(await input.inputValue(), "민지");
  assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  await input.fill("하린");
  await join.click();
  await page.waitForURL("**/profile");
  assert.deepEqual(errors, []);
  await page.close();
}

try {
  await Promise.all([check(390, false), check(320, false), check(390, true)]);
  console.log("PRD 03 · motion, reduced motion, fallback and join passed");
} finally {
  await browser.close();
}
