"use client";

import Image from "next/image";
import { useEffect, useLayoutEffect, useState } from "react";
import { LottieIllustration } from "@/components/lottie-illustration";
import { ActionLink, Actions, Bar, Button, Card, Flow } from "@/components/ui";
import { GameError, gameRequest, type MeState, type RoomState } from "@/lib/game";
import styles from "./role.module.css";

type RoleProps = Pick<NonNullable<MeState["outgoing"]>, "role" | "receiver"> &
  Pick<RoomState, "roomId" | "budget">;

export function RoleView({ roomId, role, receiver, budget }: RoleProps) {
  const { nickname, profile } = receiver;
  const anti = role === "anti";
  return (
    <div className={styles.role}>
      <Flow>
        <Bar title="비밀 역할" />
        <div className="content">
          <div className={styles.portrait}>
            <LottieIllustration src="/lottie/santa-evil-smile.json" className={styles.smile} stillFrame={0} />
            <Image src="/activity/role.png" width={120} height={136} alt="" unoptimized />
          </div>
          <div className="text-center">
            <h1>당신은 <span>{nickname}</span>님의 {anti ? "안티산타" : "착한 산타"}예요!</h1>
            <p>{anti ? "친구의 습관을 살짝 뒤집어 웃음을 선물해 보세요" : "친구가 좋아하는 것에 맞춰 선물을 골라 보세요"}</p>
          </div>
          <section>
            <h2>{nickname}님의 취향 카드</h2>
            <Card as="dl" className={styles.profile}>
              <div><dt>좋아하는 것</dt><dd>{profile.likes}</dd></div>
              <div><dt>평소 습관</dt><dd>{profile.habits}</dd></div>
              <div><dt>피하고 싶은 선물</dt><dd>{profile.avoid}</dd></div>
              <div><dt>1인당 예산</dt><dd>{budget.toLocaleString("ko-KR")}원</dd></div>
            </Card>
          </section>
        </div>
        <Actions>
          <ActionLink href={`/rooms/${roomId}/questions`}>질문 고르기</ActionLink>
          <ActionLink href={`/rooms/${roomId}/activity`} variant="plain">내 활동 보기</ActionLink>
        </Actions>
      </Flow>
    </div>
  );
}

export function AssignedRole({ roomId }: { roomId: string }) {
  const [assignment, setAssignment] = useState<RoleProps>();
  const [error, setError] = useState("");

  // The router can restore a hidden Activity after the room cookie has changed.
  useLayoutEffect(() => () => {
    setAssignment(undefined);
    setError("");
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const path = "/api/rooms/" + roomId;
    let timer: ReturnType<typeof setTimeout>;

    async function load() {
      try {
        const [room, me] = await Promise.all([
          gameRequest<RoomState>(path, "GET", undefined, signal),
          gameRequest<MeState>(path + "/me", "GET", undefined, signal),
        ]);
        if (signal.aborted) return;
        if (!me.outgoing) {
          timer = setTimeout(load, 3000);
          return;
        }
        const { role, receiver } = me.outgoing;
        setAssignment({ roomId, budget: room.budget, role, receiver });
      } catch (cause) {
        if (!signal.aborted) setError(cause instanceof GameError ? cause.message : "역할을 확인하지 못했어요.");
      }
    }

    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [roomId]);

  if (assignment) return <RoleView {...assignment} />;
  return (
    <Flow>
      <Bar title="비밀 역할" />
      <div className="content">
        {error ? <p role="alert">{error}</p> : <p role="status">역할을 배정하고 있어요. 잠시 기다려 주세요.</p>}
      </div>
      <Actions>
        {error && <Button onClick={() => location.reload()}>다시 확인하기</Button>}
        <ActionLink href={"/rooms/" + roomId} variant="plain">대기실로 돌아가기</ActionLink>
      </Actions>
    </Flow>
  );
}
