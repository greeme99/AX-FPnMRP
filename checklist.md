# AX-FPnMRP (구 AX-PP_MRP) 개발 체크리스트

1. **모듈명 전환 (`AX-PP_MRP` → `AX-FPnMRP`)**
   - [x] `AX-FPnMRP` 경로 호환성 구성 및 `dev-standards.md` 포트(`3006` / `4140`) 반영
   - [x] 포털 메인(`index.html`), 공통 스크립트(`ax-common.js`), 웹 셸(`platform-shell.tsx`, `layout.tsx`) 브랜드 전환
2. **문서·스펙 정립 (`EDP-SPEC-029`)**
   - [x] `Project_document/29_AX-FPnMRP_Rust_APS_SCP_개발가이드_v1.md` 작성
   - [x] `checklist.md` 및 `context-notes.md` 작성
3. **Rust 백엔드 크레이트 (`AX-Platform/services/ax-fpnmrp`, 포트 `:4140`)**
   - [x] `AX-HRP` 동일 의존성(`Cargo.toml`, `Cargo.lock`) 및 `fpnmrp` PostgreSQL 스키마/테이블 마이그레이션 작성
   - [x] `auth.rs` Keycloak `:8081` JWKS 검증 모듈 이식
   - [x] `engine.rs` Tier 1(`frePPLe`) + Tier 2(`OR-Tools CP-SAT`) + Tier 3(`Timefold`) 수리 코어 및 단위 테스트 구현
   - [x] `main.rs` REST 엔드포인트(`benchmark-suite`, `simulate`, `versions/transition`) 및 `openapi.yaml` 작성
   - [x] `cargo test` 통과 확인 (`4 passed; 0 failed`)
4. **Next.js 프론트엔드 워크벤치 (`:3006`)**
   - [x] `src/lib/aps-engine.ts` 수리 모델 및 `:4140` 연동 클라이언트 구현
   - [x] `src/app/aps/page.tsx` Asprova APS+SCP 통합 워크벤치(버전 바, 8대 KPI, Tier 1/2/3 탭, SMT 간트, 예외 알림 연동) 구현
   - [x] `src/app/page.tsx` 대시보드 내 `AX-FPnMRP` 및 `/aps` 진입 카드 추가
   - [x] `npm test` 및 `npm run typecheck` 통과 확인 (`12 files / 108 tests passed`, `tsc` error 0)
