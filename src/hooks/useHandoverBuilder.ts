import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  SAMPLE_DUTY_CONFIG,
  SAMPLE_SCIENCE_MANUAL,
  answerQaLocallyFromDocs,
  buildSampleScienceDeptDocs,
} from '../data/sampleScienceDept';
import { deleteHandoverFileSearchStore } from '../services/gemini/fileSearchStore';
import { createGeminiClient, isAuthError } from '../services/gemini/geminiClient';
import {
  askHandoverQa,
  runHandoverCompressionPipeline,
} from '../services/gemini/handoverPipeline';
import { ingestUploadedFiles } from '../services/parsers/fileIngestor';
import { sumPiiCounts } from '../services/parsers/piiRedactor';
import { evaluateProcessingStrategy } from '../services/parsers/strategySelector';
import {
  ACTIVE_SESSION_ID,
  clearActiveSession,
  loadActiveSession,
  saveSessionRecord,
} from '../services/storage/handoverDb';
import type {
  DutyConfig,
  ExtractedDutyCard,
  HandoverManual,
  PiiCategoryCounts,
  PipelineProgress,
  QaMessage,
  StoredSessionRecord,
  UploadedDocItem,
} from '../types/handover';

const API_KEY_STORAGE_KEY = 'handover-kit:gemini-api-key';

const DEFAULT_DUTY_CONFIG: DutyConfig = {
  departmentName: '과학교육부',
  schoolLevel: '중학교',
  academicYear: new Date().getFullYear(),
  deepSynthesis: false,
  preferFileSearchStore: false,
  pdfPiiSelfChecked: false,
};

const IDLE_PROGRESS: PipelineProgress = {
  stage: 'idle',
  message: '',
  currentStep: 0,
  totalSteps: 0,
};

export function useHandoverBuilder() {
  const [apiKey, setApiKeyState] = useState<string>(() => {
    try {
      return localStorage.getItem(API_KEY_STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  });

  const [dutyConfig, setDutyConfig] = useState<DutyConfig>(DEFAULT_DUTY_CONFIG);
  const [docs, setDocs] = useState<UploadedDocItem[]>([]);
  const [skippedFiles, setSkippedFiles] = useState<string[]>([]);
  const [isIngesting, setIsIngesting] = useState(false);

  const [extractedCards, setExtractedCards] = useState<ExtractedDutyCard[]>([]);
  const [completedDocIds, setCompletedDocIds] = useState<string[]>([]);
  const [fileSearchStoreName, setFileSearchStoreName] = useState<string | undefined>(undefined);
  const [manual, setManual] = useState<HandoverManual | undefined>(undefined);

  const [taskNotes, setTaskNotes] = useState<Record<string, string>>({});
  const [completedTasks, setCompletedTasks] = useState<Record<string, boolean>>({});
  const [qaMessages, setQaMessages] = useState<QaMessage[]>([]);
  const [lastQaInteractionId, setLastQaInteractionId] = useState<string | undefined>(undefined);
  const [isQaLoading, setIsQaLoading] = useState(false);

  const [progress, setProgress] = useState<PipelineProgress>(IDLE_PROGRESS);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const setApiKey = useCallback((nextKey: string) => {
    const trimmed = nextKey.trim();
    setApiKeyState(trimmed);
    try {
      if (trimmed) {
        localStorage.setItem(API_KEY_STORAGE_KEY, trimmed);
      } else {
        localStorage.removeItem(API_KEY_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // 앱 시작 시 IndexedDB 체크포인트·세션 복구
  useEffect(() => {
    let cancelled = false;
    loadActiveSession().then((saved) => {
      if (cancelled) return;
      if (saved) {
        setDutyConfig(saved.dutyConfig);
        setExtractedCards(saved.extractedCards ?? []);
        setCompletedDocIds(saved.completedDocIds ?? []);
        setFileSearchStoreName(saved.fileSearchStoreName);
        setManual(saved.manual);
        setTaskNotes(saved.taskNotes ?? {});
        setCompletedTasks(saved.completedTasks ?? {});
        setQaMessages(saved.qaMessages ?? []);
        setLastQaInteractionId(saved.lastQaInteractionId);

        if (saved.docSummaries && saved.docSummaries.length > 0) {
          setDocs(
            saved.docSummaries.map((s) => ({
              id: s.id,
              fileName: s.fileName,
              relativePath: s.relativePath,
              fileType: s.fileType,
              mimeType:
                s.fileType === 'pdf'
                  ? 'application/pdf'
                  : s.fileType === 'hwpx'
                    ? 'application/hwp+zip'
                    : 'text/plain',
              sizeBytes: s.sizeBytes,
              piiCounts: s.piiCounts,
              piiTotalCount: s.piiTotalCount,
              estimatedTokens: s.estimatedTokens,
              redactedText: s.redactedText,
              status: 'ready',
            })),
          );
        }
      }
      setSessionLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const strategy = useMemo(
    () => evaluateProcessingStrategy(docs, dutyConfig.preferFileSearchStore),
    [docs, dutyConfig.preferFileSearchStore],
  );

  const persistCurrentState = useCallback(
    async (overrides?: Partial<StoredSessionRecord>) => {
      const record: StoredSessionRecord = {
        id: ACTIVE_SESSION_ID,
        updatedAt: new Date().toISOString(),
        dutyConfig: overrides?.dutyConfig ?? dutyConfig,
        strategyMode: overrides?.strategyMode ?? strategy.selectedMode,
        fileSearchStoreName:
          'fileSearchStoreName' in (overrides ?? {})
            ? overrides?.fileSearchStoreName
            : fileSearchStoreName,
        extractedCards: overrides?.extractedCards ?? extractedCards,
        completedDocIds: overrides?.completedDocIds ?? completedDocIds,
        manual: 'manual' in (overrides ?? {}) ? overrides?.manual : manual,
        taskNotes: overrides?.taskNotes ?? taskNotes,
        completedTasks: overrides?.completedTasks ?? completedTasks,
        qaMessages: overrides?.qaMessages ?? qaMessages,
        lastQaInteractionId:
          'lastQaInteractionId' in (overrides ?? {})
            ? overrides?.lastQaInteractionId
            : lastQaInteractionId,
        docSummaries:
          overrides?.docSummaries ??
          docs.map((d) => ({
            id: d.id,
            fileName: d.fileName,
            relativePath: d.relativePath,
            fileType: d.fileType,
            sizeBytes: d.sizeBytes,
            piiCounts: d.piiCounts,
            piiTotalCount: d.piiTotalCount,
            estimatedTokens: d.estimatedTokens,
            redactedText: d.redactedText?.slice(0, 30_000),
          })),
      };
      await saveSessionRecord(record);
    },
    [
      completedDocIds,
      completedTasks,
      docs,
      dutyConfig,
      extractedCards,
      fileSearchStoreName,
      lastQaInteractionId,
      manual,
      qaMessages,
      strategy.selectedMode,
      taskNotes,
    ],
  );

  const fileStats = useMemo(() => {
    const byType = { hwpx: 0, pdf: 0, txt: 0, csv: 0, md: 0 };
    for (const d of docs) {
      byType[d.fileType] += 1;
    }
    const piiSummary: PiiCategoryCounts = sumPiiCounts(docs.map((d) => d.piiCounts));
    const piiTotal =
      piiSummary.residentId + piiSummary.phone + piiSummary.account + piiSummary.email;
    const errorCount = docs.filter((d) => d.status === 'error').length;
    return {
      byType,
      piiSummary,
      piiTotal,
      errorCount,
      hasPdf: byType.pdf > 0,
    };
  }, [docs]);

  const handleFilesSelected = useCallback(async (files: FileList | File[]) => {
    setIsIngesting(true);
    setStatusBanner(null);
    try {
      const { docs: parsedDocs, skippedFiles: skipped } = await ingestUploadedFiles(files);
      setDocs((prev) => {
        const existingIds = new Set(prev.map((d) => d.id));
        const uniqueNew = parsedDocs.filter((d) => !existingIds.has(d.id));
        return [...prev, ...uniqueNew];
      });
      setSkippedFiles(skipped);
      if (parsedDocs.length > 0) {
        setStatusBanner(
          `${parsedDocs.length}개 문서를 불러왔습니다. (HWPX 자동 텍스트 추출 및 개인정보 비식별화 완료)`,
        );
      }
    } finally {
      setIsIngesting(false);
    }
  }, []);

  const removeDoc = useCallback((docId: string) => {
    setDocs((prev) => prev.filter((d) => d.id !== docId));
  }, []);

  const clearDocs = useCallback(() => {
    setDocs([]);
    setSkippedFiles([]);
    setExtractedCards([]);
    setCompletedDocIds([]);
    setStatusBanner(null);
  }, []);

  /**
   * 가상의 2025_과학교육부 샘플 폴더 로드 (+ 옵션으로 샘플 매뉴얼까지 즉시 체험)
   */
  const loadSampleFolder = useCallback(
    async (withPrebuiltManual: boolean) => {
      setIsIngesting(true);
      setStatusBanner(null);
      try {
        const sampleDocs = await buildSampleScienceDeptDocs();
        setDutyConfig(SAMPLE_DUTY_CONFIG);
        setDocs(sampleDocs);
        setSkippedFiles([]);
        setExtractedCards([]);
        setCompletedDocIds([]);
        setFileSearchStoreName(undefined);
        setQaMessages([]);
        setLastQaInteractionId(undefined);

        if (withPrebuiltManual) {
          setManual(SAMPLE_SCIENCE_MANUAL);
          setProgress({
            stage: 'completed',
            message: '2025 과학교육부 샘플 매뉴얼(체험용)을 불러왔습니다.',
            currentStep: sampleDocs.length,
            totalSteps: sampleDocs.length,
          });
          setStatusBanner(
            '2025 과학교육부 샘플 폴더(8건) + 완성된 연간 매뉴얼을 로드했습니다. 4개 탭과 .hwpx/.ics 내보내기를 바로 체험해 보세요.',
          );
          await persistCurrentState({
            dutyConfig: SAMPLE_DUTY_CONFIG,
            manual: SAMPLE_SCIENCE_MANUAL,
            fileSearchStoreName: undefined,
            qaMessages: [],
            lastQaInteractionId: undefined,
            docSummaries: sampleDocs.map((d) => ({
              id: d.id,
              fileName: d.fileName,
              relativePath: d.relativePath,
              fileType: d.fileType,
              sizeBytes: d.sizeBytes,
              piiCounts: d.piiCounts,
              piiTotalCount: d.piiTotalCount,
              estimatedTokens: d.estimatedTokens,
              redactedText: d.redactedText,
            })),
          });
        } else {
          setManual(undefined);
          setProgress(IDLE_PROGRESS);
          setStatusBanner(
            '2025 과학교육부 샘플 업무 폴더(HWPX 2 · TXT 5 · CSV 1)를 불러왔습니다. PII 마스킹 결과를 확인하고 Gemini 압축을 실행해 보세요.',
          );
        }
      } finally {
        setIsIngesting(false);
      }
    },
    [persistCurrentState],
  );

  /**
   * Gemini 3.5 Flash-Lite 3단계 압축 파이프라인 실행
   */
  const startCompression = useCallback(async () => {
    if (!apiKey.trim()) {
      setProgress({
        stage: 'error',
        message: 'Google AI Studio API 키가 필요합니다.',
        currentStep: 0,
        totalSteps: docs.length,
        errorDetail:
          '우측 상단 [API 키 설정]에서 무료 Gemini API 키를 입력하거나, [샘플 매뉴얼 즉시 체험]으로 기능을 먼저 확인해 보세요.',
      });
      return false;
    }

    if (fileStats.hasPdf && !dutyConfig.pdfPiiSelfChecked) {
      setProgress({
        stage: 'error',
        message: 'PDF 파일 개인정보 자가점검 확인이 필요합니다.',
        currentStep: 0,
        totalSteps: docs.length,
        errorDetail:
          'PDF 원본에는 로컬 자동 마스킹이 적용되지 않으므로, 업로드 패널 하단의 개인정보 자가점검 체크박스를 확인해 주세요.',
      });
      return false;
    }

    setStatusBanner(null);
    try {
      const result = await runHandoverCompressionPipeline({
        apiKey,
        dutyConfig,
        docs,
        strategyMode: strategy.selectedMode,
        existingStoreName: fileSearchStoreName,
        existingCards: extractedCards,
        completedDocIds,
        onProgress: setProgress,
        onCheckpoint: async ({ storeName, extractedCards: cards, completedDocIds: doneIds }) => {
          setFileSearchStoreName(storeName);
          setExtractedCards(cards);
          setCompletedDocIds(doneIds);
          await persistCurrentState({
            fileSearchStoreName: storeName,
            extractedCards: cards,
            completedDocIds: doneIds,
          });
        },
      });

      setManual(result.manual);
      setExtractedCards(result.extractedCards);
      setFileSearchStoreName(result.storeName);
      setLastQaInteractionId(undefined);

      await persistCurrentState({
        manual: result.manual,
        extractedCards: result.extractedCards,
        fileSearchStoreName: result.storeName,
        lastQaInteractionId: undefined,
      });

      return true;
    } catch (error) {
      const detail = isAuthError(error)
        ? 'API 키가 올바르지 않거나 권한이 부족합니다. Google AI Studio 키를 다시 확인해 주세요.'
        : error instanceof Error
          ? error.message
          : '매뉴얼 압축 중 오류가 발생했습니다.';

      setProgress({
        stage: 'error',
        message: '압축 파이프라인 중단 (진행 체크포인트는 안전하게 저장되었습니다)',
        currentStep: completedDocIds.length,
        totalSteps: docs.length,
        errorDetail: detail,
      });
      return false;
    }
  }, [
    apiKey,
    completedDocIds,
    docs,
    dutyConfig,
    extractedCards,
    fileSearchStoreName,
    fileStats.hasPdf,
    persistCurrentState,
    strategy.selectedMode,
  ]);

  const updateTaskNote = useCallback(
    (taskKey: string, note: string) => {
      setTaskNotes((prev) => {
        const next = { ...prev, [taskKey]: note };
        void persistCurrentState({ taskNotes: next });
        return next;
      });
    },
    [persistCurrentState],
  );

  const toggleTaskCompleted = useCallback(
    (taskKey: string) => {
      setCompletedTasks((prev) => {
        const next = { ...prev, [taskKey]: !prev[taskKey] };
        void persistCurrentState({ completedTasks: next });
        return next;
      });
    },
    [persistCurrentState],
  );

  const sendQaQuestion = useCallback(
    async (questionText: string) => {
      const trimmed = questionText.trim();
      if (!trimmed || isQaLoading) return;

      const userMsg: QaMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: trimmed,
        citations: [],
        createdAt: new Date().toISOString(),
      };

      const nextMessages = [...qaMessages, userMsg];
      setQaMessages(nextMessages);
      setIsQaLoading(true);

      try {
        if (!apiKey.trim()) {
          // API 키 미연결 시 로컬 원문 키워드 검색 폴백
          const localRes = answerQaLocallyFromDocs(trimmed, docs);
          const assistantMsg: QaMessage = {
            id: `assistant-${Date.now()}`,
            role: 'assistant',
            content: localRes.answer,
            citations: localRes.citations,
            createdAt: new Date().toISOString(),
            usedFallback: true,
          };
          const updated = [...nextMessages, assistantMsg];
          setQaMessages(updated);
          await persistCurrentState({ qaMessages: updated });
          return;
        }

        const result = await askHandoverQa({
          apiKey,
          question: trimmed,
          dutyConfig,
          storeName: fileSearchStoreName,
          previousInteractionId: lastQaInteractionId,
          contextDocs: docs.map((d) => ({
            fileName: d.fileName,
            redactedText: d.redactedText,
          })),
          manual,
        });

        const assistantMsg: QaMessage = {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          content: result.answer,
          citations: result.citations,
          interactionId: result.interactionId,
          createdAt: new Date().toISOString(),
        };

        const updated = [...nextMessages, assistantMsg];
        setQaMessages(updated);
        if (result.interactionId) {
          setLastQaInteractionId(result.interactionId);
        }
        await persistCurrentState({
          qaMessages: updated,
          lastQaInteractionId: result.interactionId ?? lastQaInteractionId,
        });
      } catch (error) {
        const errText = isAuthError(error)
          ? 'API 키 인증에 실패했습니다. [API 키 설정]을 확인해 주세요.'
          : error instanceof Error
            ? `Q&A 요청 중 오류가 발생했습니다: ${error.message}`
            : 'Q&A 요청 중 알 수 없는 오류가 발생했습니다.';
        const errMsg: QaMessage = {
          id: `assistant-err-${Date.now()}`,
          role: 'assistant',
          content: errText,
          citations: [],
          createdAt: new Date().toISOString(),
        };
        setQaMessages([...nextMessages, errMsg]);
      } finally {
        setIsQaLoading(false);
      }
    },
    [
      apiKey,
      docs,
      dutyConfig,
      fileSearchStoreName,
      isQaLoading,
      lastQaInteractionId,
      manual,
      persistCurrentState,
      qaMessages,
    ],
  );

  const deleteCurrentFileSearchStore = useCallback(async () => {
    if (!fileSearchStoreName || !apiKey.trim()) return;
    const ai = createGeminiClient(apiKey);
    await deleteHandoverFileSearchStore(ai, fileSearchStoreName);
    setFileSearchStoreName(undefined);
    setLastQaInteractionId(undefined);
    await persistCurrentState({
      fileSearchStoreName: undefined,
      lastQaInteractionId: undefined,
    });
    setStatusBanner('Gemini File Search Store 색인 데이터를 안전하게 삭제했습니다.');
  }, [apiKey, fileSearchStoreName, persistCurrentState]);

  const resetEntireSession = useCallback(async () => {
    setDocs([]);
    setSkippedFiles([]);
    setExtractedCards([]);
    setCompletedDocIds([]);
    setFileSearchStoreName(undefined);
    setManual(undefined);
    setTaskNotes({});
    setCompletedTasks({});
    setQaMessages([]);
    setLastQaInteractionId(undefined);
    setProgress(IDLE_PROGRESS);
    setStatusBanner(null);
    await clearActiveSession();
  }, []);

  return {
    apiKey,
    setApiKey,
    dutyConfig,
    setDutyConfig,
    docs,
    skippedFiles,
    isIngesting,
    fileStats,
    strategy,
    extractedCards,
    completedDocIds,
    fileSearchStoreName,
    manual,
    taskNotes,
    completedTasks,
    qaMessages,
    lastQaInteractionId,
    isQaLoading,
    progress,
    sessionLoaded,
    statusBanner,
    setStatusBanner,
    handleFilesSelected,
    removeDoc,
    clearDocs,
    loadSampleFolder,
    startCompression,
    updateTaskNote,
    toggleTaskCompleted,
    sendQaQuestion,
    deleteCurrentFileSearchStore,
    resetEntireSession,
  };
}
