import { isRoomId } from "@/lib/game";
import { api, body, fail, roomRpc } from "@/lib/server/game";

export function POST(request: Request, context: RouteContext<"/api/rooms/[roomId]/guesses">) {
  return api(request, async () => {
    const { roomId } = await context.params;
    const input = await body(request);
    const { guessedSantaId, guessedRole } = input;
    if (Object.keys(input).length !== 2 || typeof guessedSantaId !== "string" || !isRoomId(guessedSantaId)
      || (guessedRole !== "good" && guessedRole !== "anti")) fail("bad_request");

    return Response.json(await roomRpc<{ guessSubmitted: true }>(roomId, "game_submit_guess", {
      p_guessed_santa_id: guessedSantaId,
      p_guessed_role: guessedRole,
    }));
  });
}
