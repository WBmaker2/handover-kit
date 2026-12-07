import { useRef, useState } from 'react';
import {
  Bot,
  Database,
  FileText,
  KeyRound,
  Send,
  Sparkles,
  User,
} from 'lucide-react';
import type { QaMessage } from '../../types/handover';

interface FolderQaChatTabProps {
  departmentName: string;
  messages: QaMessage[];
  isLoading: boolean;
  fileSearchStoreName?: string;
  lastInteractionId?: string;
  hasApiKey: boolean;
  docCount: number;
  onSendQuestion: (question: string) => Promise<void>;
  onOpenApiKeyModal: () => void;
}

const SUGGESTED_QUESTIONS = [
  '작년 10월 과학축전 재료 구입 금액이랑 예산 과목, 주의사항 알려줘',
  '3월 개학 첫 주에 가장 먼저 점검해야 할 안전·행정 절차는 무엇이야?',
  '외부강사 초빙할 때 며칠 전까지 어떤 서류를 준비해야 해?',
  '7월 폐시약 수거 신청할 때 제출처랑 주의할 점 알려줘',
];

function renderFormattedMessage(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function FolderQaChatTab({
  departmentName,
  messages,
  isLoading,
  fileSearchStoreName,
  lastInteractionId,
  hasApiKey,
  docCount,
  onSendQuestion,
  onOpenApiKeyModal,
}: FolderQaChatTabProps) {
  const [input, setInput] = useState('');
  const listEndRef = useRef<HTMLDivElement>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;
    const q = input;
    setInput('');
    await onSendQuestion(q);
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-[#E2DFD7] bg-white">
      {/* 상단 컨텍스트 상태 바 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE6] bg-[#FAF9F6] px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
            <Database className="h-3.5 w-3.5 text-teal-700" />
            {departmentName} 전임자 파일 기반 Q&A
          </span>
          {fileSearchStoreName ? (
            <span className="rounded bg-teal-50 px-2 py-0.5 font-medium text-teal-800">
              File Search Store 활성 (영구 색인 · file_citation)
            </span>
          ) : hasApiKey ? (
            <span className="rounded bg-blue-50 px-2 py-0.5 font-medium text-blue-800">
              1M 컨텍스트 모드 ({docCount}건 참조)
            </span>
          ) : (
            <span className="rounded bg-amber-50 px-2 py-0.5 font-medium text-amber-900">
              로컬 키워드 미리보기 모드
            </span>
          )}
          {lastInteractionId && (
            <span className="rounded bg-[#EFECE6] px-2 py-0.5 text-slate-600">
              Implicit Caching 연결됨
            </span>
          )}
        </div>

        {!hasApiKey && (
          <button
            type="button"
            onClick={onOpenApiKeyModal}
            className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Gemini API 키 연결
          </button>
        )}
      </div>

      {/* 메시지 영역 */}
      <div className="min-h-[22rem] max-h-[34rem] space-y-4 overflow-y-auto p-4">
        {messages.length === 0 ? (
          <div className="mx-auto max-w-xl py-8 text-center">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <Sparkles className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-slate-900">
              학기 중 언제든 전임자 문서에 바로 물어보세요
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              답변과 함께 근거가 된 원본 파일명(`file_citation`)을 함께 표시합니다. 멀티턴 질문은
              `previous_interaction_id`로 이어집니다.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={isLoading}
                  onClick={() => onSendQuestion(q)}
                  className="rounded-lg border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2 text-left text-xs text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-900"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex items-start gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {!isUser && (
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
                    <Bot className="h-4 w-4" />
                  </div>
                )}

                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                    isUser
                      ? 'bg-blue-700 text-white'
                      : 'border border-[#E2DFD7] bg-[#FAF9F6] text-slate-800'
                  }`}
                >
                  <div className="whitespace-pre-wrap">
                    {isUser ? msg.content : renderFormattedMessage(msg.content)}
                  </div>

                  {!isUser && msg.citations.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#E6E3DB] pt-2.5">
                      <span className="text-[11px] font-semibold text-slate-500">
                        원문 출처:
                      </span>
                      {msg.citations.map((c, idx) => (
                        <span
                          key={`${c.fileName}-${idx}`}
                          className="inline-flex items-center gap-1 rounded border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-900"
                        >
                          <FileText className="h-3 w-3" />
                          {c.fileName}
                          {c.pageNumber ? ` (p.${c.pageNumber})` : ''}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {isUser && (
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-800">
                    <User className="h-4 w-4" />
                  </div>
                )}
              </div>
            );
          })
        )}

        {isLoading && (
          <div className="flex items-start gap-3">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
              <Bot className="h-4 w-4" />
            </div>
            <div className="w-64 space-y-2 rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] p-3.5">
              <div className="h-3 w-4/5 animate-pulse rounded bg-slate-200" />
              <div className="h-3 w-3/5 animate-pulse rounded bg-slate-200" />
            </div>
          </div>
        )}
        <div ref={listEndRef} />
      </div>

      {/* 질문 입력 폼 */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-[#EFECE6] bg-white p-3"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={isLoading}
          placeholder="예: 작년 과학축전 물품은 어디서 얼마에 샀어?"
          aria-label="전임자 업무 폴더 질문 입력"
          className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
        />
        <button
          type="submit"
          disabled={!input.trim() || isLoading}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-500"
        >
          <Send className="h-4 w-4" />
          질문
        </button>
      </form>
    </div>
  );
}
