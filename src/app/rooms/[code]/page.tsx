import { WaitingRoom } from "./lobby";
import { RoomPage } from "./room-page";

export default function Page({ params }: PageProps<"/rooms/[code]">) {
  return <RoomPage params={params} view={WaitingRoom} />;
}
