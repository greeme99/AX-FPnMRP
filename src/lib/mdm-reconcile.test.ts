// MDM code 대사 로직 테스트 (05 §5.2 1단계).
import { describe, it, expect } from 'vitest';
import { reconcileItemsByCode } from './mdm-reconcile';

describe('reconcileItemsByCode', () => {
  it('정확 일치 code를 매핑한다', () => {
    const r = reconcileItemsByCode(
      [{ id: 1, code: 'A-001' }],
      [{ id: 'uuid-a', itemCode: 'A-001' }],
    );
    expect(r.matched).toEqual([{ ppId: 1, code: 'A-001', mdmItemId: 'uuid-a' }]);
    expect(r.unmatchedPp).toHaveLength(0);
    expect(r.unmatchedMdm).toHaveLength(0);
  });

  it('대소문자·공백을 무시하고 매핑한다', () => {
    const r = reconcileItemsByCode(
      [{ id: 1, code: ' a-001 ' }],
      [{ id: 'uuid-a', itemCode: 'A-001' }],
    );
    expect(r.matched[0]?.mdmItemId).toBe('uuid-a');
  });

  it('MDM에 없는 PP 품목은 신규 등록 대상으로 분류한다', () => {
    const r = reconcileItemsByCode(
      [{ id: 2, code: 'B-002' }],
      [{ id: 'uuid-a', itemCode: 'A-001' }],
    );
    expect(r.unmatchedPp).toEqual([{ id: 2, code: 'B-002' }]);
    expect(r.matched).toHaveLength(0);
  });

  it('PP에 없는 MDM 품목은 unmatchedMdm로 남긴다', () => {
    const r = reconcileItemsByCode(
      [{ id: 1, code: 'A-001' }],
      [
        { id: 'uuid-a', itemCode: 'A-001' },
        { id: 'uuid-c', itemCode: 'C-003' },
      ],
    );
    expect(r.unmatchedMdm).toEqual([{ id: 'uuid-c', itemCode: 'C-003' }]);
  });

  it('빈 입력을 안전하게 처리한다', () => {
    const r = reconcileItemsByCode([], []);
    expect(r.matched).toHaveLength(0);
    expect(r.unmatchedPp).toHaveLength(0);
    expect(r.unmatchedMdm).toHaveLength(0);
  });
});
