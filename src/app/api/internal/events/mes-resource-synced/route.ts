// AX-FPnMRP MES 공정·설비 자원 동기화 이벤트 수신 Route Handler(ADR-009·025).
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  consumeMesResourceSynced,
  verifyInternalSecret,
  type MdmCloudEvent,
  type MesResourceData,
} from "@/lib/mdm-sync-consumer";

export async function POST(request: Request) {
  if (!verifyInternalSecret(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let event: MdmCloudEvent<MesResourceData>;
  try {
    event = (await request.json()) as MdmCloudEvent<MesResourceData>;
  } catch {
    return NextResponse.json({ error: "본문이 JSON이 아니다" }, { status: 400 });
  }
  const outcome = await prisma.$transaction((tx) => consumeMesResourceSynced(tx, event));
  return NextResponse.json(outcome, { status: 200 });
}
