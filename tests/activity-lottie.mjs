// PRD 07 · Run against pnpm start --hostname 127.0.0.1 --port 3140.
// Copy to a temporary directory with playwright-core installed, as in docs/COMMON_UI.md.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser = await chromium.launch({ channel: "chrome" });
const room = "/rooms/11111111-1111-4111-8111-111111111111";
const origin = "http://127.0.0.1:3140";
const questions = ["하나", "둘", "셋"];
const errors = [];

async function check(step, mode = "play") {
  const page = await browser.newPage({
    viewport: mode === "play" ? { width: 390, height: 844 } : { width: 320, height: 568 },
    reducedMotion: mode === "reduce" ? "reduce" : "no-preference",
  });
  page.on("pageerror", error => errors.push(error.message));
  // Steps 4 and 5 deliberately skip the outgoing exchange. Incoming questions are independent.
  const me = {
    outgoing: {
      role: "good", receiver: { nickname: "지호" },
      questions: step === 2 || step === 3 ? questions : null,
      answers: step === 3 ? ["가", "나", "다"] : null,
    },
    incoming: { questions, answered: step === 2 },
    giftRegistered: step >= 4,
    guessSubmitted: step === 5,
  };
  await page.route(origin + "/api" + room, route => route.fulfill({ json: { budget: 20000 } }));
  await page.route(origin + "/api" + room + "/me", route => route.fulfill({ json: me }));
  if (mode === "fail") await page.route("**/lottie/santa-journey.json", route => route.abort());

  // Freeze the first rendered frame so slow test runners cannot miss the departure.
  const now = new Date("2026-12-19T00:00:00Z");
  await page.clock.install({ time: now });
  await page.clock.pauseAt(new Date(now.getTime() + 1000));
  const failed = mode === "fail" && page.waitForEvent("requestfailed", request =>
    request.url().endsWith("/lottie/santa-journey.json"));
  await page.goto(origin + room + "/activity");
  const current = page.locator('.steps [aria-current="step"]');
  assert.equal(await current.locator('[aria-hidden]').innerText(), String(step));
  const inactive = page.locator('.steps li:not([aria-current]) > [aria-hidden]').first();
  assert.equal(await inactive.evaluate(el => getComputedStyle(el).backgroundColor), "rgb(146, 17, 39)");
  const target = ["questions", "questions", "recommend", "guess", "waiting"][step - 1];
  await page.locator(`a[href="${room}/${target}"]`).waitFor();
  await page.locator(`a[href="${room}/answers"]`).waitFor();
  assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  const sleigh = page.locator(".journey-art svg g > image").last();
  if (mode === "fail") {
    await failed;
    assert.equal(await sleigh.count(), 0);
    await page.close();
    return;
  }

  // Compare artwork coordinates, ignoring subpixel differences between animation frames.
  const pose = () => sleigh.evaluate(image => {
    const matrix = image.parentElement.transform.baseVal.consolidate().matrix;
    const { x, y, width } = image.getBBox();
    const center = new DOMPoint(x + width / 2, y).matrixTransform(matrix);
    return [center.x, center.y, width * matrix.a].map(Math.round);
  });
  const start = await pose();
  await page.clock.runFor(700);
  const middle = await pose();
  await page.clock.runFor(1400);
  const end = await pose();
  await page.clock.runFor(400);
  assert.deepEqual(await pose(), end);
  if (mode === "reduce") assert.deepEqual(middle, end);
  else if (step === 2) assert(start[0] < middle[0] && middle[0] < end[0]);
  await page.close();
  return { start, end };
}

try {
  const stages = await Promise.all([1, 2, 3, 4, 5].map(step => check(step)));
  for (const [i, { start, end }] of stages.entries()) {
    assert.notDeepEqual(start, end);
    if (i > 0) assert.deepEqual(start, stages[i - 1].end);
  }
  const still = await check(2, "reduce");
  assert.deepEqual(still.start, stages[1].end);
  assert.deepEqual(still.end, still.start);
  await check(3, "fail");
  assert.deepEqual(errors, []);
  console.log("PRD 07 · all five stages, reduced motion and fallback passed");
} finally {
  await browser.close();
}
