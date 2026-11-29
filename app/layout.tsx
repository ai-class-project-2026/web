import type { Metadata } from "next";
import { Suspense } from "react";
import { IBM_Plex_Sans_KR } from "next/font/google";
import { PrefsApplier } from "@/components/app/preferences";
import "./globals.css";

// 글꼴은 IBM Plex Sans KR 하나만 써요. 크기와 굵기로만 구분해요
const plex = IBM_Plex_Sans_KR({
  variable: "--font-plex",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  // 한글 글꼴은 글자 범위별로 쪼갠 파일이 수백 개라, 미리 받기(preload)를 켜면 모든 화면 <head>에 232개가 붙어요.
  // 끄면 화면에 실제로 쓰인 글자의 파일만 받아요 (글꼴은 그대로 적용돼요)
  preload: false,
});

export const metadata: Metadata = {
  title: "harmony",
  description: "대화만 하면 AI가 일정을 정리해 주는 팀 협업 공간",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${plex.variable} h-full antialiased`}>
      <head>
        {/* 첫 화면(/)에 토큰 없이 오면 CSS·JS를 받기 전에 바로 /login으로 보내요. 앱 안에서 이동해 올 때는 app/page.tsx가 맡아요.
            보통 인라인 스크립트는 앞에 있는 CSS를 다 받을 때까지 멈춰서 1초 넘게 늦어요. async 스크립트는 CSS를 기다리지 않고,
            data: 주소라 내려받을 것도 없어요 */}
        <script async src={`data:text/javascript,${encodeURIComponent(`if(location.pathname==="/"&&!localStorage.getItem("token"))location.replace("/login")`)}`} />
      </head>
      <body className="flex min-h-full flex-col">
        {/* 로그인 상태·URL에 따라 바뀌는 화면이라 전부 브라우저에서 그려요 (Next 16 cacheComponents) */}
        {/* 마이페이지 > 화면 설정(글자 크기)을 모든 화면에 적용 */}
        <PrefsApplier />
        <Suspense>{children}</Suspense>
      </body>
    </html>
  );
}
