// ============================================================
// Pre-Exam Instructions Screen (Authentic CBT Style)
// Supports both Classic Light (NTA/TCS iON) & Dark Mode
// ============================================================

import React, { useState } from 'react';
import { CbtInterfaceMode, PaperMetadata } from '../../types';
import { CandidateAvatar, PaletteShapeIcon } from './PaletteIcons';

interface ExamInstructionsScreenProps {
  paper: PaperMetadata;
  candidateName: string;
  isDark: boolean;
  cbtInterface: CbtInterfaceMode;
  onChangeCbtInterface: (mode: CbtInterfaceMode) => void;
  onToggleTheme: () => void;
  onUpdateCandidateName: (name: string) => void;
  onBack: () => void;
  onBegin: () => void;
}

export default function ExamInstructionsScreen({
  paper,
  candidateName,
  isDark,
  cbtInterface,
  onChangeCbtInterface,
  onToggleTheme,
  onUpdateCandidateName,
  onBack,
  onBegin,
}: ExamInstructionsScreenProps) {
  const [accepted, setAccepted] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(candidateName);
  const effectiveDark = cbtInterface === 'DEFAULT' || isDark;

  const handleSaveName = () => {
    const cleaned = nameInput.trim() || 'Candidate';
    setNameInput(cleaned);
    onUpdateCandidateName(cleaned);
    setEditingName(false);
  };

  return (
    <div
      className={`min-h-screen flex flex-col ${
        effectiveDark ? 'bg-app-gradient text-[#EDF1F5]' : 'bg-white text-slate-800'
      }`}
    >
      {/* Top Bar */}
      <header
        className={`h-12 px-4 sm:px-6 flex items-center justify-between border-b flex-shrink-0 ${
          effectiveDark
            ? 'bg-[#0B1920]/85 backdrop-blur-md border-white/10 text-[#EDF1F5]'
            : 'bg-[#DCEAF7] border-[#BBD4EC] text-[#1E293B]'
        }`}
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className={`px-2.5 py-1 rounded text-xs font-semibold border transition-colors ${
              effectiveDark
                ? 'bg-[#2A3544] border-[#3E4E62] text-[#E8CCB0] hover:border-[#D2AA85]'
                : 'bg-white/90 border-slate-300 text-slate-700 hover:bg-white'
            }`}
          >
            ← Back
          </button>
          <span className="font-bold text-sm sm:text-base tracking-tight">
            Instructions
          </span>
          <span
            className={`hidden sm:inline-block text-[11px] font-semibold px-2 py-0.5 rounded ${
              effectiveDark
                ? 'bg-[#D2AA85]/18 text-[#E8CCB0] border border-[#D2AA85]/35'
                : 'bg-[#2D70B6]/15 text-[#1B4F8C]'
            }`}
          >
            MockForge CBT
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden md:inline text-xs font-medium opacity-80 truncate max-w-xs">
            {paper.title}
          </span>
          {/* Interface Mode Quick Toggle right before Exam */}
          <div
            className={`inline-flex items-center rounded-lg p-0.5 border text-[11px] font-bold ${
              effectiveDark
                ? 'bg-[#181E28] border-[#3E4E62]'
                : 'bg-white/90 border-slate-300'
            }`}
          >
            <button
              type="button"
              onClick={() => onChangeCbtInterface('DEFAULT')}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                cbtInterface === 'DEFAULT'
                  ? 'bg-gradient-purple text-[#181E28]'
                  : effectiveDark
                  ? 'text-[#9AA8AA] hover:text-[#EDF1F5]'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Default Dark
            </button>
            <button
              type="button"
              onClick={() => onChangeCbtInterface('NTA')}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                cbtInterface === 'NTA'
                  ? 'bg-[#2D70B6] text-white'
                  : effectiveDark
                  ? 'text-[#9AA8AA] hover:text-[#EDF1F5]'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              NTA CBT
            </button>
          </div>
          {cbtInterface === 'NTA' && (
            <button
              type="button"
              onClick={onToggleTheme}
              className={`px-2.5 py-1 rounded text-xs font-semibold border transition-colors ${
                isDark
                  ? 'bg-[#2A3544] border-[#3E4E62] text-[#E8CCB0] hover:border-[#D2AA85]'
                  : 'bg-white/90 border-slate-300 text-slate-700 hover:bg-white'
              }`}
            >
              {isDark ? '☀ Light' : '🌙 Dark'}
            </button>
          )}
        </div>
      </header>

      {/* Main Two-Column Content */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Left Instructions Scrollable Body */}
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto px-5 sm:px-10 py-6 space-y-6">
            {/* Red Centered Heading */}
            <div className="text-center pb-3 border-b border-slate-200 dark:border-[#25324B]">
              <h1
                className={`text-lg sm:text-xl font-bold ${
                  isDark ? 'text-rose-400' : 'text-[#C0392B]'
                }`}
              >
                Please read the instructions carefully
              </h1>
            </div>

            {/* Duration / Total Questions / Marks Pill Banner */}
            <div
              className={`rounded-xl border px-5 py-4 flex flex-wrap items-center gap-8 sm:gap-14 ${
                isDark
                  ? 'bg-[#122036] border-[#253A5E]'
                  : 'bg-[#E9F2FC] border-[#C9DFF5]'
              }`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center border ${
                    isDark
                      ? 'border-blue-400/40 text-blue-300 bg-blue-500/10'
                      : 'border-[#5A92C8] text-[#2D70B6] bg-white/70'
                  }`}
                >
                  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v5l3 2" strokeLinecap="round" />
                  </svg>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider opacity-70">
                    Total Duration
                  </div>
                  <div
                    className={`text-base sm:text-lg font-extrabold ${
                      isDark ? 'text-blue-300' : 'text-[#1E60A8]'
                    }`}
                  >
                    {paper.durationMinutes} Minutes
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center border ${
                    isDark
                      ? 'border-blue-400/40 text-blue-300 bg-blue-500/10'
                      : 'border-[#5A92C8] text-[#2D70B6] bg-white/70'
                  }`}
                >
                  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <path d="M14 2v6h6M9 13h6M9 17h4" />
                  </svg>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider opacity-70">
                    Total Questions
                  </div>
                  <div
                    className={`text-base sm:text-lg font-extrabold ${
                      isDark ? 'text-blue-300' : 'text-[#1E60A8]'
                    }`}
                  >
                    {paper.totalQuestions}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center border ${
                    isDark
                      ? 'border-teal-400/40 text-teal-300 bg-teal-500/10'
                      : 'border-[#5A92C8] text-[#2D70B6] bg-white/70'
                  }`}
                >
                  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 2l3 7h7l-5.5 4.2 2 7L12 16l-6.5 4.2 2-7L2 9h7z" />
                  </svg>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider opacity-70">
                    Maximum Marks
                  </div>
                  <div
                    className={`text-base sm:text-lg font-extrabold ${
                      isDark ? 'text-teal-300' : 'text-[#1E60A8]'
                    }`}
                  >
                    {paper.totalMarks}
                  </div>
                </div>
              </div>
            </div>

            {/* General Instructions */}
            <div className="space-y-4 text-sm leading-relaxed">
              <p>
                <strong>1.</strong> Total duration of <strong>{paper.title}</strong> is{' '}
                <strong>{paper.durationMinutes} minutes</strong>. The countdown timer in the top right corner of screen
                will display the remaining time available for you to complete the examination. When the timer reaches
                zero, the examination will end by itself.
              </p>

              <div>
                <p className="mb-3">
                  <strong>2.</strong> The Question Palette displayed on the right side of screen will show the status
                  of each question using one of the following symbols:
                </p>

                {/* Bordered 5-Symbol Legend Box matching Screenshot */}
                <div
                  className={`rounded-lg border p-4 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3.5 text-xs sm:text-sm ${
                    isDark
                      ? 'bg-[#121A2B] border-[#25324B]'
                      : 'bg-[#FAFAFA] border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <PaletteShapeIcon status="NOT_VISITED" size="sm" isDark={isDark} />
                    <span>You have not visited the question yet.</span>
                  </div>

                  <div className="flex items-center gap-3">
                    <PaletteShapeIcon status="NOT_ANSWERED" size="sm" isDark={isDark} />
                    <span>You have not answered the question.</span>
                  </div>

                  <div className="flex items-center gap-3">
                    <PaletteShapeIcon status="ANSWERED" size="sm" isDark={isDark} />
                    <span>You have answered the question.</span>
                  </div>

                  <div className="flex items-center gap-3">
                    <PaletteShapeIcon status="MARKED_FOR_REVIEW" size="sm" isDark={isDark} />
                    <span>
                      You have NOT answered the question, but have marked the question for review.
                    </span>
                  </div>

                  <div className="flex items-center gap-3 md:col-span-2">
                    <PaletteShapeIcon status="ANSWERED_AND_MARKED_FOR_REVIEW" size="sm" isDark={isDark} />
                    <span>
                      The question(s) <strong>&ldquo;Answered and Marked for Review&rdquo;</strong>{' '}
                      <span className="underline">will</span> be considered for evaluation.
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <p>
                  <strong>3. Navigating to a Question &amp; Answering:</strong>
                </p>
                <ul className="list-disc pl-6 space-y-1 text-xs sm:text-sm opacity-90">
                  <li>
                    Click on a question number in the Question Palette at the right to jump directly to any question, or
                    use <strong>Save &amp; Next</strong> / <strong>Previous</strong> buttons at the bottom.
                  </li>
                  <li>
                    Use the section tabs at the top to switch between{' '}
                    {paper.subjects.map((s) => s.name).join(', ')} sections anytime during the exam.
                  </li>
                  <li>
                    For numerical value questions, enter your answer using either the on-screen Virtual Numerical Keypad
                    or your physical keyboard.
                  </li>
                </ul>
              </div>

              {/* Paper Marking Pattern Table */}
              <div>
                <p className="mb-2">
                  <strong>4. Paper Structure &amp; Marking Scheme:</strong>
                </p>
                <div
                  className={`rounded-lg border overflow-x-auto ${
                    isDark ? 'border-[#25324B]' : 'border-slate-300'
                  }`}
                >
                  <table className="w-full text-xs sm:text-sm text-left">
                    <thead
                      className={
                        isDark
                          ? 'bg-[#162033] text-slate-300'
                          : 'bg-[#EDF2F7] text-slate-700'
                      }
                    >
                      <tr>
                        <th className="px-3 py-2 font-bold">Subject</th>
                        <th className="px-3 py-2 font-bold">Section</th>
                        <th className="px-3 py-2 font-bold">Type</th>
                        <th className="px-3 py-2 font-bold text-center">Questions</th>
                        <th className="px-3 py-2 font-bold text-center">Full Marks</th>
                        <th className="px-3 py-2 font-bold text-center">Negative</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paper.subjects.flatMap((sub) =>
                        sub.sections.map((sec, i) => (
                          <tr
                            key={`${sub.name}-${i}`}
                            className={`border-t ${
                              isDark ? 'border-[#25324B]' : 'border-slate-200'
                            }`}
                          >
                            <td className="px-3 py-2 font-semibold">{sub.name}</td>
                            <td className="px-3 py-2">{sec.sectionName}</td>
                            <td className="px-3 py-2">
                              {sec.questionType.replace(/_/g, ' ')}
                              {sec.partialMarkingMode === 'JEE_ADV_PARTIAL' && (
                                <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-500 dark:text-purple-300 font-semibold">
                                  Partial
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-center font-mono">
                              Q{sec.questionRange.start}–Q{sec.questionRange.end}
                            </td>
                            <td className="px-3 py-2 text-center font-bold text-emerald-600 dark:text-emerald-400">
                              +{sec.fullMarks}
                            </td>
                            <td className="px-3 py-2 text-center font-bold text-rose-600 dark:text-rose-400">
                              {sec.negativeMarks}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          {/* Sticky Bottom Declaration Bar */}
          <div
            className={`px-5 sm:px-10 py-4 border-t space-y-3 flex-shrink-0 ${
              effectiveDark
                ? 'bg-[#0B1920]/85 backdrop-blur-md border-white/10'
                : 'bg-[#FAFAFA] border-slate-300'
            }`}
          >
            <div
              className={`text-center text-xs sm:text-sm font-medium ${
                effectiveDark ? 'text-[#E8CCB0]' : 'text-[#C0392B]'
              }`}
            >
              Launching in{' '}
              <strong>
                {cbtInterface === 'DEFAULT'
                  ? 'Modern Dark CBT (Default)'
                  : `NTA Official CBT (${isDark ? 'Dark' : 'Light'})`}
              </strong>{' '}
              — switchable above before starting.
            </div>

            <label className="flex items-start gap-3 text-xs sm:text-sm cursor-pointer max-w-4xl mx-auto">
              <input
                type="checkbox"
                checked={accepted}
                onChange={(e) => setAccepted(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#D2AA85] cursor-pointer flex-shrink-0"
              />
              <span className="leading-snug opacity-90">
                I have read and understood the instructions. I understand the marking scheme, section navigation,
                and palette rules for <strong>{paper.title}</strong>. Your timer will begin once you click{' '}
                <strong>I am ready to begin</strong>, and your progress auto-saves locally in your browser.
              </span>
            </label>

            <div className="flex justify-center pt-1">
              <button
                type="button"
                disabled={!accepted}
                onClick={onBegin}
                className={`px-8 py-2.5 rounded-lg text-sm font-bold transition-all shadow-sm ${
                  accepted
                    ? cbtInterface === 'DEFAULT'
                      ? 'bg-gradient-purple hover:brightness-105 text-[#181E28] cursor-pointer'
                      : 'bg-[#2D70B6] hover:bg-[#1E5B9A] text-white cursor-pointer'
                    : effectiveDark
                    ? 'bg-[#252E3D] text-[#9AA8AA] cursor-not-allowed'
                    : 'bg-[#8EB6DF] text-white cursor-not-allowed'
                }`}
              >
                I am ready to begin
              </button>
            </div>
          </div>
        </div>

        {/* Right Candidate Profile Column */}
        <aside
          className={`hidden lg:flex lg:w-72 flex-col items-center pt-8 px-6 border-l flex-shrink-0 ${
            effectiveDark
              ? 'bg-[#0B1920]/65 backdrop-blur-md border-white/10'
              : 'bg-white border-slate-300'
          }`}
        >
          <CandidateAvatar size="lg" />
          {editingName ? (
            <div className="mt-4 w-full space-y-2">
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSaveName()}
                maxLength={32}
                autoFocus
                className={`w-full px-2.5 py-1.5 rounded border text-sm text-center focus:outline-none ${
                  isDark
                    ? 'bg-[#162033] border-[#334563] text-white'
                    : 'bg-white border-slate-300 text-slate-900'
                }`}
              />
              <div className="flex justify-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={handleSaveName}
                  className="px-3 py-1 rounded bg-[#2D70B6] text-white font-semibold"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNameInput(candidateName);
                    setEditingName(false);
                  }}
                  className="px-3 py-1 rounded border border-slate-400/50"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-3 text-center space-y-1">
              <div
                className={`font-bold text-base ${
                  isDark ? 'text-blue-300' : 'text-[#1E60A8]'
                }`}
              >
                {candidateName}
              </div>
              <button
                type="button"
                onClick={() => setEditingName(true)}
                className="text-[11px] opacity-60 hover:opacity-100 underline"
              >
                Edit name
              </button>
            </div>
          )}

          {/* CBT Interface Mode Selector Card */}
          <div
            className={`mt-6 w-full rounded-xl border p-3.5 text-xs space-y-2 ${
              effectiveDark
                ? 'bg-[#1D2430] border-[#3E4E62] text-[#EDF1F5]'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            <div className="font-bold uppercase tracking-wider text-[10px] opacity-75">
              Choose Exam Interface
            </div>
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => onChangeCbtInterface('DEFAULT')}
                className={`w-full text-left px-3 py-2 rounded-lg border transition-colors ${
                  cbtInterface === 'DEFAULT'
                    ? 'bg-gradient-purple border-[#E5C4A6] text-[#181E28] font-bold'
                    : effectiveDark
                    ? 'bg-[#181E28] border-[#3E4E62] text-[#9AA8AA] hover:text-[#EDF1F5]'
                    : 'bg-white border-slate-300 text-slate-600 hover:text-slate-900'
                }`}
              >
                <div>Default · Modern Dark</div>
                <div className="text-[10px] font-normal opacity-80">
                  Slate navy &amp; champagne-bronze UI
                </div>
              </button>
              <button
                type="button"
                onClick={() => onChangeCbtInterface('NTA')}
                className={`w-full text-left px-3 py-2 rounded-lg border transition-colors ${
                  cbtInterface === 'NTA'
                    ? 'bg-[#2D70B6] border-[#2D70B6] text-white font-bold'
                    : effectiveDark
                    ? 'bg-[#181E28] border-[#3E4E62] text-[#9AA8AA] hover:text-[#EDF1F5]'
                    : 'bg-white border-slate-300 text-slate-600 hover:text-slate-900'
                }`}
              >
                <div>NTA Official CBT</div>
                <div className="text-[10px] font-normal opacity-80">
                  Classic TCS iON exam simulation
                </div>
              </button>
            </div>
          </div>

          <div
            className={`mt-4 w-full rounded-xl border p-3.5 text-xs space-y-1.5 ${
              effectiveDark
                ? 'bg-[#1D2430] border-[#3E4E62] text-[#E8CCB0]'
                : 'bg-slate-50 border-slate-200 text-slate-600'
            }`}
          >
            <div className="font-bold uppercase tracking-wider text-[10px] opacity-70">
              Exam Mode Summary
            </div>
            <div className="flex justify-between">
              <span>Pattern</span>
              <span className="font-semibold">
                {paper.examType === 'JEE_ADVANCED' ? 'JEE Advanced' : 'JEE Main'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Subjects</span>
              <span className="font-semibold">{paper.subjects.length}</span>
            </div>
            <div className="flex justify-between">
              <span>Total Questions</span>
              <span className="font-semibold">{paper.totalQuestions}</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
