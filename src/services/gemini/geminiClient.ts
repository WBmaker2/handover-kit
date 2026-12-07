import { GoogleGenAI } from '@google/genai';

export const GEMINI_MODEL = 'gemini-3.5-flash-lite' as const;
export const EMBEDDING_MODEL = 'models/gemini-embedding-2' as const;

export type ThinkingLevel = 'minimal' | 'low' | 'medium' | 'high';

export function createGeminiClient(apiKey: string): GoogleGenAI {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    throw new Error('Google AI Studio API 키가 비어 있습니다. 우측 상단에서 API 키를 설정해 주세요.');
  }
  return new GoogleGenAI({ apiKey: trimmed });
}

export function isRateLimitError(error: unknown): boolean {
  if (!error) return false;
  const status = (error as { status?: number; code?: number; statusCode?: number }).status ??
    (error as { status?: number; code?: number; statusCode?: number }).code ??
    (error as { status?: number; code?: number; statusCode?: number }).statusCode;
  if (status === 429) return true;
  const message = error instanceof Error ? error.message : String(error);
  return /429|RESOURCE_EXHAUSTED|rate\s*limit|quota/i.test(message);
}

export function isAuthError(error: unknown): boolean {
  if (!error) return false;
  const status = (error as { status?: number; code?: number }).status ??
    (error as { status?: number; code?: number }).code;
  if (status === 401 || status === 403) return true;
  const message = error instanceof Error ? error.message : String(error);
  return /API_KEY_INVALID|PERMISSION_DENIED|UNAUTHENTICATED|401|403/i.test(message);
}

export async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 429 Rate Limit 대응 지수 백오프 재시도 래퍼
 */
export async function withRateLimitRetry<T>(
  task: () => Promise<T>,
  options?: {
    maxRetries?: number;
    baseDelayMs?: number;
    onRetry?: (attempt: number, waitMs: number) => void;
  },
): Promise<T> {
  const maxRetries = options?.maxRetries ?? 3;
  const baseDelayMs = options?.baseDelayMs ?? 2500;

  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      return await task();
    } catch (error) {
      lastError = error;
      if (!isRateLimitError(error) || attempt === maxRetries) {
        throw error;
      }
      const waitMs = baseDelayMs * Math.pow(2, attempt) + Math.floor(Math.random() * 500);
      options?.onRetry?.(attempt + 1, waitMs);
      await sleep(waitMs);
    }
  }
  throw lastError;
}

/**
 * Interactions 응답 객체에서 최종 텍스트를 안전하게 추출
 */
export function extractInteractionText(interaction: unknown): string {
  if (!interaction || typeof interaction !== 'object') {
    return '';
  }

  const obj = interaction as {
    output_text?: string | null;
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; text?: string }>;
    }>;
  };

  if (typeof obj.output_text === 'string' && obj.output_text.trim().length > 0) {
    return obj.output_text;
  }

  if (Array.isArray(obj.steps)) {
    const parts: string[] = [];
    for (const step of obj.steps) {
      if (step.type === 'model_output' && Array.isArray(step.content)) {
        for (const block of step.content) {
          if (block.type === 'text' && typeof block.text === 'string') {
            parts.push(block.text);
          }
        }
      }
    }
    return parts.join('');
  }

  return '';
}

/**
 * JSON 응답 파싱 (코드 펜스 방어 포함)
 */
export function parseJsonOutput<T>(rawText: string): T {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;
  return JSON.parse(candidate) as T;
}
