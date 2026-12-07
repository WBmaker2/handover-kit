import { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  FileText,
  NotebookPen,
  Square,
} from 'lucide-react';
import type { HandoverManual, SemesterPeriod } from '../../types/handover';

interface MonthlyTimelineTabProps {
  manual: HandoverManual;
  taskNotes: Record<string, string>;
  completedTasks: Record<string, boolean>;
  onUpdateTaskNote: (taskKey: string, note: string) => void;
  onToggleTaskCompleted: (taskKey: string) => void;
}

type FilterOption = 'all' | SemesterPeriod;

const PERIOD_FILTERS: Array<{ id: FilterOption; label: string; months: number[] }> = [
  { id: 'all', label: '전체 (3월~익년 2월)', months: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2] },
  { id: 'spring', label: '1학기 (3~6월)', months: [3, 4, 5, 6] },
  { id: 'summer', label: '여름방학 (7~8월)', months: [7, 8] },
  { id: 'fall', label: '2학기 (9~12월)', months: [9, 10, 11, 12] },
  { id: 'winter', label: '겨울방학·결산 (1~2월)', months: [1, 2] },
];

function priorityStyle(priority: 'high' | 'medium' | 'low'): {
  label: string;
  className: string;
} {
  if (priority === 'high') {
    return {
      label: '필수',
      className: 'bg-rose-50 text-rose-800 border-rose-200',
    };
  }
  if (priority === 'medium') {
    return {
      label: '권장',
      className: 'bg-amber-50 text-amber-900 border-amber-200',
    };
  }
  return {
    label: '참고',
    className: 'bg-slate-100 text-slate-700 border-slate-200',
  };
}

export function MonthlyTimelineTab({
  manual,
  taskNotes,
  completedTasks,
  onUpdateTaskNote,
  onToggleTaskCompleted,
}: MonthlyTimelineTabProps) {
  const [periodFilter, setPeriodFilter] = useState<FilterOption>('all');
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});

  const activeMonths = useMemo(
    () => PERIOD_FILTERS.find((f) => f.id === periodFilter)?.months ?? [],
    [periodFilter],
  );

  const filteredGroups = useMemo(
    () => manual.monthlyTimeline.filter((g) => activeMonths.includes(g.month)),
    [manual.monthlyTimeline, activeMonths],
  );

  const totalTasksCount = useMemo(
    () => manual.monthlyTimeline.reduce((acc, g) => acc + g.tasks.length, 0),
    [manual.monthlyTimeline],
  );

  const completedCount = useMemo(() => {
    let count = 0;
    for (const g of manual.monthlyTimeline) {
      for (const t of g.tasks) {
        if (completedTasks[`${g.month}:${t.title}`]) count += 1;
      }
    }
    return count;
  }, [manual.monthlyTimeline, completedTasks]);

  const toggleExpand = (key: string) => {
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="space-y-5">
      {/* 학기별 필터 + 진행 현황 */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#E2DFD7] bg-white p-4 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="학기별 기간 필터">
          {PERIOD_FILTERS.map((f) => {
            const active = periodFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={active}
                onClick={() => setPeriodFilter(f.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-[#F4F2EC] text-slate-700 hover:bg-[#E7E4DC]'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <div className="tabular-nums flex items-center gap-2 text-xs text-slate-600">
          <span>연간 체크리스트 진행:</span>
          <strong className="font-semibold text-slate-900">
            {completedCount} / {totalTasksCount}건 완료
          </strong>
        </div>
      </div>

      {/* 월별 타임라인 본문 */}
      {filteredGroups.length === 0 ? (
        <div className="rounded-xl border border-[#E2DFD7] bg-white p-8 text-center text-sm text-slate-500">
          선택한 기간에 해당하는 업무 일정이 없습니다. 다른 학기 필터를 선택해 보세요.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredGroups.map((group) => (
            <div
              key={group.month}
              className="overflow-hidden rounded-xl border border-[#E2DFD7] bg-white"
            >
              <div className="flex items-center justify-between border-b border-[#EFECE6] bg-[#FAF9F6] px-4 py-2.5">
                <div className="flex items-center gap-2.5">
                  <span className="tabular-nums inline-flex h-7 min-w-[3.2rem] items-center justify-center rounded-md bg-slate-900 px-2 text-xs font-bold text-white">
                    {group.month}월
                  </span>
                  <span className="text-xs font-medium text-slate-600">
                    {group.month <= 2 ? '익년 학기 마무리·인계' : `${group.month}월 추진 업무`}
                  </span>
                </div>
                <span className="tabular-nums text-xs font-medium text-slate-500">
                  {group.tasks.length}건
                </span>
              </div>

              <div className="divide-y divide-[#F1EFE9]">
                {group.tasks.map((task, idx) => {
                  const taskKey = `${group.month}:${task.title}`;
                  const isDone = Boolean(completedTasks[taskKey]);
                  const isExpanded = expandedKeys[taskKey] ?? idx === 0;
                  const pStyle = priorityStyle(task.priority);
                  const noteValue = taskNotes[taskKey] ?? '';

                  return (
                    <div key={taskKey} className="p-4">
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          onClick={() => onToggleTaskCompleted(taskKey)}
                          aria-label={`${task.title} 완료 여부 전환`}
                          className="mt-0.5 text-slate-400 transition-colors hover:text-blue-700"
                        >
                          {isDone ? (
                            <CheckSquare className="h-5 w-5 text-teal-700" />
                          ) : (
                            <Square className="h-5 w-5" />
                          )}
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => toggleExpand(taskKey)}
                              aria-expanded={isExpanded}
                              className="flex flex-1 items-center gap-2 text-left"
                            >
                              <span
                                className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${pStyle.className}`}
                              >
                                {pStyle.label}
                              </span>
                              <span
                                className={`text-sm font-semibold ${
                                  isDone ? 'text-slate-400 line-through' : 'text-slate-900'
                                }`}
                              >
                                {task.title}
                              </span>
                            </button>

                            <div className="flex items-center gap-2">
                              <span className="tabular-nums inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-800">
                                <CalendarClock className="h-3.5 w-3.5" />
                                D-{task.prepLeadDays} 준비
                              </span>
                              <span className="text-xs font-medium text-slate-600">
                                {task.deadlineHint}
                              </span>
                              <button
                                type="button"
                                onClick={() => toggleExpand(taskKey)}
                                aria-label="세부 절차 펼치기/접기"
                                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                              >
                                {isExpanded ? (
                                  <ChevronUp className="h-4 w-4" />
                                ) : (
                                  <ChevronDown className="h-4 w-4" />
                                )}
                              </button>
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="mt-3 space-y-3 border-t border-[#F1EFE9] pt-3">
                              {task.procedureSteps.length > 0 && (
                                <div>
                                  <h4 className="text-xs font-semibold text-slate-700">
                                    단계별 추진 절차
                                  </h4>
                                  <ol className="mt-1.5 space-y-1 text-sm text-slate-700">
                                    {task.procedureSteps.map((step, sIdx) => (
                                      <li key={sIdx} className="flex items-start gap-2">
                                        <span className="tabular-nums mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#EFECE6] text-[10px] font-bold text-slate-700">
                                          {sIdx + 1}
                                        </span>
                                        <span className="leading-relaxed">{step}</span>
                                      </li>
                                    ))}
                                  </ol>
                                </div>
                              )}

                              {task.sourceFiles.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-xs font-medium text-slate-500">
                                    근거 파일:
                                  </span>
                                  {task.sourceFiles.map((file) => (
                                    <span
                                      key={file}
                                      className="inline-flex items-center gap-1 rounded bg-[#F4F2EC] px-2 py-0.5 text-xs text-slate-700"
                                    >
                                      <FileText className="h-3 w-3 text-slate-500" />
                                      {file}
                                    </span>
                                  ))}
                                </div>
                              )}

                              {/* 인라인 인수인계 메모 */}
                              <div className="no-print">
                                <label
                                  htmlFor={`note-${taskKey}`}
                                  className="mb-1 inline-flex items-center gap-1 text-xs font-medium text-slate-600"
                                >
                                  <NotebookPen className="h-3.5 w-3.5 text-slate-400" />
                                  담당자 메모 (로컬 자동 저장 · .hwpx/CSV에 반영)
                                </label>
                                <input
                                  id={`note-${taskKey}`}
                                  type="text"
                                  value={noteValue}
                                  onChange={(e) => onUpdateTaskNote(taskKey, e.target.value)}
                                  placeholder="예: 올해는 4월 18일(금)로 일정 당겨서 기안 예정"
                                  className="w-full rounded-lg border border-[#E2DFD7] bg-[#FAF9F6] px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
