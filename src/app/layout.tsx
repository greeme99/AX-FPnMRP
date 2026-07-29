import type { Metadata } from "next";
import "./globals.css";
import { PlatformShell } from "@/components/platform-shell";

export const metadata: Metadata = {
  title: "Prod.Plan 생산계획",
  description: "수주 기반 주 단위 생산계획(MPS) 시스템",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body><PlatformShell>{children}</PlatformShell></body>
    </html>
  );
}
