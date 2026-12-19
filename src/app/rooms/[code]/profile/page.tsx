import { RoomPage } from "../room-page";
import { ProfileEditor } from "./profile-editor";

export default function Page({ params }: PageProps<"/rooms/[code]/profile">) {
  return <RoomPage params={params} view={ProfileEditor} />;
}
