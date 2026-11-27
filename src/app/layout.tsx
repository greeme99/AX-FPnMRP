import Script from "next/script";
import type { Metadata } from "next";
import "./globals.css";
import { PlatformShell } from "@/components/platform-shell";

export const metadata: Metadata = {
  title: "AX-FPnMRP 통합생산계획 (APS · SCP · MRP)",
  description: "Asprova APS+SCP 벤치마크 기반 주간 MPS · 다단계 MRP · 일별 Work Order 최적화 시스템",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body><PlatformShell>{children}</PlatformShell><Script src="http://localhost:3010/ax-common.js" strategy="afterInteractive" /></body>
    </html>
  );
}
