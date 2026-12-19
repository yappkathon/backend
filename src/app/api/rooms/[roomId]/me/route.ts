import type { MeState } from "@/lib/game";
import { api, roomRpc } from "@/lib/server/game";

export function GET(request: Request, context: RouteContext<"/api/rooms/[roomId]/me">) {
  return api(request, async () => {
    const { roomId } = await context.params;
    return Response.json(await roomRpc<MeState>(roomId, "game_room_me"));
  });
}
