"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";
import { PreviewRoom, type Preview } from "@/app/_preview/room";
import { RoomInfo } from "@/app/_preview/ui";
import { ActionLink, ActionRow, Actions, Bar, Button, Flow } from "@/components/ui";
import { GameError, gameRequest, type RoomState } from "@/lib/game";

type LobbyProps = {
  code: string;
  host: boolean;
  profileComplete: boolean;
  room: Preview["room"];
  inviteCode?: string;
  onDraw?: () => void;
  drawing?: boolean;
  drawError?: string;
};

function Lobby({ code, host, profileComplete, room, inviteCode, onDraw, drawing, drawError }: LobbyProps) {
  const [copyStatus, setCopyStatus] = useState("");
  const [manualLink, setManualLink] = useState("");
  const count = room.members.length;
  const ready = room.members.filter(member => member.ready).length;
  const canDraw = count >= 3 && count === ready;

  async function copyInvite() {
    if (!inviteCode) return;
    const link = new URL("/join/" + encodeURIComponent(inviteCode), location.origin).href;
    try {
      await navigator.clipboard.writeText(link);
      setCopyStatus(onDraw ? "초대 링크를 복사했어요." : "복사했어요. 같은 브라우저의 새 탭에서 열어 보세요.");
      setManualLink("");
    } catch {
      setManualLink(link);
      setCopyStatus("아래 링크를 직접 복사해 주세요.");
    }
  }

  return (
    <Flow>
      <Bar title="대기실" />
      <div className="content">
        <div>
          <h1>우리 산타들, 다 모였나요?</h1>
          <p>현재 {count}명 참여 중 · 취향 카드 {ready}명 작성 완료</p>
        </div>
        <RoomInfo room={room} />
        <ul>
          {room.members.map(({ nickname, ready }, index) => (
            <li className="member" key={nickname}>
              <span className="avatar" aria-hidden="true">{Array.from(nickname)[0]}</span>
              <span>{nickname} {index === 0 && <span className="host">방장</span>}</span>
              <small className={ready ? "ready" : undefined}>{ready ? "작성 완료" : "작성 중"}</small>
            </li>
          ))}
        </ul>
      </div>
      <Actions>
        <p role="status">
          {count < 3 ? "방장을 포함해 3명 이상 모여야 해요."
            : count !== ready ? "아직 " + (count - ready) + "명이 취향 카드를 쓰고 있어요."
            : !onDraw ? "취향 작성 완료! 미리보기는 여기까지예요."
            : host ? "모두 준비됐어요. 이제 마니또를 뽑아 주세요!"
            : "모두 준비됐어요. 방장이 마니또를 뽑을 때까지 기다려 주세요."}
        </p>
        {drawError && <p role="alert">{drawError}</p>}
        <ActionRow>
          {!drawing && (
            <ActionLink variant={host ? "secondary" : "primary"} href={"/rooms/" + code + "/profile"}>
              {profileComplete ? "취향 수정하기" : host ? "취향 작성하기" : "내 취향 작성하기"}
            </ActionLink>
          )}
          {host && (
            <Button disabled={!canDraw || !onDraw || drawing} onClick={onDraw}>
              {drawing ? "추첨 중…" : "마니또 뽑기"}
            </Button>
          )}
        </ActionRow>
        {inviteCode && <Button variant="plain" onClick={copyInvite}>초대 링크 복사</Button>}
        {copyStatus && <p role="status">{copyStatus}</p>}
        {manualLink && <input readOnly aria-label="초대 링크" value={manualLink} onFocus={e => e.target.select()} />}
      </Actions>
    </Flow>
  );
}

function LiveLobby({ roomId }: { roomId: string }) {
  const router = useRouter();
  const [room, setRoom] = useState<RoomState>();
  const [error, setError] = useState("");
  const [drawing, setDrawing] = useState(false);
  const [drawError, setDrawError] = useState("");
  const endpoint = "/api/rooms/" + roomId;
  const role = "/rooms/" + roomId + "/role";

  // Next Activity can restore this route after editing the profile.
  useLayoutEffect(() => () => {
    setRoom(undefined);
    setDrawing(false);
    setDrawError("");
    setError("");
  }, []);

  useEffect(() => {
    if (drawing) return;
    const controller = new AbortController();
    let loading = false;
    let timer: number;

    async function refresh() {
      window.clearTimeout(timer);
      if (document.hidden || loading) return;
      loading = true;
      try {
        const result = await gameRequest<RoomState>(endpoint, "GET", undefined, controller.signal);
        if (controller.signal.aborted) return;
        if (result.status !== "waiting") {
          router.replace(role);
          return;
        }
        setRoom(result);
        setError("");
      } catch (err) {
        if (controller.signal.aborted) return;
        setRoom(undefined);
        setError(err instanceof GameError ? err.message : "방을 불러오지 못했어요. 다시 확인하고 있어요.");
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
  }, [endpoint, role, router, drawing]);

  async function draw() {
    if (drawing) return;
    setDrawing(true);
    setDrawError("");
    try {
      await gameRequest(endpoint + "/draw", "POST", {});
      router.replace(role);
    } catch (err) {
      // Resume polling immediately. Do not offer another draw until the state is known.
      setRoom(undefined);
      setDrawError(err instanceof GameError ? err.message : "추첨 결과를 확인하지 못했어요. 다시 시도해 주세요.");
      setDrawing(false);
    }
  }

  if (error) {
    return (
      <section className="content">
        <p role="alert">{error}</p>
        <ActionLink href="/">처음으로</ActionLink>
      </section>
    );
  }
  if (!room) return <p role="status" className="content">방을 확인하고 있어요…</p>;
  return (
    <Lobby
      code={roomId}
      host={room.me.isHost}
      profileComplete={room.participants.some(p => p.id === room.me.id && p.profileComplete)}
      room={{
        budget: room.budget,
        members: room.participants.map(p => ({ nickname: p.nickname, ready: p.profileComplete })),
      }}
      inviteCode={room.inviteCode}
      onDraw={draw}
      drawing={drawing}
      drawError={drawError}
    />
  );
}

export function WaitingRoom({ roomId }: { roomId?: string }) {
  if (roomId) return <LiveLobby roomId={roomId} />;
  return (
    <PreviewRoom>{({ code, room, me }) => me
      ? <Lobby code={code} room={room} host={room.members[0].nickname === me.nickname}
          profileComplete={!!me.profile} inviteCode={code} />
      : <ActionLink className="m-5" href={"/join/" + code}>초대장 열기</ActionLink>}
    </PreviewRoom>
  );
}
