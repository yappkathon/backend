"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { PreviewRoom, savePreview, type Preview } from "@/app/_preview/room";
import { Field, RoomInfo, won } from "@/app/_preview/ui";
import Link from "next/link";

function Invitation({ room, code, me }: Preview) {
  const [error, setError] = useState("");
  const router = useRouter();

  function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nickname = String(new FormData(event.currentTarget).get("nickname")).trim().normalize();
    if (room.members.some(member => member.nickname === nickname)) {
      setError("이미 쓰는 이름이에요. 다른 닉네임을 입력해 주세요.");
      return;
    }
    const members = [...room.members, { nickname, ready: false }];
    savePreview({ code, room: { ...room, members }, me: { nickname } });
    router.replace("/rooms/" + code + "/profile");
  }

  return (
    <form className="flow" onSubmit={join}>
      <div className="content invitation">
        <span className="invite-label">초대장이 도착했어요</span>
        <div>
          <h1>{room.members[0].nickname}님이 안티산타에 초대했어요!</h1>
          <p>이번 선물 예산은 1인당 {won(room.budget)}이에요. 친구들이 알아볼 이름을 써 주세요.</p>
        </div>
        <RoomInfo room={room} invite />
        {!me && <Field name="nickname" label="내 닉네임" maxLength={20}
          placeholder="친구들이 알아볼 이름" error={error} onChange={() => setError("")} />}
      </div>
      <footer className="actions">
        {me ? <Link className="action" href={"/rooms/" + code}>대기실로 돌아가기</Link>
          : <button className="action">입장하기</button>}
      </footer>
    </form>
  );
}

export default function Join() {
  return <PreviewRoom>{preview => <Invitation {...preview} />}</PreviewRoom>;
}
