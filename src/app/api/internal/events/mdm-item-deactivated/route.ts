// AX-FPnMRP MDM 품목 비활성화 이벤트 수신 Route Handler(ADR-025).
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { consumeMdmItemDeactivated, verifyInternalSecret, type MdmCloudEvent, type MdmItemData } from "@/lib/mdm-sync-consumer";

export async function POST(request: Request) {
  if (!verifyInternalSecret(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let event: MdmCloudEvent<Pick<MdmItemData, "id" | "itemCode" | "status">>;
  try {
    event = (await request.json()) as MdmCloudEvent<Pick<MdmItemData, "id" | "itemCode" | "status">>;
  } catch {
    return NextResponse.json({ error: "본문이 JSON이 아니다" }, { status: 400 });
  }
  const outcome = await prisma.$transaction((tx) => consumeMdmItemDeactivated(tx, event));
  return NextResponse.json(outcome, { status: 200 });
}
