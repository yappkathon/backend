"use client";

import { useParams, useSearchParams } from "next/navigation";
import { Fragment, Suspense, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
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

type Props = { children: (context: ActivityContext) => ReactNode; poll?: boolean };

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

type Loaded = { room: RoomState; me: MeState };

function LiveActivity({ code, children, poll }: Props & { code: string }) {
  const [state, setState] = useState<Loaded | { error: string } | null>(null);
  const [version, setVersion] = useState(0);

  // Next Activity가 보관한 이전 입력 화면을 다시 열기 전에 제출 여부를 확인한다.
  useLayoutEffect(() => () => setState(null), []);

  // 07만 갱신한다. 08·09 작성 중에는 새 응답으로 입력란을 교체하지 않는다.
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: number;
    let busy = false;
    let room: RoomState | undefined;
    async function refresh() {
      clearTimeout(timer);
      if (busy || (poll && document.hidden)) return;
      busy = true;
      try {
        const [current, me] = await Promise.all([
          room ?? gameRequest<RoomState>(`/api/rooms/${code}`, "GET", undefined, signal),
          gameRequest<MeState>(`/api/rooms/${code}/me`, "GET", undefined, signal),
        ]);
        if (signal.aborted) return;
        room = current;
        setState({ room, me });
      } catch (error) {
        if (signal.aborted) return;
        setState({ error: error instanceof Error ? error.message : "다시 시도해 주세요." });
      } finally {
        busy = false;
      }
      if (poll && !document.hidden) timer = window.setTimeout(refresh, 3000);
    }
    void refresh();
    if (poll) document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [code, version, poll]);

  if (!state) return <Loading />;
  if ("error" in state) return <Notice title="내 활동을 불러오지 못했어요" body={state.error} href="/" label="처음으로" />;
  const { room, me } = state;
  if (!me.outgoing || !me.incoming) {
    return <Notice title="아직 마니또 추첨 전이에요" body="방장이 추첨하면 내 활동을 시작할 수 있어요." href={`/rooms/${code}`} label="대기실로" />;
  }
  const local = readGift(code);
  return (
    <Fragment key={version}>
      {children({
        code, live: true, budget: room.budget,
        outgoing: me.outgoing, incoming: me.incoming,
        gift: me.giftRegistered ? local : null,
        giftRegistered: me.giftRegistered,
        guessSubmitted: me.guessSubmitted,
        reload: () => { setState(null); setVersion(v => v + 1); },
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
  useLayoutEffect(() => () => setVersion(v => v + 1), []);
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

function ActivityView({ children, poll }: Props) {
  const { code } = useParams<{ code: string }>();
  if (isRoomId(code)) return <LiveActivity key={code} code={code} poll={poll}>{children}</LiveActivity>;
  return (
    <PreviewRoom>
      {preview => <PreviewActivity code={preview.code} budget={preview.room.budget}>{children}</PreviewActivity>}
    </PreviewRoom>
  );
}

export function ActivityRoom(props: Props) {
  return <Suspense fallback={<Loading />}><ActivityView {...props} /></Suspense>;
}
