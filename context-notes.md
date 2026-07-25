# PP/MRP 작업 컨텍스트 노트

## 2026-07-21 · Wave 2 W2-2 MES 실적 소비 구현 (Claude)

MES 생산실적 Event를 계획-실적 롤업에 반영하는 소비자를 구현했다(06 ADR-010, 문서 16 §2).

**구현.**

- `prisma/schema.prisma`에 `InboxEvent` 모델 추가, `db/migrations/001_ppmrp_inbox.sql` 생성
- `src/lib/mes-result-consumer.ts` — 순수 로직. Inbox 멱등, WorkCenter·MDM 품목 매핑, 일별 누적 롤업
- `src/app/api/internal/events/mes-production-result/route.ts` — 수신 Endpoint
- `src/lib/mes-result-consumer.test.ts` — vitest 명세

**검증.** 프로젝트 타입체크 EXIT=0. 샌드박스에서 vitest는 rolldown 네이티브 바이너리 불일치로 실행 불가하므로 Node 런타임으로 동일 케이스 10건을 검증했고 **FAIL 0**이다. 사용자 환경에서는 `npx vitest run src/lib/mes-result-consumer.test.ts`로 재확인한다.

**설계 결정 3건.**

1. **매핑 실패는 200 + UNMAPPED로 종료한다.** 재전송해도 해결되지 않는 문제이므로 릴레이 무한 재시도를 막는다. 매핑 보정 후 수동 재처리한다. 일시 오류만 500으로 회신해 재시도를 유도한다.
2. **미매핑 건은 Inbox에 기록하지 않는다.** 기록해 버리면 매핑 보정 후 재처리가 영구 차단된다.
3. **수량은 반올림한다.** PP/MRP 계획 단위가 Int이고 MES는 Decimal이다. 정밀 원본은 MES가 보유하므로(SoR) 계획 롤업의 반올림은 허용 손실이다.

**계약 확장.** MES 이벤트에 라인 정보가 없어 `lineId`를 해결할 수 없었다. `@ax/event-schema`의 `ProductionResultPayload`에 `workCenterCode`(필수)·`machineCode`(선택)를 추가하고 **v0.7.0**으로 올렸다. MES 발행부도 함께 반영했다.

**선행 조건.** 실적이 반영되려면 매핑 데이터가 채워져 있어야 한다.

- `ProductionLine.mesWorkCenterCode` — MES WorkCenter code와 대사(06 ADR-009)
- `Item.mdmItemId` — MDM 품목 UUID와 대사. `src/lib/mdm-reconcile.ts` 결과로 채운다

**표준 이탈 기록.** PP/MRP는 여전히 **SQLite**를 쓴다(ADR-002는 PostgreSQL 표준). Wave 2는 C4 관통이 목적이므로 이번 범위에서 이관하지 않았다. PostgreSQL 이관은 별도 작업 패키지로 추적한다.

## 2026-07-21 · Wave 2 W2-5 MDM·MES 매핑 실연동 (Claude)

W2-2 실적 롤업의 전제 조건인 매핑을 실제 서비스와 대사해 채우도록 구현했다(06 ADR-007·009).

**구현.**

- `src/lib/mdm-reconcile.ts`에 `reconcileLinesByCode` 추가. PP `ProductionLine.code` ↔ MES `WorkCenter.code` 대사
- `src/lib/mapping-sync.ts` — IO를 의존성 주입으로 분리한 동기화 로직. `dryRun` 지원
- `src/app/api/internal/mapping/reconcile/route.ts` — 실행 Endpoint
- `src/lib/mapping-sync.test.ts` — vitest 명세

**검증.** 타입체크 EXIT=0. Node 런타임으로 17건 검증 **FAIL 0**. 라인 대사 4건, 응답 파서 5건, 동기화 8건이다.

**설계 결정 3건.**

1. **dryRun을 기본 제공한다.** 매핑 반영은 계획 데이터에 영향을 주므로 영향 범위를 먼저 확인할 수 있어야 한다. `?dryRun=true`로 호출한다.
2. **PP 쪽 미매핑만 `blockingGaps`로 집계한다.** MDM·MES에만 있는 잉여 항목은 참조만 하므로 차단 요인이 아니다. 이 값이 0이어야 W2-2 롤업이 `UNMAPPED` 없이 동작한다.
3. **응답 파서를 관대하게 만들었다.** MDM·MES의 목록 응답이 배열인지 `items`·`data` 래핑인지 확정적이지 않아 세 형태를 모두 수용한다. 필수 필드가 없는 행은 조용히 제외한다.

**실행.**

```
curl -X POST "http://localhost:3000/api/internal/mapping/reconcile?dryRun=true"
curl -X POST "http://localhost:3000/api/internal/mapping/reconcile"
```

MDM(4010)·MES(4000)가 기동돼 있어야 한다. 미기동 시 502와 함께 대상 URL을 회신한다.


## 2026-07-21 · Wave 2 E2E 스크립트 결함 3건 정정 (실행 중 발견)

사용자 환경 실행에서 연속 실패해 정정했다. 셋 다 스크립트 결함이고 제품 코드는 정상이었다.

| # | 증상 | 원인 | 정정 |
|---|---|---|---|
| 1 | WorkCenter 생성 성공인데 FAIL 판정 | `jget`이 `eval('d'+'$1')` 방식이라 셸 확장 후 따옴표가 깨져 SyntaxError. `2>/dev/null`이 오류를 삼켜 빈 값으로 보임 | 키를 인자로 전달하는 안전 추출로 교체 |
| 2 | 공정 조회 실패 | `/operations?workOrderId=` 호출. 실제 라우트는 `/operations/by-work-order/:workOrderId` | 경로 정정 |
| 3 | Item 생성 400 | `itemType: "FG"` 전송. FG는 PP/MRP enum이고 MES는 `PRODUCT`·`SEMI_PRODUCT`·`RAW_MATERIAL`·`COMPONENT`·`CONSUMABLE` | `PRODUCT`로 정정 |

**검증 방식의 교훈.** 1번은 사전에 "검증했다"고 판단했으나 실제로는 따옴표를 다르게 쓴 **유사 코드**를 테스트한 것이었다. 정작 깨지는 지점이 그 따옴표였다. 이후 `sed`로 스크립트에서 함수 정의를 그대로 추출해 실행 검증했다.

**재발 방지.** 샌드박스에서 MES·Keycloak 런타임에 접근할 수 없으므로, 스크립트가 보내는 **모든 페이로드를 대상 DTO·enum과 정적 대조**한 뒤 전달한다. 3번 이후 남은 페이로드(work-orders 필수 필드, 상태 enum, 날짜 ISO 8601 형식)를 일괄 대조해 이상 없음을 확인했다.
