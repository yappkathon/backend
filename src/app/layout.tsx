import type { Metadata, Viewport } from "next";
import "pretendard/dist/web/variable/pretendardvariable.css";
import "./globals.css";

export const viewport: Viewport = {
  interactiveWidget: "resizes-content",
};

export const metadata: Metadata = {
  title: "안티산타",
  description: "익명 질문 세 개로 선물을 고르고 내 산타를 추리하는 크리스마스 마니또",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko">
      <body>
        <main className="screen">{children}</main>
      </body>
    </html>
  );
}
