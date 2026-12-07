import type { PiiCategoryCounts, PiiRedactionResult } from '../../types/handover';

/**
 * 국내 학교 공문·지출결의서·강사 위촉서에 흔히 포함되는 민감 개인정보 자동 비식별화 엔진
 * - 주민등록번호 / 외국인등록번호 -> [주민번호 비식별]
 * - 휴대전화 / 유선전화 -> [연락처 비식별]
 * - 은행 계좌번호 (하이픈형 및 은행/계좌 키워드 인접 연속 숫자형) -> [계좌 비식별]
 * - 이메일 주소 -> [이메일 비식별]
 */

const RESIDENT_ID_REGEX = /(?<!\d)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\s*[-–—]\s*[1-8]\d{6}(?!\d)/g;

const MOBILE_PHONE_REGEX = /(?<!\d)01[016789]\s*[-–—.\s]\s*\d{3,4}\s*[-–—.\s]\s*\d{4}(?!\d)/g;
const COMPACT_MOBILE_PHONE_REGEX = /(?<!\d)01[016789]\d{7,8}(?!\d)/g;
const LANDLINE_PHONE_REGEX =
  /(?<!\d)0(?:2|3[1-3]|4[1-4]|5[1-5]|6[1-4]|70)\s*[-–—.)]\s*\d{3,4}\s*[-–—.]\s*\d{4}(?!\d)/g;

const EMAIL_REGEX = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g;

// 은행명/계좌 키워드 옆에 나오는 하이픈형 또는 10~16자리 연속 숫자 계좌번호
const LABELED_ACCOUNT_REGEX =
  /((?:국민|KB|농협|NH|신한|우리|하나|기업|IBK|카카오뱅크|토스뱅크|케이뱅크|우체국|수협|대구|iM|부산|광주|전북|경남|제주|새마을금고|새마을|신협|SC제일|씨티|산업|은행|계좌번호|입금계좌|지급계좌|계좌)\s*[:：()（）\s-]{0,10})(\d{2,6}(?:[-–—\s]\d{2,7}){1,3}|\d{10,16})(?!\d)/gi;

// 독립된 3~4단 하이픈 계좌번호 (예: 110-345-678901, 302-1234-5678-91, 1002-345-678901)
// 날짜(YYYY-MM-DD), 공문번호(-1234)와 구분되도록 총 숫자 자릿수가 10~16자리인 패턴만 마스킹
const HYPHENATED_ACCOUNT_REGEX = /(?<!\d)(\d{2,6}-\d{2,6}-\d{2,7}(?:-\d{1,4})?)(?!\d)/g;

function looksLikeDateOrDocCode(token: string): boolean {
  // 예: 2025-03-14 형태 제외
  if (/^(?:19|20)\d{2}-\d{2}-\d{2}$/.test(token)) {
    return true;
  }
  const digitsOnly = token.replace(/\D/g, '');
  return digitsOnly.length < 10 || digitsOnly.length > 16;
}

export function redactPiiText(input: string): PiiRedactionResult {
  const counts: PiiCategoryCounts = {
    residentId: 0,
    phone: 0,
    account: 0,
    email: 0,
  };

  let text = input;

  // 1. 주민등록번호 / 외국인등록번호
  text = text.replace(RESIDENT_ID_REGEX, () => {
    counts.residentId += 1;
    return '[주민번호 비식별]';
  });

  // 2. 은행/계좌 키워드 동반 계좌번호 (연속 10~16자리 포함, 전화번호 오탐 방지를 위해 010/011 제외)
  text = text.replace(LABELED_ACCOUNT_REGEX, (fullMatch, prefix: string, numberPart: string) => {
    const digitsOnly = numberPart.replace(/\D/g, '');
    if (digitsOnly.length < 10 || digitsOnly.length > 16) {
      return fullMatch;
    }
    if (/^01[016789]\d{7,8}$/.test(digitsOnly)) {
      return fullMatch;
    }
    counts.account += 1;
    return `${prefix}[계좌 비식별]`;
  });

  // 3. 휴대전화 및 일반 유선전화 (하이픈/점/공백 구분)
  text = text.replace(MOBILE_PHONE_REGEX, () => {
    counts.phone += 1;
    return '[연락처 비식별]';
  });

  text = text.replace(LANDLINE_PHONE_REGEX, () => {
    counts.phone += 1;
    return '[연락처 비식별]';
  });

  text = text.replace(COMPACT_MOBILE_PHONE_REGEX, () => {
    counts.phone += 1;
    return '[연락처 비식별]';
  });

  // 4. 독립 하이픈형 계좌번호 (10~16자리)
  text = text.replace(HYPHENATED_ACCOUNT_REGEX, (match) => {
    if (looksLikeDateOrDocCode(match)) {
      return match;
    }
    counts.account += 1;
    return '[계좌 비식별]';
  });

  // 5. 이메일 주소
  text = text.replace(EMAIL_REGEX, () => {
    counts.email += 1;
    return '[이메일 비식별]';
  });

  const totalCount = counts.residentId + counts.phone + counts.account + counts.email;
  const detectedTypes: PiiRedactionResult['detectedTypes'] = [];
  if (counts.residentId > 0) detectedTypes.push('residentId');
  if (counts.phone > 0) detectedTypes.push('phone');
  if (counts.account > 0) detectedTypes.push('account');
  if (counts.email > 0) detectedTypes.push('email');

  return {
    redactedText: text,
    counts,
    totalCount,
    detectedTypes,
  };
}

export function sumPiiCounts(list: PiiCategoryCounts[]): PiiCategoryCounts {
  return list.reduce<PiiCategoryCounts>(
    (acc, cur) => ({
      residentId: acc.residentId + cur.residentId,
      phone: acc.phone + cur.phone,
      account: acc.account + cur.account,
      email: acc.email + cur.email,
    }),
    { residentId: 0, phone: 0, account: 0, email: 0 },
  );
}
