"use client";

import { ActionLink } from "@/components/ui";
import { useParams } from "next/navigation";
import { Suspense, useSyncExternalStore, type ReactNode } from "react";

type Profile = { likes: string; habits: string; avoid: string };
type Room = {
  budget: number;
  members: { nickname: string; ready: boolean }[];
};
type Self = { nickname: string; profile?: Profile };

export type Preview = { code: string; room: Room; me?: Self };

// Local UI preview only. Tabs share a roster, never the answers on a profile.
const rosterKey = (code: string) => "preview:room:" + code;
const selfKey = (code: string) => "preview:me:" + code;
const demo = JSON.stringify({
  budget: 20000,
  members: ["민지", "수현", "지호"].map(nickname => ({ nickname, ready: true })),
} satisfies Room);

export function savePreview({ code, room, me }: Preview) {
  if (me) sessionStorage.setItem(selfKey(code), JSON.stringify(me));
  localStorage.setItem(rosterKey(code), JSON.stringify(room));
  window.dispatchEvent(new Event("preview-change"));
}

function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener("preview-change", notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener("preview-change", notify);
  };
}

function readRoom(code: string) {
  return localStorage.getItem(rosterKey(code)) ?? (code === "SOLO24" ? demo : null);
}

type RoomViewProps = { children: (preview: Preview) => ReactNode };

function RoomView({ children }: RoomViewProps) {
  const { code } = useParams<{ code: string }>();
  const raw = useSyncExternalStore(subscribe, () => readRoom(code), () => undefined);
  const me = useSyncExternalStore(subscribe, () => sessionStorage.getItem(selfKey(code)), () => undefined);

  if (raw === undefined) return <Loading />;
  if (!raw) {
    return (
      <section className="content">
        <h1>이 브라우저에 방이 없어요</h1>
        <p>미리보기에서는 같은 브라우저에서 만든 방만 열 수 있어요.</p>
        <ActionLink href="/">처음으로</ActionLink>
      </section>
    );
  }
  return children({ code, room: JSON.parse(raw), me: me ? JSON.parse(me) : undefined });
}

function Loading() {
  return <p className="content" role="status">방을 확인하고 있어요…</p>;
}

export function PreviewRoom(props: RoomViewProps) {
  return <Suspense fallback={<Loading />}><RoomView {...props} /></Suspense>;
}
