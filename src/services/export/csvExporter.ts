import type { HandoverManual } from '../../types/handover';

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * 연간 인수인계 체크리스트 및 예산 참고표 UTF-8 BOM CSV 생성 (엑셀 한글 깨짐 방지)
 */
export function buildChecklistCsv(
  manual: HandoverManual,
  completedTasks: Record<string, boolean> = {},
  taskNotes: Record<string, string> = {},
): string {
  const headers = [
    '시행 월',
    '완료 여부',
    '중요도',
    '핵심 업무명',
    '추진/마감 시기',
    '사전 준비(D-day)',
    '단계별 절차',
    '원본 참고 파일',
    '담당자 메모',
  ];

  const rows: string[][] = [headers];

  for (const group of manual.monthlyTimeline) {
    for (const task of group.tasks) {
      const key = `${group.month}:${task.title}`;
      rows.push([
        `${group.month}월`,
        completedTasks[key] ? '완료' : '미완료',
        task.priority === 'high' ? '필수' : task.priority === 'medium' ? '권장' : '참고',
        task.title,
        task.deadlineHint,
        `D-${task.prepLeadDays}`,
        task.procedureSteps.join(' > '),
        task.sourceFiles.join(', '),
        taskNotes[key] ?? '',
      ]);
    }
  }

  const csvBody = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  return `\uFEFF${csvBody}\r\n`;
}

export function buildChecklistCsvBlob(
  manual: HandoverManual,
  completedTasks: Record<string, boolean> = {},
  taskNotes: Record<string, string> = {},
): Blob {
  const csv = buildChecklistCsv(manual, completedTasks, taskNotes);
  return new Blob([csv], { type: 'text/csv;charset=utf-8' });
}

export function createCsvFileName(manual: HandoverManual): string {
  const safeDept = manual.overview.departmentName.replace(/[\\/:*?"<>|\s]+/g, '_');
  const safeYear = manual.overview.academicYear.replace(/[\\/:*?"<>|\s]+/g, '');
  return `${safeYear}_${safeDept}_연간체크리스트.csv`;
}
