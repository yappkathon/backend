import "server-only";
import { fail, readSession, rpc } from "./game";

export function nickname(value: unknown) {
  if (typeof value !== "string") fail("bad_request");
  const name = value.trim().normalize("NFC");
  if (name.length < 1 || name.length > 20 || name.includes("\0") || !name.isWellFormed()) {
    fail("bad_request");
  }
  return name;
}

type Invite = {
  roomId: string;
  status: "waiting" | "playing" | "revealed";
  hostNickname: string;
  budget: number;
  participantCount: number;
};

export async function findInvite(code: string) {
  if (!/^[A-Za-z0-9]{1,64}$/.test(code)) return null;
  return rpc<Invite | null>("game_invite", { p_invite_code: code.toUpperCase() });
}

export function publicInvite({ hostNickname, budget, participantCount }: Invite) {
  return { hostNickname, budget, participantCount };
}

type Destination = "profile" | "lobby" | "activity" | "waiting" | "results";

export async function reentryPath(roomId: string) {
  const hash = await readSession(roomId);
  if (!hash) return null;
  const result = await rpc<{ destination: Destination } | null>("game_reentry", {
    p_room_id: roomId,
    p_session_hash: hash,
  });
  if (!result) return null;
  return "/rooms/" + roomId + (result.destination === "lobby" ? "" : "/" + result.destination);
}
