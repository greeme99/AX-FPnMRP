# AX-FPnMRP

AX-FPnMRP(구 `AX-PP_MRP`)는 전자제조기업(OEM/ODM·조립 전자부품)의 주간 생산계획(MPS), 자재소요계획(MRP), 부하·능력 계획(CRP) 및 일일 작업지시를 통합 관리하는 생산계획 시스템이다.

## 구성 및 스택

| 항목 | 구성 |
|---|---|
| Fullstack Web & API | Next.js 16 (App Router, `src/`) · TypeScript · Tailwind CSS 4 (`:3006`) |
| Database | 중앙 PostgreSQL(`:15432`) `axedp` 내 전용 스키마 `ppmrp` |
| Master Sync | MDM 품목(`Item`)·거래처(`Partner`, `mdmPartnerId` 매핑)·EBOM(`BomLine`)·사업장(`Site` ← `org.updated`) 및 MES 공정자원(`ProductionLine`, `Facility`) 연계 |

## 실행 및 검증

```bash
# 개발 서버 기동 (:3006)
DATABASE_URL="postgresql://greeme:CHANGE_ME@127.0.0.1:15432/axedp?schema=ppmrp" npx next dev -p 3006

# 타입체크 · 단위 테스트 · 프로덕션 빌드
npm run typecheck
npm test
npm run build
```
