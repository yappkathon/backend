// PRD 07–09, 11 · run against a local preview on port 3030 with playwright-core.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const origin = "http://127.0.0.1:3030";
const browser = await chromium.launch({ channel: "chrome" });
const button = (page, name) => page.getByRole("button", { name, exact: true });
const link = (page, name) => page.getByRole("link", { name, exact: true });
const errors = [];

async function checkPreview(page) {
  await page.goto(origin + "/rooms/SOLO24/activity?preview=fresh");
  await link(page, "질문 보내기").click();
  await page.locator('[name="q0"]:visible').fill("지금 가장 필요한 선물?");
  await button(page, "질문 3개 보내기").click();
  await button(page, "질문 보내기").click();
  await link(page, "내 활동으로").click();
  await link(page, "보낸 질문 다시 보기").waitFor();
  assert.equal(await link(page, "질문 보내기").count(), 0);
  assert.deepEqual(await link(page, "받은 질문에 답하기").evaluate(el => {
    const style = getComputedStyle(el);
    return [el.offsetHeight, style.backgroundColor, style.borderRadius];
  }), [56, "rgb(146, 17, 39)", "14px"]);
  assert.equal(await page.locator(".activity-card:visible").first().evaluate(el =>
    getComputedStyle(el).backgroundColor), "rgb(35, 35, 35)");
  await link(page, "보낸 질문 다시 보기").click();
  await page.locator(".qa-list:visible").filter({ hasText: "지금 가장 필요한 선물?" }).waitFor();
  assert.equal(await page.locator("textarea:visible, button[type=submit]:visible").count(), 0);
  await link(page, "내 활동으로").click();
  await link(page, "받은 질문에 답하기").click();
  for (const i of [0, 1, 2]) await page.locator('[name="a' + i + '"]:visible').fill("답변 " + i);
  await button(page, "답변 3개 보내기").click();
  await button(page, "답변 보내기").click();
  await link(page, "내 활동으로").click();
  await link(page, "받은 질문 다시 보기").waitFor();
  assert.equal(await link(page, "받은 질문에 답하기").count(), 0);
  await page.getByRole("button", { name: /답변 도착시키기/ }).click();
  await link(page, "추천 보기").waitFor();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await link(page, "받은 질문 다시 보기").click();
  await page.getByRole("heading", { name: "받은 질문에 답했어요" }).waitFor();
  assert.equal(await page.locator(".qa-list:visible li").count(), 3);
  assert.equal(await page.locator("textarea:visible, button:visible").count(), 0);
}

// D4: lose both the write response and the follow-up GET. Do not offer a duplicate POST.
async function checkUnknown(page, path, submit, confirm) {
  const code = "00000000-0000-4000-a000-000000000001";
  let writes = 0;
  await page.route("**/api/rooms/" + code + "**", async route => {
    if (route.request().method() === "POST") writes++;
    if (writes) return route.abort();
    if (!route.request().url().endsWith("/me")) return route.fulfill({ json: { budget: 10000 } });
    return route.fulfill({ json: {
      outgoing: { receiver: { nickname: "수현" }, role: "good", questions: null, answers: null },
      incoming: { questions: ["첫째", "둘째", "셋째"], answered: false },
      giftRegistered: false, guessSubmitted: false,
    } });
  });
  await page.goto(origin + "/rooms/" + code + "/" + path);
  await button(page, submit).waitFor();
  for (const field of await page.locator("input:visible, textarea:visible").all()) await field.fill("테스트");
  await button(page, submit).click();
  const dialog = page.getByRole("dialog");
  await button(dialog, confirm).click();
  await button(dialog, "새로고침").waitFor();
  assert.equal(await dialog.getByRole("button").count(), 1);
  assert.equal(writes, 1);
}

try {
  for (const width of [320, 390]) {
    const page = await browser.newPage({ viewport: { width, height: width === 320 ? 568 : 844 } });
    page.setDefaultTimeout(6000);
    page.on("pageerror", error => errors.push(error.message));
    await checkPreview(page);
    await page.close();
  }
  for (const [path, submit, confirm] of [
    ["questions", "질문 3개 보내기", "질문 보내기"],
    ["answers", "답변 3개 보내기", "답변 보내기"],
    ["gift", "선물 등록하기", "선물 등록하기"],
  ]) {
    const page = await browser.newPage();
    page.setDefaultTimeout(6000);
    page.on("pageerror", error => errors.push(error.message));
    await checkUnknown(page, path, submit, confirm);
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log("PASS 07–09 V1, V3 and 08·09·11 D4");
} finally {
  await browser.close();
}
