# DOMAIN CONTEXT (inventory)

## 도메인 목표
재고/순소요 계산. `InventoryTx` 기반으로 현재고, 실사 등을 기록하고 MRP의 순소요(`netRequirements`) 계산에 활용.

## 범위
### [포함]
- `src/lib/inventory.ts` 순수 함수 관리.
- `/inventory` 화면 및 엑셀 재고 시트 연동 기능.
- `InventoryTx` 모델 신설 및 관련 로직.

### [제외 - 기존 기능 연동 금지]
- 자동 백플러시(실적↔재고 연동) 의도적 제외 (추후 확장에서 검토).

## 성공 지표 (전체)
- 재고 첫 주 순차 소진/이월 로직(순소요) 및 화면 뷰(`view=gross` 전환) 정상 동작
- 엑셀 재고 입력 연동

---

## 표준 연계 (Platform Standard) — 2026-07-18

> 근거. 05 §3.2 데이터 소유권, 06 ADR. Event/API 계약은 제안(안)이다.

**표준 역할(주의).** 실물 재고의 Owner는 WMS다 (05 §3.2 재고). PP_MRP `inventory`(`InventoryTx`)는 MRP 순소요 계산용 계획 재고 관점이다.

**표준 연계 방향.** P2 계획체인 가동 시 실물 재고는 WMS 소유로 두고, PP_MRP는 WMS 재고 스냅샷을 소비해 순소요를 계산한다. 현재 로컬 `InventoryTx`·엑셀 연동은 과도기다.

**데이터 소유권.** Owner. 없음(계획용 파생). 소비. 실물 재고는 WMS(P2), 현재는 로컬 시트.

**Event 계약(안).** 구독. `com.ax.wms.stock.adjusted.v1`(P2). 발행. 없음.

**공통 packages.** `@ax/auth`, `@ax/api-client`, `@ax/event-schema`, `@ax/design-system`, `@ax/config`.

**로드맵.** P2 WMS 가동과 연동.

**연계 미결.** [확인 필요] 자동 백플러시 제외 정책과 WMS 실물 입출고 연동의 관계.
