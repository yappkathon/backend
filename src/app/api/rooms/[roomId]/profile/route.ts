import { api, body, fail, roomRpc } from "@/lib/server/game";

function profileField(value: unknown) {
  if (typeof value !== "string") fail("bad_request");
  const text = value.trim();
  if (!text || text.length > 200 || text.includes("\0") || !text.isWellFormed()) fail("bad_request");
  return text;
}

export function PUT(request: Request, context: RouteContext<"/api/rooms/[roomId]/profile">) {
  return api(request, async () => {
    const { roomId } = await context.params;
    const input = await body(request);
    if (Object.keys(input).length !== 3) fail("bad_request");
    return Response.json(await roomRpc(roomId, "game_save_profile", {
      p_likes: profileField(input.likes),
      p_habits: profileField(input.habits),
      p_avoid: profileField(input.avoid),
    }));
  });
}
