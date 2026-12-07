import JSZip from 'jszip';
import type {
  DutyConfig,
  HandoverManual,
  QaCitation,
  UploadedDocItem,
} from '../types/handover';
import { extractHwpxText } from '../services/parsers/hwpxTextExtractor';
import { redactPiiText } from '../services/parsers/piiRedactor';
import { estimateTextTokens } from '../services/parsers/strategySelector';
import {
  buildContainerXml,
  buildManifestXml,
  buildMimetype,
  buildSettingsXml,
  buildVersionXml,
} from '../services/export/templates/containerXml';
import { buildContentHpf, escapeXml } from '../services/export/templates/contentHpf';
import { buildHeaderXml } from '../services/export/templates/headerXml';

export const SAMPLE_DUTY_CONFIG: DutyConfig = {
  departmentName: '과학교육부',
  schoolLevel: '중학교',
  academicYear: 2026,
  deepSynthesis: false,
  preferFileSearchStore: false,
  pdfPiiSelfChecked: true,
};

interface SampleDocTemplate {
  fileName: string;
  relativePath: string;
  fileType: 'hwpx' | 'txt' | 'csv';
  content: string;
  tableRows?: string[][];
}

const SAMPLE_DOC_TEMPLATES: SampleDocTemplate[] = [
  {
    fileName: '01_2025_과학교육부_연간업무추진계획.hwpx',
    relativePath: '2025_과학교육부/01_계획/01_2025_과학교육부_연간업무추진계획.hwpx',
    fileType: 'hwpx',
    content:
      '2025학년도 과학교육부 연간 업무 추진 계획\n담당자: 김과학 교사 (010-4821-9032, science.kim@school.go.kr)\n핵심 목표: 안전한 과학실험실 운영, 4월 과학의 달 행사, 10월 교내 과학축전, 12월 과학교구 불용 및 차년도 예산 편성.',
    tableRows: [
      ['월', '추진 업무', '에듀파인 세부사업', '비고'],
      ['3월', '과학실험실 안전점검 및 MSDS 비치', '과학교육활동지원', '개학 후 2주 이내 완료'],
      ['4월', '과학의 달 탐구대회 운영', '과학교육활동지원', '시상계획 3주 전 내부결재'],
      ['7월', '폐시약 수거 및 1학기 안전점검', '실험실안전관리비', '교육지원청 공문 기한 엄수'],
      ['10월', '교내 과학축전 및 외부강사 특강', '창의융합과학체험', '학운위 심의 3주 전 상정 필수'],
      ['12월', '과학교구 재물조사 및 내년 예산 요구', '과학교육활동지원', '행정실 예산 마감 12월 10일'],
    ],
  },
  {
    fileName: '02_2025_과학실_안전관리계획_및_MSDS점검표.hwpx',
    relativePath: '2025_과학교육부/02_안전/02_2025_과학실_안전관리계획_및_MSDS점검표.hwpx',
    fileType: 'hwpx',
    content:
      '3월 둘째 주까지 제1·제2과학실 안전장구(보안경, 실험복, 소화기, 비상샤워기) 점검 및 물질안전보건자료(MSDS) 파일 현행화 완료 필수.\n전년도 주의사항: 수산화나트륨·염산 시약장 잠금장치 미비로 교육청 합동점검 시 시정 권고를 받았으므로 개학 첫 주 시약장 열쇠 및 대장 일치 여부를 최우선 점검할 것.\n안전점검 담당 실무사 연락처: 010-7712-3345.',
    tableRows: [
      ['점검 항목', '점검 주기', '보관 위치', '담당'],
      ['비상샤워기·세안기 수압', '매월 1회', '제1과학실 입구', '과학담당교사'],
      ['MSDS 바인더 및 경고표지', '학기초(3월/9월)', '준비실 시약장 옆', '과학실무사'],
      ['폐수 분리수거 통 라벨링', '상시', '준비실 하부 보관함', '과학담당교사'],
    ],
  },
  {
    fileName: '03_2025_4월_과학의달_행사계획_및_품의서.txt',
    relativePath: '2025_과학교육부/03_행사/03_2025_4월_과학의달_행사계획_및_품의서.txt',
    fileType: 'txt',
    content: `[기안일: 2025-03-28] 2025학년도 과학의 달 교내 탐구대회 운영 계획 및 물품 구입 품의
- 추진 일자: 4월 21일(과학의 날) 전후 1주일간
- 에듀파인 세부사업: 과학교육활동지원 > 과학행사운영비
- 산출기초: 융합과학 키트 120세트 x 8,500원 = 1,020,000원, 과학토론 용지 및 상장 케이스 180,000원 (합계 1,200,000원)
- 결제/계약 유의점: 100만원 초과 물품 구입이므로 G2B(학교장터 S2B) 2인 이상 견적 비교 또는 수의계약 사유서 첨부 필수. 행정실 발주 요청은 행사 최소 14일 전(4월 7일)까지 완료해야 배송 지연 방지 가능.
- 전년도 시행착오: 시상 비율(참가 인원의 20% 이내)을 학업성적관리규정과 맞추지 않아 생활기록부 입력 전 수상 인원을 재조정함. 반드시 교무부 수상대장 담당자와 사전 협의할 것.
- 업체 담당자: 사이언스몰 박대리 02-554-8821 / order@sciencemall.example.kr`,
  },
  {
    fileName: '04_2025_1학기_실험재료_품의내역.csv',
    relativePath: '2025_과학교육부/04_예산/04_2025_1학기_실험재료_품의내역.csv',
    fileType: 'csv',
    content: `시기,세부사업명,품목명,수량,단가,금액,구매처,비고
3월,과학교육활동지원,1학기 교과 실험 소모품 일괄,1식,1850000,1850000,S2B 학교장터,학년별 교과교사 취합 후 3월 15일까지 품의
5월,실험실안전관리비,니트릴장갑·보안경·흡착포,1식,420000,420000,안전과학상사,안전장구 노후분 교체
6월,과학교육활동지원,현미경 광원 램프 및 프레파라트,1식,360000,360000,대한과학,학기말 수행평가 전 입고 확인`,
  },
  {
    fileName: '05_2025_폐시약_수거신청_공문회신.txt',
    relativePath: '2025_과학교육부/02_안전/05_2025_폐시약_수거신청_공문회신.txt',
    fileType: 'txt',
    content: `[시행: 2025-07-04] 관내 학교 과학실 폐시약·폐수 일괄 수거 신청 안내 회신
- 제출처: 관할 교육지원청 중등교육지원과 (업무관리시스템 공문 제출)
- 마감 시기: 7월 10일 (하계 방학 전 수거)
- 필요 서식: 폐시약 목록표(엑셀), 성상별 분류 사진 대지
- 주의사항: 미지시약(라벨 훼손 시약)은 일반 폐시약과 혼합 배출 불가하며 별도 목록 작성 필요. 전년도 수거업체 방문 당일 방학 보충수업과 겹쳐 차량 진입 통제가 어려웠으므로 행정실과 주차장 통제 일정 사전 공유 필수.`,
  },
  {
    fileName: '06_2025_과학축전_외부강사_위촉_및_지출결의.txt',
    relativePath: '2025_과학교육부/03_행사/06_2025_과학축전_외부강사_위촉_및_지출결의.txt',
    fileType: 'txt',
    content: `[기안일: 2025-09-25] 2025학년도 교내 창의융합 과학축전 운영 및 외부강사 수당 지출 품의
- 행사 일자: 10월 18일 (금) 13:20~16:10
- 에듀파인 세부사업: 창의융합과학체험 > 체험부스재료비 및 강사수당
- 전년도 집행액: 체험부스 재료비 2,150,000원 (S2B 2개 업체 분할 발주 주의 — 동일 품목 쪼개기 발주 금지, 단일 일괄 견적 진행), 외부강사 2명 x 2시간 = 460,000원 (합계 2,610,000원)
- 강사 정산 참고(테스트용 개인정보 포함):
  * 강사 홍길동 / 주민등록번호: 850412-1234567 / 연락처: 010-2345-6789 / 입금계좌: 국민은행 123-456-789012 / hong.instructor@example.com
- 필수 절차: 행사 3주 전(9월 말) 학교운영위원회 안건 상정(외부 체험활동비 포함 시) 및 성범죄·아동학대 경력조회 동의서 징구 후 경찰서 조회 회신 완료 필수!
- 전년도 시행착오: 강사 성범죄 경력조회 회신에 영업일 5일이 소요되어 행사 전날까지 간신히 완료됨. 최소 D-21 시점에 서류 징구 및 조회 요청할 것.`,
  },
  {
    fileName: '07_2025_과학교구_재물조사_및_불용처리.txt',
    relativePath: '2025_과학교육부/05_결산/07_2025_과학교구_재물조사_및_불용처리.txt',
    fileType: 'txt',
    content: `[시행: 2025-11-20] 2025학년도 과학교구 확충률 조사 및 노후 교구 불용 신청
- 제출처: 교내 행정실(물품관리관) 및 교육청 과학교구설비기준 보고
- 추진 시기: 11월 3주 ~ 12월 1주
- 절차: 에듀파인 물품관리 대장 출력 -> 제1·2과학실 실물 대조 -> 파손·내용연수 경과 교구 불용신청서 작성 -> 행정실 인계
- 주의사항: 내용연수 미경과 파손 물품은 사진 증빙 및 파손 경위서 첨부 필요. 12월 10일 차년도 본예산 요구서 제출 시 노후 전자저울·현미경 교체 예산을 함께 반영해야 함.`,
  },
  {
    fileName: '08_2026_차년도_예산요구서_및_인수인계메모.txt',
    relativePath: '2025_과학교육부/05_결산/08_2026_차년도_예산요구서_및_인수인계메모.txt',
    fileType: 'txt',
    content: `[작성: 2026-02-12] 과학교육부 차년도 예산 요구 및 신임 담당자 인수인계 메모
- 12월 본예산 요구 마감: 12월 10일 (행정실 예산담당 주무관 제출)
- 1~2월 필수 마무리:
  1) 1월 2주: 연간 과학실 안전점검 대장 철 편철 및 결재 완료
  2) 2월 2주: 3월 개학 직후 사용할 1학기 교과 실험재료 수요조사 양식(구글폼/엑셀) 미리 준비
  3) 2월 말: 차년도 과학교육부 연간 운영계획 초안 및 시약장 열쇠·보안카드 행정실/신임자 인계
- 신임자 팁: 과학실무사 선생님과 3월 첫 주에 실험실 안전·시약 관리·수업 지원 역할 분담표를 먼저 합의해 두면 1년이 훨씬 수월함.`,
  },
];

async function createSampleHwpxFile(template: SampleDocTemplate): Promise<File> {
  const zip = new JSZip();
  zip.file('mimetype', buildMimetype(), { compression: 'STORE' });
  zip.file('version.xml', buildVersionXml());
  zip.file('META-INF/container.xml', buildContainerXml());
  zip.file('META-INF/manifest.xml', buildManifestXml());
  zip.file('Contents/content.hpf', buildContentHpf(template.fileName));
  zip.file('Contents/header.xml', buildHeaderXml());
  zip.file('settings.xml', buildSettingsXml());

  const paras = template.content
    .split('\n')
    .filter(Boolean)
    .map(
      (line, idx) =>
        `<hp:p id="${idx + 1}" paraPrIDRef="0" styleIDRef="0"><hp:run charPrIDRef="0"><hp:t>${escapeXml(line)}</hp:t></hp:run></hp:p>`,
    )
    .join('\n');

  let tablePart = '';
  if (template.tableRows && template.tableRows.length > 0) {
    const trs = template.tableRows
      .map((row, rIdx) => {
        const tcs = row
          .map(
            (cell, cIdx) =>
              `<hp:tc borderFillIDRef="2"><hp:subList><hp:p id="${100 + rIdx * 10 + cIdx}"><hp:run charPrIDRef="0"><hp:t>${escapeXml(cell)}</hp:t></hp:run></hp:p></hp:subList></hp:tc>`,
          )
          .join('');
        return `<hp:tr>${tcs}</hp:tr>`;
      })
      .join('\n');
    tablePart = `<hp:p id="99"><hp:run charPrIDRef="0"><hp:tbl rowCnt="${template.tableRows.length}" colCnt="${template.tableRows[0].length}">${trs}</hp:tbl></hp:run></hp:p>`;
  }

  const sectionXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>
<hs:sec xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section">
${paras}
${tablePart}
</hs:sec>`;

  zip.file('Contents/section0.xml', sectionXml);
  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/hwp+zip' });
  return new File([blob], template.fileName, { type: 'application/hwp+zip' });
}

/**
 * 가상의 2025_과학교육부 업무 폴더를 실제 HWPX/TXT/CSV 파서 + PII 마스킹 파이프라인에 통과시켜 로드
 */
export async function buildSampleScienceDeptDocs(): Promise<UploadedDocItem[]> {
  const docs: UploadedDocItem[] = [];

  for (const tpl of SAMPLE_DOC_TEMPLATES) {
    if (tpl.fileType === 'hwpx') {
      const file = await createSampleHwpxFile(tpl);
      const buf = await file.arrayBuffer();
      const extracted = await extractHwpxText(buf);
      const redacted = redactPiiText(extracted.text);
      docs.push({
        id: `sample__${tpl.fileName}`,
        fileName: tpl.fileName,
        relativePath: tpl.relativePath,
        fileType: 'hwpx',
        mimeType: 'application/hwp+zip',
        sizeBytes: file.size,
        rawText: extracted.text,
        redactedText: redacted.redactedText,
        piiCounts: redacted.counts,
        piiTotalCount: redacted.totalCount,
        estimatedTokens: estimateTextTokens(redacted.redactedText),
        tableCount: extracted.tableCount,
        paragraphCount: extracted.paragraphCount,
        file,
        status: 'ready',
      });
    } else {
      const mime = tpl.fileType === 'csv' ? 'text/csv' : 'text/plain';
      const file = new File([tpl.content], tpl.fileName, { type: mime });
      const redacted = redactPiiText(tpl.content);
      docs.push({
        id: `sample__${tpl.fileName}`,
        fileName: tpl.fileName,
        relativePath: tpl.relativePath,
        fileType: tpl.fileType,
        mimeType: mime,
        sizeBytes: file.size,
        rawText: tpl.content,
        redactedText: redacted.redactedText,
        piiCounts: redacted.counts,
        piiTotalCount: redacted.totalCount,
        estimatedTokens: estimateTextTokens(redacted.redactedText),
        file,
        status: 'ready',
      });
    }
  }

  return docs;
}

/**
 * API 키 없이도 4-Tab 워크스페이스와 .hwpx/.ics 내보내기를 즉시 체험할 수 있는 샘플 매뉴얼
 */
export const SAMPLE_SCIENCE_MANUAL: HandoverManual = {
  overview: {
    departmentName: '과학교육부',
    academicYear: '2026학년도',
    coreResponsibilities: [
      '제1·2과학실험실 안전점검, 시약장 관리 및 MSDS 현행화',
      '4월 과학의 달 탐구대회 및 10월 교내 창의융합 과학축전 기획·운영',
      '에듀파인 과학교육활동지원·실험실안전관리비·창의융합과학체험 예산 집행',
      '폐시약 일괄 수거 신청, 과학교구 재물조사·불용처리 및 차년도 본예산 요구',
    ],
    keyStakeholders: [
      '교내 행정실(계약·물품관리·예산담당)',
      '과학실무사',
      '교무부(수상대장·학업성적관리)',
      '관할 교육지원청 중등교육지원과',
    ],
    top3SurvivalTips: [
      '3월 첫 주에 과학실무사와 안전·시약·수업지원 역할 분담표를 먼저 합의하고 시약장 잠금장치와 MSDS를 즉시 점검하세요.',
      '100만 원 초과 물품은 S2B 2인 견적 및 배송 기간을 고려해 행사 최소 D-14에 발주하고, 동일 품목 쪼개기 발주는 절대 피하세요.',
      '외부강사 초빙 시 성범죄·아동학대 경력조회 회신에 영업일 5일 이상 걸리므로 행사 D-21까지 동의서 징구와 학운위 안건 상정을 마치세요.',
    ],
  },
  monthlyTimeline: [
    {
      month: 3,
      tasks: [
        {
          title: '과학실험실 안전점검 및 MSDS·시약장 현행화',
          prepLeadDays: 7,
          deadlineHint: '3월 2주',
          procedureSteps: [
            '제1·2과학실 보안경·실험복·소화기·비상샤워기 수압 점검',
            '염산·수산화나트륨 등 위험 시약장 잠금장치 및 시약 대장 실물 일치 확인',
            'MSDS 바인더 현행화 및 안전관리계획 내부결재 완료',
          ],
          sourceFiles: [
            '01_2025_과학교육부_연간업무추진계획.hwpx',
            '02_2025_과학실_안전관리계획_및_MSDS점검표.hwpx',
          ],
          priority: 'high',
        },
        {
          title: '1학기 교과 실험재료 수요 취합 및 에듀파인 일괄 품의',
          prepLeadDays: 10,
          deadlineHint: '3월 15일',
          procedureSteps: [
            '학년별 과학교사 실험 소모품 수요조사 취합',
            'S2B 학교장터 단가 확인 및 산출기초 작성',
            '에듀파인 과학교육활동지원 세부사업 품의 및 행정실 발주 요청',
          ],
          sourceFiles: ['04_2025_1학기_실험재료_품의내역.csv'],
          priority: 'high',
        },
      ],
    },
    {
      month: 4,
      tasks: [
        {
          title: '과학의 달 교내 탐구대회 운영 및 시상',
          prepLeadDays: 21,
          deadlineHint: '4월 21일 전후',
          procedureSteps: [
            '교무부 수상대장 담당자와 시상 비율(참가자 20% 이내) 사전 협의',
            '운영계획 내부결재 및 행사 14일 전(4월 7일) S2B 키트 품의·발주',
            '대회 운영, 심사 결과 내부결재 및 상장 수여·생활기록부 연계',
          ],
          sourceFiles: [
            '01_2025_과학교육부_연간업무추진계획.hwpx',
            '03_2025_4월_과학의달_행사계획_및_품의서.txt',
          ],
          priority: 'high',
        },
      ],
    },
    {
      month: 5,
      tasks: [
        {
          title: '과학실 노후 안전장구 교체 구입',
          prepLeadDays: 10,
          deadlineHint: '5월 중순',
          procedureSteps: [
            '니트릴장갑·보안경·흡착포 잔량 확인',
            '실험실안전관리비 세부사업 품의 및 입고 검수',
          ],
          sourceFiles: ['04_2025_1학기_실험재료_품의내역.csv'],
          priority: 'medium',
        },
      ],
    },
    {
      month: 6,
      tasks: [
        {
          title: '학기말 수행평가용 광학·실험 소모품 보충',
          prepLeadDays: 10,
          deadlineHint: '6월 초순',
          procedureSteps: [
            '현미경 광원 램프·프레파라트 파손분 확인',
            '수행평가 시작 전 입고 완료되도록 에듀파인 품의',
          ],
          sourceFiles: ['04_2025_1학기_실험재료_품의내역.csv'],
          priority: 'low',
        },
      ],
    },
    {
      month: 7,
      tasks: [
        {
          title: '폐시약·폐수 일괄 수거 신청 및 1학기 안전점검 마무리',
          prepLeadDays: 14,
          deadlineHint: '7월 10일',
          procedureSteps: [
            '폐시약 목록표(엑셀) 및 성상별 분류 사진 대지 작성(미지시약 별도 표기)',
            '관할 교육지원청 중등교육지원과 공문 회신',
            '수거업체 방문일 행정실 주차장 통제 일정 사전 공유',
          ],
          sourceFiles: [
            '01_2025_과학교육부_연간업무추진계획.hwpx',
            '05_2025_폐시약_수거신청_공문회신.txt',
          ],
          priority: 'high',
        },
      ],
    },
    {
      month: 9,
      tasks: [
        {
          title: '교내 과학축전 학교운영위원회 안건 상정 및 외부강사 사전 조회',
          prepLeadDays: 21,
          deadlineHint: '9월 말일',
          procedureSteps: [
            '외부 체험활동비 포함 시 학운위 심의 안건 작성 및 상정',
            '외부강사 성범죄·아동학대 경력조회 동의서 징구 및 경찰서 조회 요청',
            '체험부스 재료 통합 견적서 확보(쪼개기 발주 금지)',
          ],
          sourceFiles: ['06_2025_과학축전_외부강사_위촉_및_지출결의.txt'],
          priority: 'high',
        },
      ],
    },
    {
      month: 10,
      tasks: [
        {
          title: '교내 창의융합 과학축전 운영 및 강사 수당 정산',
          prepLeadDays: 14,
          deadlineHint: '10월 18일',
          procedureSteps: [
            '부스별 재료 배부 및 안전 동선 점검',
            '외부강사 특강 운영 및 출강확인서·영수증 취합',
            '에듀파인 창의융합과학체험 지출결의 및 결과보고',
          ],
          sourceFiles: [
            '01_2025_과학교육부_연간업무추진계획.hwpx',
            '06_2025_과학축전_외부강사_위촉_및_지출결의.txt',
          ],
          priority: 'high',
        },
      ],
    },
    {
      month: 11,
      tasks: [
        {
          title: '과학교구 확충률 조사 및 노후 교구 불용 신청',
          prepLeadDays: 14,
          deadlineHint: '11월 3주',
          procedureSteps: [
            '에듀파인 물품관리 대장 출력 및 제1·2과학실 실물 대조',
            '내용연수 경과·파손 교구 불용신청서(사진 증빙 포함) 작성',
            '행정실 물품관리관 인계 및 교구설비기준 보고',
          ],
          sourceFiles: ['07_2025_과학교구_재물조사_및_불용처리.txt'],
          priority: 'medium',
        },
      ],
    },
    {
      month: 12,
      tasks: [
        {
          title: '차년도 과학교육부 본예산 요구서 제출',
          prepLeadDays: 10,
          deadlineHint: '12월 10일',
          procedureSteps: [
            '당해 연도 예산 집행률 및 불용 교구 교체 수요(전자저울·현미경) 반영',
            '세부사업별 산출기초 작성 후 행정실 예산담당 주무관 제출',
          ],
          sourceFiles: [
            '01_2025_과학교육부_연간업무추진계획.hwpx',
            '08_2026_차년도_예산요구서_및_인수인계메모.txt',
          ],
          priority: 'high',
        },
      ],
    },
    {
      month: 1,
      tasks: [
        {
          title: '연간 과학실 안전점검 대장 편철 및 결재',
          prepLeadDays: 7,
          deadlineHint: '1월 2주',
          procedureSteps: [
            '월별 안전점검표·MSDS 관리대장·폐시약 수거 확인서 일괄 편철',
            '학교장 최종 결재 후 과학준비실 문서함 보관',
          ],
          sourceFiles: ['08_2026_차년도_예산요구서_및_인수인계메모.txt'],
          priority: 'medium',
        },
      ],
    },
    {
      month: 2,
      tasks: [
        {
          title: '신학기 실험재료 수요조사 양식 준비 및 업무 인계',
          prepLeadDays: 10,
          deadlineHint: '2월 2주',
          procedureSteps: [
            '1학기 교과 실험재료 수요조사 양식(구글폼/엑셀) 정비',
            '차년도 운영계획 초안·시약장 열쇠·보안카드 행정실/신임자 인계',
          ],
          sourceFiles: ['08_2026_차년도_예산요구서_및_인수인계메모.txt'],
          priority: 'medium',
        },
      ],
    },
  ],
  budgetMap: [
    {
      budgetCategory: '과학교육활동지원 > 교과실험재료비',
      itemSummary: '1학기 교과 실험 소모품 일괄 구입 (S2B 학교장터)',
      prevYearAmount: '1,850,000원',
      timingMonth: 3,
      edufineNote: '학년별 과학교사 수요 취합 후 3월 15일까지 일괄 품의',
      sourceFile: '04_2025_1학기_실험재료_품의내역.csv',
    },
    {
      budgetCategory: '과학교육활동지원 > 과학행사운영비',
      itemSummary: '과학의 달 융합과학 키트 120세트(8,500원) + 토론용지·상장케이스',
      prevYearAmount: '1,200,000원',
      timingMonth: 4,
      edufineNote: '100만 원 초과로 S2B 2인 이상 견적 비교 필수, 행사 14일 전 발주',
      sourceFile: '03_2025_4월_과학의달_행사계획_및_품의서.txt',
    },
    {
      budgetCategory: '실험실안전관리비',
      itemSummary: '니트릴장갑·보안경·흡착포 등 안전장구 노후분 교체',
      prevYearAmount: '420,000원',
      timingMonth: 5,
      edufineNote: '안전점검 결과 기반 노후 품목 우선 교체',
      sourceFile: '04_2025_1학기_실험재료_품의내역.csv',
    },
    {
      budgetCategory: '과학교육활동지원 > 교과실험재료비',
      itemSummary: '현미경 광원 램프 및 프레파라트 보충 구입',
      prevYearAmount: '360,000원',
      timingMonth: 6,
      edufineNote: '학기말 수행평가 전 입고 여부 사전 확인',
      sourceFile: '04_2025_1학기_실험재료_품의내역.csv',
    },
    {
      budgetCategory: '창의융합과학체험 > 체험부스재료비·강사수당',
      itemSummary: '과학축전 체험부스 재료 2,150,000원 + 외부강사 2명(2시간) 460,000원',
      prevYearAmount: '2,610,000원',
      timingMonth: 10,
      edufineNote: '동일 품목 쪼개기 발주 금지, 단일 일괄 견적 및 강사 경력조회 후 지출결의',
      sourceFile: '06_2025_과학축전_외부강사_위촉_및_지출결의.txt',
    },
  ],
  templatesAndContacts: [
    {
      formName: '과학실험실 안전점검표 및 MSDS 관리대장',
      whenUsed: '매월 1회 및 학기초(3월·9월)',
      relatedOrgOrVendor: '교내 과학실무사 · 교육청 합동점검팀',
      cautionNote: '위험 시약장 잠금장치 및 대장 실물 일치 여부 우선 확인',
      sourceFile: '02_2025_과학실_안전관리계획_및_MSDS점검표.hwpx',
    },
    {
      formName: '교내 탐구대회 운영계획 및 시상계획서',
      whenUsed: '3월 말 ~ 4월 초 (행사 3주 전)',
      relatedOrgOrVendor: '교무부(수상대장 담당) · S2B 학교장터',
      cautionNote: '시상 비율(참가자 20% 이내) 학업성적관리규정 사전 확인',
      sourceFile: '03_2025_4월_과학의달_행사계획_및_품의서.txt',
    },
    {
      formName: '폐시약 목록표(엑셀) 및 성상별 사진 대지',
      whenUsed: '7월 10일 마감 (하계방학 전)',
      relatedOrgOrVendor: '관할 교육지원청 중등교육지원과',
      cautionNote: '미지시약(라벨 훼손)은 별도 목록 작성, 수거일 주차장 통제 행정실 공유',
      sourceFile: '05_2025_폐시약_수거신청_공문회신.txt',
    },
    {
      formName: '외부강사 성범죄·아동학대 경력조회 동의서 및 학운위 안건',
      whenUsed: '9월 말 (과학축전 최소 D-21)',
      relatedOrgOrVendor: '학교운영위원회 · 관할 경찰서 · 행정실',
      cautionNote: '경력조회 회신까지 영업일 5일 소요되므로 조기 징구 필수',
      sourceFile: '06_2025_과학축전_외부강사_위촉_및_지출결의.txt',
    },
    {
      formName: '노후 과학교구 불용신청서 및 차년도 본예산 요구서',
      whenUsed: '11월 3주 ~ 12월 10일',
      relatedOrgOrVendor: '교내 행정실(물품관리관 · 예산담당 주무관)',
      cautionNote: '내용연수 미경과 파손 시 사진 증빙·경위서 첨부, 12/10 본예산 기한 엄수',
      sourceFile: '07_2025_과학교구_재물조사_및_불용처리.txt',
    },
  ],
  pitfallsAndLessons: [
    {
      topic: '시약장 잠금장치 및 MSDS 불일치로 교육청 합동점검 시정 권고',
      whatWentWrongOrCareful:
        '전년도에 수산화나트륨·염산 보관 시약장의 잠금장치 미비 및 대장 미일치로 교육청 합동점검에서 시정 권고를 받았습니다.',
      recommendedAction:
        '개학 첫 주(3월 1~2주) 최우선 업무로 시약장 열쇠, 잠금 상태, MSDS 바인더와 시약 대장 일치 여부를 과학실무사와 합동 점검하세요.',
      sourceFile: '02_2025_과학실_안전관리계획_및_MSDS점검표.hwpx',
    },
    {
      topic: '과학의 달 수상 비율 미협의로 생활기록부 입력 직전 재조정',
      whatWentWrongOrCareful:
        '시상 비율(참가 인원의 20% 이내)을 교내 학업성적관리규정과 대조하지 않고 계획을 수립해 사후 수정이 발생했습니다.',
      recommendedAction:
        '3월 말 대회 계획 기안 전 교무부 수상대장 담당자와 시상 기준 및 상장 서식을 반드시 사전 협의하세요.',
      sourceFile: '03_2025_4월_과학의달_행사계획_및_품의서.txt',
    },
    {
      topic: '외부강사 성범죄·아동학대 경력조회 지연 및 쪼개기 발주 주의',
      whatWentWrongOrCareful:
        '경력조회 회신에 영업일 5일이 소요되어 행사 전날 간신히 완료되었고, 체험부스 재료 215만 원 발주 시 동일 품목 분할 발주 금지 규정에 유의해야 했습니다.',
      recommendedAction:
        '행사 최소 21일 전(9월 말)에 강사 동의서를 징구해 즉시 조회를 요청하고, 부스 재료는 단일 일괄 견적으로 품의하세요.',
      sourceFile: '06_2025_과학축전_외부강사_위촉_및_지출결의.txt',
    },
    {
      topic: '폐시약 수거일 방학 보충수업 차량 혼잡',
      whatWentWrongOrCareful:
        '수거업체 방문 당일 방학 보충수업과 겹쳐 차량 진입 통제에 혼선이 생겼습니다.',
      recommendedAction:
        '수거 확정일 통보 즉시 행정실과 주차장 통제 및 수거 동선을 사전 공유하세요.',
      sourceFile: '05_2025_폐시약_수거신청_공문회신.txt',
    },
  ],
};

/**
 * API 키가 미입력된 체험 모드일 때 로컬 문서 원문에서 키워드 기반으로 근거를 찾아 답변하는 오프라인 Q&A 폴백
 */
export function answerQaLocallyFromDocs(
  question: string,
  docs: Array<{ fileName: string; redactedText?: string }>,
): { answer: string; citations: QaCitation[] } {
  const tokens = question
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  const scored = docs
    .filter((d) => d.redactedText)
    .map((doc) => {
      const text = doc.redactedText ?? '';
      let score = 0;
      for (const token of tokens) {
        if (text.includes(token) || doc.fileName.includes(token)) {
          score += 2;
        }
      }
      return { doc, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  if (scored.length === 0) {
    return {
      answer:
        '현재 API 키 미연결(로컬 미리보기) 상태이며, 업로드된 문서에서 질문과 직접 일치하는 키워드를 찾지 못했습니다. 상단의 [API 키 설정]에서 Google AI Studio 키를 연결하면 Gemini 3.5 Flash-Lite의 File Search 의미 기반 검색으로 정확한 답변을 받을 수 있습니다.',
      citations: [],
    };
  }

  const excerpts = scored.map(({ doc }) => {
    const lines = (doc.redactedText ?? '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const matchingLines = lines.filter((line) => tokens.some((t) => line.includes(t))).slice(0, 3);
    const body = (matchingLines.length > 0 ? matchingLines : lines.slice(0, 2)).join('\n  ');
    return `• **${doc.fileName}**\n  ${body}`;
  });

  return {
    answer: `[로컬 키워드 검색 미리보기]\n전임자 업무 폴더에서 관련 근거 ${scored.length}건을 찾았습니다:\n\n${excerpts.join('\n\n')}\n\n※ 더 정확한 문맥 요약·후속 질문(Implicit Caching)은 상단 [API 키 설정]에 무료 Google AI Studio 키를 입력해 활성화할 수 있습니다.`,
    citations: scored.map(({ doc }) => ({
      fileName: doc.fileName,
      source: '로컬 문서 미리보기',
    })),
  };
}
