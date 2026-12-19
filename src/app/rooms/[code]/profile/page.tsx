"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { PreviewRoom, savePreview, type Preview } from "@/app/_preview/room";
import { Bar, Field } from "@/app/_preview/ui";

function Profile({ code, room, me }: Preview) {
  const router = useRouter();
  const lobby = "/rooms/" + code;
  if (!me) return <Link className="action m-5" href={"/join/" + code}>초대장 열기</Link>;

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!me) return;
    const form = new FormData(event.currentTarget);
    const profile = {
      likes: String(form.get("likes")).trim(),
      habits: String(form.get("habits")).trim(),
      avoid: String(form.get("avoid")).trim(),
    };
    const members = room.members.map(member =>
      member.nickname === me.nickname ? { ...member, ready: true } : member
    );
    savePreview({ code, room: { ...room, members }, me: { ...me, profile } });
    router.replace(lobby);
  }

  return (
    <form className="flow" onSubmit={save}>
      <Bar title="취향 프로필" back={lobby} />
      <div className="content">
        <div>
          <h1>내 산타에게 힌트를 주세요</h1>
          <p>좋아하는 것과 평소 습관을 알려 주세요!</p>
        </div>
        <div className="grid gap-6">
          <Field name="likes" label="좋아하는 것" placeholder="예: 커피" maxLength={200} defaultValue={me.profile?.likes} />
          <Field name="habits" label="평소 습관" placeholder="예: 늦잠" maxLength={200} defaultValue={me.profile?.habits} />
          <Field name="avoid" label="피하고 싶은 선물" placeholder="예: 향이 강한 제품" maxLength={200}
            hint="피하고 싶은 선물이 없다면 ‘없음’이라고 적어 주세요." defaultValue={me.profile?.avoid} />
        </div>
      </div>
      <footer className="actions">
        <button className="action">취향 저장하기</button>
      </footer>
    </form>
  );
}

export default function ProfilePage() {
  return <PreviewRoom>{preview => <Profile {...preview} />}</PreviewRoom>;
}
