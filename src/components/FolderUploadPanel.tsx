import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Database,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  HardDrive,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { formatBytes } from '../services/parsers/strategySelector';
import type {
  DutyConfig,
  PiiCategoryCounts,
  PipelineProgress,
  StrategyDecision,
  UploadedDocItem,
} from '../types/handover';

interface FolderUploadPanelProps {
  dutyConfig: DutyConfig;
  onChangeDutyConfig: (next: DutyConfig) => void;
  docs: UploadedDocItem[];
  skippedFiles: string[];
  isIngesting: boolean;
  fileStats: {
    byType: { hwpx: number; pdf: number; txt: number; csv: number; md: number };
    piiSummary: PiiCategoryCounts;
    piiTotal: number;
    errorCount: number;
    hasPdf: boolean;
  };
  strategy: StrategyDecision;
  progress: PipelineProgress;
  completedCheckpointCount: number;
  hasApiKey: boolean;
  onFilesSelected: (files: FileList | File[]) => void;
  onRemoveDoc: (id: string) => void;
  onClearDocs: () => void;
  onLoadSample: (withManual: boolean) => void;
  onStartCompression: () => void;
  onOpenApiKeyModal: () => void;
}

const SCHOOL_LEVELS: DutyConfig['schoolLevel'][] = [
  '초등학교',
  '중학교',
  '고등학교',
  '특수/기타학교',
];

export function FolderUploadPanel({
  dutyConfig,
  onChangeDutyConfig,
  docs,
  skippedFiles,
  isIngesting,
  fileStats,
  strategy,
  progress,
  completedCheckpointCount,
  hasApiKey,
  onFilesSelected,
  onRemoveDoc,
  onClearDocs,
  onLoadSample,
  onStartCompression,
  onOpenApiKeyModal,
}: FolderUploadPanelProps) {
  const folderInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [previewDocId, setPreviewDocId] = useState<string | null>(null);

  const isRunning =
    progress.stage === 'indexing-store' ||
    progress.stage === 'stage1-extracting' ||
    progress.stage === 'stage2-synthesizing';

  const previewDoc = docs.find((d) => d.id === previewDocId);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesSelected(e.dataTransfer.files);
    }
  };

  return (
    <section className="space-y-5">
      {/* 상단 설정 바: 부서 정보 + 샘플 폴더 즉시 체험 */}
      <div className="rounded-xl border border-[#E2DFD7] bg-white p-5">
        <div className="flex flex-col justify-between gap-4 border-b border-[#EFECE6] pb-4 lg:flex-row lg:items-center">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              1단계 · 전임자 업무 폴더 등록 및 비식별화 점검
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">
              폴더를 통째로 올리면 로컬에서 .hwpx 문단·표를 추출하고 계좌·연락처·주민번호를 자동 마스킹합니다.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onLoadSample(false)}
              disabled={isIngesting || isRunning}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D2C8] bg-[#F8F7F4] px-3 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-[#EFECE6] disabled:opacity-50"
            >
              <FolderOpen className="h-3.5 w-3.5 text-slate-600" />
              샘플 폴더만 넣기 (8건)
            </button>
            <button
              type="button"
              onClick={() => onLoadSample(true)}
              disabled={isIngesting || isRunning}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              샘플 매뉴얼 즉시 체험 (API 키 불필요)
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-4">
          <div className="md:col-span-2">
            <label
              htmlFor="department-name"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              담당 부서 / 업무 영역명
            </label>
            <input
              id="department-name"
              type="text"
              value={dutyConfig.departmentName}
              onChange={(e) =>
                onChangeDutyConfig({ ...dutyConfig, departmentName: e.target.value })
              }
              placeholder="예: 과학교육부, 정보부, 연구부, 방과후학교"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="school-level"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              학교급
            </label>
            <select
              id="school-level"
              value={dutyConfig.schoolLevel}
              onChange={(e) =>
                onChangeDutyConfig({
                  ...dutyConfig,
                  schoolLevel: e.target.value as DutyConfig['schoolLevel'],
                })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {SCHOOL_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="academic-year"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              대상 학년도 (3월~익년 2월)
            </label>
            <input
              id="academic-year"
              type="number"
              min={2024}
              max={2035}
              value={dutyConfig.academicYear}
              onChange={(e) =>
                onChangeDutyConfig({
                  ...dutyConfig,
                  academicYear: parseInt(e.target.value, 10) || new Date().getFullYear(),
                })
              }
              className="tabular-nums w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* 메인 2열 영역: 좌측 폴더 드롭존 & 파일 목록 / 우측 비식별화 리포트 + 전략 + 용량 게이지 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 좌측 7컬럼: 폴더 선택 & 파일 리스트 */}
        <div className="space-y-4 lg:col-span-7">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`rounded-xl border-2 border-dashed p-6 transition-colors ${
              isDragging
                ? 'border-blue-600 bg-blue-50/70'
                : 'border-[#CFCAC0] bg-white hover:border-slate-400'
            }`}
          >
            {/* 숨김 파일/폴더 인풋 */}
            <input
              ref={folderInputRef}
              type="file"
              multiple
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              {...({ webkitdirectory: '', directory: '' } as any)}
              onChange={(e) => {
                if (e.target.files) onFilesSelected(e.target.files);
                e.target.value = '';
              }}
              className="hidden"
            />
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".hwpx,.pdf,.txt,.csv,.md"
              onChange={(e) => {
                if (e.target.files) onFilesSelected(e.target.files);
                e.target.value = '';
              }}
              className="hidden"
            />

            <div className="flex flex-col items-center text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F4F2EC] text-slate-700">
                <Upload className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-semibold text-slate-900">
                전임자에게 넘겨받은 업무 폴더를 통째로 선택하거나 파일을 끌어다 놓으세요
              </p>
              <p className="mt-1 text-xs text-slate-500">
                지원 형식: <span className="font-medium text-slate-700">.hwpx</span> (문단·표 로컬 추출),{' '}
                <span className="font-medium text-slate-700">.pdf</span>,{' '}
                <span className="font-medium text-slate-700">.txt</span>,{' '}
                <span className="font-medium text-slate-700">.csv</span>,{' '}
                <span className="font-medium text-slate-700">.md</span>
              </p>

              <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  disabled={isIngesting || isRunning}
                  onClick={() => folderInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
                >
                  <FolderOpen className="h-4 w-4" />
                  전임자 업무 폴더 선택
                </button>
                <button
                  type="button"
                  disabled={isIngesting || isRunning}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
                >
                  <FileText className="h-4 w-4" />
                  개별 파일 추가
                </button>
              </div>
            </div>
          </div>

          {/* 업로드된 문서 목록 */}
          <div className="rounded-xl border border-[#E2DFD7] bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE6] px-4 py-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-slate-900">
                  불러온 문서 {docs.length}건
                </span>
                {docs.length > 0 && (
                  <span className="tabular-nums text-slate-500">
                    HWPX {fileStats.byType.hwpx} · PDF {fileStats.byType.pdf} · TXT{' '}
                    {fileStats.byType.txt + fileStats.byType.md} · CSV {fileStats.byType.csv}
                  </span>
                )}
              </div>
              {docs.length > 0 && (
                <button
                  type="button"
                  onClick={onClearDocs}
                  disabled={isRunning}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-rose-700 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  목록 비우기
                </button>
              )}
            </div>

            {docs.length === 0 ? (
              <div className="px-5 py-8 text-center text-sm text-slate-500">
                아직 선택된 업무 파일이 없습니다. 위 버튼으로 업무 폴더를 선택하거나 우측 상단의{' '}
                <strong className="font-medium text-slate-700">샘플 매뉴얼 즉시 체험</strong>을 눌러보세요.
              </div>
            ) : (
              <ul className="max-h-80 divide-y divide-[#F1EFE9] overflow-y-auto">
                {docs.map((doc) => {
                  const isSelected = previewDocId === doc.id;
                  return (
                    <li
                      key={doc.id}
                      className={`flex items-center justify-between gap-3 px-4 py-2.5 text-sm transition-colors ${
                        isSelected ? 'bg-blue-50/60' : 'hover:bg-[#FAF9F6]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewDocId((cur) => (cur === doc.id ? null : doc.id))
                        }
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                      >
                        {doc.fileType === 'csv' ? (
                          <FileSpreadsheet className="h-4 w-4 shrink-0 text-teal-700" />
                        ) : (
                          <FileText
                            className={`h-4 w-4 shrink-0 ${
                              doc.fileType === 'hwpx'
                                ? 'text-blue-700'
                                : doc.fileType === 'pdf'
                                  ? 'text-rose-700'
                                  : 'text-slate-500'
                            }`}
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-medium text-slate-900">
                              {doc.fileName}
                            </span>
                            <span className="shrink-0 rounded bg-[#F1EFE9] px-1.5 py-0.5 text-[11px] font-medium uppercase text-slate-600">
                              {doc.fileType}
                            </span>
                            {doc.piiTotalCount > 0 && (
                              <span className="shrink-0 rounded bg-teal-50 px-1.5 py-0.5 text-[11px] font-medium text-teal-800">
                                비식별 {doc.piiTotalCount}건
                              </span>
                            )}
                            {doc.status === 'error' && (
                              <span className="shrink-0 rounded bg-rose-50 px-1.5 py-0.5 text-[11px] font-medium text-rose-700">
                                파싱 오류
                              </span>
                            )}
                          </div>
                          <div className="tabular-nums mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                            <span>{formatBytes(doc.sizeBytes)}</span>
                            <span>·</span>
                            <span>추정 {doc.estimatedTokens.toLocaleString()} 토큰</span>
                            {typeof doc.tableCount === 'number' && doc.tableCount > 0 && (
                              <>
                                <span>·</span>
                                <span>표 {doc.tableCount}개 추출</span>
                              </>
                            )}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => onRemoveDoc(doc.id)}
                        disabled={isRunning}
                        aria-label={`${doc.fileName} 제거`}
                        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-rose-600 disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {skippedFiles.length > 0 && (
              <div className="border-t border-[#EFECE6] bg-[#FAF9F6] px-4 py-2 text-xs text-slate-500">
                미지원 확장자 {skippedFiles.length}건 제외됨 (예: {skippedFiles.slice(0, 3).join(', ')})
              </div>
            )}
          </div>

          {/* 선택한 문서 마스킹 텍스트 미리보기 */}
          {previewDoc && (
            <div className="rounded-xl border border-[#E2DFD7] bg-white p-4">
              <div className="flex items-center justify-between gap-2 border-b border-[#EFECE6] pb-2.5">
                <span className="text-xs font-semibold text-slate-800">
                  비식별화 적용 텍스트 미리보기 — {previewDoc.fileName}
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewDocId(null)}
                  className="text-xs text-slate-500 hover:text-slate-800"
                >
                  닫기
                </button>
              </div>
              {previewDoc.fileType === 'pdf' ? (
                <p className="mt-2.5 text-xs text-slate-600">
                  PDF 문서는 Gemini 멀티모달 문서 엔진(또는 File Search Store)으로 직접 분석됩니다.
                  업로드 전 주민등록번호·계좌번호 포함 여부를 아래 체크박스로 확인해 주세요.
                </p>
              ) : (
                <pre className="mt-2.5 max-h-52 overflow-auto whitespace-pre-wrap rounded-lg bg-[#F8F7F4] p-3 font-mono text-xs leading-relaxed text-slate-700">
                  {previewDoc.redactedText || '(추출된 텍스트 없음)'}
                </pre>
              )}
            </div>
          )}
        </div>

        {/* 우측 5컬럼: 개인정보 비식별화 리포트 · 전략/용량 게이지 · 실행 컨트롤 */}
        <div className="space-y-4 lg:col-span-5">
          {/* 개인정보 비식별화 리포트 */}
          <div className="rounded-xl border border-[#E2DFD7] bg-white p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <ShieldCheck className="h-4 w-4 text-teal-700" />
                개인정보 자동 비식별화 리포트
              </div>
              <span className="tabular-nums rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
                총 {fileStats.piiTotal}건 마스킹
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div className="flex items-center justify-between rounded-lg bg-[#F8F7F4] px-3 py-2">
                <span className="text-slate-600">계좌번호</span>
                <span className="tabular-nums font-semibold text-slate-900">
                  {fileStats.piiSummary.account}건
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-[#F8F7F4] px-3 py-2">
                <span className="text-slate-600">전화·연락처</span>
                <span className="tabular-nums font-semibold text-slate-900">
                  {fileStats.piiSummary.phone}건
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-[#F8F7F4] px-3 py-2">
                <span className="text-slate-600">주민등록번호</span>
                <span className="tabular-nums font-semibold text-slate-900">
                  {fileStats.piiSummary.residentId}건
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-[#F8F7F4] px-3 py-2">
                <span className="text-slate-600">이메일 주소</span>
                <span className="tabular-nums font-semibold text-slate-900">
                  {fileStats.piiSummary.email}건
                </span>
              </div>
            </div>

            {fileStats.hasPdf && (
              <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-950">
                <input
                  type="checkbox"
                  checked={dutyConfig.pdfPiiSelfChecked}
                  onChange={(e) =>
                    onChangeDutyConfig({
                      ...dutyConfig,
                      pdfPiiSelfChecked: e.target.checked,
                    })
                  }
                  className="mt-0.5 h-4 w-4 rounded border-amber-400 text-amber-700"
                />
                <span>
                  <strong>PDF 개인정보 자가점검 ({fileStats.byType.pdf}건):</strong> 첨부된 PDF
                  원본에 미마스킹 민감정보(주민번호·계좌번호)가 없음을 확인했습니다.
                </span>
              </label>
            )}
          </div>

          {/* 용량 기반 자동 전략 선택기 + 무료 1GB 게이지 */}
          <div className="rounded-xl border border-[#E2DFD7] bg-white p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                {strategy.selectedMode === 'file-search-store' ? (
                  <Database className="h-4 w-4 text-blue-700" />
                ) : (
                  <Cpu className="h-4 w-4 text-blue-700" />
                )}
                처리 전략 자동 선택
              </div>
              <span className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-800">
                {strategy.selectedMode === 'direct-1m'
                  ? '1M 컨텍스트 직행'
                  : 'File Search Store 영구 색인'}
              </span>
            </div>

            <p className="mt-2 text-xs leading-relaxed text-slate-600">{strategy.reason}</p>

            {/* 무료 1 GB 용량 게이지 */}
            <div className="mt-3.5 rounded-lg bg-[#F8F7F4] p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                  <HardDrive className="h-3.5 w-3.5 text-slate-500" />
                  File Search 무료 1 GB 추정 사용량 (원본×3)
                </span>
                <span className="tabular-nums font-semibold text-slate-900">
                  {formatBytes(strategy.estimatedStoreBytes)} / 1 GB ({strategy.usagePercent}%)
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className={`h-full rounded-full transition-all ${
                    strategy.isOverHardLimit
                      ? 'bg-rose-600'
                      : strategy.isOverRecommendedRawLimit
                        ? 'bg-amber-500'
                        : 'bg-blue-600'
                  }`}
                  style={{ width: `${Math.max(strategy.totalFiles > 0 ? 2 : 0, strategy.usagePercent)}%` }}
                />
              </div>
              <div className="tabular-nums mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                <span>원본 합계: {formatBytes(strategy.totalRawBytes)} (권장 300 MB 이내)</span>
                <span>추정 {strategy.estimatedTokens.toLocaleString()} 토큰</span>
              </div>
            </div>

            {/* 고급 옵션 토글 */}
            <div className="mt-3.5 space-y-2 border-t border-[#EFECE6] pt-3 text-xs">
              <label className="flex cursor-pointer items-start gap-2">
                <input
                  type="checkbox"
                  checked={dutyConfig.preferFileSearchStore}
                  onChange={(e) =>
                    onChangeDutyConfig({
                      ...dutyConfig,
                      preferFileSearchStore: e.target.checked,
                    })
                  }
                  className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
                />
                <span className="text-slate-700">
                  <strong>File Search Store 영구 색인 강제 사용</strong> (15건 이하 폴더도 학기 내내
                  48시간 만료 없이 출처 인용 Q&A 유지)
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-2">
                <input
                  type="checkbox"
                  checked={dutyConfig.deepSynthesis}
                  onChange={(e) =>
                    onChangeDutyConfig({
                      ...dutyConfig,
                      deepSynthesis: e.target.checked,
                    })
                  }
                  className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
                />
                <span className="text-slate-700">
                  <strong>심층 통합 합성 (Stage 2 thinking: high)</strong> — 복잡한 예산·심의
                  충돌까지 더 꼼꼼히 교차 검토
                </span>
              </label>
            </div>
          </div>

          {/* 실행 버튼 & 진행률 표시 */}
          <div className="rounded-xl border border-[#E2DFD7] bg-white p-4">
            {completedCheckpointCount > 0 && !isRunning && (
              <div className="mb-3 flex items-center gap-2 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-900">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-700" />
                <span>
                  이전 체크포인트 {completedCheckpointCount}건이 IndexedDB에 저장되어 이어서 처리합니다.
                </span>
              </div>
            )}

            {!hasApiKey && (
              <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700" />
                  실제 AI 압축을 실행하려면 Gemini API 키가 필요합니다.
                </span>
                <button
                  type="button"
                  onClick={onOpenApiKeyModal}
                  className="shrink-0 font-semibold text-amber-900 underline"
                >
                  키 입력
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={docs.length === 0 || isRunning || strategy.isOverHardLimit}
              onClick={onStartCompression}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
            >
              <Play className="h-4 w-4" />
              {isRunning
                ? 'Gemini 3.5 Flash-Lite로 인수인계 매뉴얼 압축 중...'
                : '연간 인수인계 매뉴얼 압축 시작'}
            </button>

            {/* 파이프라인 진행 상태 */}
            {progress.stage !== 'idle' && (
              <div
                className={`mt-3 rounded-lg border p-3 text-xs ${
                  progress.stage === 'error'
                    ? 'border-rose-200 bg-rose-50 text-rose-900'
                    : progress.stage === 'completed'
                      ? 'border-teal-200 bg-teal-50 text-teal-900'
                      : 'border-blue-200 bg-blue-50 text-blue-950'
                }`}
              >
                <div className="flex items-start gap-2">
                  {progress.stage === 'error' ? (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
                  ) : (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{progress.message}</p>
                    {progress.errorDetail && (
                      <p className="mt-1 text-rose-800">{progress.errorDetail}</p>
                    )}
                    {progress.totalSteps > 0 && isRunning && (
                      <div className="mt-2">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-blue-200">
                          <div
                            className="h-full rounded-full bg-blue-700 transition-all"
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round((progress.currentStep / progress.totalSteps) * 100),
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
