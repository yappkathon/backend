import { Suspense, type ReactNode } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ActionLink, Actions, Bar, Flow } from "@/components/ui";
import { isRoomId } from "@/lib/game";
import { databaseEnabled } from "@/lib/server/game";
import { reentryPath } from "@/lib/server/invite";

// D1 복귀 단계의 API가 연결되기 전까지 미리보기 화면은 Mock에서만 연다.
const titles = {
  activity: "내 활동",
  questions: "익명 질문",
  waiting: "공개 대기실",
  results: "내 선물",
};

type Props = {
  params: Promise<{ code: string }>;
  step: keyof typeof titles;
  children?: ReactNode;
};

async function Destination({ params, step, children }: Props) {
  await connection();
  const live = databaseEnabled();
  if (!live && children) return children;
  const { code } = await params;
  const base = "/rooms/" + code;
  if (live) {
    if (!isRoomId(code)) notFound();
    const destination = await reentryPath(code);
    if (!destination || destination !== base + "/" + (step === "questions" ? "activity" : step)) notFound();
  } else if (code !== "SOLO24") notFound();

  return (
    <Flow variant="activity">
      <Bar title={titles[step]} />
      <section className="content">
        <h1>이 화면은 준비 중이에요</h1>
        <p>다음 단계가 열리면 같은 브라우저에서 초대 링크로 다시 들어와 주세요.</p>
      </section>
      <Actions>
        <ActionLink href="/">처음으로</ActionLink>
      </Actions>
    </Flow>
  );
}

export function RoomStep(props: Props) {
  return <Suspense fallback={<p role="status" className="content">방을 확인하고 있어요…</p>}><Destination {...props} /></Suspense>;
}
