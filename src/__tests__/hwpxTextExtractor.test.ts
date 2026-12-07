import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { extractHwpxText } from '../services/parsers/hwpxTextExtractor';

async function buildMockHwpx(section0Xml: string, section1Xml?: string): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file('mimetype', 'application/hwp+zip', { compression: 'STORE' });
  zip.file('Contents/section0.xml', section0Xml);
  if (section1Xml) {
    zip.file('Contents/section1.xml', section1Xml);
  }
  return zip.generateAsync({ type: 'uint8array' });
}

describe('hwpxTextExtractor', () => {
  it('HWPX 문단(<hp:p>)과 표(<hp:tbl>)를 마크다운 테이블 포함 텍스트로 정확히 추출한다', async () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<hs:sec xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph">
  <hp:p id="1"><hp:run><hp:t>2025학년도 과학교육부 연간계획</hp:t></hp:run></hp:p>
  <hp:p id="2">
    <hp:run>
      <hp:tbl rowCnt="2" colCnt="3">
        <hp:tr>
          <hp:tc><hp:subList><hp:p><hp:run><hp:t>월</hp:t></hp:run></hp:p></hp:subList></hp:tc>
          <hp:tc><hp:subList><hp:p><hp:run><hp:t>핵심업무</hp:t></hp:run></hp:p></hp:subList></hp:tc>
          <hp:tc><hp:subList><hp:p><hp:run><hp:t>예산</hp:t></hp:run></hp:p></hp:subList></hp:tc>
        </hp:tr>
        <hp:tr>
          <hp:tc><hp:subList><hp:p><hp:run><hp:t>4월</hp:t></hp:run></hp:p></hp:subList></hp:tc>
          <hp:tc><hp:subList><hp:p><hp:run><hp:t>과학의 달 탐구대회</hp:t></hp:run></hp:p></hp:subList></hp:tc>
          <hp:tc><hp:subList><hp:p><hp:run><hp:t>1,200,000원</hp:t></hp:run></hp:p></hp:subList></hp:tc>
        </hp:tr>
      </hp:tbl>
    </hp:run>
  </hp:p>
</hs:sec>`;

    const bytes = await buildMockHwpx(xml);
    const extracted = await extractHwpxText(bytes);

    expect(extracted.sectionCount).toBe(1);
    expect(extracted.paragraphCount).toBe(1);
    expect(extracted.tableCount).toBe(1);
    expect(extracted.text).toContain('2025학년도 과학교육부 연간계획');
    expect(extracted.text).toContain('| 월 | 핵심업무 | 예산 |');
    expect(extracted.text).toContain('| --- | --- | --- |');
    expect(extracted.text).toContain('| 4월 | 과학의 달 탐구대회 | 1,200,000원 |');
  });

  it('다중 섹션(section0, section1)을 순서대로 병합 추출한다', async () => {
    const s0 = `<hs:sec xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph"><hp:p><hp:run><hp:t>첫번째 섹션</hp:t></hp:run></hp:p></hs:sec>`;
    const s1 = `<hs:sec xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph"><hp:p><hp:run><hp:t>두번째 섹션</hp:t></hp:run></hp:p></hs:sec>`;

    const bytes = await buildMockHwpx(s0, s1);
    const extracted = await extractHwpxText(bytes);

    expect(extracted.sectionCount).toBe(2);
    expect(extracted.text.indexOf('첫번째 섹션')).toBeLessThan(
      extracted.text.indexOf('두번째 섹션'),
    );
  });

  it('Contents/section*.xml이 없는 잘못된 ZIP이면 명확한 에러를 던진다', async () => {
    const zip = new JSZip();
    zip.file('dummy.txt', 'hello');
    const bytes = await zip.generateAsync({ type: 'uint8array' });
    await expect(extractHwpxText(bytes)).rejects.toThrow(/section\*\.xml/i);
  });
});
