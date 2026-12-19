import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { isRoomId } from "@/lib/game";
import { databaseEnabled } from "@/lib/server/game";
import { AssignedRole, RoleView } from "./role";

type Props = PageProps<"/rooms/[code]/role">;

async function Role({ params }: Props) {
  await connection();
  const { code } = await params;
  if (databaseEnabled()) {
    if (!isRoomId(code)) notFound();
    return <AssignedRole key={code} roomId={code} />;
  }

  if (code !== "SOLO24") notFound();
  return (
    <RoleView
      roomId={code}
      budget={20000}
      role="anti"
      receiver={{ nickname: "지호", profile: { likes: "커피", habits: "늦잠", avoid: "향이 강한 제품" } }}
    />
  );
}

export default function RolePage(props: Props) {
  return (
    <Suspense fallback={<p className="content" role="status">역할을 확인하고 있어요…</p>}>
      <Role {...props} />
    </Suspense>
  );
}
