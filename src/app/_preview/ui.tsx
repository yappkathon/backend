import { Card } from "@/components/ui";
import type { Preview } from "./room";

export const won = (budget: number) => budget.toLocaleString("ko-KR") + "원";

export function RoomInfo({ room, invite = false }: Pick<Preview, "room"> & { invite?: boolean }) {
  return (
    <Card as="dl" className="room-info">
      {invite && <div><dt>방장</dt><dd>{room.members[0].nickname}</dd></div>}
      <div><dt>1인당 예산</dt><dd>{won(room.budget)}</dd></div>
      {invite && <div><dt>참여 중</dt><dd>{room.members.length}명</dd></div>}
    </Card>
  );
}
