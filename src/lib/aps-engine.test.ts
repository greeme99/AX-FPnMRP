// AX-FPnMRP 3-Tier APS·SCP 수리 모델의 로컬 시뮬레이션 동작을 검증한다.
import { describe, expect, it } from "vitest";
import { DEFAULT_WEIGHTS, simulateLocally } from "./aps-engine";

describe("AX-FPnMRP aps-engine", () => {
  it("8개 사업장과 다단계 MRP, 8대 KPI를 생성한다", () => {
    const suite = simulateLocally({});
    expect(suite.module).toBe("AX-FPnMRP");
    expect(suite.sites).toHaveLength(8);
    expect(suite.kpis).toHaveLength(8);
    const mcu = suite.mrpRows.find((r) => r.itemCode === "RM-MCU-32X");
    expect(mcu).toBeDefined();
    expect(mcu!.altUsedQty).toBe(180);
    expect(mcu!.proposalQty % mcu!.lotSize).toBe(0);
  });

  it("SMT-L2 설비다운 피드백 시 해당 라인 제외 후 재스케줄링한다", () => {
    const suite = simulateLocally({
      weights: DEFAULT_WEIGHTS,
      feedback: { machineDownLine: "SMT-L2", delayedDays: 0, urgentOrderQty: 0 },
    });
    expect(suite.workOrders.every((w) => w.lineCode !== "SMT-L2")).toBe(true);
    expect(suite.exceptions.some((e) => e.code === "MACHINE_DOWN")).toBe(true);
  });
});
