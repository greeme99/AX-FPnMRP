# DOMAIN CONTEXT (daily)

## 도메인 목표
일별계획 생성 및 관리. `src/lib/daily.ts`를 사용해 납기 우선 + 일일 CAPA 순차 채움 규칙으로 분할.

## 범위
### [포함]
- `src/lib/daily.ts` 로직 유지 및 테스트.
- `/daily` 화면 및 `DailyPlanEntry` 관련 기능.
- 라인별 CAPA 적용 및 주말 초안 제외, 수동 편집기능.

### [제외 - 기존 기능 연동 금지]
- MRP 산출 과정 직접 수정.

## 성공 지표 (전체)
- 일별계획 멱등성 유지 (기존 계획 불변).
- 잔여 CAPA 및 초과 부하의 시각적 피드백 제공 (화면 연동).

---

## 표준 연계 (Platform Standard) — 2026-07-18

> 근거. 05 §3.2 데이터 소유권, 06 ADR. Event/API 계약은 제안(안)이다.

**표준 역할.** 일별 일정계획의 Owner다 (05 §3.2 일정계획). 소비자. MES.

**스택 표준.** P1 수렴 대상. `src/lib/daily.ts` 로직 유지, 표준 계약 위로 노출.

**데이터 소유권.** Owner. 일별계획(`DailyPlanEntry`). 소비. MRP 결과(PP/MRP `mrp`), 라인 CAPA(공정 마스터).

**Event 계약(안).** 발행. `com.ax.ppmrp.daily-plan.published.v1`. 구독. `com.ax.ppmrp.mrp-result.calculated.v1`(내부).

**공통 packages.** `@ax/auth`, `@ax/api-client`, `@ax/event-schema`, `@ax/design-system`, `@ax/config`.

**로드맵.** P1 수렴. MES 생산지시 연계는 P2.

**연계 미결.** [확인 필요] 작업지시서(`results`의 export/daily)와 MES `WorkOrder`의 경계 — 실행 소유는 MES.

## P2 발행 계약 (확정, ADR-014)

`DAILY_PLAN_PUBLISHED`(일별계획 발행 — 라인=작업장 단위, `Line`은 MES `WorkCenter` 매핑)로 발행한다. 소비자는 MES다. Transactional Outbox, source `/domains/ppmrp`.
