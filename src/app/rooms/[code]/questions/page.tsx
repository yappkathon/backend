"use client";

// PRD 08 익명 질문 작성 (#20). 기본 질문 세 개를 고쳐 쓰고 한 번에 보낸다. 보낸 뒤에는 원문만 보여 준다 (D4).
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Bar, Field } from "@/components/ui";
import { DEFAULT_QUESTIONS, paths, sendQuestions, SubmissionUnknown, TEXT_LIMIT } from "@/app/_activity/data";
import { ActivityRoom, type ActivityContext } from "@/app/_activity/room";
import { RoleBadge } from "@/app/_activity/ui";

function Questions({ code, live, outgoing: initial, reload }: ActivityContext) {
  const [outgoing, setOutgoing] = useState(initial);
  const [pending, setPending] = useState<string[] | null>(null);
  const [fieldErrors, setFieldErrors] = useState<string[]>([]);
  const to = paths(code);
  const { nickname } = outgoing.receiver;

  if (outgoing.questions) {
    return (
      <div className="flow activity" data-variant="activity">
        <Bar variant="activity" title="익명 질문" back={to.activity} />
        <div className="content">
          <div className="heading">
            <RoleBadge role={outgoing.role} />
            <div>
              <h1>{nickname}님에게 질문을 보냈어요</h1>
              <p>이름 없이 익명으로 전달했어요. 답변이 오면 내 활동에서 알려 드려요.</p>
            </div>
          </div>
          <ol className="qa-list">
            {outgoing.questions.map((q, i) => <li key={i}><small>질문 {i + 1}</small>{q}</li>)}
          </ol>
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
    const questions = DEFAULT_QUESTIONS.map((_, i) => String(form.get("q" + i)).trim());
    const errors = questions.map(q => (q ? "" : "질문을 적어 주세요."));
    setFieldErrors(errors);
    if (errors.some(Boolean)) return;
    setPending(questions);
  }

  async function confirm() {
    if (!pending) return;
    try {
      await sendQuestions(code, pending);
    } catch (err) {
      if (err instanceof SubmissionUnknown) throw err;
      return err instanceof Error ? err.message : "보내지 못했어요. 다시 시도해 주세요.";
    }
    setOutgoing({ ...outgoing, questions: pending });
    setPending(null);
    if (live) reload(); // 서버에 저장된 원문으로 다시 그린다
  }

  return (
    <form className="flow activity" data-variant="activity" onSubmit={review}>
      <Bar variant="activity" title="익명 질문" back={to.activity} />
      <div className="content">
        <div className="heading">
          <RoleBadge role={outgoing.role} />
          <div>
            <h1>{nickname}님에게 보낼 질문 3개</h1>
            <p>이름 없이 전달돼요. 내 말투가 추리의 단서가 되니 마음대로 고쳐 보세요.</p>
          </div>
        </div>
        <div className="grid gap-6 qa">
          {DEFAULT_QUESTIONS.map((q, i) => (
            <Field multiline key={i} name={"q" + i} label={`질문 ${i + 1}`} defaultValue={q}
              maxLength={TEXT_LIMIT.question} error={fieldErrors[i]} />
          ))}
        </div>
      </div>
      <footer className="actions">
        <button className="action">질문 3개 보내기</button>
        <Link className="action plain" href={to.activity}>내 활동으로</Link>
      </footer>

      {pending && <ConfirmDialog screen="08" onCancel={() => setPending(null)} onConfirm={confirm} />}
    </form>
  );
}

export default function QuestionsPage() {
  return <ActivityRoom>{context => <Questions {...context} />}</ActivityRoom>;
}
