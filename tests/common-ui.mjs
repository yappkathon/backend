// PRD 01–05 / D4 08·09·11·12. Run with the local fixture in docs/COMMON_UI.md.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const origin = "http://127.0.0.1:3002";
const browser = await chromium.launch({ channel: "chrome" });
const button = (page, name) => page.getByRole("button", { name, exact: true });
const focused = element => element.evaluate(el => document.activeElement === el);
async function primaryStyle(element) {
  assert.deepEqual(await element.evaluate(el => {
    const style = getComputedStyle(el);
    return [el.offsetHeight, style.backgroundColor, style.borderRadius];
  }), [56, "rgb(146, 17, 39)", "14px"]);
}
async function fits(page) {
  await page.evaluate(() => document.fonts.ready);
  assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth), page.url());
}

async function preview(page, context) {
  const nickname = "공백없는한글닉네임".repeat(2);
  const reduced = page.viewportSize().width === 320;
  await page.emulateMedia({ reducedMotion: reduced ? "reduce" : "no-preference" });
  await page.goto(origin);
  await fits(page);
  await page.getByText(/방장 포함 3명/).waitFor();
  await page.getByText(/익명 질문 3개.*내 산타의 정체와 역할/).waitFor();
  const createRoom = page.getByRole("link", { name: "방 만들기" });
  const intro = page.getByRole("main");
  const motion = await intro.evaluate((el) => {
    const animations = el.getAnimations({ subtree: true });
    for (const animation of animations) {
      animation.pause();
      animation.currentTime = 5800;
    }
    return animations.length;
  });
  assert.equal(motion === 0, reduced);
  const bubble = page.getByText("ㅋㅋ 속았지?");
  assert.equal(await bubble.evaluate(el => getComputedStyle(el).opacity), reduced ? "0" : "1");
  assert(await createRoom.isVisible());
  await primaryStyle(createRoom);
  await createRoom.click();
  await page.waitForURL("**/rooms/new");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.getByLabel("내 닉네임").fill(nickname);
  await page.getByLabel("1인당 선물 예산").fill("0");
  const create = button(page, "방 만들고 초대하기");
  await primaryStyle(create);
  await create.click();
  await page.getByRole("alert").filter({ hasText: "1원 이상" }).waitFor();
  await fits(page);
  await page.getByLabel("1인당 선물 예산").fill("1");
  await create.click();
  const copy = button(page, "초대 링크 복사");
  await copy.waitFor();
  await fits(page);
  await copy.click();
  await page.getByText(/복사했어요/).waitFor();
  const invite = await page.evaluate(() => navigator.clipboard.readText());
  assert(invite.startsWith(origin + "/join/"));
  await page.getByRole("link", { name: "취향 작성하기" }).click();
  await page.getByLabel("좋아하는 것").fill("책".repeat(200));
  await page.getByLabel("평소 습관").fill("산책");
  await page.getByLabel("피하고 싶은 선물").fill("없음");
  await fits(page);
  await button(page, "취향 저장하기").click();
  await page.getByRole("link", { name: "취향 수정하기" }).waitFor();
  const guest = await context.newPage();
  await guest.goto(invite);
  await guest.getByLabel("내 닉네임").fill(nickname);
  await button(guest, "입장하기").click();
  await guest.getByRole("alert").filter({ hasText: "이미 쓰는 이름" }).waitFor();
  assert.equal(await guest.getByLabel("내 닉네임").inputValue(), nickname);
  await fits(guest);
  await guest.getByLabel("내 닉네임").fill("수현");
  await button(guest, "입장하기").click();
  await guest.waitForURL("**/profile");
  await page.getByText(/현재 2명 참여 중/).waitFor();
  assert(await button(page, "마니또 뽑기").isDisabled());
  await guest.close();
}

async function confirmation(page, width) {
  await page.goto(origin + "/ui-example");
  const submit = button(page, "확인");
  const answer = page.getByLabel("내용", { exact: true });
  const dialog = page.getByRole("dialog");
  assert(await submit.isDisabled());
  await primaryStyle(submit);
  assert.equal(await page.locator(".info-card").evaluate(el => getComputedStyle(el).backgroundColor), "rgb(35, 35, 35)");
  await page.setViewportSize({ width, height: 320 });
  const value = "받은질문과답변".repeat(15);
  await answer.fill(value);
  await page.keyboard.press("Tab");
  assert(await focused(submit));
  await fits(page);
  for (const [screen, label] of [
    ["08", "질문 보내기"], ["09", "답변 보내기"], ["11", "선물 등록하기"], ["12", "추리 제출하기"],
  ]) {
    await button(page, screen).click();
    await submit.click();
    await button(dialog, label).waitFor();
    const cancel = button(dialog, "다시 확인하기");
    assert(await focused(cancel));
    if (screen === "09") await page.keyboard.press("Escape");
    else await cancel.click();
    await dialog.waitFor({ state: "hidden" });
    assert(await focused(submit));
    assert.equal(await answer.inputValue(), value);
    await page.getByText("요청 0회").waitFor();
  }

  await submit.click();
  const confirm = button(dialog, "추리 제출하기");
  await confirm.dblclick();
  await page.keyboard.press("Escape");
  await dialog.getByRole("alert").waitFor();
  await page.getByText("요청 1회").waitFor();
  assert.equal(await answer.inputValue(), value);
  await confirm.click();
  await dialog.waitFor({ state: "hidden" });
  assert(await submit.isDisabled());
  await page.getByText("요청 2회").waitFor();

  await page.reload();
  await answer.fill("미확인");
  await submit.click();
  await button(dialog, "질문 보내기").click();
  await button(dialog, "새로고침").waitFor();
  await page.keyboard.press("Escape");
  assert(await dialog.isVisible());
  assert.equal(await dialog.getByRole("button").count(), 1);
}

try {
  for (const width of [320, 390]) {
    const context = await browser.newContext({
      viewport: { width, height: width === 320 ? 568 : 844 },
      permissions: ["clipboard-read", "clipboard-write"],
    });
    const page = await context.newPage();
    await preview(page, context);
    await confirmation(page, width);
    console.log(width, "PRD 01–05, D4 passed");
    await context.close();
  }
} finally {
  await browser.close();
}
