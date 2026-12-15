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
  modernDark?: boolean;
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
  modernDark = false,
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
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-4xl max-h-[92vh] rounded-2xl overflow-hidden shadow-2xl border flex flex-col ${
          modernDark
            ? 'bg-[#19202B] text-[#EDF1F5] border-[#3E4E62]'
            : 'bg-[#F8FAFC] text-slate-800 border-slate-300'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div
          className={`px-5 py-3.5 flex items-center justify-between flex-shrink-0 border-b ${
            modernDark
              ? 'bg-[#222B38] text-[#EDF1F5] border-[#3E4E62]'
              : 'bg-[#2D70B6] text-white border-transparent'
          }`}
        >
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
            <div className={`rounded-xl border shadow-sm px-4 py-3.5 flex items-center gap-4 ${modernDark ? 'bg-[#222B38] border-[#3E4E62]' : 'bg-white border-slate-200'}`}>
              <span className={`text-2xl font-black w-9 text-center ${modernDark ? 'text-[#E8CCB0]' : 'text-slate-700'}`}>
                #
              </span>
              <div>
                <div className={`text-xl font-extrabold leading-tight ${modernDark ? 'text-[#EDF1F5]' : 'text-slate-900'}`}>
                  {overall.total}
                </div>
                <div className={`text-[11px] font-bold uppercase tracking-wider ${modernDark ? 'text-[#9AA8AA]' : 'text-slate-500'}`}>
                  Total Questions
                </div>
              </div>
            </div>

            <div className={`rounded-xl border shadow-sm px-4 py-3.5 flex items-center gap-4 ${modernDark ? 'bg-[#222B38] border-[#3E4E62]' : 'bg-white border-slate-200'}`}>
              <PaletteShapeIcon status="ANSWERED" size="md" isDark={modernDark} />
              <div>
                <div className={`text-xl font-extrabold leading-tight ${modernDark ? 'text-emerald-400' : 'text-[#3D9121]'}`}>
                  {overall.answered}
                </div>
                <div className={`text-[11px] font-bold uppercase tracking-wider ${modernDark ? 'text-[#9AA8AA]' : 'text-slate-500'}`}>
                  Answered
                </div>
              </div>
            </div>

            <div className={`rounded-xl border shadow-sm px-4 py-3.5 flex items-center gap-4 ${modernDark ? 'bg-[#222B38] border-[#3E4E62]' : 'bg-white border-slate-200'}`}>
              <PaletteShapeIcon status="NOT_ANSWERED" size="md" isDark={modernDark} />
              <div>
                <div className={`text-xl font-extrabold leading-tight ${modernDark ? 'text-rose-400' : 'text-[#D84315]'}`}>
                  {overall.notAnswered}
                </div>
                <div className={`text-[11px] font-bold uppercase tracking-wider ${modernDark ? 'text-[#9AA8AA]' : 'text-slate-500'}`}>
                  Not Answered
                </div>
              </div>
            </div>

            <div className={`rounded-xl border shadow-sm px-4 py-3.5 flex items-center gap-4 ${modernDark ? 'bg-[#222B38] border-[#3E4E62]' : 'bg-white border-slate-200'}`}>
              <PaletteShapeIcon status="NOT_VISITED" size="md" isDark={modernDark} />
              <div>
                <div className={`text-xl font-extrabold leading-tight ${modernDark ? 'text-[#9AA8AA]' : 'text-slate-700'}`}>
                  {overall.notVisited}
                </div>
                <div className={`text-[11px] font-bold uppercase tracking-wider ${modernDark ? 'text-[#9AA8AA]' : 'text-slate-500'}`}>
                  Not Visited
                </div>
              </div>
            </div>

            <div className={`rounded-xl border shadow-sm px-4 py-3.5 flex items-center gap-4 ${modernDark ? 'bg-[#222B38] border-[#3E4E62]' : 'bg-white border-slate-200'}`}>
              <PaletteShapeIcon status="MARKED_FOR_REVIEW" size="md" isDark={modernDark} />
              <div>
                <div className={`text-xl font-extrabold leading-tight ${modernDark ? 'text-[#D2AA85]' : 'text-[#5E35B1]'}`}>
                  {overall.marked}
                </div>
                <div className={`text-[11px] font-bold uppercase tracking-wider ${modernDark ? 'text-[#9AA8AA]' : 'text-slate-500'}`}>
                  Marked
                </div>
              </div>
            </div>

            <div className={`rounded-xl border shadow-sm px-4 py-3.5 flex items-center gap-4 ${modernDark ? 'bg-[#222B38] border-[#3E4E62]' : 'bg-white border-slate-200'}`}>
              <PaletteShapeIcon status="ANSWERED_AND_MARKED_FOR_REVIEW" size="md" isDark={modernDark} />
              <div>
                <div className={`text-xl font-extrabold leading-tight ${modernDark ? 'text-[#E8CCB0]' : 'text-[#5E35B1]'}`}>
                  {overall.answeredMarked}
                </div>
                <div className={`text-[11px] font-bold uppercase tracking-wider ${modernDark ? 'text-[#9AA8AA]' : 'text-slate-500'}`}>
                  Ans &amp; Marked
                </div>
              </div>
            </div>
          </div>

          {/* Section-Wise Breakdown Table */}
          <div className={`rounded-xl border shadow-sm overflow-hidden ${modernDark ? 'bg-[#222B38] border-[#3E4E62]' : 'bg-white border-slate-200'}`}>
            <div className={`px-5 py-3 border-b font-bold text-sm ${modernDark ? 'bg-[#1D2430] border-[#3E4E62] text-[#EDF1F5]' : 'bg-[#F1F5F9] border-slate-200 text-slate-800'}`}>
              Section-wise Breakdown
            </div>
            <div className="max-h-56 overflow-y-auto overflow-x-auto">
              <table className="w-full text-xs sm:text-sm">
                <thead className={`sticky top-0 border-b text-[11px] uppercase tracking-wider ${modernDark ? 'bg-[#19202B] border-[#3E4E62] text-[#9AA8AA]' : 'bg-slate-50 border-slate-200 text-slate-500'}`}>
                  <tr>
                    <th className="text-left px-5 py-2.5 font-bold">Section</th>
                    <th className={`text-center px-3 py-2.5 font-bold ${modernDark ? 'text-emerald-400' : 'text-[#3D9121]'}`}>Answered</th>
                    <th className={`text-center px-3 py-2.5 font-bold ${modernDark ? 'text-rose-400' : 'text-[#D84315]'}`}>Not Ans</th>
                    <th className={`text-center px-3 py-2.5 font-bold ${modernDark ? 'text-[#9AA8AA]' : 'text-slate-600'}`}>Not Visited</th>
                    <th className={`text-center px-3 py-2.5 font-bold ${modernDark ? 'text-[#D2AA85]' : 'text-[#5E35B1]'}`}>Marked</th>
                    <th className={`text-center px-3 py-2.5 font-bold ${modernDark ? 'text-[#E8CCB0]' : 'text-[#5E35B1]'}`}>Ans &amp; Marked</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${modernDark ? 'divide-[#3E4E62]/50' : 'divide-slate-100'}`}>
                  {sectionRows.map((row, idx) => (
                    <tr key={idx} className={modernDark ? 'hover:bg-[#2A3544]/60' : 'hover:bg-slate-50'}>
                      <td className={`px-5 py-3 font-semibold ${modernDark ? 'text-[#EDF1F5]' : 'text-slate-800'}`}>
                        {row.label}
                      </td>
                      <td className={`px-3 py-3 text-center font-bold ${modernDark ? 'text-emerald-400' : 'text-[#3D9121]'}`}>
                        {row.counts.answered}
                      </td>
                      <td className={`px-3 py-3 text-center font-bold ${modernDark ? 'text-rose-400' : 'text-[#D84315]'}`}>
                        {row.counts.notAnswered}
                      </td>
                      <td className={`px-3 py-3 text-center font-bold ${modernDark ? 'text-[#9AA8AA]' : 'text-slate-700'}`}>
                        {row.counts.notVisited}
                      </td>
                      <td className={`px-3 py-3 text-center font-bold ${modernDark ? 'text-[#D2AA85]' : 'text-[#5E35B1]'}`}>
                        {row.counts.marked}
                      </td>
                      <td className={`px-3 py-3 text-center font-bold ${modernDark ? 'text-[#E8CCB0]' : 'text-[#5E35B1]'}`}>
                        {row.counts.answeredMarked}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Bottom Ready to Submit Prompt Card */}
          <div className={`rounded-xl border shadow-sm px-5 py-5 text-center space-y-3 ${modernDark ? 'bg-[#222B38] border-[#3E4E62]' : 'bg-white border-slate-200'}`}>
            <h3 className={`text-base sm:text-lg font-extrabold ${modernDark ? 'text-[#EDF1F5]' : 'text-slate-900'}`}>
              Ready to Submit?
            </h3>
            <p className={`text-xs sm:text-sm ${modernDark ? 'text-[#9AA8AA]' : 'text-slate-500'}`}>
              Review your section-wise statistics above. Once submitted, you cannot alter your answers.
            </p>
            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className={`px-5 py-2.5 rounded-lg border font-bold text-xs sm:text-sm transition-colors shadow-sm ${modernDark ? 'border-[#3E4E62] bg-[#19202B] hover:bg-[#2A3544] text-[#E8CCB0]' : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-800'}`}
              >
                No, Return to Test
              </button>
              <button
                type="button"
                onClick={onProceedToConfirm}
                className={`px-6 py-2.5 rounded-lg font-bold text-xs sm:text-sm transition-colors shadow-sm ${modernDark ? 'bg-[#29785B] hover:bg-[#33916E] text-white' : 'bg-[#389E3C] hover:bg-[#2E8531] text-white'}`}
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
  modernDark?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmSubmitModal({
  modernDark = false,
  onCancel,
  onConfirm,
}: ConfirmSubmitModalProps) {
  return (
    <div
      className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <div
        className={`w-full max-w-sm rounded-2xl p-6 shadow-2xl border text-center space-y-4 ${
          modernDark
            ? 'bg-[#202834] text-[#EDF1F5] border-[#3E4E62]'
            : 'bg-white text-slate-800 border-slate-200'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto ${
            modernDark
              ? 'bg-rose-500/15 text-rose-400 border border-rose-500/35'
              : 'bg-rose-100 text-rose-600'
          }`}
        >
          <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v5M12 16.5v.5" strokeLinecap="round" />
          </svg>
        </div>

        <div className="space-y-1.5">
          <h3 className={`text-lg font-extrabold ${modernDark ? 'text-[#EDF1F5]' : 'text-slate-900'}`}>
            Are you sure?
          </h3>
          <p className={`text-xs sm:text-sm leading-relaxed ${modernDark ? 'text-[#9AA8AA]' : 'text-slate-600'}`}>
            You are about to submit your assessment.{' '}
            <strong className={modernDark ? 'text-[#E8CCB0]' : 'text-slate-900'}>
              You cannot change your answers after this point.
            </strong>
          </p>
        </div>

        <div className="flex items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className={`px-5 py-2.5 rounded-lg border font-bold text-xs sm:text-sm transition-colors ${
              modernDark
                ? 'border-[#3E4E62] bg-[#181E28] hover:bg-[#2A3544] text-[#E8CCB0]'
                : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-800'
            }`}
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
