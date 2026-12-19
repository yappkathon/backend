import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ActionLink } from "@/components/ui";
import { databaseEnabled } from "@/lib/server/game";
import { findInvite, publicInvite, reentryPath } from "@/lib/server/invite";
import { Invitation, PreviewInvitation } from "./invitation";

function Notice({ message }: { message: string }) {
  return (
    <section className="content">
      <h1>{message}</h1>
      <ActionLink href="/">처음으로</ActionLink>
    </section>
  );
}

async function CheckInvite({ params }: PageProps<"/join/[code]">) {
  await connection();
  if (!databaseEnabled()) return <PreviewInvitation />;

  const { code } = await params;
  let invite, path;
  try {
    invite = await findInvite(code);
    if (invite) path = await reentryPath(invite.roomId);
  } catch {
    return <Notice message="초대장을 불러오지 못했어요. 잠시 후 다시 열어 주세요." />;
  }
  if (!invite) return <Notice message="초대 링크를 확인해 주세요." />;
  if (path) redirect(path);
  if (invite.status !== "waiting") {
    return <Notice message="이미 추첨이 끝났어요. 참여할 때 사용한 브라우저에서 다시 열어 주세요." />;
  }
  return <Invitation code={code} invite={publicInvite(invite)} />;
}

export default function Join(props: PageProps<"/join/[code]">) {
  return (
    <Suspense fallback={<p className="content" role="status">방을 확인하고 있어요…</p>}>
      <CheckInvite {...props} />
    </Suspense>
  );
}
