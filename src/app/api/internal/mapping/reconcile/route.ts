// MDM 품목·MES 작업장 매핑 대사 실행 Endpoint (Wave 2 W2-5, 06 ADR-007·009).
// POST /api/internal/mapping/reconcile?dryRun=true 로 영향 범위를 먼저 확인할 수 있다.
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  syncMappings,
  toMdmItemRefs,
  toMesWorkCenterRefs,
  type MappingSyncDeps,
} from "@/lib/mapping-sync";

const MDM_BASE = process.env.MDM_BASE_URL ?? "http://localhost:4010/api/v1";
const MES_BASE = process.env.MES_BASE_URL ?? "http://localhost:4000/api";

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { headers: { accept: "application/json" }, cache: "no-store" });
  if (!res.ok) throw new Error(`${url} 응답 ${res.status}`);
  return res.json();
}

export async function POST(request: Request) {
  const dryRun = new URL(request.url).searchParams.get("dryRun") === "true";

  const deps: MappingSyncDeps = {
    async fetchMdmItems() {
      return toMdmItemRefs(await getJson(`${MDM_BASE}/items?limit=1000`));
    },
    async fetchMesWorkCenters() {
      return toMesWorkCenterRefs(await getJson(`${MES_BASE}/work-centers`));
    },
    async loadPpItems() {
      return prisma.item.findMany({ select: { id: true, code: true } });
    },
    async loadPpLines() {
      return prisma.productionLine.findMany({
        select: { id: true, code: true, mesWorkCenterCode: true },
      });
    },
    async persistItemMapping(ppId, mdmItemId) {
      await prisma.item.update({ where: { id: ppId }, data: { mdmItemId } });
    },
    async persistLineMapping(ppId, mesWorkCenterCode) {
      await prisma.productionLine.update({ where: { id: ppId }, data: { mesWorkCenterCode } });
    },
  };

  try {
    const report = await syncMappings(deps, { dryRun });
    // 원본 조회 실패는 부분 결과로 처리한다. 어느 쪽을 띄워야 하는지 URL을 함께 알린다.
    const sources = {
      mdm: report.sourceErrors.mdm ? { base: MDM_BASE, error: report.sourceErrors.mdm } : { base: MDM_BASE, ok: true },
      mes: report.sourceErrors.mes ? { base: MES_BASE, error: report.sourceErrors.mes } : { base: MES_BASE, ok: true },
    };
    return NextResponse.json({ ...report, sources }, { status: 200 });
  } catch (error) {
    // 여기까지 오면 PP/MRP 자체 DB 오류다.
    return NextResponse.json(
      { error: "매핑 대사 실패", detail: (error as Error).message },
      { status: 500 },
    );
  }
}
