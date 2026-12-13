// AX-FPnMRP MDM 조직(회사·사업장) 이벤트 수신 Route Handler (MASTER_DATA_STANDARD v1).
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { consumeMdmOrgUpdated, verifyInternalSecret, type MdmCloudEvent, type MdmOrgData } from "@/lib/mdm-sync-consumer";

export async function POST(request: Request) {
  if (!verifyInternalSecret(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let event: MdmCloudEvent<MdmOrgData>;
  try {
    event = (await request.json()) as MdmCloudEvent<MdmOrgData>;
  } catch {
    return NextResponse.json({ error: "본문이 JSON이 아니다" }, { status: 400 });
  }
  const outcome = await prisma.$transaction((tx) => consumeMdmOrgUpdated(tx, event));
  return NextResponse.json(outcome, { status: 200 });
}
