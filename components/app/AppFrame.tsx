"use client";

// 모든 로그인 후 화면의 공통 틀: [프로젝트 레일] [목록(채널 또는 1:1 대화)] [본문]
// 왼쪽에서 오른쪽으로 갈수록 "넓은 범위 → 좁은 범위" (프로젝트 → 채널 → 메시지) 순서라
// 마우스가 한 방향으로만 움직이면 원하는 곳에 도착해요.
// 휴대폰처럼 좁은 화면에서는 레일+목록이 서랍처럼 숨고 ☰ 버튼으로 열어요.

import { IconClose, IconMenu } from "@/components/ui/icons";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "cn";
import { ProjectRail } from "./ProjectRail";

export function AppFrame({ demo, active, activeName, title, sidebar, children }: {
  demo: boolean;
  active: number | "dm" | null;
  /** 열린 프로젝트의 지금 이름. 레일 목록은 처음 한 번만 받아서, 이름을 바꾸면 이 값으로 덮어써요 */
  activeName?: string;
  /** 휴대폰 상단에 보일 제목 */
  title?: string;
  sidebar: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const [lastPath, setLastPath] = useState(pathname);
  // 다른 화면으로 이동하면 (휴대폰에서 열어 둔) 서랍을 닫아요
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }

  return (
    <div className="flex h-dvh overflow-hidden">
      {/* 서랍 뒤 본문을 어둡게 덮어요 */}
      {open && <div className="fixed inset-0 z-30 animate-fade bg-foreground/30 md:hidden" onClick={() => setOpen(false)} />}
      <div
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex transition-[translate,visibility] duration-250 ease-drawer motion-reduce:transition-none md:static md:translate-x-0",
          open ? "translate-x-0 max-md:shadow-lg" : "-translate-x-full max-md:invisible",
        )}
      >
        <ProjectRail demo={demo} active={active} activeName={activeName} />
        {/* 서랍 안의 링크를 누르면 닫아요. #해시 링크(/me 목차)는 주소(pathname)가 안 바뀌어서 따로 처리해요.
            휴대폰에서는 오른쪽에 본문이 48px쯤 보이게 폭을 줄여요 (거기를 눌러 닫을 수 있고, 좁은 휴대폰에서도 서랍이 잘리지 않아요) */}
        <aside onClick={(e) => (e.target as HTMLElement).closest("a") && setOpen(false)} className="relative flex w-76 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground max-md:max-w-[calc(100vw-7.5rem)]">
          <button aria-label="메뉴 닫기" className="absolute right-1 top-1.5 z-10 rounded-md p-2 hover:bg-foreground/5 md:hidden" onClick={() => setOpen(false)}>
            <IconClose className="size-5" />
          </button>
          {sidebar}
        </aside>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 shrink-0 items-center gap-2 border-b bg-background pl-2 pr-4 md:hidden">
          <button aria-label="메뉴 열기" className="rounded-md p-2 hover:bg-foreground/5" onClick={() => setOpen(true)}>
            <IconMenu className="size-5" />
          </button>
          <span className="truncate text-base font-semibold">{title}</span>
        </header>
        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      </div>
    </div>
  );
}
