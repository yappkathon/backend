import { api, roomRpc } from "@/lib/server/game";

export function GET(request: Request, context: RouteContext<"/api/rooms/[roomId]/results">) {
  return api(request, async () => {
    const { roomId } = await context.params;
    return Response.json(await roomRpc(roomId, "game_results", { p_confirm: false }));
  });
}
