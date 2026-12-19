"use client";

import { ActionLink, ActionRow, Actions, Bar, Button, Flow } from "@/components/ui";
import { useState } from "react";
import { PreviewRoom, type Preview } from "@/app/_preview/room";
import { RoomInfo } from "@/app/_preview/ui";

function Lobby({ room, code, me }: Preview) {
  const [copyStatus, setCopyStatus] = useState("");
  const [manualLink, setManualLink] = useState("");
  const invitePath = "/join/" + code;
  const count = room.members.length;
  const ready = room.members.filter(member => member.ready).length;

  if (!me) return <ActionLink className="m-5" href={invitePath}>초대장 열기</ActionLink>;
  const host = room.members[0].nickname === me.nickname;

  async function copyInvite() {
    const link = new URL(invitePath, location.origin).href;
    try {
      await navigator.clipboard.writeText(link);
      setCopyStatus("복사했어요. 같은 브라우저의 새 탭에서 열어 보세요.");
      setManualLink("");
    } catch {
      setManualLink(link);
      setCopyStatus("아래 링크를 복사해 같은 브라우저에서 열어 주세요.");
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
            : "취향 작성 완료! 미리보기는 여기까지예요."}
        </p>
        <ActionRow>
          <ActionLink variant={host ? "secondary" : "primary"} href={"/rooms/" + code + "/profile"}>
            {me.profile ? "취향 수정하기" : host ? "취향 작성하기" : "내 취향 작성하기"}
          </ActionLink>
          {host && <Button disabled>마니또 뽑기</Button>}
        </ActionRow>
        <Button variant="plain" onClick={copyInvite}>초대 링크 복사</Button>
        {copyStatus && <p role="status">{copyStatus}</p>}
        {manualLink && <input readOnly aria-label="초대 링크" value={manualLink} onFocus={e => e.target.select()} />}
      </Actions>
    </Flow>
  );
}

export default function WaitingRoom() {
  return <PreviewRoom>{preview => <Lobby {...preview} />}</PreviewRoom>;
}
