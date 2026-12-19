import { Card } from "@/components/ui";

export const won = (budget: number) => budget.toLocaleString("ko-KR") + "원";

type RoomInfoProps = {
  room: { budget: number } | { budget: number; hostNickname: string };
};

export function RoomInfo({ room }: RoomInfoProps) {
  const invite = "hostNickname" in room ? room : null;
  return (
    <Card as="dl" className="room-info">
      {invite && <div><dt>방장</dt><dd>{invite.hostNickname}</dd></div>}
      <div><dt>1인당 예산</dt><dd>{won(room.budget)}</dd></div>
    </Card>
  );
}
