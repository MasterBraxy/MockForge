// ============================================================
// Exam Interface — Authentic NTA / JEE (Advanced) CBT UI
// Matches official NTA exam layout with 1-click Light & Dark modes
// ============================================================

import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
} from 'react';
import { useAppContext } from '../context/AppContext';
import * as pdfjsLib from 'pdfjs-dist';
import {
  getQuestionImage,
  getConstantsImage,
  saveSession,
  getPaperPdf,
  getAnswerKey,
  saveResult,
} from '../services/dbService';
import { evaluateFullTest } from '../utils/markingEngine';
import {
  QuestionState,
  QuestionStatus,
  UserResponse,
  PaperMetadata,
} from '../types';

// ---- Sub-components ----

function CountdownTimer({
  endMs,
  isPaused,
  onExpire,
}: {
  endMs: number;
  isPaused: boolean;
  onExpire: () => void;
}) {
  const [remaining, setRemaining] = useState(Math.max(0, endMs - Date.now()));
  const expired = useRef(false);

  useEffect(() => {
    if (isPaused) return;
    const id = setInterval(() => {
      const r = Math.max(0, endMs - Date.now());
      setRemaining(r);
      if (r <= 0 && !expired.current) {
        expired.current = true;
        onExpire();
      }
    }, 500);
    return () => clearInterval(id);
  }, [endMs, isPaused, onExpire]);

  const h = Math.floor(remaining / 3600000);
  const m = Math.floor((remaining % 3600000) / 60000);
  const s = Math.floor((remaining % 60000) / 1000);
  const fmt = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;

  const timeColor =
    remaining < 300000
      ? 'text-red-400 animate-pulse'
      : remaining < 900000
      ? 'text-amber-300'
      : 'text-white';

  return (
    <span className={`font-mono font-bold tracking-wider ${timeColor}`}>
      {fmt}
    </span>
  );
}

function NtaOptionRow({
  letter,
  selected,
  multi,
  isDark,
  onClick,
}: {
  letter: string;
  selected: boolean;
  multi: boolean;
  isDark: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg border text-left transition-all ${
        selected
          ? isDark
            ? 'border-brand-teal bg-brand-teal/15 text-white shadow-sm'
            : 'border-[#1565C0] bg-[#E8F1FC] text-[#0A2647] shadow-sm'
          : isDark
          ? 'border-[#2B3750] bg-[#161E2E] text-slate-200 hover:border-brand-purple/70 hover:bg-[#1C263B]'
          : 'border-slate-300 bg-white text-slate-800 hover:border-[#1565C0]/60 hover:bg-slate-50'
      }`}
    >
      {/* Square checkbox for Multi-Correct / Circular radio for Single Correct */}
      <span
        className={`w-5 h-5 flex-shrink-0 flex items-center justify-center border-2 text-xs font-bold transition-colors ${
          multi ? 'rounded' : 'rounded-full'
        } ${
          selected
            ? isDark
              ? 'border-brand-teal bg-brand-teal text-brand-navy'
              : 'border-[#1565C0] bg-[#1565C0] text-white'
            : isDark
            ? 'border-slate-500 bg-transparent'
            : 'border-slate-400 bg-white'
        }`}
      >
        {selected ? (multi ? '✓' : '●') : ''}
      </span>
      <span className="font-semibold text-sm sm:text-base">({letter}) Option {letter}</span>
    </button>
  );
}

function NumericalKeypad({
  value,
  isDark,
  onChange,
}: {
  value: string;
  isDark: boolean;
  onChange: (v: string) => void;
}) {
  const handleKey = (k: string) => {
    if (k === 'C') {
      onChange('');
      return;
    }
    if (k === '⌫') {
      onChange(value.slice(0, -1));
      return;
    }
    if (k === '-') {
      if (value.startsWith('-')) onChange(value.slice(1));
      else onChange('-' + value);
      return;
    }
    if (k === '.' && value.includes('.')) return;
    if (value === '0' && k !== '.') {
      onChange(k);
      return;
    }
    onChange(value + k);
  };

  return (
    <div className="space-y-3 max-w-xs mx-auto">
      <div className="text-xs font-semibold uppercase tracking-wide text-center opacity-70">
        Virtual Numerical Keypad
      </div>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full rounded-lg border-2 px-4 py-2.5 text-xl font-mono text-center focus:outline-none ${
          isDark
            ? 'bg-[#0D131F] border-brand-purple text-white'
            : 'bg-white border-[#1565C0] text-slate-900'
        }`}
        placeholder="Enter numerical value…"
      />
      <div className="grid grid-cols-3 gap-2">
        {['7', '8', '9', '4', '5', '6', '1', '2', '3', '-', '0', '.'].map((k) => (
          <button
            type="button"
            key={k}
            className={`py-2.5 rounded-lg font-mono text-base font-bold border transition-all active:scale-95 ${
              isDark
                ? 'bg-[#1D273B] border-[#2E3C59] text-white hover:bg-brand-purple hover:border-brand-purple'
                : 'bg-slate-100 border-slate-300 text-slate-900 hover:bg-[#1565C0] hover:text-white hover:border-[#1565C0]'
            }`}
            onClick={() => handleKey(k)}
          >
            {k}
          </button>
        ))}
        <button
          type="button"
          className={`col-span-2 py-2.5 rounded-lg text-sm font-semibold border transition-all ${
            isDark
              ? 'bg-[#1D273B] border-[#2E3C59] text-slate-200 hover:bg-slate-700'
              : 'bg-slate-200 border-slate-300 text-slate-800 hover:bg-slate-300'
          }`}
          onClick={() => handleKey('⌫')}
        >
          ⌫ Backspace
        </button>
        <button
          type="button"
          className={`py-2.5 rounded-lg text-sm font-bold border transition-all ${
            isDark
              ? 'bg-red-900/40 border-red-500/40 text-red-300 hover:bg-red-700 hover:text-white'
              : 'bg-red-50 border-red-300 text-red-700 hover:bg-red-600 hover:text-white'
          }`}
          onClick={() => handleKey('C')}
        >
          Clear All
        </button>
      </div>
    </div>
  );
}

function PaletteBadge({
  qNum,
  status,
  isActive,
  isDark,
  onClick,
}: {
  qNum: number;
  status: QuestionStatus;
  isActive: boolean;
  isDark: boolean;
  onClick: () => void;
}) {
  const activeRing = isActive
    ? isDark
      ? 'ring-2 ring-white ring-offset-2 ring-offset-[#111827] scale-110 z-10'
      : 'ring-2 ring-[#0A2647] ring-offset-1 scale-110 z-10'
    : '';

  // Match official NTA shapes from the reference image
  if (status === 'ANSWERED') {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`relative w-10 h-9 flex items-center justify-center font-bold text-xs text-white transition-transform hover:scale-105 ${activeRing}`}
      >
        <span className="absolute inset-0 bg-[#15803D] nta-pentagon-up shadow-sm" />
        <span className="relative z-10 pt-0.5">{qNum}</span>
      </button>
    );
  }

  if (status === 'NOT_ANSWERED') {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`relative w-10 h-9 flex items-center justify-center font-bold text-xs text-white transition-transform hover:scale-105 ${activeRing}`}
      >
        <span className="absolute inset-0 bg-[#DC2626] nta-pentagon-down shadow-sm" />
        <span className="relative z-10 pb-0.5">{qNum}</span>
      </button>
    );
  }

  if (status === 'MARKED_FOR_REVIEW') {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`relative w-10 h-9 flex items-center justify-center font-bold text-xs text-white transition-transform hover:scale-105 ${activeRing}`}
      >
        <span className="absolute inset-0 bg-[#7C3AED] nta-pentagon-up shadow-sm" />
        <span className="relative z-10 pt-0.5">{qNum}</span>
      </button>
    );
  }

  if (status === 'ANSWERED_AND_MARKED_FOR_REVIEW') {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`relative w-10 h-9 flex items-center justify-center font-bold text-xs text-white transition-transform hover:scale-105 ${activeRing}`}
      >
        <span className="absolute inset-0 rounded-full bg-[#7C3AED] shadow-sm" />
        <span className="relative z-10">{qNum}</span>
        <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#16A34A] border border-white flex items-center justify-center text-[8px] font-black z-20">
          ✓
        </span>
      </button>
    );
  }

  // NOT_VISITED
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-10 h-9 rounded-md font-bold text-xs border transition-transform hover:scale-105 ${
        isDark
          ? 'bg-[#263147] border-[#3B4A68] text-slate-200'
          : 'bg-[#E5E7EB] border-[#CBD5E1] text-slate-800'
      } ${activeRing}`}
    >
      {qNum}
    </button>
  );
}

function QuestionPalette({
  questions,
  paper,
  activeQNum,
  activeSubject,
  isDark,
  onSelect,
  onSubmit,
}: {
  questions: QuestionState[];
  paper: PaperMetadata;
  activeQNum: number;
  activeSubject: string;
  isDark: boolean;
  onSelect: (n: number) => void;
  onSubmit: () => void;
}) {
  const sub = paper.subjects.find((s) => s.name === activeSubject) ?? paper.subjects[0];
  const subQuestions = questions.filter(
    (q) => q.qNum >= sub.questionRange.start && q.qNum <= sub.questionRange.end
  );

  const counts = {
    notVisited: questions.filter((q) => q.status === 'NOT_VISITED').length,
    notAnswered: questions.filter((q) => q.status === 'NOT_ANSWERED').length,
    answered: questions.filter((q) => q.status === 'ANSWERED').length,
    marked: questions.filter((q) => q.status === 'MARKED_FOR_REVIEW').length,
    answeredMarked: questions.filter((q) => q.status === 'ANSWERED_AND_MARKED_FOR_REVIEW').length,
  };

  const pad2 = (n: number) => String(n).padStart(2, '0');

  return (
    <div
      className={`flex flex-col h-full border-l select-none ${
        isDark
          ? 'bg-[#111827] border-[#25324B] text-slate-200'
          : 'bg-[#F3F5F8] border-slate-300 text-slate-800'
      }`}
    >
      {/* Palette Header */}
      <div
        className={`px-3.5 py-2 border-b flex items-center justify-between font-bold text-sm ${
          isDark
            ? 'bg-[#172033] border-[#25324B] text-white'
            : 'bg-[#E6EAF0] border-slate-300 text-slate-800'
        }`}
      >
        <span>Question Palette</span>
        <span className="text-[11px] font-mono opacity-75">
          {counts.answered + counts.answeredMarked}/{questions.length}
        </span>
      </div>

      {/* Authentic 5-State NTA Legend */}
      <div
        className={`p-3 border-b space-y-2 text-xs ${
          isDark ? 'bg-[#0F172A]/60 border-[#25324B]' : 'bg-white border-slate-300'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <span
            className={`w-7 h-6 rounded flex items-center justify-center text-[11px] font-bold border ${
              isDark
                ? 'bg-[#263147] border-[#3B4A68] text-slate-200'
                : 'bg-[#D1D5DB] border-slate-400 text-slate-800'
            }`}
          >
            {pad2(counts.notVisited)}
          </span>
          <span className="font-medium">Not Visited</span>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="relative w-7 h-6 flex items-center justify-center text-[11px] font-bold text-white">
            <span className="absolute inset-0 bg-[#DC2626] nta-pentagon-down" />
            <span className="relative z-10 pb-0.5">{pad2(counts.notAnswered)}</span>
          </span>
          <span className="font-medium">Not Answered</span>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="relative w-7 h-6 flex items-center justify-center text-[11px] font-bold text-white">
            <span className="absolute inset-0 bg-[#15803D] nta-pentagon-up" />
            <span className="relative z-10 pt-0.5">{pad2(counts.answered)}</span>
          </span>
          <span className="font-medium">Answered</span>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="relative w-7 h-6 flex items-center justify-center text-[11px] font-bold text-white">
            <span className="absolute inset-0 bg-[#7C3AED] nta-pentagon-up" />
            <span className="relative z-10 pt-0.5">{pad2(counts.marked)}</span>
          </span>
          <span className="font-medium">Marked for Review</span>
        </div>

        <div className="flex items-start gap-2.5">
          <span className="relative w-7 h-6 flex items-center justify-center text-[11px] font-bold text-white flex-shrink-0">
            <span className="absolute inset-0 rounded-full bg-[#7C3AED]" />
            <span className="relative z-10">{pad2(counts.answeredMarked)}</span>
            <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#16A34A] border border-white flex items-center justify-center text-[7px] z-20">
              ✓
            </span>
          </span>
          <span className="font-medium leading-tight">
            Answered &amp; Marked for Review{' '}
            <span className="block text-[10px] opacity-70">(will be evaluated)</span>
          </span>
        </div>
      </div>

      {/* Subject Banner inside Palette */}
      <div
        className={`px-3.5 py-2 text-xs font-bold uppercase tracking-wide border-b ${
          isDark
            ? 'bg-[#162947] border-[#25324B] text-brand-teal'
            : 'bg-[#D7E6F7] border-slate-300 text-[#0F2F56]'
        }`}
      >
        {sub.name} · Choose a Question
      </div>

      {/* Number Grid */}
      <div className="flex-1 overflow-y-auto p-3.5">
        <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 place-items-center">
          {subQuestions.map((q) => (
            <PaletteBadge
              key={q.qNum}
              qNum={q.qNum}
              status={q.status}
              isActive={q.qNum === activeQNum}
              isDark={isDark}
              onClick={() => onSelect(q.qNum)}
            />
          ))}
        </div>
      </div>

      {/* Bottom SUBMIT Button (Matches official NTA bottom-right Submit) */}
      <div
        className={`p-3 border-t ${
          isDark ? 'bg-[#172033] border-[#25324B]' : 'bg-[#E6EAF0] border-slate-300'
        }`}
      >
        <button
          type="button"
          onClick={onSubmit}
          className={`w-full py-2.5 rounded-md font-bold text-sm uppercase tracking-wider transition-all shadow-sm ${
            isDark
              ? 'bg-[#1D6FA5] hover:bg-[#2384C4] text-white'
              : 'bg-[#5B8DB8] hover:bg-[#1565C0] text-white'
          }`}
        >
          SUBMIT
        </button>
      </div>
    </div>
  );
}

// ---- Main Exam View ----
export default function ExamView() {
  const { state, dispatch, updateQuestion, navigateToQuestion, updateSettings } = useAppContext();
  const session = state.activeSession!;
  const paper = state.activePaper!;
  const isDark = state.settings.theme === 'DARK';

  const [questionImageUrl, setQuestionImageUrl] = useState<string | null>(null);
  const [imageLoading, setImageLoading] = useState(true);
  const [constantsImageUrl, setConstantsImageUrl] = useState<string | null>(null);
  const [showConstants, setShowConstants] = useState(false);
  const [showScheme, setShowScheme] = useState(false);
  const [showSourcePdf, setShowSourcePdf] = useState(false);
  const [showFullQuestion, setShowFullQuestion] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [showPaletteMobile, setShowPaletteMobile] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const activeQ = session.questions.find((q) => q.qNum === session.activeQNum)!;
  const activeSubjectObj = useMemo(
    () =>
      paper.subjects.find((s) => s.name === session.activeSubjectName) ?? paper.subjects[0],
    [paper.subjects, session.activeSubjectName]
  );
  const sectionInfo = useMemo(
    () => getSectionInfo(session.activeQNum, paper),
    [session.activeQNum, paper]
  );

  // Reset scroll when switching questions
  useEffect(() => {
    scrollContainerRef.current?.scrollTo({ top: 0 });
    setShowFullQuestion(false);
  }, [session.activeQNum]);

  // Close Full-Question Lightbox on Escape
  useEffect(() => {
    if (!showFullQuestion) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowFullQuestion(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showFullQuestion]);

  // Load question image
  useEffect(() => {
    let active = true;
    setImageLoading(true);
    setQuestionImageUrl(null);
    getQuestionImage(paper.id, session.activeQNum)
      .then((img) => {
        if (!active) return;
        if (img) setQuestionImageUrl(URL.createObjectURL(img.blob));
        setImageLoading(false);
      })
      .catch(() => {
        if (active) setImageLoading(false);
      });
    return () => {
      active = false;
    };
  }, [paper.id, session.activeQNum]);

  // Load constants image once
  useEffect(() => {
    if (paper.constantsPageIndex !== undefined) {
      getConstantsImage(paper.id).then((blob) => {
        if (blob) setConstantsImageUrl(URL.createObjectURL(blob));
      });
    }
  }, [paper.id, paper.constantsPageIndex]);

  // Mark as NOT_ANSWERED on first visit
  useEffect(() => {
    if (activeQ.status === 'NOT_VISITED') {
      updateQuestion({
        ...activeQ,
        status: 'NOT_ANSWERED',
        lastViewedAt: Date.now(),
      });
    } else {
      updateQuestion({ ...activeQ, lastViewedAt: Date.now() });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.activeQNum]);

  // Track time spent — save when leaving question
  const prevQNum = useRef(session.activeQNum);
  useEffect(() => {
    if (prevQNum.current !== session.activeQNum) {
      const prev = session.questions.find((q) => q.qNum === prevQNum.current);
      if (prev?.lastViewedAt) {
        updateQuestion({
          ...prev,
          timeSpentMs: prev.timeSpentMs + (Date.now() - prev.lastViewedAt),
          lastViewedAt: undefined,
        });
      }
      prevQNum.current = session.activeQNum;
    }
  }, [session.activeQNum, session.questions, updateQuestion]);

  const setResponse = useCallback(
    (resp: UserResponse) => {
      if (activeQ.status === 'ANSWERED_AND_MARKED_FOR_REVIEW') {
        updateQuestion({ ...activeQ, response: resp });
      } else {
        updateQuestion({ ...activeQ, response: resp, status: 'ANSWERED' });
      }
    },
    [activeQ, updateQuestion]
  );

  // Keyboard shortcuts (A/B/C/D for single correct)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const key = e.key.toUpperCase();
      if (
        ['A', 'B', 'C', 'D'].includes(key) &&
        (sectionInfo?.section.questionType === 'SINGLE_CORRECT' ||
          sectionInfo?.section.questionType === 'MATCHING_LIST')
      ) {
        setResponse({ type: 'single', value: key });
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [sectionInfo, setResponse]);

  const handleMultiToggle = (letter: string) => {
    const current = activeQ.response?.type === 'multi' ? activeQ.response.values : [];
    const next = current.includes(letter)
      ? current.filter((v) => v !== letter)
      : [...current, letter];
    setResponse({ type: 'multi', values: next });
  };

  const saveAndNext = (markForReview = false, markWithoutSaving = false) => {
    let newStatus: QuestionStatus;
    if (markWithoutSaving) {
      // Purple Mark for Review & Next (official NTA behavior: marks question regardless or clears saved highlight if unattempted)
      newStatus = 'MARKED_FOR_REVIEW';
    } else if (markForReview) {
      newStatus = hasResponse(activeQ.response)
        ? 'ANSWERED_AND_MARKED_FOR_REVIEW'
        : 'MARKED_FOR_REVIEW';
    } else {
      newStatus = hasResponse(activeQ.response) ? 'ANSWERED' : 'NOT_ANSWERED';
    }

    updateQuestion({ ...activeQ, status: newStatus });

    const nextQ = session.activeQNum < paper.totalQuestions ? session.activeQNum + 1 : 1;
    navigateToQuestion(nextQ);
  };

  const clearResponse = () => {
    updateQuestion({ ...activeQ, response: undefined, status: 'NOT_ANSWERED' });
  };

  const handleConfirmExit = async () => {
    await saveSession(session);
    setShowExitConfirm(false);
    dispatch({ type: 'SET_VIEW', view: 'TESTS' });
  };

  const submitExam = async () => {
    if (!confirm('Are you sure you want to submit the exam? This cannot be undone.')) return;
    const now = Date.now();
    const finalQuestions = session.questions.map((q) => {
      if (q.qNum === activeQ.qNum && q.lastViewedAt) {
        return {
          ...q,
          timeSpentMs: q.timeSpentMs + (now - q.lastViewedAt),
          lastViewedAt: undefined,
        };
      }
      return q;
    });

    const submittedSession = {
      ...session,
      questions: finalQuestions,
      submittedAt: now,
    };
    await saveSession(submittedSession);

    const savedKey = await getAnswerKey(paper.id);
    if (savedKey && savedKey.entries.length > 0) {
      const result = evaluateFullTest(
        submittedSession.id,
        paper.id,
        submittedSession.questions,
        savedKey.entries,
        paper
      );
      await saveResult(result);
      dispatch({ type: 'SUBMIT_EXAM' });
      dispatch({ type: 'SET_VIEW', view: 'RESULTS' });
      return;
    }

    dispatch({ type: 'SUBMIT_EXAM' });
  };

  const endMs = session.startedAt + session.pausedMs + paper.durationMinutes * 60 * 1000;

  return (
    <div
      className={`h-screen flex flex-col overflow-hidden ${
        isDark ? 'bg-[#0B111D] text-slate-100' : 'bg-[#F8FAFC] text-slate-900'
      }`}
    >
      {/* ================= 1. TOP MOCKFORGE CBT HEADER BAR ================= */}
      <header
        className={`flex items-center justify-between px-3 sm:px-5 py-1.5 border-b gap-3 flex-shrink-0 ${
          isDark
            ? 'bg-[#0F172A] border-[#25324B]'
            : 'bg-white border-slate-300'
        }`}
      >
        {/* Left: Back Button + MockForge Brand Badge */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setShowExitConfirm(true)}
            className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold border transition-all flex items-center gap-1 flex-shrink-0 ${
              isDark
                ? 'bg-[#161E2E] border-[#2B3750] text-slate-200 hover:border-red-400/70 hover:text-red-300'
                : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-red-50 hover:border-red-300 hover:text-red-700'
            }`}
            title="Go back to Tests Database"
          >
            <span>←</span>
            <span>Back</span>
          </button>

          <div className="w-8 h-8 rounded-xl bg-gradient-brand flex items-center justify-center shadow-glow-purple flex-shrink-0">
            <svg className="w-4 h-4 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <div className="leading-tight hidden md:block">
            <div
              className={`text-sm font-black tracking-tight ${
                isDark ? 'text-white' : 'text-[#0A2647]'
              }`}
            >
              MOCK<span className="text-brand-purple-light">FORGE</span>
            </div>
            <div className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-brand-teal text-brand-navy inline-block">
              CBT Simulator
            </div>
          </div>
        </div>

        {/* Center: Dark-Navy Rounded Pill Banner */}
        <div
          className={`px-4 sm:px-8 py-1.5 rounded-xl text-center border max-w-md min-w-0 flex-1 sm:flex-initial ${
            isDark
              ? 'bg-[#081529] border-brand-purple/40 shadow-glow-purple'
              : 'bg-[#0A2647] border-[#0A2647] text-white shadow-sm'
          }`}
        >
          <div className="text-xs sm:text-sm font-bold text-white truncate">
            {paper.title}
          </div>
          <div className="text-[10px] uppercase tracking-wider text-blue-200/80 font-semibold hidden sm:block">
            {paper.examType === 'JEE_ADVANCED'
              ? 'JEE (Advanced) · MockForge CBT'
              : 'JEE (Main) · MockForge CBT'}
          </div>
        </div>

        {/* Right: Candidate Info + Remaining Time Box + Theme Switch + Controls */}
        <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
          {/* Theme Switch (Light CBT <-> Dark CBT) */}
          <button
            type="button"
            onClick={() => updateSettings({ theme: isDark ? 'LIGHT' : 'DARK' })}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all flex items-center gap-1.5 ${
              isDark
                ? 'bg-[#1D273B] border-[#334366] text-amber-300 hover:border-amber-400'
                : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
            }`}
            title={isDark ? 'Switch to Light CBT Theme' : 'Switch to Dark CBT Theme'}
          >
            <span>{isDark ? '☀' : '🌙'}</span>
            <span className="hidden xl:inline">{isDark ? 'Light CBT' : 'Dark CBT'}</span>
          </button>

          {constantsImageUrl && (
            <button
              type="button"
              onClick={() => setShowConstants(true)}
              className={`hidden sm:inline-flex px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${
                isDark
                  ? 'bg-[#161E2E] border-[#2B3750] text-slate-200 hover:border-brand-teal'
                  : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
              }`}
            >
              📐 Constants
            </button>
          )}

          <button
            type="button"
            onClick={() => dispatch({ type: 'PAUSE_RESUME' })}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${
              isDark
                ? 'bg-[#161E2E] border-[#2B3750] text-slate-200 hover:border-brand-purple'
                : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
            }`}
            title={session.isPaused ? 'Resume timer' : 'Pause timer'}
          >
            {session.isPaused ? '▶ Resume' : '⏸'}
          </button>

          {/* Candidate Name + Remaining Time Pill */}
          <div className="flex items-center gap-2">
            <div className="text-right leading-tight">
              <div className="text-[11px] hidden lg:block">
                <span className="opacity-70">Subject: </span>
                <span className="font-bold">{session.activeSubjectName}</span>
              </div>
              <div
                className={`mt-0.5 px-2.5 py-1 rounded-md text-xs flex items-center gap-1.5 ${
                  isDark ? 'bg-[#081529] border border-[#2B3750] text-slate-300' : 'bg-[#0A2647] text-slate-200'
                }`}
              >
                <span className="hidden sm:inline text-[11px]">Remaining Time:</span>
                <CountdownTimer
                  endMs={endMs}
                  isPaused={session.isPaused}
                  onExpire={submitExam}
                />
              </div>
            </div>

            {/* Candidate Avatar */}
            <div
              className={`hidden sm:flex w-9 h-10 rounded border items-center justify-center text-sm font-bold flex-shrink-0 ${
                isDark
                  ? 'bg-[#1D273B] border-[#334366] text-brand-teal'
                  : 'bg-slate-100 border-slate-300 text-[#0A2647]'
              }`}
              title="Candidate Profile"
            >
              <svg className="w-5 h-5 opacity-80" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z" />
              </svg>
            </div>
          </div>
        </div>
      </header>

      {/* ================= 2. BLUE SUBJECT TABS + ZOOM / LANGUAGE BAR ================= */}
      <div
        className={`flex items-center justify-between px-3 sm:px-4 pt-1.5 flex-shrink-0 ${
          isDark ? 'bg-[#0C1D36]' : 'bg-[#0F2F56]'
        }`}
      >
        {/* Subject Tabs */}
        <div className="flex items-end gap-1.5 overflow-x-auto">
          {paper.subjects.map((sub) => {
            const answered = session.questions.filter(
              (q) =>
                q.qNum >= sub.questionRange.start &&
                q.qNum <= sub.questionRange.end &&
                (q.status === 'ANSWERED' || q.status === 'ANSWERED_AND_MARKED_FOR_REVIEW')
            ).length;
            const total = sub.questionRange.end - sub.questionRange.start + 1;
            const isActive = session.activeSubjectName === sub.name;

            return (
              <button
                type="button"
                key={sub.name}
                onClick={() => navigateToQuestion(sub.questionRange.start)}
                className={`px-4 sm:px-6 py-2 text-xs sm:text-sm font-bold rounded-t-md flex items-center gap-2 transition-all whitespace-nowrap ${
                  isActive
                    ? isDark
                      ? 'bg-[#111827] text-white border-t-2 border-brand-teal'
                      : 'bg-white text-[#0F2F56] shadow-sm'
                    : isDark
                    ? 'bg-[#173560] text-blue-200 hover:bg-[#1E447A]'
                    : 'bg-[#1D65B5] text-white hover:bg-[#2476D1]'
                }`}
              >
                <span>{sub.name}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${
                    answered === total
                      ? 'bg-[#16A34A] text-white'
                      : isActive
                      ? isDark
                        ? 'bg-[#1E293B] text-slate-300'
                        : 'bg-slate-200 text-slate-700'
                      : 'bg-black/20 text-white/90'
                  }`}
                >
                  {answered}/{total}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right: Zoom Controls + Mobile Palette Toggle */}
        <div className="flex items-center gap-2 pb-1.5">
          {/* - Q + Zoom Strip */}
          <div className="hidden sm:flex items-center rounded overflow-hidden border border-white/25 bg-white/10 text-white text-xs">
            <button
              type="button"
              onClick={() => setZoomScale((z) => Math.max(0.7, +(z - 0.1).toFixed(2)))}
              className="px-2.5 py-1 hover:bg-white/15 font-bold"
              title="Zoom Out Question"
            >
              −
            </button>
            <button
              type="button"
              onClick={() => setZoomScale(1)}
              className="px-2 py-1 border-x border-white/20 hover:bg-white/15 font-mono text-[11px]"
              title="Reset Zoom"
            >
              🔍 {Math.round(zoomScale * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoomScale((z) => Math.min(1.5, +(z + 0.1).toFixed(2)))}
              className="px-2.5 py-1 hover:bg-white/15 font-bold"
              title="Zoom In Question"
            >
              +
            </button>
          </div>

          {isDark && (
            <button
              type="button"
              onClick={() =>
                updateSettings({ invertQuestionImage: !state.settings.invertQuestionImage })
              }
              className={`hidden md:inline-flex px-2.5 py-1 rounded text-[11px] font-semibold border transition-colors ${
                state.settings.invertQuestionImage
                  ? 'bg-brand-teal text-brand-navy border-brand-teal'
                  : 'bg-white/10 text-blue-100 border-white/25 hover:bg-white/20'
              }`}
              title="Invert white paper crop for dark theme comfort"
            >
              {state.settings.invertQuestionImage ? 'Inverted Q' : 'Invert Q'}
            </button>
          )}

          <span className="hidden lg:inline text-xs text-blue-100/90 font-medium pl-1">
            Paper Language: <strong className="text-white">English</strong>
          </span>

          {/* Mobile Palette button */}
          <button
            type="button"
            onClick={() => setShowPaletteMobile((v) => !v)}
            className="lg:hidden px-2.5 py-1 rounded bg-white/15 text-white text-xs font-bold border border-white/25"
          >
            Palette
          </button>
        </div>
      </div>

      {/* ================= 3. SECTION SUB-TABS ROW ================= */}
      <div
        className={`px-3 sm:px-4 py-2 border-b flex items-center gap-2 overflow-x-auto flex-shrink-0 ${
          isDark
            ? 'bg-[#111827] border-[#25324B]'
            : 'bg-white border-slate-300'
        }`}
      >
        {activeSubjectObj?.sections.map((sec, idx) => {
          const isSecActive =
            session.activeQNum >= sec.questionRange.start &&
            session.activeQNum <= sec.questionRange.end;

          const typeLabel =
            sec.questionType === 'SINGLE_CORRECT'
              ? 'MCQ - Single Correct'
              : sec.questionType === 'MULTI_CORRECT'
              ? 'MCQ - One or More Correct'
              : sec.questionType === 'NUMERICAL'
              ? 'Numerical'
              : 'Matching List';

          return (
            <button
              type="button"
              key={`${sec.sectionName}-${idx}`}
              onClick={() => navigateToQuestion(sec.questionRange.start)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-bold border whitespace-nowrap transition-all ${
                isSecActive
                  ? isDark
                    ? 'bg-brand-purple/20 border-brand-purple text-white shadow-sm'
                    : 'bg-white border-2 border-[#0F2F56] text-[#0F2F56] shadow-sm'
                  : isDark
                  ? 'bg-[#1A2436] border-[#2B3750] text-slate-300 hover:border-slate-500'
                  : 'bg-[#F8FAFC] border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {sec.sectionName} ({typeLabel})
            </button>
          );
        })}
      </div>

      {/* ================= 4. MAIN SPLIT WORKSPACE (QUESTION + PALETTE) ================= */}
      <div className="flex flex-1 overflow-hidden relative">
        {/* Left Question Column (~75%) */}
        <div className="flex-1 flex flex-col overflow-hidden min-w-0">
          {/* Paused Notice Banner */}
          {session.isPaused && (
            <div className="bg-amber-500 text-slate-950 px-4 py-1.5 text-xs font-bold flex items-center justify-between">
              <span>⏸ Exam timer is currently paused.</span>
              <button
                type="button"
                onClick={() => dispatch({ type: 'PAUSE_RESUME' })}
                className="underline font-extrabold"
              >
                Resume Exam
              </button>
            </div>
          )}

          {/* Inner Question Card Frame */}
          <div className="flex-1 flex flex-col overflow-hidden p-2 sm:p-3">
            <div
              className={`flex-1 flex flex-col rounded-lg border overflow-hidden shadow-sm ${
                isDark
                  ? 'bg-[#131B2B] border-[#25324B]'
                  : 'bg-white border-slate-300'
              }`}
            >
              {/* Sub-header strip (e.g. PHYSICS - SECTION 2) */}
              <div
                className={`px-4 py-1.5 text-center text-xs font-bold uppercase tracking-wider border-b ${
                  isDark
                    ? 'bg-[#182235] border-[#25324B] text-slate-300'
                    : 'bg-[#EEF2F6] border-slate-300 text-slate-700'
                }`}
              >
                {session.activeSubjectName}
                {sectionInfo ? ` — ${sectionInfo.section.sectionName}` : ''}
              </div>

              {/* Blue Question Number Header Strip */}
              <div
                className={`px-4 py-2 flex items-center justify-between gap-2 flex-wrap ${
                  isDark ? 'bg-[#183358] text-white' : 'bg-[#165396] text-white'
                }`}
              >
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="text-sm sm:text-base font-extrabold">
                    Question No. {session.activeQNum}:
                  </span>
                  {sectionInfo && (
                    <>
                      <span
                        className={`text-xs px-2.5 py-0.5 rounded-full font-bold ${
                          isDark
                            ? 'bg-[#0F172A]/80 text-brand-teal border border-brand-teal/40'
                            : 'bg-white text-[#0A2647]'
                        }`}
                      >
                        +{sectionInfo.section.fullMarks} / {sectionInfo.section.negativeMarks}
                      </span>
                      <span
                        className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${
                          isDark
                            ? 'bg-[#0F172A]/70 text-slate-200 border border-white/15'
                            : 'bg-white text-[#0A2647]'
                        }`}
                      >
                        {sectionInfo.section.questionType === 'SINGLE_CORRECT'
                          ? 'Single Correct Type'
                          : sectionInfo.section.questionType === 'MULTI_CORRECT'
                          ? 'Multiple Correct Type'
                          : sectionInfo.section.questionType === 'NUMERICAL'
                          ? 'Numerical Value Type'
                          : 'Matching List Type'}
                      </span>
                      {sectionInfo.section.partialMarkingMode === 'JEE_ADV_PARTIAL' && (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-purple-600/80 text-white font-semibold">
                          Partial Marking
                        </span>
                      )}
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {questionImageUrl && (
                    <button
                      type="button"
                      onClick={() => setShowFullQuestion(true)}
                      className="px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-colors"
                      title="Open question in full-screen view"
                    >
                      🔍 Full View
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowScheme(true)}
                    className={`px-2.5 py-1 rounded text-xs font-bold flex items-center gap-1 transition-colors ${
                      isDark
                        ? 'bg-[#0F172A] text-slate-200 hover:bg-black/40'
                        : 'bg-[#E5E7EB] text-slate-800 hover:bg-white'
                    }`}
                    title="View Marking Scheme & Section Rules"
                  >
                    Help <span className="text-[11px]">?</span>
                  </button>
                </div>
              </div>

              {/* Scrollable Question Image + Options Body */}
              <div
                ref={scrollContainerRef}
                className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5"
              >
                {/* Question Image */}
                <div
                  className={`question-image-card rounded-xl p-3 border ${
                    isDark && state.settings.invertQuestionImage
                      ? 'bg-[#0B111D] border-[#25324B]'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  {imageLoading ? (
                    <div className="text-slate-400 p-10 text-center text-sm">
                      Loading question image…
                    </div>
                  ) : questionImageUrl ? (
                    <div className="overflow-x-auto">
                      <img
                        src={questionImageUrl}
                        alt={`Question ${session.activeQNum}`}
                        onClick={() => setShowFullQuestion(true)}
                        title="Click for full view"
                        className={`h-auto mx-auto block cursor-zoom-in transition-all ${
                          state.settings.invertQuestionImage ? 'invert hue-rotate-180' : ''
                        }`}
                        style={{
                          width: `${Math.round(740 * zoomScale)}px`,
                          maxWidth: zoomScale > 1 ? 'none' : '100%',
                          imageRendering: 'crisp-edges',
                        }}
                      />
                    </div>
                  ) : (
                    <div className="p-8 text-center space-y-3">
                      <p className="text-slate-600 font-medium text-sm">
                        Question image not found for Q{session.activeQNum}.
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowSourcePdf(true)}
                        className="px-4 py-2 bg-[#165396] hover:bg-[#1D65B5] text-white rounded-lg text-sm font-semibold"
                      >
                        View Source PDF Page
                      </button>
                    </div>
                  )}
                </div>

                {/* Options / Numerical Input */}
                <div className="max-w-3xl mx-auto">
                  {sectionInfo?.section.questionType === 'SINGLE_CORRECT' ||
                  sectionInfo?.section.questionType === 'MATCHING_LIST' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {['A', 'B', 'C', 'D'].map((letter) => (
                        <NtaOptionRow
                          key={letter}
                          letter={letter}
                          selected={
                            activeQ.response?.type === 'single' &&
                            activeQ.response.value === letter
                          }
                          multi={false}
                          isDark={isDark}
                          onClick={() =>
                            setResponse(
                              activeQ.response?.type === 'single' &&
                                activeQ.response.value === letter
                                ? { type: 'single', value: '' }
                                : { type: 'single', value: letter }
                            )
                          }
                        />
                      ))}
                    </div>
                  ) : sectionInfo?.section.questionType === 'MULTI_CORRECT' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {['A', 'B', 'C', 'D'].map((letter) => (
                        <NtaOptionRow
                          key={letter}
                          letter={letter}
                          selected={
                            activeQ.response?.type === 'multi' &&
                            activeQ.response.values.includes(letter)
                          }
                          multi={true}
                          isDark={isDark}
                          onClick={() => handleMultiToggle(letter)}
                        />
                      ))}
                    </div>
                  ) : sectionInfo?.section.questionType === 'NUMERICAL' ? (
                    <NumericalKeypad
                      value={
                        activeQ.response?.type === 'numerical'
                          ? activeQ.response.value
                          : ''
                      }
                      isDark={isDark}
                      onChange={(v) => setResponse({ type: 'numerical', value: v })}
                    />
                  ) : null}
                </div>
              </div>

              {/* Official Color-Coded Bottom Action Strip (inside card, exact screenshot colors) */}
              <div
                className={`px-4 py-3 border-t flex items-center justify-between gap-2 flex-wrap ${
                  isDark
                    ? 'bg-[#111827] border-[#25324B]'
                    : 'bg-[#F8FAFC] border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => saveAndNext(false, true)}
                    className="px-3.5 sm:px-4 py-2 rounded font-bold text-xs sm:text-sm uppercase tracking-wide bg-[#6D28D9] hover:bg-[#5B21B6] text-white shadow-sm transition-colors"
                  >
                    Mark for Review &amp; Next
                  </button>
                  <button
                    type="button"
                    onClick={clearResponse}
                    className={`px-3.5 sm:px-4 py-2 rounded font-bold text-xs sm:text-sm uppercase tracking-wide border transition-colors ${
                      isDark
                        ? 'bg-[#1D273B] border-[#334366] text-slate-200 hover:bg-slate-700'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Clear Response
                  </button>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => saveAndNext(true)}
                    className="px-3.5 sm:px-4 py-2 rounded font-bold text-xs sm:text-sm uppercase tracking-wide bg-[#EA580C] hover:bg-[#C2410C] text-white shadow-sm transition-colors"
                  >
                    Save &amp; Mark for Review
                  </button>
                  <button
                    type="button"
                    onClick={() => saveAndNext(false)}
                    className="px-5 py-2 rounded font-bold text-xs sm:text-sm uppercase tracking-wide bg-[#15803D] hover:bg-[#166534] text-white shadow-sm transition-colors"
                  >
                    Save &amp; Next
                  </button>
                </div>
              </div>
            </div>

            {/* Bottom < PREVIOUS   NEXT > Links (just like bottom-left of reference image) */}
            <div className="px-2 pt-2 pb-0.5 flex items-center justify-between text-xs font-bold">
              <div className="flex items-center gap-6">
                <button
                  type="button"
                  disabled={session.activeQNum <= 1}
                  onClick={() =>
                    session.activeQNum > 1 && navigateToQuestion(session.activeQNum - 1)
                  }
                  className={`flex items-center gap-1 uppercase tracking-wide disabled:opacity-40 ${
                    isDark
                      ? 'text-brand-teal hover:text-white'
                      : 'text-[#1565C0] hover:text-[#0A2647]'
                  }`}
                >
                  <span>&lt;</span> PREVIOUS
                </button>
                <button
                  type="button"
                  disabled={session.activeQNum >= paper.totalQuestions}
                  onClick={() =>
                    session.activeQNum < paper.totalQuestions &&
                    navigateToQuestion(session.activeQNum + 1)
                  }
                  className={`flex items-center gap-1 uppercase tracking-wide disabled:opacity-40 ${
                    isDark
                      ? 'text-brand-teal hover:text-white'
                      : 'text-[#1565C0] hover:text-[#0A2647]'
                  }`}
                >
                  NEXT <span>&gt;</span>
                </button>
              </div>

              <span className="text-[11px] opacity-60 hidden sm:inline font-mono">
                Q{session.activeQNum} / {paper.totalQuestions}
              </span>
            </div>
          </div>
        </div>

        {/* Right Palette Sidebar (Desktop 260-288px, Mobile Slide-over) */}
        <div
          className={`${
            showPaletteMobile
              ? 'fixed inset-y-0 right-0 z-40 w-72 shadow-2xl'
              : 'hidden lg:block w-64 xl:w-72 flex-shrink-0'
          }`}
        >
          {showPaletteMobile && (
            <button
              type="button"
              onClick={() => setShowPaletteMobile(false)}
              className="lg:hidden absolute top-2 right-2 z-50 px-2 py-0.5 rounded bg-red-600 text-white text-xs font-bold"
            >
              ✕
            </button>
          )}
          <QuestionPalette
            questions={session.questions}
            paper={paper}
            activeQNum={session.activeQNum}
            activeSubject={session.activeSubjectName}
            isDark={isDark}
            onSelect={(qNum) => {
              navigateToQuestion(qNum);
              setShowPaletteMobile(false);
            }}
            onSubmit={submitExam}
          />
        </div>
      </div>

      {/* Constants Modal */}
      {showConstants && constantsImageUrl && (
        <div className="modal-overlay" onClick={() => setShowConstants(false)}>
          <div
            className="bg-white rounded-2xl p-4 max-w-3xl w-full max-h-[90vh] overflow-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between mb-3">
              <h3 className="font-bold text-slate-800 text-lg">Important Constants</h3>
              <button onClick={() => setShowConstants(false)} className="text-slate-500 text-xl">
                ✕
              </button>
            </div>
            <img src={constantsImageUrl} alt="Constants" className="w-full h-auto" />
          </div>
        </div>
      )}

      {/* Marking Scheme / Help Modal */}
      {showScheme && (
        <div className="modal-overlay" onClick={() => setShowScheme(false)}>
          <div
            className="bg-exam-surface border border-exam-border rounded-2xl p-6 max-w-2xl w-full max-h-[90vh] overflow-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between mb-4">
              <h3 className="font-bold text-white text-lg">Instructions &amp; Marking Scheme</h3>
              <button
                onClick={() => setShowScheme(false)}
                className="text-slate-400 text-xl hover:text-white"
              >
                ✕
              </button>
            </div>
            {paper.subjects.map((sub) => (
              <div key={sub.name} className="mb-6">
                <h4 className="text-brand-purple-light font-bold mb-2">{sub.name}</h4>
                {sub.sections.map((sec) => (
                  <div key={sec.sectionName} className="bg-exam-card rounded-xl p-3 mb-2 text-sm">
                    <div className="font-semibold text-white">{sec.sectionName}</div>
                    <div className="text-slate-400 mt-1 flex flex-wrap gap-4">
                      <span>Type: {sec.questionType.replace(/_/g, ' ')}</span>
                      <span className="text-green-400">+{sec.fullMarks}</span>
                      <span className="text-red-400">{sec.negativeMarks}</span>
                      {sec.partialMarkingMode === 'JEE_ADV_PARTIAL' && (
                        <span className="text-purple-400">Partial Marking</span>
                      )}
                      {sec.maxAttempts && (
                        <span className="text-amber-400">Cap: {sec.maxAttempts}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Full-Question Lightbox Modal */}
      {showFullQuestion && questionImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowFullQuestion(false)}
        >
          <div
            className="relative bg-white rounded-2xl shadow-2xl max-w-4xl w-auto max-h-[94vh] overflow-y-auto p-4 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setShowFullQuestion(false)}
              className="sticky top-2 float-right z-10 w-9 h-9 rounded-full bg-slate-700/85 hover:bg-slate-900 text-white flex items-center justify-center text-lg font-bold shadow-lg transition-colors"
              aria-label="Close full question view"
            >
              ✕
            </button>
            <img
              src={questionImageUrl}
              alt={`Full view of Question ${session.activeQNum}`}
              className={`max-h-[88vh] w-auto max-w-full object-contain mx-auto block ${
                state.settings.invertQuestionImage ? 'invert hue-rotate-180' : ''
              }`}
              style={{ imageRendering: 'crisp-edges' }}
            />
          </div>
        </div>
      )}

      {/* Source PDF Fallback Modal */}
      {showSourcePdf && (
        <SourcePdfModal
          paperId={paper.id}
          qNum={session.activeQNum}
          onClose={() => setShowSourcePdf(false)}
        />
      )}

      {/* Back / Exit Exam Alert Modal */}
      {showExitConfirm && (
        <div className="modal-overlay p-4" onClick={() => setShowExitConfirm(false)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className={`rounded-2xl border p-6 max-w-md w-full space-y-4 shadow-2xl ${
              isDark
                ? 'bg-exam-surface border-exam-border text-exam-text'
                : 'bg-white border-slate-300 text-slate-900'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-500 flex items-center justify-center text-lg flex-shrink-0">
                ⚠
              </div>
              <div>
                <h3 className="text-lg font-bold">Leave Exam &amp; Go Back?</h3>
                <p className={`text-sm mt-1 leading-relaxed ${isDark ? 'text-exam-muted' : 'text-slate-600'}`}>
                  Your answers and question progress are saved automatically in your local database so you can resume anytime from Tests. Do you want to exit the exam screen?
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className={`px-4 py-2 rounded-xl text-sm font-semibold border transition-colors ${
                  isDark
                    ? 'bg-exam-card border-exam-border text-exam-text hover:border-brand-purple'
                    : 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200'
                }`}
              >
                Continue Exam
              </button>
              <button
                type="button"
                onClick={handleConfirmExit}
                className="px-4 py-2 rounded-xl text-sm font-bold bg-red-600 hover:bg-red-500 text-white shadow-sm transition-colors"
              >
                Yes, Save &amp; Go Back
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SourcePdfModal({
  paperId,
  qNum,
  onClose,
}: {
  paperId: string;
  qNum: number;
  onClose: () => void;
}) {
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);

  useEffect(() => {
    let active = true;
    getPaperPdf(paperId).then(async (rec) => {
      if (!rec || !active) {
        setLoading(false);
        return;
      }
      const doc = await pdfjsLib.getDocument({ data: await rec.blob.arrayBuffer() }).promise;
      if (!active) return;
      pdfRef.current = doc;
      setNumPages(doc.numPages);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [paperId]);

  useEffect(() => {
    if (!pdfRef.current || loading) return;
    let active = true;
    pdfRef.current.getPage(currentPage).then(async (page) => {
      if (!active || !canvasRef.current) return;
      const viewport = page.getViewport({ scale: 1.8 });
      const canvas = canvasRef.current;
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;
    });
    return () => {
      active = false;
    };
  }, [currentPage, loading]);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="bg-exam-surface border border-exam-border rounded-2xl p-5 max-w-4xl w-full max-h-[90vh] flex flex-col gap-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-white text-lg">Source PDF — Locate Q{qNum}</h3>
          <div className="flex items-center gap-3">
            {numPages > 0 && (
              <div className="flex items-center gap-2 text-sm text-slate-300">
                <button
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage <= 1}
                  className="px-2.5 py-1 bg-exam-card rounded border border-exam-border disabled:opacity-40"
                >
                  ←
                </button>
                <span>
                  Page {currentPage} / {numPages}
                </span>
                <button
                  onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
                  disabled={currentPage >= numPages}
                  className="px-2.5 py-1 bg-exam-card rounded border border-exam-border disabled:opacity-40"
                >
                  →
                </button>
              </div>
            )}
            <button onClick={onClose} className="text-slate-400 hover:text-white text-xl">
              ✕
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-auto bg-slate-900 rounded-xl p-3 flex justify-center">
          {loading ? (
            <div className="text-slate-400 p-8">Loading source PDF…</div>
          ) : numPages === 0 ? (
            <div className="text-red-400 p-8">Source PDF not found in local database.</div>
          ) : (
            <canvas ref={canvasRef} className="max-w-full h-auto rounded shadow-lg" />
          )}
        </div>
      </div>
    </div>
  );
}

function getSectionInfo(qNum: number, paper: PaperMetadata) {
  for (const sub of paper.subjects) {
    for (const sec of sub.sections) {
      if (qNum >= sec.questionRange.start && qNum <= sec.questionRange.end) {
        return { sub, section: sec };
      }
    }
  }
  return null;
}

function hasResponse(response?: UserResponse): boolean {
  if (!response) return false;
  if (response.type === 'single') return response.value.trim() !== '';
  if (response.type === 'multi') return response.values.length > 0;
  if (response.type === 'numerical') return response.value.trim() !== '';
  return false;
}
