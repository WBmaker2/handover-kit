import JSZip from 'jszip';
import type { HandoverManual } from '../../types/handover';
import {
  buildContainerXml,
  buildManifestXml,
  buildMimetype,
  buildSettingsXml,
  buildVersionXml,
} from './templates/containerXml';
import { buildContentHpf } from './templates/contentHpf';
import { buildHeaderXml } from './templates/headerXml';
import { buildManualSectionXml, buildPreviewText } from './templates/manualSectionXml';

export interface BuildHwpxOptions {
  taskNotes?: Record<string, string>;
}

/**
 * 연간 인수인계 매뉴얼을 OWPML 규격(.hwpx) 바이너리(Uint8Array)로 생성
 * - mimetype 엔트리를 최우선으로 무압축(STORE) 기록
 */
export async function buildHandoverHwpxBuffer(
  manual: HandoverManual,
  options?: BuildHwpxOptions,
): Promise<Uint8Array> {
  const zip = new JSZip();
  const title = `${manual.overview.academicYear} ${manual.overview.departmentName} 연간 인수인계 매뉴얼`;

  // 1. OWPML/OCF 필수: mimetype 최우선 무압축(STORE) 기록
  zip.file('mimetype', buildMimetype(), { compression: 'STORE' });

  // 2. 패키지 메타데이터 & 구조 파일
  zip.file('version.xml', buildVersionXml(), { compression: 'DEFLATE' });
  zip.file('META-INF/container.xml', buildContainerXml(), { compression: 'DEFLATE' });
  zip.file('META-INF/manifest.xml', buildManifestXml(), { compression: 'DEFLATE' });
  zip.file('Contents/content.hpf', buildContentHpf(title), { compression: 'DEFLATE' });
  zip.file('Contents/header.xml', buildHeaderXml(), { compression: 'DEFLATE' });
  zip.file('Contents/section0.xml', buildManualSectionXml(manual, options?.taskNotes), {
    compression: 'DEFLATE',
  });
  zip.file('settings.xml', buildSettingsXml(), { compression: 'DEFLATE' });
  zip.file('Preview/PrvText.txt', buildPreviewText(manual), { compression: 'DEFLATE' });

  return zip.generateAsync({
    type: 'uint8array',
    mimeType: 'application/hwp+zip',
  });
}

export async function buildHandoverHwpxBlob(
  manual: HandoverManual,
  options?: BuildHwpxOptions,
): Promise<Blob> {
  const bytes = await buildHandoverHwpxBuffer(manual, options);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: 'application/hwp+zip' });
}

export function createHwpxFileName(manual: HandoverManual): string {
  const safeDept = manual.overview.departmentName.replace(/[\\/:*?"<>|\s]+/g, '_');
  const safeYear = manual.overview.academicYear.replace(/[\\/:*?"<>|\s]+/g, '');
  return `${safeYear}_${safeDept}_연간인수인계매뉴얼.hwpx`;
}
