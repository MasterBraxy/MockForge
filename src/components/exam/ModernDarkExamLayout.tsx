// ============================================================
// Modern Dark CBT Exam Interface (Default Interface)
// Matches crisp dark split-card layout with Charcoal (#161616),
// Abyssal Slate-Teal (#10232A), Slate (#3D4D55), Warm Bronze (#B58863),
// and Warm Sand (#D3C3B9) accents.
// ============================================================

import React, { useEffect, useRef, useState } from 'react';
import {
  ExamSession,
  PaperMetadata,
  QuestionState,
  SectionRule,
  SubjectInfo,
  UserResponse,
} from '../../types';

export interface ModernFlatSection {
  key: string;
  subject: SubjectInfo;
  section: SectionRule;
  label: string;
  maxMarks: number;
}

interface ModernDarkExamLayoutProps {
  paper: PaperMetadata;
  session: ExamSession;
  activeQ: QuestionState;
  flatSections: ModernFlatSection[];
  activeSectionEntry?: ModernFlatSection;
  questionImageUrl: string | null;
  imageLoading: boolean;
  constantsImageUrl: string | null;
  invertQuestionImage: boolean;
  zoomScale: number;
  isPaletteCollapsed: boolean;
  showPaletteMobile: boolean;
  paletteScope: 'SECTION' | 'SUBJECT' | 'ALL';
  onSetPaletteScope: (sc: 'SECTION' | 'SUBJECT' | 'ALL') => void;
  onTogglePaletteCollapsed: () => void;
  onSetShowPaletteMobile: (open: boolean) => void;
  onBack: () => void;
  onStartFresh: () => void;
  onTogglePause: () => void;
  onToggleInvertImage: () => void;
  onChangeZoom: (next: number) => void;
  onOpenInstructions: () => void;
  onOpenQuestionPaper: () => void;
  onOpenConstants: () => void;
  onOpenFullQuestion: () => void;
  onOpenSourcePdf: () => void;
  onSubmitClick: () => void;
  onNavigateQuestion: (qNum: number) => void;
  onSetResponse: (resp: UserResponse) => void;
  onMultiToggle: (letter: string) => void;
  onClearResponse: () => void;
  onToggleMarkCurrent: () => void;
  onMarkAndNext: () => void;
  onSaveAndNext: () => void;
  countdownElement: React.ReactNode;
}

const OPTION_NUMBER_ALIAS: Record<string, string> = {
  A: '1',
  B: '2',
  C: '3',
  D: '4',
};

function formatQuestionTimer(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  if (totalSec < 60) return `${totalSec}s`;
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

function DarkNumericalKeypad({
  value,
  onChange,
}: {
  value: string;
  onChange: (val: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleKey = (k: string) => {
    const input = inputRef.current;
    const start = input?.selectionStart ?? value.length;
    const end = input?.selectionEnd ?? value.length;

    if (k === 'CLEAR') {
      onChange('');
      return;
    }
    if (k === 'BACKSPACE') {
      if (start === end && start > 0) {
        onChange(value.slice(0, start - 1) + value.slice(end));
      } else if (start !== end) {
        onChange(value.slice(0, start) + value.slice(end));
      }
      return;
    }
    if (k === 'LEFT' || k === 'RIGHT') {
      if (!input) return;
      const pos =
        k === 'LEFT' ? Math.max(0, start - 1) : Math.min(value.length, end + 1);
      input.focus();
      input.setSelectionRange(pos, pos);
      return;
    }
    if (k === '.' && value.includes('.')) return;
    if (k === '-' && (value.includes('-') || start !== 0)) return;
    const next = value.slice(0, start) + k + value.slice(end);
    onChange(next);
  };

  return (
    <div className="max-w-xs space-y-2.5">
      <div className="text-xs font-semibold text-[#A79E9C]">
        Numerical Value Answer
      </div>
      <input
        ref={inputRef}
        type="text"
        inputMode="decimal"
        value={value}
        onChange={(e) => {
          const clean = e.target.value.replace(/[^0-9.-]/g, '');
          onChange(clean);
        }}
        placeholder="Type answer (e.g. 42 or -3.5)"
        className="w-full rounded-xl bg-[#121619] border border-[#3D4D55] focus:border-[#B58863] px-3.5 py-2.5 text-sm font-mono text-[#EAE3DE] placeholder-[#A79E9C]/50 focus:outline-none"
      />
      <div className="grid grid-cols-4 gap-1.5 select-none">
        {['7', '8', '9', 'BACKSPACE', '4', '5', '6', '-', '1', '2', '3', '.', '0', 'CLEAR'].map(
          (k) => {
            const isClear = k === 'CLEAR';
            const isBack = k === 'BACKSPACE';
            return (
              <button
                key={k}
                type="button"
                onClick={() => handleKey(k)}
                className={`py-2 rounded-lg border font-mono text-xs font-bold transition-colors ${
                  isClear
                    ? 'col-span-2 bg-[#2E2025] border-[#C96863]/45 text-[#F5B7B3] hover:bg-[#3E272D]'
                    : isBack
                    ? 'bg-[#252E3D] border-[#3E4E62] text-[#E8CCB0] hover:border-[#D2AA85]'
                    : 'bg-[#1D2430] border-[#364457] text-[#EDF1F5] hover:border-[#D2AA85]'
                }`}
              >
                {isBack ? '⌫ Del' : isClear ? 'Clear Value' : k}
              </button>
            );
          }
        )}
      </div>
    </div>
  );
}

export default function ModernDarkExamLayout({
  paper,
  session,
  activeQ,
  flatSections,
  activeSectionEntry,
  questionImageUrl,
  imageLoading,
  constantsImageUrl,
  invertQuestionImage,
  zoomScale,
  isPaletteCollapsed,
  showPaletteMobile,
  paletteScope,
  onSetPaletteScope,
  onTogglePaletteCollapsed,
  onSetShowPaletteMobile,
  onBack,
  onStartFresh,
  onTogglePause,
  onToggleInvertImage,
  onChangeZoom,
  onOpenInstructions,
  onOpenQuestionPaper,
  onOpenConstants,
  onOpenFullQuestion,
  onOpenSourcePdf,
  onSubmitClick,
  onNavigateQuestion,
  onSetResponse,
  onMultiToggle,
  onClearResponse,
  onToggleMarkCurrent,
  onMarkAndNext,
  onSaveAndNext,
  countdownElement,
}: ModernDarkExamLayoutProps) {
  const [liveQElapsedMs, setLiveQElapsedMs] = useState(activeQ.timeSpentMs || 0);
  const [showToolsMenu, setShowToolsMenu] = useState(false);

  // Ticking live per-question elapsed counter
  useEffect(() => {
    const computeElapsed = () => {
      const base = activeQ.timeSpentMs || 0;
      if (!session.isPaused && activeQ.lastViewedAt) {
        return base + Math.max(0, Date.now() - activeQ.lastViewedAt);
      }
      return base;
    };
    setLiveQElapsedMs(computeElapsed());
    if (session.isPaused) return;
    const id = setInterval(() => {
      setLiveQElapsedMs(computeElapsed());
    }, 1000);
    return () => clearInterval(id);
  }, [activeQ.qNum, activeQ.timeSpentMs, activeQ.lastViewedAt, session.isPaused]);

  const activeSubject =
    activeSectionEntry?.subject ?? paper.subjects[0];
  const sectionsInActiveSubject = flatSections.filter(
    (fs) => fs.subject.name === activeSubject?.name
  );

  // Palette scope defaults neatly to current Subject (matching Image 3), with optional All toggle
  const paletteQuestions = (() => {
    if (paletteScope === 'ALL') return session.questions;
    if (paletteScope === 'SECTION' && sectionsInActiveSubject.length > 1 && activeSectionEntry) {
      const { start, end } = activeSectionEntry.section.questionRange;
      return session.questions.filter((q) => q.qNum >= start && q.qNum <= end);
    }
    if (activeSubject) {
      const { start, end } = activeSubject.questionRange;
      return session.questions.filter((q) => q.qNum >= start && q.qNum <= end);
    }
    return session.questions;
  })();

  const paletteCounts = {
    notVisited: paletteQuestions.filter((q) => q.status === 'NOT_VISITED').length,
    notAnswered: paletteQuestions.filter((q) => q.status === 'NOT_ANSWERED').length,
    answered: paletteQuestions.filter((q) => q.status === 'ANSWERED').length,
    marked: paletteQuestions.filter((q) => q.status === 'MARKED_FOR_REVIEW').length,
    answeredMarked: paletteQuestions.filter(
      (q) => q.status === 'ANSWERED_AND_MARKED_FOR_REVIEW'
    ).length,
  };

  const overallAnswered = session.questions.filter(
    (q) =>
      q.status === 'ANSWERED' ||
      q.status === 'ANSWERED_AND_MARKED_FOR_REVIEW'
  ).length;

  const qType = activeSectionEntry?.section.questionType ?? 'SINGLE_CORRECT';
  const qTypeShort =
    qType === 'SINGLE_CORRECT'
      ? 'Single'
      : qType === 'MULTI_CORRECT'
      ? 'Multi'
      : qType === 'NUMERICAL'
      ? 'Numerical'
      : 'Matching';

  const isCurrentMarked =
    activeQ.status === 'MARKED_FOR_REVIEW' ||
    activeQ.status === 'ANSWERED_AND_MARKED_FOR_REVIEW';

  return (
    <div className="flex-1 min-h-0 bg-app-gradient text-[#EDF1F5] flex flex-col overflow-hidden select-none">
      {/* ================= 1. TOP MODERN HEADER BAR ================= */}
      <header className="relative z-20 h-14 px-3 sm:px-5 bg-[#0B1920]/85 backdrop-blur-md border-b border-white/10 flex items-center justify-between gap-2 flex-shrink-0 shadow-[0_8px_24px_rgba(4,10,14,0.35)]">
        {/* Left: Back + MockForge Brand + Paper Meta */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="w-8 h-8 rounded-lg bg-[#252E3D] hover:bg-[#323F52] border border-[#3E4E62] text-[#E8CCB0] flex items-center justify-center text-sm transition-colors flex-shrink-0"
            title="Save progress & exit exam"
            aria-label="Back to tests"
          >
            ←
          </button>

          <div className="flex items-center gap-2 flex-shrink-0">
            <div className="w-7 h-7 rounded-lg bg-gradient-purple flex items-center justify-center shadow-sm">
              <svg
                className="w-4 h-4 text-[#181E28]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M13 10V3L4 14h7v7l9-11h-7z"
                />
              </svg>
            </div>
            <span className="hidden sm:inline text-sm font-extrabold tracking-tight text-[#E8CCB0]">
              MockForge
            </span>
          </div>

          <span className="hidden sm:inline text-[#3E4E62]">|</span>

          <div className="min-w-0 leading-tight">
            <div className="text-xs sm:text-sm font-bold text-[#EDF1F5] truncate max-w-[160px] sm:max-w-xs md:max-w-sm">
              {paper.title}
            </div>
            <div className="text-[10px] sm:text-[11px] text-[#9AA8AA] truncate">
              {paper.totalQuestions} Questions · {paper.totalMarks} Marks
            </div>
          </div>
        </div>

        {/* Right: A-/A+, Timer Pill, Pause, Start Fresh, Tools, Submit */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
          {/* Font / Zoom A- | A+ */}
          <div className="hidden md:flex items-center rounded-lg bg-[#252E3D] border border-[#3E4E62] overflow-hidden text-xs">
            <button
              type="button"
              onClick={() =>
                onChangeZoom(Math.max(0.75, +(zoomScale - 0.1).toFixed(2)))
              }
              className="px-2.5 py-1.5 text-[#9AA8AA] hover:text-[#EDF1F5] hover:bg-[#344156] font-semibold transition-colors"
              title="Decrease question scale"
            >
              A-
            </button>
            <span className="w-px h-4 bg-[#3E4E62]" />
            <button
              type="button"
              onClick={() =>
                onChangeZoom(Math.min(1.45, +(zoomScale + 0.1).toFixed(2)))
              }
              className="px-2.5 py-1.5 text-[#E8CCB0] hover:text-white hover:bg-[#344156] font-semibold transition-colors"
              title="Increase question scale"
            >
              A+
            </button>
          </div>

          {/* Remaining Countdown Timer Pill */}
          <div className="px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#242D3C] border border-[#D2AA85]/40 text-xs flex items-center gap-1.5 text-[#F0D9C5]">
            <svg
              className="w-3.5 h-3.5 text-[#D2AA85] flex-shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
            >
              <circle cx="12" cy="12" r="9" />
              <path strokeLinecap="round" d="M12 7v5l3 2" />
            </svg>
            {countdownElement}
          </div>

          {/* Pause / Resume Button */}
          <button
            type="button"
            onClick={onTogglePause}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors flex items-center gap-1 ${
              session.isPaused
                ? 'bg-gradient-purple border-[#E5C4A6] text-[#181E28]'
                : 'bg-[#252E3D] border-[#3E4E62] text-[#E8CCB0] hover:border-[#D2AA85]/70'
            }`}
            title={session.isPaused ? 'Resume exam timer' : 'Pause exam timer'}
          >
            <span>{session.isPaused ? '▶' : '⏸'}</span>
            <span className="hidden sm:inline">
              {session.isPaused ? 'Resume' : 'Pause'}
            </span>
          </button>

          {/* Start Fresh Button */}
          <button
            type="button"
            onClick={onStartFresh}
            className="hidden lg:flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#252E3D] hover:bg-[#323F52] border border-[#3E4E62] text-xs font-medium text-[#9AA8AA] hover:text-[#EDF1F5] transition-colors"
            title="Restart attempt from Q1"
          >
            <span>↺</span>
            <span>Start Fresh</span>
          </button>

          {/* Tools Popover (Invert Q, Paper View, Instructions) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowToolsMenu((v) => !v)}
              className="px-2.5 py-1.5 rounded-lg bg-[#252E3D] hover:bg-[#323F52] border border-[#3E4E62] text-xs font-medium text-[#E8CCB0] transition-colors"
              title="Display & Exam Tools"
            >
              ⋯
            </button>

            {showToolsMenu && (
              <div
                className="absolute right-0 top-full mt-1.5 z-50 w-52 rounded-xl bg-[#222B38] border border-[#3E4E62] shadow-2xl p-1.5 space-y-1 text-xs"
                onMouseLeave={() => setShowToolsMenu(false)}
              >
                <button
                  type="button"
                  onClick={() => {
                    onToggleInvertImage();
                    setShowToolsMenu(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#2E3A4D] text-[#EDF1F5] flex items-center justify-between"
                >
                  <span>Invert Question Crop</span>
                  <span className="text-[10px] font-bold text-[#D2AA85]">
                    {invertQuestionImage ? 'ON' : 'OFF'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenQuestionPaper();
                    setShowToolsMenu(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#2E3A4D] text-[#EDF1F5]"
                >
                  ≡ Full Question Paper
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenInstructions();
                    setShowToolsMenu(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#2E3A4D] text-[#EDF1F5]"
                >
                  ℹ Instructions &amp; Scheme
                </button>
                {constantsImageUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenConstants();
                      setShowToolsMenu(false);
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#2E3A4D] text-[#EDF1F5]"
                  >
                    π Useful Constants
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Discard / Exit */}
          <button
            type="button"
            onClick={onBack}
            className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#2E2025] hover:bg-[#3E272D] border border-[#C96863]/40 text-xs font-semibold text-[#F5B7B3] transition-colors"
          >
            <span>Discard</span>
          </button>

          {/* Mobile Palette Button */}
          <button
            type="button"
            onClick={() => onSetShowPaletteMobile(true)}
            className="lg:hidden px-2.5 py-1.5 rounded-lg bg-[#252E3D] border border-[#3E4E62] text-xs font-bold text-[#E8CCB0]"
          >
            Grid
          </button>

          {/* Sage-Emerald Submit Button */}
          <button
            type="button"
            onClick={onSubmitClick}
            className="px-3.5 sm:px-4 py-1.5 rounded-lg bg-[#29785B] hover:bg-[#33916E] border border-[#44B089]/40 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors"
          >
            Submit
          </button>
        </div>
      </header>

      {/* ================= 2. SUBJECT TAB BAR (+ Optional Section Sub-tabs) ================= */}
      <div className="relative z-10 px-4 sm:px-6 bg-[#0E1E26]/60 backdrop-blur-sm border-b border-white/10 flex items-center justify-between gap-4 flex-shrink-0">
        <div className="flex items-center gap-6 overflow-x-auto no-scrollbar">
          {paper.subjects.map((sub) => {
            const isSubActive = activeSubject?.name === sub.name;
            return (
              <button
                key={sub.name}
                type="button"
                onClick={() => onNavigateQuestion(sub.questionRange.start)}
                className={`py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
                  isSubActive
                    ? 'border-[#D2AA85] text-[#F0D9C5]'
                    : 'border-transparent text-[#9AA8AA] hover:text-[#EDF1F5]'
                }`}
              >
                {sub.name.charAt(0) + sub.name.slice(1).toLowerCase()}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 py-1.5 overflow-x-auto no-scrollbar">
          {sectionsInActiveSubject.length > 1 &&
            sectionsInActiveSubject.map((fs) => {
              const activeSec = activeSectionEntry?.key === fs.key;
              return (
                <button
                  key={fs.key}
                  type="button"
                  onClick={() => onNavigateQuestion(fs.section.questionRange.start)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border whitespace-nowrap transition-colors ${
                    activeSec
                      ? 'bg-[#D2AA85]/20 border-[#D2AA85] text-[#F0D9C5]'
                      : 'bg-[#222B38] border-[#38465A] text-[#9AA8AA] hover:text-[#EDF1F5]'
                  }`}
                >
                  {fs.section.sectionName}
                </button>
              );
            })}

          <button
            type="button"
            onClick={onTogglePaletteCollapsed}
            className="hidden lg:inline-flex items-center justify-center w-6 h-6 rounded border border-[#38465A] text-[11px] text-[#9AA8AA] hover:text-[#EDF1F5] hover:border-[#D2AA85]/60"
            title={isPaletteCollapsed ? 'Show Question Palette' : 'Hide Question Palette'}
          >
            {isPaletteCollapsed ? '‹' : '›'}
          </button>
        </div>
      </div>

      {/* ================= 3. MAIN SPLIT CARDS WORKSPACE ================= */}
      <div className="relative z-10 flex-1 flex overflow-hidden p-3 sm:p-5 gap-4 sm:gap-5 max-w-[1600px] w-full mx-auto">
        {/* LEFT QUESTION CARD */}
        <div className="flex-1 flex flex-col min-w-0 rounded-3xl card-elevated overflow-hidden">
          {/* Card Header: Question X + Badges | Elapsed Time Pill */}
          <div className="px-5 sm:px-7 pt-4 pb-3 border-b border-white/10 flex items-center justify-between gap-3 flex-wrap flex-shrink-0 bg-white/[0.03]">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold text-[#EDF1F5]">
                Question {session.activeQNum}
              </h2>
              <span className="px-2.5 py-0.5 rounded-md bg-[#2B3748] border border-[#43546A] text-[11px] font-semibold text-[#DCE4EC]">
                {qTypeShort}
              </span>
              {activeSectionEntry && (
                <>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-bold text-emerald-300 font-mono">
                    +{activeSectionEntry.section.fullMarks}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-rose-500/15 border border-rose-500/30 text-[11px] font-bold text-rose-300 font-mono">
                    {activeSectionEntry.section.negativeMarks}
                  </span>
                </>
              )}
              {questionImageUrl && (
                <button
                  type="button"
                  onClick={onOpenFullQuestion}
                  className="px-2 py-0.5 rounded-md bg-[#252E3D] hover:bg-[#323F52] border border-[#3E4E62] text-[11px] font-medium text-[#9AA8AA] hover:text-[#EDF1F5] transition-colors"
                  title="Expand question image"
                >
                  ⛶ Expand
                </button>
              )}
              <button
                type="button"
                onClick={onOpenQuestionPaper}
                className="px-2.5 py-0.5 rounded-md bg-[#252E3D] hover:bg-[#323F52] border border-[#3E4E62] text-[11px] font-medium text-[#E8CCB0] hover:border-[#D2AA85]/70 transition-colors"
                title="View original uploaded Question Paper PDF or all questions"
              >
                📄 Paper
              </button>
            </div>

            {/* Live Per-Question Timer Pill */}
            <div
              className="px-3 py-1 rounded-xl bg-[#181E28] border border-[#D2AA85]/45 text-xs font-mono font-semibold text-[#E8CCB0] flex items-center gap-1.5"
              title="Time spent on this question"
            >
              <svg
                className="w-3.5 h-3.5 text-[#D2AA85]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
              >
                <circle cx="12" cy="12" r="9" />
                <path strokeLinecap="round" d="M12 7v5l3 2" />
              </svg>
              <span>{formatQuestionTimer(liveQElapsedMs)}</span>
            </div>
          </div>

          {session.isPaused && (
            <div className="bg-[#D2AA85]/18 border-b border-[#D2AA85]/45 px-5 py-2 text-xs font-semibold text-[#F0D9C5] flex items-center justify-between">
              <span>⏸ Exam timer is currently paused.</span>
              <button
                type="button"
                onClick={onTogglePause}
                className="px-3 py-0.5 rounded bg-gradient-purple text-[#181E28] font-bold"
              >
                Resume Exam
              </button>
            </div>
          )}

          {/* Scrollable Question Crop + Answer Option Tiles */}
          <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 space-y-6 select-text">
            {/* Question Image */}
            <div
              className={`question-image-card rounded-xl overflow-hidden border transition-colors ${
                invertQuestionImage
                  ? 'bg-[#181E28] border-[#38465A] p-2'
                  : 'bg-white border-[#38465A] p-2'
              }`}
            >
              {imageLoading ? (
                <div className="py-12 text-center text-sm text-[#9AA8AA]">
                  Loading question image…
                </div>
              ) : questionImageUrl ? (
                <div className="overflow-x-auto">
                  <img
                    src={questionImageUrl}
                    alt={`Question ${session.activeQNum}`}
                    onClick={onOpenFullQuestion}
                    title="Click for full screen view"
                    className={`h-auto block cursor-zoom-in transition-all ${
                      invertQuestionImage ? 'invert hue-rotate-180' : ''
                    }`}
                    style={{
                      width: `${Math.round(740 * zoomScale)}px`,
                      maxWidth: zoomScale > 1 ? 'none' : '100%',
                      imageRendering: 'crisp-edges',
                    }}
                  />
                </div>
              ) : (
                <div className="p-8 text-center space-y-3 bg-[#181E28] text-[#9AA8AA] rounded-lg">
                  <p className="text-sm font-medium">
                    Question image not found for Q{session.activeQNum}.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenSourcePdf}
                    className="px-4 py-2 rounded-lg bg-gradient-purple text-[#181E28] text-xs font-bold"
                  >
                    View Source PDF Page
                  </button>
                </div>
              )}
            </div>

            {/* Answer Controls: Horizontal 4-Card Option Grid or Numerical Keypad */}
            <div>
              {qType === 'SINGLE_CORRECT' || qType === 'MATCHING_LIST' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                  {['A', 'B', 'C', 'D'].map((letter) => {
                    const selected =
                      activeQ.response?.type === 'single' &&
                      activeQ.response.value === letter;
                    return (
                      <button
                        key={letter}
                        type="button"
                        onClick={() =>
                          onSetResponse(
                            selected
                              ? { type: 'single', value: '' }
                              : { type: 'single', value: letter }
                          )
                        }
                        className={`flex items-center gap-3 px-4 py-3 rounded-2xl border text-left transition-all ${
                          selected
                            ? 'bg-gradient-to-br from-[#D2AA85]/28 to-[#B58863]/14 border-[#E8CCB0] text-[#FAF5F0] shadow-[0_6px_18px_rgba(210,170,133,0.18)]'
                            : 'card-inset text-[#DCE4EC] hover:border-[#D2AA85]/65'
                        }`}
                      >
                        <span
                          className={`w-7 h-7 rounded-lg font-mono text-xs font-bold flex items-center justify-center flex-shrink-0 transition-colors ${
                            selected
                              ? 'bg-gradient-to-br from-[#E5C4A6] to-[#B88B67] text-[#181E28]'
                              : 'bg-[#273142] text-[#9AA8AA]'
                          }`}
                        >
                          {letter}
                        </span>
                        <span className="text-sm font-semibold">
                          Option {letter}{' '}
                          <span className="text-xs font-normal opacity-60">
                            ({OPTION_NUMBER_ALIAS[letter]})
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : qType === 'MULTI_CORRECT' ? (
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-[#9AA8AA]">
                    Select one or more options:
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                    {['A', 'B', 'C', 'D'].map((letter) => {
                      const selected =
                        activeQ.response?.type === 'multi' &&
                        activeQ.response.values.includes(letter);
                      return (
                        <button
                          key={letter}
                          type="button"
                          onClick={() => onMultiToggle(letter)}
                          className={`flex items-center gap-3 px-4 py-3 rounded-2xl border text-left transition-all ${
                            selected
                              ? 'bg-gradient-to-br from-[#D2AA85]/28 to-[#B58863]/14 border-[#E8CCB0] text-[#FAF5F0] shadow-[0_6px_18px_rgba(210,170,133,0.18)]'
                              : 'card-inset text-[#DCE4EC] hover:border-[#D2AA85]/65'
                          }`}
                        >
                          <span
                            className={`w-7 h-7 rounded-lg font-mono text-xs font-bold flex items-center justify-center flex-shrink-0 transition-colors ${
                              selected
                                ? 'bg-gradient-to-br from-[#E5C4A6] to-[#B88B67] text-[#181E28]'
                                : 'bg-[#273142] text-[#9AA8AA]'
                            }`}
                          >
                            {selected ? '✓' : letter}
                          </span>
                          <span className="text-sm font-semibold">
                            Option {letter}{' '}
                            <span className="text-xs font-normal opacity-60">
                              ({OPTION_NUMBER_ALIAS[letter]})
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <DarkNumericalKeypad
                  value={
                    activeQ.response?.type === 'numerical'
                      ? activeQ.response.value
                      : ''
                  }
                  onChange={(v) => onSetResponse({ type: 'numerical', value: v })}
                />
              )}
            </div>
          </div>
        </div>

        {/* RIGHT QUESTION PALETTE CARD */}
        {(!isPaletteCollapsed || showPaletteMobile) && (
          <aside
            className={`${
              showPaletteMobile
                ? 'fixed inset-y-0 right-0 z-40 w-80 shadow-2xl rounded-none'
                : 'hidden lg:flex w-72 xl:w-[300px] flex-shrink-0 rounded-3xl'
            } card-elevated flex flex-col overflow-hidden`}
          >
            {/* Header */}
            <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-2 flex-shrink-0 bg-white/[0.03]">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#EDF1F5] truncate">
                  {paletteScope === 'ALL'
                    ? 'ALL SUBJECTS'
                    : activeSubject?.name ?? 'QUESTIONS'}
                </span>
                <span className="text-[11px] font-mono text-[#9AA8AA] flex-shrink-0">
                  {paletteQuestions.length} Qs
                </span>
              </div>

              <div className="flex items-center gap-1">
                {(['SUBJECT', 'ALL'] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => onSetPaletteScope(sc)}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors ${
                      paletteScope === sc ||
                      (paletteScope === 'SECTION' && sc === 'SUBJECT')
                        ? 'bg-gradient-purple text-[#181E28]'
                        : 'bg-[#181E28] text-[#9AA8AA] hover:text-[#EDF1F5]'
                    }`}
                  >
                    {sc === 'SUBJECT' ? 'Sub' : 'All'}
                  </button>
                ))}
                {showPaletteMobile && (
                  <button
                    type="button"
                    onClick={() => onSetShowPaletteMobile(false)}
                    className="lg:hidden ml-1 px-1.5 py-0.5 rounded bg-rose-600/80 text-white text-[10px] font-bold"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            {/* 5-Column Clean Number Grid (Twinkle tile elevation) */}
            <div className="flex-1 overflow-y-auto p-4">
              <div className="grid grid-cols-5 gap-2">
                {paletteQuestions.map((q) => {
                  const isActive = q.qNum === session.activeQNum;
                  let btnCls =
                    'card-inset text-[#9AA8AA] hover:border-[#D2AA85]/60';
                  if (q.status === 'NOT_ANSWERED') {
                    btnCls =
                      'bg-[#2E2025] border-[#C96863]/60 text-[#F5B7B3]';
                  } else if (q.status === 'ANSWERED') {
                    btnCls =
                      'bg-[#1B3532] border-[#3E9E7F]/70 text-[#96E6C6]';
                  } else if (q.status === 'MARKED_FOR_REVIEW') {
                    btnCls =
                      'bg-gradient-to-br from-[#E5C4A6]/25 to-[#B88B67]/15 border-[#D2AA85] text-[#F0D9C5]';
                  } else if (q.status === 'ANSWERED_AND_MARKED_FOR_REVIEW') {
                    btnCls =
                      'bg-[#1B3532] border-[#D2AA85] text-[#96E6C6]';
                  }

                  return (
                    <button
                      key={q.qNum}
                      type="button"
                      onClick={() => {
                        onNavigateQuestion(q.qNum);
                        onSetShowPaletteMobile(false);
                      }}
                      className={`relative h-9 rounded-lg border font-mono text-xs font-bold flex items-center justify-center transition-all ${btnCls} ${
                        isActive
                          ? 'ring-2 ring-[#E5C4A6] border-[#E5C4A6] text-white scale-[1.03]'
                          : ''
                      }`}
                    >
                      {q.qNum}
                      {q.status === 'ANSWERED_AND_MARKED_FOR_REVIEW' && (
                        <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[#E5C4A6] ring-2 ring-[#202834]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Vertical 5-Item Legend + Total Answered Footer */}
            <div className="px-4 py-3 border-t border-[#38465A] space-y-2 text-[11px] flex-shrink-0 bg-[#1B222D]">
              <div className="flex items-center justify-between text-[#9AA8AA]">
                <span className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#181E28] border border-[#3E4E62]" />
                  <span>Not Visited</span>
                </span>
                <span className="font-mono font-bold text-[#EDF1F5]">
                  {paletteCounts.notVisited}
                </span>
              </div>

              <div className="flex items-center justify-between text-[#9AA8AA]">
                <span className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#2E2025] border border-[#C96863]/70" />
                  <span>Not Answered</span>
                </span>
                <span className="font-mono font-bold text-[#EDF1F5]">
                  {paletteCounts.notAnswered}
                </span>
              </div>

              <div className="flex items-center justify-between text-[#9AA8AA]">
                <span className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#1B3532] border border-[#3E9E7F]" />
                  <span>Answered</span>
                </span>
                <span className="font-mono font-bold text-[#EDF1F5]">
                  {paletteCounts.answered}
                </span>
              </div>

              <div className="flex items-center justify-between text-[#9AA8AA]">
                <span className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#3A2E25] border border-[#D2AA85]" />
                  <span>Marked for Review</span>
                </span>
                <span className="font-mono font-bold text-[#EDF1F5]">
                  {paletteCounts.marked}
                </span>
              </div>

              <div className="flex items-center justify-between text-[#9AA8AA]">
                <span className="flex items-center gap-2">
                  <span className="relative w-2.5 h-2.5 rounded-sm bg-[#1B3532] border border-[#D2AA85]">
                    <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-[#E5C4A6]" />
                  </span>
                  <span>Answered &amp; Marked</span>
                </span>
                <span className="font-mono font-bold text-[#EDF1F5]">
                  {paletteCounts.answeredMarked}
                </span>
              </div>
            </div>

            <div className="px-4 py-3 border-t border-[#38465A] flex items-center justify-between text-xs bg-[#252E3C] flex-shrink-0">
              <span className="text-[#9AA8AA]">Total Answered:</span>
              <span className="font-mono font-extrabold text-[#E8CCB0]">
                {overallAnswered} <span className="text-[#9AA8AA] font-normal">/ {paper.totalQuestions}</span>
              </span>
            </div>
          </aside>
        )}
      </div>

      {/* ================= 4. BOTTOM STICKY ACTION BAR ================= */}
      <footer className="relative z-20 h-14 px-3 sm:px-6 bg-[#0B1920]/85 backdrop-blur-md border-t border-white/10 flex items-center justify-between gap-2 flex-shrink-0">
        {/* Left: Clear, Mark, Mark & Next */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClearResponse}
            className="px-3.5 py-1.5 rounded-lg bg-[#252E3D] hover:bg-[#323F52] border border-[#3E4E62] text-xs sm:text-sm font-medium text-[#DCE4EC] transition-colors"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={onToggleMarkCurrent}
            className={`px-3.5 py-1.5 rounded-lg border text-xs sm:text-sm font-medium transition-colors flex items-center gap-1.5 ${
              isCurrentMarked
                ? 'bg-[#D2AA85]/20 border-[#D2AA85] text-[#F0D9C5]'
                : 'bg-[#252E3D] hover:bg-[#323F52] border-[#3E4E62] text-[#DCE4EC]'
            }`}
          >
            <span>⚑</span>
            <span>{isCurrentMarked ? 'Unmark' : 'Mark'}</span>
          </button>
          <button
            type="button"
            onClick={onMarkAndNext}
            className="px-3.5 sm:px-4 py-1.5 rounded-lg bg-[#D2AA85]/18 hover:bg-[#D2AA85]/30 border border-[#D2AA85]/70 text-xs sm:text-sm font-semibold text-[#E8CCB0] transition-colors"
          >
            Mark &amp; Next
          </button>
        </div>

        {/* Center: Subtle Keyboard Hint */}
        <div className="hidden md:flex items-center gap-2 text-[11px] font-mono text-[#9AA8AA]/80">
          <span>← / → nav</span>
          <span>·</span>
          <span>1–4 / A–D select</span>
        </div>

        {/* Right: Prev + Next > (Twinkle luminous champagne gradient button) */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={session.activeQNum <= 1}
            onClick={() =>
              session.activeQNum > 1 &&
              onNavigateQuestion(session.activeQNum - 1)
            }
            className="px-3.5 py-1.5 rounded-lg bg-[#252E3D] hover:bg-[#323F52] border border-[#3E4E62] text-xs sm:text-sm font-medium text-[#DCE4EC] disabled:opacity-40 transition-colors"
          >
            ‹ Prev
          </button>
          <button
            type="button"
            onClick={onSaveAndNext}
            className="px-4 sm:px-5 py-1.5 rounded-lg bg-gradient-purple hover:brightness-105 text-[#181E28] text-xs sm:text-sm font-extrabold shadow-glow-purple transition-all"
          >
            Next ›
          </button>
        </div>
      </footer>
    </div>
  );
}
