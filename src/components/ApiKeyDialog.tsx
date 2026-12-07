import { useEffect, useId, useRef, useState } from 'react';
import { Database, ExternalLink, Eye, EyeOff, KeyRound, ShieldCheck, Trash2, X } from 'lucide-react';

interface ApiKeyDialogProps {
  open: boolean;
  apiKey: string;
  fileSearchStoreName?: string;
  onSaveKey: (key: string) => void;
  onDeleteStore: () => Promise<void>;
  onClose: () => void;
}

export function ApiKeyDialog({
  open,
  apiKey,
  fileSearchStoreName,
  onSaveKey,
  onDeleteStore,
  onClose,
}: ApiKeyDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [draftKey, setDraftKey] = useState(apiKey);
  const [showKey, setShowKey] = useState(false);
  const [isDeletingStore, setIsDeletingStore] = useState(false);
  const [deleteFeedback, setDeleteFeedback] = useState<string | null>(null);

  useEffect(() => {
    setDraftKey(apiKey);
  }, [apiKey, open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveKey(draftKey);
    onClose();
  };

  const handleDeleteStore = async () => {
    setIsDeletingStore(true);
    setDeleteFeedback(null);
    try {
      await onDeleteStore();
      setDeleteFeedback('File Search Store가 성공적으로 삭제되었습니다.');
    } catch (err) {
      setDeleteFeedback(
        err instanceof Error ? err.message : 'Store 삭제 중 오류가 발생했습니다.',
      );
    } finally {
      setIsDeletingStore(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          onClose();
        }
      }}
    >
      <div className="p-6">
        <div className="flex items-start justify-between gap-4 border-b border-[#E2DFD7] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h1 id={titleId} className="text-base font-semibold text-slate-900">
                Google AI Studio API 키 설정 (BYOK)
              </h1>
              <p className="text-xs text-slate-500">
                키는 브라우저 로컬 저장소에만 보관되며 외부 서버로 전송되지 않습니다.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="설정 창 닫기"
            className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="gemini-api-key-input"
              className="mb-1.5 block text-sm font-medium text-slate-800"
            >
              Gemini API Key (`gemini-3.5-flash-lite`)
            </label>
            <div className="relative">
              <input
                id="gemini-api-key-input"
                type={showKey ? 'text' : 'password'}
                value={draftKey}
                onChange={(e) => setDraftKey(e.target.value)}
                placeholder="AIzaSy..."
                autoFocus
                autoComplete="off"
                spellCheck={false}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? 'API 키 숨기기' : 'API 키 보기'}
                className="absolute inset-y-0 right-2 flex items-center px-1.5 text-slate-400 hover:text-slate-700"
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
              <span className="inline-flex items-center gap-1 text-teal-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                전임자 문서 개인정보는 전송 전 로컬에서 비식별화됩니다.
              </span>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline"
              >
                무료 키 발급
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>

          {fileSearchStoreName && (
            <div className="rounded-lg border border-[#E2DFD7] bg-[#F8F7F4] p-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                    <Database className="h-3.5 w-3.5 text-teal-700" />
                    연결된 File Search Store (영구 색인)
                  </div>
                  <p className="mt-1 truncate font-mono text-xs text-slate-600">
                    {fileSearchStoreName}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isDeletingStore || !apiKey.trim()}
                  onClick={handleDeleteStore}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {isDeletingStore ? '삭제 중...' : 'Store 삭제'}
                </button>
              </div>
              {deleteFeedback && (
                <p className="mt-2 text-xs text-slate-700">{deleteFeedback}</p>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[#E2DFD7] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              취소
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800"
            >
              API 키 저장
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
