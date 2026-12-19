// PRD 14 · Chrome with the local mock server from docs/RESULTS.md.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const url = "http://127.0.0.1:3026/rooms/SOLO24/results";
const browser = await chromium.launch({ channel: "chrome" });
const posts = [];
const errors = [];
const giftTitle = /대용량 디저트 접시/;
const answerTitle = "완벽하게 속았네요!";
const hidden = /actualSanta|roleCorrect|identityCorrect|하린|케이크 혼자|완벽하게 속았네요/;

async function open(viewport) {
  const page = await browser.newPage({ viewport });
  page.setDefaultTimeout(7000);
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => {
    if (request.method() === "POST") posts.push(request.url());
  });
  const response = await page.goto(url);
  assert.doesNotMatch(await response.text(), hidden);
  await page.getByRole("heading", { name: giftTitle }).waitFor();
  assert.doesNotMatch(await page.locator("body").innerText(), hidden);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  return page;
}

try {
  const first = await open({ width: 320, height: 568 });
  const second = await open({ width: 390, height: 844 });
  await first.getByRole("button", { name: "선물 상자 열기" }).click();
  await first.getByRole("button", { name: "선물 상자 다시 열기" }).waitFor();
  assert.equal(posts.length, 0);
  await first.getByRole("button", { name: "산타 확인" }).click();
  await first.getByRole("heading", { name: answerTitle }).waitFor();
  assert.equal(posts.length, 1);
  assert.match(await first.locator("body").innerText(), /하린님, 착한 산타/);
  assert.match(await first.locator("body").innerText(), /케이크 혼자/);
  assert.equal(await first.getByText("오답", { exact: true }).count(), 2);
  assert(await first.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  await Promise.all([first.reload(), second.reload()]);
  await first.getByRole("heading", { name: answerTitle }).waitFor();
  await second.getByRole("heading", { name: giftTitle }).waitFor();
  assert.doesNotMatch(await second.locator("body").innerText(), hidden);
  await second.evaluate(() => sessionStorage.setItem("preview:guess:SOLO24", JSON.stringify({
    guessedSantaId: "하린", guessedRole: "good",
  })));
  await second.reload();
  await second.getByText(/내 예상은 하린님, 착한 산타/).waitFor();
  await second.getByRole("button", { name: "산타 확인" }).click();
  await second.getByRole("heading", { name: "둘 다 맞혔어요!" }).waitFor();
  // PRD 14 · V4. Check each grade independently using the same personal preview.
  for (const [guessedSantaId, guessedRole, message, correct] of [
    ["하린", "good", "둘 다 맞혔어요!", 2],
    ["하린", "anti", "정체만 맞혔어요!", 1],
    ["수현", "good", "역할만 맞혔어요!", 1],
    ["도윤", "anti", "완벽하게 속았네요!", 0],
  ]) {
    await first.evaluate(guess => {
      sessionStorage.removeItem("preview:confirmed:SOLO24");
      sessionStorage.setItem("preview:guess:SOLO24", JSON.stringify(guess));
    }, { guessedSantaId, guessedRole });
    await first.reload();
    await first.getByRole("button", { name: "산타 확인" }).click();
    await first.getByRole("heading", { name: message }).waitFor();
    assert.equal(await first.getByText("정답", { exact: true }).count(), correct);
    assert.equal(await first.getByText("오답", { exact: true }).count(), 2 - correct);
    assert.equal(await first.locator('img[src="/activity/correct.svg"]').count(), correct);
    assert(await first.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  assert.deepEqual(errors, []);
  console.log("PASS 14 · gift, confirmation, independent reloads");
} finally {
  await browser.close();
}
