import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { ActionLink } from "@/components/ui";
import { isRoomId } from "@/lib/game";
import { databaseEnabled } from "@/lib/server/game";
import { reentryPath } from "@/lib/server/invite";
import { LiveWaiting, PreviewWaiting } from "./waiting";

type Props = PageProps<"/rooms/[code]/waiting">;

async function WaitingRoute({ params, searchParams }: Props) {
  await connection();
  const { code } = await params;
  if (!databaseEnabled()) {
    if (code !== "SOLO24") notFound();
    const { preview } = await searchParams;
    return <PreviewWaiting mode={typeof preview === "string" ? preview : undefined} />;
  }

  if (!isRoomId(code)) notFound();
  let path;
  try {
    path = await reentryPath(code);
  } catch {
    return <p className="content" role="alert">방을 확인하지 못했어요. 잠시 후 새로고침해 주세요.</p>;
  }
  if (!path) {
    return (
      <section className="content">
        <h1>참여한 브라우저에서 초대 링크를 다시 열어 주세요.</h1>
        <ActionLink href="/">처음으로</ActionLink>
      </section>
    );
  }
  const base = "/rooms/" + code;
  if (path !== base + "/waiting" && path !== base + "/results") redirect(path);
  return <LiveWaiting key={code} roomId={code} />;
}

export default function Page(props: Props) {
  return (
    <Suspense fallback={<p role="status" className="content">방을 확인하고 있어요…</p>}>
      <WaitingRoute {...props} />
    </Suspense>
  );
}
