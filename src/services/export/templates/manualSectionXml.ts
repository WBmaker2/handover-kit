import type { HandoverManual } from '../../../types/handover';
import { escapeXml } from './contentHpf';

// A4 공문 본문 폭: 59528 - (좌 5669 + 우 5669) = 48190 hwpunit (좌우 여백 20mm)
const CONTENT_WIDTH = 48190;

let idCounter = 1000;
function nextId(): number {
  idCounter += 1;
  return idCounter;
}

function paragraphXml(
  text: string,
  options?: { paraPr?: number; charPr?: number },
): string {
  const paraPr = options?.paraPr ?? 0;
  const charPr = options?.charPr ?? 0;
  return `<hp:p id="${nextId()}" paraPrIDRef="${paraPr}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="${charPr}"><hp:t>${escapeXml(text)}</hp:t></hp:run></hp:p>`;
}

interface TableCellSpec {
  lines: Array<{ text: string; charPr?: number }>;
  isHeader?: boolean;
  borderFillId?: number;
}

function tableXml(
  colWidths: number[],
  rows: TableCellSpec[][],
): string {
  const rowCnt = rows.length;
  const colCnt = colWidths.length;
  const totalWidth = colWidths.reduce((a, b) => a + b, 0);

  const trXmlList = rows
    .map((cells, rowIdx) => {
      const tcXmlList = cells
        .map((cell, colIdx) => {
          const width = colWidths[colIdx] ?? Math.floor(totalWidth / colCnt);
          const borderFillIDRef = cell.borderFillId ?? (cell.isHeader ? 3 : 2);
          const innerParas =
            cell.lines.length > 0
              ? cell.lines
                  .map((line) =>
                    paragraphXml(line.text, {
                      paraPr: 3,
                      charPr: line.charPr ?? (cell.isHeader ? 3 : 0),
                    }),
                  )
                  .join('')
              : paragraphXml('', { paraPr: 3, charPr: 0 });

          return `<hp:tc name="" header="${cell.isHeader ? 1 : 0}" hasMargin="1" protect="0" editable="0" dirty="0" borderFillIDRef="${borderFillIDRef}">
            <hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">${innerParas}</hp:subList>
            <hp:cellAddr colAddr="${colIdx}" rowAddr="${rowIdx}"/>
            <hp:cellSpan colSpan="1" rowSpan="1"/>
            <hp:cellSz width="${width}" height="1200"/>
            <hp:cellMargin left="280" right="280" top="180" bottom="180"/>
          </hp:tc>`;
        })
        .join('');
      return `<hp:tr>${tcXmlList}</hp:tr>`;
    })
    .join('');

  return `<hp:p id="${nextId()}" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="0">
      <hp:tbl id="${nextId()}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="${rowCnt}" colCnt="${colCnt}" cellSpacing="0" borderFillIDRef="2" noAdjust="0">
        <hp:sz width="${totalWidth}" widthRelTo="ABSOLUTE" height="${rowCnt * 1400}" heightRelTo="ABSOLUTE" protect="0"/>
        <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>
        <hp:outMargin left="0" right="0" top="140" bottom="240"/>
        <hp:inMargin left="280" right="280" top="160" bottom="160"/>
        ${trXmlList}
      </hp:tbl>
    </hp:run>
  </hp:p>`;
}

function priorityLabel(priority: 'high' | 'medium' | 'low'): string {
  if (priority === 'high') return '[필수]';
  if (priority === 'medium') return '[권장]';
  return '[참고]';
}

export function buildManualSectionXml(
  manual: HandoverManual,
  taskNotes: Record<string, string> = {},
): string {
  idCounter = 1000;
  const elements: string[] = [];

  // A4 공문 표준 여백 설정 (상 20mm, 하 15mm, 좌/우 20mm, 머리말/꼬리말 10mm)
  const firstParaWithSecPr = `<hp:p id="${nextId()}" paraPrIDRef="1" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="1">
      <hp:secPr id="" textDirection="HORIZONTAL" spaceColumns="1134" tabStop="8000" outlineShapeIDRef="1" memoShapeIDRef="0" textVerticalWidthHead="0">
        <hp:grid lineGrid="0" charGrid="0" wonggojiFormat="0"/>
        <hp:startNum pageStartsOn="BOTH" page="0" pic="0" tbl="0" equation="0"/>
        <hp:visibility hideFirstHeader="0" hideFirstFooter="0" hideFirstMasterPage="0" border="SHOW_ALL" fill="SHOW_ALL" hideFirstPageNum="0" hideFirstEmptyLine="0" showLineNumber="0"/>
        <hp:pagePr landscape="WIDELY" width="59528" height="84188" gutterType="LEFT_ONLY">
          <hp:margin header="2834" footer="2834" gutter="0" left="5669" right="5669" top="5669" bottom="4252"/>
        </hp:pagePr>
      </hp:secPr>
      <hp:t>${escapeXml(`${manual.overview.academicYear} ${manual.overview.departmentName} 연간 업무 인수인계 매뉴얼`)}</hp:t>
    </hp:run>
  </hp:p>`;
  elements.push(firstParaWithSecPr);

  elements.push(
    paragraphXml(
      `작성 도구: HandoverKit (Gemini 3.5 Flash-Lite 기반 자동 압축) | 작성일: ${new Date().toLocaleDateString('ko-KR')}`,
      { paraPr: 1, charPr: 4 },
    ),
  );

  // 1. 업무 개요 및 신임 담당자 생존 가이드 TOP 3 박스
  elements.push(paragraphXml('1. 담당 업무 개요 및 신임 담당자 생존 가이드 TOP 3', { paraPr: 2, charPr: 2 }));

  const overviewRows: TableCellSpec[][] = [
    [
      { lines: [{ text: '핵심 직무 영역' }], isHeader: true },
      {
        lines: manual.overview.coreResponsibilities.map((r) => ({ text: `• ${r}` })),
      },
    ],
    [
      { lines: [{ text: '주요 협업 대상' }], isHeader: true },
      {
        lines: [{ text: manual.overview.keyStakeholders.join(' · ') || '교내 관련 부서 및 행정실' }],
      },
    ],
  ];
  elements.push(tableXml([11000, CONTENT_WIDTH - 11000], overviewRows));

  // 생존 팁 강조 박스 (1행 1열 표, borderFill 4)
  const survivalTipLines = [
    { text: '★ 신임 담당자 3월 생존 가이드 TOP 3', charPr: 3 },
    ...manual.overview.top3SurvivalTips.map((tip, idx) => ({
      text: `${idx + 1}. ${tip}`,
      charPr: 0,
    })),
  ];
  elements.push(
    tableXml([CONTENT_WIDTH], [[{ lines: survivalTipLines, borderFillId: 4 }]]),
  );

  // 2. 3월~익년 2월 월별 추진 일정표
  elements.push(paragraphXml('2. 연간 월별 추진 일정표 (3월 ~ 익년 2월)', { paraPr: 2, charPr: 2 }));

  const timelineRows: TableCellSpec[][] = [
    [
      { lines: [{ text: '월' }], isHeader: true },
      { lines: [{ text: '핵심 업무 및 추진 시기' }], isHeader: true },
      { lines: [{ text: '사전 준비' }], isHeader: true },
      { lines: [{ text: '단계별 절차 및 인수인계 메모' }], isHeader: true },
      { lines: [{ text: '원본 참고 파일' }], isHeader: true },
    ],
  ];

  for (const group of manual.monthlyTimeline) {
    for (const task of group.tasks) {
      const noteKey = `${group.month}:${task.title}`;
      const userNote = taskNotes[noteKey]?.trim();
      const stepLines = task.procedureSteps.map((s, i) => ({
        text: `${i + 1}) ${s}`,
        charPr: 0,
      }));
      if (userNote) {
        stepLines.push({ text: `[인계자/신임자 메모] ${userNote}`, charPr: 4 });
      }
      timelineRows.push([
        { lines: [{ text: `${group.month}월`, charPr: 3 }] },
        {
          lines: [
            { text: `${priorityLabel(task.priority)} ${task.title}`, charPr: 3 },
            { text: `시기: ${task.deadlineHint}`, charPr: 4 },
          ],
        },
        { lines: [{ text: `D-${task.prepLeadDays}`, charPr: 3 }] },
        { lines: stepLines.length > 0 ? stepLines : [{ text: '세부 절차 참고 문서 확인' }] },
        {
          lines:
            task.sourceFiles.length > 0
              ? task.sourceFiles.map((f) => ({ text: f, charPr: 4 }))
              : [{ text: '-', charPr: 4 }],
        },
      ]);
    }
  }

  elements.push(tableXml([3600, 11800, 4400, 19390, 9000], timelineRows));

  // 3. 에듀파인 예산 집행 참고표
  elements.push(paragraphXml('3. 에듀파인 예산 집행 참고표', { paraPr: 2, charPr: 2 }));

  const budgetRows: TableCellSpec[][] = [
    [
      { lines: [{ text: '시기' }], isHeader: true },
      { lines: [{ text: '에듀파인 세부사업/과목' }], isHeader: true },
      { lines: [{ text: '품목 및 산출기초 요약' }], isHeader: true },
      { lines: [{ text: '전년도 집행액' }], isHeader: true },
      { lines: [{ text: '품의 유의사항 / 출처' }], isHeader: true },
    ],
  ];

  for (const item of manual.budgetMap) {
    budgetRows.push([
      { lines: [{ text: `${item.timingMonth}월`, charPr: 3 }] },
      { lines: [{ text: item.budgetCategory, charPr: 3 }] },
      { lines: [{ text: item.itemSummary }] },
      { lines: [{ text: item.prevYearAmount }] },
      {
        lines: [
          { text: item.edufineNote || '-' },
          ...(item.sourceFile ? [{ text: `출처: ${item.sourceFile}`, charPr: 4 }] : []),
        ],
      },
    ]);
  }
  elements.push(tableXml([3600, 10800, 13400, 7200, 13190], budgetRows));

  // 4. 자주 쓰는 서식 · 유관기관 절차
  elements.push(paragraphXml('4. 필수 서식 및 유관기관 협업 절차', { paraPr: 2, charPr: 2 }));

  const formRows: TableCellSpec[][] = [
    [
      { lines: [{ text: '서식 / 공문명' }], isHeader: true },
      { lines: [{ text: '사용 시점' }], isHeader: true },
      { lines: [{ text: '유관기관 / 제출처' }], isHeader: true },
      { lines: [{ text: '작성 유의사항 / 참고 파일' }], isHeader: true },
    ],
  ];

  for (const form of manual.templatesAndContacts) {
    formRows.push([
      { lines: [{ text: form.formName, charPr: 3 }] },
      { lines: [{ text: form.whenUsed }] },
      { lines: [{ text: form.relatedOrgOrVendor }] },
      {
        lines: [
          { text: form.cautionNote || '-' },
          ...(form.sourceFile ? [{ text: `참고: ${form.sourceFile}`, charPr: 4 }] : []),
        ],
      },
    ]);
  }
  elements.push(tableXml([11500, 7500, 10500, 18690], formRows));

  // 5. 전년도 시행착오 & 신임 담당자 필수 주의사항
  elements.push(paragraphXml('5. 전년도 시행착오 및 핵심 주의사항', { paraPr: 2, charPr: 2 }));

  if (manual.pitfallsAndLessons.length === 0) {
    elements.push(paragraphXml('등록된 주의사항이 없습니다.'));
  } else {
    for (let i = 0; i < manual.pitfallsAndLessons.length; i += 1) {
      const pitfall = manual.pitfallsAndLessons[i];
      elements.push(
        paragraphXml(
          `[${i + 1}] ${pitfall.topic}${pitfall.sourceFile ? ` (참고: ${pitfall.sourceFile})` : ''}`,
          { paraPr: 0, charPr: 3 },
        ),
      );
      elements.push(
        paragraphXml(`  • 주의 요인: ${pitfall.whatWentWrongOrCareful}`, { paraPr: 0, charPr: 0 }),
      );
      elements.push(
        paragraphXml(`  • 권장 조치: ${pitfall.recommendedAction}`, { paraPr: 0, charPr: 0 }),
      );
    }
  }

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>
<hs:sec xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head">
${elements.join('\n')}
</hs:sec>`;
}

export function buildPreviewText(manual: HandoverManual): string {
  const lines = [
    `${manual.overview.academicYear} ${manual.overview.departmentName} 연간 업무 인수인계 매뉴얼`,
    '',
    '[생존 가이드 TOP 3]',
    ...manual.overview.top3SurvivalTips.map((t, i) => `${i + 1}. ${t}`),
    '',
    `월별 업무: ${manual.monthlyTimeline.reduce((acc, g) => acc + g.tasks.length, 0)}건 / 예산 과목: ${manual.budgetMap.length}건 / 주의사항: ${manual.pitfallsAndLessons.length}건`,
  ];
  return lines.join('\n');
}
