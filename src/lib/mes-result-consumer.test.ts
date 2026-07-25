// MES 실적 소비의 멱등성·매핑·롤업 규칙 검증 (Wave 2 W2-2).
import { describe, expect, it } from "vitest";
import {
  consumeProductionResult,
  normalizeDate,
  toPlanQty,
  type MesProductionResultEvent,
  type PpTransactionClient,
} from "./mes-result-consumer";

function makeEvent(overrides: Partial<MesProductionResultEvent["data"]> = {}, id = "evt-1"): MesProductionResultEvent {
  return {
    specversion: "1.0",
    id,
    source: "/domains/mes",
    type: "com.ax.mes.production-result.recorded.v1",
    time: "2026-07-21T05:00:00Z",
    datacontenttype: "application/json",
    data: {
      id: "pr-1",
      workOrderId: "wo-1",
      operationId: "op-1",
      itemId: "mdm-item-uuid",
      workCenterCode: "WC-01",
      goodQty: "10",
      defectQty: "2",
      reportedAt: "2026-07-21T05:00:00Z",
      ...overrides,
    },
  };
}

/** 최소 동작만 흉내내는 인메모리 대역. */
function makeTx(options: { seenEventIds?: string[]; line?: number | null; item?: number | null; existingResultId?: number | null } = {}) {
  const seen = new Set(options.seenEventIds ?? []);
  const calls = { created: [] as unknown[], updated: [] as unknown[], inbox: [] as string[] };
  const tx: PpTransactionClient = {
    inboxEvent: {
      async findUnique({ where }) {
        return seen.has(where.eventId) ? { eventId: where.eventId } : null;
      },
      async create({ data }) {
        seen.add(data.eventId);
        calls.inbox.push(data.eventId);
        return data;
      },
    },
    productionLine: {
      async findFirst() {
        return options.line === undefined ? { id: 7 } : options.line === null ? null : { id: options.line };
      },
    },
    item: {
      async findFirst() {
        return options.item === undefined ? { id: 3 } : options.item === null ? null : { id: options.item };
      },
    },
    productionResult: {
      async findFirst() {
        return options.existingResultId ? { id: options.existingResultId } : null;
      },
      async update(args) {
        calls.updated.push(args);
        return args;
      },
      async create(args) {
        calls.created.push(args);
        return args;
      },
    },
  };
  return { tx, calls };
}

describe("normalizeDate", () => {
  it("UTC 자정으로 정규화한다", () => {
    expect(normalizeDate("2026-07-21T15:30:00Z").toISOString()).toBe("2026-07-21T00:00:00.000Z");
  });
});

describe("toPlanQty", () => {
  it("Decimal 문자열을 반올림한다", () => {
    expect(toPlanQty("10.000")).toBe(10);
    expect(toPlanQty("10.4")).toBe(10);
    expect(toPlanQty("10.5")).toBe(11);
  });

  it("음수와 비정상 값은 0으로 처리한다", () => {
    expect(toPlanQty("-5")).toBe(0);
    expect(toPlanQty("abc")).toBe(0);
  });
});

describe("consumeProductionResult", () => {
  it("신규 실적을 생성한다", async () => {
    const { tx, calls } = makeTx();
    const outcome = await consumeProductionResult(tx, makeEvent());
    expect(outcome.status).toBe("APPLIED");
    expect(calls.created).toHaveLength(1);
    expect(calls.inbox).toEqual(["evt-1"]);
  });

  it("동일 Event 재전송은 중복으로 종료하고 롤업하지 않는다", async () => {
    const { tx, calls } = makeTx({ seenEventIds: ["evt-1"] });
    const outcome = await consumeProductionResult(tx, makeEvent());
    expect(outcome.status).toBe("DUPLICATE");
    expect(calls.created).toHaveLength(0);
    expect(calls.updated).toHaveLength(0);
  });

  it("같은 일자·라인·품목이면 기존 실적에 누적한다", async () => {
    const { tx, calls } = makeTx({ existingResultId: 99 });
    const outcome = await consumeProductionResult(tx, makeEvent());
    expect(outcome.status).toBe("APPLIED");
    expect(calls.updated).toHaveLength(1);
    expect(calls.created).toHaveLength(0);
  });

  it("WorkCenter 매핑이 없으면 UNMAPPED로 종료한다", async () => {
    const { tx, calls } = makeTx({ line: null });
    const outcome = await consumeProductionResult(tx, makeEvent());
    expect(outcome).toMatchObject({ status: "UNMAPPED", reason: "LINE", key: "WC-01" });
    expect(calls.inbox).toHaveLength(0);
  });

  it("MDM 품목 매핑이 없으면 UNMAPPED로 종료한다", async () => {
    const { tx, calls } = makeTx({ item: null });
    const outcome = await consumeProductionResult(tx, makeEvent());
    expect(outcome).toMatchObject({ status: "UNMAPPED", reason: "ITEM" });
    expect(calls.inbox).toHaveLength(0);
  });

  it("매핑 실패 건은 Inbox를 남기지 않아 보정 후 재처리가 가능하다", async () => {
    const { tx, calls } = makeTx({ line: null });
    await consumeProductionResult(tx, makeEvent({}, "evt-9"));
    expect(calls.inbox).not.toContain("evt-9");
  });
});
