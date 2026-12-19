import assert from "node:assert/strict";
import test from "node:test";
import { guessPreview, saveGuess } from "../src/app/rooms/[code]/guess/preview.ts";

const room = guessPreview("GUESS4");
const guess = { guessedSantaId: room.friends[0].id, guessedRole: "anti" };

function tab() {
  const entries = new Map();
  return {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
  };
}

test("12 · 개인 모의 응답에 질문 원문과 본인을 제외한 선택지만 제공", () => {
  assert.equal(guessPreview("OTHER"), null);
  assert.deepEqual(Object.keys(room).sort(), ["code", "friends", "giftRegistered", "key", "questions"]);
  assert.deepEqual(room.questions, [
    "주말엔 보통 뭐 해?? ㅎㅎ",
    "매일 꼭 하는 습관 같은 거 있어?",
    "요즘 제일 필요한 거 하나만 말해 줘!",
  ]);
  assert.deepEqual(room.friends.map(friend => friend.nickname), ["민지", "지호", "하은"]);
  for (const friend of room.friends) assert.deepEqual(Object.keys(friend).sort(), ["id", "nickname"]);
});

test("12 · 선물 미등록, 본인, 다른 방, 올바르지 않은 역할 거절", () => {
  const storage = tab();
  const pending = guessPreview("NOGIFT");
  assert.equal(saveGuess(storage, pending, { ...guess, guessedSantaId: pending.friends[0].id }), "gift_required");
  assert.equal(storage.getItem(pending.key), null);
  for (const guessedSantaId of ["", "GUESS4-0", guessPreview("GUESS3").friends[0].id]) {
    assert.equal(saveGuess(storage, room, { ...guess, guessedSantaId }), "bad_request");
  }
  assert.equal(saveGuess(storage, room, { ...guess, guessedRole: "other" }), "bad_request");
  assert.equal(storage.getItem(room.key), null);
});

test("12 · 질문 없이 제출 가능, D4 중복 시 원본 유지, 다른 탭과 방은 독립", () => {
  const storage = tab();
  const empty = guessPreview("GUESS3");
  assert.equal(empty.questions, null);
  assert.equal(saveGuess(storage, empty, { guessedSantaId: empty.friends[0].id, guessedRole: "good" }), "saved");
  assert.equal(saveGuess(storage, room, guess), "saved");
  assert.equal(saveGuess(storage, room, { ...guess, guessedRole: "good" }), "already_submitted");
  assert.deepEqual(JSON.parse(storage.getItem(room.key)), guess);
  assert.equal(tab().getItem(room.key), null);
});
