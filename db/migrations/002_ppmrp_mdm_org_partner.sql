-- 002. MDM 이중 키 보강 (MASTER_DATA_STANDARD v1). 비파괴·멱등: nullable 컬럼 추가만.
-- Partner.mdmPartnerId: MDM 거래처 UUID / Site.mdmVersion: com.ax.mdm.org.updated.v1 단조 가드
ALTER TABLE ppmrp."Partner" ADD COLUMN IF NOT EXISTS "mdmPartnerId" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "Partner_mdmPartnerId_key" ON ppmrp."Partner" ("mdmPartnerId");
ALTER TABLE ppmrp."Site" ADD COLUMN IF NOT EXISTS "mdmVersion" INTEGER;
