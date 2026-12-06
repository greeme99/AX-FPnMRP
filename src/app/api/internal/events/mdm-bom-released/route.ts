// AX-FPnMRP MDM EBOM 릴리즈 이벤트 수신 Route Handler(ADR-025).
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { consumeMdmBomReleased, verifyInternalSecret, type MdmBomData, type MdmCloudEvent } from "@/lib/mdm-sync-consumer";

export async function POST(request: Request) {
  if (!verifyInternalSecret(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let event: MdmCloudEvent<MdmBomData>;
  try {
    event = (await request.json()) as MdmCloudEvent<MdmBomData>;
  } catch {
    return NextResponse.json({ error: "본문이 JSON이 아니다" }, { status: 400 });
  }
  const outcome = await prisma.$transaction((tx) => consumeMdmBomReleased(tx, event));
  return NextResponse.json(outcome, { status: 200 });
}
