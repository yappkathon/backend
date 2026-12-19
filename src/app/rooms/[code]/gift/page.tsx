"use client";

// PRD 11 선물 등록 (#19). 확인창에서 확정할 때만 저장하고, 저장 후에는 바꿀 수 없다 (D4).
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Bar, Field } from "@/components/ui";
import { paths, readGiftDraft, registerGift, saveGiftDraft, SubmissionUnknown, type Gift } from "@/app/_activity/data";
import { ActivityRoom, type ActivityContext } from "@/app/_activity/room";
import { RoleBadge } from "@/app/_activity/ui";

function GiftForm({ code, live, outgoing: initial, gift, giftRegistered, reload }: ActivityContext) {
  const [outgoing] = useState(initial);
  const [draft] = useState(() => readGiftDraft(code));
  const [saved, setSaved] = useState<Gift | null>(gift);
  const [registered, setRegistered] = useState(giftRegistered);
  const [pending, setPending] = useState<Gift | null>(null);
  const [reasonError, setReasonError] = useState("");
  const to = paths(code);
  const nickname = outgoing.receiver.nickname;

  if (registered) {
    return (
      <div className="flow activity" data-variant="activity">
        <Bar variant="activity" title="선물 등록" />
        <div className="content">
          <div className="heading">
            <RoleBadge role={outgoing.role} />
            <div>
              <h1>선물을 등록했어요!</h1>
              <p>{nickname}님이 선물 이름을 먼저 보고, ‘산타 확인’을 누르면 고른 이유도 볼 수 있어요. 실제 선물은 직접 준비해 주세요.</p>
            </div>
          </div>
          {/* 다른 기기에서 등록했다면 내용은 서버에서 다시 받지 않는다(공개 전 비공개) */}
          {saved && (
            <dl className="notice gift-summary">
              <dt>선물</dt><dd>{saved.name}</dd>
              <dt>고른 이유</dt><dd>{saved.reason}</dd>
            </dl>
          )}
        </div>
        <footer className="actions">
          <Link className="action" href={to.guess}>내 산타 추리하기</Link>
          <Link className="action plain" href={to.activity}>내 활동으로</Link>
        </footer>
      </div>
    );
  }

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name")).trim();
    const reason = String(form.get("reason")).trim();
    if (!reason) {
      setReasonError("고른 이유를 적어 주세요.");
      return;
    }
    setReasonError("");
    // 후보 이름을 그대로 쓴 경우만 추천 선택으로 표시한다. 고쳐 쓰면 직접 입력.
    setPending({ name, reason, fromCandidate: draft?.name === name });
  }

  // 공통 확인창(#36): 성공하면 닫고, 저장되지 않은 실패는 재시도 문구를 돌려준다.
  async function confirm() {
    if (!pending) return;
    try {
      await registerGift(code, pending);
    } catch (err) {
      if (err instanceof SubmissionUnknown) throw err;
      return err instanceof Error ? err.message : "저장하지 못했어요. 다시 시도해 주세요.";
    }
    saveGiftDraft(code, null);
    setSaved(pending);
    setRegistered(true);
    if (live) reload();
    setPending(null);
  }

  return (
    <form className="flow activity" data-variant="activity" onSubmit={review}>
      <Bar variant="activity" title="선물 등록" back={to.recommend} />
      <div className="content">
        <div className="heading">
          <RoleBadge role={outgoing.role} />
          <div>
            <h1>{nickname}님에게 줄 선물을 적어 주세요</h1>
            <p>{draft ? "고른 후보를 채워 뒀어요. 이름을 바꿔도 괜찮아요." : "준비할 선물 이름과 고른 이유를 적어 주세요."}</p>
          </div>
        </div>
        <div className="grid gap-6">
          <Field name="name" label="선물 이름" placeholder="예: 암막 커튼" maxLength={100} defaultValue={draft?.name} />
          <Field multiline rows={4} name="reason" label="고른 이유" maxLength={500} error={reasonError}
            placeholder={outgoing.role === "good" ? "예: 아침에 한 시간만 더 자고 싶다며! 이거면 해 떠도 깜깜해" : "예: 알람 열 개 맞춘다길래, 소리 안 나는 알람을 하나 더 줄게 ㅋㅋ"}
            hint="친구가 ‘산타 확인’을 누르면 그대로 보여요. AI 추천 이유는 들어가지 않으니 산타의 말투로 적어 주세요." />
        </div>
        <p className="notice">공개 날에는 <strong>선물 이름</strong>이 먼저 보여요. 친구가 ‘산타 확인’을 누르면 산타의 정체와 역할, 선물을 고른 이유가 공개돼요.</p>
      </div>
      <footer className="actions">
        <button className="action">선물 등록하기</button>
        <Link className="action plain" href={to.activity}>내 활동으로</Link>
      </footer>

      {pending && <ConfirmDialog screen="11" onCancel={() => setPending(null)} onConfirm={confirm} />}
    </form>
  );
}

export default function GiftPage() {
  return <ActivityRoom>{context => <GiftForm {...context} />}</ActivityRoom>;
}
