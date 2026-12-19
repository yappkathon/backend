"use client";

// PRD 10 AI 선물 추천 (#23). 후보 선택은 11의 선물 이름만 채우고, 검색 링크는 새 창으로 연다.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PreviewRoom, type Preview } from "@/app/_preview/room";
import { won } from "@/app/_preview/ui";
import { Bar } from "@/components/ui";
import {
  paths, readGift, readOutgoing, RECOMMEND_BUDGET, requestRecommendations, saveGiftDraft,
  type GiftCandidate, type RecommendResult,
} from "@/app/_activity/data";
import { RoleBadge } from "@/app/_activity/ui";

type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "done"; result: RecommendResult };

const price = (c: GiftCandidate) => `약 ${won(c.priceMin)} ~ ${won(c.priceMax)}`;

function Recommend({ code, room }: Preview) {
  const router = useRouter();
  const roleParam = useSearchParams().get("role");
  const [outgoing] = useState(() => readOutgoing(code, roleParam));
  const [gift] = useState(() => readGift(code));
  const to = paths(code);
  const nickname = outgoing.receiver.nickname;
  const cacheKey = `preview:recommend:${code}:${outgoing.role}`;

  // 추천 전에 막는 조건 (API 명세 3절: 답변 세 개 도착 후 ~ 선물 등록 전, 예산은 추천 범위 안)
  const blocked =
    gift ? { title: "이미 선물을 등록했어요", body: "등록한 선물은 바꿀 수 없어요. 이제 내 산타를 추리해 보세요." }
    : (outgoing.answers?.length ?? 0) < 3 ? { title: `${nickname}님의 답변을 기다리고 있어요`, body: "답변 세 개가 도착하면 AI가 선물을 추천해요. 기다리지 않고 바로 직접 입력해도 돼요." }
    : room.budget < RECOMMEND_BUDGET.min || room.budget > RECOMMEND_BUDGET.max
      ? { title: "이 예산은 AI 추천 범위 밖이에요", body: `AI 추천은 1인당 ${won(RECOMMEND_BUDGET.min)}~${won(RECOMMEND_BUDGET.max)}일 때만 할 수 있어요. 선물을 직접 입력해 주세요.` }
    : null;

  const [state, setState] = useState<State>(() => {
    const cached = sessionStorage.getItem(cacheKey);
    return cached ? { kind: "done", result: JSON.parse(cached) } : { kind: "loading" };
  });
  const [picked, setPicked] = useState<number | null>(null);

  const isBlocked = blocked !== null;
  useEffect(() => {
    if (isBlocked || state.kind !== "loading") return;
    const controller = new AbortController();
    requestRecommendations(outgoing, room.budget, controller.signal).then(
      result => {
        sessionStorage.setItem(cacheKey, JSON.stringify(result));
        setState({ kind: "done", result });
      },
      (err: Error) => {
        if (!controller.signal.aborted) setState({ kind: "error", message: err.message });
      },
    );
    return () => controller.abort();
  }, [isBlocked, state.kind, outgoing, room.budget, cacheKey]);

  function retry() {
    setPicked(null);
    setState({ kind: "loading" });
  }

  function writeGift(candidate?: GiftCandidate) {
    saveGiftDraft(code, candidate ? { name: candidate.name } : null);
    router.push(to.gift);
  }

  const candidates = state.kind === "done" ? state.result.candidates : [];
  // 답변을 읽었다는 문구는 AI가 실제로 고른 후보가 있을 때만 쓴다. 예비 후보·대기·실패 상태는 중립 문구.
  const personalized = !isBlocked && state.kind === "done" && state.result.source !== "fallback";
  const roleTitle = outgoing.role === "good" ? `${nickname}님의 바람을 채워 줄 후보예요` : `${nickname}님에게 딱 쓸모없는 후보예요`;
  const title =
    personalized || (!isBlocked && state.kind === "loading") ? roleTitle
    : !isBlocked && state.kind === "done" ? `${nickname}님에게 줄 기본 후보예요`
    : `${nickname}님에게 줄 선물을 골라요`;

  return (
    <div className="flow activity" data-variant="activity">
      <Bar variant="activity" title="AI 선물 추천" back={to.activity} />
      <div className="content">
        <div className="heading">
          <RoleBadge role={outgoing.role} />
          <div>
            <h1>{title}</h1>
            <p>{personalized && `${nickname}님의 답변 세 개를 읽고 골랐어요 · `}1인당 예산 {won(room.budget)}</p>
          </div>
        </div>

        {blocked ? (
          <p className="notice"><strong>{blocked.title}</strong><br />{blocked.body}</p>
        ) : state.kind === "loading" ? (
          <div className="loading" role="status" aria-label={`AI가 ${nickname}님의 답변을 읽고 있어요`}>
            <p className="notice">AI가 {nickname}님의 답변을 읽고 있어요… 최대 20초 걸려요.</p>
            <div /><div /><div />
          </div>
        ) : state.kind === "error" ? (
          <p className="notice error" role="alert"><strong>추천을 받지 못했어요</strong><br />{state.message}</p>
        ) : (
          <>
            {state.result.source === "fallback" && (
              <p className="notice" role="status">AI 추천이 잠시 어려워서 <strong>기본 후보</strong>를 보여 드려요. 다시 추천받거나 직접 입력해도 돼요.</p>
            )}
            {candidates.length < 3 && (
              <p className="notice" role="status">
                {candidates.length === 0 ? "예산에 맞는 후보를 찾지 못했어요." : `예산에 맞는 후보가 ${candidates.length}개뿐이에요.`} 다시 추천받거나 직접 입력해 주세요.
              </p>
            )}
            <fieldset className="candidates">
              <legend className="sr-only">선물 후보</legend>
              {candidates.map((c, i) => (
                // PRD 10: 상품명과 '쇼핑 검색'은 새 창 검색, 선택은 동그라미와 카드 본문으로 분리한다.
                <div className="candidate" key={c.name}>
                  <input id={`pick-${i}`} type="radio" name="pick" value={i} checked={picked === i} onChange={() => setPicked(i)} />
                  <div className="head">
                    <a className="name" href={c.searchUrl} target="_blank" rel="noopener noreferrer">
                      {c.name} <span aria-hidden="true">↗</span><span className="sr-only">, 새 창에서 쇼핑 검색</span>
                    </a>
                    <label className="check" htmlFor={`pick-${i}`}><span className="sr-only">{c.name} 고르기</span></label>
                  </div>
                  <label className="body" htmlFor={`pick-${i}`}>
                    <span className="price">{price(c)}</span>
                    <span className="reason">{c.reason}</span>
                    {c.source === "ai" && c.basedOn
                      ? <span className="quote">근거가 된 답변 “{c.basedOn}”</span>
                      : <span className="basic">기본 후보 · 답변과 관계없이 고른 선물이에요</span>}
                  </label>
                  <a className="search" href={c.searchUrl} target="_blank" rel="noopener noreferrer">
                    쇼핑 검색 ↗<span className="sr-only"> {c.name}, 새 창에서 열기</span>
                  </a>
                </div>
              ))}
            </fieldset>
            {candidates.length > 0 && (
              <p className="price-note">가격은 AI가 어림잡은 범위예요. 실제 가격은 쇼핑몰에서 확인해 주세요.</p>
            )}
          </>
        )}
      </div>

      <footer className="actions">
        {gift ? (
          <Link className="action" href={to.guess}>내 산타 추리하기</Link>
        ) : blocked ? (
          <button className="action" type="button" onClick={() => writeGift()}>직접 입력하기</button>
        ) : state.kind === "error" ? (
          <div className="grid grid-cols-2 gap-2">
            <button className="action secondary" type="button" onClick={() => writeGift()}>직접 입력하기</button>
            <button className="action" type="button" onClick={retry}>다시 추천받기</button>
          </div>
        ) : (
          <>
            <button className="action" type="button" disabled={picked === null || state.kind !== "done"}
              onClick={() => picked !== null && writeGift(candidates[picked])}>
              {state.kind === "loading" ? "추천을 만드는 중…" : picked === null ? "마음에 드는 후보를 골라 주세요" : "이 선물로 정하기"}
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button className="action secondary" type="button" onClick={retry} disabled={state.kind === "loading"}>다시 추천받기</button>
              <button className="action secondary" type="button" onClick={() => writeGift()}>직접 입력하기</button>
            </div>
          </>
        )}
      </footer>
    </div>
  );
}

export default function RecommendPage() {
  return <PreviewRoom>{preview => <Recommend {...preview} />}</PreviewRoom>;
}
