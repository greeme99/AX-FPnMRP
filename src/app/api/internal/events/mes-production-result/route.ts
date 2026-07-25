// MES 생산실적 Event 수신 Endpoint (06 ADR-005·010, Wave 2 W2-2).
// 개발 단계에서는 MES Outbox 릴레이가 직접 호출한다. 운영은 브로커 구독으로 대체한다.
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  MES_PRODUCTION_RESULT_RECORDED,
  consumeProductionResult,
  type MesProductionResultEvent,
  type PpTransactionClient,
} from "@/lib/mes-result-consumer";

export async function POST(request: Request) {
  let event: MesProductionResultEvent;
  try {
    event = (await request.json()) as MesProductionResultEvent;
  } catch {
    return NextResponse.json({ error: "본문이 JSON이 아니다" }, { status: 400 });
  }

  if (!event?.id || !event?.type || !event?.data) {
    return NextResponse.json({ error: "CloudEvent 필수 필드가 없다" }, { status: 400 });
  }

  if (event.type !== MES_PRODUCTION_RESULT_RECORDED) {
    return NextResponse.json({ error: `구독하지 않는 type ${event.type}` }, { status: 400 });
  }

  try {
    const outcome = await prisma.$transaction(async (tx) =>
      consumeProductionResult(tx as unknown as PpTransactionClient, event),
    );

    // 매핑 실패는 재전송해도 해결되지 않으므로 200으로 종료하고 결과에 사유를 남긴다.
    // 릴레이가 무한 재시도하는 것을 막고, 매핑 보정 후 수동 재처리한다.
    return NextResponse.json(outcome, { status: 200 });
  } catch (error) {
    // 일시 오류는 릴레이가 재시도하도록 5xx로 회신한다.
    return NextResponse.json(
      { error: "실적 반영 실패", detail: (error as Error).message },
      { status: 500 },
    );
  }
}
