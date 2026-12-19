// PRD 07–14 · Run against the disposable local server only. See docs/RESULTS.md.
import assert from "node:assert/strict";
import test from "node:test";
import { origin, request } from "./local-room.mjs";

test("07–14 · 늦은 문답, 추리, 방장 공개와 네 사람의 독립적인 채점", async () => {
  const names = ["민지", "수현", "도윤", "하린"];
  const host = await request("rooms", "POST", { nickname: names[0], budget: 20000 });
  assert.equal(host.status, 201);
  const { roomId, inviteCode } = host.data;
  const path = "rooms/" + roomId;
  const players = [host];
  for (const nickname of names.slice(1)) {
    const join = await request("rooms/join", "POST", { inviteCode, nickname });
    assert.equal(join.status, 201);
    players.push(join);
  }
  const get = (i, route = "") => request(path + route, "GET", undefined, players[i].cookie);
  const post = (i, route, body = {}) => request(path + route, "POST", body, players[i].cookie);
  for (const player of players) {
    const saved = await request(path + "/profile", "PUT", {
      likes: "커피", habits: "독서", avoid: "우유",
    }, player.cookie);
    assert.equal(saved.status, 200);
  }
  assert.equal((await post(0, "/draw")).status, 200);
  const sent = await Promise.all(players.map(async (_, i) => (await get(i, "/me")).data.outgoing));
  const messages = ["둘 다 맞혔어요!", "정체만 맞혔어요!", "역할만 맞혔어요!", "완벽하게 속았네요!"];
  const expected = [];
  // Only this test harness can compare outgoing assignments across sessions.
  for (const [i, nickname] of names.entries()) {
    const giver = sent.findIndex(s => s.receiver.nickname === nickname);
    const role = sent[giver].role;
    const identityCorrect = i < 2;
    const roleCorrect = i % 2 === 0;
    const selected = identityCorrect ? giver : names.findIndex((_, j) => i !== j && giver !== j);
    const guess = { nickname: names[selected], role: roleCorrect ? role : role === "good" ? "anti" : "good" };
    const body = { guessedSantaId: players[selected].data.participantId, guessedRole: guess.role };
    const submit = () => post(i, "/guesses", body);
    assert.equal((await submit()).data.error.code, "gift_required");
    assert.equal((await post(i, "/gifts", {
      name: "선물" + i, reason: "비밀 이유" + i, fromCandidate: false,
    })).status, 200);
    if (i === 3) {
      assert.equal((await get(0)).data.counts.guesses, 3);
      assert.equal((await post(0, "/reveal")).data.error.code, "reveal_pending");
    }
    const attempts = await Promise.all([submit(), submit()]);
    assert.deepEqual(attempts.map(r => r.status).sort(), [200, 409]);
    assert.equal(attempts.find(r => r.status === 409).data.error.code, "already_submitted");
    expected.push({
      stage: "answer", guess, gift: { name: "선물" + giver, reason: "비밀 이유" + giver },
      actualSanta: { nickname: names[giver], role }, identityCorrect, roleCorrect, message: messages[i],
    });
  }

  const questions = ["주말엔 뭐 해??", "취미는?", "뭐 필요해!"];
  const answers = ["산책", "독서", "책"];
  const receiver = names.indexOf(sent[0].receiver.nickname);
  assert.equal((await post(0, "/questions", { questions })).status, 200);
  assert.deepEqual((await get(receiver, "/me")).data.incoming, { questions, answered: false });
  assert.equal((await post(receiver, "/answers", { answers })).status, 200);
  assert.deepEqual((await get(0, "/me")).data.outgoing.answers, answers);
  const room = (await get(1)).data;
  assert.equal(room.status, "ready_to_reveal");
  assert.deepEqual(room.counts, { participants: 4, profiles: 4, gifts: 4, guesses: 4 });
  for (const p of room.participants) assert.equal("guessSubmitted" in p, false);
  assert.equal((await get(1, "/results")).status, 409);
  assert.equal((await post(1, "/results/confirm")).status, 409);
  assert.equal((await post(1, "/reveal")).status, 403);
  const reveals = await Promise.all([post(0, "/reveal"), post(0, "/reveal")]);
  assert.deepEqual(reveals.map(r => r.status).sort(), [200, 409]);
  assert.deepEqual(reveals.find(r => r.status === 200).data, { status: "revealed" });

  for (const [i, answer] of expected.entries()) {
    const html = await fetch(origin + "/" + path + "/results", { headers: { cookie: players[i].cookie } });
    assert.equal(html.status, 200);
    assert.doesNotMatch(await html.text(), /actualSanta|roleCorrect|identityCorrect|비밀 이유/);
    assert.deepEqual((await get(i, "/results")).data, {
      stage: "gift", gift: { name: answer.gift.name }, guess: answer.guess,
    });
    const confirm = () => post(i, "/results/confirm");
    const replies = await Promise.all([confirm(), confirm()]);
    for (const reply of replies) assert.deepEqual(reply.data, answer);
    assert.deepEqual((await get(i, "/results")).data, answer);
  }
});
