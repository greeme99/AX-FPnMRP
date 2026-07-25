# DOMAIN CONTEXT (mdm)

## 도메인 목표
기준정보(MDM) 관리. 품목(Item), 거래처(Vendor/Customer), 공정(Site/Line/Facility) 등의 마스터 데이터 통합 관리.

## 범위
### [포함]
- `/mdm/*` 경로 아래의 Item, Partner, Line Master 등 관리 화면.
- 계층 구조(Site > Line > Facility) 유지.
- 기존 `/items`, `/partners`, `/lines` 리다이렉트 유지.

### [제외 - 기존 기능 연동 금지]
- 트랜잭션 데이터 변경 금지.

## 성공 지표 (전체)
- 참조 존재하는 마스터 삭제 방어(사용중지 안내) 동작 검증.
- Item 발주속성 관리 화면 동작.

---

## 표준 연계 (Platform Standard) — 2026-07-18

> 근거. 05 §3.2 데이터 소유권(주의 문단), §6 즉시조치, 06 ADR, 07 MDM 모델설계서. Event/API 계약은 제안(안)이다.

**표준 역할(재정의).** 본 도메인은 마스터 원천이 아니다. 품목·EBOM의 원천은 PLM, 거래처·계정의 원천은 ERP다 (05 §3.2). PP_MRP `mdm`은 **MDM 로컬 캐시**로 재정의하며, 신규 마스터 생성을 중단할 준비를 한다 (05 §3.2 주의, §6).

**스택 표준.** 현재 Next 16 / React 19 / Prisma 6은 표준(Next 15+ / Prisma 6)과 근접하다. Next 버전만 P1 수렴 시 표준 LTS로 정합한다 (ADR-001/002).

**데이터 소유권.** Owner. 없음(캐시). 로컬 계획 파라미터(품목별 계획 리드타임·롯트) 중 PP/MRP 고유 값은 로컬 유지가 가능하나, 발주속성은 구매(ERP) 소유와 조율한다. 공정(Site/Line/Facility)은 경계 확정이 필요하다.

**이관 계획.** MDM 서비스 가동 시 `mdm_item_id` 매핑 컬럼 추가 + `code` 대사를 수행한다 (AX-Platform checklist P1 "PP_MRP 매핑 PoC", 05 §5.2 1단계). 이후 원천 조회는 MDM API/Event로 전환한다.

**Event 계약(안).** 구독. `com.ax.mdm.item.upserted.v1`, `com.ax.mdm.partner.upserted.v1`, `com.ax.mdm.bom.published.v1` (07 문서 mdm Event 6종). 발행. 없음.

**공통 packages.** `@ax/auth`, `@ax/api-client`, `@ax/event-schema`, `@ax/design-system`, `@ax/config`.

**로드맵.** P1 수렴 시 캐시 재정의 + 매핑 PoC. 원천 전환은 PLM 가동(P3).

**소유권 확정(2026-07-18, DGC).** 발주속성(`moq, lead_time_days, rounding_value, order_pattern, default_vendor_id`)은 **구매(ERP) 단일 소유(SoR)**, MDM 구매 Extension 관리 (10 문서 ADR-009). 과도기에는 PP_MRP `item_purchase_ext`가 임시 위임보관(caretaker, 생성·변경 권한 없음), ERP 구매 모듈 가동 시 이관. 순수 계획 로직 값은 PP/MRP 로컬 유지.

**공정 마스터 확정(2026-07-18, DGC).** 생산라인(`Line`=작업장)·설비(`Facility`)는 **MES 소유**(MES `WorkCenter`·`Machine`과 `code` 매핑), 사업장(`Site`/plant)은 전사 조직 마스터로 **ERP 소유**(`company_code` 원천). PP/MRP는 `Line`을 CAPA 계획단위로 소비 (10 문서 ADR-009). ADR-009 전 항목 결정 완료.
