#!/usr/bin/env node
// PRD 04–14 · Run from the terminal only, against a disposable local DB.
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { isAbsolute } from "node:path";
import { validateDemo } from "./validate.mjs";

const require = createRequire(import.meta.url);
const verify = process.argv[2] === "--verify";
let stage = "로컬 설정";

async function settings() {
  const env = process.env;
  if (env.VERCEL || env.VERCEL_ENV || env.NODE_ENV === "production") {
    throw new Error("로컬 개발 환경에서만 실행할 수 있어요.");
  }
  if (env.NEXT_PUBLIC_SUPABASE_URL && !/^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(env.NEXT_PUBLIC_SUPABASE_URL)) {
    throw new Error("로컬 Supabase 주소를 확인해 주세요.");
  }
  const port = env.DEMO_PORT ?? "3001";
  if (!/^\d{1,5}$/.test(port) || +port < 1 || +port > 65535) throw new Error("DEMO_PORT를 확인해 주세요.");
  const origin = "http://127.0.0.1:" + port;
  const socket = env.DEMO_PG_SOCKET;
  const password = env.DEMO_LOCAL_DB_PASSWORD;
  if (!!socket === !!password) throw new Error("DEMO_PG_SOCKET 또는 DEMO_LOCAL_DB_PASSWORD 한 가지를 지정해 주세요.");
  if (socket && (!isAbsolute(socket) || !(await stat(socket + "/.s.PGSQL.5432").catch(() => null))?.isSocket())) {
    throw new Error("로컬 PostgreSQL 소켓을 확인해 주세요.");
  }
  // Never let pg fall back to a shell's PGHOST, PGUSER, PGPASSWORD or TLS settings.
  for (const key of Object.keys(env)) if (key.startsWith("PG")) delete env[key];
  delete env.DEMO_LOCAL_DB_PASSWORD;
  const db = {
    user: "postgres", database: "postgres", ssl: false, connectionTimeoutMillis: 5000,
    ...(socket
      ? { host: socket, port: 5432, password: async () => { throw new Error("로컬 소켓 인증을 확인해 주세요."); } }
      : { host: "127.0.0.1", port: 54322, password }),
  };
  return { db, origin };
}

async function seed(db, data) {
  const { Client } = require("pg");
  const client = new Client(db);
  const roomId = randomUUID();
  const invite = data.room.inviteCode + randomBytes(6).toString("hex").toUpperCase();
  const members = new Map(data.participants.map(p => {
    const token = randomBytes(32).toString("base64url");
    const hash = createHash("sha256").update(token).digest();
    return [p.id, { ...p, uuid: randomUUID(), token, hash }];
  }));

  await client.connect();
  try {
    await client.query("begin");
    await client.query("set local role service_role");
    await client.query("insert into public.rooms (id, invite_code, budget, status) values ($1,$2,$3,'playing')",
      [roomId, invite, data.room.budget]);
    for (const { uuid, nickname, isHost, hash, profile } of members.values()) {
      await client.query("insert into public.participants (room_id,id,nickname,is_host,session_hash) values ($1,$2,$3,$4,$5)",
        [roomId, uuid, nickname, isHost, hash]);
      await client.query("insert into public.profiles (room_id,participant_id,likes,habits,avoid) values ($1,$2,$3,$4,$5)",
        [roomId, uuid, profile.likes, profile.habits, profile.avoid]);
    }
    for (const { giverId, receiverId, role } of data.assignments) {
      await client.query("insert into public.assignments (room_id,giver_id,receiver_id,role) values ($1,$2,$3,$4)",
        [roomId, members.get(giverId).uuid, members.get(receiverId).uuid, role]);
    }
    for (const { giverId, receiverId, items } of data.qna) {
      await client.query("select public.game_send_questions($1,$2,$3)",
        [roomId, members.get(giverId).hash, items.map(i => i.question)]);
      await client.query("select public.game_send_answers($1,$2,$3)",
        [roomId, members.get(receiverId).hash, items.map(i => i.answer)]);
    }
    for (const { giverId, name, reason, fromCandidate } of data.gifts) {
      await client.query("select public.game_register_gift($1,$2,$3,$4,$5)",
        [roomId, members.get(giverId).hash, name, reason, fromCandidate]);
    }
    for (const { guesserId, guessedSantaId, guessedRole } of data.guesses) {
      await client.query("select public.game_submit_guess($1,$2,$3,$4)",
        [roomId, members.get(guesserId).hash, members.get(guessedSantaId).uuid, guessedRole]);
    }
    const { rows } = await client.query("select public.game_get_room($1,$2) as room", [roomId, members.get(data.room.hostId).hash]);
    assert.equal(rows[0].room.status, "ready_to_reveal");
    assert.deepEqual(rows[0].room.counts, { participants: 4, profiles: 4, gifts: 4, guesses: 4 });
    await client.query("commit");
    return { roomId, members };
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    await client.end();
  }
}

async function openSessions(browser, origin, { roomId, members }, data) {
  const pages = new Map();
  for (const member of members.values()) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await context.addCookies([{
      name: "anti-santa-" + roomId, value: member.token, domain: "127.0.0.1", path: "/", httpOnly: true, sameSite: "Lax",
    }]);
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    await page.goto(origin + "/rooms/" + roomId + "/waiting");
    await page.getByText("선물 등록 4/4 · 추리 제출 4/4").waitFor();
    if (verify) {
      const api = origin + "/api/rooms/" + roomId;
      const me = await page.request.get(api + "/me", { maxRedirects: 0 });
      const incoming = data.qna.find(q => q.receiverId === member.id);
      const outgoing = data.qna.find(q => q.giverId === member.id);
      const personal = await me.json();
      assert.deepEqual(personal.profile, member.profile);
      assert.deepEqual(personal.incoming, { questions: incoming.items.map(i => i.question), answered: true });
      assert.deepEqual(personal.outgoing.answers, outgoing.items.map(i => i.answer));
      assert.equal((await page.request.get(api + "/results", { maxRedirects: 0 })).status(), 409);
    }
    pages.set(member.id, page);
    console.log("13 · " + member.nickname + (member.isHost ? " (방장)" : "") + " 입장 완료");
  }
  return pages;
}

async function checkResults(data, pages, { members, roomId }, origin) {
  await pages.get(data.room.hostId).getByRole("button", { name: "결과 공개하기" }).click();
  for (const [id, page] of pages) {
    const gift = data.gifts.find(g => g.receiverId === id);
    const guess = data.guesses.find(g => g.guesserId === id);
    const expected = data.expectedResults.find(r => r.participantId === id);
    if (id !== data.room.hostId) {
      await page.bringToFront();
      await page.getByRole("link", { name: "내 선물 보기" }).click();
    }
    await page.getByRole("heading", { name: "내게 온 선물은 " + gift.name + "!" }).waitFor();
    const first = await page.request.get(origin + "/api/rooms/" + roomId + "/results", { maxRedirects: 0 });
    assert.deepEqual(await first.json(), {
      stage: "gift", gift: { name: gift.name },
      guess: { nickname: members.get(guess.guessedSantaId).nickname, role: guess.guessedRole },
    });
    const [response] = await Promise.all([
      page.waitForResponse(r => r.url().endsWith("/results/confirm")),
      page.getByRole("button", { name: "산타 확인" }).click(),
    ]);
    const answer = await response.json();
    assert.equal(answer.stage, "answer");
    assert.deepEqual(answer.actualSanta, { nickname: members.get(expected.actualSantaId).nickname, role: expected.actualRole });
    assert.equal(answer.gift.reason, gift.reason);
    assert.equal(answer.identityCorrect, expected.identityCorrect);
    assert.equal(answer.roleCorrect, expected.roleCorrect);
    await page.getByRole("heading", { name: expected.message }).waitFor();
    console.log("14 · " + members.get(id).nickname + " 채점 통과");
  }
}

async function main() {
  if (process.argv.length > (verify ? 3 : 2)) throw new Error("사용법: node demo/local-demo.mjs [--verify]");
  const { db, origin } = await settings();
  stage = "시연 데이터 검사";
  const data = JSON.parse(await readFile(new URL("./demo-room.json", import.meta.url), "utf8"));
  assert.deepEqual(validateDemo(data), data.expectedResults);
  stage = "Chrome 실행";
  const { chromium } = require("playwright-core");
  const browser = await chromium.launch({ channel: "chrome", headless: verify });
  try {
    stage = "로컬 DB 적재";
    const room = await seed(db, data);
    stage = "13 공개 대기실";
    const pages = await openSessions(browser, origin, room, data);
    if (verify) {
      stage = "14 개인별 결과 확인";
      await checkResults(data, pages, room, origin);
    } else {
      console.log("시연을 마치면 브라우저 창 네 개를 모두 닫아 주세요.");
      await Promise.all([...pages.values()].map(page => page.waitForEvent("close", { timeout: 0 })));
    }
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  // Do not dump connection details, request headers, fixtures or browser diagnostics.
  if (error.code === "MODULE_NOT_FOUND") console.error("demo/README.md에 따라 pg와 playwright-core를 준비해 주세요.");
  else if (error.constructor === Error && /^(로컬|DEMO_|사용법)/.test(error.message)) console.error(error.message);
  else console.error(stage + " 단계에서 실패했어요. demo/README.md의 실행 조건을 확인해 주세요.");
  process.exitCode = 1;
});
