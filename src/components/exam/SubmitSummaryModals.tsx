// ============================================================
// Two-Step Exam Submission Modals
// Step 1: EXAM SUMMARY (KPI tiles + Section-wise Breakdown table)
// Step 2: Confirm Submission ("Are you sure?")
// ============================================================

import React from 'react';
import { PaperMetadata, QuestionState } from '../../types';
import { PaletteShapeIcon } from './PaletteIcons';

interface ExamSummaryModalProps {
  paper: PaperMetadata;
  questions: QuestionState[];
  onClose: () => void;
  onProceedToConfirm: () => void;
}

function countStatuses(qs: QuestionState[]) {
  return {
    total: qs.length,
    answered: qs.filter((q) => q.status === 'ANSWERED').length,
    notAnswered: qs.filter((q) => q.status === 'NOT_ANSWERED').length,
    notVisited: qs.filter((q) => q.status === 'NOT_VISITED').length,
    marked: qs.filter((q) => q.status === 'MARKED_FOR_REVIEW').length,
    answeredMarked: qs.filter(
      (q) => q.status === 'ANSWERED_AND_MARKED_FOR_REVIEW'
    ).length,
  };
}

export function ExamSummaryModal({
  paper,
  questions,
  onClose,
  onProceedToConfirm,
}: ExamSummaryModalProps) {
  const overall = countStatuses(questions);

  const sectionRows = paper.subjects.flatMap((sub) =>
    sub.sections.map((sec) => {
      const secQs = questions.filter(
        (q) =>
          q.qNum >= sec.questionRange.start && q.qNum <= sec.questionRange.end
      );
      return {
        label:
          paper.subjects.length > 1 &&
          !sec.sectionName.toLowerCase().includes(sub.name.toLowerCase())
            ? `${sub.name.charAt(0) + sub.name.slice(1).toLowerCase()} ${sec.sectionName}`
            : sec.sectionName,
        counts: countStatuses(secQs),
      };
    })
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] bg-[#F8FAFC] text-slate-800 rounded-xl overflow-hidden shadow-2xl border border-slate-300 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Blue Top Modal Header matching Screenshot */}
        <div className="bg-[#2D70B6] text-white px-5 py-3 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
              <rect x="9" y="3" width="6" height="4" rx="1" />
              <path d="M9 12h6M9 16h4" />
            </svg>
            <span className="font-extrabold text-sm sm:text-base tracking-wide uppercase">
              Exam Summary
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white/80 hover:text-white text-xl leading-none px-1.5"
            aria-label="Close Exam Summary"
          >
            ✕
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* 6 KPI Metric Cards (3 x 2 Grid) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm px-4 py-3.5 flex items-center gap-4">
              <span className="text-2xl font-black text-slate-700 w-9 text-center">
                #
              </span>
              <div>
                <div className="text-xl font-extrabold text-slate-900 leading-tight">
                  {overall.total}
                </div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Total Questions
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm px-4 py-3.5 flex items-center gap-4">
              <PaletteShapeIcon status="ANSWERED" size="md" />
              <div>
                <div className="text-xl font-extrabold text-[#3D9121] leading-tight">
                  {overall.answered}
                </div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Answered
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm px-4 py-3.5 flex items-center gap-4">
              <PaletteShapeIcon status="NOT_ANSWERED" size="md" />
              <div>
                <div className="text-xl font-extrabold text-[#D84315] leading-tight">
                  {overall.notAnswered}
                </div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Not Answered
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm px-4 py-3.5 flex items-center gap-4">
              <PaletteShapeIcon status="NOT_VISITED" size="md" />
              <div>
                <div className="text-xl font-extrabold text-slate-700 leading-tight">
                  {overall.notVisited}
                </div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Not Visited
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm px-4 py-3.5 flex items-center gap-4">
              <PaletteShapeIcon status="MARKED_FOR_REVIEW" size="md" />
              <div>
                <div className="text-xl font-extrabold text-[#5E35B1] leading-tight">
                  {overall.marked}
                </div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Marked
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm px-4 py-3.5 flex items-center gap-4">
              <PaletteShapeIcon status="ANSWERED_AND_MARKED_FOR_REVIEW" size="md" />
              <div>
                <div className="text-xl font-extrabold text-[#5E35B1] leading-tight">
                  {overall.answeredMarked}
                </div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Ans &amp; Marked
                </div>
              </div>
            </div>
          </div>

          {/* Section-Wise Breakdown Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3 bg-[#F1F5F9] border-b border-slate-200 font-bold text-sm text-slate-800">
              Section-wise Breakdown
            </div>
            <div className="max-h-56 overflow-y-auto overflow-x-auto">
              <table className="w-full text-xs sm:text-sm">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="text-left px-5 py-2.5 font-bold">Section</th>
                    <th className="text-center px-3 py-2.5 font-bold text-[#3D9121]">Answered</th>
                    <th className="text-center px-3 py-2.5 font-bold text-[#D84315]">Not Ans</th>
                    <th className="text-center px-3 py-2.5 font-bold text-slate-600">Not Visited</th>
                    <th className="text-center px-3 py-2.5 font-bold text-[#5E35B1]">Marked</th>
                    <th className="text-center px-3 py-2.5 font-bold text-[#5E35B1]">Ans &amp; Marked</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sectionRows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-semibold text-slate-800">
                        {row.label}
                      </td>
                      <td className="px-3 py-3 text-center font-bold text-[#3D9121]">
                        {row.counts.answered}
                      </td>
                      <td className="px-3 py-3 text-center font-bold text-[#D84315]">
                        {row.counts.notAnswered}
                      </td>
                      <td className="px-3 py-3 text-center font-bold text-slate-700">
                        {row.counts.notVisited}
                      </td>
                      <td className="px-3 py-3 text-center font-bold text-[#5E35B1]">
                        {row.counts.marked}
                      </td>
                      <td className="px-3 py-3 text-center font-bold text-[#5E35B1]">
                        {row.counts.answeredMarked}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Bottom Ready to Submit Prompt Card */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm px-5 py-5 text-center space-y-3">
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
              Ready to Submit?
            </h3>
            <p className="text-xs sm:text-sm text-slate-500">
              Review your section-wise statistics above. Once submitted, you cannot alter your answers.
            </p>
            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs sm:text-sm transition-colors shadow-sm"
              >
                No, Return to Test
              </button>
              <button
                type="button"
                onClick={onProceedToConfirm}
                className="px-6 py-2.5 rounded-lg bg-[#389E3C] hover:bg-[#2E8531] text-white font-bold text-xs sm:text-sm transition-colors shadow-sm"
              >
                Yes, Final Submit
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface ConfirmSubmitModalProps {
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmSubmitModal({
  onCancel,
  onConfirm,
}: ConfirmSubmitModalProps) {
  return (
    <div
      className="fixed inset-0 z-[60] bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-sm bg-white text-slate-800 rounded-2xl p-6 shadow-2xl border border-slate-200 text-center space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
          <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v5M12 16.5v.5" strokeLinecap="round" />
          </svg>
        </div>

        <div className="space-y-1.5">
          <h3 className="text-lg font-extrabold text-slate-900">Are you sure?</h3>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            You are about to submit your assessment.{' '}
            <strong className="text-slate-900">
              You cannot change your answers after this point.
            </strong>
          </p>
        </div>

        <div className="flex items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="px-5 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs sm:text-sm transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-5 py-2.5 rounded-lg bg-[#D32F2F] hover:bg-[#B71C1C] text-white font-bold text-xs sm:text-sm transition-colors shadow-sm"
          >
            Confirm Submission
          </button>
        </div>
      </div>
    </div>
  );
}
