import Image from "next/image";
import Link from "next/link";
import type { ComponentProps, FormEventHandler, ReactNode } from "react";
import "./ui.css";

type FlowProps = {
  variant?: "invite" | "activity";
  onSubmit?: FormEventHandler<HTMLFormElement>;
  children: ReactNode;
};

export function Flow({ variant = "invite", onSubmit, children }: FlowProps) {
  return onSubmit ? (
    <form className="flow" data-variant={variant} onSubmit={onSubmit}>{children}</form>
  ) : (
    <div className="flow" data-variant={variant}>{children}</div>
  );
}

type BarProps = {
  title: string;
  back?: string;
  variant?: FlowProps["variant"];
};

export function Bar({ title, back, variant = "invite" }: BarProps) {
  return (
    <header className="bar">
      {back && (
        <Link href={back} aria-label="뒤로" className="back">
          <Image alt="" src={variant === "activity" ? "/activity/back.svg" : "/intro/back.svg"} width={24} height={24} />
        </Link>
      )}
      {title}
    </header>
  );
}

type CardProps = {
  as?: "div" | "dl";
  className?: string;
  children: ReactNode;
};

export function Card({ as: Tag = "div", className = "", children }: CardProps) {
  return <Tag className={`info-card ${className}`}>{children}</Tag>;
}

type FieldProps = {
  label: string;
  name: string;
  hint?: string;
  error?: string;
} & (
  | ({ multiline?: false } & ComponentProps<"input">)
  | ({ multiline: true } & ComponentProps<"textarea">)
);

function controlProps<T extends { multiline?: boolean }>({ multiline, ...props }: T) {
  return { ...(multiline ? { rows: 2 } : { pattern: ".*\\S.*" }), ...props };
}

export function Field({ label, hint, error, ...field }: FieldProps) {
  const id = field.id ?? field.name;
  const message = error || hint;
  const shared = {
    id,
    required: true,
    "aria-invalid": !!error,
    "aria-describedby": message ? id + "-message" : undefined,
  };
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {field.multiline ? (
        <textarea {...shared} {...controlProps(field)} />
      ) : (
        <input {...shared} {...controlProps(field)} />
      )}
      {message && (
        <small id={id + "-message"} className={error ? "error" : undefined} role={error ? "alert" : undefined}>
          {message}
        </small>
      )}
    </div>
  );
}

export function Actions({ children }: { children: ReactNode }) {
  return <footer className="actions">{children}</footer>;
}

export function ActionRow({ children }: { children: ReactNode }) {
  return <div className="action-row">{children}</div>;
}

type ActionProps = { variant?: "primary" | "secondary" | "plain" };

export function ActionLink({ variant = "primary", className = "", ...props }: ActionProps & ComponentProps<typeof Link>) {
  return <Link className={`action ${variant} ${className}`} {...props} />;
}

type ButtonProps = ActionProps & ComponentProps<"button"> & { loading?: boolean };

export function Button({ variant = "primary", className = "", loading, disabled, children, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={`action ${variant} ${className}`}
      disabled={disabled || loading}
      aria-busy={loading}
      {...props}
    >
      {loading ? "저장 중…" : children}
    </button>
  );
}
