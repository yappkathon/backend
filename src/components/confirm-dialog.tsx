"use client";

import { useLayoutEffect, useId, useRef, useState } from "react";
import { ActionRow, Button } from "./ui";

const messages = {
  "08": ["질문 보내기", "질문 세 개를 보내면 수정할 수 없어요. 말투를 한 번 더 확인해 주세요."],
  "09": ["답변 보내기", "답변을 보내면 수정할 수 없어요. 내 산타가 읽고 AI 추천에도 사용해요."],
  "11": ["선물 등록하기", "등록하면 선물 이름과 이유를 바꿀 수 없어요."],
  "12": ["추리 제출하기", "제출하면 예상한 친구와 역할을 바꿀 수 없어요."],
};

type ConfirmDialogProps = {
  screen: keyof typeof messages;
  onCancel: () => void;
  // Close on success. Return an error message only if the write is safe to retry.
  onConfirm: () => Promise<void | string>;
};

export function ConfirmDialog({ screen, onCancel, onConfirm }: ConfirmDialogProps) {
  const [label, description] = messages[screen];
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [unknown, setUnknown] = useState(false);

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  async function confirm() {
    if (pending || unknown) return;
    setError("");
    setPending(true);
    try {
      const retryMessage = await onConfirm();
      if (retryMessage) {
        setError(retryMessage);
        setPending(false);
      }
    } catch {
      setUnknown(true);
      setPending(false);
      setError("저장 여부를 알 수 없어요. 새로고침해서 확인해 주세요.");
    }
  }

  return (
    <dialog
      ref={dialog}
      className="confirm-dialog"
      aria-labelledby={id}
      aria-describedby={id + "-description"}
      onCancel={event => {
        event.preventDefault();
        if (!pending && !unknown) onCancel();
      }}
    >
      <h2 id={id}>{label}</h2>
      <p id={id + "-description"}>{description}</p>
      {error && <p role="alert" className="error">{error}</p>}
      {unknown ? (
        <Button onClick={() => location.reload()}>새로고침</Button>
      ) : (
        <ActionRow>
          <Button variant="secondary" disabled={pending} onClick={onCancel}>다시 확인하기</Button>
          <Button loading={pending} onClick={confirm}>{label}</Button>
        </ActionRow>
      )}
    </dialog>
  );
}
