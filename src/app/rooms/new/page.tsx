import { connection } from "next/server";
import { Suspense } from "react";
import { databaseEnabled } from "@/lib/server/game";
import CreateForm from "./create-form";

async function RoomSetup() {
  await connection();
  return <CreateForm live={databaseEnabled()} />;
}

export default function NewRoom() {
  return (
    <Suspense fallback={<p className="content" role="status">방 설정을 준비하고 있어요…</p>}>
      <RoomSetup />
    </Suspense>
  );
}
