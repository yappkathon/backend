"use client";

import { ActionLink, Actions, Bar, Button, Field, Flow } from "@/components/ui";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { GameError, gameRequest } from "@/lib/game";
import { savePreview } from "@/app/_preview/room";

export default function CreateForm({ live }: { live: boolean }) {
  const router = useRouter();
  const [error, setError] = useState("");

  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState("");

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setFailure("");
    const form = new FormData(event.currentTarget);
    const nickname = String(form.get("nickname")).trim().normalize();
    const budget = Number(form.get("budget"));
    if (!Number.isSafeInteger(budget) || budget < 1) {
      setError("예산은 1원 이상의 정수로 입력해 주세요.");
      return;
    }
    if (live) {
      setPending(true);
      try {
        const { roomId } = await gameRequest<{ roomId: string }>("/api/rooms", "POST", { nickname, budget });
        window.location.replace("/rooms/" + roomId);
      } catch (cause) {
        setFailure(cause instanceof GameError ? cause.message : "방을 만들지 못했어요. 다시 시도해 주세요.");
        setPending(false);
      }
      return;
    }
    const code = crypto.randomUUID().slice(0, 8).toUpperCase();
    savePreview({
      code,
      room: { budget, members: [{ nickname, ready: false }] },
      me: { nickname },
    });
    router.push("/rooms/" + code);
  }

  return (
    <Flow onSubmit={create}>
      <Bar title="방 설정" back="/" />
      <div className="content">
        <div>
          <h1>선물 하나에 얼마까지 쓸까요?</h1>
          <p>친구들이 부담 없이 준비할 수 있는 금액을 정해 주세요</p>
        </div>
        <Field name="nickname" readOnly={pending} label="내 닉네임" maxLength={20} placeholder="친구들이 알아볼 이름" />
        <Field name="budget" readOnly={pending} label="1인당 선물 예산" placeholder="20000"
          inputMode="numeric" pattern="[0-9]+" hint="예산은 1원 이상으로 입력해 주세요."
          onChange={() => setError("")} error={error} />
      </div>
      <Actions>
        {failure && <p role="alert">{failure}</p>}
        <Button type="submit" loading={pending}>방 만들고 초대하기</Button>
        <ActionLink variant="plain" href="/">뒤로</ActionLink>
      </Actions>
    </Flow>
  );
}
