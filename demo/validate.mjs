// PRD 04–14 · Shared by the fixture builder and the local-only seed.
import assert from "node:assert/strict";

const messages = {
  "true,true": "둘 다 맞혔어요!",
  "true,false": "정체만 맞혔어요!",
  "false,true": "역할만 맞혔어요!",
  "false,false": "완벽하게 속았네요!",
};

export function validateDemo(data) {
  const { room, participants, assignments, qna, gifts, guesses } = data;
  const ids = new Set(participants.map(p => p.id));
  assert.equal(room.inviteCode, "SOLO24");
  assert.equal(room.status, "ready_to_reveal");
  assert.equal(room.budget, 20000);
  assert.equal(ids.size, 4, "서로 다른 참여자 네 명이 필요해요.");
  assert.deepEqual(participants.filter(p => p.isHost).map(p => p.id), [room.hostId]);
  assert.equal(participants.find(p => p.id === room.hostId).nickname, "민지");

  for (const rows of [participants, assignments, qna, gifts, guesses]) assert.equal(rows.length, 4);
  for (const p of participants) {
    assert.equal(assignments.filter(a => a.giverId === p.id).length, 1);
    assert.equal(assignments.filter(a => a.receiverId === p.id).length, 1);
    assert.equal(guesses.filter(g => g.guesserId === p.id).length, 1);
    assert.ok([p.id, p.nickname, p.profile.likes, p.profile.habits, p.profile.avoid].every(x => x.trim()));
  }
  assert.deepEqual(new Set(assignments.map(a => a.role)), new Set(["good", "anti"]));
  for (const { giverId, receiverId } of assignments) {
    assert.notEqual(giverId, receiverId);
    const matches = row => row.giverId === giverId && row.receiverId === receiverId;
    const exchange = qna.find(matches);
    assert.equal(exchange?.items.length, 3, "배정마다 같은 방향의 문답 세 쌍이 필요해요.");
    assert.ok(exchange.items.every(item => item.question.trim() && item.answer.trim()));
    const gift = gifts.find(matches);
    assert.ok(gift, "각자 배정된 상대에게 선물을 한 개씩 등록해야 해요.");
    assert.ok(gift.name.trim() && gift.reason.trim(), "선물명과 이유를 모두 적어 주세요.");
    assert.equal(typeof gift.fromCandidate, "boolean");
  }

  const results = guesses.map(({ guesserId, guessedSantaId, guessedRole }) => {
    assert.ok(ids.has(guessedSantaId) && guessedSantaId !== guesserId);
    assert.ok(["good", "anti"].includes(guessedRole));
    const actual = assignments.find(a => a.receiverId === guesserId);
    const identityCorrect = actual.giverId === guessedSantaId;
    const roleCorrect = actual.role === guessedRole;
    return {
      participantId: guesserId,
      actualSantaId: actual.giverId,
      actualRole: actual.role,
      identityCorrect,
      roleCorrect,
      message: messages[[identityCorrect, roleCorrect].join(",")],
    };
  });
  assert.equal(new Set(results.map(r => r.message)).size, 4, "14번의 네 채점 조합이 모두 필요해요.");
  return results;
}
