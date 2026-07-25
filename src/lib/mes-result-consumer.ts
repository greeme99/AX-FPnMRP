// MES 생산실적 Event를 PP/MRP 계획-실적 롤업에 반영한다 (06 ADR-010, Wave 2 W2-2).
// 생산실적 SoR은 MES다. PP/MRP는 계획 대비 달성률 산출을 위한 소비자 롤업만 보유한다.

/** MES가 발행하는 CloudEvent 봉투 (@ax/event-schema DomainEventEnvelope와 동일 형태). */
export interface MesProductionResultEvent {
  specversion: "1.0";
  id: string;
  source: string;
  type: string;
  time: string;
  datacontenttype: "application/json";
  data: MesProductionResultPayload;
}

/** @ax/event-schema ProductionResultPayload v0.7.0과 동일해야 한다. */
export interface MesProductionResultPayload {
  id: string;
  workOrderId: string;
  operationId: string;
  itemId: string; // MDM 품목 UUID
  workCenterCode: string; // PP/MRP ProductionLine.mesWorkCenterCode와 대사
  machineCode?: string;
  goodQty: string;
  defectQty: string;
  defectCode?: string;
  operatorId?: string;
  reportedAt: string;
}

export const MES_PRODUCTION_RESULT_RECORDED = "com.ax.mes.production-result.recorded.v1";

export type ConsumeOutcome =
  | { status: "APPLIED"; lineId: number; itemId: number; date: Date; goodQty: number; defectQty: number }
  | { status: "DUPLICATE" }
  | { status: "UNMAPPED"; reason: "LINE" | "ITEM"; key: string };

/** 실적 일자를 UTC 자정으로 정규화한다. ProductionResult 유니크 키가 일 단위이기 때문이다. */
export function normalizeDate(reportedAt: string): Date {
  const d = new Date(reportedAt);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/**
 * Decimal 문자열을 PP/MRP의 정수 수량으로 변환한다.
 * PP/MRP 계획 단위가 Int이므로 소수점은 반올림한다. 정밀 원본은 MES가 보유한다.
 */
export function toPlanQty(decimalString: string): number {
  const n = Number(decimalString);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n);
}

/**
 * Event를 소비해 일별 실적에 누적한다.
 * 멱등성은 InboxEvent PK로 보장한다. 동일 Event id 재전송은 DUPLICATE로 종료한다.
 * tx는 호출자가 연 트랜잭션 클라이언트다. Inbox 기록과 롤업이 원자적이어야 한다.
 */
export async function consumeProductionResult(
  tx: PpTransactionClient,
  event: MesProductionResultEvent,
): Promise<ConsumeOutcome> {
  const already = await tx.inboxEvent.findUnique({ where: { eventId: event.id } });
  if (already) return { status: "DUPLICATE" };

  const p = event.data;

  const line = await tx.productionLine.findFirst({
    where: { mesWorkCenterCode: p.workCenterCode },
    select: { id: true },
  });
  if (!line) return { status: "UNMAPPED", reason: "LINE", key: p.workCenterCode };

  const item = await tx.item.findFirst({
    where: { mdmItemId: p.itemId },
    select: { id: true },
  });
  if (!item) return { status: "UNMAPPED", reason: "ITEM", key: p.itemId };

  const date = normalizeDate(p.reportedAt);
  const goodQty = toPlanQty(p.goodQty);
  const defectQty = toPlanQty(p.defectQty);

  await tx.inboxEvent.create({ data: { eventId: event.id, type: event.type } });

  const existing = await tx.productionResult.findFirst({
    where: { date, lineId: line.id, itemId: item.id, orderLineId: null },
    select: { id: true },
  });

  if (existing) {
    await tx.productionResult.update({
      where: { id: existing.id },
      data: { qty: { increment: goodQty }, defectQty: { increment: defectQty } },
    });
  } else {
    await tx.productionResult.create({
      data: { date, lineId: line.id, itemId: item.id, qty: goodQty, defectQty },
    });
  }

  return { status: "APPLIED", lineId: line.id, itemId: item.id, date, goodQty, defectQty };
}

/** 이 모듈이 필요로 하는 Prisma 트랜잭션 클라이언트의 최소 형태. 테스트 대역 주입을 쉽게 한다. */
export interface PpTransactionClient {
  inboxEvent: {
    findUnique(args: { where: { eventId: string } }): Promise<{ eventId: string } | null>;
    create(args: { data: { eventId: string; type: string } }): Promise<unknown>;
  };
  productionLine: {
    findFirst(args: {
      where: { mesWorkCenterCode: string };
      select: { id: true };
    }): Promise<{ id: number } | null>;
  };
  item: {
    findFirst(args: { where: { mdmItemId: string }; select: { id: true } }): Promise<{ id: number } | null>;
  };
  productionResult: {
    findFirst(args: {
      where: { date: Date; lineId: number; itemId: number; orderLineId: null };
      select: { id: true };
    }): Promise<{ id: number } | null>;
    update(args: {
      where: { id: number };
      data: { qty: { increment: number }; defectQty: { increment: number } };
    }): Promise<unknown>;
    create(args: {
      data: { date: Date; lineId: number; itemId: number; qty: number; defectQty: number };
    }): Promise<unknown>;
  };
}
