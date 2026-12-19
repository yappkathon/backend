// PRD 06 · Start with DATA_SOURCE=supabase pnpm start --hostname 127.0.0.1 --port 3141.
// Copy to a temporary directory with playwright-core installed, as in docs/COMMON_UI.md.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser = await chromium.launch({ channel: "chrome" });
const origin = "http://127.0.0.1:3141";
const roomId = "11111111-1111-4111-8111-111111111111";
const room = "/rooms/" + roomId;
const receiver = { nickname: "지호", profile: { likes: "책", habits: "산책", avoid: "향수" } };

async function check(role, width) {
  const page = await browser.newPage({ viewport: { width, height: width === 320 ? 568 : 844 } });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  let assigned = false;
  let requests = 0;
  page.on("request", request => {
    if (request.url().endsWith("/lottie/santa-evil-smile.json")) requests++;
  });
  // Intercept both reads so the test needs no real session or database.
  await page.route(origin + "/api" + room, route => route.fulfill({ json: { budget: 20000 } }));
  await page.route(origin + "/api" + room + "/me", async route => {
    await route.fulfill({ json: { outgoing: assigned ? { role, receiver } : null } });
    assigned = true;
  });
  await page.goto(origin + room + "/role");
  await page.getByText(/역할을 배정하고 있어요/).waitFor();
  assert.equal(requests, 0);
  const portrait = page.locator('div[aria-hidden="true"] > svg');
  await portrait.waitFor();
  assert.equal(requests, 1);
  assert.match(await page.locator("h1").innerText(), role === "anti" ? /지호님의 안티산타/ : /지호님의 착한 산타/);
  assert.match(await page.locator("dl").innerText(), /20,000원/);
  assert.equal(await page.getByRole("link", { name: "질문 고르기" }).getAttribute("href"), room + "/questions");
  assert.equal(await page.getByRole("link", { name: "내 활동 보기" }).getAttribute("href"), room + "/activity");
  assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  await page.close();
}

try {
  await Promise.all([check("good", 320), check("anti", 390)]);
  console.log("PRD 06 · assignment pending, good and anti passed");
} finally {
  await browser.close();
}
