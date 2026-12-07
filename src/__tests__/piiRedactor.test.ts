import { describe, expect, it } from 'vitest';
import { redactPiiText, sumPiiCounts } from '../services/parsers/piiRedactor';

describe('piiRedactor', () => {
  it('강사 주민등록번호, 휴대전화, 유선전화, 계좌번호, 이메일을 누락 없이 100% 치환한다', () => {
    const sample = `
[2025-09-25] 과학축전 외부강사 수당 지출결의서
- 강사명: 홍길동
- 주민등록번호: 850412-1234567
- 휴대전화: 010-2345-6789 / 비상연락처: 01098765432
- 학교 유선전화: 02-554-8821
- 입금계좌(하이픈형): 국민은행 123-456-789012
- 예비계좌(연속숫자형): 농협 3021234567891
- 이메일: hong.instructor@example.go.kr
`;

    const result = redactPiiText(sample);

    expect(result.redactedText).not.toContain('850412-1234567');
    expect(result.redactedText).not.toContain('010-2345-6789');
    expect(result.redactedText).not.toContain('01098765432');
    expect(result.redactedText).not.toContain('02-554-8821');
    expect(result.redactedText).not.toContain('123-456-789012');
    expect(result.redactedText).not.toContain('3021234567891');
    expect(result.redactedText).not.toContain('hong.instructor@example.go.kr');

    expect(result.redactedText).toContain('[주민번호 비식별]');
    expect(result.redactedText).toContain('[연락처 비식별]');
    expect(result.redactedText).toContain('[계좌 비식별]');
    expect(result.redactedText).toContain('[이메일 비식별]');

    // 날짜(2025-09-25)와 은행명은 보존되어야 함
    expect(result.redactedText).toContain('2025-09-25');
    expect(result.redactedText).toContain('국민은행');
    expect(result.redactedText).toContain('농협');

    expect(result.counts.residentId).toBe(1);
    expect(result.counts.phone).toBe(3);
    expect(result.counts.account).toBe(2);
    expect(result.counts.email).toBe(1);
    expect(result.totalCount).toBe(7);
  });

  it('개인정보가 없는 행정 문서는 원문을 그대로 보존한다', () => {
    const clean =
      '시행일자: 2026-03-04 / 에듀파인 세부사업: 과학교육활동지원 / 예산액: 1,850,000원';
    const result = redactPiiText(clean);
    expect(result.totalCount).toBe(0);
    expect(result.redactedText).toBe(clean);
  });

  it('sumPiiCounts가 여러 문서의 비식별화 통계를 정확히 합산한다', () => {
    const total = sumPiiCounts([
      { residentId: 1, phone: 2, account: 1, email: 0 },
      { residentId: 0, phone: 1, account: 3, email: 2 },
    ]);
    expect(total).toEqual({ residentId: 1, phone: 3, account: 4, email: 2 });
  });
});
