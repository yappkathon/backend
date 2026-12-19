import { api, body, fail, roomRpc } from "@/lib/server/game";

// PRD 13. Neither identity nor completion counts come from the caller.
export function POST(request: Request, context: RouteContext<"/api/rooms/[roomId]/reveal">) {
  return api(request, async () => {
    const { roomId } = await context.params;
    if (Object.keys(await body(request)).length) fail("bad_request");
    await roomRpc(roomId, "game_reveal_room");
    return Response.json({ status: "revealed" });
  });
}
