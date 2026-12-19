"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { savePreview } from "@/app/_preview/room";
import { Bar, Field } from "@/app/_preview/ui";

export default function NewRoom() {
  const router = useRouter();
  const [error, setError] = useState("");

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const nickname = String(form.get("nickname")).trim().normalize();
    const budget = Number(form.get("budget"));
    if (!Number.isSafeInteger(budget) || budget < 1) {
      setError("예산은 1원 이상의 정수로 입력해 주세요.");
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
    <form className="flow" onSubmit={create}>
      <Bar title="방 설정" back="/" />
      <div className="content">
        <div>
          <h1>선물 하나에 얼마까지 쓸까요?</h1>
          <p>친구들이 부담 없이 준비할 수 있는 금액을 정해 주세요</p>
        </div>
        <Field name="nickname" label="내 닉네임" maxLength={20} placeholder="친구들이 알아볼 이름" />
        <Field name="budget" label="1인당 선물 예산" placeholder="20000"
          inputMode="numeric" pattern="[0-9]+" hint="예산은 1원 이상으로 입력해 주세요."
          onChange={() => setError("")} error={error} />
      </div>
      <footer className="actions">
        <button className="action">방 만들고 초대하기</button>
        <Link className="action plain" href="/">뒤로</Link>
      </footer>
    </form>
  );
}
