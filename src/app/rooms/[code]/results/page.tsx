import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { isRoomId } from "@/lib/game";
import { databaseEnabled } from "@/lib/server/game";
import { Results } from "./results";
import type { Answer, Gift } from "./result";

type Props = PageProps<"/rooms/[code]/results">;

// PRD 14 · Only the current stage of one sample participant is sent to the browser.
const sample: Gift = {
  stage: "gift",
  gift: { name: "대용량 디저트 접시" },
  guess: { nickname: "도윤", role: "anti" },
};

async function confirmPreview(guess: Gift["guess"]): Promise<Answer> {
  "use server";
  if (databaseEnabled() || !["도윤", "하린", "수현"].includes(guess?.nickname)
    || (guess.role !== "good" && guess.role !== "anti")) notFound();
  const actualSanta = { nickname: "하린", role: "good" } as const;
  const identityCorrect = guess.nickname === actualSanta.nickname;
  const roleCorrect = guess.role === actualSanta.role;
  return {
    stage: "answer",
    gift: { ...sample.gift, reason: "케이크 혼자 다 먹는다며!! 한 판 통째로 올려도 되는 접시야!! 메리 솔크!!" },
    guess: { nickname: guess.nickname, role: guess.role },
    actualSanta,
    identityCorrect,
    roleCorrect,
    message: identityCorrect
      ? roleCorrect ? "둘 다 맞혔어요!" : "정체만 맞혔어요!"
      : roleCorrect ? "역할만 맞혔어요!" : "완벽하게 속았네요!",
  };
}

async function RoomResults({ params }: Props) {
  await connection();
  const { code } = await params;
  if (databaseEnabled()) {
    if (!isRoomId(code)) notFound();
    return <Results key={code} roomId={code} />;
  }
  if (code !== "SOLO24") notFound();
  return <Results roomId={code} preview={{ sample, confirm: confirmPreview }} />;
}

export default function Page(props: Props) {
  return (
    <Suspense fallback={<p className="content" role="status">선물을 확인하고 있어요…</p>}>
      <RoomResults {...props} />
    </Suspense>
  );
}
