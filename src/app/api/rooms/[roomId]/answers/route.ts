import { only, triple } from "@/lib/server/activity";
import { api, body, roomRpc } from "@/lib/server/game";

// PRD 09. 나에게 질문을 보낸 산타에게만 저장한다. 응답에 산타 정보를 담지 않는다(D2).
export function POST(request: Request, context: RouteContext<"/api/rooms/[roomId]/answers">) {
  return api(request, async () => {
    const { roomId } = await context.params;
    const input = await only(body(request), ["answers"]);
    return Response.json(await roomRpc(roomId, "game_send_answers", { p_answers: triple(input.answers, 300) }));
  });
}
