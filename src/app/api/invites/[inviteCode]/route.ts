import { api, fail } from "@/lib/server/game";
import { findInvite, publicInvite } from "@/lib/server/invite";

export function GET(request: Request, context: RouteContext<"/api/invites/[inviteCode]">) {
  return api(request, async () => {
    const { inviteCode } = await context.params;
    const invite = await findInvite(inviteCode);
    if (!invite) fail("not_found");
    return Response.json(publicInvite(invite));
  });
}
