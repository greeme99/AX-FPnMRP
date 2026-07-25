// MDM·MES 매핑 동기화 검증 (Wave 2 W2-5).
import { describe, expect, it } from "vitest";
import { reconcileLinesByCode } from "./mdm-reconcile";
import {
  syncMappings,
  toMdmItemRefs,
  toMesWorkCenterRefs,
  type MappingSyncDeps,
} from "./mapping-sync";

function makeDeps() {
  const applied = { items: [] as Array<[number, string]>, lines: [] as Array<[number, string]> };
  const deps: MappingSyncDeps = {
    fetchMdmItems: async () => [{ id: "mdm-1", itemCode: "IT-1" }],
    fetchMesWorkCenters: async () => [{ id: "w1", code: "WC-1" }],
    loadPpItems: async () => [
      { id: 11, code: "IT-1" },
      { id: 12, code: "IT-NOPE" },
    ],
    loadPpLines: async () => [{ id: 21, code: "WC-1" }],
    persistItemMapping: async (ppId, mdmItemId) => {
      applied.items.push([ppId, mdmItemId]);
    },
    persistLineMapping: async (ppId, code) => {
      applied.lines.push([ppId, code]);
    },
  };
  return { deps, applied };
}

describe("reconcileLinesByCode", () => {
  it("대소문자와 앞뒤 공백을 무시하고 매핑한다", () => {
    const r = reconcileLinesByCode(
      [
        { id: 1, code: "LINE-A" },
        { id: 2, code: " line-b " },
        { id: 3, code: "LINE-Z" },
      ],
      [
        { id: "w1", code: "LINE-A" },
        { id: "w2", code: "LINE-B" },
        { id: "w9", code: "LINE-X" },
      ],
    );
    expect(r.matched).toHaveLength(2);
    expect(r.unmatchedPp.map((l) => l.code)).toEqual(["LINE-Z"]);
    expect(r.unmatchedMes.map((w) => w.code)).toEqual(["LINE-X"]);
  });
});

describe("응답 파서", () => {
  it("배열·items·data 래핑을 모두 수용한다", () => {
    const row = { id: "u1", itemCode: "IT-1" };
    expect(toMdmItemRefs([row])).toHaveLength(1);
    expect(toMdmItemRefs({ items: [row] })).toHaveLength(1);
    expect(toMdmItemRefs({ data: [row] })).toHaveLength(1);
  });

  it("필수 필드가 없는 행은 제외한다", () => {
    expect(toMdmItemRefs([{ id: "u1" }, { id: "u2", itemCode: "IT-2" }])).toHaveLength(1);
  });

  it("작업장 code를 추출한다", () => {
    expect(toMesWorkCenterRefs([{ id: "w1", code: "WC-1" }])[0].code).toBe("WC-1");
  });
});

describe("syncMappings", () => {
  it("dryRun은 반영 없이 보고만 한다", async () => {
    const { deps, applied } = makeDeps();
    const report = await syncMappings(deps, { dryRun: true });
    expect(applied.items).toHaveLength(0);
    expect(applied.lines).toHaveLength(0);
    expect(report.items.matched).toBe(1);
    expect(report.items.applied).toBe(0);
  });

  it("실행 시 품목·라인 매핑을 반영한다", async () => {
    const { deps, applied } = makeDeps();
    const report = await syncMappings(deps);
    expect(applied.items[0]).toEqual([11, "mdm-1"]);
    expect(applied.lines[0]).toEqual([21, "WC-1"]);
    expect(report.items.unmatchedPp).toContain("IT-NOPE");
  });

  it("PP 쪽 미매핑만 blockingGaps로 집계한다", async () => {
    const { deps } = makeDeps();
    expect((await syncMappings(deps)).blockingGaps).toBe(1);

    const { deps: clean } = makeDeps();
    clean.loadPpItems = async () => [{ id: 11, code: "IT-1" }];
    expect((await syncMappings(clean)).blockingGaps).toBe(0);
  });
});
