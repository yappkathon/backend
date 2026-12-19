"use client";

// PRD 08 익명 질문 작성 (#20). 기본 질문 세 개를 고쳐 쓰고 한 번에 보낸다. 보낸 뒤에는 원문만 보여 준다 (D4).
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PreviewRoom, type Preview } from "@/app/_preview/room";
import { Bar } from "@/app/_preview/ui";
import { DEFAULT_QUESTIONS, paths, readOutgoing, sendQuestions, TEXT_LIMIT } from "@/app/_activity/data";
import { ConfirmDialog, RoleBadge, TextArea } from "@/app/_activity/ui";

function Questions({ code }: Preview) {
  const roleParam = useSearchParams().get("role");
  const [outgoing, setOutgoing] = useState(() => readOutgoing(code, roleParam));
  const [pending, setPending] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<string[]>([]);
  const to = paths(code);
  const { nickname } = outgoing.receiver;

  if (outgoing.questions) {
    return (
      <div className="flow activity">
        <Bar title="익명 질문" back={to.activity} />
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
    setError("");
    if (errors.some(Boolean)) return;
    setPending(questions);
  }

  async function confirm() {
    if (!pending) return;
    setBusy(true);
    try {
      await sendQuestions(code, pending);
      setOutgoing({ ...outgoing, questions: pending });
    } catch (err) {
      setError(err instanceof Error ? err.message : "보내지 못했어요. 다시 시도해 주세요.");
    } finally {
      setBusy(false);
      setPending(null);
    }
  }

  return (
    <form className="flow activity" onSubmit={review}>
      <Bar title="익명 질문" back={to.activity} />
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
            <TextArea key={i} name={"q" + i} label={`질문 ${i + 1}`} defaultValue={q} rows={2}
              maxLength={TEXT_LIMIT.question} error={fieldErrors[i]} />
          ))}
        </div>
        {error && <p className="notice error" role="alert"><strong>보내지 못했어요</strong><br />{error} 입력한 질문은 그대로 남아 있어요.</p>}
      </div>
      <footer className="actions">
        <button className="action" disabled={busy}>질문 3개 보내기</button>
        <Link className="action plain" href={to.activity}>내 활동으로</Link>
      </footer>

      <ConfirmDialog open={!!pending} title="질문 3개를 보낼까요?" confirmLabel="질문 보내기" busy={busy}
        onCancel={() => setPending(null)} onConfirm={confirm}>
        <p>질문 세 개를 보내면 수정할 수 없어요. 말투를 한 번 더 확인해 주세요.</p>
      </ConfirmDialog>
    </form>
  );
}

export default function QuestionsPage() {
  return <PreviewRoom>{preview => <Questions {...preview} />}</PreviewRoom>;
}
