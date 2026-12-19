import { api, body, fail, newSession, rpc, setSession } from "@/lib/server/game";
import { nickname } from "@/lib/server/invite";

type CreatedRoom = { roomId: string; inviteCode: string; participantId: string };

export function POST(request: Request) {
  return api(request, async () => {
    const data = await body(request);
    const budget = data.budget;
    if (typeof budget !== "number" || !Number.isSafeInteger(budget) || budget < 1) {
      fail("bad_request");
    }

    const session = newSession();
    const { roomId, inviteCode, participantId } = await rpc<CreatedRoom>("game_create_room", {
      p_nickname: nickname(data.nickname),
      p_budget: budget,
      p_session_hash: session.hash,
    });
    await setSession(roomId, session.token);
    return Response.json({ roomId, inviteCode, participantId }, { status: 201 });
  });
}
