// MDM 품목·MES 작업장 매핑을 실제로 대사·반영하는 동기화 로직 (Wave 2 W2-5, 06 ADR-007·009).
// IO는 의존성으로 주입받아 순수하게 유지한다. 실적 롤업(W2-2)의 전제 조건을 채운다.
import {
  reconcileItemsByCode,
  reconcileLinesByCode,
  type MdmItemRef,
  type MesWorkCenterRef,
  type PpItemRef,
  type PpLineRef,
} from "./mdm-reconcile";

export interface MappingSyncDeps {
  /** MDM 서비스에서 품목 목록을 가져온다. */
  fetchMdmItems(): Promise<MdmItemRef[]>;
  /** MES에서 작업장 목록을 가져온다. */
  fetchMesWorkCenters(): Promise<MesWorkCenterRef[]>;
  loadPpItems(): Promise<PpItemRef[]>;
  loadPpLines(): Promise<PpLineRef[]>;
  /** 매핑을 반영한다. dryRun이면 호출되지 않는다. */
  persistItemMapping(ppId: number, mdmItemId: string): Promise<void>;
  persistLineMapping(ppId: number, mesWorkCenterCode: string): Promise<void>;
}

export interface MappingSyncOptions {
  dryRun?: boolean;
}

export interface MappingSyncReport {
  dryRun: boolean;
  /** 조회에 실패한 원본. 해당 축의 대사는 건너뛰고 나머지는 계속 진행한다. */
  sourceErrors: { mdm?: string; mes?: string };
  items: {
    matched: number;
    applied: number;
    unmatchedPp: string[];   // MDM에 없는 PP 품목 code — MDM 신규 등록 대상
    unmatchedMdm: number;    // PP에 없는 MDM 품목 수 — 참조만
  };
  lines: {
    matched: number;
    applied: number;
    unmatchedPp: string[];   // MES에 없는 PP 라인 code — 실적 귀속 불가
    unmatchedMes: number;
  };
  /** 이 값이 0이어야 W2-2 실적 롤업이 UNMAPPED 없이 동작한다. */
  blockingGaps: number;
}

/**
 * 품목·라인 매핑을 대사하고 반영한다.
 * dryRun이면 반영 없이 결과만 보고한다. 운영 전 영향 범위를 먼저 확인하기 위한 것이다.
 */
export async function syncMappings(
  deps: MappingSyncDeps,
  options: MappingSyncOptions = {},
): Promise<MappingSyncReport> {
  const dryRun = options.dryRun ?? false;

  // 원본 하나가 죽어도 나머지 축은 대사한다. 한쪽 미기동으로 전체가 막히지 않게 한다.
  const sourceErrors: { mdm?: string; mes?: string } = {};

  const [mdmItems, mesWorkCenters, ppItems, ppLines] = await Promise.all([
    deps.fetchMdmItems().catch((e: Error) => {
      sourceErrors.mdm = e.message;
      return null;
    }),
    deps.fetchMesWorkCenters().catch((e: Error) => {
      sourceErrors.mes = e.message;
      return null;
    }),
    deps.loadPpItems(),
    deps.loadPpLines(),
  ]);

  const itemResult = mdmItems
    ? reconcileItemsByCode(ppItems, mdmItems)
    : { matched: [], unmatchedPp: [], unmatchedMdm: [] };
  const lineResult = mesWorkCenters
    ? reconcileLinesByCode(ppLines, mesWorkCenters)
    : { matched: [], unmatchedPp: [], unmatchedMes: [] };

  let itemsApplied = 0;
  let linesApplied = 0;

  if (!dryRun) {
    for (const m of itemResult.matched) {
      await deps.persistItemMapping(m.ppId, m.mdmItemId);
      itemsApplied += 1;
    }
    for (const m of lineResult.matched) {
      await deps.persistLineMapping(m.ppId, m.mesWorkCenterCode);
      linesApplied += 1;
    }
  }

  return {
    dryRun,
    sourceErrors,
    items: {
      matched: itemResult.matched.length,
      applied: itemsApplied,
      unmatchedPp: itemResult.unmatchedPp.map((i) => i.code),
      unmatchedMdm: itemResult.unmatchedMdm.length,
    },
    lines: {
      matched: lineResult.matched.length,
      applied: linesApplied,
      unmatchedPp: lineResult.unmatchedPp.map((l) => l.code),
      unmatchedMes: lineResult.unmatchedMes.length,
    },
    // PP 쪽 미매핑만 차단 요인이다. 반대편 잉여는 참조만 하므로 문제가 아니다.
    // 조회 실패한 축은 판정 불가이므로 blockingGaps에 넣지 않고 sourceErrors로 구분해 알린다.
    blockingGaps: itemResult.unmatchedPp.length + lineResult.unmatchedPp.length,
  };
}

// ---------- 실 서비스 조회 어댑터 ----------

/** MDM 서비스 응답에서 대사에 필요한 필드만 뽑는다. 목록·페이징 응답 형태를 모두 수용한다. */
export function toMdmItemRefs(payload: unknown): MdmItemRef[] {
  const rows = extractRows(payload);
  return rows
    .filter((r) => typeof r.id === "string" && typeof r.itemCode === "string")
    .map((r) => ({ id: r.id as string, itemCode: r.itemCode as string }));
}

/** MES 작업장 응답에서 code를 뽑는다. */
export function toMesWorkCenterRefs(payload: unknown): MesWorkCenterRef[] {
  const rows = extractRows(payload);
  return rows
    .filter((r) => typeof r.code === "string")
    .map((r) => ({ id: String(r.id ?? r.code), code: r.code as string }));
}

function extractRows(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) return payload as Record<string, unknown>[];
  if (payload && typeof payload === "object") {
    const o = payload as Record<string, unknown>;
    for (const key of ["items", "data", "rows", "results"]) {
      if (Array.isArray(o[key])) return o[key] as Record<string, unknown>[];
    }
  }
  return [];
}
