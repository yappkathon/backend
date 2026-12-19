import { only, text } from "@/lib/server/activity";
import { api, body, fail, roomRpc } from "@/lib/server/game";

// PRD 11. 문답·추천 없이도 등록할 수 있고 D4에 따라 한 번만 저장한다.
export function POST(request: Request, context: RouteContext<"/api/rooms/[roomId]/gifts">) {
  return api(request, async () => {
    const { roomId } = await context.params;
    const input = await only(body(request), ["name", "reason", "fromCandidate"]);
    if (typeof input.fromCandidate !== "boolean") fail("bad_request");
    return Response.json(await roomRpc(roomId, "game_register_gift", {
      p_name: text(input.name, 100),
      p_reason: text(input.reason, 500),
      p_from_candidate: input.fromCandidate,
    }));
  });
}
