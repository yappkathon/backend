"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ActionLink, Actions, Bar, Button, Card, Flow } from "@/components/ui";
import { GameError, gameRequest, type RoomState } from "@/lib/game";
import styles from "./waiting.module.css";

type WaitingProps = {
  base: string;
  participants: Pick<RoomState["participants"][number], "id" | "nickname" | "giftRegistered">[];
  counts: Pick<RoomState["counts"], "participants" | "gifts" | "guesses">;
  revealed: boolean;
  onReveal?: () => void;
  pending?: boolean;
  error?: string;
};

function Waiting({ base, participants, counts, revealed, onReveal, pending, error }: WaitingProps) {
  const { participants: total, gifts, guesses } = counts;
  const ready = gifts === total && guesses === total;
  return (
    <Flow variant="activity">
      <Bar title="공개 대기실" />
      <div className={`content ${styles.content}`}>
        <div>
          <h1>{revealed ? "선물이 공개됐어요!" : "이제 산타의 정체를 밝혀 볼까요?"}</h1>
          <p aria-live="polite">선물 등록 {gifts}/{total} · 추리 제출 {guesses}/{total}</p>
        </div>
        <section className={styles.roster}>
          <h2>선물 등록</h2>
          <ul>
            {participants.map(({ id, nickname, giftRegistered }) => (
              <li className="member" key={id}>
                <span className="avatar" aria-hidden="true">{Array.from(nickname)[0]}</span>
                <span>{nickname}</span>
                <small className={giftRegistered ? "ready" : undefined}>
                  {giftRegistered ? "등록 완료" : "등록 전"}
                </small>
              </li>
            ))}
          </ul>
        </section>
        <Card as="dl" className={styles.summary}>
          <dt>추리 제출</dt>
          <dd>{guesses}/{total}명</dd>
        </Card>
      </div>
      <Actions>
        {revealed ? (
          <ActionLink href={base + "/results"}>내 선물 보기</ActionLink>
        ) : (
          <>
            <p role="status">{ready
              ? "모두 준비됐어요! 방장이 공개하면 선물을 열어 볼 수 있어요."
              : "모두 선물을 등록하고 추리를 제출하면 방장이 공개할 수 있어요."}</p>
            {(!ready || !onReveal) && (
              <p>방장이나 제출을 마치지 못한 친구가 돌아올 수 없으면 시작 화면에서 새 방을 만들어 주세요.</p>
            )}
            {error && <p role="alert">{error}</p>}
            {onReveal && (
              <Button disabled={!ready || pending} onClick={onReveal}>
                {pending ? "공개 중…" : "결과 공개하기"}
              </Button>
            )}
            {!pending && <ActionLink variant="plain" href={base + "/activity"}>내 활동으로</ActionLink>}
          </>
        )}
      </Actions>
    </Flow>
  );
}

export function LiveWaiting({ roomId }: { roomId: string }) {
  const router = useRouter();
  const base = "/rooms/" + roomId;
  const endpoint = "/api" + base;
  const [room, setRoom] = useState<RoomState>();
  const [loadError, setLoadError] = useState("");
  const [pending, setPending] = useState(false);
  const [revealError, setRevealError] = useState("");
  const submission = useRef<AbortController | null>(null);
  const revealed = room?.status === "revealed";

  // Next Activity preserves this page when the user returns from 07.
  useLayoutEffect(() => () => {
    submission.current?.abort();
    submission.current = null;
    setPending(false);
    setRoom(undefined);
    setLoadError("");
    setRevealError("");
  }, []);

  useEffect(() => {
    if (pending || revealed) return;
    const controller = new AbortController();
    let loading = false;
    let timer: number;

    async function refresh() {
      window.clearTimeout(timer);
      if (loading || document.hidden) return;
      loading = true;
      try {
        const result = await gameRequest<RoomState>(endpoint, "GET", undefined, controller.signal);
        if (controller.signal.aborted) return;
        setRoom(result);
        setLoadError("");
      } catch (err) {
        if (controller.signal.aborted) return;
        setRoom(undefined);
        setLoadError(err instanceof GameError ? err.message : "방을 확인하지 못했어요.");
        if (err instanceof GameError && ["session_required", "not_found"].includes(err.code)) return;
      } finally {
        loading = false;
      }
      if (!document.hidden) timer = window.setTimeout(refresh, 3000);
    }

    void refresh();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [endpoint, pending, revealed]);

  async function reveal() {
    if (submission.current) return;
    const controller = new AbortController();
    submission.current = controller;
    setPending(true);
    setRevealError("");
    try {
      await gameRequest(endpoint + "/reveal", "POST", {}, controller.signal);
      if (!controller.signal.aborted) router.replace(base + "/results");
    } catch (err) {
      if (controller.signal.aborted) return;
      // The write may have succeeded. Re-read before allowing a retry.
      submission.current = null;
      setRoom(undefined);
      setRevealError(err instanceof GameError ? err.message : "공개 상태를 확인하지 못했어요.");
      setPending(false);
    }
  }

  if (loadError) {
    return (
      <section className="content">
        <p role="alert">{loadError}</p>
        <ActionLink href="/">처음으로</ActionLink>
      </section>
    );
  }
  if (!room) return <p role="status" className="content">방을 확인하고 있어요…</p>;
  return (
    <Waiting base={base} counts={room.counts} participants={room.participants} revealed={revealed}
      onReveal={room.me.isHost ? reveal : undefined} pending={pending} error={revealError} />
  );
}

export function PreviewWaiting({ mode }: { mode?: string }) {
  const router = useRouter();
  const base = "/rooms/SOLO24";
  const missing = mode === "pending";
  const participants = ["민지", "수현", "지호", "하은"].map((nickname, i) => ({
    id: nickname, nickname, giftRegistered: !missing || i < 3,
  }));
  return (
    <Waiting base={base} participants={participants} revealed={mode === "revealed"}
      counts={{ participants: 4, gifts: missing ? 3 : 4, guesses: missing ? 2 : 4 }}
      onReveal={mode === "guest" ? undefined : () => router.push(base + "/results")} />
  );
}
