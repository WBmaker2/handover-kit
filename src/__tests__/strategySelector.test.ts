import { describe, expect, it } from 'vitest';
import {
  FREE_TIER_STORE_LIMIT_BYTES,
  STORE_EMBEDDING_MULTIPLIER,
  evaluateProcessingStrategy,
} from '../services/parsers/strategySelector';
import type { UploadedDocItem } from '../types/handover';

function makeDoc(idx: number, sizeBytes: number, estimatedTokens: number): UploadedDocItem {
  return {
    id: `doc-${idx}`,
    fileName: `doc-${idx}.hwpx`,
    relativePath: `folder/doc-${idx}.hwpx`,
    fileType: 'hwpx',
    mimeType: 'application/hwp+zip',
    sizeBytes,
    piiCounts: { residentId: 0, phone: 0, account: 0, email: 0 },
    piiTotalCount: 0,
    estimatedTokens,
    status: 'ready',
  };
}

describe('strategySelector', () => {
  it('15건 이하 · 30만 토큰 이내 소규모 폴더는 1M 컨텍스트 직행(direct-1m)을 선택한다', () => {
    const docs = Array.from({ length: 10 }, (_, i) => makeDoc(i, 50_000, 5_000));
    const decision = evaluateProcessingStrategy(docs, false);

    expect(decision.recommendedMode).toBe('direct-1m');
    expect(decision.selectedMode).toBe('direct-1m');
    expect(decision.estimatedStoreBytes).toBe(500_000 * STORE_EMBEDDING_MULTIPLIER);
    expect(decision.isOverRecommendedRawLimit).toBe(false);
    expect(decision.isOverHardLimit).toBe(false);
  });

  it('15건 초과 대규모 폴더는 File Search Store 영구 색인 모드를 자동 선택한다', () => {
    const docs = Array.from({ length: 18 }, (_, i) => makeDoc(i, 100_000, 4_000));
    const decision = evaluateProcessingStrategy(docs, false);

    expect(decision.recommendedMode).toBe('file-search-store');
    expect(decision.selectedMode).toBe('file-search-store');
  });

  it('원본 합계가 300MB를 넘으면 권장 한도 경고를, 추정 색인(×3)이 1GB를 넘으면 하드 한도 초과를 표시한다', () => {
    const docs = [makeDoc(1, 360 * 1024 * 1024, 50_000)];
    const decision = evaluateProcessingStrategy(docs, false);

    expect(decision.isOverRecommendedRawLimit).toBe(true);
    expect(decision.estimatedStoreBytes).toBeGreaterThan(FREE_TIER_STORE_LIMIT_BYTES);
    expect(decision.isOverHardLimit).toBe(true);
  });
});
