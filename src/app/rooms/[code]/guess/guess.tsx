"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { use, useEffect, useLayoutEffect, useState } from "react";
import { browser } from "react-dom";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ActionLink, Actions, Bar, Button, Card, Flow } from "@/components/ui";
import { paths, readGift, readIncoming } from "@/app/_activity/data";
import { GameError, gameRequest, type MeState, type RoomState } from "@/lib/game";
import { guessPreview, saveGuess, type GuessPreview } from "./preview";
import styles from "./guess.module.css";

const roles = [
  { id: "good", label: "착한 산타" },
  { id: "anti", label: "안티산타" },
];

type ChoiceProps = {
  name: string;
  legend: string;
  options: { id: string; label: string }[];
  selected: string;
  onSelect: (id: string) => void;
};

function Choices({ name, legend, options, selected, onSelect }: ChoiceProps) {
  return (
    <fieldset className={styles.choices}>
      <legend>{legend}</legend>
      <div>
        {options.map(({ id, label }) => (
          <label key={id}>
            <input type="radio" name={name} value={id} checked={selected === id}
              onChange={() => onSelect(id)} required />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type Selection = { guessedSantaId: string; guessedRole: string };
type GuessProps = Pick<GuessPreview, "friends" | "questions"> & {
  activity: string;
  waiting: string;
  submit: (selection: Selection) => Promise<void | string>;
};

function GuessForm({ friends, questions, activity, waiting, submit }: GuessProps) {
  const router = useRouter();
  const [guessedSantaId, setSanta] = useState("");
  const [guessedRole, setRole] = useState("");
  const [confirming, setConfirming] = useState(false);
  const ready = !!guessedSantaId && !!guessedRole;

  async function confirm() {
    const retry = await submit({ guessedSantaId, guessedRole });
    if (retry) return retry;
    router.replace(waiting);
  }

  return (
    <Flow variant="activity" onSubmit={event => {
      event.preventDefault();
      if (ready) setConfirming(true);
    }}>
      <Bar title="내 산타 추리" back={activity} variant="activity" />
      <div className="content">
        <div>
          <h1 className={styles.heading}>{questions ? "이 질문을 보낸 산타는 누구일까요?" : "내 산타는 누구일까요?"}</h1>
          <p>{questions && "말투와 질문 내용을 다시 읽어 보세요. "}한 번 제출하면 바꿀 수 없어요.</p>
        </div>
        <Card className={styles.questions}>
          <h2>받은 질문</h2>
          {questions
            ? questions.map((question, i) => <p key={i}>{question}</p>)
            : <p>아직 질문이 도착하지 않았어요. 기다리거나 지금 예상해도 돼요.</p>}
        </Card>
        <Choices name="guessedSantaId" legend="내 산타는" selected={guessedSantaId} onSelect={setSanta}
          options={friends.map(({ id, nickname }) => ({ id, label: nickname }))} />
        <Choices name="guessedRole" legend="그 친구의 역할은" selected={guessedRole} onSelect={setRole} options={roles} />
      </div>
      <Actions>
        {!ready && <p>친구 한 명과 역할 하나를 선택해 주세요.</p>}
        <Button type="submit" disabled={!ready}>예상 제출하기</Button>
        <ActionLink variant="plain" href={activity}>나중에 맞히기</ActionLink>
      </Actions>
      {confirming && <ConfirmDialog screen="12" onConfirm={confirm} onCancel={() => setConfirming(false)} />}
    </Flow>
  );
}

type DestinationProps = { title: string; message: string; href: string; action: string };

function Destination({ title, message, href, action }: DestinationProps) {
  return (
    <Flow variant="activity">
      <Bar title={title} />
      <div className="content">
        <div>
          <h1>{message}</h1>
        </div>
      </div>
      <Actions><ActionLink href={href}>{action}</ActionLink></Actions>
    </Flow>
  );
}

async function submitGuess(endpoint: string, selection: Selection) {
  try {
    await gameRequest(endpoint + "/guesses", "POST", selection);
  } catch (error) {
    if (!(error instanceof GameError)) throw error;
    if (["network", "internal", "already_submitted", "wrong_phase"].includes(error.code)) {
      // D4: a lost response may hide a committed write. Failed reads deliberately
      // propagate to ConfirmDialog, which only permits a reload in that case.
      const me = await gameRequest<MeState>(endpoint + "/me");
      if (me.guessSubmitted) return;
    }
    return error.message;
  }
}

function LiveGuess({ roomId }: { roomId: string }) {
  const [data, setData] = useState<{ room: RoomState; me: MeState }>();
  const [error, setError] = useState("");
  const endpoint = "/api/rooms/" + roomId;
  const to = paths(roomId);

  // Recheck the cookie and submission state when Next restores this route.
  useLayoutEffect(() => () => {
    setData(undefined);
    setError("");
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([
      gameRequest<RoomState>(endpoint, "GET", undefined, signal),
      gameRequest<MeState>(endpoint + "/me", "GET", undefined, signal),
    ]).then(([room, me]) => {
      if (!signal.aborted) setData({ room, me });
    }).catch(cause => {
      if (!signal.aborted) setError(cause instanceof GameError ? cause.message : "방을 확인하지 못했어요.");
    });
    return () => controller.abort();
  }, [endpoint]);

  if (error) return <Destination title="내 산타 추리" message={error} href="/" action="처음으로" />;
  if (!data) return <p className="content" role="status">추리 제출 여부를 확인하고 있어요…</p>;
  const { room, me } = data;
  if (room.status === "waiting") {
    return <Destination title="내 산타 추리" message="아직 추첨 전이에요" href={"/rooms/" + roomId} action="대기실로" />;
  }
  if (room.status === "revealed") {
    return <Destination title="내 산타 추리" message="선물이 공개됐어요" href={"/rooms/" + roomId + "/results"} action="내 선물 보기" />;
  }
  if (me.guessSubmitted) {
    return <Destination title="내 산타 추리" message="추리를 제출했어요" href={to.waiting} action="공개 대기실" />;
  }
  if (!me.giftRegistered) {
    return <Destination title="내 산타 추리" message="선물을 먼저 등록해 주세요" href={to.gift} action="선물 등록하기" />;
  }
  return <GuessForm friends={room.participants.filter(friend => friend.id !== room.me.id)}
    questions={me.incoming?.questions ?? null} activity={to.activity} waiting={to.waiting}
    submit={selection => submitGuess(endpoint, selection)} />;
}

function PreviewGuess() {
  use(browser("이 탭의 추리 제출 여부를 확인해요."));
  const { code } = useParams<{ code: string }>();
  const target = useSearchParams().get("preview");
  const solo = code === "SOLO24";
  const to = paths(code);
  let preview: GuessPreview | null;
  let submitted: boolean;
  try {
    preview = solo ? {
      code, key: "preview:guess:" + code, giftRegistered: !!readGift(code),
      friends: ["수현", "도윤", "하린"].map(nickname => ({ id: nickname, nickname })),
      questions: readIncoming(code).questions,
    } : guessPreview(code);
    submitted = !!preview && sessionStorage.getItem(preview.key) !== null;
  } catch {
    return <Destination title="내 산타 추리" message="브라우저 저장소를 허용해 주세요" href="/" action="처음으로" />;
  }
  if (!preview) {
    return <Destination title="내 산타 추리" message="이 방은 미리보기를 지원하지 않아요"
      href="/rooms/GUESS4/guess" action="예시 방에서 추리하기" />;
  }
  if (!preview.giftRegistered) {
    return <Destination title="내 활동" message="선물을 먼저 등록해 주세요"
      href={solo ? to.gift : "/"} action={solo ? "선물 등록하기" : "처음으로"} />;
  }

  const activity = solo ? to.activity : to.guess + "?preview=activity";
  const waiting = solo ? to.waiting : to.guess + "?preview=waiting";
  if (!solo && target === "activity") {
    return <Destination title="내 활동" message={submitted ? "추리를 제출했어요" : "내 산타를 추리해 보세요"}
      href={submitted ? waiting : to.guess} action={submitted ? "공개 대기실" : "내 산타 추리하기"} />;
  }
  if (submitted) {
    return <Destination title="공개 대기실" message="추리를 제출했어요" href={activity} action="내 활동으로" />;
  }
  return <GuessForm key={code} friends={preview.friends} questions={preview.questions}
    activity={activity} waiting={waiting} submit={async selection => {
      const result = saveGuess(sessionStorage, preview, selection);
      if (result === "bad_request") return "친구와 역할을 다시 선택해 주세요.";
      if (result === "gift_required") return "선물을 먼저 등록해 주세요.";
    }} />;
}

export function Guess({ roomId }: { roomId?: string }) {
  return roomId ? <LiveGuess roomId={roomId} /> : <PreviewGuess />;
}
