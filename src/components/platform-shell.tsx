// FPnMRP 업무 화면의 독립 헤더와 메뉴를 공통으로 표시하는 화면 셸이다.
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const domainTabs = [
  { href: "/aps", label: "APS·SCP 관제", match: (p: string) => p.startsWith("/aps") },
  { href: "/mps", label: "MPS", match: (p: string) => p.startsWith("/mps") },
  { href: "/mrp", label: "MRP", match: (p: string) => p.startsWith("/mrp") },
  { href: "/daily", label: "일별계획", match: (p: string) => p.startsWith("/daily") },
  { href: "/orders", label: "수주 관리", match: (p: string) => p.startsWith("/orders") },
  { href: "/inventory", label: "재고 현황", match: (p: string) => p.startsWith("/inventory") },
  { href: "/mdm/items", label: "기준정보", match: (p: string) => p.startsWith("/mdm") || p.startsWith("/items") || p.startsWith("/partners") || p.startsWith("/lines") },
  { href: "/import", label: "엑셀 가져오기", match: (p: string) => p.startsWith("/import") },
];
const menuGroups = [
  { title: "계획 수립", items: [{ href: "/aps", label: "APS·SCP 관제" }, { href: "/mps", label: "생산계획 MPS" }, { href: "/daily", label: "일별계획" }, { href: "/mrp", label: "자재소요 MRP" }] },
  { title: "운영 기준", items: [{ href: "/inventory", label: "재고 현황" }, { href: "/orders", label: "수주 관리" }, { href: "/mdm/items", label: "기준정보 MDM" }] },
  { title: "업무 지원", items: [{ href: "/import", label: "엑셀 가져오기" }] },
];

export function PlatformShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const sidebarTitle = pathname.startsWith("/aps") ? "APS·SCP 관제"
    : pathname.startsWith("/mrp") ? "MRP"
      : pathname.startsWith("/daily") ? "일별계획"
        : pathname.startsWith("/orders") ? "수주 관리"
          : pathname.startsWith("/inventory") ? "재고 현황"
            : pathname.startsWith("/mdm") || pathname.startsWith("/items") || pathname.startsWith("/partners") || pathname.startsWith("/lines") ? "기준정보"
              : pathname === "/" ? "종합 현황"
                : "MPS";
  const menuCount = menuGroups.flatMap((group) => group.items).length;
  return <div className="pp-portal-shell">
    <header className="pp-platform-header" data-ax-current-menu={sidebarTitle}><div className="pp-brand"><strong>AX-FPnMRP</strong><span>FP&amp;MRP HQ</span></div><div className="pp-header-tools"><span className="pp-search">⌕ 계획, 수주, 자재 검색</span><span>● 계획 관리자</span></div></header>
    <nav className="pp-domain-nav" aria-label="AX-FPnMRP 업무 메뉴">
      <Link href="/" className={pathname === "/" ? "active" : ""} aria-current={pathname === "/" ? "page" : undefined} title="홈">
        <svg className="ax-ico" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
      </Link>
      <Link href="/" title="즐겨찾기">☆ MY</Link>
      <div className="pp-nav-divider" />
      {domainTabs.map((tab) => {
        const active = tab.match(pathname);
        return (
          <Link className={active ? "active" : ""} aria-current={active ? "page" : undefined} href={tab.href} key={tab.href}>
            {tab.label}
          </Link>
        );
      })}
    </nav>
    <div className="pp-portal-layout"><aside className="pp-sidebar"><div className="pp-sidebar-heading"><strong>{sidebarTitle}</strong><small>{menuGroups.length}개 그룹 · {menuCount}개 메뉴</small></div>{menuGroups.map((group) => <section key={group.title}><h2>{group.title}</h2>{group.items.map((item) => <Link className={pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`)) ? "active" : ""} href={item.href} key={item.href}>• {item.label}</Link>)}</section>)}</aside><main className="pp-workspace">{children}</main></div>
  </div>;
}
