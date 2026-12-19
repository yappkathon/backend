"use client";

// PRD 11 선물 등록 (#19). 확인창에서 확정할 때만 저장하고, 저장 후에는 바꿀 수 없다 (D4).
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PreviewRoom, type Preview } from "@/app/_preview/room";
import { Bar, Field } from "@/app/_preview/ui";
import { paths, readGift, readGiftDraft, readOutgoing, registerGift, saveGiftDraft, type Gift } from "@/app/_activity/data";
import { ConfirmDialog, RoleBadge, TextArea } from "@/app/_activity/ui";

function GiftForm({ code }: Preview) {
  const roleParam = useSearchParams().get("role");
  const [outgoing] = useState(() => readOutgoing(code, roleParam));
  const [draft] = useState(() => readGiftDraft(code));
  const [saved, setSaved] = useState(() => readGift(code));
  const [pending, setPending] = useState<Gift | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reasonError, setReasonError] = useState("");
  const to = paths(code);
  const nickname = outgoing.receiver.nickname;

  if (saved) {
    return (
      <div className="flow activity">
        <Bar title="선물 등록" />
        <div className="content">
          <div className="heading">
            <RoleBadge role={outgoing.role} />
            <div>
              <h1>선물을 등록했어요!</h1>
              <p>공개 날 {nickname}님이 이 선물과 이유를 먼저 보게 돼요. 실제 선물은 직접 준비해 주세요.</p>
            </div>
          </div>
          <dl className="notice gift-summary">
            <dt>선물</dt><dd>{saved.name}</dd>
            <dt>고른 이유</dt><dd>{saved.reason}</dd>
          </dl>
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
    setError("");
    // 후보 이름을 그대로 쓴 경우만 추천 선택으로 표시한다. 고쳐 쓰면 직접 입력.
    setPending({ name, reason, fromCandidate: draft?.name === name });
  }

  async function confirm() {
    if (!pending) return;
    setBusy(true);
    try {
      await registerGift(code, pending);
      saveGiftDraft(code, null);
      setSaved(pending);
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장하지 못했어요. 다시 시도해 주세요.");
    } finally {
      setBusy(false);
      setPending(null);
    }
  }

  return (
    <form className="flow activity" onSubmit={review}>
      <Bar title="선물 등록" back={to.recommend} />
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
          <TextArea name="reason" label="고른 이유" maxLength={500} error={reasonError}
            placeholder={outgoing.role === "good" ? "예: 아침에 한 시간만 더 자고 싶다며! 이거면 해 떠도 깜깜해" : "예: 알람 열 개 맞춘다길래, 소리 안 나는 알람을 하나 더 줄게 ㅋㅋ"}
            hint="공개할 때 친구에게 그대로 보여요. AI 추천 이유는 들어가지 않으니 산타의 말투로 적어 주세요." />
        </div>
        {error && <p className="notice error" role="alert"><strong>저장하지 못했어요</strong><br />{error} 입력한 내용은 그대로 남아 있어요.</p>}
        <p className="notice">공개 날에는 <strong>선물 이름과 이유</strong>가 먼저 보이고, 산타가 누구인지는 친구가 ‘산타 확인’을 누른 뒤에 공개돼요.</p>
      </div>
      <footer className="actions">
        <button className="action" disabled={busy}>선물 등록하기</button>
        <Link className="action plain" href={to.activity}>내 활동으로</Link>
      </footer>

      <ConfirmDialog open={!!pending} title="이 선물로 등록할까요?" confirmLabel="선물 등록하기" busy={busy}
        onCancel={() => setPending(null)} onConfirm={confirm}>
        <p><strong>{pending?.name}</strong></p>
        <p>등록하면 선물 이름과 이유를 바꿀 수 없어요.</p>
      </ConfirmDialog>
    </form>
  );
}

export default function GiftPage() {
  return <PreviewRoom>{preview => <GiftForm {...preview} />}</PreviewRoom>;
}
