import { api, body, fail, newSession, readSession, rpc, setSession } from "@/lib/server/game";
import { findInvite, nickname } from "@/lib/server/invite";

type Membership = { roomId: string; participantId: string; created: boolean };

export function POST(request: Request) {
  return api(request, async () => {
    const data = await body(request);
    if (typeof data.inviteCode !== "string") fail("bad_request");
    const name = nickname(data.nickname);
    const invite = await findInvite(data.inviteCode);
    if (!invite) fail("not_found");

    const session = newSession();
    const { roomId, participantId, created } = await rpc<Membership>("game_join_room", {
      p_room_id: invite.roomId,
      p_nickname: name,
      p_session_hash: await readSession(invite.roomId),
      p_new_session_hash: session.hash,
    });
    if (created) await setSession(roomId, session.token);
    return Response.json({ roomId, participantId }, { status: created ? 201 : 200 });
  });
}
