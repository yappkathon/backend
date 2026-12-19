"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, use, useState } from "react";
import { browser } from "react-dom";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ActionLink, Actions, Bar, Button, Card, Flow } from "@/components/ui";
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

function GuessForm({ preview, activity, waiting }: { preview: GuessPreview; activity: string; waiting: string }) {
  const router = useRouter();
  const [guessedSantaId, setSanta] = useState("");
  const [guessedRole, setRole] = useState("");
  const [confirming, setConfirming] = useState(false);
  const ready = !!guessedSantaId && !!guessedRole;

  async function confirm() {
    const result = saveGuess(sessionStorage, preview, { guessedSantaId, guessedRole });
    if (result === "bad_request") return "친구와 역할을 다시 선택해 주세요.";
    if (result === "gift_required") return "선물을 먼저 등록해 주세요.";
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
          <h1 className={styles.heading}>{preview.questions ? "이 질문을 보낸 산타는 누구일까요?" : "내 산타는 누구일까요?"}</h1>
          <p>{preview.questions && "말투와 질문 내용을 다시 읽어 보세요. "}한 번 제출하면 바꿀 수 없어요.</p>
        </div>
        <Card className={styles.questions}>
          <h2>받은 질문</h2>
          {preview.questions
            ? preview.questions.map((question, i) => <p key={i}>{question}</p>)
            : <p>아직 질문이 도착하지 않았어요. 기다리거나 지금 예상해도 돼요.</p>}
        </Card>
        <Choices name="guessedSantaId" legend="내 산타는" selected={guessedSantaId} onSelect={setSanta}
          options={preview.friends.map(({ id, nickname }) => ({ id, label: nickname }))} />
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

// These links preview the 07/13 transitions until their screens are available.
function Destination({ title, message, href, action }: DestinationProps) {
  return (
    <Flow variant="activity">
      <Bar title={title} />
      <div className="content">
        <div>
          <h1>{message}</h1>
          <p>추리 미리보기에서는 여기까지 확인할 수 있어요.</p>
        </div>
      </div>
      <Actions><ActionLink href={href}>{action}</ActionLink></Actions>
    </Flow>
  );
}

function GuessRoute() {
  use(browser("이 탭의 추리 제출 여부를 확인해요."));
  const { code } = useParams<{ code: string }>();
  const target = useSearchParams().get("preview");
  const preview = guessPreview(code);
  if (!preview) {
    return <Destination title="내 산타 추리" message="이 방은 미리보기를 지원하지 않아요"
      href="/rooms/GUESS4/guess" action="예시 방에서 추리하기" />;
  }
  if (!preview.giftRegistered) {
    return <Destination title="내 활동" message="선물을 먼저 등록해 주세요" href="/" action="처음으로" />;
  }

  const guess = "/rooms/" + code + "/guess";
  const activity = guess + "?preview=activity";
  const waiting = guess + "?preview=waiting";
  let submitted: boolean;
  try {
    submitted = sessionStorage.getItem(preview.key) !== null;
  } catch {
    return <Destination title="내 산타 추리" message="브라우저 저장소를 허용해 주세요" href="/" action="처음으로" />;
  }

  if (target === "activity") {
    return <Destination title="내 활동" message={submitted ? "추리를 제출했어요" : "내 산타를 추리해 보세요"}
      href={submitted ? waiting : guess} action={submitted ? "공개 대기실" : "내 산타 추리하기"} />;
  }
  if (submitted) {
    return <Destination title="공개 대기실" message="추리를 제출했어요" href={activity} action="내 활동으로" />;
  }
  return <GuessForm key={code} preview={preview} activity={activity} waiting={waiting} />;
}

export default function GuessPage() {
  return (
    <Suspense fallback={<p className="content" role="status">추리 제출 여부를 확인하고 있어요…</p>}>
      <GuessRoute />
    </Suspense>
  );
}
