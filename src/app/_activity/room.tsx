"use client";

import { useParams, useSearchParams } from "next/navigation";
import { Fragment, Suspense, useEffect, useState, type ReactNode } from "react";
import { PreviewRoom } from "@/app/_preview/room";
import { ActionLink } from "@/components/ui";
import { gameRequest, isRoomId, type MeState, type RoomState } from "@/lib/game";
import {
  readGift, readGuessSubmitted, readIncoming, readOutgoing, resetPreview, type Gift, type Incoming, type Outgoing,
} from "./data";

/** 07–11 화면이 쓰는 방·개인 상태. 실제 방(roomId)은 서버, SOLO24 미리보기는 sessionStorage에서 읽는다. */
export type ActivityContext = {
  code: string;
  live: boolean;
  budget: number;
  outgoing: Outgoing;
  incoming: Incoming;
  /** 이 브라우저에서 등록한 선물의 내용. 실제 방에서는 등록 여부만 서버에서 받는다. */
  gift: Gift | null;
  giftRegistered: boolean;
  guessSubmitted: boolean;
  /** 저장 후 상태를 다시 읽고 화면을 새로 그린다. */
  reload: () => void;
};

type Props = { children: (context: ActivityContext) => ReactNode };

function Notice({ title, body, href, label }: { title: string; body: string; href: string; label: string }) {
  return (
    <section className="content">
      <h1>{title}</h1>
      <p>{body}</p>
      <ActionLink href={href}>{label}</ActionLink>
    </section>
  );
}

function Loading() {
  return <p className="content" role="status">내 활동을 불러오고 있어요…</p>;
}

type Loaded = { room: RoomState; me: MeState; n: number };

function LiveActivity({ code, children }: Props & { code: string }) {
  const [state, setState] = useState<Loaded | { error: string } | null>(null);
  const [version, setVersion] = useState(0);

  // 화면을 볼 때만 개인 상태를 읽는다(#18). 방마다 쿠키가 달라 다른 사람의 상태를 캐시하지 않는다.
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([
      gameRequest<RoomState>(`/api/rooms/${code}`, "GET", undefined, signal),
      gameRequest<MeState>(`/api/rooms/${code}/me`, "GET", undefined, signal),
    ]).then(
      ([room, me]) => setState(prev => ({ room, me, n: (prev && "n" in prev ? prev.n : 0) + 1 })),
      (error: Error) => { if (!signal.aborted) setState({ error: error.message }); },
    );
    return () => controller.abort();
  }, [code, version]);

  if (!state) return <Loading />;
  if ("error" in state) return <Notice title="내 활동을 불러오지 못했어요" body={state.error} href="/" label="처음으로" />;
  const { room, me, n } = state;
  if (!me.outgoing || !me.incoming) {
    return <Notice title="아직 마니또 추첨 전이에요" body="방장이 추첨하면 내 활동을 시작할 수 있어요." href={`/rooms/${code}`} label="대기실로" />;
  }
  const local = readGift(code);
  return (
    <Fragment key={n}>
      {children({
        code, live: true, budget: room.budget,
        outgoing: me.outgoing, incoming: me.incoming,
        gift: me.giftRegistered ? local : null,
        giftRegistered: me.giftRegistered,
        guessSubmitted: me.guessSubmitted,
        reload: () => setVersion(v => v + 1),
      })}
    </Fragment>
  );
}

function PreviewActivity({ code, budget, children }: Props & { code: string; budget: number }) {
  const params = useSearchParams();
  const [version, setVersion] = useState(() => {
    if (params.get("preview") === "fresh") resetPreview(code); // 미리보기 전용: 질문 전 상태로 시작
    return 0;
  });
  const gift = readGift(code);
  return (
    <Fragment key={version}>
      {children({
        code, live: false, budget,
        outgoing: readOutgoing(code, params.get("role")),
        incoming: readIncoming(code),
        gift, giftRegistered: !!gift,
        guessSubmitted: readGuessSubmitted(code),
        reload: () => setVersion(v => v + 1),
      })}
    </Fragment>
  );
}

function ActivityView({ children }: Props) {
  const { code } = useParams<{ code: string }>();
  if (isRoomId(code)) return <LiveActivity key={code} code={code}>{children}</LiveActivity>;
  return (
    <PreviewRoom>
      {preview => <PreviewActivity code={preview.code} budget={preview.room.budget}>{children}</PreviewActivity>}
    </PreviewRoom>
  );
}

export function ActivityRoom(props: Props) {
  return <Suspense fallback={<Loading />}><ActivityView {...props} /></Suspense>;
}
