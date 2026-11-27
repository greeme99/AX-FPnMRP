# AX-FPnMRP 개발 컨텍스트 노트

## 핵심 결정 사항
- **모듈명.** `AX-PP_MRP` / `AX-PP/MRP`에서 `AX-FPnMRP` (Factory Planning & MRP)로 명칭을 공식 전환했다. `:3006` 개발 서버 프로세스 무중단을 위해 `AX-FPnMRP -> AX-PP_MRP` 디렉터리 정션을 구성했다.
- **벤치마크.** 상용 기준선은 `Asprova APS + Asprova SCP`로 확정하고, 오픈소스 3-Tier를 `frePPLe`(중기 3~24주 MPS·MRP·SCP), `Google OR-Tools CP-SAT`(단기 2주 WO·SMT 세팅), `Timefold Solver`(금형·숙련도·다공장 복합 제약 및 배정 사유 설명)로 분리했다.
- **아키텍처 최적화 (`/cost-engineering`).** 외부 Python/JVM 런타임을 중복 기동하지 않고 `services/ax-hrp`의 단일 Rust 바이너리 크레이트 패턴을 채용하여 `services/ax-fpnmrp/src/engine.rs`에 3-Tier 알고리즘을 순수 Rust로 응집했다.
- **포트 및 스키마.** Web `3006`, Rust API `4140`, PostgreSQL `15432`(`fpnmrp` 스키마), Keycloak client `ax-fpnmrp-web`, Event Archive `4050`을 사용한다.
