import type {
  ProcessingStrategyMode,
  StrategyDecision,
  UploadedDocItem,
} from '../../types/handover';

export const DIRECT_1M_MAX_FILES = 15;
export const DIRECT_1M_MAX_TOKENS = 300_000;
export const FREE_TIER_STORE_LIMIT_BYTES = 1024 * 1024 * 1024; // 1 GB
export const STORE_EMBEDDING_MULTIPLIER = 3; // 원본 + 임베딩 인덱스 약 3배 계산
export const RECOMMENDED_RAW_MAX_BYTES = 300 * 1024 * 1024; // 300 MB 권장

/**
 * 한국어·영문 혼합 텍스트 기준 보수적 토큰 수 추정 (약 1.8자 = 1토큰)
 */
export function estimateTextTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 1.8);
}

/**
 * PDF 바이너리 크기 기반 보수적 토큰 추정 (약 100KB당 1,200토큰, 최소 800토큰)
 */
export function estimatePdfTokens(sizeBytes: number): number {
  if (sizeBytes <= 0) return 0;
  return Math.max(800, Math.ceil((sizeBytes / 1024) * 12));
}

/**
 * 업로드된 업무 문서 목록의 총량/토큰/무료 1GB 한도를 평가하여
 * 1M 직행(direct-1m) vs File Search Store 영구 색인(file-search-store) 전략을 결정
 */
export function evaluateProcessingStrategy(
  docs: UploadedDocItem[],
  preferFileSearchStore = false,
): StrategyDecision {
  const readyDocs = docs.filter((d) => d.status === 'ready');
  const totalFiles = readyDocs.length;
  const totalRawBytes = readyDocs.reduce((sum, d) => sum + d.sizeBytes, 0);
  const estimatedTokens = readyDocs.reduce((sum, d) => sum + d.estimatedTokens, 0);

  const estimatedStoreBytes = totalRawBytes * STORE_EMBEDDING_MULTIPLIER;
  const usagePercent = Math.min(
    100,
    Math.round((estimatedStoreBytes / FREE_TIER_STORE_LIMIT_BYTES) * 1000) / 10,
  );
  const isOverRecommendedRawLimit = totalRawBytes > RECOMMENDED_RAW_MAX_BYTES;
  const isOverHardLimit = estimatedStoreBytes > FREE_TIER_STORE_LIMIT_BYTES;

  const isSmallEnoughForDirect =
    totalFiles <= DIRECT_1M_MAX_FILES && estimatedTokens <= DIRECT_1M_MAX_TOKENS;

  const recommendedMode: ProcessingStrategyMode = isSmallEnoughForDirect
    ? 'direct-1m'
    : 'file-search-store';

  const selectedMode: ProcessingStrategyMode = preferFileSearchStore
    ? 'file-search-store'
    : recommendedMode;

  let reason: string;
  if (totalFiles === 0) {
    reason = '업무 폴더를 업로드하면 문서량과 토큰을 분석해 최적 처리 전략을 자동 선택합니다.';
  } else if (selectedMode === 'direct-1m') {
    reason = `문서 ${totalFiles}건 · 추정 ${estimatedTokens.toLocaleString()} 토큰으로 1M 컨텍스트 직행 기준(15건 · 30만 토큰 이내)에 부합해 색인 대기 없이 빠르게 압축합니다.`;
  } else if (preferFileSearchStore && isSmallEnoughForDirect) {
    reason =
      '학기 중 지속 Q&A(영구 색인) 옵션이 켜져 있어 File Search Store(models/gemini-embedding-2)에 색인합니다.';
  } else {
    reason = `문서 ${totalFiles}건 · 추정 ${estimatedTokens.toLocaleString()} 토큰 규모이므로 File Search Store에 영구 색인하여 48시간 만료 없이 대용량 검색 및 매뉴얼 압축을 수행합니다.`;
  }

  return {
    recommendedMode,
    selectedMode,
    totalFiles,
    totalRawBytes,
    estimatedTokens,
    estimatedStoreBytes,
    freeTierLimitBytes: FREE_TIER_STORE_LIMIT_BYTES,
    recommendedRawMaxBytes: RECOMMENDED_RAW_MAX_BYTES,
    usagePercent,
    isOverRecommendedRawLimit,
    isOverHardLimit,
    reason,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
