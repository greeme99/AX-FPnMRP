# CONTEXT NOTES (mdm)

작업 중 결정과 근거를 append한다. (전역 CLAUDE.md §7)

## 2026-07-18 MDM 매핑 PoC (05 §5.2 1단계, 06 ADR-009)

- **스키마.** 비파괴 nullable 컬럼 추가 — `Item.mdmItemId`(MDM UUID 캐시), `Site.companyCode`(ERP 조직), `ProductionLine.mesWorkCenterCode`(MES WorkCenter), `Facility.mesMachineCode`(MES Machine). 마이그레이션 `20260718000000_mdm_mapping_poc`.
- **발주속성 caretaker.** Item의 moq·leadTimeDays·roundingValue·orderPattern·defaultVendorId를 "소유 ERP 구매, 과도기 보관" 주석으로 재정의. 신규 생성·변경 중단 준비(코드 강제는 후속).
- **code 대사.** `src/lib/mdm-reconcile.ts` — PP 품목 code ↔ MDM itemCode 정확 일치(대소문자·공백 무시) 대사. matched/unmatchedPp(MDM 신규 등록 대상)/unmatchedMdm 3버킷 산출.
- **검증.** prisma validate 통과. 대사 로직 tsc strict + 런타임 5케이스 통과(격리 환경). vitest 파일(`mdm-reconcile.test.ts`)은 작성했으나 샌드박스 rolldown 네이티브 바이너리 미스매치로 미실행 — 사용자 맥에서 `npm test`로 확인.
- **[후속]** 실데이터 대사 실행(DB 기동 후 MDM 품목 목록으로 mdmItemId 채움) + prisma generate로 클라이언트 갱신 + Item 쓰기 경로에서 발주속성 중단 가드.
