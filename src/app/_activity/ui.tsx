"use client";

import { useEffect, useRef, type ReactNode, type TextareaHTMLAttributes } from "react";
import { ROLE_LABEL, type SantaRole } from "./data";
import "./activity.css";

export function RoleBadge({ role }: { role: SantaRole }) {
  return <span className="role-badge">{ROLE_LABEL[role]}</span>;
}

type TextAreaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; name: string; hint?: string; error?: string };

/** 팀 공통 Field(한 줄 입력)와 같은 모양의 여러 줄 입력 */
export function TextArea({ label, name, hint, error, ...props }: TextAreaProps) {
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <textarea id={name} name={name} required aria-invalid={!!error}
        aria-describedby={error || hint ? name + "-message" : undefined} {...props} />
      {(error || hint) && (
        <small id={name + "-message"} className={error ? "error" : undefined} role={error ? "alert" : undefined}>
          {error || hint}
        </small>
      )}
    </div>
  );
}

type ConfirmProps = {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

/** 08·09·11·12 공통 확인창. 닫거나 '다시 확인하기'를 누르면 입력을 그대로 둔다. */
export function ConfirmDialog({ open, title, children, confirmLabel, busy, onCancel, onConfirm }: ConfirmProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog ref={ref} className="confirm" onCancel={e => { e.preventDefault(); if (!busy) onCancel(); }} aria-labelledby="confirm-title">
      <h2 id="confirm-title">{title}</h2>
      <div className="confirm-body">{children}</div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="action secondary" onClick={onCancel} disabled={busy}>다시 확인하기</button>
        <button type="button" className="action" onClick={onConfirm} disabled={busy}>{busy ? "보내는 중…" : confirmLabel}</button>
      </div>
    </dialog>
  );
}
