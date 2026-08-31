// PP/MRP 업무 화면의 독립 헤더와 메뉴를 공통으로 표시하는 화면 셸이다.
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const domainMenu = ["⌂", "MY", "MPS", "MRP", "일별계획", "수주 관리", "재고 현황", "기준정보", "계획 분석"];
const menuGroups = [
  { title: "계획 수립", items: [{ href: "/mps", label: "생산계획 MPS" }, { href: "/daily", label: "일별계획" }, { href: "/mrp", label: "자재소요 MRP" }] },
  { title: "운영 기준", items: [{ href: "/inventory", label: "재고 현황" }, { href: "/orders", label: "수주 관리" }, { href: "/mdm/items", label: "기준정보 MDM" }] },
  { title: "업무 지원", items: [{ href: "/import", label: "엑셀 가져오기" }] },
];

export function PlatformShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const sidebarTitle = pathname.startsWith("/mrp") ? "MRP"
    : pathname.startsWith("/daily") ? "일별계획"
      : pathname.startsWith("/orders") ? "수주 관리"
        : pathname.startsWith("/inventory") ? "재고 현황"
          : pathname.startsWith("/mdm") || pathname.startsWith("/items") || pathname.startsWith("/partners") || pathname.startsWith("/lines") ? "기준정보"
            : "MPS";
  const menuCount = menuGroups.flatMap((group) => group.items).length;
  return <div className="pp-portal-shell">
    <header className="pp-platform-header"><div className="pp-brand"><strong>PP/MRP Portal</strong><span>PLAN HQ</span></div><div className="pp-header-tools"><span className="pp-search">⌕ 계획, 수주, 자재 검색</span><span>● 계획 관리자</span></div></header>
    <nav className="pp-domain-nav" aria-label="PP/MRP 업무 메뉴">{domainMenu.map((label) => <span className={label === "MPS" ? "active" : ""} key={label}>{label}</span>)}</nav>
    <div className="pp-portal-layout"><aside className="pp-sidebar"><div className="pp-sidebar-heading"><strong>{sidebarTitle}</strong><small>{menuGroups.length}개 그룹 · {menuCount}개 메뉴</small></div>{menuGroups.map((group) => <section key={group.title}><h2>{group.title}</h2>{group.items.map((item) => <Link className={pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`)) ? "active" : ""} href={item.href} key={item.href}>• {item.label}</Link>)}</section>)}</aside><main className="pp-workspace">{children}</main></div>
  </div>;
}
