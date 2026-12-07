import type { GoogleGenAI } from '@google/genai';
import type { QaCitation, UploadedDocItem } from '../../types/handover';
import { EMBEDDING_MODEL, sleep } from './geminiClient';

export interface IndexedStoreResult {
  storeName: string;
  uploadedCount: number;
  failedFiles: string[];
}

/**
 * Gemini File Search Store 생성 (models/gemini-embedding-2, 무료 1 GB, 영구 보관)
 */
export async function createHandoverFileSearchStore(
  ai: GoogleGenAI,
  departmentName: string,
  academicYear: number,
): Promise<string> {
  const displayName = `handover-${academicYear}-${departmentName}`.slice(0, 80);
  const store = await ai.fileSearchStores.create({
    config: {
      displayName,
      embeddingModel: EMBEDDING_MODEL,
    } as Record<string, unknown>,
  });

  if (!store.name) {
    throw new Error('File Search Store 생성 응답에 리소스 이름(name)이 없습니다.');
  }
  return store.name;
}

/**
 * 전임자 업무 폴더의 문서를 File Search Store에 일괄 색인하고 완료까지 폴링한다.
 * - HWPX/TXT/CSV/MD: PII 비식별화가 완료된 마크다운 텍스트를 text/plain Blob으로 업로드
 * - PDF: 원본 PDF Blob을 application/pdf로 업로드
 */
export async function indexDocumentsToStore(
  ai: GoogleGenAI,
  storeName: string,
  docs: UploadedDocItem[],
  onProgress?: (current: number, total: number, fileName: string) => void,
): Promise<IndexedStoreResult> {
  const readyDocs = docs.filter((d) => d.status === 'ready');
  let uploadedCount = 0;
  const failedFiles: string[] = [];

  for (let i = 0; i < readyDocs.length; i += 1) {
    const doc = readyDocs[i];
    onProgress?.(i + 1, readyDocs.length, doc.fileName);

    try {
      let uploadBlob: Blob;
      let mimeType: string;

      if (doc.fileType === 'pdf' && doc.file) {
        uploadBlob = doc.file;
        mimeType = 'application/pdf';
      } else {
        const textContent = `[원본 파일명: ${doc.fileName}]\n[경로: ${doc.relativePath}]\n\n${doc.redactedText ?? ''}`;
        uploadBlob = new Blob([textContent], { type: 'text/plain;charset=utf-8' });
        mimeType = 'text/plain';
      }

      let operation = await ai.fileSearchStores.uploadToFileSearchStore({
        fileSearchStoreName: storeName,
        file: uploadBlob,
        config: {
          displayName: doc.fileName,
          mimeType,
        },
      });

      let pollCount = 0;
      while (!operation.done && pollCount < 45) {
        await sleep(2000);
        operation = await ai.operations.get({ operation });
        pollCount += 1;
      }

      if (operation.error) {
        failedFiles.push(doc.fileName);
      } else {
        uploadedCount += 1;
      }
    } catch {
      failedFiles.push(doc.fileName);
    }
  }

  return {
    storeName,
    uploadedCount,
    failedFiles,
  };
}

/**
 * File Search Store 영구 삭제 (무료 1 GB 용량 확보용)
 */
export async function deleteHandoverFileSearchStore(
  ai: GoogleGenAI,
  storeName: string,
): Promise<void> {
  await ai.fileSearchStores.delete({
    name: storeName,
    config: { force: true },
  });
}

/**
 * Interactions 응답 steps 내 content.annotations 에서 file_citation 추출 파서
 */
export function extractFileCitations(interaction: unknown): QaCitation[] {
  if (!interaction || typeof interaction !== 'object') {
    return [];
  }

  const obj = interaction as {
    steps?: Array<{
      type?: string;
      content?: Array<{
        type?: string;
        annotations?: Array<{
          type?: string;
          file_name?: string;
          source?: string;
          document_uri?: string;
          page_number?: number;
        }>;
      }>;
    }>;
  };

  const citations: QaCitation[] = [];
  const seen = new Set<string>();

  for (const step of obj.steps ?? []) {
    if (step.type !== 'model_output' || !Array.isArray(step.content)) continue;
    for (const block of step.content) {
      if (block.type !== 'text' || !Array.isArray(block.annotations)) continue;
      for (const annotation of block.annotations) {
        if (annotation.type !== 'file_citation') continue;
        const fileName = annotation.file_name || annotation.source || '전임자 업무 문서';
        const dedupKey = `${fileName}::${annotation.page_number ?? ''}`;
        if (seen.has(dedupKey)) continue;
        seen.add(dedupKey);
        citations.push({
          fileName,
          source: annotation.source,
          documentUri: annotation.document_uri,
          pageNumber: annotation.page_number,
        });
      }
    }
  }

  return citations;
}
