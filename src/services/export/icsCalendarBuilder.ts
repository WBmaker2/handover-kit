import type { CalendarEventItem, HandoverManual } from '../../types/handover';

const CRLF = '\r\n';

/**
 * RFC 5545 TEXT 값 이스케이프
 */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/**
 * RFC 5545 Section 3.1: 75-octet 제한 라인 폴딩 (UTF-8 바이트 기준)
 */
export function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) {
    return line;
  }

  const folded: string[] = [];
  let current = '';
  let currentBytes = 0;

  for (const ch of line) {
    const chBytes = encoder.encode(ch).length;
    const limit = folded.length === 0 ? 75 : 74; // 후속 줄은 선행 공백(1바이트) 포함 75바이트 이내
    if (currentBytes + chBytes > limit && current.length > 0) {
      folded.push(current);
      current = ch;
      currentBytes = chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) {
    folded.push(current);
  }

  return folded.map((part, idx) => (idx === 0 ? part : ` ${part}`)).join(CRLF);
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatDateYmd(date: Date): string {
  return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}`;
}

function formatUtcStamp(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  );
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

/**
 * deadlineHint 문자열에서 해당 월의 대표 일자 추출
 * - "4월 21일" -> 21
 * - "3월 2주" -> 12 / "초" -> 5 / "중순" -> 15 / "말" -> 해당 월 말일
 */
export function resolveDayFromHint(year: number, month: number, deadlineHint: string): number {
  const maxDay = daysInMonth(year, month);

  const exactDayMatch = deadlineHint.match(/(\d{1,2})\s*일/);
  if (exactDayMatch) {
    const parsed = parseInt(exactDayMatch[1], 10);
    if (parsed >= 1 && parsed <= maxDay) return parsed;
  }

  const weekMatch = deadlineHint.match(/(\d)\s*주/);
  if (weekMatch) {
    const week = parseInt(weekMatch[1], 10);
    const approx = Math.min(maxDay, Math.max(1, (week - 1) * 7 + 5));
    return approx;
  }

  if (/말일|하순|월말/.test(deadlineHint)) return Math.min(maxDay, 27);
  if (/초순|월초/.test(deadlineHint)) return 5;
  if (/중순/.test(deadlineHint)) return 15;

  return 15;
}

function addDays(base: Date, delta: number): Date {
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + delta);
  return next;
}

function parseAcademicBaseYear(academicYearStr: string, fallbackYear: number): number {
  const match = academicYearStr.match(/(20\d{2})/);
  return match ? parseInt(match[1], 10) : fallbackYear;
}

/**
 * HandoverManual의 monthlyTimeline을 CalendarEventItem 목록으로 변환
 */
export function buildCalendarEvents(
  manual: HandoverManual,
  options?: { baseAcademicYear?: number; includePrepStartEvents?: boolean },
): CalendarEventItem[] {
  const baseYear = parseAcademicBaseYear(
    manual.overview.academicYear,
    options?.baseAcademicYear ?? new Date().getFullYear(),
  );
  const includePrep = options?.includePrepStartEvents ?? true;
  const events: CalendarEventItem[] = [];

  for (const group of manual.monthlyTimeline) {
    // 학사연도 규칙: 3~12월은 baseYear, 1~2월은 baseYear + 1
    const eventYear = group.month >= 3 ? baseYear : baseYear + 1;

    group.tasks.forEach((task, idx) => {
      const targetDay = resolveDayFromHint(eventYear, group.month, task.deadlineHint);
      const targetDate = new Date(eventYear, group.month - 1, targetDay);
      const nextDate = addDays(targetDate, 1);

      const stepsText =
        task.procedureSteps.length > 0
          ? `절차: ${task.procedureSteps.join(' -> ')}`
          : '절차: 인수인계 매뉴얼 참조';
      const sourcesText =
        task.sourceFiles.length > 0
          ? `참고 파일: ${task.sourceFiles.join(', ')}`
          : '참고 파일: 전임자 업무 폴더';

      const baseSlug = `${eventYear}${pad2(group.month)}-${idx + 1}`;

      // 1. 본 업무 마감/추진 일정
      events.push({
        uid: `handover-${baseSlug}-deadline@handover-kit.local`,
        summary: `[${manual.overview.departmentName}] ${task.title}`,
        description: `추진 시기: ${task.deadlineHint}\n중요도: ${task.priority.toUpperCase()}\n${stepsText}\n${sourcesText}`,
        startDate: formatDateYmd(targetDate),
        endDate: formatDateYmd(nextDate),
        category: 'DEADLINE',
        month: group.month,
        sourceFiles: task.sourceFiles,
      });

      // 2. 사전 준비/기안 시작일(D-day) 일정
      if (includePrep && task.prepLeadDays > 0) {
        const prepDate = addDays(targetDate, -task.prepLeadDays);
        const prepEnd = addDays(prepDate, 1);
        events.push({
          uid: `handover-${baseSlug}-prep@handover-kit.local`,
          summary: `[D-${task.prepLeadDays} 기안·준비] ${task.title}`,
          description: `본 업무(${task.deadlineHint}) 사전 준비 시작일입니다.\n${stepsText}\n${sourcesText}`,
          startDate: formatDateYmd(prepDate),
          endDate: formatDateYmd(prepEnd),
          category: 'PREP_START',
          month: group.month,
          sourceFiles: task.sourceFiles,
        });
      }
    });
  }

  return events;
}

/**
 * RFC 5545 표준 .ics 문자열 생성 (CRLF 줄바꿈 + 75-octet 폴딩)
 */
export function buildHandoverIcs(
  manual: HandoverManual,
  options?: { baseAcademicYear?: number; includePrepStartEvents?: boolean; now?: Date },
): string {
  const events = buildCalendarEvents(manual, options);
  const dtStamp = formatUtcStamp(options?.now ?? new Date());
  const calName = `${manual.overview.academicYear} ${manual.overview.departmentName} 업무 일정`;

  const rawLines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//HandoverKit//Annual Handover Calendar//KO',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calName)}`,
    'X-WR-TIMEZONE:Asia/Seoul',
  ];

  for (const ev of events) {
    rawLines.push(
      'BEGIN:VEVENT',
      `UID:${ev.uid}`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;VALUE=DATE:${ev.startDate}`,
      `DTEND;VALUE=DATE:${ev.endDate}`,
      `SUMMARY:${escapeIcsText(ev.summary)}`,
      `DESCRIPTION:${escapeIcsText(ev.description)}`,
      `CATEGORIES:${ev.category === 'PREP_START' ? '사전준비' : '업무마감'}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'TRIGGER:-P1D',
      `DESCRIPTION:${escapeIcsText(`${ev.summary} 일정 하루 전 알림`)}`,
      'END:VALARM',
      'END:VEVENT',
    );
  }

  rawLines.push('END:VCALENDAR');

  return rawLines.map(foldIcsLine).join(CRLF) + CRLF;
}

export function buildHandoverIcsBlob(
  manual: HandoverManual,
  options?: { baseAcademicYear?: number; includePrepStartEvents?: boolean },
): Blob {
  const content = buildHandoverIcs(manual, options);
  return new Blob([content], { type: 'text/calendar;charset=utf-8' });
}

export function createIcsFileName(manual: HandoverManual): string {
  const safeDept = manual.overview.departmentName.replace(/[\\/:*?"<>|\s]+/g, '_');
  const safeYear = manual.overview.academicYear.replace(/[\\/:*?"<>|\s]+/g, '');
  return `${safeYear}_${safeDept}_업무마감캘린더.ics`;
}
