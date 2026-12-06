// AX-FPnMRP MDM 품목 생성·수정 이벤트 수신 Route Handler(ADR-025).
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { consumeMdmItemUpserted, verifyInternalSecret, type MdmCloudEvent, type MdmItemData } from "@/lib/mdm-sync-consumer";

export async function POST(request: Request) {
  if (!verifyInternalSecret(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let event: MdmCloudEvent<MdmItemData>;
  try {
    event = (await request.json()) as MdmCloudEvent<MdmItemData>;
  } catch {
    return NextResponse.json({ error: "본문이 JSON이 아니다" }, { status: 400 });
  }
  const outcome = await prisma.$transaction((tx) => consumeMdmItemUpserted(tx, event));
  return NextResponse.json(outcome, { status: 200 });
}
