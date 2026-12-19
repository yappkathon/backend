// PRD 04–14 · offline fixture and local-only CLI checks.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { validateDemo } from "../demo/validate.mjs";

const fixture = JSON.parse(await readFile(new URL("../demo/demo-room.json", import.meta.url)));
const cli = fileURLToPath(new URL("../demo/local-demo.mjs", import.meta.url));

test("13·14 · 4/4 공개 직전과 받는 방향 기준의 네 채점 조합", () => {
  const results = validateDemo(fixture);
  assert.deepEqual(results, fixture.expectedResults);
  assert.deepEqual(Object.fromEntries(results.map(r => [r.participantId, r.message])), {
    minji: "완벽하게 속았네요!", suhyun: "둘 다 맞혔어요!", doyun: "정체만 맞혔어요!", harin: "역할만 맞혔어요!",
  });
});

test("04–13 · 잘못된 방장, 문답, 선물과 추리를 적재 전에 거절", () => {
  for (const breakFixture of [
    d => d.participants[1].isHost = true,
    d => d.participants[1].id = d.participants[2].id,
    d => d.qna[0].receiverId = "harin",
    d => d.qna[0].items[1].answer = "  ",
    d => d.gifts.pop(),
    d => d.gifts[0].giverId = d.gifts[1].giverId,
    d => d.gifts[0].receiverId = "minji",
    d => d.gifts[0].name = "",
    d => d.gifts[0].reason = " ",
    d => d.guesses[0].guessedSantaId = "missing",
    d => d.guesses[0].guessedRole = "anti",
  ]) {
    const copy = structuredClone(fixture);
    breakFixture(copy);
    assert.throws(() => validateDemo(copy), assert.AssertionError);
  }
});

test("13 · 운영 환경과 원격 DB를 거절하고 일반 DB 환경 변수를 연결에 사용하지 않음", () => {
  for (const [env, message] of [
    [{ VERCEL: "1" }, /로컬 개발 환경/],
    [{ VERCEL_ENV: "preview" }, /로컬 개발 환경/],
    [{ NODE_ENV: "production" }, /로컬 개발 환경/],
    [{ NEXT_PUBLIC_SUPABASE_URL: "https://remote.invalid" }, /로컬 Supabase 주소/],
    [{ PGHOST: "remote.invalid", DATABASE_URL: "postgresql://remote.invalid/db" }, /DEMO_PG_SOCKET/],
    [{ DEMO_PG_SOCKET: "remote.invalid" }, /로컬 PostgreSQL 소켓/],
    [{ DEMO_PG_SOCKET: "/tmp", DEMO_LOCAL_DB_PASSWORD: "fake-password" }, /한 가지/],
    [{ DEMO_PORT: "3001@remote.invalid" }, /DEMO_PORT/],
  ]) {
    const run = spawnSync(process.execPath, [cli, "--verify"], { env, encoding: "utf8" });
    assert.equal(run.status, 1);
    assert.match(run.stderr, message);
    assert.doesNotMatch(run.stdout + run.stderr, /fake-password|remote\.invalid/);
  }
});
