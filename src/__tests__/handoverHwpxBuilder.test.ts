import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { SAMPLE_SCIENCE_MANUAL } from '../data/sampleScienceDept';
import { buildHandoverHwpxBuffer } from '../services/export/handoverHwpxBuilder';
import { extractHwpxText } from '../services/parsers/hwpxTextExtractor';

describe('handoverHwpxBuilder', () => {
  it('ZIP 최우선 엔트리로 mimetype을 무압축(STORE, method=0)으로 기록한다', async () => {
    const bytes = await buildHandoverHwpxBuffer(SAMPLE_SCIENCE_MANUAL, {
      taskNotes: {
        '4:과학의 달 교내 탐구대회 운영 및 시상': '올해는 4월 18일(금)로 앞당겨 기안',
      },
    });

    // ZIP Local File Header (PK\x03\x04) 직접 검증
    expect(bytes[0]).toBe(0x50); // 'P'
    expect(bytes[1]).toBe(0x4b); // 'K'
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);

    // bytes[8..9] = compression method (0 = STORE, 8 = DEFLATE)
    const compressionMethod = bytes[8] | (bytes[9] << 8);
    expect(compressionMethod).toBe(0);

    // bytes[26..27] = filename length ('mimetype' = 8)
    const fileNameLength = bytes[26] | (bytes[27] << 8);
    expect(fileNameLength).toBe(8);

    const firstFileName = new TextDecoder().decode(bytes.slice(30, 30 + fileNameLength));
    expect(firstFileName).toBe('mimetype');

    const zip = await JSZip.loadAsync(bytes);
    expect(await zip.file('mimetype')?.async('string')).toBe('application/hwp+zip');
    expect(zip.file('META-INF/container.xml')).not.toBeNull();
    expect(zip.file('Contents/content.hpf')).not.toBeNull();
    expect(zip.file('Contents/header.xml')).not.toBeNull();
    expect(zip.file('Contents/section0.xml')).not.toBeNull();
    expect(zip.file('version.xml')).not.toBeNull();
  });

  it('생성된 .hwpx XML이 모두 유효하며 hwpxTextExtractor로 양방향 라운드트립 추출된다', async () => {
    const bytes = await buildHandoverHwpxBuffer(SAMPLE_SCIENCE_MANUAL, {
      taskNotes: {
        '3:과학실험실 안전점검 및 MSDS·시약장 현행화': '시약장 열쇠 2개 행정실 확인 완료',
      },
    });

    const zip = await JSZip.loadAsync(bytes);
    const parser = new DOMParser();

    for (const xmlPath of [
      'META-INF/container.xml',
      'Contents/content.hpf',
      'Contents/header.xml',
      'Contents/section0.xml',
    ]) {
      const xmlText = await zip.file(xmlPath)!.async('string');
      const parsed = parser.parseFromString(xmlText, 'application/xml');
      expect(parsed.getElementsByTagName('parsererror').length).toBe(0);
    }

    // 양방향 라운드트립: 생성된 매뉴얼 .hwpx를 다시 추출기로 파싱
    const roundTrip = await extractHwpxText(bytes);
    expect(roundTrip.tableCount).toBeGreaterThanOrEqual(4);
    expect(roundTrip.text).toContain('2026학년도 과학교육부 연간 업무 인수인계 매뉴얼');
    expect(roundTrip.text).toContain('과학실험실 안전점검 및 MSDS·시약장 현행화');
    expect(roundTrip.text).toContain('시약장 열쇠 2개 행정실 확인 완료');
    expect(roundTrip.text).toContain('1,850,000원');
    expect(roundTrip.text).toContain('02_2025_과학실_안전관리계획_및_MSDS점검표.hwpx');
  });
});
