import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ActionLink, Actions, Bar, Flow } from "@/components/ui";
import { isRoomId } from "@/lib/game";
import { databaseEnabled } from "@/lib/server/game";
import { reentryPath } from "@/lib/server/invite";

// D1 destinations. Each real static route takes precedence as it becomes available.
const titles = {
  activity: "내 활동",
  questions: "익명 질문",
  waiting: "공개 대기실",
  results: "내 선물",
};

type Props = PageProps<"/rooms/[code]/[step]">;

async function Destination({ params }: Props) {
  const { code, step } = await params;
  if (!Object.hasOwn(titles, step)) notFound();
  const live = databaseEnabled();
  const base = "/rooms/" + code;
  if (live) {
    if (!isRoomId(code)) notFound();
    const destination = await reentryPath(code);
    if (!destination || destination !== base + "/" + (step === "questions" ? "activity" : step)) notFound();
  } else if (code !== "SOLO24") notFound();

  return (
    <Flow variant="activity">
      <Bar title={titles[step as keyof typeof titles]} />
      <section className="content">
        <h1>이 화면은 준비 중이에요</h1>
        <p>다음 단계가 열리면 같은 브라우저에서 초대 링크로 다시 들어와 주세요.</p>
      </section>
      <Actions>
        {(step === "activity" || step === "questions") && (
          <ActionLink href={base + "/role"}>내 역할 다시 보기</ActionLink>
        )}
        <ActionLink href="/" variant="plain">처음으로</ActionLink>
      </Actions>
    </Flow>
  );
}

export default function Page(props: Props) {
  return <Suspense fallback={<p role="status" className="content">방을 확인하고 있어요…</p>}><Destination {...props} /></Suspense>;
}
