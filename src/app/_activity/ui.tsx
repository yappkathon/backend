import { ROLE_LABEL, type SantaRole } from "./data";
import "./activity.css";

// 입력·버튼·확인창은 팀 공통 컴포넌트(src/components, #36)를 쓴다. 여기에는 B 트랙 화면 전용 부품만 둔다.
export function RoleBadge({ role }: { role: SantaRole }) {
  return <span className="role-badge">{ROLE_LABEL[role]}</span>;
}
