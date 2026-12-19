#!/usr/bin/env node
/**
 * 시연용 방 데이터(demo/demo-room.json)를 검사하고 채운다.
 *
 *   node demo/build-demo.mjs              규칙 검사 + 정답 결과(expectedResults) 계산
 *   node demo/build-demo.mjs --recommend  위 작업 + 추천 API로 선물 후보(aiRecommendations) 새로 받기
 *
 * --recommend 는 개발 서버가 켜져 있어야 한다 (pnpm dev). 주소는 API_URL 로 바꿀 수 있다.
 *   API_URL=http://localhost:3100 node demo/build-demo.mjs --recommend
 */
import { readFile, writeFile } from "node:fs/promises";

const FILE = new URL("./demo-room.json", import.meta.url);
const API_URL = process.env.API_URL ?? "http://localhost:3000";
const ROLE_NAME = { good: "착한 산타", anti: "안티산타" };

const data = JSON.parse(await readFile(FILE, "utf8"));
const people = new Map(data.participants.map((p) => [p.id, p]));
const nick = (id) => people.get(id)?.nickname ?? `(없는 사람: ${id})`;

// --- 규칙 검사 (기획서 3장: 추첨, 공개 조건) -------------------------------
const problems = [];
const ids = [...people.keys()];
if (ids.length < 3) problems.push("참여자가 3명 미만이에요.");
for (const id of ids) {
  const gives = data.assignments.filter((a) => a.giverId === id);
  const gets = data.assignments.filter((a) => a.receiverId === id);
  if (gives.length !== 1) problems.push(`${nick(id)}: 주는 상대가 ${gives.length}명이에요.`);
  if (gets.length !== 1) problems.push(`${nick(id)}: 받는 상대가 ${gets.length}명이에요.`);
  if (data.guesses.filter((g) => g.guesserId === id).length !== 1) problems.push(`${nick(id)}: 추리가 한 건이 아니에요.`);
}
for (const a of data.assignments) {
  if (a.giverId === a.receiverId) problems.push(`${nick(a.giverId)}: 자기 자신에게 줘요.`);
  if (!ROLE_NAME[a.role]) problems.push(`${nick(a.giverId)}: 역할 값이 잘못됐어요 (${a.role}).`);
  const qa = data.qna.find((q) => q.giverId === a.giverId && q.receiverId === a.receiverId);
  if (!qa || qa.items.length !== 3) problems.push(`${nick(a.giverId)} → ${nick(a.receiverId)}: 문답이 세 쌍이 아니에요.`);
}
// 공개 직전 상태: 모든 산타가 배정된 상대에게 선물을 하나씩, 선물명과 이유를 모두 채워 등록했어야 한다 (기획서 11, 13번 화면)
for (const a of data.assignments) {
  const gifts = data.gifts.filter((g) => g.giverId === a.giverId);
  if (gifts.length !== 1) {
    problems.push(`${nick(a.giverId)}: 등록한 선물이 ${gifts.length}개예요.`);
    continue;
  }
  const [gift] = gifts;
  if (gift.receiverId !== a.receiverId) problems.push(`${nick(a.giverId)}: 선물 받는 사람이 배정과 달라요 (배정 ${nick(a.receiverId)}, 등록 ${nick(gift.receiverId)}).`);
  if (!gift.name?.trim() || !gift.reason?.trim()) problems.push(`${nick(a.giverId)}: 선물명이나 이유가 비어 있어요.`);
}
for (const g of data.guesses) {
  if (g.guessedSantaId === g.guesserId) problems.push(`${nick(g.guesserId)}: 자기 자신을 산타로 골랐어요.`);
}
if (new Set(data.assignments.map((a) => a.role)).size < 2) problems.push("두 역할이 모두 등장하지 않아요.");
if (problems.length) {
  console.error("데이터 오류:\n- " + problems.join("\n- "));
  process.exit(1);
}

// --- 추천 API 호출 ----------------------------------------------------------
if (process.argv.includes("--recommend")) {
  data.aiRecommendations = [];
  for (const a of data.assignments) {
    const receiver = people.get(a.receiverId);
    const qa = data.qna.find((q) => q.giverId === a.giverId && q.receiverId === a.receiverId);
    const res = await fetch(`${API_URL}/api/recommend`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: a.role, budget: data.room.budget, profile: receiver.profile, answers: qa.items }),
    });
    const body = await res.json();
    if (!res.ok) {
      console.error(`${nick(a.giverId)} → ${nick(a.receiverId)} 추천 실패 (HTTP ${res.status}):`, body);
      process.exit(1);
    }
    data.aiRecommendations.push({ giverId: a.giverId, receiverId: a.receiverId, role: a.role, ...body });
    console.log(`\n${nick(a.giverId)}(${ROLE_NAME[a.role]}) → ${nick(a.receiverId)}  [${body.source}]`);
    for (const c of body.candidates) console.log(`  - ${c.name} (${c.priceMin}~${c.priceMax}원) | ${c.basedOn || "-"}`);
  }
}

// --- 선물이 추천 후보에서 나왔는지 확인 --------------------------------------
for (const gift of data.gifts) {
  if (gift.fromCandidate === false) continue; // 산타가 직접 입력한 선물
  const rec = data.aiRecommendations.find((r) => r.giverId === gift.giverId && r.receiverId === gift.receiverId);
  if (rec && !rec.candidates.some((c) => c.name === gift.name)) {
    console.warn(`주의: ${nick(gift.giverId)}의 선물 "${gift.name}"이 새 추천 후보에 없어요. gifts 를 다시 골라 주세요.`);
  }
}

// --- 정답 결과 (기획서 14번 화면 채점 기준) ----------------------------------
const MESSAGE = {
  "true,true": "둘 다 맞혔어요!",
  "true,false": "정체만 맞혔어요!",
  "false,true": "역할만 맞혔어요!",
  "false,false": "완벽하게 속았네요!",
};
data.expectedResults = data.guesses.map((g) => {
  const actual = data.assignments.find((a) => a.receiverId === g.guesserId);
  const identityCorrect = actual.giverId === g.guessedSantaId;
  const roleCorrect = actual.role === g.guessedRole;
  return {
    participantId: g.guesserId,
    actualSantaId: actual.giverId,
    actualRole: actual.role,
    identityCorrect,
    roleCorrect,
    message: MESSAGE[`${identityCorrect},${roleCorrect}`],
  };
});

console.log("\n추리 결과");
for (const r of data.expectedResults) {
  const g = data.guesses.find((x) => x.guesserId === r.participantId);
  console.log(
    `  ${nick(r.participantId)}: 예상 ${nick(g.guessedSantaId)}·${ROLE_NAME[g.guessedRole]} / 실제 ${nick(r.actualSantaId)}·${ROLE_NAME[r.actualRole]} → ${r.message}`,
  );
}
const combos = new Set(data.expectedResults.map((r) => r.message));
if (combos.size < 4) console.warn(`주의: 정답 조합 네 가지 중 ${combos.size}가지만 나와요.`);

await writeFile(FILE, JSON.stringify(data, null, 2) + "\n");
console.log("\n저장했어요: demo/demo-room.json");
