import { useMemo, useState } from 'react';
import { Building2, FileText, Search, Wallet } from 'lucide-react';
import type { HandoverManual } from '../../types/handover';

interface BudgetAndFormsTabProps {
  manual: HandoverManual;
}

export function BudgetAndFormsTab({ manual }: BudgetAndFormsTabProps) {
  const [query, setQuery] = useState('');
  const normalizedQuery = query.trim().toLowerCase();

  const filteredBudgets = useMemo(() => {
    if (!normalizedQuery) return manual.budgetMap;
    return manual.budgetMap.filter(
      (b) =>
        b.budgetCategory.toLowerCase().includes(normalizedQuery) ||
        b.itemSummary.toLowerCase().includes(normalizedQuery) ||
        b.edufineNote.toLowerCase().includes(normalizedQuery) ||
        b.sourceFile.toLowerCase().includes(normalizedQuery),
    );
  }, [manual.budgetMap, normalizedQuery]);

  const filteredForms = useMemo(() => {
    if (!normalizedQuery) return manual.templatesAndContacts;
    return manual.templatesAndContacts.filter(
      (f) =>
        f.formName.toLowerCase().includes(normalizedQuery) ||
        f.whenUsed.toLowerCase().includes(normalizedQuery) ||
        f.relatedOrgOrVendor.toLowerCase().includes(normalizedQuery) ||
        f.cautionNote.toLowerCase().includes(normalizedQuery) ||
        f.sourceFile.toLowerCase().includes(normalizedQuery),
    );
  }, [manual.templatesAndContacts, normalizedQuery]);

  return (
    <div className="space-y-6">
      {/* 검색 필터 바 */}
      <div className="no-print flex items-center gap-2 rounded-xl border border-[#E2DFD7] bg-white px-3.5 py-2.5">
        <Search className="h-4 w-4 text-slate-400" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="세부사업명, 품목, 서식명, 유관기관 또는 원본 파일명으로 검색..."
          aria-label="예산 및 서식 검색"
          className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />
      </div>

      {/* 1. 에듀파인 예산 집행 참고표 */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-blue-700" />
            <h3 className="text-sm font-semibold text-slate-900">
              에듀파인 세부사업별 예산 집행 맵 ({filteredBudgets.length}건)
            </h3>
          </div>
          <span className="text-xs text-slate-500">학사연도 집행 시기순</span>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-labelledby="budget-table-caption"
          className="table-wrapper"
        >
          <table className="handover-table">
            <caption id="budget-table-caption" className="sr-only">
              전년도 에듀파인 세부사업 및 품의 참고표
            </caption>
            <thead>
              <tr>
                <th scope="col">집행 월</th>
                <th scope="col">에듀파인 세부사업 / 과목</th>
                <th scope="col">품목 및 산출기초 요약</th>
                <th scope="col">전년도 집행액</th>
                <th scope="col">품의·계약 유의사항</th>
                <th scope="col">근거 파일</th>
              </tr>
            </thead>
            <tbody>
              {filteredBudgets.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-slate-500">
                    조건에 일치하는 예산 항목이 없습니다.
                  </td>
                </tr>
              ) : (
                filteredBudgets.map((item, idx) => (
                  <tr key={`${item.budgetCategory}-${idx}`} className="hover:bg-[#FAF9F6]">
                    <th scope="row" className="tabular-nums font-semibold text-slate-900">
                      {item.timingMonth}월
                    </th>
                    <td data-label="세부사업" className="font-medium text-blue-900">
                      {item.budgetCategory}
                    </td>
                    <td data-label="품목 요약" className="text-slate-700">
                      {item.itemSummary}
                    </td>
                    <td
                      data-label="전년도 금액"
                      className="tabular-nums whitespace-nowrap font-semibold text-slate-900"
                    >
                      {item.prevYearAmount}
                    </td>
                    <td data-label="품의 유의점" className="text-slate-600">
                      {item.edufineNote || '-'}
                    </td>
                    <td data-label="근거 파일" className="text-xs text-slate-500">
                      {item.sourceFile ? (
                        <span className="inline-flex items-center gap-1 rounded bg-[#F4F2EC] px-2 py-0.5 text-slate-700">
                          <FileText className="h-3 w-3 shrink-0 text-slate-400" />
                          {item.sourceFile}
                        </span>
                      ) : (
                        '-'
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. 자주 쓰는 서식 & 유관기관 절차 */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-teal-700" />
            <h3 className="text-sm font-semibold text-slate-900">
              필수 서식 및 유관기관 협업 절차 ({filteredForms.length}건)
            </h3>
          </div>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-labelledby="forms-table-caption"
          className="table-wrapper"
        >
          <table className="handover-table">
            <caption id="forms-table-caption" className="sr-only">
              자주 사용하는 행정 서식 및 유관기관 연락·협업 절차
            </caption>
            <thead>
              <tr>
                <th scope="col">서식 / 공문명</th>
                <th scope="col">사용 시점</th>
                <th scope="col">제출처 / 유관기관</th>
                <th scope="col">작성·결재 주의사항</th>
                <th scope="col">참고 파일</th>
              </tr>
            </thead>
            <tbody>
              {filteredForms.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-sm text-slate-500">
                    조건에 일치하는 서식·기관 항목이 없습니다.
                  </td>
                </tr>
              ) : (
                filteredForms.map((form, idx) => (
                  <tr key={`${form.formName}-${idx}`} className="hover:bg-[#FAF9F6]">
                    <th scope="row" className="font-semibold text-slate-900">
                      {form.formName}
                    </th>
                    <td data-label="사용 시점" className="whitespace-nowrap text-slate-700">
                      {form.whenUsed}
                    </td>
                    <td data-label="유관기관" className="text-slate-700">
                      {form.relatedOrgOrVendor}
                    </td>
                    <td data-label="주의사항" className="text-slate-600">
                      {form.cautionNote || '-'}
                    </td>
                    <td data-label="참고 파일" className="text-xs text-slate-500">
                      {form.sourceFile ? (
                        <span className="inline-flex items-center gap-1 rounded bg-[#F4F2EC] px-2 py-0.5 text-slate-700">
                          <FileText className="h-3 w-3 shrink-0 text-slate-400" />
                          {form.sourceFile}
                        </span>
                      ) : (
                        '-'
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
