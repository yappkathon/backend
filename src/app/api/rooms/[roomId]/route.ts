import type { RoomState } from "@/lib/game";
import { api, roomRpc } from "@/lib/server/game";

export function GET(request: Request, context: RouteContext<"/api/rooms/[roomId]">) {
  return api(request, async () => {
    const { roomId } = await context.params;
    return Response.json(await roomRpc<RoomState>(roomId, "game_get_room"));
  });
}
