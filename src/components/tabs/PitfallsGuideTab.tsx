import { AlertTriangle, CheckCircle2, Compass, FileText, Users } from 'lucide-react';
import type { HandoverManual } from '../../types/handover';

interface PitfallsGuideTabProps {
  manual: HandoverManual;
}

export function PitfallsGuideTab({ manual }: PitfallsGuideTabProps) {
  return (
    <div className="space-y-6">
      {/* 신임 담당자 생존 가이드 TOP 3 */}
      <section className="rounded-xl border border-blue-200 bg-blue-50/70 p-5">
        <div className="flex items-center gap-2 text-blue-950">
          <Compass className="h-5 w-5 text-blue-700" />
          <h3 className="text-base font-semibold">
            신임 담당자 3월 생존 가이드 TOP 3
          </h3>
        </div>
        <ol className="mt-3.5 space-y-2.5">
          {manual.overview.top3SurvivalTips.map((tip, idx) => (
            <li
              key={idx}
              className="flex items-start gap-3 rounded-lg border border-blue-200/80 bg-white p-3.5 text-sm leading-relaxed text-slate-800"
            >
              <span className="tabular-nums flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-700 text-xs font-bold text-white">
                {idx + 1}
              </span>
              <span>{tip}</span>
            </li>
          ))}
        </ol>

        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-blue-200/80 pt-4 md:grid-cols-2">
          <div>
            <h4 className="text-xs font-semibold text-blue-950">연간 핵심 직무 영역</h4>
            <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-slate-700">
              {manual.overview.coreResponsibilities.map((r, i) => (
                <li key={i}>• {r}</li>
              ))}
            </ul>
          </div>
          <div>
            <h4 className="inline-flex items-center gap-1 text-xs font-semibold text-blue-950">
              <Users className="h-3.5 w-3.5 text-blue-700" />
              주요 협업 부서 및 이해관계자
            </h4>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {manual.overview.keyStakeholders.map((s, i) => (
                <span
                  key={i}
                  className="rounded-md border border-blue-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                >
                  {s}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 전년도 시행착오 & 필수 주의사항 */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-700" />
            <h3 className="text-sm font-semibold text-slate-900">
              전년도 시행착오 및 심의·결재·계약 유의사항 ({manual.pitfallsAndLessons.length}건)
            </h3>
          </div>
        </div>

        {manual.pitfallsAndLessons.length === 0 ? (
          <div className="rounded-xl border border-[#E2DFD7] bg-white p-8 text-center text-sm text-slate-500">
            추출된 시행착오 주의사항이 없습니다.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {manual.pitfallsAndLessons.map((item, idx) => (
              <article
                key={`${item.topic}-${idx}`}
                className="flex flex-col justify-between rounded-xl border border-[#E2DFD7] bg-white p-5"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-sm font-semibold leading-snug text-slate-900">
                      {item.topic}
                    </h4>
                  </div>

                  <div className="rounded-lg bg-amber-50/80 p-3 text-xs leading-relaxed text-amber-950">
                    <div className="font-semibold text-amber-900">전년도 리스크 / 주의 요인</div>
                    <p className="mt-1">{item.whatWentWrongOrCareful}</p>
                  </div>

                  <div className="rounded-lg bg-teal-50/70 p-3 text-xs leading-relaxed text-teal-950">
                    <div className="inline-flex items-center gap-1 font-semibold text-teal-900">
                      <CheckCircle2 className="h-3.5 w-3.5 text-teal-700" />
                      권장 예방 및 대응 조치
                    </div>
                    <p className="mt-1">{item.recommendedAction}</p>
                  </div>
                </div>

                {item.sourceFile && (
                  <div className="mt-3.5 border-t border-[#F1EFE9] pt-2.5">
                    <span className="inline-flex items-center gap-1 rounded bg-[#F4F2EC] px-2 py-0.5 text-xs text-slate-700">
                      <FileText className="h-3 w-3 text-slate-400" />
                      근거: {item.sourceFile}
                    </span>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
