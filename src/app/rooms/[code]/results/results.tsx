"use client";

import Image from "next/image";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { GiftBox } from "@/components/gift-box";
import { ActionLink, Actions, Bar, Button, Card, Flow } from "@/components/ui";
import { GameError, gameRequest } from "@/lib/game";
import giftStyles from "@/app/preview/results/results.module.css";
import type { Answer, Gift } from "./result";
import styles from "./answer.module.css";

type Props = {
  roomId: string;
  preview?: { sample: Gift; confirm: (guess: Gift["guess"]) => Promise<Answer> };
};

const role = { good: "착한 산타", anti: "안티산타" };
const previewKey = "preview:confirmed:SOLO24";

function previewGift(sample: Gift): Gift {
  const saved = sessionStorage.getItem("preview:guess:SOLO24");
  if (!saved) return sample;
  const { guessedSantaId, guessedRole } = JSON.parse(saved);
  return { ...sample, guess: { nickname: guessedSantaId, role: guessedRole } };
}

function Score({ label, value, correct }: { label: string; value: string; correct: boolean }) {
  return (
    <div>
      <dt>내 예상 · {label}</dt>
      <dd>
        {correct && <Image src="/activity/correct.svg" width={18} height={18} alt="" />}
        <span>{value}</span>
        <span>{correct ? "정답" : "오답"}</span>
      </dd>
    </div>
  );
}

function AnswerView({ answer }: { answer: Answer }) {
  const { actualSanta, gift, guess } = answer;
  return (
    <div className={`content ${styles.answer}`} aria-live="polite">
      <div className={styles.art}>
        <Image src="/activity/result-santa.png" width={340} height={227} alt="" unoptimized />
      </div>
      <div className="text-center">
        <h1>내 산타는 {actualSanta.nickname}님, {role[actualSanta.role]}예요.</h1>
        <h2 className={styles.message}>{answer.message}</h2>
      </div>
      <Card as="dl" className={styles.score}>
        <Score label="산타" value={guess.nickname} correct={answer.identityCorrect} />
        <Score label="역할" value={role[guess.role]} correct={answer.roleCorrect} />
      </Card>
      <section>
        <h2 className={styles.label}>{actualSanta.nickname}님이 고른 이유</h2>
        <Card>
          <strong>{gift.name}</strong>
          <p className={styles.reason}>{gift.reason}</p>
        </Card>
      </section>
    </div>
  );
}

export function Results({ roomId, preview }: Props) {
  const path = "/api/rooms/" + roomId + "/results";
  const [result, setResult] = useState<Gift | Answer>();
  const [error, setError] = useState<GameError>();
  const [pending, setPending] = useState(false);
  const request = useRef<AbortController | null>(null);

  // Next.js may keep the page mounted while hidden. Recheck the session on return.
  useLayoutEffect(() => () => {
    request.current?.abort();
    setResult(undefined);
    setError(undefined);
    setPending(false);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    async function load() {
      try {
        let data: Gift | Answer;
        if (preview) {
          const gift = previewGift(preview.sample);
          data = sessionStorage.getItem(previewKey) ? await preview.confirm(gift.guess) : gift;
        } else {
          data = await gameRequest<Gift | Answer>(path, "GET", undefined, signal);
        }
        if (!signal.aborted) setResult(data);
      } catch (cause) {
        if (!signal.aborted) setError(cause instanceof GameError ? cause : new GameError("network", "선물을 불러오지 못했어요."));
      }
    }
    void load();
    return () => controller.abort();
  }, [path, preview]);

  async function confirm() {
    const signal = request.current?.signal;
    if (!signal || signal.aborted || pending || result?.stage !== "gift") return;
    setPending(true);
    setError(undefined);
    try {
      const answer = preview
        ? await preview.confirm(result.guess)
        : await gameRequest<Answer>(path + "/confirm", "POST", {}, signal);
      if (signal.aborted) return;
      if (preview) sessionStorage.setItem(previewKey, "1");
      setResult(answer);
      window.scrollTo(0, 0);
    } catch (cause) {
      if (!signal.aborted) setError(cause instanceof GameError ? cause : new GameError("network", "산타를 확인하지 못했어요."));
    } finally {
      if (!signal.aborted) setPending(false);
    }
  }

  return (
    <Flow variant="activity">
      <div className={giftStyles.header}>
        <Bar title={result?.stage === "answer" ? "산타 공개" : "선물 공개"} variant="activity" />
      </div>
      {result?.stage === "gift" && (
        <div className={`content ${giftStyles.gift}`}>
          <GiftBox />
          <div>
            <h1>내게 온 선물은<br />{result.gift.name}!</h1>
            <p>내 예상은 {result.guess.nickname}님, {role[result.guess.role]}. 과연 맞혔을까요?</p>
          </div>
        </div>
      )}
      {result?.stage === "answer" && <AnswerView answer={result} />}
      {!result && !error && <p className="content" role="status">선물을 확인하고 있어요…</p>}
      <Actions>
        {error && <p role="alert">{error.code === "wrong_phase" ? "아직 방장이 선물을 공개하지 않았어요." : error.message}</p>}
        {result?.stage === "gift" && (
          <Button disabled={pending} onClick={confirm}>{pending ? "확인 중…" : "산타 확인"}</Button>
        )}
        {result?.stage === "answer" && <ActionLink href="/">처음으로</ActionLink>}
        {error?.code === "wrong_phase" && <ActionLink href={`/rooms/${roomId}/waiting`}>공개 대기실로</ActionLink>}
        {error && !result && <Button variant="plain" onClick={() => location.reload()}>다시 확인하기</Button>}
      </Actions>
    </Flow>
  );
}
