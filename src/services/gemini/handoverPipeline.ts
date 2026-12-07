import type { GoogleGenAI } from '@google/genai';
import {
  ExtractedDutyCardsBatchSchema,
  HandoverManualSchema,
  extractedDutyCardsJsonSchema,
  handoverManualJsonSchema,
} from '../../schemas/handoverSchemas';
import {
  ACADEMIC_MONTH_ORDER,
  type DutyConfig,
  type ExtractedDutyCard,
  type HandoverManual,
  type PipelineProgress,
  type ProcessingStrategyMode,
  type QaCitation,
  type UploadedDocItem,
} from '../../types/handover';
import { arrayBufferToBase64 } from '../parsers/fileIngestor';
import {
  createHandoverFileSearchStore,
  extractFileCitations,
  indexDocumentsToStore,
} from './fileSearchStore';
import {
  GEMINI_MODEL,
  createGeminiClient,
  extractInteractionText,
  isRateLimitError,
  parseJsonOutput,
  withRateLimitRetry,
} from './geminiClient';

const DEFAULT_BATCH_SIZE = 5;

function serializeTextBatch(docs: UploadedDocItem[]): string {
  return docs
    .map((doc, idx) => {
      const textBody = (doc.redactedText ?? '').slice(0, 45_000);
      return [
        `===== [문서 ${idx + 1}] 파일명: ${doc.fileName} (경로: ${doc.relativePath}) =====`,
        textBody || '(본문 텍스트 없음 — 첨부 PDF 참조)',
      ].join('\n');
    })
    .join('\n\n');
}

async function buildStage1Input(
  dutyConfig: DutyConfig,
  batch: UploadedDocItem[],
): Promise<string | Array<Record<string, unknown>>> {
  const textDocs = batch.filter((d) => d.fileType !== 'pdf');
  const pdfDocs = batch.filter((d) => d.fileType === 'pdf');

  const basePrompt = `담당 업무 영역: ${dutyConfig.departmentName} (${dutyConfig.schoolLevel}, ${dutyConfig.academicYear}학년도 인수인계)
아래 전임자 업무 문서들에서 신임 담당자가 반드시 알아야 할 정보를 문서별로 추출해 JSON으로 정리해줘.
추출 항목:
- sourceFile: 정확한 원본 파일명
- month: 주요 시행 월 (1~12 숫자, 3월~익년 2월 기준)
- taskTitle: 핵심 업무명
- prepLeadDays: 사전 준비·기안 시작 권장일 (D-day 정수, 예: 학운위 심의가 필요하면 21, 일반 품의는 7~14)
- deadlineHint: 추진/마감 시기 (예: 3월 2주, 4월 21일 전후)
- budgetCategory: 에듀파인 세부사업명/예산 과목 (없으면 "해당 없음")
- prevYearAmount: 전년도 집행액/산출기초 요약 (없으면 "미기재")
- edufineNote: 품의·계약·지출결의 유의사항
- formsAndApprovals: 필요 서식명, 결재 라인, 학운위 심의 등 필수 절차 배열
- relatedOrgOrVendor: 유관기관, 교육청 담당팀, 협력 부서 또는 업체 유형
- cautionOrPitfall: 전년도 시행착오, 특이사항, 신임자가 놓치기 쉬운 주의점
- priority: high | medium | low

문서에 없는 사실은 절대 추측하거나 지어내지 말아줘. 개인정보 비식별 토큰([연락처 비식별], [계좌 비식별] 등)은 그대로 유지하거나 생략해줘.

${textDocs.length > 0 ? serializeTextBatch(textDocs) : ''}
${pdfDocs.length > 0 ? `\n[첨부 PDF 목록]: ${pdfDocs.map((p) => p.fileName).join(', ')}` : ''}`.trim();

  if (pdfDocs.length === 0) {
    return basePrompt;
  }

  const contentBlocks: Array<Record<string, unknown>> = [
    { type: 'text', text: basePrompt },
  ];

  for (const pdfDoc of pdfDocs) {
    let base64 = pdfDoc.base64Data;
    if (!base64 && pdfDoc.file) {
      const buf = await pdfDoc.file.arrayBuffer();
      base64 = arrayBufferToBase64(buf);
      pdfDoc.base64Data = base64;
    }
    if (base64) {
      contentBlocks.push({
        type: 'text',
        text: `[다음 첨부 PDF 파일명: ${pdfDoc.fileName}]`,
      });
      contentBlocks.push({
        type: 'document',
        data: base64,
        mime_type: 'application/pdf',
      });
    }
  }

  return contentBlocks;
}

async function runStage1Batch(
  ai: GoogleGenAI,
  dutyConfig: DutyConfig,
  batch: UploadedDocItem[],
): Promise<ExtractedDutyCard[]> {
  const inputPayload = await buildStage1Input(dutyConfig, batch);

  const response = await withRateLimitRetry(async () =>
    ai.interactions.create({
      model: GEMINI_MODEL,
      input: inputPayload as never,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: extractedDutyCardsJsonSchema,
      },
      generation_config: {
        thinking_level: 'minimal',
      },
    }),
  );

  const rawText = extractInteractionText(response);
  const parsed = parseJsonOutput<unknown>(rawText);
  const validated = ExtractedDutyCardsBatchSchema.parse(parsed);
  return validated.cards;
}

export function buildAnnualManualPrompt(
  dutyConfig: DutyConfig,
  extractedCards: ExtractedDutyCard[],
): string {
  return `당신은 대한민국 ${dutyConfig.schoolLevel} 행정·교무 인수인계 전문 컨설턴트입니다.
담당 부서: ${dutyConfig.departmentName}
대상 학년도: ${dutyConfig.academicYear}학년도

아래는 전임자 업무 폴더의 개별 문서에서 추출한 업무 카드 ${extractedCards.length}건입니다.
이 카드들을 중복 없이 통합·재구조화하여, 2~3월 인사이동 직후 부임한 신임 담당자가 바로 실무에 투입될 수 있는 **연간 인수인계 매뉴얼 JSON**을 작성해 주세요.

필수 준수 사항:
1. monthlyTimeline은 반드시 학사연도 순서(3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2월)로 정렬하되, 업무가 있는 월은 빠짐없이 포함하세요.
2. 각 업무마다 prepLeadDays(사전 준비 시작 D-day), 구체적인 procedureSteps(기안→심의→품의→실행→정산), 그리고 근거가 된 sourceFiles(원본 파일명)를 정확히 연결하세요.
3. budgetMap에는 에듀파인 세부사업명, 산출기초/품목 요약, 전년도 금액, 집행 월, 품의 유의사항을 정리하세요.
4. templatesAndContacts에는 반복 사용되는 서식명, 사용 시점, 유관기관/협력부서, 작성 주의사항을 정리하세요.
5. pitfallsAndLessons에는 전년도 시행착오나 놓치기 쉬운 법정 절차(학운위 심의, 안전점검, 계약 기준 등)를 구체적 대응책과 함께 강조하세요.
6. overview.top3SurvivalTips에는 신임 담당자가 3월 첫 주에 꼭 알아야 할 핵심 생존 팁 3가지를 간결하게 작성하세요.
7. 원문 카드에 없는 예산 금액이나 허위 일정은 절대 지어내지 마세요.

[추출된 문서별 업무 카드 JSON]
${JSON.stringify(extractedCards, null, 2)}`;
}

/**
 * 학사연도 순서(3월~12월, 1월~2월)로 타임라인 정렬 보정
 */
export function normalizeManualTimelineOrder(manual: HandoverManual): HandoverManual {
  const monthOrderMap = new Map<number, number>(
    ACADEMIC_MONTH_ORDER.map((m, idx) => [m, idx]),
  );

  const sortedTimeline = [...manual.monthlyTimeline]
    .filter((group) => group.tasks.length > 0)
    .sort((a, b) => (monthOrderMap.get(a.month) ?? 99) - (monthOrderMap.get(b.month) ?? 99));

  const sortedBudget = [...manual.budgetMap].sort(
    (a, b) => (monthOrderMap.get(a.timingMonth) ?? 99) - (monthOrderMap.get(b.timingMonth) ?? 99),
  );

  return {
    ...manual,
    monthlyTimeline: sortedTimeline,
    budgetMap: sortedBudget,
  };
}

export interface RunPipelineOptions {
  apiKey: string;
  dutyConfig: DutyConfig;
  docs: UploadedDocItem[];
  strategyMode: ProcessingStrategyMode;
  existingStoreName?: string;
  existingCards?: ExtractedDutyCard[];
  completedDocIds?: string[];
  onProgress: (progress: PipelineProgress) => void;
  onCheckpoint: (payload: {
    storeName?: string;
    extractedCards: ExtractedDutyCard[];
    completedDocIds: string[];
  }) => Promise<void>;
}

export interface RunPipelineResult {
  manual: HandoverManual;
  extractedCards: ExtractedDutyCard[];
  storeName?: string;
}

/**
 * Stage 0(선택적 File Search Store 색인) -> Stage 1(5건 배치 추출 + 429 순차 폴백 + 체크포인트) -> Stage 2(연간 매뉴얼 통합 합성)
 */
export async function runHandoverCompressionPipeline(
  options: RunPipelineOptions,
): Promise<RunPipelineResult> {
  const ai = createGeminiClient(options.apiKey);
  const readyDocs = options.docs.filter((d) => d.status === 'ready');

  if (readyDocs.length === 0) {
    throw new Error('분석할 수 있는 정상 문서가 없습니다. 업무 폴더를 먼저 선택해 주세요.');
  }

  let storeName = options.existingStoreName;

  // Step 0: File Search Store 영구 색인 (대규모 모드 또는 학기 중 Q&A 활성화 시)
  if (options.strategyMode === 'file-search-store' && !storeName) {
    options.onProgress({
      stage: 'indexing-store',
      message: 'File Search Store(models/gemini-embedding-2)를 생성하고 있습니다...',
      currentStep: 0,
      totalSteps: readyDocs.length,
    });

    storeName = await createHandoverFileSearchStore(
      ai,
      options.dutyConfig.departmentName,
      options.dutyConfig.academicYear,
    );

    const indexed = await indexDocumentsToStore(ai, storeName, readyDocs, (current, total, fileName) => {
      options.onProgress({
        stage: 'indexing-store',
        message: `File Search Store 영구 색인 중 (${current}/${total}): ${fileName}`,
        currentStep: current,
        totalSteps: total,
        storeName,
      });
    });

    await options.onCheckpoint({
      storeName: indexed.storeName,
      extractedCards: options.existingCards ?? [],
      completedDocIds: options.completedDocIds ?? [],
    });
  }

  // Step 1: Stage 1 문서별 메타 추출 (5건 단위 배치, 429 시 단건 순차 폴백, 체크포인트 복구)
  const completedSet = new Set(options.completedDocIds ?? []);
  const allCards: ExtractedDutyCard[] = [...(options.existingCards ?? [])];
  const remainingDocs = readyDocs.filter((d) => !completedSet.has(d.id));

  let batchSize = DEFAULT_BATCH_SIZE;
  let cursor = 0;

  while (cursor < remainingDocs.length) {
    const batch = remainingDocs.slice(cursor, cursor + batchSize);
    const doneSoFar = completedSet.size;

    options.onProgress({
      stage: 'stage1-extracting',
      message: `Stage 1 업무 메타 추출 중 (${doneSoFar + batch.length}/${readyDocs.length}건): ${batch.map((b) => b.fileName).join(', ')}`,
      currentStep: doneSoFar,
      totalSteps: readyDocs.length,
      batchMode: batchSize === 1 ? 'sequential-fallback' : 'batch-5',
      storeName,
    });

    try {
      const extracted = await runStage1Batch(ai, options.dutyConfig, batch);
      allCards.push(...extracted);
      for (const d of batch) {
        completedSet.add(d.id);
      }
      cursor += batch.length;

      await options.onCheckpoint({
        storeName,
        extractedCards: [...allCards],
        completedDocIds: Array.from(completedSet),
      });
    } catch (error) {
      if (isRateLimitError(error) && batchSize > 1) {
        // 429 발생 시 1건씩 순차 폴백 모드로 전환
        batchSize = 1;
        options.onProgress({
          stage: 'stage1-extracting',
          message: '무료 티어 요청 한도(429) 감지로 단건 순차 처리 모드로 자동 전환합니다...',
          currentStep: completedSet.size,
          totalSteps: readyDocs.length,
          batchMode: 'sequential-fallback',
          storeName,
        });
        continue;
      }
      throw error;
    }
  }

  // Step 2: Stage 2 연간 인수인계 매뉴얼 통합 합성
  options.onProgress({
    stage: 'stage2-synthesizing',
    message: `Stage 2 연간 인수인계 매뉴얼 통합 합성 중 (thinking: ${options.dutyConfig.deepSynthesis ? 'high' : 'medium'})...`,
    currentStep: readyDocs.length,
    totalSteps: readyDocs.length,
    storeName,
  });

  const stage2Response = await withRateLimitRetry(async () =>
    ai.interactions.create({
      model: GEMINI_MODEL,
      input: buildAnnualManualPrompt(options.dutyConfig, allCards),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: handoverManualJsonSchema,
      },
      generation_config: {
        thinking_level: options.dutyConfig.deepSynthesis ? 'high' : 'medium',
      },
    }),
  );

  const stage2Text = extractInteractionText(stage2Response);
  const parsedManual = HandoverManualSchema.parse(parseJsonOutput<unknown>(stage2Text));
  const normalizedManual = normalizeManualTimelineOrder(parsedManual);

  options.onProgress({
    stage: 'completed',
    message: '연간 인수인계 매뉴얼 압축이 완료되었습니다.',
    currentStep: readyDocs.length,
    totalSteps: readyDocs.length,
    storeName,
  });

  return {
    manual: normalizedManual,
    extractedCards: allCards,
    storeName,
  };
}

export interface AskQaOptions {
  apiKey: string;
  question: string;
  dutyConfig: DutyConfig;
  storeName?: string;
  previousInteractionId?: string;
  /** File Search Store 미사용(1M 직행) 모드일 때 참조할 컨텍스트 문서 */
  contextDocs?: Array<{ fileName: string; redactedText?: string }>;
  manual?: HandoverManual;
}

export interface AskQaResult {
  answer: string;
  citations: QaCitation[];
  interactionId?: string;
}

/**
 * Stage 3: 신임 담당자 Q&A 챗봇
 * - File Search Store 활성 시: file_search 도구 + previous_interaction_id (Implicit Caching) + file_citation 추출
 * - 1M 직행 모드 시: 첫 턴에 마스킹된 문서+매뉴얼 컨텍스트를 투입하고 이후 턴은 previous_interaction_id로 이어감
 */
export async function askHandoverQa(options: AskQaOptions): Promise<AskQaResult> {
  const ai = createGeminiClient(options.apiKey);

  const systemInstruction = `당신은 ${options.dutyConfig.schoolLevel} ${options.dutyConfig.departmentName}의 전임자 업무 문서를 기반으로 답변하는 인수인계 Q&A 도우미입니다.
- 반드시 전임자 파일에 근거한 내용만 답변하고, 근거가 된 파일명과 시기·예산 과목·주의사항을 명확히 밝혀주세요.
- 문서에 없는 내용은 추측하지 말고 "전임자 업무 폴더에서 해당 근거를 찾지 못했습니다"라고 솔직히 안내하세요.
- 신임 담당자가 바로 실행할 수 있도록 절차와 체크포인트를 간결하게 구조화해 답변하세요.`;

  if (options.storeName) {
    const response = await withRateLimitRetry(async () =>
      ai.interactions.create({
        model: GEMINI_MODEL,
        input: options.question,
        system_instruction: systemInstruction,
        previous_interaction_id: options.previousInteractionId,
        tools: [
          {
            type: 'file_search',
            file_search_store_names: [options.storeName!],
          },
        ],
        generation_config: {
          thinking_level: 'low',
        },
      }),
    );

    return {
      answer: extractInteractionText(response) || '답변을 생성하지 못했습니다.',
      citations: extractFileCitations(response),
      interactionId: (response as { id?: string }).id,
    };
  }

  // 1M 직행 모드 (File Search Store 미사용): 첫 턴에 컨텍스트를 주입하고 이후 턴은 previous_interaction_id 활용
  let inputText = options.question;
  if (!options.previousInteractionId) {
    const docSnippets = (options.contextDocs ?? [])
      .filter((d) => d.redactedText)
      .map((d) => `[파일: ${d.fileName}]\n${(d.redactedText ?? '').slice(0, 18_000)}`)
      .join('\n\n---\n\n');

    const manualSummary = options.manual
      ? `\n\n[합성된 연간 인수인계 매뉴얼 요약]\n${JSON.stringify(options.manual)}`
      : '';

    inputText = `아래 전임자 업무 문서 및 매뉴얼을 참고하여 신임 담당자의 질문에 답해주세요. 답변 끝에는 참고한 원본 파일명을 명시하세요.

${docSnippets}${manualSummary}

[신임 담당자 질문]
${options.question}`;
  }

  const response = await withRateLimitRetry(async () =>
    ai.interactions.create({
      model: GEMINI_MODEL,
      input: inputText,
      system_instruction: systemInstruction,
      previous_interaction_id: options.previousInteractionId,
      generation_config: {
        thinking_level: 'low',
      },
    }),
  );

  const answerText = extractInteractionText(response) || '답변을 생성하지 못했습니다.';
  // 1M 모드에서는 답변에 언급된 파일명을 매칭해 인용 배지로 표시
  const mentionedCitations: QaCitation[] = [];
  for (const doc of options.contextDocs ?? []) {
    if (answerText.includes(doc.fileName)) {
      mentionedCitations.push({ fileName: doc.fileName, source: '1M 컨텍스트 원문' });
    }
  }

  return {
    answer: answerText,
    citations: mentionedCitations,
    interactionId: (response as { id?: string }).id,
  };
}
