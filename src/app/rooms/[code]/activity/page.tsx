"use client";

// PRD 07 내 활동 (#18). 보낸 질문(내가 산타)과 받은 질문(내 산타)을 서로 독립적으로 보여 주는 중심 화면.
// 앞 단계를 다음 단계의 조건으로 쓰지 않는다: 답변이 오지 않아도 선물을 등록할 수 있다 (DESIGN 4절).
import Link from "next/link";
import { LottieIllustration } from "@/components/lottie-illustration";
import { ActionLink, ActionRow, Bar } from "@/components/ui";
import { paths, previewAnswerArrival, saveGiftDraft, ROLE_LABEL } from "@/app/_activity/data";
import { ActivityRoom, type ActivityContext } from "@/app/_activity/room";
import { RoleBadge } from "@/app/_activity/ui";

const STEPS = ["질문", "답변", "선물", "추리", "공개"];

function Activity({ code, live, outgoing, incoming, giftRegistered: gift, guessSubmitted: guessed, reload }: ActivityContext) {
  const to = paths(code);
  const { nickname } = outgoing.receiver;

  const sent = !!outgoing.questions;
  const answered = !!outgoing.answers;
  const done = [sent, answered, gift, guessed, false];
  // 문답을 건너뛰고 선물을 등록한 경우에도 추리·공개 단계가 우선한다.
  const currentStep = guessed ? 5 : gift ? 4 : answered ? 3 : sent ? 2 : 1;

  // 내가 산타인 친구: 미전송 · 답변 대기 · 답변 도착 · 선물 등록
  const give =
    gift ? { status: "선물을 등록했어요", badge: "선물 등록", hot: false }
    : answered ? { status: "답변이 도착했어요!", badge: "답변 도착", hot: true }
    : sent ? { status: "보낸 질문 3개 · 답변 대기 중", badge: "답변 대기", hot: false }
    : { status: "아직 질문을 보내지 않았어요", badge: "질문 전", hot: false };

  // 나의 비밀 산타: 질문 없음 · 답변 전 · 답변 완료. 발신자 정보는 표시하지 않는다.
  const get =
    !incoming.questions ? { status: "아직 내게 온 질문이 없어요.", badge: null, hot: false }
    : incoming.answered ? { status: "받은 질문 3개 · 답변 완료", badge: "답변 완료", hot: false }
    : { status: "받은 질문 3개 · 답변 전", badge: "새 질문", hot: true };

  // V3 · 질문을 보낸 뒤에는 답변 대기 중에도 원문만 열 수 있다.
  const next =
    guessed ? { label: "공개 대기실", href: to.waiting }
    : gift ? { label: "내 산타 추리하기", href: to.guess }
    : answered ? { label: "추천 보기", href: to.recommend }
    : sent ? { label: "보낸 질문 다시 보기", href: to.questions }
    : { label: "질문 보내기", href: to.questions };
  const received = incoming.questions && {
    label: incoming.answered ? "받은 질문 다시 보기" : "받은 질문에 답하기",
    href: to.answers,
  };
  const prioritizeAnswer = sent && !answered && !gift && !incoming.answered;
  const actions = received ? (prioritizeAnswer ? [next, received] : [received, next]) : [next];

  return (
    <div className="flow activity" data-variant="activity">
      <div className="journey">
        <Bar variant="activity" title="내 활동" />
        <LottieIllustration
          src="/lottie/santa-journey.json"
          marker={`step${currentStep}`}
          className="journey-art"
        />
        <ol className="steps" aria-label="진행 단계">
          {STEPS.map((step, i) => (
            <li key={step} aria-current={currentStep === i + 1 ? "step" : undefined}>
              <span aria-hidden="true">{i + 1}</span>
              {step}{done[i] && <span className="sr-only"> 완료</span>}
            </li>
          ))}
        </ol>
      </div>
      <div className="content">
        <section className="role-banner">
          <RoleBadge role={outgoing.role} />
          <h1>나는 {nickname}님의 {ROLE_LABEL[outgoing.role]}</h1>
          <p>
            {outgoing.role === "good" ? "친구가 정말 원하는 선물을 찾아 주세요." : "친구에게 딱 맞게 쓸모없는 선물을 골라 주세요."}
            {" "}내 산타가 누구인지는 공개 날까지 비밀이에요.
          </p>
        </section>

        <section className="grid gap-3" aria-labelledby="give-title">
          <h2 id="give-title" className="section-title">내가 산타인 친구</h2>
          <div className="activity-card">
            <span className="avatar" aria-hidden="true">{Array.from(nickname)[0]}</span>
            <div><strong>{nickname}</strong><small>{give.status}</small></div>
            <span className={give.hot ? "state hot" : "state"}>{give.badge}</span>
          </div>
        </section>

        <section className="grid gap-3" aria-labelledby="get-title">
          <h2 id="get-title" className="section-title">나의 비밀 산타</h2>
          <div className="activity-card">
            <span className="avatar" aria-hidden="true">?</span>
            <div><strong>비밀 산타</strong><small>{get.status}</small></div>
            {get.badge && <span className={get.hot ? "state hot" : "state"}>{get.badge}</span>}
          </div>
        </section>

        {/* SOLO24 미리보기 전용: 한 기기로 시연할 때 상대의 답변 도착을 흉내 낸다 */}
        {!live && sent && !answered && (
          <button type="button" className="preview-only" onClick={() => { previewAnswerArrival(code); reload(); }}>
            미리보기: {nickname}님 답변 도착시키기
          </button>
        )}
      </div>

      <footer className="actions">
        <ActionRow>
          {actions.map(({ label, href }, index) => (
            <ActionLink key={href} href={href} variant={index === actions.length - 1 ? "primary" : "secondary"}>
              {label}
            </ActionLink>
          ))}
        </ActionRow>
        {!gift && (
          <Link className="action plain" href={to.gift} onClick={() => saveGiftDraft(code, null)}>
            추천 없이 선물 바로 등록하기
          </Link>
        )}
      </footer>
    </div>
  );
}

export default function ActivityPage() {
  return <ActivityRoom poll>{context => <Activity {...context} />}</ActivityRoom>;
}
