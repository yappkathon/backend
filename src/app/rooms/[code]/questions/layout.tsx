import { RoomStep } from "../room-step";

export default function Layout({ params, children }: LayoutProps<"/rooms/[code]/questions">) {
  return <RoomStep params={params} step="questions">{children}</RoomStep>;
}
