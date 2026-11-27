// Asprova APS+SCP 벤치마크 기반 3-Tier(frePPLe+OR-Tools+Timefold) 통합 관제 워크벤치 화면이다.
"use client";

import { useEffect, useMemo, useState } from "react";
import { Badge, Card, PageTitle } from "@/components/ui";
import {
  DEFAULT_WEIGHTS,
  RUST_API_BASE,
  simulateLocally,
  type BenchmarkSuite,
  type FeedbackTrigger,
  type ObjectiveWeights,
  type PlanStatus,
  type WorkOrderSlot,
} from "@/lib/aps-engine";

const STATUS_STEPS: Array<{ key: PlanStatus; label: string; desc: string }> = [
  { key: "DRAFT", label: "Draft (자동생성)", desc: "초기 MPS·MRP·WO" },
  { key: "SIMULATION", label: "Simulation (What-If)", desc: "가중치·예외 시뮬레이션" },
  { key: "APPROVED", label: "Approved (합의승인)", desc: "영업·생산·구매 합의" },
  { key: "RELEASED", label: "Released (ERP/MES 배포)", desc: "PR/WO 확정 전송" },
];

export default function ApsWorkbenchPage() {
  const [horizonWeeks, setHorizonWeeks] = useState(12);
  const [weights, setWeights] = useState<ObjectiveWeights>(DEFAULT_WEIGHTS);
  const [feedback, setFeedback] = useState<FeedbackTrigger>({ delayedDays: 0, urgentOrderQty: 0 });
  const [suite, setSuite] = useState<BenchmarkSuite>(() => simulateLocally({}));
  const [activeTab, setActiveTab] = useState<"tier1" | "tier2" | "tier3">("tier2");
  const [selectedWo, setSelectedWo] = useState<WorkOrderSlot | null>(null);
  const [backendSource, setBackendSource] = useState<"rust" | "local">("local");

  useEffect(() => {
    let alive = true;
    fetch(`${RUST_API_BASE}/benchmark-suite`, { signal: AbortSignal.timeout(1200) })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((res) => {
        if (alive && res?.data) {
          setSuite(res.data);
          setBackendSource("rust");
          setSelectedWo(res.data.workOrders?.[0] ?? null);
        }
      })
      .catch(() => {
        if (alive) setSelectedWo(suite.workOrders[0] ?? null);
      });
    return () => { alive = false; };
  }, []);

  // STD-UI-09 상단 공통 공지·알람 센터로 계획 예외 실시간 연계
  useEffect(() => {
    const win = window as Window & {
      AX_NOTIFICATIONS?: Array<Record<string, string>>;
      AXCommon?: { refreshNotifications?: () => void };
    };
    win.AX_NOTIFICATIONS = suite.exceptions.map((ex, i) => ({
      id: `fpnmrp-ex-${i}`,
      kind: "alarm",
      tag: ex.severity === "HIGH" ? "긴급예외" : "계획경고",
      title: `[${ex.siteCode}] ${ex.targetRef} · ${ex.code}`,
      desc: `${ex.message} → ${ex.action}`,
      time: "실시간",
      url: "/aps",
    }));
    win.AXCommon?.refreshNotifications?.();
  }, [suite.exceptions]);

  async function runSimulation(
    nextWeights: ObjectiveWeights = weights,
    nextHorizon: number = horizonWeeks,
    nextFeedback: FeedbackTrigger = feedback
  ) {
    setWeights(nextWeights);
    setHorizonWeeks(nextHorizon);
    setFeedback(nextFeedback);
    try {
      const resp = await fetch(`${RUST_API_BASE}/simulate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          versionCode: suite.versionCode,
          horizonWeeks: nextHorizon,
          weights: nextWeights,
          feedback: nextFeedback,
        }),
        signal: AbortSignal.timeout(1500),
      });
      if (resp.ok) {
        const json = await resp.json();
        if (json?.data) {
          setSuite(json.data);
          setBackendSource("rust");
          setSelectedWo(json.data.workOrders?.[0] ?? null);
          return;
        }
      }
    } catch {
      // Rust API 미기동 시 동일 수리 모델로 즉시 로컬 계산
    }
    const local = simulateLocally({
      horizonWeeks: nextHorizon,
      weights: nextWeights,
      feedback: nextFeedback,
      status: "SIMULATION",
    });
    setSuite(local);
    setBackendSource("local");
    setSelectedWo(local.workOrders[0] ?? null);
  }

  async function transitionStatus(targetStatus: PlanStatus) {
    try {
      const resp = await fetch(`${RUST_API_BASE}/versions/transition`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetStatus, approvedBy: "PLAN_ADMIN" }),
        signal: AbortSignal.timeout(1500),
      });
      if (resp.ok) {
        const json = await resp.json();
        if (json?.data) {
          setSuite(json.data);
          setBackendSource("rust");
          return;
        }
      }
    } catch {
      // 오프라인 상태 전환
    }
    setSuite((prev) => ({ ...prev, status: targetStatus }));
  }

  const lines = useMemo(() => {
    const map = new Map<string, WorkOrderSlot[]>();
    for (const wo of suite.workOrders) {
      const list = map.get(wo.lineCode) ?? [];
      list.push(wo);
      map.set(wo.lineCode, list);
    }
    return [...map.entries()];
  }, [suite.workOrders]);

  const maxSpan = useMemo(
    () => Math.max(960, ...suite.workOrders.map((w) => w.endMin + 40)),
    [suite.workOrders]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <PageTitle>Asprova APS · SCP 3-Tier 통합 관제 ({suite.versionCode})</PageTitle>
          <p className="text-xs text-gray-500">
            기준선 {suite.benchmark} · 엔진 연결{" "}
            <Badge color={backendSource === "rust" ? "green" : "blue"}>
              {backendSource === "rust" ? "Rust :4140 실시간" : "Rust 동형 로컬 시뮬레이터"}
            </Badge>
          </p>
        </div>

        {/* 4단계 계획 버전 상태머신 */}
        <div className="flex flex-wrap items-center gap-1.5 bg-white border rounded-lg p-1.5 shadow-sm">
          {STATUS_STEPS.map((step) => {
            const active = suite.status === step.key;
            return (
              <button
                key={step.key}
                type="button"
                onClick={() => transitionStatus(step.key)}
                title={step.desc}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition ${
                  active ? "bg-blue-600 text-white" : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                {step.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 8대 성공 KPI 카드 그리드 */}
      <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
        {suite.kpis.map((k) => (
          <Card key={k.key}>
            <div className="flex items-center justify-between text-xs text-gray-500">
              <span>{k.label}</span>
              <Badge color={k.status === "good" ? "green" : k.status === "warn" ? "amber" : "blue"}>
                목표 {k.targetDir}
              </Badge>
            </div>
            <div className="text-2xl font-bold mt-1">
              {k.value.toLocaleString()}{" "}
              <span className="text-xs font-normal text-gray-500">{k.unit}</span>
            </div>
          </Card>
        ))}
      </div>

      {/* 시나리오 가중치(w1~w5) & 실행 피드백 제어 바 */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="text-sm font-bold">목적함수 가중치(w1~w5) 및 현장 예외 What-If 시뮬레이션</h2>
            <p className="text-xs text-gray-500">{suite.timefoldScore.summary}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              className="px-2.5 py-1 text-xs font-semibold rounded border hover:bg-blue-50"
              onClick={() =>
                runSimulation({ w1Tardiness: 0.75, w2Setup: 0.10, w3Overload: 0.08, w4Wip: 0.04, w5Change: 0.03 })
              }
            >
              긴급납기 우선 모드
            </button>
            <button
              type="button"
              className="px-2.5 py-1 text-xs font-semibold rounded border hover:bg-amber-50"
              onClick={() =>
                runSimulation({ w1Tardiness: 0.10, w2Setup: 0.70, w3Overload: 0.10, w4Wip: 0.05, w5Change: 0.05 })
              }
            >
              SMT 세팅 최소 모드
            </button>
            <button
              type="button"
              className="px-2.5 py-1 text-xs font-semibold rounded border border-red-200 text-red-700 hover:bg-red-50"
              onClick={() =>
                runSimulation(weights, horizonWeeks, { ...feedback, machineDownLine: "SMT-L2" })
              }
            >
              SMT-L2 설비다운 트리거
            </button>
            <button
              type="button"
              className="px-2.5 py-1 text-xs font-semibold rounded border border-amber-200 text-amber-700 hover:bg-amber-50"
              onClick={() =>
                runSimulation(weights, horizonWeeks, { ...feedback, delayedMaterialCode: "RM-MCU-32X", delayedDays: 5 })
              }
            >
              MCU 자재 5일 지연
            </button>
            <button
              type="button"
              className="px-2.5 py-1 text-xs font-semibold rounded border hover:bg-gray-100"
              onClick={() =>
                runSimulation(DEFAULT_WEIGHTS, 12, { machineDownLine: null, delayedMaterialCode: null, delayedDays: 0, urgentOrderQty: 0 })
              }
            >
              기본값 초기화
            </button>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-5 text-xs">
          {[
            { k: "w1Tardiness" as const, label: "w1 납기지연" },
            { k: "w2Setup" as const, label: "w2 변경세팅" },
            { k: "w3Overload" as const, label: "w3 병목부하" },
            { k: "w4Wip" as const, label: "w4 재고·WIP" },
            { k: "w5Change" as const, label: "w5 계획변경" },
          ].map((item) => (
            <label key={item.k} className="block bg-gray-50 p-2 rounded border">
              <div className="flex justify-between font-semibold mb-1">
                <span>{item.label}</span>
                <span>{weights[item.k].toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={weights[item.k]}
                onChange={(e) => {
                  const next = { ...weights, [item.k]: Number(e.target.value) };
                  runSimulation(next);
                }}
                className="w-full"
              />
            </label>
          ))}
        </div>
      </Card>

      {/* 3-Tier 엔진 전환 탭 */}
      <div className="flex flex-wrap gap-2 border-b pb-2">
        <button
          type="button"
          onClick={() => setActiveTab("tier1")}
          className={`px-3 py-1.5 text-xs font-bold rounded ${activeTab === "tier1" ? "bg-blue-600 text-white" : "bg-white border text-gray-700"}`}
        >
          Tier 1 · frePPLe (주간 MPS · MRP · 8개 사업장 SCP)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("tier2")}
          className={`px-3 py-1.5 text-xs font-bold rounded ${activeTab === "tier2" ? "bg-blue-600 text-white" : "bg-white border text-gray-700"}`}
        >
          Tier 2 · OR-Tools CP-SAT (Daily 2주 WO 간트 · SMT Matrix)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("tier3")}
          className={`px-3 py-1.5 text-xs font-bold rounded ${activeTab === "tier3" ? "bg-blue-600 text-white" : "bg-white border text-gray-700"}`}
        >
          Tier 3 · Timefold (제약 점수 설명 · 예외 {suite.exceptions.length}건)
        </button>
      </div>

      {/* Tier 1: frePPLe MPS + MRP + 8 Sites + Pegging */}
      {activeTab === "tier1" && (
        <div className="space-y-4">
          <Card>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold">8개 사업장(본사 1 + 국내 3 + 해외 4) Asprova SCP 수급 밸런스</h3>
              <div className="flex items-center gap-2 text-xs">
                <span>계획 지평</span>
                {[8, 12, 24].map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => runSimulation(weights, w)}
                    className={`px-2 py-0.5 rounded border ${horizonWeeks === w ? "bg-blue-600 text-white" : ""}`}
                  >
                    {w}주
                  </button>
                ))}
              </div>
            </div>
            <div className="grid gap-2 md:grid-cols-4 text-xs">
              {suite.sites.map((s) => (
                <div key={s.siteCode} className="p-2.5 border rounded bg-gray-50">
                  <div className="flex justify-between font-bold">
                    <span>{s.siteCode} · {s.siteName}</span>
                    <Badge color={s.region === "국내" ? "blue" : s.region === "해외" ? "amber" : "green"}>{s.region}</Badge>
                  </div>
                  <div className="text-gray-500 mt-1">{s.supplyRole}</div>
                  <div className="mt-1.5 flex justify-between">
                    <span>계획/CAPA {s.plannedPcs}/{s.weeklyCapaPcs}</span>
                    <strong className={s.loadPct > 95 ? "text-red-600" : "text-blue-700"}>{s.loadPct}%</strong>
                  </div>
                  <div className="text-gray-500 mt-0.5">물류 {s.transitLeadDays}일 · 통관 {s.customsLeadDays}일</div>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <h3 className="text-sm font-bold mb-2">frePPLe 다단계 BOM 순소요(Netting) · 대체품 · MOQ · PR 제안</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b bg-gray-50 text-left">
                    <th className="p-2">품목코드</th>
                    <th className="p-2">유형</th>
                    <th className="p-2 text-right">총소요(스크랩포함)</th>
                    <th className="p-2 text-right">현재고+입고예정</th>
                    <th className="p-2 text-right">안전재고</th>
                    <th className="p-2 text-right">대체품 충당</th>
                    <th className="p-2 text-right">순소요</th>
                    <th className="p-2 text-right">제안(MOQ/LOT)</th>
                    <th className="p-2">발주주차</th>
                  </tr>
                </thead>
                <tbody>
                  {suite.mrpRows.map((r) => (
                    <tr key={r.itemCode} className="border-b hover:bg-gray-50">
                      <td className="p-2 font-mono">{r.itemCode} <span className="text-gray-500">{r.itemName}</span></td>
                      <td className="p-2"><Badge color="blue">{r.itemType}</Badge></td>
                      <td className="p-2 text-right">{r.scrapAdjustedQty.toLocaleString()}</td>
                      <td className="p-2 text-right">{(r.onHandQty + r.scheduledReceiptQty).toLocaleString()}</td>
                      <td className="p-2 text-right">{r.safetyStock.toLocaleString()}</td>
                      <td className="p-2 text-right text-emerald-700">{r.altUsedQty > 0 ? `${r.altUsedQty} (${r.altItemCode})` : "-"}</td>
                      <td className="p-2 text-right font-bold">{r.netReqQty.toLocaleString()}</td>
                      <td className="p-2 text-right font-bold text-blue-700">{r.proposalType} {r.proposalQty.toLocaleString()}</td>
                      <td className="p-2">W{r.releaseWeek}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card>
            <h3 className="text-sm font-bold mb-2">수주 ↔ 품목 ↔ 자재 Pegging 추적 링크 (상위 12건)</h3>
            <div className="grid gap-1.5 md:grid-cols-3 text-xs">
              {suite.pegging.slice(0, 12).map((p, idx) => (
                <div key={`${p.orderNo}-${idx}`} className="p-2 border rounded bg-gray-50 flex justify-between">
                  <span><b>{p.orderNo}</b> · {p.parentItem} → {p.childItem}</span>
                  <span className="text-blue-700 font-semibold">{p.qty.toLocaleString()} ({p.supplySource})</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* Tier 2: OR-Tools CP-SAT Gantt + SMT Setup Matrix */}
      {activeTab === "tier2" && (
        <div className="space-y-4">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-sm font-bold">Asprova 스타일 Daily 2주 라인별 Work Order 자원 간트 차트</h3>
              <span className="text-xs text-gray-500">파란 블록 작업시간 · 주황 블록 SMT 전환세팅 · 클릭 시 Timefold 배정 사유 확인</span>
            </div>
            <div className="space-y-3">
              {lines.map(([lineCode, wos]) => (
                <div key={lineCode} className="border rounded p-2.5 bg-gray-50">
                  <div className="flex items-center justify-between text-xs font-bold mb-1.5">
                    <span>라인 {lineCode} ({wos.length}건 WO)</span>
                    <span className="text-gray-500">누적 세팅 {wos.reduce((s, w) => s + w.setupMin, 0)}분</span>
                  </div>
                  <div className="relative h-12 bg-white border rounded overflow-hidden">
                    {wos.map((w) => {
                      const leftPct = (w.startMin / maxSpan) * 100;
                      const setupPct = (w.setupMin / maxSpan) * 100;
                      const runPct = ((w.endMin - w.startMin - w.setupMin) / maxSpan) * 100;
                      const selected = selectedWo?.woNo === w.woNo;
                      return (
                        <div key={w.woNo}>
                          {w.setupMin > 0 && (
                            <div
                              title={`SMT 전환세팅 ${w.setupMin}분 (${w.setupDetail})`}
                              style={{ left: `${leftPct}%`, width: `${Math.max(setupPct, 1)}%` }}
                              className="absolute top-1.5 bottom-1.5 bg-amber-400 text-[9px] text-amber-950 font-bold flex items-center justify-center overflow-hidden"
                            >
                              {w.setupMin}m
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedWo(w)}
                            title={`${w.woNo} ${w.itemCode} (${w.qty}EA)`}
                            style={{ left: `${leftPct + setupPct}%`, width: `${Math.max(runPct, 4)}%` }}
                            className={`absolute top-1.5 bottom-1.5 rounded-r px-1.5 text-[10px] font-bold text-white truncate transition ${
                              w.tardinessHours > 0 ? "bg-red-600" : w.customerGrade === "VIP" ? "bg-indigo-600" : "bg-blue-600"
                            } ${selected ? "ring-2 ring-yellow-400" : ""}`}
                          >
                            {w.woNo} ({w.family.replace("FAM-", "")})
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {selectedWo && (
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <h3 className="text-sm font-bold">선택 Work Order 상세 ({selectedWo.woNo} · {selectedWo.itemCode})</h3>
                <Badge color={selectedWo.tardinessHours > 0 ? "red" : "green"}>
                  {selectedWo.tardinessHours > 0 ? `지연 ${selectedWo.tardinessHours}h` : "납기 준수"}
                </Badge>
              </div>
              <p className="text-xs text-gray-700 bg-blue-50 border border-blue-200 rounded p-2.5">
                {selectedWo.scoreExplanation}
              </p>
            </Card>
          )}

          <Card>
            <h3 className="text-sm font-bold mb-2">SMT Setup Matrix (품목군 전환 세팅 소요 시간)</h3>
            <div className="grid gap-2 md:grid-cols-3 text-xs">
              {suite.smtMatrix.filter((r) => r.totalMin > 0).map((r) => (
                <div key={`${r.fromFamily}-${r.toFamily}`} className="p-2 border rounded bg-gray-50 flex justify-between">
                  <span><b>{r.fromFamily}</b> → <b>{r.toFamily}</b></span>
                  <span className="text-amber-700 font-bold">총 {r.totalMin}분 (피더 {r.feederMin}m · 노즐 {r.nozzleMin}m)</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* Tier 3: Timefold Constraints & Exceptions */}
      {activeTab === "tier3" && (
        <div className="space-y-4">
          <Card>
            <h3 className="text-sm font-bold mb-2">Timefold Solver 제약 점수 및 WO별 배정 사유 설명</h3>
            <div className="grid gap-2 md:grid-cols-3 text-xs mb-3">
              <div className="p-2.5 border rounded bg-emerald-50">
                <div className="text-gray-600">Hard 제약 점수 (금형·숙련·자재)</div>
                <div className="text-lg font-bold text-emerald-700">{suite.timefoldScore.hardScore}</div>
              </div>
              <div className="p-2.5 border rounded bg-blue-50">
                <div className="text-gray-600">Medium 제약 점수 (납기 지연)</div>
                <div className="text-lg font-bold text-blue-700">{suite.timefoldScore.mediumScore}</div>
              </div>
              <div className="p-2.5 border rounded bg-amber-50">
                <div className="text-gray-600">Soft 제약 점수 (SMT 세팅·라인변경)</div>
                <div className="text-lg font-bold text-amber-700">{suite.timefoldScore.softScore}</div>
              </div>
            </div>
            <div className="space-y-1.5 text-xs">
              {suite.workOrders.map((w) => (
                <div key={w.woNo} className="p-2 border rounded flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <strong className="font-mono">{w.woNo}</strong> ({w.lineCode} · Seq {w.seqNo}) — {w.scoreExplanation}
                  </div>
                  <Badge color={w.customerGrade === "VIP" ? "blue" : "gray"}>{w.customerGrade}</Badge>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <h3 className="text-sm font-bold mb-2">실행 예외 및 재스케줄링 권고 목록 ({suite.exceptions.length}건)</h3>
            <div className="space-y-2 text-xs">
              {suite.exceptions.map((ex, i) => (
                <div key={`${ex.code}-${i}`} className="p-2.5 border rounded bg-red-50/40 flex flex-wrap justify-between items-center gap-2">
                  <div>
                    <Badge color={ex.severity === "HIGH" ? "red" : "amber"}>{ex.code}</Badge>{" "}
                    <b className="ml-1">[{ex.siteCode}] {ex.targetRef}</b> — {ex.message}
                  </div>
                  <span className="text-blue-700 font-semibold">권고 {ex.action}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
