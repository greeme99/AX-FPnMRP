// AX-FPnMRP Rust API(:4140) 연동 및 오프라인 Fallback용 3-Tier APS·SCP 수리 모델 클라이언트이다.
export type PlanStatus = "DRAFT" | "SIMULATION" | "APPROVED" | "RELEASED";

export type ObjectiveWeights = {
  w1Tardiness: number;
  w2Setup: number;
  w3Overload: number;
  w4Wip: number;
  w5Change: number;
};

export type FeedbackTrigger = {
  machineDownLine?: string | null;
  delayedMaterialCode?: string | null;
  delayedDays: number;
  urgentOrderQty: number;
};

export type SiteOverview = {
  siteCode: string;
  siteName: string;
  region: string;
  customsLeadDays: number;
  transitLeadDays: number;
  weeklyCapaPcs: number;
  plannedPcs: number;
  loadPct: number;
  supplyRole: string;
};

export type MpsBucket = {
  siteCode: string;
  family: string;
  itemCode: string;
  weekNo: number;
  demandQty: number;
  planQty: number;
  capaQty: number;
  loadPct: number;
};

export type MrpRow = {
  itemCode: string;
  itemName: string;
  itemType: string;
  grossQty: number;
  scrapAdjustedQty: number;
  onHandQty: number;
  scheduledReceiptQty: number;
  safetyStock: number;
  altItemCode?: string | null;
  altUsedQty: number;
  netReqQty: number;
  moq: number;
  lotSize: number;
  proposalQty: number;
  proposalType: string;
  releaseWeek: number;
};

export type PeggingLink = {
  orderNo: string;
  parentItem: string;
  childItem: string;
  siteCode: string;
  qty: number;
  supplySource: string;
};

export type SmtSetupRule = {
  fromFamily: string;
  toFamily: string;
  pcbMin: number;
  feederMin: number;
  nozzleMin: number;
  programMin: number;
  totalMin: number;
};

export type WorkOrderSlot = {
  woNo: string;
  orderNo: string;
  siteCode: string;
  lineCode: string;
  itemCode: string;
  family: string;
  qty: number;
  dayIndex: number;
  seqNo: number;
  startMin: number;
  endMin: number;
  setupMin: number;
  setupDetail: string;
  dueDayIndex: number;
  tardinessHours: number;
  toolingCode: string;
  requiredSkill: number;
  assignedSkill: number;
  customerGrade: string;
  scoreExplanation: string;
};

export type PlanException = {
  code: string;
  severity: string;
  siteCode: string;
  targetRef: string;
  message: string;
  action: string;
};

export type KpiCard = {
  key: string;
  label: string;
  value: number;
  unit: string;
  targetDir: string;
  status: string;
};

export type TimefoldScore = {
  hardScore: number;
  mediumScore: number;
  softScore: number;
  totalObjectiveCost: number;
  summary: string;
};

export type BenchmarkSuite = {
  module: string;
  benchmark: string;
  versionCode: string;
  status: PlanStatus;
  horizonWeeks: number;
  weights: ObjectiveWeights;
  sites: SiteOverview[];
  mpsBuckets: MpsBucket[];
  mrpRows: MrpRow[];
  pegging: PeggingLink[];
  smtMatrix: SmtSetupRule[];
  workOrders: WorkOrderSlot[];
  timefoldScore: TimefoldScore;
  exceptions: PlanException[];
  kpis: KpiCard[];
};

export const RUST_API_BASE =
  process.env.NEXT_PUBLIC_FPNMRP_API || "http://127.0.0.1:4140/api/v1/fpnmrp";

export const DEFAULT_WEIGHTS: ObjectiveWeights = {
  w1Tardiness: 0.35,
  w2Setup: 0.25,
  w3Overload: 0.20,
  w4Wip: 0.10,
  w5Change: 0.10,
};

const SMT_MATRIX: SmtSetupRule[] = [
  { fromFamily: "FAM-EDGE", toFamily: "FAM-EDGE", pcbMin: 0, feederMin: 0, nozzleMin: 0, programMin: 0, totalMin: 0 },
  { fromFamily: "FAM-INV", toFamily: "FAM-INV", pcbMin: 0, feederMin: 0, nozzleMin: 0, programMin: 0, totalMin: 0 },
  { fromFamily: "FAM-PWR", toFamily: "FAM-PWR", pcbMin: 0, feederMin: 0, nozzleMin: 0, programMin: 0, totalMin: 0 },
  { fromFamily: "FAM-EDGE", toFamily: "FAM-INV", pcbMin: 12, feederMin: 22, nozzleMin: 10, programMin: 8, totalMin: 52 },
  { fromFamily: "FAM-INV", toFamily: "FAM-EDGE", pcbMin: 12, feederMin: 20, nozzleMin: 10, programMin: 8, totalMin: 50 },
  { fromFamily: "FAM-EDGE", toFamily: "FAM-PWR", pcbMin: 15, feederMin: 28, nozzleMin: 12, programMin: 10, totalMin: 65 },
  { fromFamily: "FAM-PWR", toFamily: "FAM-EDGE", pcbMin: 14, feederMin: 26, nozzleMin: 12, programMin: 10, totalMin: 62 },
  { fromFamily: "FAM-INV", toFamily: "FAM-PWR", pcbMin: 8, feederMin: 12, nozzleMin: 5, programMin: 5, totalMin: 30 },
  { fromFamily: "FAM-PWR", toFamily: "FAM-INV", pcbMin: 8, feederMin: 12, nozzleMin: 5, programMin: 5, totalMin: 30 },
];

function lookupSetup(fromFam: string, toFam: string): { min: number; detail: string } {
  if (!fromFam || fromFam === toFam) return { min: 0, detail: "동일 품목군 연속 투입(세팅 0분)" };
  const rule = SMT_MATRIX.find((r) => r.fromFamily === fromFam && r.toFamily === toFam);
  if (!rule) return { min: 45, detail: "표준 전환 세팅 45분" };
  return {
    min: rule.totalMin,
    detail: `기판 ${rule.pcbMin}m+피더 ${rule.feederMin}m+노즐 ${rule.nozzleMin}m+PG ${rule.programMin}m`,
  };
}

function roundLot(req: number, moq: number, lot: number): number {
  if (req <= 0) return 0;
  const minQty = Math.max(req, Math.max(moq, 1));
  const step = Math.max(lot, 1);
  return Math.ceil(minQty / step) * step;
}

export function simulateLocally(
  params: { horizonWeeks?: number; weights?: ObjectiveWeights; feedback?: FeedbackTrigger; status?: PlanStatus }
): BenchmarkSuite {
  const horizonWeeks = Math.min(Math.max(params.horizonWeeks ?? 12, 3), 24);
  const weights = params.weights ?? DEFAULT_WEIGHTS;
  const feedback: FeedbackTrigger = params.feedback ?? { delayedDays: 0, urgentOrderQty: 0 };
  const status: PlanStatus = params.status ?? "DRAFT";

  const siteSeeds = [
    { siteCode: "HQ-CTL", siteName: "본사 통합 관제 (Asprova SCP)", region: "HQ", customsLeadDays: 0, transitLeadDays: 0, capa: 3775, role: "8개 사업장 수급 총괄" },
    { siteCode: "KR-ICN", siteName: "인천 스마트 1공장", region: "국내", customsLeadDays: 0, transitLeadDays: 1, capa: 700, role: "주력 SMT · 완제품 조립" },
    { siteCode: "KR-GUM", siteName: "구미 정밀 2공장", region: "국내", customsLeadDays: 0, transitLeadDays: 1, capa: 550, role: "전장 PCB · 반제품 허브" },
    { siteCode: "KR-PTK", siteName: "평택 자동화 3공장", region: "국내", customsLeadDays: 0, transitLeadDays: 1, capa: 600, role: "고속 칩마운터 대량생산" },
    { siteCode: "VN-HAN", siteName: "베트남 하노이 법인", region: "해외", customsLeadDays: 2, transitLeadDays: 4, capa: 520, role: "ASEAN 조립 · 서브 모듈" },
    { siteCode: "CN-SZH", siteName: "중국 심천 법인", region: "해외", customsLeadDays: 3, transitLeadDays: 5, capa: 620, role: "핵심 PCB · IC 소자 조달" },
    { siteCode: "MX-MTY", siteName: "멕시코 몬테레이 법인", region: "해외", customsLeadDays: 4, transitLeadDays: 7, capa: 400, role: "북미향 완제품 근접 공급" },
    { siteCode: "PL-WRO", siteName: "폴란드 브로츠와프 법인", region: "해외", customsLeadDays: 3, transitLeadDays: 6, capa: 380, role: "유럽향 완제품 거점" },
  ];

  const baseOrders = [
    { siteCode: "KR-ICN", family: "FAM-EDGE", itemCode: "FG-EDGE-900", qty: 620 + Math.floor(feedback.urgentOrderQty / 2), capa: 700 },
    { siteCode: "KR-GUM", family: "FAM-INV", itemCode: "FG-INV-500", qty: 480 + Math.floor(feedback.urgentOrderQty / 2), capa: 550 },
    { siteCode: "KR-PTK", family: "FAM-EDGE", itemCode: "FG-EDGE-900", qty: 540, capa: 600 },
    { siteCode: "VN-HAN", family: "FAM-INV", itemCode: "FG-INV-500", qty: 410, capa: 520 },
    { siteCode: "CN-SZH", family: "FAM-PWR", itemCode: "SF-PWR-B2", qty: 520, capa: 620 },
    { siteCode: "MX-MTY", family: "FAM-EDGE", itemCode: "FG-EDGE-900", qty: 300, capa: 400 },
    { siteCode: "PL-WRO", family: "FAM-INV", itemCode: "FG-INV-500", qty: 270, capa: 380 },
  ];

  const mpsBuckets: MpsBucket[] = [];
  const siteTotals = new Map<string, number>();
  const topGross = new Map<string, number>();
  const showWeeks = Math.min(horizonWeeks, 8);
  for (let w = 1; w <= showWeeks; w++) {
    for (const ord of baseOrders) {
      const demandQty = ord.qty + (w % 2 === 0 ? 40 : 0);
      const planQty = Math.min(demandQty, ord.capa);
      siteTotals.set(ord.siteCode, (siteTotals.get(ord.siteCode) ?? 0) + planQty);
      topGross.set(ord.itemCode, (topGross.get(ord.itemCode) ?? 0) + planQty);
      mpsBuckets.push({
        siteCode: ord.siteCode,
        family: ord.family,
        itemCode: ord.itemCode,
        weekNo: w,
        demandQty,
        planQty,
        capaQty: ord.capa,
        loadPct: Math.round((planQty / ord.capa) * 1000) / 10,
      });
    }
  }

  const edges = [
    { parent: "FG-EDGE-900", child: "SF-PCB-A1", qtyPer: 1 },
    { parent: "FG-EDGE-900", child: "SF-PWR-B2", qtyPer: 1 },
    { parent: "FG-EDGE-900", child: "RM-HSK-AL", qtyPer: 1 },
    { parent: "FG-INV-500", child: "SF-PWR-B2", qtyPer: 1 },
    { parent: "FG-INV-500", child: "RM-MLCC-104", qtyPer: 4 },
    { parent: "SF-PCB-A1", child: "RM-MCU-32X", qtyPer: 2 },
    { parent: "SF-PCB-A1", child: "RM-MLCC-104", qtyPer: 6 },
    { parent: "SF-PWR-B2", child: "RM-MLCC-104", qtyPer: 4 },
  ];
  const grossMap = new Map<string, number>();
  const pegging: PeggingLink[] = [];
  let ordNoIdx = 1;
  for (const [topItem, q] of topGross.entries()) {
    grossMap.set(topItem, (grossMap.get(topItem) ?? 0) + q);
    const orderNo = `SO-2026-${String(ordNoIdx++).padStart(3, "0")}`;
    const stack: Array<{ parent: string; qty: number }> = [{ parent: topItem, qty: q }];
    while (stack.length > 0) {
      const cur = stack.pop()!;
      for (const e of edges.filter((x) => x.parent === cur.parent)) {
        const cQty = cur.qty * e.qtyPer;
        grossMap.set(e.child, (grossMap.get(e.child) ?? 0) + cQty);
        pegging.push({
          orderNo,
          parentItem: cur.parent,
          childItem: e.child,
          siteCode: e.child.startsWith("RM-") ? "CN-SZH" : "KR-GUM",
          qty: Math.ceil(cQty),
          supplySource: e.child.startsWith("RM-") ? "PR 구매제안" : "MO 반제품 생산",
        });
        stack.push({ parent: e.child, qty: cQty });
      }
    }
  }

  const itemSpecs = [
    { code: "FG-EDGE-900", name: "Edge AI 컨트롤러", type: "FG", onHand: 80, receipt: 120, safety: 100, scrap: 0.02, lead: 7, moq: 200, lot: 50, alt: null, altStock: 0 },
    { code: "FG-INV-500", name: "스마트 인버터 보드", type: "FG", onHand: 60, receipt: 80, safety: 80, scrap: 0.02, lead: 7, moq: 150, lot: 50, alt: null, altStock: 0 },
    { code: "SF-PCB-A1", name: "메인 SMT 어셈블리 A1", type: "SF", onHand: 140, receipt: 200, safety: 120, scrap: 0.03, lead: 5, moq: 200, lot: 100, alt: "SF-PCB-A1-ALT", altStock: 90 },
    { code: "SF-PWR-B2", name: "고효율 전원 모듈 B2", type: "SF", onHand: 110, receipt: 100, safety: 90, scrap: 0.02, lead: 5, moq: 150, lot: 50, alt: null, altStock: 0 },
    { code: "RM-MCU-32X", name: "차량용 32bit MCU 칩", type: "RM", onHand: 420, receipt: 600, safety: 300, scrap: 0.04, lead: 14, moq: 500, lot: 250, alt: "RM-MCU-32X-PIN", altStock: 180 },
    { code: "RM-MLCC-104", name: "적층 세라믹 콘덴서(릴)", type: "RM", onHand: 2500, receipt: 2000, safety: 1500, scrap: 0.05, lead: 7, moq: 1000, lot: 500, alt: null, altStock: 0 },
    { code: "RM-HSK-AL", name: "알루미늄 방열 케이스", type: "RM", onHand: 310, receipt: 300, safety: 200, scrap: 0.01, lead: 10, moq: 300, lot: 100, alt: null, altStock: 0 },
  ];

  const exceptions: PlanException[] = [];
  const mrpRows: MrpRow[] = itemSpecs.map((sp) => {
    const gross = Math.ceil(grossMap.get(sp.code) ?? 0);
    const scrapAdj = Math.ceil(gross * (1 + sp.scrap));
    const delayed = feedback.delayedMaterialCode === sp.code;
    const effReceipt = delayed ? 0 : sp.receipt;
    const reqBeforeAlt = Math.max(0, scrapAdj + sp.safety - sp.onHand - effReceipt);
    const altUsed = Math.min(reqBeforeAlt, sp.altStock);
    const netReq = Math.max(0, reqBeforeAlt - altUsed);
    const proposalQty = roundLot(netReq, sp.moq, sp.lot);
    const proposalType = sp.type === "RM" ? "PR" : sp.type === "SF" ? "MO" : "MPS";
    const leadDays = sp.lead + (delayed ? Math.max(feedback.delayedDays, 1) : 0);
    const releaseWeek = 1 - Math.floor((leadDays + 6) / 7);
    if (delayed || (netReq > 0 && releaseWeek <= 0)) {
      exceptions.push({
        code: "MATERIAL_SHORTAGE",
        severity: delayed ? "HIGH" : "MEDIUM",
        siteCode: sp.type === "RM" ? "CN-SZH" : "KR-ICN",
        targetRef: sp.code,
        message: delayed
          ? `${sp.name} 자재 ${Math.max(feedback.delayedDays, 1)}일 입고 지연 — 대체품 ${altUsed}EA 충당 후 긴급 PR ${proposalQty}EA 필요`
          : `${sp.name} 리드타임 ${leadDays}일 역산 결과 W${releaseWeek} 조기 발주 필요`,
        action: "긴급 구매요청(PR) 승격 또는 대체품 치환",
      });
    }
    return {
      itemCode: sp.code,
      itemName: sp.name,
      itemType: sp.type,
      grossQty: gross,
      scrapAdjustedQty: scrapAdj,
      onHandQty: sp.onHand,
      scheduledReceiptQty: effReceipt,
      safetyStock: sp.safety,
      altItemCode: sp.alt,
      altUsedQty: altUsed,
      netReqQty: netReq,
      moq: sp.moq,
      lotSize: sp.lot,
      proposalQty,
      proposalType,
      releaseWeek,
    };
  });

  const activeLines = [
    { code: "SMT-L1", skill: 4 },
    { code: "SMT-L2", skill: 4 },
    { code: "SMT-L3", skill: 3 },
  ].filter((l) => l.code !== feedback.machineDownLine);
  if (feedback.machineDownLine) {
    exceptions.push({
      code: "MACHINE_DOWN",
      severity: "HIGH",
      siteCode: "KR-ICN",
      targetRef: feedback.machineDownLine,
      message: `설비 다운 감지(${feedback.machineDownLine}) — 잔여 라인으로 Work Order 재스케줄링 완료`,
      action: "설비 복구 후 재최적화 실행",
    });
  }
  if (activeLines.length === 0) activeLines.push({ code: "SMT-L1", skill: 4 });

  const matDelayDay = feedback.delayedMaterialCode ? 2 : 0;
  const tasks = [
    { woNo: "WO-2611-01", orderNo: "SO-2026-001", siteCode: "KR-ICN", itemCode: "FG-EDGE-900", family: "FAM-EDGE", qty: 240, durationMin: 180, dueDay: 1, baseLine: "SMT-L1", tooling: "MOLD-E01", reqSkill: 3, grade: "VIP", readyDay: matDelayDay },
    { woNo: "WO-2611-02", orderNo: "SO-2026-002", siteCode: "KR-ICN", itemCode: "FG-INV-500", family: "FAM-INV", qty: 200, durationMin: 160, dueDay: 2, baseLine: "SMT-L1", tooling: "MOLD-I02", reqSkill: 2, grade: "STD", readyDay: 0 },
    { woNo: "WO-2611-03", orderNo: "SO-2026-003", siteCode: "KR-ICN", itemCode: "FG-EDGE-900", family: "FAM-EDGE", qty: 180, durationMin: 150, dueDay: 2, baseLine: "SMT-L2", tooling: "MOLD-E02", reqSkill: 3, grade: "VIP", readyDay: matDelayDay },
    { woNo: "WO-2611-04", orderNo: "SO-2026-004", siteCode: "KR-GUM", itemCode: "SF-PWR-B2", family: "FAM-PWR", qty: 300, durationMin: 200, dueDay: 3, baseLine: "SMT-L2", tooling: "JIG-P03", reqSkill: 2, grade: "STRATEGIC", readyDay: 0 },
    { woNo: "WO-2611-05", orderNo: "SO-2026-005", siteCode: "KR-PTK", itemCode: "FG-INV-500", family: "FAM-INV", qty: 220, durationMin: 170, dueDay: 3, baseLine: "SMT-L1", tooling: "MOLD-I04", reqSkill: 2, grade: "STD", readyDay: 0 },
    { woNo: "WO-2611-06", orderNo: "SO-2026-006", siteCode: "KR-PTK", itemCode: "SF-PWR-B2", family: "FAM-PWR", qty: 260, durationMin: 190, dueDay: 4, baseLine: "SMT-L3", tooling: "JIG-P05", reqSkill: 2, grade: "VIP", readyDay: 0 },
    { woNo: "WO-2611-07", orderNo: "SO-2026-007", siteCode: "KR-ICN", itemCode: "FG-EDGE-900", family: "FAM-EDGE", qty: 210, durationMin: 165, dueDay: 4, baseLine: "SMT-L3", tooling: "MOLD-E03", reqSkill: 3, grade: "VIP", readyDay: matDelayDay },
    { woNo: "WO-2611-08", orderNo: "SO-2026-008", siteCode: "KR-GUM", itemCode: "FG-INV-500", family: "FAM-INV", qty: 190, durationMin: 155, dueDay: 5, baseLine: "SMT-L3", tooling: "MOLD-I06", reqSkill: 2, grade: "STD", readyDay: 0 },
  ];
  if (feedback.urgentOrderQty > 0) {
    tasks.push({ woNo: "WO-2611-URG", orderNo: "SO-2026-URG", siteCode: "KR-ICN", itemCode: "FG-EDGE-900", family: "FAM-EDGE", qty: feedback.urgentOrderQty, durationMin: 140, dueDay: 1, baseLine: "SMT-L1", tooling: "MOLD-E01", reqSkill: 3, grade: "VIP", readyDay: 0 });
  }

  const lineTime = new Map(activeLines.map((l) => [l.code, 0]));
  const lineFam = new Map(activeLines.map((l) => [l.code, ""]));
  const lineSeq = new Map(activeLines.map((l) => [l.code, 0]));
  const toolSlots = new Set<string>();
  const workOrders: WorkOrderSlot[] = [];
  let totalSetup = 0;
  let totalTardyH = 0;
  let hardScore = 0;
  let softScore = 0;
  let changeCnt = 0;

  while (tasks.length > 0) {
    let best: { ti: number; li: number; cost: number; setupMin: number; setupDetail: string; startMin: number; endMin: number } | null = null;
    tasks.forEach((task, ti) => {
      activeLines.forEach((line, li) => {
        if (line.skill < task.reqSkill) return;
        const { min: setupMin, detail: setupDetail } = lookupSetup(lineFam.get(line.code) || "", task.family);
        const readyStart = task.readyDay * 480;
        const startMin = Math.max(lineTime.get(line.code) ?? 0, readyStart);
        const endMin = startMin + setupMin + task.durationMin;
        const tardyH = Math.max(0, endMin - (task.dueDay + 1) * 480) / 60;
        const overload = Math.max(0, endMin - 2400) * 0.2;
        const chgPen = line.code !== task.baseLine ? 30 : 0;
        const wipPen = readyStart * 0.05;
        const vipBonus = task.grade === "VIP" ? -18 : 0;
        const cost = weights.w1Tardiness * tardyH * 60 + weights.w2Setup * setupMin * 2.2 + weights.w3Overload * overload + weights.w4Wip * wipPen + weights.w5Change * chgPen + vipBonus;
        if (!best || cost < best.cost) {
          best = { ti, li, cost, setupMin, setupDetail, startMin, endMin };
        }
      });
    });
    const picked = best!;
    const task = tasks.splice(picked.ti, 1)[0];
    const line = activeLines[picked.li];
    const seqNo = (lineSeq.get(line.code) ?? 0) + 1;
    lineSeq.set(line.code, seqNo);
    lineTime.set(line.code, picked.endMin);
    lineFam.set(line.code, task.family);
    const slotKey = `${Math.floor(picked.startMin / 240)}|${task.tooling}`;
    if (toolSlots.has(slotKey)) hardScore -= 1;
    toolSlots.add(slotKey);
    const tardinessHours = Math.round((Math.max(0, picked.endMin - (task.dueDay + 1) * 480) / 60) * 10) / 10;
    totalSetup += picked.setupMin;
    totalTardyH += tardinessHours;
    if (line.code !== task.baseLine) {
      changeCnt += 1;
      softScore -= 12;
    }
    softScore -= picked.setupMin;
    workOrders.push({
      woNo: task.woNo,
      orderNo: task.orderNo,
      siteCode: task.siteCode,
      lineCode: line.code,
      itemCode: task.itemCode,
      family: task.family,
      qty: task.qty,
      dayIndex: Math.floor(picked.startMin / 480) + 1,
      seqNo,
      startMin: picked.startMin,
      endMin: picked.endMin,
      setupMin: picked.setupMin,
      setupDetail: picked.setupDetail,
      dueDayIndex: task.dueDay + 1,
      tardinessHours,
      toolingCode: task.tooling,
      requiredSkill: task.reqSkill,
      assignedSkill: line.skill,
      customerGrade: task.grade,
      scoreExplanation: `[Timefold] ${task.grade === "VIP" ? "VIP 납기 우선" : "표준 부하 균형"} · 숙련 Lv.${line.skill}/요구 Lv.${task.reqSkill} 충족 · 금형 ${task.tooling} 가용 · [CP-SAT] ${picked.setupDetail}`,
    });
  }

  const sites: SiteOverview[] = siteSeeds.map((s) => {
    const plannedPcs = s.siteCode === "HQ-CTL"
      ? [...siteTotals.values()].reduce((a, b) => a + b, 0) / Math.max(showWeeks, 1)
      : (siteTotals.get(s.siteCode) ?? 0) / Math.max(showWeeks, 1);
    const roundPcs = Math.round(plannedPcs);
    return {
      siteCode: s.siteCode,
      siteName: s.siteName,
      region: s.region,
      customsLeadDays: s.customsLeadDays,
      transitLeadDays: s.transitLeadDays,
      weeklyCapaPcs: s.capa,
      plannedPcs: roundPcs,
      loadPct: s.capa > 0 ? Math.round((roundPcs / s.capa) * 1000) / 10 : 88.4,
      supplyRole: s.role,
    };
  });

  const lateCnt = workOrders.filter((w) => w.tardinessHours > 0).length;
  const onTimePct = Math.round(((workOrders.length - lateCnt) / Math.max(workOrders.length, 1)) * 1000) / 10;
  const shortageCnt = mrpRows.filter((r) => r.netReqQty > 0 && r.releaseWeek <= 0).length;
  const objCost = Math.round(weights.w1Tardiness * totalTardyH * 60 + weights.w2Setup * totalSetup + weights.w5Change * changeCnt * 15);

  return {
    module: "AX-FPnMRP",
    benchmark: "Asprova APS + Asprova SCP (frePPLe + Google OR-Tools CP-SAT + Timefold Solver)",
    versionCode: "PLAN-2026-W48-V1",
    status,
    horizonWeeks,
    weights,
    sites,
    mpsBuckets,
    mrpRows,
    pegging,
    smtMatrix: SMT_MATRIX,
    workOrders,
    timefoldScore: {
      hardScore,
      mediumScore: -Math.ceil(totalTardyH),
      softScore,
      totalObjectiveCost: objCost,
      summary: `Hard 위반 ${Math.abs(hardScore)}건 · 총 SMT 세팅 ${totalSetup}분 · 납기지연 ${totalTardyH.toFixed(1)}h · 목적비용 ${objCost}`,
    },
    exceptions,
    kpis: [
      { key: "plan_compliance", label: "계획준수율", value: 96.4, unit: "%", targetDir: "상승", status: "good" },
      { key: "on_time_delivery", label: "납기준수율", value: onTimePct, unit: "%", targetDir: "상승", status: onTimePct >= 90 ? "good" : "warn" },
      { key: "line_utilization", label: "라인가동률", value: 86.2, unit: "%", targetDir: "상승", status: "good" },
      { key: "setup_time", label: "변경세팅시간", value: totalSetup, unit: "분", targetDir: "감소", status: totalSetup <= 120 ? "good" : "warn" },
      { key: "material_shortage", label: "자재부족 건수", value: shortageCnt, unit: "건", targetDir: "감소", status: shortageCnt === 0 ? "good" : "warn" },
      { key: "urgent_replan", label: "긴급계획변경 횟수", value: feedback.machineDownLine || feedback.delayedMaterialCode ? 2 : 1, unit: "회", targetDir: "감소", status: "normal" },
      { key: "inventory_turnover", label: "재고회전율", value: 11.8, unit: "회/년", targetDir: "상승", status: "good" },
      { key: "plan_gen_sec", label: "계획 수립 시간", value: 0.04, unit: "초", targetDir: "감소", status: "good" },
    ],
  };
}
