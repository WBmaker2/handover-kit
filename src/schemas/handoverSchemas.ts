import { z } from 'zod';

/** Stage 1: 문서별 업무 카드 Zod 검증기 */
export const ExtractedDutyCardSchema = z.object({
  sourceFile: z.string().min(1),
  month: z.number().int().min(1).max(12),
  taskTitle: z.string().min(1),
  prepLeadDays: z.number().int().min(0).max(180).default(7),
  deadlineHint: z.string().default('월중 추진'),
  budgetCategory: z.string().default('해당 없음'),
  prevYearAmount: z.string().default('미기재'),
  edufineNote: z.string().default(''),
  formsAndApprovals: z.array(z.string()).default([]),
  relatedOrgOrVendor: z.string().default('교내 관련 부서'),
  cautionOrPitfall: z.string().default(''),
  priority: z.enum(['high', 'medium', 'low']).default('medium'),
});

export const ExtractedDutyCardsBatchSchema = z.object({
  cards: z.array(ExtractedDutyCardSchema),
});

/** Stage 2: 연간 인수인계 매뉴얼 Zod 검증기 */
export const TimelineTaskSchema = z.object({
  title: z.string().min(1),
  prepLeadDays: z.number().int().min(0).max(180).default(7),
  deadlineHint: z.string().min(1),
  procedureSteps: z.array(z.string()).default([]),
  sourceFiles: z.array(z.string()).default([]),
  priority: z.enum(['high', 'medium', 'low']).default('medium'),
});

export const MonthlyTimelineGroupSchema = z.object({
  month: z.number().int().min(1).max(12),
  tasks: z.array(TimelineTaskSchema).default([]),
});

export const BudgetMapItemSchema = z.object({
  budgetCategory: z.string().min(1),
  itemSummary: z.string().min(1),
  prevYearAmount: z.string().default('미기재'),
  timingMonth: z.number().int().min(1).max(12),
  edufineNote: z.string().default(''),
  sourceFile: z.string().default(''),
});

export const TemplateAndContactSchema = z.object({
  formName: z.string().min(1),
  whenUsed: z.string().default(''),
  relatedOrgOrVendor: z.string().default(''),
  cautionNote: z.string().default(''),
  sourceFile: z.string().default(''),
});

export const PitfallAndLessonSchema = z.object({
  topic: z.string().min(1),
  whatWentWrongOrCareful: z.string().min(1),
  recommendedAction: z.string().min(1),
  sourceFile: z.string().default(''),
});

export const HandoverManualSchema = z.object({
  overview: z.object({
    departmentName: z.string().min(1),
    academicYear: z.string().min(1),
    coreResponsibilities: z.array(z.string()).default([]),
    keyStakeholders: z.array(z.string()).default([]),
    top3SurvivalTips: z.array(z.string()).default([]),
  }),
  monthlyTimeline: z.array(MonthlyTimelineGroupSchema).default([]),
  budgetMap: z.array(BudgetMapItemSchema).default([]),
  templatesAndContacts: z.array(TemplateAndContactSchema).default([]),
  pitfallsAndLessons: z.array(PitfallAndLessonSchema).default([]),
});

/** Gemini Interactions API response_format 용 표준 JSON Schema (Stage 1) */
export const extractedDutyCardsJsonSchema: Record<string, unknown> = {
  type: 'object',
  properties: {
    cards: {
      type: 'array',
      description: '문서들에서 추출한 개별 업무 카드 목록',
      items: {
        type: 'object',
        properties: {
          sourceFile: {
            type: 'string',
            description: '근거가 된 원본 파일명 (정확히 기재)',
          },
          month: {
            type: 'integer',
            description: '주요 시행 월 (1~12)',
          },
          taskTitle: {
            type: 'string',
            description: '신임 담당자가 수행할 핵심 업무명',
          },
          prepLeadDays: {
            type: 'integer',
            description: '사전 준비 및 기안 시작 권장일 (D-day 일수, 예: 14)',
          },
          deadlineHint: {
            type: 'string',
            description: '마감 시기 힌트 (예: 3월 2주, 4월 21일 전후, 매월 말일)',
          },
          budgetCategory: {
            type: 'string',
            description: '에듀파인 세부사업명 또는 예산 과목 (없으면 해당 없음)',
          },
          prevYearAmount: {
            type: 'string',
            description: '전년도 집행액 또는 산출기초 요약 (없으면 미기재)',
          },
          edufineNote: {
            type: 'string',
            description: '품의, 지출결의, 계약 방식 등 에듀파인 집행 유의사항',
          },
          formsAndApprovals: {
            type: 'array',
            items: { type: 'string' },
            description: '필요 서식명, 결재 라인, 학운위 심의 등 필수 절차',
          },
          relatedOrgOrVendor: {
            type: 'string',
            description: '관련 유관기관, 교육청 담당팀, 협력 부서 또는 업체 유형',
          },
          cautionOrPitfall: {
            type: 'string',
            description: '전년도 특이사항, 시행착오, 신임자가 놓치기 쉬운 주의점',
          },
          priority: {
            type: 'string',
            enum: ['high', 'medium', 'low'],
            description: '업무 중요도 (법정·심의·대규모 예산은 high)',
          },
        },
        required: [
          'sourceFile',
          'month',
          'taskTitle',
          'prepLeadDays',
          'deadlineHint',
          'budgetCategory',
          'prevYearAmount',
          'edufineNote',
          'formsAndApprovals',
          'relatedOrgOrVendor',
          'cautionOrPitfall',
          'priority',
        ],
      },
    },
  },
  required: ['cards'],
};

/** Gemini Interactions API response_format 용 표준 JSON Schema (Stage 2) */
export const handoverManualJsonSchema: Record<string, unknown> = {
  type: 'object',
  properties: {
    overview: {
      type: 'object',
      properties: {
        departmentName: { type: 'string', description: '담당 부서 또는 업무 영역명' },
        academicYear: { type: 'string', description: '대상 학년도 (예: 2026학년도)' },
        coreResponsibilities: {
          type: 'array',
          items: { type: 'string' },
          description: '연간 핵심 직무 4~6개',
        },
        keyStakeholders: {
          type: 'array',
          items: { type: 'string' },
          description: '주요 협업 대상 (교내 부서, 행정실, 교육지원청 등)',
        },
        top3SurvivalTips: {
          type: 'array',
          items: { type: 'string' },
          description: '신임 담당자를 위한 생존 가이드 TOP 3',
        },
      },
      required: [
        'departmentName',
        'academicYear',
        'coreResponsibilities',
        'keyStakeholders',
        'top3SurvivalTips',
      ],
    },
    monthlyTimeline: {
      type: 'array',
      description: '3월부터 익년 2월까지 학사연도 순 월별 추진 업무',
      items: {
        type: 'object',
        properties: {
          month: { type: 'integer', description: '시행 월 (3~12, 1~2)' },
          tasks: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string', description: '업무명' },
                prepLeadDays: { type: 'integer', description: '사전 준비 시작 D-day 일수' },
                deadlineHint: { type: 'string', description: '추진/마감 시기' },
                procedureSteps: {
                  type: 'array',
                  items: { type: 'string' },
                  description: '단계별 기안·실행 절차',
                },
                sourceFiles: {
                  type: 'array',
                  items: { type: 'string' },
                  description: '근거 원본 파일명 목록',
                },
                priority: { type: 'string', enum: ['high', 'medium', 'low'] },
              },
              required: [
                'title',
                'prepLeadDays',
                'deadlineHint',
                'procedureSteps',
                'sourceFiles',
                'priority',
              ],
            },
          },
        },
        required: ['month', 'tasks'],
      },
    },
    budgetMap: {
      type: 'array',
      description: '에듀파인 세부사업별 예산 집행 맵',
      items: {
        type: 'object',
        properties: {
          budgetCategory: { type: 'string', description: '에듀파인 세부사업/예산 과목' },
          itemSummary: { type: 'string', description: '주요 집행 품목 및 산출기초 요약' },
          prevYearAmount: { type: 'string', description: '전년도 집행액' },
          timingMonth: { type: 'integer', description: '주요 품의/집행 월 (1~12)' },
          edufineNote: { type: 'string', description: '에듀파인 품의·계약 유의점' },
          sourceFile: { type: 'string', description: '원본 참고 파일명' },
        },
        required: [
          'budgetCategory',
          'itemSummary',
          'prevYearAmount',
          'timingMonth',
          'edufineNote',
          'sourceFile',
        ],
      },
    },
    templatesAndContacts: {
      type: 'array',
      description: '자주 쓰는 서식 및 유관기관 절차',
      items: {
        type: 'object',
        properties: {
          formName: { type: 'string', description: '서식 또는 공문명' },
          whenUsed: { type: 'string', description: '사용 시점' },
          relatedOrgOrVendor: { type: 'string', description: '제출처/유관기관/협업 부서' },
          cautionNote: { type: 'string', description: '작성·결재 시 주의사항' },
          sourceFile: { type: 'string', description: '원본 참고 파일명' },
        },
        required: ['formName', 'whenUsed', 'relatedOrgOrVendor', 'cautionNote', 'sourceFile'],
      },
    },
    pitfallsAndLessons: {
      type: 'array',
      description: '전년도 시행착오 및 신임 담당자 필수 주의사항',
      items: {
        type: 'object',
        properties: {
          topic: { type: 'string', description: '주의사항 주제' },
          whatWentWrongOrCareful: { type: 'string', description: '발생했던 문제 또는 리스크' },
          recommendedAction: { type: 'string', description: '권장 대응 및 예방 조치' },
          sourceFile: { type: 'string', description: '원본 참고 파일명' },
        },
        required: ['topic', 'whatWentWrongOrCareful', 'recommendedAction', 'sourceFile'],
      },
    },
  },
  required: [
    'overview',
    'monthlyTimeline',
    'budgetMap',
    'templatesAndContacts',
    'pitfallsAndLessons',
  ],
};
