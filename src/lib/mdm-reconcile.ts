// PP_MRP 품목 code를 MDM 품목(itemCode)과 대사해 mdm_item_id 매핑 후보를 만든다 (05 §5.2 1단계, 06 ADR-007/009).
// 순수 함수 — DB 비의존. 대사 결과로 Item.mdmItemId를 채우고, unmatchedPp는 MDM 신규 등록 대상이 된다.

export interface PpItemRef {
  id: number;
  code: string;
}

export interface MdmItemRef {
  id: string; // MDM 품목 UUID
  itemCode: string;
}

export interface ItemMapping {
  ppId: number;
  code: string;
  mdmItemId: string;
}

export interface ReconcileResult {
  matched: ItemMapping[];
  unmatchedPp: PpItemRef[]; // MDM에 없음 → MDM 신규 등록 대상
  unmatchedMdm: MdmItemRef[]; // PP에 없음 → 참조만
}

function normalize(code: string): string {
  return code.trim().toUpperCase();
}

/**
 * code 기준 대사. 대소문자·앞뒤 공백을 무시하고 정확 일치로 매핑한다.
 * 동일 code의 MDM 품목이 여럿이면 첫 항목을 채택하고 나머지는 unmatchedMdm에 남긴다(중복 경고 대상).
 */
export function reconcileItemsByCode(pp: PpItemRef[], mdm: MdmItemRef[]): ReconcileResult {
  const mdmByCode = new Map<string, MdmItemRef>();
  for (const m of mdm) {
    const key = normalize(m.itemCode);
    if (!mdmByCode.has(key)) {
      mdmByCode.set(key, m);
    }
  }

  const matched: ItemMapping[] = [];
  const unmatchedPp: PpItemRef[] = [];
  const usedMdmIds = new Set<string>();

  for (const p of pp) {
    const m = mdmByCode.get(normalize(p.code));
    if (m) {
      matched.push({ ppId: p.id, code: p.code, mdmItemId: m.id });
      usedMdmIds.add(m.id);
    } else {
      unmatchedPp.push(p);
    }
  }

  const unmatchedMdm = mdm.filter((m) => !usedMdmIds.has(m.id));
  return { matched, unmatchedPp, unmatchedMdm };
}

// ---------- 공정 자원 대사 (06 ADR-009 Line ↔ MES WorkCenter) ----------

export interface PpLineRef {
  id: number;
  code: string;
  mesWorkCenterCode?: string | null;
}

export interface MesWorkCenterRef {
  id: string;
  code: string;
}

export interface LineMapping {
  ppId: number;
  code: string;
  mesWorkCenterCode: string;
}

export interface LineReconcileResult {
  matched: LineMapping[];
  unmatchedPp: PpLineRef[];   // MES에 대응 작업장 없음 → MES 등록 또는 수기 매핑 대상
  unmatchedMes: MesWorkCenterRef[]; // PP 계획 라인 없음 → 참조만
}

/**
 * PP/MRP ProductionLine.code와 MES WorkCenter.code를 대사한다.
 * 대소문자·앞뒤 공백을 무시하고 정확 일치로 매핑한다. 실적 귀속의 전제 조건이다(06 ADR-009·010).
 */
export function reconcileLinesByCode(
  pp: PpLineRef[],
  mes: MesWorkCenterRef[],
): LineReconcileResult {
  const mesByCode = new Map<string, MesWorkCenterRef>();
  for (const w of mes) {
    const key = normalize(w.code);
    if (!mesByCode.has(key)) {
      mesByCode.set(key, w);
    }
  }

  const matched: LineMapping[] = [];
  const unmatchedPp: PpLineRef[] = [];
  const usedMesCodes = new Set<string>();

  for (const line of pp) {
    const w = mesByCode.get(normalize(line.code));
    if (w) {
      matched.push({ ppId: line.id, code: line.code, mesWorkCenterCode: w.code });
      usedMesCodes.add(normalize(w.code));
    } else {
      unmatchedPp.push(line);
    }
  }

  const unmatchedMes = mes.filter((w) => !usedMesCodes.has(normalize(w.code)));
  return { matched, unmatchedPp, unmatchedMes };
}
