# DOMAIN CONTEXT (results)

## 도메인 목표
생산실적 관리. 계획과 독립적으로 `ProductionResult`를 보존하며, `/daily` 화면에서 실적 및 불량 입력.

## 범위
### [포함]
- `src/lib/results.ts` 로직 관리.
- `/mps` 화면의 실적 롤업 기능.
- `/api/export/results` 및 `/api/export/daily` (작업지시서) 경로 유지.
- 잔량 수동 이월 ("잔량 이월" 버튼).

### [제외 - 기존 기능 연동 금지]
- 잔량 자동 이월.

## 성공 지표 (전체)
- 실적 입력 시 계획 훼손 없이 독립 보존 검증.
- 주별 롤업 및 export 기능 정상 동작.

---

## 표준 연계 (Platform Standard) — 2026-07-18

> 근거. 05 §3.2 데이터 소유권, 09 MES PoC(WP4 실적 Event). Event/API 계약은 제안(안)이다.

**표준 역할(주의).** 생산실적의 Owner는 MES다 (MES PoC WP4 발행 `com.ax.mes.production-result.recorded.v1`). 현재 PP_MRP는 자체 `ProductionResult`를 보유해 계획 대비 롤업에 쓰는데, 이는 과도기 이중 보관이다.

**표준 연계 방향.** 표준 수렴 시 실적 원천을 MES Event 구독으로 전환하고, PP_MRP는 계획 대비 실적 롤업(파생)만 보유한다.

**데이터 소유권.** Owner. 계획-실적 롤업(파생 지표). 소비. 생산실적 원천은 MES.

**Event 계약(안).** 구독. `com.ax.mes.production-result.recorded.v1`. 발행. 없음 또는 `com.ax.ppmrp.plan-attainment.computed.v1` [확인 필요].

**공통 packages.** `@ax/auth`, `@ax/api-client`, `@ax/event-schema`, `@ax/design-system`, `@ax/config`.

**로드맵.** P1 수렴 시 실적 원천 전환을 설계하고, 실제 전환은 MES Event 안정화 후 수행한다.

**연계 미결.** [확인 필요] 전환 전까지 이중 보관의 정합성 규칙(대사 주기·기준).
