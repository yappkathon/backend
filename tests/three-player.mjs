// PRD 01–07, 11–14. Real writes to the disposable local DB. See docs/THREE_PLAYER.md.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { origin, request } from "./local-room.mjs";

const names = ["민지", "수현", "지호"];
const profile = i => ({ likes: "취향" + i, habits: "산책", avoid: "없음" });
const gift = i => ({ name: "선물" + i, reason: "비밀 이유" + i });
const guess = i => ({ nickname: names[(i + 1) % 3], role: i === 1 ? "good" : "anti" });
const text = (page, name) => page.getByText(name, { exact: true }).filter({ visible: true }).first();
const click = (page, label) => text(page, label).click();
const button = (page, name) => page.getByRole("button", { name, exact: true });
const input = (page, field) => page.locator('[name="' + field + '"]:visible');
const fields = (object, keys) => assert.deepEqual(Object.keys(object).sort(), keys.sort());
const errors = [];

async function session(browser, width) {
  const context = await browser.newContext({ viewport: { width, height: width === 320 ? 568 : 844 } });
  context.setDefaultTimeout(12000);
  context.on("weberror", event => errors.push(event.error().message));
  context.on("request", req => {
    if (req.method() === "POST" && /\/(questions|answers|recommend)$/.test(req.url())) {
      errors.push("Unexpected question, answer or recommendation request");
    }
  });
  return context.newPage();
}

// Requests use the browser's own cookie jar, including when the UI disables an action.
async function api(page, path, data, status = 200, error) {
  const response = await page.request.fetch(origin + "/api/" + path, {
    method: data === undefined ? "GET" : "POST", data, headers: { origin }, maxRedirects: 0,
  });
  assert.equal(response.status(), status, path);
  assert.match(response.headers()["cache-control"], /private, no-store/);
  const body = await response.json();
  if (error) assert.equal(body.error.code, error);
  return body;
}

async function submit(page, label, path, status, error) {
  const [response] = await Promise.all([
    page.waitForResponse(r => r.url() === origin + "/api/" + path && r.request().method() === "POST"),
    button(page, label).click(),
  ]);
  assert.equal(response.status(), status, label);
  // Creating or joining a room immediately replaces the document in Chrome.
  if (status === 201) return;
  const body = await response.json();
  if (error) assert.equal(body.error.code, error);
  return body;
}

async function saveProfile(page, i) {
  for (const [name, value] of Object.entries(profile(i))) await input(page, name).fill(value);
  await click(page, "취향 저장하기");
  await text(page, "취향 수정하기").waitFor();
}

async function backToRoom(page, invite, target) {
  const next = await page.context().newPage();
  await next.goto(invite);
  await next.waitForURL(target);
  return next;
}

async function register(page, i, path) {
  await click(page, "내 활동 보기");
  await click(page, "추천 없이 선물 바로 등록하기");
  for (const [name, value] of Object.entries(gift(i))) await input(page, name).fill(value);
  await click(page, "선물 등록하기");
  await click(page, "다시 확인하기");
  assert.equal(await input(page, "reason").inputValue(), gift(i).reason);
  assert.equal((await api(page, path + "/me")).giftRegistered, false);
  await click(page, "선물 등록하기");
  await button(page.getByRole("dialog"), "선물 등록하기").click();
  await text(page, "내 산타 추리하기").waitFor();
}

async function predict(page, i, path) {
  await click(page, "내 산타 추리하기");
  await page.getByText(/아직 질문이 도착하지 않았어요/).filter({ visible: true }).waitFor();
  assert.equal(await input(page, "guessedSantaId").count(), 2);
  assert.equal(await page.getByRole("radio", { name: names[i] }).count(), 0);
  await page.getByRole("radio", { name: guess(i).nickname }).check();
  await page.locator('input[value="' + guess(i).role + '"]:visible').check();
  await click(page, "예상 제출하기");
  await click(page, "다시 확인하기");
  assert.equal(await page.locator("input:checked:visible").count(), 2);
  assert.equal((await api(page, path + "/me")).guessSubmitted, false);
  await click(page, "예상 제출하기");
  assert.deepEqual(await submit(page, "추리 제출하기", path + "/guesses", 200), { guessSubmitted: true });
  await page.waitForURL(origin + "/" + path + "/waiting");
  await text(page, "내 활동으로").waitFor();
}

async function privateState(page, i, path, submitted) {
  const state = await api(page, path);
  fields(state, ["roomId", "status", "me", "budget", "counts", "participants", ...(i ? [] : ["inviteCode"])]);
  fields(state.counts, ["participants", "profiles", "gifts", "guesses"]);
  assert.equal(state.counts.participants, 3);
  assert.deepEqual(state.me, { id: state.participants.find(p => p.nickname === names[i]).id, isHost: i === 0 });
  for (const p of state.participants) fields(p, ["id", "nickname", "giftRegistered", "profileComplete"]);
  const me = await api(page, path + "/me");
  const { role, receiver } = me.outgoing;
  const target = names.indexOf(receiver.nickname);
  assert(target >= 0 && target !== i);
  assert.deepEqual(me, {
    profile: profile(i), giftRegistered: submitted, guessSubmitted: submitted,
    incoming: { questions: null, answered: false },
    outgoing: { receiver: { nickname: names[target], profile: profile(target) }, role, questions: null, answers: null },
  });
  return { role, target };
}

const browser = await chromium.launch({ channel: "chrome" });
try {
  console.log("Chrome", browser.version(), "Node", process.version);
  let [host, guest, third] = await Promise.all([390, 320, 390].map(width => session(browser, width)));
  await host.goto(origin);
  await click(host, "방 만들기");
  await input(host, "nickname").fill(names[0]);
  await input(host, "budget").fill("20000");
  await submit(host, "방 만들고 초대하기", "rooms", 201);
  await host.waitForURL(/\/rooms\/[0-9a-f-]{36}$/);
  const path = new URL(host.url()).pathname.slice(1);
  const { roomId, inviteCode, me: { id: participantId } } = await api(host, path);
  const room = origin + "/" + path;
  const invite = origin + "/join/" + inviteCode;
  await click(host, "취향 작성하기");
  await saveProfile(host, 0);

  // D1: a second room on the same device has an independent, incomplete profile.
  const other = await api(host, "rooms", { nickname: names[0], budget: 10000 }, 201);
  await host.goto(origin + "/join/" + other.inviteCode);
  await host.waitForURL(origin + "/rooms/" + other.roomId + "/profile");
  await host.goto(invite);
  await host.waitForURL(room);
  assert.deepEqual(await api(host, "rooms/join", { inviteCode, nickname: "다시" }), { roomId, participantId });
  assert.equal((await api(host, path)).counts.participants, 1);
  assert.equal((await api(host, "rooms/" + other.roomId)).counts.profiles, 0);

  await guest.goto(invite);
  await input(guest, "nickname").fill(names[1]);
  await submit(guest, "입장하기", "rooms/join", 201);
  await saveProfile(guest, 1);
  const draw = button(host, "마니또 뽑기");
  await host.getByText(/현재 2명 참여 중 · 취향 카드 2명/).waitFor();
  assert(await draw.isDisabled());
  await api(host, path + "/draw", {}, 409, "too_few_players");

  await third.goto(invite);
  await input(third, "nickname").fill(names[1]);
  await submit(third, "입장하기", "rooms/join", 409, "nickname_taken");
  await third.getByText(/이미 쓰는 이름/).waitFor();
  assert.equal(await input(third, "nickname").inputValue(), names[1]);
  await input(third, "nickname").fill(names[2]);
  await submit(third, "입장하기", "rooms/join", 201);
  await host.getByText(/현재 3명 참여 중 · 취향 카드 2명/).waitFor();
  assert(await draw.isDisabled());
  await api(host, path + "/draw", {}, 409, "profiles_pending");
  await saveProfile(third, 2);
  assert.equal(await button(guest, "마니또 뽑기").count(), 0);
  await api(guest, path + "/draw", {}, 403, "forbidden");
  console.log("PASS 01–05 D1, two players, duplicate nickname, incomplete profile and guest permissions");

  // Forward the same real button request twice in parallel. Never stub a response.
  let draws;
  await host.route(origin + "/api/" + path + "/draw", async route => {
    draws = await Promise.all([route.fetch(), route.fetch()]);
    await route.fulfill({ response: draws[0] });
  }, { times: 1 });
  await draw.click();
  const players = [host, guest, third];
  for (const page of players) {
    await page.waitForURL(room + "/role");
    await page.getByRole("heading", { name: /당신은/ }).waitFor();
  }
  assert.deepEqual(draws.map(r => r.status()).sort(), [200, 409]);
  assert.deepEqual(await draws.find(r => r.ok()).json(), { status: "playing" });
  assert.equal((await draws.find(r => !r.ok()).json()).error.code, "wrong_phase");
  assert.equal((await request(path + "/me", "GET")).status, 401);
  assert.equal((await request("rooms/join", "POST", { inviteCode, nickname: "늦은 친구" })).data.error.code, "room_closed");
  const sent = await Promise.all(players.map((p, i) => privateState(p, i, path, false)));
  assert.deepEqual(new Set(sent.map(s => s.target)), new Set([0, 1, 2]));
  assert.deepEqual(new Set(sent.map(s => s.role)), new Set(["good", "anti"]));
  console.log("PASS 04–06 simultaneous draw, locked roster, anonymous incoming and one assignment each");

  for (const [i, page] of players.entries()) {
    await register(page, i, path);
    if (i < 2) {
      await predict(page, i, path);
      assert.deepEqual(await privateState(page, i, path, true), sent[i]);
    }
  }
  await third.close();
  await text(host, "선물 등록 3/3 · 추리 제출 2/3").waitFor();
  assert(await button(host, "결과 공개하기").isDisabled());
  await api(host, path + "/reveal", {}, 409, "reveal_pending");
  await click(guest, "내 활동으로");
  await guest.getByRole("link", { name: "공개 대기실", exact: true }).click();
  await guest.waitForURL(room + "/waiting");
  await host.close();
  third = await backToRoom(third, invite, room + "/activity");
  await predict(third, 2, path);
  assert.deepEqual(await privateState(third, 2, path, true), sent[2]);
  await third.close();
  await text(guest, "선물 등록 3/3 · 추리 제출 3/3").waitFor();
  assert.equal(await button(guest, "결과 공개하기").count(), 0);
  await api(guest, path + "/reveal", {}, 403, "forbidden");
  assert.equal((await api(guest, path)).status, "ready_to_reveal");
  await api(guest, path + "/results", undefined, 409, "wrong_phase");
  host = await backToRoom(host, invite, room + "/waiting");
  await text(host, "선물 등록 3/3 · 추리 제출 3/3").waitFor();
  assert.deepEqual(await submit(host, "결과 공개하기", path + "/reveal", 200), { status: "revealed" });
  console.log("PASS 07 → 11–13 direct gifts, D4 cancel, D5 incomplete, completed and host departures");

  await click(guest, "내 선물 보기");
  third = await backToRoom(third, invite, room + "/results");
  const results = [host, guest, third];
  const gifts = [];
  for (const [i, page] of results.entries()) {
    await page.waitForURL(room + "/results");
    await text(page, "산타 확인").waitFor();
    assert.deepEqual(await privateState(page, i, path, true), sent[i]);
    const giver = sent.findIndex(s => s.target === i);
    gifts.push({ stage: "gift", gift: { name: gift(giver).name }, guess: guess(i) });
    const html = await page.request.get(room + "/results");
    assert.equal(html.status(), 200);
    assert.doesNotMatch(await html.text(), /actualSanta|identityCorrect|roleCorrect|비밀 이유/);
    await button(page, "선물 상자 열기").click();
    assert.deepEqual(await api(page, path + "/results"), gifts[i]);
    assert.doesNotMatch(await page.locator("body").innerText(), /비밀 이유/);
  }
  for (const [i, page] of results.entries()) {
    const giver = sent.findIndex(s => s.target === i);
    const actualSanta = { nickname: names[giver], role: sent[giver].role };
    const answer = await submit(page, "산타 확인", path + "/results/confirm", 200);
    const identityCorrect = actualSanta.nickname === guess(i).nickname;
    const roleCorrect = actualSanta.role === guess(i).role;
    const message = identityCorrect
      ? roleCorrect ? "둘 다 맞혔어요!" : "정체만 맞혔어요!"
      : roleCorrect ? "역할만 맞혔어요!" : "완벽하게 속았네요!";
    assert.deepEqual(answer, { stage: "answer", gift: gift(giver), guess: guess(i), actualSanta, identityCorrect, roleCorrect, message });
    await text(page, gift(giver).reason).waitFor();
    if (i === 0) {
      await host.goto(invite);
      await host.waitForURL(room + "/results");
      await text(host, gift(giver).reason).waitFor();
      await guest.reload();
      await text(guest, "산타 확인").waitFor();
      assert.deepEqual(await api(guest, path + "/results"), gifts[1]);
      assert.deepEqual(await api(third, path + "/results"), gifts[2]);
    }
  }
  assert.deepEqual(errors, []);
  console.log("PASS 14 per-player gift, private guesses, confirmation, scoring and return");
} finally {
  await browser.close();
}
