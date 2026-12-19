import { RoomStep } from "../room-step";

export default function Page({ params }: PageProps<"/rooms/[code]/results">) {
  return <RoomStep params={params} step="results" />;
}
