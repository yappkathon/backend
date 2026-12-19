import { only, triple } from "@/lib/server/activity";
import { api, body, roomRpc } from "@/lib/server/game";

// PRD 08. 받는 사람은 서버가 내 배정에서 정한다.
export function POST(request: Request, context: RouteContext<"/api/rooms/[roomId]/questions">) {
  return api(request, async () => {
    const { roomId } = await context.params;
    const input = await only(body(request), ["questions"]);
    return Response.json(await roomRpc(roomId, "game_send_questions", { p_questions: triple(input.questions, 200) }));
  });
}
