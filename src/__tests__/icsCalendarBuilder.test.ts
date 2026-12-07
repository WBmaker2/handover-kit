import { describe, expect, it } from 'vitest';
import { SAMPLE_SCIENCE_MANUAL } from '../data/sampleScienceDept';
import {
  buildCalendarEvents,
  buildHandoverIcs,
  foldIcsLine,
  resolveDayFromHint,
} from '../services/export/icsCalendarBuilder';

describe('icsCalendarBuilder', () => {
  it('RFC 5545 VCALENDAR/VEVENT 구조와 CRLF 줄바꿈 및 75-octet 폴딩 규격을 준수한다', () => {
    const ics = buildHandoverIcs(SAMPLE_SCIENCE_MANUAL, {
      baseAcademicYear: 2026,
      includePrepStartEvents: true,
      now: new Date('2026-03-01T00:00:00Z'),
    });

    // 모든 줄바꿈은 CRLF(\r\n)이어야 하며 단독 LF가 없어야 함
    expect(ics.endsWith('\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '')).not.toContain('\n');

    expect(ics).toContain('BEGIN:VCALENDAR\r\n');
    expect(ics).toContain('VERSION:2.0\r\n');
    expect(ics).toContain('END:VCALENDAR\r\n');
    expect(ics).toContain('BEGIN:VEVENT\r\n');
    expect(ics).toContain('DTSTART;VALUE=DATE:');
    expect(ics).toContain('SUMMARY:');
    expect(ics).toContain('DESCRIPTION:');
    expect(ics).toContain('BEGIN:VALARM\r\n');

    // 모든 물리적 행은 UTF-8 75바이트 이하
    const encoder = new TextEncoder();
    const lines = ics.split('\r\n').filter((line) => line.length > 0);
    for (const line of lines) {
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    }
  });

  it('학사연도(3~12월은 당해연도, 1~2월은 익년)와 D-day 사전 준비 이벤트를 정확히 생성한다', () => {
    const events = buildCalendarEvents(SAMPLE_SCIENCE_MANUAL, {
      baseAcademicYear: 2026,
      includePrepStartEvents: true,
    });

    // 4월 21일 과학의 달 본 일정(20260421) + D-21 사전 준비(20260331)
    const scienceDay = events.find(
      (e) => e.category === 'DEADLINE' && e.summary.includes('과학의 달'),
    );
    const scienceDayPrep = events.find(
      (e) => e.category === 'PREP_START' && e.summary.includes('과학의 달'),
    );
    expect(scienceDay?.startDate).toBe('20260421');
    expect(scienceDayPrep?.startDate).toBe('20260331');

    // 익년 1월·2월 일정은 2027년으로 배치되어야 함
    const febEvent = events.find(
      (e) => e.category === 'DEADLINE' && e.month === 2,
    );
    expect(febEvent?.startDate.startsWith('202702')).toBe(true);
  });

  it('deadlineHint 파서와 긴 한글 라인 폴딩이 정상 동작한다', () => {
    expect(resolveDayFromHint(2026, 4, '4월 21일 전후')).toBe(21);
    expect(resolveDayFromHint(2026, 3, '3월 2주')).toBe(12);
    expect(resolveDayFromHint(2026, 9, '9월 말일')).toBe(27);

    const longLine = `SUMMARY:${'가나다라마바사아자차카타파하'.repeat(5)}`;
    const folded = foldIcsLine(longLine);
    expect(folded).toContain('\r\n ');
    const unfolded = folded.replace(/\r\n /g, '');
    expect(unfolded).toBe(longLine);
  });
});
