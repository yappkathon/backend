import { GiftBox } from "@/components/gift-box";
import { Actions, Bar, Button, Flow } from "@/components/ui";
import styles from "./results.module.css";

// PRD 14 · Gift stage only. Room access and personal confirmation belong to #26.
export default function ResultsPreview() {
  return (
    <Flow variant="activity">
      <div className={styles.header}>
        <Bar title="선물 공개" variant="activity" />
      </div>
      <div className={`content ${styles.gift}`}>
        <GiftBox />
        <div>
          <h1>내게 온 선물은<br />도망가는 알람시계!</h1>
          <p>내 예상은 하은님, 안티산타. 과연 맞혔을까요?</p>
        </div>
      </div>
      <Actions>
        <Button disabled>산타 확인</Button>
      </Actions>
    </Flow>
  );
}
