-- MDM 매핑 PoC (05 §5.2 1단계, 06 ADR-009). 비파괴 — nullable 컬럼 추가만.
-- Item.mdmItemId: MDM 품목 UUID 캐시 매핑(code 대사로 채움)
-- Site.companyCode: ERP 조직 매핑
-- ProductionLine.mesWorkCenterCode / Facility.mesMachineCode: MES 자원 매핑
ALTER TABLE "Item" ADD COLUMN "mdmItemId" TEXT;
ALTER TABLE "Site" ADD COLUMN "companyCode" TEXT;
ALTER TABLE "ProductionLine" ADD COLUMN "mesWorkCenterCode" TEXT;
ALTER TABLE "Facility" ADD COLUMN "mesMachineCode" TEXT;
