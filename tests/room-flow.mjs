// PRD 01–06 integration. Run only against the disposable local stack described in docs/DRAW.md.
import assert from "node:assert/strict";
import test from "node:test";

const origin = "http://127.0.0.1:3001";
const create = { nickname: "민지", budget: 20000 };

async function request(path, method, input, cookie = "", source = origin) {
  const response = await fetch(origin + "/api/" + path, {
    method,
    headers: { origin: source, cookie, "content-type": "application/json" },
    body: JSON.stringify(input),
    redirect: "error",
  });
  assert.match(response.headers.get("cache-control"), /private, no-store/);
  const data = await response.json();
  const header = response.headers.get("set-cookie");
  if (header) {
    assert.match(header, /HttpOnly/i);
    assert.match(header, /SameSite=lax/i);
    assert.match(header, /Path=\//i);
  }
  return { status: response.status, data, cookie: header?.split(";")[0] };
}

test("01–06 · D1 세션 분리, 참가자 권한, 동시 추첨과 개인별 공개 범위", async () => {
  const denied = await request("rooms", "POST", create, "", "https://other.invalid");
  assert.equal(denied.status, 403);
  assert.equal((await request("rooms", "POST", { ...create, budget: 0 })).status, 400);
  const host = await request("rooms", "POST", create);
  assert.equal(host.status, 201, JSON.stringify(host.data.error));
  const { roomId, inviteCode } = host.data;
  const path = "rooms/" + roomId;
  const join = (nickname, cookie) => request("rooms/join", "POST", { inviteCode, nickname }, cookie);
  const draw = cookie => request(path + "/draw", "POST", {}, cookie);
  const get = cookie => request(path, "GET", undefined, cookie);
  const save = (cookie, likes) => request(path + "/profile", "PUT", { likes, habits: "늦잠", avoid: "없음" }, cookie);

  assert.deepEqual((await request("invites/" + inviteCode, "GET")).data, {
    hostNickname: "민지", budget: 20000, participantCount: 1,
  });
  const other = await request("rooms", "POST", create, host.cookie);
  assert.notEqual(other.data.roomId, roomId);
  assert.equal((await get()).status, 401);
  assert.equal((await get(other.cookie.replace(other.data.roomId, roomId))).status, 401);
  assert.equal((await join(" 민지 ")).data.error.code, "nickname_taken");
  const [guest, third] = await Promise.all([join("수현"), join("지호")]);
  assert.equal(guest.status, 201);
  assert.equal(third.status, 201);
  const again = await join("다른 이름", guest.cookie);
  assert.equal(again.status, 200);
  assert.deepEqual(again.data, guest.data);
  const state = (await get(guest.cookie)).data;
  assert.equal(state.counts.participants, 3);
  assert.equal("inviteCode" in state, false);
  for (const member of state.participants) {
    assert.deepEqual(Object.keys(member).sort(), ["giftRegistered", "id", "nickname", "profileComplete"]);
  }
  assert.equal((await draw(guest.cookie)).status, 403);
  assert.equal((await draw(host.cookie)).data.error.code, "profiles_pending");
  assert.equal((await save(guest.cookie, "  ")).status, 400);
  const members = [host, guest, third];
  for (const [index, member] of members.entries()) {
    assert.equal((await save(member.cookie, "취향" + index)).status, 200);
  }
  assert.equal((await save(host.cookie, "음악")).status, 200);
  assert.equal((await get(host.cookie)).data.counts.profiles, 3);

  const attempts = await Promise.all([draw(host.cookie), draw(host.cookie)]);
  assert.deepEqual(attempts.map(r => r.status).sort(), [200, 409]);
  assert.deepEqual(attempts.find(r => r.status === 200).data, { status: "playing" });
  assert.equal(attempts.find(r => r.status === 409).data.error.code, "wrong_phase");
  assert.equal((await join("늦은 친구")).data.error.code, "room_closed");
  assert.equal((await save(host.cookie, "변경")).data.error.code, "wrong_phase");
  const receivers = new Set();
  const roles = new Set();
  for (const member of members) {
    const { data } = await request(path + "/me", "GET", undefined, member.cookie);
    assert.deepEqual(Object.keys(data).sort(), ["giftRegistered", "guessSubmitted", "incoming", "outgoing", "profile"]);
    assert.deepEqual(data.incoming, { questions: null, answered: false });
    const { receiver, role } = data.outgoing;
    assert.notEqual(receiver.nickname, state.participants.find(p => p.id === member.data.participantId).nickname);
    receivers.add(receiver.nickname);
    roles.add(role);
  }
  assert.deepEqual(receivers, new Set(["민지", "수현", "지호"]));
  assert.deepEqual(roles, new Set(["good", "anti"]));
});
