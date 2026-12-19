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
import { validateDemo } from "./validate.mjs";

const FILE = new URL("./demo-room.json", import.meta.url);
const API_URL = process.env.API_URL ?? "http://localhost:3000";
const ROLE_NAME = { good: "착한 산타", anti: "안티산타" };

const data = JSON.parse(await readFile(FILE, "utf8"));
const people = new Map(data.participants.map((p) => [p.id, p]));
const nick = (id) => people.get(id)?.nickname ?? `(없는 사람: ${id})`;

data.expectedResults = validateDemo(data);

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
  if (!rec?.candidates.some((c) => c.name === gift.name)) {
    console.warn(`주의: ${nick(gift.giverId)}의 선물 "${gift.name}"이 새 추천 후보에 없어요. gifts 를 다시 골라 주세요.`);
  }
}

console.log("\n추리 결과");
for (const r of data.expectedResults) {
  const g = data.guesses.find((x) => x.guesserId === r.participantId);
  console.log(
    `  ${nick(r.participantId)}: 예상 ${nick(g.guessedSantaId)}·${ROLE_NAME[g.guessedRole]} / 실제 ${nick(r.actualSantaId)}·${ROLE_NAME[r.actualRole]} → ${r.message}`,
  );
}
await writeFile(FILE, JSON.stringify(data, null, 2) + "\n");
console.log("\n저장했어요: demo/demo-room.json");
