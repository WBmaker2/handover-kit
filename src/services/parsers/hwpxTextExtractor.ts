import JSZip from 'jszip';

export interface HwpxExtractionResult {
  text: string;
  paragraphCount: number;
  tableCount: number;
  sectionCount: number;
}

function getLocalName(node: Element): string {
  return (node.localName || node.tagName.split(':').pop() || '').toLowerCase();
}

function sanitizeCellText(value: string): string {
  return value.replace(/\r?\n/g, ' ').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
}

function extractTextFromParagraphElement(pElement: Element): string {
  // 표가 문단 안에 중첩된 경우, 표 안의 텍스트는 별도 table 처리에 맡기고 직계 텍스트만 수집
  const chunks: string[] = [];

  function walk(node: Node): void {
    if (node.nodeType === 1) {
      const el = node as Element;
      const local = getLocalName(el);
      if (local === 'tbl') {
        return;
      }
      if (local === 't') {
        const text = el.textContent ?? '';
        if (text) {
          chunks.push(text);
        }
        return;
      }
      if (local === 'tab') {
        chunks.push('\t');
        return;
      }
      if (local === 'lineBreak' || local === 'linebreak') {
        chunks.push('\n');
        return;
      }
      for (const child of Array.from(el.childNodes)) {
        walk(child);
      }
    }
  }

  walk(pElement);
  return chunks.join('').replace(/[ \t]+/g, ' ').trim();
}

function extractMarkdownTable(tblElement: Element): string {
  const rows: string[][] = [];

  const trElements = Array.from(tblElement.children).filter(
    (child) => getLocalName(child) === 'tr',
  );

  for (const tr of trElements) {
    const cells: string[] = [];
    const tcElements = Array.from(tr.children).filter(
      (child) => getLocalName(child) === 'tc',
    );

    for (const tc of tcElements) {
      const cellParagraphs: string[] = [];
      const descendants = Array.from(tc.getElementsByTagName('*'));
      for (const desc of descendants) {
        if (getLocalName(desc) === 'p') {
          const text = extractTextFromParagraphElement(desc);
          if (text) {
            cellParagraphs.push(text);
          }
        }
      }
      cells.push(sanitizeCellText(cellParagraphs.join(' / ')));
    }

    if (cells.length > 0 && cells.some((c) => c.length > 0)) {
      rows.push(cells);
    }
  }

  if (rows.length === 0) {
    return '';
  }

  const colCount = Math.max(...rows.map((r) => r.length));
  const normalized = rows.map((row) => {
    const padded = [...row];
    while (padded.length < colCount) {
      padded.push('');
    }
    return padded;
  });

  const header = `| ${normalized[0].join(' | ')} |`;
  const separator = `| ${normalized[0].map(() => '---').join(' | ')} |`;
  const body = normalized.slice(1).map((row) => `| ${row.join(' | ')} |`);

  return [header, separator, ...body].join('\n');
}

function parseSectionXml(xmlContent: string): {
  blocks: string[];
  paragraphCount: number;
  tableCount: number;
} {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlContent, 'application/xml');
  const parseError = doc.getElementsByTagName('parsererror');
  if (parseError.length > 0) {
    // XML 파싱 실패 시 정규식 기반 폴백 추출
    const fallbackMatches = Array.from(
      xmlContent.matchAll(/<(?:[a-zA-Z0-9_-]+:)?t[^>]*>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?t>/g),
    )
      .map((m) => m[1].trim())
      .filter(Boolean);
    return {
      blocks: fallbackMatches,
      paragraphCount: fallbackMatches.length,
      tableCount: 0,
    };
  }

  const blocks: string[] = [];
  let paragraphCount = 0;
  let tableCount = 0;

  function traverseTopLevel(element: Element): void {
    for (const child of Array.from(element.children)) {
      const local = getLocalName(child);
      if (local === 'tbl') {
        const mdTable = extractMarkdownTable(child);
        if (mdTable) {
          blocks.push(mdTable);
          tableCount += 1;
        }
      } else if (local === 'p') {
        const paraText = extractTextFromParagraphElement(child);
        if (paraText) {
          blocks.push(paraText);
          paragraphCount += 1;
        }
        // 문단 내부에 포함된 표(OWPML에서는 흔히 <hp:p><hp:run><hp:tbl> 형태) 추출
        const nestedTables = Array.from(child.getElementsByTagName('*')).filter(
          (el) => getLocalName(el) === 'tbl',
        );
        for (const tbl of nestedTables) {
          // 표 안의 또 다른 중첩 표는 상위 표에서만 한 번 처리
          let ancestor = tbl.parentElement;
          let insideAnotherTable = false;
          while (ancestor && ancestor !== child) {
            if (getLocalName(ancestor) === 'tbl') {
              insideAnotherTable = true;
              break;
            }
            ancestor = ancestor.parentElement;
          }
          if (!insideAnotherTable) {
            const mdTable = extractMarkdownTable(tbl);
            if (mdTable) {
              blocks.push(mdTable);
              tableCount += 1;
            }
          }
        }
      } else {
        traverseTopLevel(child);
      }
    }
  }

  if (doc.documentElement) {
    traverseTopLevel(doc.documentElement);
  }

  return { blocks, paragraphCount, tableCount };
}

function naturalSectionSort(a: string, b: string): number {
  const numA = parseInt(a.match(/section(\d+)\.xml$/i)?.[1] ?? '0', 10);
  const numB = parseInt(b.match(/section(\d+)\.xml$/i)?.[1] ?? '0', 10);
  return numA - numB;
}

/**
 * 전임자 .hwpx (OWPML ZIP) 파일에서 Contents/section*.xml 문단과 표를 마크다운으로 추출
 */
export async function extractHwpxText(
  source: ArrayBuffer | Uint8Array | Blob,
): Promise<HwpxExtractionResult> {
  const zip = await JSZip.loadAsync(source);
  const sectionPaths = Object.keys(zip.files)
    .filter((name) => /^Contents\/section\d+\.xml$/i.test(name) && !zip.files[name].dir)
    .sort(naturalSectionSort);

  if (sectionPaths.length === 0) {
    throw new Error('유효한 HWPX 본문(Contents/section*.xml)을 찾을 수 없습니다.');
  }

  const allBlocks: string[] = [];
  let totalParagraphs = 0;
  let totalTables = 0;

  for (const path of sectionPaths) {
    const xml = await zip.files[path].async('string');
    const parsed = parseSectionXml(xml);
    allBlocks.push(...parsed.blocks);
    totalParagraphs += parsed.paragraphCount;
    totalTables += parsed.tableCount;
  }

  return {
    text: allBlocks.join('\n\n').trim(),
    paragraphCount: totalParagraphs,
    tableCount: totalTables,
    sectionCount: sectionPaths.length,
  };
}
