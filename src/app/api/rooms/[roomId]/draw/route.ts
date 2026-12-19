import { api, body, fail, roomRpc } from "@/lib/server/game";

export function POST(request: Request, context: RouteContext<"/api/rooms/[roomId]/draw">) {
  return api(request, async () => {
    const { roomId } = await context.params;
    if (Object.keys(await body(request)).length) fail("bad_request");
    return Response.json(await roomRpc<{ status: "playing" }>(roomId, "game_draw_room"));
  });
}
