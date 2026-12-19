import { api, body, fail, roomRpc } from "@/lib/server/game";

export function POST(request: Request, context: RouteContext<"/api/rooms/[roomId]/results/confirm">) {
  return api(request, async () => {
    const { roomId } = await context.params;
    if (Object.keys(await body(request)).length) fail("bad_request");
    return Response.json(await roomRpc(roomId, "game_results", { p_confirm: true }));
  });
}
