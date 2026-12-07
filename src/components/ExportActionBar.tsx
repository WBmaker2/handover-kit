import { useState } from 'react';
import {
  CalendarPlus,
  Download,
  FileDown,
  FileSpreadsheet,
  Printer,
  RotateCcw,
} from 'lucide-react';
import {
  buildChecklistCsvBlob,
  createCsvFileName,
} from '../services/export/csvExporter';
import {
  buildHandoverHwpxBlob,
  createHwpxFileName,
} from '../services/export/handoverHwpxBuilder';
import {
  buildHandoverIcsBlob,
  createIcsFileName,
} from '../services/export/icsCalendarBuilder';
import type { HandoverManual } from '../types/handover';

interface ExportActionBarProps {
  manual: HandoverManual;
  taskNotes: Record<string, string>;
  completedTasks: Record<string, boolean>;
  academicYear: number;
  onResetSession: () => void;
}

function triggerDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ExportActionBar({
  manual,
  taskNotes,
  completedTasks,
  academicYear,
  onResetSession,
}: ExportActionBarProps) {
  const [isExportingHwpx, setIsExportingHwpx] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleDownloadHwpx = async () => {
    setIsExportingHwpx(true);
    setFeedback(null);
    try {
      const blob = await buildHandoverHwpxBlob(manual, { taskNotes });
      const fileName = createHwpxFileName(manual);
      triggerDownload(blob, fileName);
      setFeedback(`한글 인수인계서(${fileName})를 내려받았습니다.`);
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : '.hwpx 생성 중 오류가 발생했습니다.',
      );
    } finally {
      setIsExportingHwpx(false);
    }
  };

  const handleDownloadIcs = () => {
    const blob = buildHandoverIcsBlob(manual, {
      baseAcademicYear: academicYear,
      includePrepStartEvents: true,
    });
    const fileName = createIcsFileName(manual);
    triggerDownload(blob, fileName);
    setFeedback(`업무 마감 캘린더(${fileName})를 내려받았습니다. 구글·애플·아웃룩 캘린더에서 바로 가져오세요.`);
  };

  const handleDownloadCsv = () => {
    const blob = buildChecklistCsvBlob(manual, completedTasks, taskNotes);
    const fileName = createCsvFileName(manual);
    triggerDownload(blob, fileName);
    setFeedback(`연간 체크리스트(${fileName})를 내려받았습니다.`);
  };

  return (
    <div className="no-print rounded-xl border border-[#E2DFD7] bg-white p-4">
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div>
          <div className="flex items-center gap-2">
            <Download className="h-4 w-4 text-blue-700" />
            <h3 className="text-sm font-semibold text-slate-900">
              인수인계 산출물 내보내기
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            인라인 메모와 완료 체크 상태가 한글(.hwpx) 매뉴얼과 CSV 체크리스트에 함께 반영됩니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isExportingHwpx}
            onClick={handleDownloadHwpx}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50"
          >
            <FileDown className="h-3.5 w-3.5" />
            {isExportingHwpx ? 'HWPX 생성 중...' : '연간 매뉴얼 .hwpx'}
          </button>

          <button
            type="button"
            onClick={handleDownloadIcs}
            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-900 transition-colors hover:bg-teal-100"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            월별 마감 캘린더 .ics
          </button>

          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            체크리스트 CSV
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" />
            인쇄
          </button>

          <button
            type="button"
            onClick={onResetSession}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            초기화
          </button>
        </div>
      </div>

      {feedback && (
        <p className="mt-2.5 rounded-lg bg-[#F8F7F4] px-3 py-2 text-xs font-medium text-slate-700">
          {feedback}
        </p>
      )}
    </div>
  );
}
