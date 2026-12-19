import Image from "next/image";
import Link from "next/link";

export default function Home() {
  return (
    <div className="cover">
      <div className="scene" aria-hidden="true">
        <Image className="sky" src="/intro/sky.png" alt="" width={3196} height={4096} sizes="444px" />
        <Image className="santa" src="/intro/santa.png" alt="" width={799} height={1024} sizes="390px" preload />
      </div>
      <div className="cover-title">
        <p>세 명부터 시작하는 크리스마스 마니또</p>
        <h1>
          <Image src="/intro/title.svg" alt="당신의 산타를 믿지 마세요" width={269} height={102} />
        </h1>
      </div>
      <footer className="actions">
        <Link className="action" href="/rooms/new">방 만들기</Link>
        <p>친구가 이미 방을 만들었다면 초대 링크를 열어 주세요.</p>
      </footer>
    </div>
  );
}
