"use client";

// PRD 09 익명 답변 작성 (#20). 받은 질문 원문마다 답하고 한 번에 보낸다.
// 보낸 사람의 이름·역할은 보여 주지 않는다 (D2). 보낸 뒤에는 받은 질문 원문만 다시 볼 수 있다.
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Bar, Field } from "@/components/ui";
import { paths, sendAnswers, SubmissionUnknown, TEXT_LIMIT } from "@/app/_activity/data";
import { ActivityRoom, type ActivityContext } from "@/app/_activity/room";
import "@/app/_activity/activity.css";

function Answers({ code, live, incoming: initial, reload }: ActivityContext) {
  const [incoming, setIncoming] = useState(initial);
  const [pending, setPending] = useState<string[] | null>(null);
  const [fieldErrors, setFieldErrors] = useState<string[]>([]);
  const to = paths(code);
  const questions = incoming.questions;

  if (!questions || incoming.answered) {
    return (
      <div className="flow activity" data-variant="activity">
        <Bar variant="activity" title="받은 질문" back={to.activity} />
        <div className="content">
          <div>
            <h1>{!questions ? "아직 내게 온 질문이 없어요" : "받은 질문에 답했어요"}</h1>
            {/* #21 결정(A안): 규칙상 질문 없이도 추리할 수 있지만(GAME_RULES 12), 말투 단서를 받도록 기다림을 유도한다. */}
            <p>{questions
              ? "답변은 질문을 보낸 산타만 읽어요. 질문의 말투를 떠올리며 내 산타를 추리해 보세요."
              : "내 산타가 질문을 보내면 여기에서 답할 수 있어요. 질문의 말투가 내 산타를 맞히는 단서가 되니 조금만 기다려 주세요."}</p>
          </div>
          {questions && (
            <ol className="qa-list">
              {questions.map((q, i) => <li key={i}><small>질문 {i + 1} · 답변 완료</small>{q}</li>)}
            </ol>
          )}
        </div>
        <footer className="actions">
          <Link className="action" href={to.activity}>내 활동으로</Link>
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
    if (errors.some(Boolean)) return;
    setPending(answers);
  }

  async function confirm() {
    if (!pending) return;
    try {
      await sendAnswers(code, pending);
    } catch (err) {
      if (err instanceof SubmissionUnknown) throw err;
      return err instanceof Error ? err.message : "보내지 못했어요. 다시 시도해 주세요.";
    }
    setIncoming({ ...incoming, answered: true });
    setPending(null);
    if (live) reload();
  }

  return (
    <form className="flow activity" data-variant="activity" onSubmit={review}>
      <Bar variant="activity" title="받은 질문" back={to.activity} />
      <div className="content">
        <div>
          <h1>내 산타가 보낸 질문이에요</h1>
          <p>누가 보냈는지는 비밀! 말투를 잘 기억해 두면 추리에 도움이 돼요.</p>
        </div>
        <p className="notice">답변은 <strong>질문을 보낸 산타만</strong> 읽어요. 산타가 선물을 고를 때 <strong>AI 추천</strong>에도 쓰여요.</p>
        <div className="grid gap-6 qa">
          {questions.map((q, i) => (
            <Field multiline key={i} name={"a" + i} label={q} placeholder="답변을 적어 주세요"
              maxLength={TEXT_LIMIT.answer} error={fieldErrors[i]} />
          ))}
        </div>
      </div>
      <footer className="actions">
        <button className="action">답변 3개 보내기</button>
        <Link className="action plain" href={to.activity}>내 활동으로</Link>
      </footer>

      {pending && <ConfirmDialog screen="09" onCancel={() => setPending(null)} onConfirm={confirm} />}
    </form>
  );
}

export default function AnswersPage() {
  return <ActivityRoom>{context => <Answers {...context} />}</ActivityRoom>;
}
