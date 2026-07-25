# DOMAIN CONTEXT (mrp)

## 도메인 목표
MRP 총소요량 전개. `src/lib/mrp.ts` (순수 함수)를 기반으로 화면 `/mrp` 및 export 기능 `/api/export/mrp` 제공. 리드타임 오프셋 없이 소요 주차 = 생산 주차로 계산.

## 범위
### [포함]
- MRP 총소요량 전개 로직 (`src/lib/mrp.ts`) 유지 및 확장.
- 화면 `/mrp` UI 및 관련 Server Actions (`src/actions/mrp.ts` 등).
- `/api/export/mrp` 경로 유지.

### [제외 - 기존 기능 연동 금지]
- 타 도메인 데이터(재고, 일별계획 등) 강제 변경

## 성공 지표 (전체)
- 기존 MRP 로직 정상 작동 및 테스트 통과
- 화면 `/mrp` 데이터 무결성 검증

---

## 표준 연계 (Platform Standard) — 2026-07-18

> 근거. 05 §3.2 데이터 소유권, 06 ADR. Event/API 계약은 제안(안)이다.

**표준 역할.** MRP 총소요·순소요 결과의 Owner다 (05 §3.2 MRP 결과). 소비자. MES(생산지시), 구매(ERP), SCM.

**스택 표준.** P1 수렴 대상이다 (MES·PP/MRP 수렴, 05 §5.3). `src/lib/mrp.ts` 순수 함수는 유지하되 표준 계약(REST/Event) 위로 노출한다.

**데이터 소유권.** Owner. MRP 결과. 소비(캐시 참조). 품목·BOM은 `mdm` 캐시(원천 PLM), 재고는 `inventory`(P2에 WMS 스냅샷), 수요·공급계획은 SCM.

**Event 계약(안).** 발행. `com.ax.ppmrp.mrp-result.calculated.v1`. 구독. `com.ax.scm.supply-plan.published.v1`, `com.ax.wms.stock.adjusted.v1`.

**공통 packages.** `@ax/auth`, `@ax/api-client`, `@ax/event-schema`, `@ax/design-system`, `@ax/config`.

**로드맵.** P1 수렴, P2 계획체인(Plan-to-Produce) 연결.

**연계 미결.** [확인 필요] MRP 결과 Event의 소비자(MES 생산지시·ERP 구매) 계약 상세.

## P2 발행 계약 (확정, ADR-014)

`@ax/event-schema`의 `PPMRP_EVENT_TYPES.MRP_RESULT_CALCULATED`(MRP 전개 완료)·`MPS_UPDATED`(SCM 공급계획 입력으로 MPS 갱신, ADR-012)로 발행한다. 소비자는 MES(생산지시)·구매(ERP)·SCM다. Transactional Outbox, source `/domains/ppmrp`.
