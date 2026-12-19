"use client";

import { LottieIllustration } from "@/components/lottie-illustration";
import { ActionLink, Actions, Button, Field, Flow } from "@/components/ui";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { PreviewRoom, savePreview, type Preview } from "@/app/_preview/room";
import { RoomInfo, won } from "@/app/_preview/ui";
import { GameError, gameRequest } from "@/lib/game";

type Invite = { hostNickname: string; budget: number; participantCount: number };
type Props = { code: string; invite: Invite; preview?: Preview };

export function Invitation({ code, invite, preview }: Props) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const router = useRouter();

  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || preview?.me) return;
    const nickname = String(new FormData(event.currentTarget).get("nickname")).trim().normalize();
    if (preview) {
      const { room } = preview;
      if (room.members.some(member => member.nickname === nickname)) {
        setError("이미 쓰는 이름이에요. 다른 닉네임을 입력해 주세요.");
        return;
      }
      const members = [...room.members, { nickname, ready: false }];
      savePreview({ code, room: { ...room, members }, me: { nickname } });
      router.replace("/rooms/" + code + "/profile");
      return;
    }

    setPending(true);
    try {
      await gameRequest("/api/rooms/join", "POST", { inviteCode: code, nickname });
      // Recheck the new cookie on the server. Another tab may already have joined.
      window.location.replace("/join/" + encodeURIComponent(code));
    } catch (cause) {
      setError(cause instanceof GameError ? cause.message : "입장하지 못했어요. 다시 시도해 주세요.");
      setPending(false);
    }
  }

  return (
    <Flow onSubmit={join}>
      <div className="content invitation">
        <div className="invite-art">
          <LottieIllustration src="/lottie/santa-sleigh.json" className="invite-sleigh" stillFrame={24} />
          <span className="invite-label">초대장이 도착했어요</span>
        </div>
        <div className="text-center">
          <h1>{invite.hostNickname}님이 <span className="text-[#e83654]">안티산타</span>에 초대했어요!</h1>
          <p>이번 선물 예산은 1인당 {won(invite.budget)}이에요<br />친구들이 알아볼 이름을 써 주세요</p>
        </div>
        <RoomInfo room={invite} />
        {!preview?.me && <Field name="nickname" label="내 닉네임" maxLength={20} readOnly={pending}
          placeholder="친구들이 알아볼 이름" error={error} onChange={() => setError("")} />}
      </div>
      <Actions>
        {preview?.me ? <ActionLink href={"/rooms/" + code}>대기실로 돌아가기</ActionLink>
          : <Button type="submit" loading={pending}>입장하기</Button>}
      </Actions>
    </Flow>
  );
}

export function PreviewInvitation() {
  return (
    <PreviewRoom>
      {preview => (
        <Invitation
          code={preview.code}
          invite={{
            hostNickname: preview.room.members[0].nickname,
            budget: preview.room.budget,
            participantCount: preview.room.members.length,
          }}
          preview={preview}
        />
      )}
    </PreviewRoom>
  );
}
