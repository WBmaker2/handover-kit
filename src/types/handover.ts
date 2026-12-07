export type SupportedFileType = 'hwpx' | 'pdf' | 'txt' | 'csv' | 'md';

export type AcademicMonth = 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 1 | 2;

export const ACADEMIC_MONTH_ORDER: AcademicMonth[] = [
  3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2,
];

export type SemesterPeriod = 'spring' | 'summer' | 'fall' | 'winter';

export interface PiiCategoryCounts {
  residentId: number;
  phone: number;
  account: number;
  email: number;
}

export interface PiiRedactionResult {
  redactedText: string;
  counts: PiiCategoryCounts;
  totalCount: number;
  detectedTypes: Array<'residentId' | 'phone' | 'account' | 'email'>;
}

export interface UploadedDocItem {
  id: string;
  fileName: string;
  relativePath: string;
  fileType: SupportedFileType;
  mimeType: string;
  sizeBytes: number;
  rawText?: string;
  redactedText?: string;
  piiCounts: PiiCategoryCounts;
  piiTotalCount: number;
  estimatedTokens: number;
  tableCount?: number;
  paragraphCount?: number;
  /** PDF 등 바이너리 파일의 경우 원문 파일 참조 (IndexedDB 저장 시 생략 가능) */
  file?: File;
  /** PDF 1M 직행 시 base64 캐시 */
  base64Data?: string;
  status: 'ready' | 'error';
  errorMessage?: string;
}

export type ProcessingStrategyMode = 'direct-1m' | 'file-search-store';

export interface StrategyDecision {
  recommendedMode: ProcessingStrategyMode;
  selectedMode: ProcessingStrategyMode;
  totalFiles: number;
  totalRawBytes: number;
  estimatedTokens: number;
  /** File Search Store 실소요 추정치 (원본 + 임베딩 약 3배) */
  estimatedStoreBytes: number;
  freeTierLimitBytes: number;
  recommendedRawMaxBytes: number;
  usagePercent: number;
  isOverRecommendedRawLimit: boolean;
  isOverHardLimit: boolean;
  reason: string;
}

export interface DutyConfig {
  departmentName: string;
  schoolLevel: '초등학교' | '중학교' | '고등학교' | '특수/기타학교';
  academicYear: number;
  deepSynthesis: boolean;
  preferFileSearchStore: boolean;
  pdfPiiSelfChecked: boolean;
}

export interface ExtractedDutyCard {
  sourceFile: string;
  month: number;
  taskTitle: string;
  prepLeadDays: number;
  deadlineHint: string;
  budgetCategory: string;
  prevYearAmount: string;
  edufineNote: string;
  formsAndApprovals: string[];
  relatedOrgOrVendor: string;
  cautionOrPitfall: string;
  priority: 'high' | 'medium' | 'low';
}

export interface ManualOverview {
  departmentName: string;
  academicYear: string;
  coreResponsibilities: string[];
  keyStakeholders: string[];
  top3SurvivalTips: string[];
}

export interface TimelineTaskItem {
  id?: string;
  title: string;
  prepLeadDays: number;
  deadlineHint: string;
  procedureSteps: string[];
  sourceFiles: string[];
  priority: 'high' | 'medium' | 'low';
}

export interface MonthlyTimelineGroup {
  month: number;
  tasks: TimelineTaskItem[];
}

export interface BudgetMapItem {
  budgetCategory: string;
  itemSummary: string;
  prevYearAmount: string;
  timingMonth: number;
  edufineNote: string;
  sourceFile: string;
}

export interface TemplateAndContactItem {
  formName: string;
  whenUsed: string;
  relatedOrgOrVendor: string;
  cautionNote: string;
  sourceFile: string;
}

export interface PitfallAndLessonItem {
  topic: string;
  whatWentWrongOrCareful: string;
  recommendedAction: string;
  sourceFile: string;
}

export interface HandoverManual {
  overview: ManualOverview;
  monthlyTimeline: MonthlyTimelineGroup[];
  budgetMap: BudgetMapItem[];
  templatesAndContacts: TemplateAndContactItem[];
  pitfallsAndLessons: PitfallAndLessonItem[];
}

export interface CalendarEventItem {
  uid: string;
  summary: string;
  description: string;
  startDate: string; // YYYYMMDD
  endDate: string; // YYYYMMDD (exclusive for VALUE=DATE)
  category: 'DEADLINE' | 'PREP_START';
  month: number;
  sourceFiles: string[];
}

export interface QaCitation {
  fileName: string;
  source?: string;
  documentUri?: string;
  pageNumber?: number;
}

export interface QaMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations: QaCitation[];
  interactionId?: string;
  createdAt: string;
  usedFallback?: boolean;
}

export type PipelineStage =
  | 'idle'
  | 'indexing-store'
  | 'stage1-extracting'
  | 'stage2-synthesizing'
  | 'completed'
  | 'error';

export interface PipelineProgress {
  stage: PipelineStage;
  message: string;
  currentStep: number;
  totalSteps: number;
  batchMode?: 'batch-5' | 'sequential-fallback';
  storeName?: string;
  errorDetail?: string;
}

export interface StoredSessionRecord {
  id: string;
  updatedAt: string;
  dutyConfig: DutyConfig;
  strategyMode: ProcessingStrategyMode;
  fileSearchStoreName?: string;
  /** 체크포인트: 완료된 Stage 1 카드 */
  extractedCards: ExtractedDutyCard[];
  /** 체크포인트: 완료된 문서 ID 목록 */
  completedDocIds: string[];
  manual?: HandoverManual;
  /** 업무별 사용자 인라인 메모 (key: `${month}:${title}`) */
  taskNotes: Record<string, string>;
  /** 업무별 완료 체크박스 (key: `${month}:${title}`) */
  completedTasks: Record<string, boolean>;
  qaMessages: QaMessage[];
  lastQaInteractionId?: string;
  /** 텍스트 기반 문서 요약 (재접속 시 Q&A 폴백 및 미리보기용) */
  docSummaries: Array<{
    id: string;
    fileName: string;
    relativePath: string;
    fileType: SupportedFileType;
    sizeBytes: number;
    piiCounts: PiiCategoryCounts;
    piiTotalCount: number;
    estimatedTokens: number;
    redactedText?: string;
  }>;
}
