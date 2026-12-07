import type { SupportedFileType, UploadedDocItem } from '../../types/handover';
import { extractHwpxText } from './hwpxTextExtractor';
import { redactPiiText } from './piiRedactor';
import { estimatePdfTokens, estimateTextTokens } from './strategySelector';

const SUPPORTED_EXTENSIONS: Record<string, { fileType: SupportedFileType; mimeType: string }> = {
  hwpx: { fileType: 'hwpx', mimeType: 'application/hwp+zip' },
  pdf: { fileType: 'pdf', mimeType: 'application/pdf' },
  txt: { fileType: 'txt', mimeType: 'text/plain' },
  csv: { fileType: 'csv', mimeType: 'text/csv' },
  md: { fileType: 'md', mimeType: 'text/markdown' },
};

function getExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  if (idx < 0) return '';
  return fileName.slice(idx + 1).toLowerCase();
}

function isHiddenOrSystemFile(name: string, relativePath: string): boolean {
  if (name.startsWith('.') || name.startsWith('~$')) return true;
  if (relativePath.includes('__MACOSX/')) return true;
  return false;
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * 선택한 폴더/파일 목록에서 지원 포맷(.hwpx, .pdf, .txt, .csv, .md)을 파싱하고
 * 로컬 HWPX 텍스트 추출 및 PII 자동 비식별화를 수행한다.
 */
export async function ingestUploadedFiles(
  files: FileList | File[],
): Promise<{
  docs: UploadedDocItem[];
  skippedFiles: string[];
}> {
  const fileArray = Array.from(files);
  const docs: UploadedDocItem[] = [];
  const skippedFiles: string[] = [];

  for (const file of fileArray) {
    const relativePath =
      (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;

    if (isHiddenOrSystemFile(file.name, relativePath)) {
      continue;
    }

    const ext = getExtension(file.name);
    const meta = SUPPORTED_EXTENSIONS[ext];
    if (!meta) {
      skippedFiles.push(file.name);
      continue;
    }

    const id = `${relativePath}__${file.size}__${file.lastModified}`;

    try {
      if (meta.fileType === 'hwpx') {
        const buffer = await file.arrayBuffer();
        const extracted = await extractHwpxText(buffer);
        const redacted = redactPiiText(extracted.text);
        docs.push({
          id,
          fileName: file.name,
          relativePath,
          fileType: 'hwpx',
          mimeType: meta.mimeType,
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
      } else if (meta.fileType === 'pdf') {
        // PDF는 바이너리로 보존 (1M 직행 시 document base64 전송, 대용량 시 File Search Store 업로드)
        docs.push({
          id,
          fileName: file.name,
          relativePath,
          fileType: 'pdf',
          mimeType: 'application/pdf',
          sizeBytes: file.size,
          piiCounts: { residentId: 0, phone: 0, account: 0, email: 0 },
          piiTotalCount: 0,
          estimatedTokens: estimatePdfTokens(file.size),
          file,
          status: 'ready',
        });
      } else {
        const rawText = await file.text();
        const redacted = redactPiiText(rawText);
        docs.push({
          id,
          fileName: file.name,
          relativePath,
          fileType: meta.fileType,
          mimeType: meta.mimeType,
          sizeBytes: file.size,
          rawText,
          redactedText: redacted.redactedText,
          piiCounts: redacted.counts,
          piiTotalCount: redacted.totalCount,
          estimatedTokens: estimateTextTokens(redacted.redactedText),
          file,
          status: 'ready',
        });
      }
    } catch (error) {
      docs.push({
        id,
        fileName: file.name,
        relativePath,
        fileType: meta.fileType,
        mimeType: meta.mimeType,
        sizeBytes: file.size,
        piiCounts: { residentId: 0, phone: 0, account: 0, email: 0 },
        piiTotalCount: 0,
        estimatedTokens: 0,
        status: 'error',
        errorMessage:
          error instanceof Error ? error.message : '파일을 읽는 중 알 수 없는 오류가 발생했습니다.',
      });
    }
  }

  return { docs, skippedFiles };
}
