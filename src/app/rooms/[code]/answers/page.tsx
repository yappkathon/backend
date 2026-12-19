"use client";

// PRD 09 익명 답변 작성 (#20). 받은 질문 원문마다 답하고 한 번에 보낸다.
// 보낸 사람의 이름·역할은 보여 주지 않는다 (D2). 보낸 뒤에는 받은 질문 원문만 다시 볼 수 있다.
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { PreviewRoom, type Preview } from "@/app/_preview/room";
import { Bar } from "@/app/_preview/ui";
import { paths, readGift, readGuessSubmitted, readIncoming, sendAnswers, TEXT_LIMIT } from "@/app/_activity/data";
import { ConfirmDialog, TextArea } from "@/app/_activity/ui";

function Answers({ code }: Preview) {
  const [incoming, setIncoming] = useState(() => readIncoming(code));
  // GAME_RULES 12: 추리는 받은 질문이 없어도 가능하지만, 내 선물을 먼저 등록해야 한다.
  const [canGuess] = useState(() => readGift(code) !== null && !readGuessSubmitted(code));
  const [pending, setPending] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<string[]>([]);
  const to = paths(code);
  const questions = incoming.questions;

  if (!questions || incoming.answered) {
    return (
      <div className="flow activity">
        <Bar title="받은 질문" back={to.activity} />
        <div className="content">
          <div>
            <h1>{!questions ? "아직 내게 온 질문이 없어요" : "받은 질문에 답했어요"}</h1>
            <p>{questions
              ? "답변은 질문을 보낸 산타만 읽어요. 질문의 말투를 떠올리며 내 산타를 추리해 보세요."
              : canGuess
                ? "질문을 기다리지 않고 지금 추리해도 돼요. 질문이 늦게 오면 공개 전까지 여기에서 답할 수 있어요."
                : "내 산타가 질문을 보내면 여기에서 답할 수 있어요. 질문이 오지 않아도 내 선물을 등록하면 추리할 수 있어요."}</p>
          </div>
          {questions && (
            <ol className="qa-list">
              {questions.map((q, i) => <li key={i}><small>질문 {i + 1} · 답변 완료</small>{q}</li>)}
            </ol>
          )}
        </div>
        <footer className="actions">
          {canGuess && <Link className="action" href={to.guess}>내 산타 추리하기</Link>}
          <Link className={canGuess ? "action plain" : "action"} href={to.activity}>내 활동으로</Link>
        </footer>
      </div>
    );
  }

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const answers = (questions ?? []).map((_, i) => String(form.get("a" + i)).trim());
    const errors = answers.map(a => (a ? "" : "답변을 적어 주세요."));
    setFieldErrors(errors);
    setError("");
    if (errors.some(Boolean)) return;
    setPending(answers);
  }

  async function confirm() {
    if (!pending) return;
    setBusy(true);
    try {
      await sendAnswers(code, pending);
      setIncoming({ ...incoming, answered: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "보내지 못했어요. 다시 시도해 주세요.");
    } finally {
      setBusy(false);
      setPending(null);
    }
  }

  return (
    <form className="flow activity" onSubmit={review}>
      <Bar title="받은 질문" back={to.activity} />
      <div className="content">
        <div>
          <h1>내 산타가 보낸 질문이에요</h1>
          <p>누가 보냈는지는 비밀! 말투를 잘 기억해 두면 추리에 도움이 돼요.</p>
        </div>
        <p className="notice">답변은 <strong>질문을 보낸 산타만</strong> 읽어요. 산타가 선물을 고를 때 <strong>AI 추천</strong>에도 쓰여요.</p>
        <div className="grid gap-6 qa">
          {questions.map((q, i) => (
            <TextArea key={i} name={"a" + i} label={q} placeholder="답변을 적어 주세요" rows={2}
              maxLength={TEXT_LIMIT.answer} error={fieldErrors[i]} />
          ))}
        </div>
        {error && <p className="notice error" role="alert"><strong>보내지 못했어요</strong><br />{error} 입력한 답변은 그대로 남아 있어요.</p>}
      </div>
      <footer className="actions">
        <button className="action" disabled={busy}>답변 3개 보내기</button>
        <Link className="action plain" href={to.activity}>내 활동으로</Link>
      </footer>

      <ConfirmDialog open={!!pending} title="답변 3개를 보낼까요?" confirmLabel="답변 보내기" busy={busy}
        onCancel={() => setPending(null)} onConfirm={confirm}>
        <p>답변을 보내면 수정할 수 없어요. 내 산타가 읽고 AI 추천에도 사용해요.</p>
      </ConfirmDialog>
    </form>
  );
}

export default function AnswersPage() {
  return <PreviewRoom>{preview => <Answers {...preview} />}</PreviewRoom>;
}
