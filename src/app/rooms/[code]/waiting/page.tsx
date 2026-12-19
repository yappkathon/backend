import { RoomStep } from "../room-step";

export default function Page({ params }: PageProps<"/rooms/[code]/waiting">) {
  return <RoomStep params={params} step="waiting" />;
}
