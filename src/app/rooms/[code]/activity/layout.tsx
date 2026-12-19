import { RoomStep } from "../room-step";

export default function Layout({ params, children }: LayoutProps<"/rooms/[code]/activity">) {
  return <RoomStep params={params} step="activity">{children}</RoomStep>;
}
