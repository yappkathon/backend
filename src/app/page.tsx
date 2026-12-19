import { ActionLink, Actions } from "@/components/ui";
import Image from "next/image";
import { SantaScene } from "./santa-scene";
import { Snow } from "./snow";
import styles from "./page.module.css";

export default function Home() {
  return (
    <div className={styles.intro}>
      <div className={styles.title}>
        <p>세 명부터 시작하는 크리스마스 마니또</p>
        <h1>
          <Image src="/intro/title.svg" alt="당신의 산타를 믿지 마세요" width={280} height={106} preload />
        </h1>
      </div>
      <SantaScene />
      <Snow />
      <Actions>
        <ActionLink href="/rooms/new">방 만들기</ActionLink>
        <p>친구가 이미 방을 만들었다면 초대 링크를 열어 주세요.</p>
      </Actions>
    </div>
  );
}
