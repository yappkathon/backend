import { connection } from "next/server";
import { Suspense, type ComponentType } from "react";
import { ActionLink } from "@/components/ui";
import { isRoomId } from "@/lib/game";
import { databaseEnabled } from "@/lib/server/game";

type RoomPageProps = {
  params: Promise<{ code: string }>;
  view: ComponentType<{ roomId?: string }>;
};

async function RoomRoute({ params, view: View }: RoomPageProps) {
  const { code } = await params;
  await connection();
  if (!databaseEnabled()) return <View />;
  if (!isRoomId(code)) {
    return (
      <section className="content">
        <h1>방 주소를 확인해 주세요</h1>
        <ActionLink href="/">처음으로</ActionLink>
      </section>
    );
  }
  return <View key={code} roomId={code} />;
}

export function RoomPage(props: RoomPageProps) {
  return (
    <Suspense fallback={<p role="status" className="content">방을 확인하고 있어요…</p>}>
      <RoomRoute {...props} />
    </Suspense>
  );
}
