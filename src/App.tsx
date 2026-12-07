import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CalendarRange,
  FolderUp,
  KeyRound,
  MessageSquareText,
  Wallet,
} from 'lucide-react';
import { ApiKeyDialog } from './components/ApiKeyDialog';
import { ExportActionBar } from './components/ExportActionBar';
import { FolderUploadPanel } from './components/FolderUploadPanel';
import { BudgetAndFormsTab } from './components/tabs/BudgetAndFormsTab';
import { FolderQaChatTab } from './components/tabs/FolderQaChatTab';
import { MonthlyTimelineTab } from './components/tabs/MonthlyTimelineTab';
import { PitfallsGuideTab } from './components/tabs/PitfallsGuideTab';
import { useHandoverBuilder } from './hooks/useHandoverBuilder';

type WorkspaceTabId = 'timeline' | 'budget' | 'pitfalls' | 'qa';

const WORKSPACE_TABS: Array<{
  id: WorkspaceTabId;
  label: string;
  icon: typeof CalendarRange;
}> = [
  { id: 'timeline', label: '월별 타임라인 (3월~2월)', icon: CalendarRange },
  { id: 'budget', label: '에듀파인 예산 & 서식 맵', icon: Wallet },
  { id: 'pitfalls', label: '시행착오 & 생존 팁', icon: AlertTriangle },
  { id: 'qa', label: '전임자 폴더 Q&A 챗봇', icon: MessageSquareText },
];

export default function App() {
  const builder = useHandoverBuilder();
  const [apiModalOpen, setApiModalOpen] = useState(false);
  const [activeView, setActiveView] = useState<'upload' | 'workspace'>('upload');
  const [activeTab, setActiveTab] = useState<WorkspaceTabId>('timeline');
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // 매뉴얼이 있으면 워크스페이스 전환 가능
  const hasManual = Boolean(builder.manual);
  const showingWorkspace = hasManual && activeView === 'workspace';

  const handleLoadSample = async (withManual: boolean) => {
    await builder.loadSampleFolder(withManual);
    if (withManual) {
      setActiveView('workspace');
      setActiveTab('timeline');
    }
  };

  const handleStartCompression = async () => {
    const ok = await builder.startCompression();
    if (ok) {
      setActiveView('workspace');
      setActiveTab('timeline');
    }
  };

  const handleResetSession = async () => {
    await builder.resetEntireSession();
    setActiveView('upload');
  };

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = (idx + 1) % WORKSPACE_TABS.length;
      setActiveTab(WORKSPACE_TABS[next].id);
      tabRefs.current[next]?.focus();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = (idx - 1 + WORKSPACE_TABS.length) % WORKSPACE_TABS.length;
      setActiveTab(WORKSPACE_TABS[prev].id);
      tabRefs.current[prev]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveTab(WORKSPACE_TABS[0].id);
      tabRefs.current[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      const last = WORKSPACE_TABS.length - 1;
      setActiveTab(WORKSPACE_TABS[last].id);
      tabRefs.current[last]?.focus();
    }
  };

  return (
    <div className="min-h-dvh bg-[#F6F5F1] text-slate-900">
      {/* 상단 헤더 바 */}
      <header className="no-print sticky top-0 z-20 border-b border-[#E2DFD7] bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5 px-4 py-3 sm:flex-nowrap sm:gap-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
              <Archive className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-base font-bold tracking-tight text-slate-900">
                  HandoverKit
                </h1>
                <span className="hidden rounded bg-[#EFECE6] px-1.5 py-0.5 text-[11px] font-medium text-slate-600 sm:inline-block">
                  gemini-3.5-flash-lite
                </span>
              </div>
              <p className="hidden text-xs text-slate-500 sm:block">
                전임자 업무 폴더 → 신임 담당자용 연간 인수인계 매뉴얼(.hwpx) · 마감 캘린더(.ics) 압축기
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {hasManual && (
              <div className="inline-flex shrink-0 rounded-lg border border-[#E2DFD7] bg-[#F6F5F1] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setActiveView('upload')}
                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1.5 font-medium transition-colors ${
                    !showingWorkspace
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FolderUp className="h-3.5 w-3.5 shrink-0" />
                  <span>업로드</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('workspace')}
                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1.5 font-medium transition-colors ${
                    showingWorkspace
                      ? 'bg-white text-blue-800 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <CalendarRange className="h-3.5 w-3.5 shrink-0" />
                  <span>대시보드</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setApiModalOpen(true)}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors sm:px-3 ${
                builder.apiKey
                  ? 'border-teal-200 bg-teal-50 text-teal-900 hover:bg-teal-100'
                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5 shrink-0" />
              <span>{builder.apiKey ? '키 연결됨' : 'API 키'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* 메인 콘텐츠 영역 */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {builder.statusBanner && (
          <div className="no-print mb-5 flex items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/80 px-4 py-3 text-xs font-medium text-blue-950">
            <span>{builder.statusBanner}</span>
            <button
              type="button"
              onClick={() => builder.setStatusBanner(null)}
              className="shrink-0 text-blue-700 hover:underline"
            >
              닫기
            </button>
          </div>
        )}

        {!showingWorkspace ? (
          <FolderUploadPanel
            dutyConfig={builder.dutyConfig}
            onChangeDutyConfig={builder.setDutyConfig}
            docs={builder.docs}
            skippedFiles={builder.skippedFiles}
            isIngesting={builder.isIngesting}
            fileStats={builder.fileStats}
            strategy={builder.strategy}
            progress={builder.progress}
            completedCheckpointCount={builder.completedDocIds.length}
            hasApiKey={Boolean(builder.apiKey)}
            onFilesSelected={builder.handleFilesSelected}
            onRemoveDoc={builder.removeDoc}
            onClearDocs={builder.clearDocs}
            onLoadSample={handleLoadSample}
            onStartCompression={handleStartCompression}
            onOpenApiKeyModal={() => setApiModalOpen(true)}
          />
        ) : (
          builder.manual && (
            <div className="space-y-5">
              {/* 매뉴얼 헤더 요약 */}
              <div className="rounded-xl border border-[#E2DFD7] bg-white p-5">
                <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
                  <div>
                    <h2 className="text-xl font-bold tracking-tight text-slate-900">
                      {builder.manual.overview.academicYear}{' '}
                      {builder.manual.overview.departmentName} 연간 인수인계 매뉴얼
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                      {builder.dutyConfig.schoolLevel} · 전임자 업무 폴더 {builder.docs.length}건 기반 압축
                      {builder.fileSearchStoreName ? ' · File Search Store 영구 색인 활성' : ''}
                    </p>
                  </div>
                  <div className="tabular-nums flex flex-wrap gap-4 text-xs text-slate-600">
                    <div>
                      <span className="text-slate-500">월별 업무 </span>
                      <strong className="font-semibold text-slate-900">
                        {builder.manual.monthlyTimeline.reduce((a, g) => a + g.tasks.length, 0)}건
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">예산 과목 </span>
                      <strong className="font-semibold text-slate-900">
                        {builder.manual.budgetMap.length}건
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">서식·기관 </span>
                      <strong className="font-semibold text-slate-900">
                        {builder.manual.templatesAndContacts.length}건
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">주의사항 </span>
                      <strong className="font-semibold text-slate-900">
                        {builder.manual.pitfallsAndLessons.length}건
                      </strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* 내보내기 액션 바 (.hwpx / .ics / CSV / 인쇄) */}
              <ExportActionBar
                manual={builder.manual}
                taskNotes={builder.taskNotes}
                completedTasks={builder.completedTasks}
                academicYear={builder.dutyConfig.academicYear}
                onResetSession={handleResetSession}
              />

              {/* 4-Tab 인수인계 워크스페이스 */}
              <div className="space-y-4">
                <div
                  role="tablist"
                  aria-label="인수인계 워크스페이스 탭"
                  className="no-print handover-tablist bg-white px-2 rounded-t-xl border border-b-0 border-[#E2DFD7]"
                >
                  {WORKSPACE_TABS.map((tab, idx) => {
                    const Icon = tab.icon;
                    const selected = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        ref={(el) => {
                          tabRefs.current[idx] = el;
                        }}
                        id={`tab-${tab.id}`}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        tabIndex={selected ? 0 : -1}
                        onClick={() => setActiveTab(tab.id)}
                        onKeyDown={(e) => handleTabKeyDown(e, idx)}
                        className="handover-tab inline-flex items-center gap-2 px-4 py-3.5 text-sm font-medium text-slate-600 hover:text-slate-900"
                      >
                        <Icon className="h-4 w-4" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* 탭 패널들 */}
                <div
                  role="tabpanel"
                  aria-labelledby={`tab-${activeTab}`}
                  tabIndex={0}
                >
                  {activeTab === 'timeline' && (
                    <MonthlyTimelineTab
                      manual={builder.manual}
                      taskNotes={builder.taskNotes}
                      completedTasks={builder.completedTasks}
                      onUpdateTaskNote={builder.updateTaskNote}
                      onToggleTaskCompleted={builder.toggleTaskCompleted}
                    />
                  )}
                  {activeTab === 'budget' && (
                    <BudgetAndFormsTab manual={builder.manual} />
                  )}
                  {activeTab === 'pitfalls' && (
                    <PitfallsGuideTab manual={builder.manual} />
                  )}
                  {activeTab === 'qa' && (
                    <FolderQaChatTab
                      departmentName={builder.manual.overview.departmentName}
                      messages={builder.qaMessages}
                      isLoading={builder.isQaLoading}
                      fileSearchStoreName={builder.fileSearchStoreName}
                      lastInteractionId={builder.lastQaInteractionId}
                      hasApiKey={Boolean(builder.apiKey)}
                      docCount={builder.docs.length}
                      onSendQuestion={builder.sendQaQuestion}
                      onOpenApiKeyModal={() => setApiModalOpen(true)}
                    />
                  )}
                </div>
              </div>
            </div>
          )
        )}
      </main>

      <ApiKeyDialog
        open={apiModalOpen}
        apiKey={builder.apiKey}
        fileSearchStoreName={builder.fileSearchStoreName}
        onSaveKey={builder.setApiKey}
        onDeleteStore={builder.deleteCurrentFileSearchStore}
        onClose={() => setApiModalOpen(false)}
      />
    </div>
  );
}
