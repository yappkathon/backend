import Image from "next/image";
import Link from "next/link";
import type { InputHTMLAttributes } from "react";
import type { Preview } from "./room";

export function Bar({ title, back }: { title: string; back?: string }) {
  return (
    <header className="bar">
      {back && (
        <Link href={back} aria-label="뒤로" className="back">
          <Image alt="" src="/intro/back.svg" width={24} height={24} />
        </Link>
      )}
      {title}
    </header>
  );
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  name: string;
  hint?: string;
  error?: string;
};

export function Field({ label, hint, name, error, ...props }: FieldProps) {
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <input
        id={name}
        name={name}
        required
        pattern=".*\S.*"
        aria-invalid={!!error}
        aria-describedby={error || hint ? name + "-message" : undefined}
        {...props}
      />
      {(error || hint) && (
        <small id={name + "-message"} className={error ? "error" : undefined} role={error ? "alert" : undefined}>
          {error || hint}
        </small>
      )}
    </div>
  );
}

export const won = (budget: number) => budget.toLocaleString("ko-KR") + "원";

export function RoomInfo({ room, invite = false }: Pick<Preview, "room"> & { invite?: boolean }) {
  return (
    <dl className="room-info">
      {invite && <div><dt>방장</dt><dd>{room.members[0].nickname}</dd></div>}
      <div><dt>1인당 예산</dt><dd>{won(room.budget)}</dd></div>
      {invite && <div><dt>참여 중</dt><dd>{room.members.length}명</dd></div>}
    </dl>
  );
}
