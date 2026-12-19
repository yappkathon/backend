import { RoomPage } from "../room-page";
import { Guess } from "./guess";

export default function GuessPage({ params }: PageProps<"/rooms/[code]/guess">) {
  return <RoomPage params={params} view={Guess} />;
}
