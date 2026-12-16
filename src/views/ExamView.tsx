// ============================================================
// Exam Interface — Official JEE CBT Experience + MockForge Branding
// Includes Pre-Exam Instructions, Section Tabs, Virtual Numerical Keypad,
// Light/Dark Modes, Question Paper Modal, & Two-Step Submit Summary
// ============================================================

import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
} from 'react';
import { useAppContext, createExamSession } from '../context/AppContext';
import * as pdfjsLib from 'pdfjs-dist';
import {
  getQuestionImage,
  getAllQuestionImages,
  getConstantsImage,
  saveSession,
  deleteActiveSessionsForPaper,
  getPaperPdf,
  getAnswerKey,
  saveResult,
} from '../services/dbService';
import { evaluateFullTest } from '../utils/markingEngine';
import {
  beginExamSession,
  finalizeSessionForSubmit,
  getRemainingExamMs,
  pauseExamSession,
} from '../utils/examTimer';
import {
  getToggledMarkStatus,
  mapShortcutKeyToOption,
  resolveCbtInterfaceMode,
} from '../utils/examInterfaceHelpers';
import {
  ExamSession,
  QuestionStatus,
  UserResponse,
  PaperMetadata,
  SectionRule,
  SubjectInfo,
} from '../types';
import {
  CandidateAvatar,
  PaletteShapeIcon,
} from '../components/exam/PaletteIcons';
import ExamInstructionsScreen from '../components/exam/ExamInstructionsScreen';
import ModernDarkExamLayout from '../components/exam/ModernDarkExamLayout';
import {
  ExamSummaryModal,
  ConfirmSubmitModal,
} from '../components/exam/SubmitSummaryModals';

// ---- Helper: Flat Section List ----
interface FlatSection {
  key: string;
  subject: SubjectInfo;
  section: SectionRule;
  label: string;
  maxMarks: number;
}

function titleCase(str: string): string {
  return str
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function getFlatSections(paper: PaperMetadata): FlatSection[] {
  return paper.subjects.flatMap((subject) =>
    subject.sections.map((section, idx) => {
      const subNameTitle = titleCase(subject.name);
      const secName = section.sectionName.trim();
      const label = secName.toLowerCase().includes(subject.name.toLowerCase())
        ? secName
        : `${subNameTitle} ${secName}`;
      const count = section.questionRange.end - section.questionRange.start + 1;
      return {
        key: `${subject.name}::${idx}`,
        subject,
        section,
        label,
        maxMarks: count * section.fullMarks,
      };
    })
  );
}

// ---- Countdown Timer ----
function CountdownTimer({
  session,
  durationMinutes,
  onExpire,
}: {
  session: ExamSession;
  durationMinutes: number;
  onExpire: () => void;
}) {
  const [remaining, setRemaining] = useState(() =>
    getRemainingExamMs(session, durationMinutes, Date.now())
  );
  const expired = useRef(false);

  useEffect(() => {
    setRemaining(getRemainingExamMs(session, durationMinutes, Date.now()));
  }, [
    session,
    session.startedAt,
    session.pausedMs,
    session.isPaused,
    session.pauseStartedAt,
    durationMinutes,
  ]);

  useEffect(() => {
    if (session.isPaused) return;
    const id = setInterval(() => {
      const r = getRemainingExamMs(session, durationMinutes, Date.now());
      setRemaining(r);
      if (r <= 0 && !expired.current) {
        expired.current = true;
        onExpire();
      }
    }, 500);
    return () => clearInterval(id);
  }, [session, durationMinutes, onExpire]);

  const h = Math.floor(remaining / 3600000);
  const m = Math.floor((remaining % 3600000) / 60000);
  const s = Math.floor((remaining % 60000) / 1000);
  const fmt = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;

  const urgentClass =
    remaining < 300000
      ? 'text-red-600 dark:text-red-400 animate-pulse'
      : remaining < 900000
      ? 'text-amber-600 dark:text-amber-300'
      : '';

  return (
    <span className={`font-mono font-bold tabular-nums tracking-wide ${urgentClass}`}>
      {fmt}
    </span>
  );
}

// ---- Option Row ----
const OPTION_NUMBER_ALIAS: Record<string, string> = {
  A: '1',
  B: '2',
  C: '3',
  D: '4',
};

function OptionRow({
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
      className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg border text-left transition-all ${
        selected
          ? isDark
            ? 'border-[#3B82F6] bg-[#1E3A5F]/50 text-white'
            : 'border-[#2D70B6] bg-[#EFF6FF] text-[#0F2F56]'
          : isDark
          ? 'border-[#2B3750] bg-[#151E2E] text-slate-200 hover:border-slate-500'
          : 'border-slate-200 bg-white text-slate-800 hover:border-[#2D70B6]/60 hover:bg-slate-50'
      }`}
    >
      <span
        className={`w-4 h-4 flex-shrink-0 flex items-center justify-center border text-[10px] font-bold transition-colors ${
          multi ? 'rounded' : 'rounded-full'
        } ${
          selected
            ? 'border-[#2D70B6] bg-[#2D70B6] text-white'
            : isDark
            ? 'border-slate-500 bg-transparent'
            : 'border-slate-400 bg-white'
        }`}
      >
        {selected ? (multi ? '✓' : '●') : ''}
      </span>
      <span className="font-semibold text-sm">
        ({letter}) Option {letter}
        <span className="ml-1.5 text-xs font-normal opacity-60">
          / ({OPTION_NUMBER_ALIAS[letter]})
        </span>
      </span>
    </button>
  );
}

// ---- TCS iON Virtual Numerical Keypad ----
function VirtualNumericalKeypad({
  value,
  isDark,
  onChange,
}: {
  value: string;
  isDark: boolean;
  onChange: (v: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [cursorPos, setCursorPos] = useState<number>(value.length);

  useEffect(() => {
    setCursorPos((prev) => Math.min(prev, value.length));
  }, [value.length]);

  const syncCursorFromInput = () => {
    if (inputRef.current && inputRef.current.selectionStart !== null) {
      setCursorPos(inputRef.current.selectionStart);
    }
  };

  const applyEdit = (nextVal: string, nextCursor: number) => {
    onChange(nextVal);
    setCursorPos(nextCursor);
    requestAnimationFrame(() => {
      if (inputRef.current) {
        inputRef.current.focus();
        inputRef.current.setSelectionRange(nextCursor, nextCursor);
      }
    });
  };

  const handleKey = (k: string) => {
    const pos = Math.max(0, Math.min(cursorPos, value.length));
    if (k === 'CLEAR') {
      applyEdit('', 0);
      return;
    }
    if (k === 'BACKSPACE') {
      if (pos === 0 || value.length === 0) return;
      const next = value.slice(0, pos - 1) + value.slice(pos);
      applyEdit(next, pos - 1);
      return;
    }
    if (k === 'LEFT') {
      const nextPos = Math.max(0, pos - 1);
      setCursorPos(nextPos);
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.setSelectionRange(nextPos, nextPos);
      });
      return;
    }
    if (k === 'RIGHT') {
      const nextPos = Math.min(value.length, pos + 1);
      setCursorPos(nextPos);
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.setSelectionRange(nextPos, nextPos);
      });
      return;
    }
    if (k === '.' && value.includes('.')) return;
    if (k === '-') {
      if (value.startsWith('-')) {
        applyEdit(value.slice(1), Math.max(0, pos - 1));
      } else {
        applyEdit('-' + value, pos + 1);
      }
      return;
    }
    const next = value.slice(0, pos) + k + value.slice(pos);
    applyEdit(next, pos + 1);
  };

  const keyClass = isDark
    ? 'bg-[#1D273B] border-[#334366] text-slate-100 hover:bg-[#273550] active:scale-95'
    : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100 active:scale-95 shadow-[0_1px_1px_rgba(0,0,0,0.06)]';

  return (
    <div className="space-y-2.5 w-44">
      <input
        ref={inputRef}
        type="text"
        inputMode="decimal"
        value={value}
        onClick={syncCursorFromInput}
        onKeyUp={syncCursorFromInput}
        onChange={(e) => {
          const filtered = e.target.value.replace(/[^0-9.-]/g, '');
          onChange(filtered);
          setCursorPos(e.target.selectionStart ?? filtered.length);
        }}
        placeholder="Enter value"
        className={`w-full rounded border px-2.5 py-1.5 text-base font-mono focus:outline-none ${
          isDark
            ? 'bg-[#0D131F] border-[#3B5998] text-white'
            : 'bg-white border-slate-400 focus:border-[#2D70B6] text-slate-900'
        }`}
      />

      <div
        className={`p-2 rounded border space-y-1.5 select-none ${
          isDark
            ? 'bg-[#141D2E] border-[#2B3750]'
            : 'bg-[#E9ECEF] border-slate-300'
        }`}
      >
        <button
          type="button"
          onClick={() => handleKey('BACKSPACE')}
          className={`w-full py-1.5 rounded border text-xs font-semibold transition-all ${keyClass}`}
        >
          Backspace
        </button>

        <div className="grid grid-cols-3 gap-1.5">
          {['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '.', '-'].map(
            (k) => (
              <button
                type="button"
                key={k}
                onClick={() => handleKey(k)}
                className={`py-1.5 rounded border font-mono text-sm font-semibold transition-all ${keyClass}`}
              >
                {k}
              </button>
            )
          )}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => handleKey('LEFT')}
            className={`py-1.5 rounded border text-sm font-bold transition-all ${keyClass}`}
            title="Move cursor left"
          >
            ←
          </button>
          <button
            type="button"
            onClick={() => handleKey('RIGHT')}
            className={`py-1.5 rounded border text-sm font-bold transition-all ${keyClass}`}
            title="Move cursor right"
          >
            →
          </button>
        </div>

        <button
          type="button"
          onClick={() => handleKey('CLEAR')}
          className={`w-full py-1.5 rounded border text-xs font-bold transition-all ${
            isDark
              ? 'bg-[#2A1C24] border-rose-500/40 text-rose-300 hover:bg-rose-700 hover:text-white'
              : 'bg-white border-slate-300 text-slate-800 hover:bg-rose-50 hover:border-rose-300 hover:text-rose-700'
          }`}
        >
          Clear All
        </button>
      </div>
    </div>
  );
}

// ---- Main Exam View ----
export default function ExamView() {
  const { state, dispatch, updateQuestion, navigateToQuestion, updateSettings } =
    useAppContext();
  const session = state.activeSession!;
  const paper = state.activePaper!;
  const isDark = state.settings.theme === 'DARK';
  const cbtInterface = resolveCbtInterfaceMode(state.settings.cbtInterface);
  const candidateName = state.settings.candidateName?.trim() || 'Candidate';

  const flatSections = useMemo(() => getFlatSections(paper), [paper]);

  const activeSectionEntry = useMemo(() => {
    return (
      flatSections.find(
        (fs) =>
          session.activeQNum >= fs.section.questionRange.start &&
          session.activeQNum <= fs.section.questionRange.end
      ) ?? flatSections[0]
    );
  }, [flatSections, session.activeQNum]);

  const instructionsAccepted =
    session.hasAcceptedInstructions ??
    session.questions.some(
      (q) => q.status !== 'NOT_VISITED' || q.timeSpentMs > 0
    );

  // UI state
  const [questionImageUrl, setQuestionImageUrl] = useState<string | null>(null);
  const [imageLoading, setImageLoading] = useState(true);
  const [constantsImageUrl, setConstantsImageUrl] = useState<string | null>(null);
  const [showConstants, setShowConstants] = useState(false);
  const [showInstructionsModal, setShowInstructionsModal] = useState(false);
  const [showQuestionPaperModal, setShowQuestionPaperModal] = useState(false);
  const [showSourcePdf, setShowSourcePdf] = useState(false);
  const [showFullQuestion, setShowFullQuestion] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [showStartFreshConfirm, setShowStartFreshConfirm] = useState(false);
  const [showPaletteMobile, setShowPaletteMobile] = useState(false);
  const [isPaletteCollapsed, setIsPaletteCollapsed] = useState(false);
  const [paletteScope, setPaletteScope] = useState<'SECTION' | 'SUBJECT' | 'ALL'>('SECTION');
  const [submitStep, setSubmitStep] = useState<'NONE' | 'SUMMARY' | 'CONFIRM'>('NONE');
  const [infoPopoverKey, setInfoPopoverKey] = useState<string | null>(null);
  const [showSectionDropdown, setShowSectionDropdown] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const optionsAnchorRef = useRef<HTMLDivElement | null>(null);
  const sectionTabsRef = useRef<HTMLDivElement | null>(null);

  const activeQ =
    session.questions.find((q) => q.qNum === session.activeQNum) ??
    session.questions[0];

  // Toggle Pause/Resume atomically via AppContext reducer (persists pauseStartedAt & flushes question timing)
  const handleTogglePause = () => {
    dispatch({ type: 'PAUSE_RESUME' });
  };

  // Reset scroll when switching questions
  useEffect(() => {
    scrollContainerRef.current?.scrollTo({ top: 0 });
    setShowFullQuestion(false);
    setShowSectionDropdown(false);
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

  // Load question image (only after instructions accepted)
  useEffect(() => {
    if (!instructionsAccepted) return;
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
  }, [paper.id, session.activeQNum, instructionsAccepted]);

  // Load constants image once
  useEffect(() => {
    if (paper.constantsPageIndex !== undefined) {
      getConstantsImage(paper.id).then((blob) => {
        if (blob) setConstantsImageUrl(URL.createObjectURL(blob));
      });
    }
  }, [paper.id, paper.constantsPageIndex]);

  // Ensure active question has a start timestamp once exam is active & unpaused (handles resumed/legacy sessions)
  useEffect(() => {
    if (!instructionsAccepted || session.isPaused) return;
    if (activeQ.status === 'NOT_VISITED' || activeQ.lastViewedAt === undefined) {
      updateQuestion({
        ...activeQ,
        status: activeQ.status === 'NOT_VISITED' ? 'NOT_ANSWERED' : activeQ.status,
        lastViewedAt: Date.now(),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.activeQNum, instructionsAccepted, session.isPaused]);

  const setResponse = useCallback(
    (resp: UserResponse) => {
      const valid = hasResponse(resp);
      if (activeQ.status === 'ANSWERED_AND_MARKED_FOR_REVIEW') {
        updateQuestion({
          ...activeQ,
          response: resp,
          status: valid ? 'ANSWERED_AND_MARKED_FOR_REVIEW' : 'MARKED_FOR_REVIEW',
        });
      } else {
        updateQuestion({
          ...activeQ,
          response: resp,
          status: valid ? 'ANSWERED' : 'NOT_ANSWERED',
        });
      }
    },
    [activeQ, updateQuestion]
  );

  // Keyboard shortcuts (A-D / 1-4 option select, Left/Right navigation)
  useEffect(() => {
    if (!instructionsAccepted) return;
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (
        submitStep !== 'NONE' ||
        showInstructionsModal ||
        showQuestionPaperModal ||
        showExitConfirm ||
        showStartFreshConfirm ||
        showFullQuestion ||
        showConstants ||
        showSourcePdf
      ) {
        return;
      }

      if (e.key === 'ArrowLeft') {
        if (session.activeQNum > 1) {
          e.preventDefault();
          navigateToQuestion(session.activeQNum - 1);
        }
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        const nextQ =
          session.activeQNum < paper.totalQuestions ? session.activeQNum + 1 : 1;
        navigateToQuestion(nextQ);
        return;
      }

      const option = mapShortcutKeyToOption(e.key);
      if (!option) return;

      const qType = activeSectionEntry?.section.questionType;
      if (qType === 'SINGLE_CORRECT' || qType === 'MATCHING_LIST') {
        setResponse({ type: 'single', value: option });
      } else if (qType === 'MULTI_CORRECT') {
        const current =
          activeQ.response?.type === 'multi' ? activeQ.response.values : [];
        const next = current.includes(option)
          ? current.filter((v) => v !== option)
          : [...current, option];
        setResponse({ type: 'multi', values: next });
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [
    instructionsAccepted,
    activeSectionEntry,
    activeQ.response,
    session.activeQNum,
    paper.totalQuestions,
    navigateToQuestion,
    setResponse,
    submitStep,
    showInstructionsModal,
    showQuestionPaperModal,
    showExitConfirm,
    showStartFreshConfirm,
    showFullQuestion,
    showConstants,
    showSourcePdf,
  ]);

  const handleMultiToggle = (letter: string) => {
    const current =
      activeQ.response?.type === 'multi' ? activeQ.response.values : [];
    const next = current.includes(letter)
      ? current.filter((v) => v !== letter)
      : [...current, letter];
    setResponse({ type: 'multi', values: next });
  };

  const handleSaveAndNext = () => {
    const newStatus: QuestionStatus = hasResponse(activeQ.response)
      ? 'ANSWERED'
      : 'NOT_ANSWERED';
    updateQuestion({ ...activeQ, status: newStatus });
    const nextQ =
      session.activeQNum < paper.totalQuestions ? session.activeQNum + 1 : 1;
    navigateToQuestion(nextQ);
  };

  const handleMarkForReviewAndNext = () => {
    const newStatus: QuestionStatus = hasResponse(activeQ.response)
      ? 'ANSWERED_AND_MARKED_FOR_REVIEW'
      : 'MARKED_FOR_REVIEW';
    updateQuestion({ ...activeQ, status: newStatus });
    const nextQ =
      session.activeQNum < paper.totalQuestions ? session.activeQNum + 1 : 1;
    navigateToQuestion(nextQ);
  };

  const clearResponse = () => {
    updateQuestion({ ...activeQ, response: undefined, status: 'NOT_ANSWERED' });
  };

  const handleToggleMarkCurrent = () => {
    updateQuestion({ ...activeQ, status: getToggledMarkStatus(activeQ) });
  };

  const handleConfirmStartFresh = async () => {
    await deleteActiveSessionsForPaper(paper.id);
    const fresh = beginExamSession(createExamSession(paper), Date.now());
    await saveSession(fresh);
    setShowStartFreshConfirm(false);
    dispatch({ type: 'SET_SESSION', session: fresh });
  };

  const handleConfirmExit = async () => {
    const paused = pauseExamSession(session, Date.now());
    await saveSession(paused);
    dispatch({ type: 'SET_SESSION', session: paused });
    setShowExitConfirm(false);
    dispatch({ type: 'SET_VIEW', view: 'TESTS' });
  };

  const finalizeSubmitExam = useCallback(async () => {
    setSubmitStep('NONE');
    const submittedSession = finalizeSessionForSubmit(session, Date.now());
    await saveSession(submittedSession);
    dispatch({ type: 'SET_SESSION', session: submittedSession });

    const savedKey = await getAnswerKey(paper.id);
    if (savedKey && savedKey.entries.length > 0) {
      const result = evaluateFullTest(
        submittedSession.id,
        paper.id,
        submittedSession.questions,
        savedKey.entries,
        paper,
        submittedSession.visitLog
      );
      await saveResult(result);
      dispatch({ type: 'SUBMIT_EXAM' });
      dispatch({ type: 'SET_VIEW', view: 'RESULTS' });
      return;
    }

    dispatch({ type: 'SUBMIT_EXAM' });
  }, [dispatch, paper, session]);

  // Step 0: Show Instructions screen before timer begins
  if (!instructionsAccepted) {
    return (
      <ExamInstructionsScreen
        paper={paper}
        candidateName={candidateName}
        isDark={isDark}
        cbtInterface={cbtInterface}
        onChangeCbtInterface={(mode) => updateSettings({ cbtInterface: mode })}
        onToggleTheme={() =>
          updateSettings({ theme: isDark ? 'LIGHT' : 'DARK' })
        }
        onUpdateCandidateName={(name) => updateSettings({ candidateName: name })}
        onBack={() => dispatch({ type: 'SET_VIEW', view: 'TESTS' })}
        onBegin={() => dispatch({ type: 'BEGIN_EXAM' })}
      />
    );
  }

  // Filter palette questions by chosen scope (Section default matches screenshot!)
  const paletteQuestions = (() => {
    if (paletteScope === 'ALL') return session.questions;
    if (paletteScope === 'SUBJECT' && activeSectionEntry) {
      const { start, end } = activeSectionEntry.subject.questionRange;
      return session.questions.filter((q) => q.qNum >= start && q.qNum <= end);
    }
    if (activeSectionEntry) {
      const { start, end } = activeSectionEntry.section.questionRange;
      return session.questions.filter((q) => q.qNum >= start && q.qNum <= end);
    }
    return session.questions;
  })();

  const paletteCounts = {
    answered: paletteQuestions.filter((q) => q.status === 'ANSWERED').length,
    notAnswered: paletteQuestions.filter((q) => q.status === 'NOT_ANSWERED').length,
    notVisited: paletteQuestions.filter((q) => q.status === 'NOT_VISITED').length,
    marked: paletteQuestions.filter((q) => q.status === 'MARKED_FOR_REVIEW').length,
    answeredMarked: paletteQuestions.filter(
      (q) => q.status === 'ANSWERED_AND_MARKED_FOR_REVIEW'
    ).length,
  };

  const qTypeLabel =
    activeSectionEntry?.section.questionType === 'SINGLE_CORRECT'
      ? 'MCQ'
      : activeSectionEntry?.section.questionType === 'MULTI_CORRECT'
      ? 'One or More Correct'
      : activeSectionEntry?.section.questionType === 'NUMERICAL'
      ? 'Numerical'
      : 'Matching List';

  return (
    <div
      className={`h-screen flex flex-col overflow-hidden ${
        cbtInterface === 'DEFAULT'
          ? 'bg-app-gradient text-[#EDF1F5]'
          : isDark
          ? 'bg-[#0B111D] text-slate-100'
          : 'bg-[#F4F6F9] text-slate-900'
      }`}
    >
      {cbtInterface === 'DEFAULT' ? (
        <ModernDarkExamLayout
          paper={paper}
          session={session}
          activeQ={activeQ}
          flatSections={flatSections}
          activeSectionEntry={activeSectionEntry}
          questionImageUrl={questionImageUrl}
          imageLoading={imageLoading}
          constantsImageUrl={constantsImageUrl}
          invertQuestionImage={state.settings.invertQuestionImage}
          zoomScale={zoomScale}
          isPaletteCollapsed={isPaletteCollapsed}
          showPaletteMobile={showPaletteMobile}
          paletteScope={paletteScope}
          onSetPaletteScope={setPaletteScope}
          onTogglePaletteCollapsed={() => setIsPaletteCollapsed((c) => !c)}
          onSetShowPaletteMobile={setShowPaletteMobile}
          onBack={() => setShowExitConfirm(true)}
          onStartFresh={() => setShowStartFreshConfirm(true)}
          onTogglePause={handleTogglePause}
          onToggleInvertImage={() =>
            updateSettings({
              invertQuestionImage: !state.settings.invertQuestionImage,
            })
          }
          onChangeZoom={setZoomScale}
          onOpenInstructions={() => setShowInstructionsModal(true)}
          onOpenQuestionPaper={() => setShowQuestionPaperModal(true)}
          onOpenConstants={() => setShowConstants(true)}
          onOpenFullQuestion={() => setShowFullQuestion(true)}
          onOpenSourcePdf={() => setShowSourcePdf(true)}
          onSubmitClick={() => setSubmitStep('SUMMARY')}
          onNavigateQuestion={navigateToQuestion}
          onSetResponse={setResponse}
          onMultiToggle={handleMultiToggle}
          onClearResponse={clearResponse}
          onToggleMarkCurrent={handleToggleMarkCurrent}
          onMarkAndNext={handleMarkForReviewAndNext}
          onSaveAndNext={handleSaveAndNext}
          countdownElement={
            <CountdownTimer
              session={session}
              durationMinutes={paper.durationMinutes}
              onExpire={finalizeSubmitExam}
            />
          }
        />
      ) : (
        <>
          {/* ================= 1. TOP DARK UTILITY BAR ================= */}
      <header className="h-10 bg-[#2C3038] text-white px-3 sm:px-4 flex items-center justify-between gap-2 flex-shrink-0 border-b border-black/30">
        {/* Left: Back Button + MockForge Brand */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setShowExitConfirm(true)}
            className="px-2 py-1 rounded bg-white/10 hover:bg-rose-600/80 text-white text-xs font-semibold transition-colors flex items-center gap-1 flex-shrink-0"
            title="Save progress & exit exam"
          >
            <span>←</span>
            <span>Back</span>
          </button>

          <div className="flex items-center gap-1.5 min-w-0">
            <div className="w-5 h-5 rounded bg-gradient-brand flex items-center justify-center flex-shrink-0">
              <svg className="w-3 h-3 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6">
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <span className="text-xs sm:text-sm font-bold text-[#F5B041] truncate tracking-tight">
              MockForge CBT Simulator
            </span>
          </div>
        </div>

        {/* Right: Utility Tools (Theme, Magnifier, Constants, Instructions, Question Paper, Pause) */}
        <div className="flex items-center gap-2 sm:gap-3 text-xs flex-shrink-0">
          {/* Theme */}
          <button
            type="button"
            onClick={() => updateSettings({ theme: isDark ? 'LIGHT' : 'DARK' })}
            className="flex items-center gap-1.5 px-2 py-1 rounded hover:bg-white/10 transition-colors"
            title="Switch Light / Dark CBT theme"
          >
            <span className="w-4 h-4 rounded-full bg-emerald-500 flex items-center justify-center text-[10px]">
              {isDark ? '☀' : '◐'}
            </span>
            <span className="hidden md:inline font-medium">
              {isDark ? 'Light UI' : 'Dark UI'}
            </span>
          </button>

          {isDark && (
            <button
              type="button"
              onClick={() =>
                updateSettings({
                  invertQuestionImage: !state.settings.invertQuestionImage,
                })
              }
              className={`hidden sm:flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-semibold transition-colors ${
                state.settings.invertQuestionImage
                  ? 'bg-brand-teal text-brand-navy border-brand-teal'
                  : 'border-white/25 text-slate-200 hover:bg-white/10'
              }`}
            >
              Invert Q
            </button>
          )}

          {/* Magnifier / Zoom */}
          <button
            type="button"
            onClick={() =>
              setZoomScale((z) => (z >= 1.3 ? 1 : +(z + 0.15).toFixed(2)))
            }
            className="hidden sm:flex items-center gap-1.5 px-2 py-1 rounded hover:bg-white/10 transition-colors"
            title="Cycle question zoom scale (or click Full View)"
          >
            <span className="w-4 h-4 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center text-[10px] font-bold">
              🔍
            </span>
            <span className="hidden md:inline font-medium">
              Zoom {Math.round(zoomScale * 100)}%
            </span>
          </button>

          {constantsImageUrl && (
            <button
              type="button"
              onClick={() => setShowConstants(true)}
              className="hidden sm:flex items-center gap-1.5 px-2 py-1 rounded hover:bg-white/10 transition-colors"
            >
              <span className="w-4 h-4 rounded-full bg-cyan-500 text-slate-950 flex items-center justify-center text-[10px] font-bold">
                π
              </span>
              <span className="hidden lg:inline font-medium">Constants</span>
            </button>
          )}

          {/* Instructions Modal */}
          <button
            type="button"
            onClick={() => setShowInstructionsModal(true)}
            className="flex items-center gap-1.5 px-2 py-1 rounded hover:bg-white/10 transition-colors"
          >
            <span className="w-4 h-4 rounded-full bg-[#2D70B6] text-white flex items-center justify-center text-[10px] font-bold">
              i
            </span>
            <span className="hidden sm:inline font-medium">Instructions</span>
          </button>

          {/* Full Question Paper Modal */}
          <button
            type="button"
            onClick={() => setShowQuestionPaperModal(true)}
            className="flex items-center gap-1.5 px-2 py-1 rounded hover:bg-white/10 transition-colors"
          >
            <span className="w-4 h-4 rounded bg-emerald-600 text-white flex items-center justify-center text-[10px] font-bold">
              ≡
            </span>
            <span className="hidden sm:inline font-medium">Question Paper</span>
          </button>

          {/* Pause Timer */}
          <button
            type="button"
            onClick={handleTogglePause}
            className={`px-2 py-1 rounded text-[11px] font-bold transition-colors ${
              session.isPaused
                ? 'bg-amber-500 text-slate-950'
                : 'bg-white/10 hover:bg-rose-600/80 text-white'
            }`}
            title={session.isPaused ? 'Resume Timer' : 'Pause Timer'}
          >
            {session.isPaused ? '▶ Resume' : '⏸ Pause'}
          </button>
        </div>
      </header>

      {/* ================= 2. MAIN WORKSPACE SPLIT ================= */}
      <div className="flex flex-1 overflow-hidden relative">
        {/* LEFT COLUMN (Paper Header + Section Tabs + Question Area + Bottom Action Bar) */}
        <div className="flex-1 flex flex-col overflow-hidden min-w-0">
          {/* Paper Title Pill Row + Palette Collapse Chevron */}
          <div
            className={`px-3 sm:px-4 pt-2 pb-1 flex items-center justify-between border-b flex-shrink-0 ${
              isDark
                ? 'bg-[#121927] border-[#25324B]'
                : 'bg-[#F8FAFC] border-slate-200'
            }`}
          >
            <div className="relative flex items-center gap-2 min-w-0">
              <div className="inline-flex items-center gap-2 bg-[#2D70B6] text-white px-3.5 py-1.5 rounded-t rounded-b-sm text-xs sm:text-sm font-bold shadow-sm max-w-[75vw] sm:max-w-lg">
                <span className="truncate">{paper.title}</span>
                <button
                  type="button"
                  onClick={() =>
                    setInfoPopoverKey((k) => (k === '__paper__' ? null : '__paper__'))
                  }
                  className="w-4 h-4 rounded-full bg-white text-[#2D70B6] text-[10px] font-extrabold flex items-center justify-center flex-shrink-0"
                  title="Paper Info"
                >
                  i
                </button>
              </div>

              {infoPopoverKey === '__paper__' && (
                <div
                  className={`absolute left-0 top-full mt-1 z-40 w-72 rounded-lg border p-3 text-xs shadow-xl ${
                    isDark
                      ? 'bg-[#182235] border-[#334366] text-slate-200'
                      : 'bg-white border-slate-300 text-slate-700'
                  }`}
                >
                  <div className="font-bold mb-1">{paper.title}</div>
                  <div>
                    {paper.examType.replace('_', ' ')} · {paper.totalQuestions} Questions ·{' '}
                    {paper.totalMarks} Marks · {paper.durationMinutes} min
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowPaletteMobile((v) => !v)}
                className="lg:hidden px-2.5 py-1 rounded bg-[#2D70B6] text-white text-xs font-bold"
              >
                Palette
              </button>
              <button
                type="button"
                onClick={() => setIsPaletteCollapsed((c) => !c)}
                className={`hidden lg:inline-flex items-center justify-center w-7 h-7 rounded border text-xs font-bold transition-colors ${
                  isDark
                    ? 'border-[#2B3750] text-slate-300 hover:bg-[#1C263B]'
                    : 'border-slate-300 text-slate-600 hover:bg-slate-200/70'
                }`}
                title={isPaletteCollapsed ? 'Expand Question Palette' : 'Collapse Question Palette'}
              >
                {isPaletteCollapsed ? '‹' : '›'}
              </button>
            </div>
          </div>

          {/* Sections Label + Time Left Row */}
          <div
            className={`px-3 sm:px-4 pt-1.5 pb-1 flex items-center justify-between text-xs flex-shrink-0 ${
              isDark ? 'bg-[#111827] text-slate-300' : 'bg-white text-slate-700'
            }`}
          >
            <span className="font-medium opacity-75">Sections</span>
            <div className="flex items-center gap-1.5 font-semibold">
              <span className="opacity-80">Time Left :</span>
              <CountdownTimer
                session={session}
                durationMinutes={paper.durationMinutes}
                onExpire={finalizeSubmitExam}
              />
            </div>
          </div>

          {/* Horizontal Scrollable Section Tabs */}
          <div
            className={`px-2 sm:px-3 pb-2 border-b flex items-center gap-1.5 flex-shrink-0 ${
              isDark
                ? 'bg-[#111827] border-[#25324B]'
                : 'bg-white border-slate-200'
            }`}
          >
            <button
              type="button"
              onClick={() =>
                sectionTabsRef.current?.scrollBy({ left: -220, behavior: 'smooth' })
              }
              className={`w-6 h-8 flex items-center justify-center rounded border text-xs font-bold flex-shrink-0 ${
                isDark
                  ? 'border-[#2B3750] text-slate-300 hover:bg-[#1C263B]'
                  : 'border-slate-200 text-slate-500 hover:bg-slate-100'
              }`}
              aria-label="Scroll sections left"
            >
              ‹
            </button>

            <div
              ref={sectionTabsRef}
              className="flex-1 flex items-center gap-2 overflow-x-auto no-scrollbar"
            >
              {flatSections.map((fs) => {
                const isActive = activeSectionEntry?.key === fs.key;
                return (
                  <div key={fs.key} className="relative flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => navigateToQuestion(fs.section.questionRange.start)}
                      className={`px-3 py-1.5 rounded border text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition-all ${
                        isActive
                          ? 'bg-[#2D70B6] border-[#2D70B6] text-white shadow-sm'
                          : isDark
                          ? 'bg-[#172133] border-[#2B3750] text-slate-200 hover:border-slate-500'
                          : 'bg-white border-slate-300 text-[#1E60A8] hover:bg-slate-50'
                      }`}
                    >
                      <span>{fs.label}</span>
                      <span
                        onClick={(e) => {
                          e.stopPropagation();
                          setInfoPopoverKey((prev) =>
                            prev === fs.key ? null : fs.key
                          );
                        }}
                        className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold ${
                          isActive
                            ? 'bg-white/25 text-white'
                            : 'bg-[#2D70B6] text-white'
                        }`}
                        title="Section marking details"
                      >
                        i
                      </span>
                    </button>

                    {infoPopoverKey === fs.key && (
                      <div
                        className={`fixed mt-1 z-50 w-56 rounded-lg border p-2.5 text-xs shadow-xl ${
                          isDark
                            ? 'bg-[#182235] border-[#334366] text-slate-200'
                            : 'bg-white border-slate-300 text-slate-700'
                        }`}
                      >
                        <div className="font-bold mb-1">{fs.label}</div>
                        <div>Questions: Q{fs.section.questionRange.start}–Q{fs.section.questionRange.end}</div>
                        <div>Max Marks: {fs.maxMarks}</div>
                        <div>
                          Scheme: <span className="text-emerald-500 font-bold">+{fs.section.fullMarks}</span> /{' '}
                          <span className="text-rose-500 font-bold">{fs.section.negativeMarks}</span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() =>
                sectionTabsRef.current?.scrollBy({ left: 220, behavior: 'smooth' })
              }
              className={`w-6 h-8 flex items-center justify-center rounded border text-xs font-bold flex-shrink-0 ${
                isDark
                  ? 'border-[#2B3750] text-slate-300 hover:bg-[#1C263B]'
                  : 'border-slate-200 text-slate-500 hover:bg-slate-100'
              }`}
              aria-label="Scroll sections right"
            >
              ›
            </button>
          </div>

          {/* Question Type & Marking Strip */}
          <div
            className={`px-3 sm:px-4 py-1.5 border-b flex items-center justify-between text-xs font-semibold flex-shrink-0 ${
              isDark
                ? 'bg-[#131B2B] border-[#25324B] text-slate-200'
                : 'bg-white border-slate-200 text-slate-800'
            }`}
          >
            <div className="flex items-center gap-2">
              <span>Question Type: {qTypeLabel}</span>
              {activeSectionEntry?.section.partialMarkingMode === 'JEE_ADV_PARTIAL' && (
                <span className="text-[10px] px-2 py-0.5 rounded bg-purple-600/20 text-purple-600 dark:text-purple-300 font-bold">
                  Partial Marking
                </span>
              )}
            </div>

            {activeSectionEntry && (
              <div className="flex items-center gap-1.5 font-bold">
                <span>
                  Correct:{' '}
                  <span className="text-emerald-600 dark:text-emerald-400">
                    +{activeSectionEntry.section.fullMarks}
                  </span>
                </span>
                <span className="opacity-40">|</span>
                <span>
                  Negative:{' '}
                  <span className="text-rose-600 dark:text-rose-400">
                    {activeSectionEntry.section.negativeMarks}
                  </span>
                </span>
              </div>
            )}
          </div>

          {/* Blue View In Strip */}
          <div className="h-9 bg-[#2D70B6] text-white px-3 sm:px-4 flex items-center justify-between text-xs flex-shrink-0">
            <div className="font-semibold flex items-center gap-2">
              <span>{activeSectionEntry?.subject.name}</span>
              <span className="opacity-60">·</span>
              <span>
                Q{session.activeQNum} / {paper.totalQuestions}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="hidden sm:inline font-medium">View in:</span>
              <span className="bg-white text-slate-800 rounded px-2.5 py-0.5 text-xs font-semibold">
                English
              </span>
            </div>
          </div>

          {/* Paused Notice Banner */}
          {session.isPaused && (
            <div className="bg-amber-500 text-slate-950 px-4 py-1.5 text-xs font-bold flex items-center justify-between flex-shrink-0">
              <span>⏸ Exam timer is paused.</span>
              <button
                type="button"
                onClick={handleTogglePause}
                className="underline font-extrabold"
              >
                Resume Exam
              </button>
            </div>
          )}

          {/* Question No. Strip */}
          <div
            className={`px-3 sm:px-4 py-2 border-b flex items-center justify-between flex-shrink-0 ${
              isDark
                ? 'bg-[#121927] border-[#25324B]'
                : 'bg-white border-slate-200'
            }`}
          >
            <span className="font-bold text-xs sm:text-sm">
              Question No. {session.activeQNum}
            </span>

            <div className="flex items-center gap-2">
              {questionImageUrl && (
                <button
                  type="button"
                  onClick={() => setShowFullQuestion(true)}
                  className={`px-2 py-0.5 rounded border text-[11px] font-semibold transition-colors ${
                    isDark
                      ? 'border-[#2B3750] text-slate-300 hover:bg-[#1C263B]'
                      : 'border-slate-300 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  🔍 Full View
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  optionsAnchorRef.current?.scrollIntoView({ behavior: 'smooth' })
                }
                className="w-6 h-6 rounded-full bg-[#2D70B6] hover:bg-[#1E5B9A] text-white flex items-center justify-center text-xs font-bold shadow-sm"
                title="Scroll down to options / keypad"
              >
                ↓
              </button>
            </div>
          </div>

          {/* Scrollable White / Dark Question Canvas */}
          <div
            ref={scrollContainerRef}
            onClick={() => infoPopoverKey && setInfoPopoverKey(null)}
            className={`flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-5 ${
              isDark ? 'bg-[#0F172A]' : 'bg-white'
            }`}
          >
            {/* Section Title Box matching "Mathematics Section A (Maximum Marks: 80) v" */}
            {activeSectionEntry && (
              <div className="relative inline-block">
                <button
                  type="button"
                  onClick={() => setShowSectionDropdown((v) => !v)}
                  className={`px-4 py-2 border text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors ${
                    isDark
                      ? 'border-[#334366] bg-[#162033] text-slate-100 hover:border-slate-400'
                      : 'border-slate-700 bg-white text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <span>
                    {activeSectionEntry.label} (Maximum Marks: {activeSectionEntry.maxMarks})
                  </span>
                  <span className="text-[11px] opacity-75">⌄</span>
                </button>

                {showSectionDropdown && (
                  <div
                    className={`absolute left-0 top-full mt-1 z-30 w-64 rounded-md border p-2 shadow-xl max-h-60 overflow-y-auto ${
                      isDark
                        ? 'bg-[#182235] border-[#334366] text-slate-200'
                        : 'bg-white border-slate-300 text-slate-800'
                    }`}
                  >
                    <div className="text-[10px] font-bold uppercase tracking-wider opacity-60 px-2 pb-1">
                      Jump in {activeSectionEntry.label}
                    </div>
                    <div className="grid grid-cols-5 gap-1.5 p-1">
                      {Array.from(
                        {
                          length:
                            activeSectionEntry.section.questionRange.end -
                            activeSectionEntry.section.questionRange.start +
                            1,
                        },
                        (_, i) => activeSectionEntry.section.questionRange.start + i
                      ).map((qn) => (
                        <button
                          key={qn}
                          type="button"
                          onClick={() => {
                            navigateToQuestion(qn);
                            setShowSectionDropdown(false);
                          }}
                          className={`py-1 rounded text-xs font-bold border ${
                            qn === session.activeQNum
                              ? 'bg-[#2D70B6] text-white border-[#2D70B6]'
                              : isDark
                              ? 'bg-[#121A2B] border-[#2B3750] hover:border-slate-400'
                              : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {qn}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Question Crop Display */}
            <div
              className={`question-image-card rounded-lg ${
                isDark && state.settings.invertQuestionImage
                  ? 'bg-[#0B111D] p-2 border border-[#25324B]'
                  : isDark
                  ? 'bg-white p-2 border border-slate-700'
                  : 'bg-white'
              }`}
            >
              {imageLoading ? (
                <div className="text-slate-400 py-10 text-center text-sm">
                  Loading question image…
                </div>
              ) : questionImageUrl ? (
                <div className="overflow-x-auto">
                  <img
                    src={questionImageUrl}
                    alt={`Question ${session.activeQNum}`}
                    onClick={() => setShowFullQuestion(true)}
                    title="Click for full view"
                    className={`h-auto block cursor-zoom-in transition-all ${
                      state.settings.invertQuestionImage ? 'invert hue-rotate-180' : ''
                    }`}
                    style={{
                      width: `${Math.round(720 * zoomScale)}px`,
                      maxWidth: zoomScale > 1 ? 'none' : '100%',
                      imageRendering: 'crisp-edges',
                    }}
                  />
                </div>
              ) : (
                <div className="p-8 text-center space-y-3 border border-dashed border-slate-300 rounded-lg">
                  <p className="text-slate-600 text-sm font-medium">
                    Question image not found for Q{session.activeQNum}.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowSourcePdf(true)}
                    className="px-4 py-2 bg-[#2D70B6] hover:bg-[#1E5B9A] text-white rounded text-xs font-bold"
                  >
                    View Source PDF Page
                  </button>
                </div>
              )}
            </div>

            {/* Interactive Options or Numerical Keypad */}
            <div ref={optionsAnchorRef} className="max-w-2xl pt-2">
              {activeSectionEntry?.section.questionType === 'SINGLE_CORRECT' ||
              activeSectionEntry?.section.questionType === 'MATCHING_LIST' ? (
                <div className="space-y-2 max-w-md">
                  {['A', 'B', 'C', 'D'].map((letter) => (
                    <OptionRow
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
              ) : activeSectionEntry?.section.questionType === 'MULTI_CORRECT' ? (
                <div className="space-y-2 max-w-md">
                  <div className="text-[11px] font-semibold opacity-70 pb-0.5">
                    Select one or more correct options:
                  </div>
                  {['A', 'B', 'C', 'D'].map((letter) => (
                    <OptionRow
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
              ) : activeSectionEntry?.section.questionType === 'NUMERICAL' ? (
                <VirtualNumericalKeypad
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

          {/* Bottom Action Bar matching Screenshot 2 */}
          <div
            className={`px-3 sm:px-5 py-2.5 border-t flex items-center justify-between gap-2 flex-wrap flex-shrink-0 ${
              isDark
                ? 'bg-[#111827] border-[#25324B]'
                : 'bg-white border-slate-200'
            }`}
          >
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleMarkForReviewAndNext}
                className={`px-3.5 py-1.5 rounded border text-xs sm:text-sm font-medium transition-colors ${
                  isDark
                    ? 'bg-[#1D273B] border-[#334366] text-slate-200 hover:bg-[#273550]'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                Mark for Review &amp; Next
              </button>
              <button
                type="button"
                onClick={clearResponse}
                className={`px-3.5 py-1.5 rounded border text-xs sm:text-sm font-medium transition-colors ${
                  isDark
                    ? 'bg-[#1D273B] border-[#334366] text-slate-200 hover:bg-[#273550]'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                Clear Response
              </button>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={session.activeQNum <= 1}
                onClick={() =>
                  session.activeQNum > 1 &&
                  navigateToQuestion(session.activeQNum - 1)
                }
                className={`px-4 py-1.5 rounded border text-xs sm:text-sm font-medium transition-colors disabled:opacity-40 ${
                  isDark
                    ? 'bg-[#1D273B] border-[#334366] text-slate-200 hover:bg-[#273550]'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                Previous
              </button>
              <button
                type="button"
                onClick={handleSaveAndNext}
                className="px-5 py-1.5 rounded bg-[#2D70B6] hover:bg-[#1E5B9A] text-white text-xs sm:text-sm font-bold shadow-sm transition-colors"
              >
                Save &amp; Next
              </button>
            </div>
          </div>
        </div>

        {/* ================= 3. RIGHT CANDIDATE & PALETTE SIDEBAR ================= */}
        {(!isPaletteCollapsed || showPaletteMobile) && (
          <aside
            className={`${
              showPaletteMobile
                ? 'fixed inset-y-0 right-0 z-40 w-72 shadow-2xl'
                : 'hidden lg:flex w-72 xl:w-[300px] flex-shrink-0'
            } flex-col border-l select-none ${
              isDark
                ? 'bg-[#111827] border-[#25324B] text-slate-200'
                : 'bg-white border-slate-300 text-slate-800'
            }`}
          >
            {showPaletteMobile && (
              <button
                type="button"
                onClick={() => setShowPaletteMobile(false)}
                className="lg:hidden absolute top-2 right-2 z-50 px-2 py-0.5 rounded bg-rose-600 text-white text-xs font-bold"
              >
                ✕
              </button>
            )}

            {/* Candidate Info Header */}
            <div
              className={`px-4 py-3 border-b flex items-center gap-3 flex-shrink-0 ${
                isDark ? 'border-[#25324B]' : 'border-slate-200'
              }`}
            >
              <CandidateAvatar size="md" />
              <div className="min-w-0">
                <div className="font-bold text-sm truncate">{candidateName}</div>
                <div className="text-[11px] opacity-65">
                  {session.questions.filter(
                    (q) =>
                      q.status === 'ANSWERED' ||
                      q.status === 'ANSWERED_AND_MARKED_FOR_REVIEW'
                  ).length}{' '}
                  / {paper.totalQuestions} Answered Overall
                </div>
              </div>
            </div>

            {/* 5-Status Live Legend (Dashed top box style like Screenshots 2 & 3) */}
            <div
              className={`p-3 border-b text-[11px] space-y-2.5 flex-shrink-0 ${
                isDark ? 'border-[#25324B]' : 'border-slate-200'
              }`}
            >
              <div className="grid grid-cols-2 gap-x-2 gap-y-2.5">
                <div className="flex items-center gap-2">
                  <PaletteShapeIcon
                    status="ANSWERED"
                    label={paletteCounts.answered}
                    size="sm"
                    isDark={isDark}
                  />
                  <span className="font-medium leading-tight">Answered</span>
                </div>

                <div className="flex items-center gap-2">
                  <PaletteShapeIcon
                    status="NOT_ANSWERED"
                    label={paletteCounts.notAnswered}
                    size="sm"
                    isDark={isDark}
                  />
                  <span className="font-medium leading-tight">Not Answered</span>
                </div>

                <div className="flex items-center gap-2">
                  <PaletteShapeIcon
                    status="NOT_VISITED"
                    label={paletteCounts.notVisited}
                    size="sm"
                    isDark={isDark}
                  />
                  <span className="font-medium leading-tight">Not Visited</span>
                </div>

                <div className="flex items-center gap-2">
                  <PaletteShapeIcon
                    status="MARKED_FOR_REVIEW"
                    label={paletteCounts.marked}
                    size="sm"
                    isDark={isDark}
                  />
                  <span className="font-medium leading-tight">
                    Marked for Review
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-0.5">
                <PaletteShapeIcon
                  status="ANSWERED_AND_MARKED_FOR_REVIEW"
                  label={paletteCounts.answeredMarked}
                  size="sm"
                  isDark={isDark}
                />
                <span className="font-medium leading-tight">
                  Answered &amp; Marked for Review (will also be evaluated)
                </span>
              </div>
            </div>

            {/* Cobalt Section Strip inside Palette */}
            <div className="bg-[#2D70B6] text-white px-3 py-2 flex items-center justify-between gap-2 flex-shrink-0">
              <span className="text-xs font-bold truncate">
                {paletteScope === 'ALL'
                  ? 'All Questions'
                  : paletteScope === 'SUBJECT'
                  ? activeSectionEntry?.subject.name
                  : activeSectionEntry?.label}
              </span>
              <div className="flex items-center rounded bg-black/20 p-0.5 text-[10px] font-bold flex-shrink-0">
                {(['SECTION', 'SUBJECT', 'ALL'] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setPaletteScope(sc)}
                    className={`px-1.5 py-0.5 rounded transition-colors ${
                      paletteScope === sc
                        ? 'bg-white text-[#2D70B6]'
                        : 'text-white/80 hover:text-white'
                    }`}
                  >
                    {sc === 'SECTION' ? 'Sec' : sc === 'SUBJECT' ? 'Sub' : 'All'}
                  </button>
                ))}
              </div>
            </div>

            {/* Choose a Question Palette Grid */}
            <div
              className={`flex-1 overflow-y-auto p-3 ${
                isDark ? 'bg-[#0F172A]' : 'bg-[#E5F0FA]/70'
              }`}
            >
              <div className="text-[11px] font-semibold mb-2.5 opacity-80">
                Choose a Question
              </div>

              <div className="grid grid-cols-4 gap-2.5 place-items-center">
                {paletteQuestions.map((q) => (
                  <button
                    key={q.qNum}
                    type="button"
                    onClick={() => {
                      navigateToQuestion(q.qNum);
                      setShowPaletteMobile(false);
                    }}
                    className="focus:outline-none hover:scale-105 transition-transform"
                  >
                    <PaletteShapeIcon
                      status={q.status}
                      label={q.qNum}
                      size="md"
                      isDark={isDark}
                      isActive={q.qNum === session.activeQNum}
                    />
                  </button>
                ))}
              </div>
            </div>

            {/* Bottom Submit Button */}
            <div
              className={`p-3 border-t flex-shrink-0 ${
                isDark
                  ? 'bg-[#111827] border-[#25324B]'
                  : 'bg-[#F8FAFC] border-slate-200'
              }`}
            >
              <button
                type="button"
                onClick={() => setSubmitStep('SUMMARY')}
                className="w-full py-2.5 rounded bg-[#4A8AC9] hover:bg-[#2D70B6] text-white font-bold text-xs sm:text-sm tracking-wide transition-colors shadow-sm"
              >
                Submit
              </button>
            </div>
          </aside>
        )}
      </div>
        </>
      )}

      {/* ================= 4. MODALS ================= */}

      {/* Two-Step Submit Summary & Final Confirmation */}
      {submitStep === 'SUMMARY' && (
        <ExamSummaryModal
          paper={paper}
          questions={session.questions}
          modernDark={cbtInterface === 'DEFAULT'}
          onClose={() => setSubmitStep('NONE')}
          onProceedToConfirm={() => setSubmitStep('CONFIRM')}
        />
      )}

      {submitStep === 'CONFIRM' && (
        <ConfirmSubmitModal
          modernDark={cbtInterface === 'DEFAULT'}
          onCancel={() => setSubmitStep('SUMMARY')}
          onConfirm={finalizeSubmitExam}
        />
      )}

      {/* Instructions / Marking Scheme Modal */}
      {showInstructionsModal && (
        <div
          className="modal-overlay p-4"
          onClick={() => setShowInstructionsModal(false)}
        >
          <div
            className="bg-exam-surface border border-exam-border rounded-2xl p-6 max-w-2xl w-full max-h-[88vh] overflow-auto text-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center pb-3 mb-4 border-b border-exam-border">
              <h3 className="font-bold text-white text-lg">
                Instructions &amp; Marking Scheme
              </h3>
              <button
                onClick={() => setShowInstructionsModal(false)}
                className="text-slate-400 text-xl hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-5 text-xs bg-exam-card p-3.5 rounded-xl border border-exam-border">
              <div className="flex items-center gap-2">
                <PaletteShapeIcon status="NOT_VISITED" size="sm" isDark />
                <span>Not Visited</span>
              </div>
              <div className="flex items-center gap-2">
                <PaletteShapeIcon status="NOT_ANSWERED" size="sm" isDark />
                <span>Not Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <PaletteShapeIcon status="ANSWERED" size="sm" isDark />
                <span>Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <PaletteShapeIcon status="MARKED_FOR_REVIEW" size="sm" isDark />
                <span>Marked for Review</span>
              </div>
              <div className="flex items-center gap-2 col-span-2">
                <PaletteShapeIcon status="ANSWERED_AND_MARKED_FOR_REVIEW" size="sm" isDark />
                <span>Answered &amp; Marked (evaluated)</span>
              </div>
            </div>

            {paper.subjects.map((sub) => (
              <div key={sub.name} className="mb-5">
                <h4 className="text-brand-purple-light font-bold mb-2 text-sm">
                  {sub.name}
                </h4>
                {sub.sections.map((sec) => (
                  <div
                    key={sec.sectionName}
                    className="bg-exam-card rounded-xl p-3 mb-2 text-xs sm:text-sm border border-exam-border/60"
                  >
                    <div className="font-semibold text-white">
                      {sec.sectionName} (Q{sec.questionRange.start}–Q{sec.questionRange.end})
                    </div>
                    <div className="text-slate-400 mt-1 flex flex-wrap gap-4">
                      <span>Type: {sec.questionType.replace(/_/g, ' ')}</span>
                      <span className="text-emerald-400 font-bold">+{sec.fullMarks}</span>
                      <span className="text-rose-400 font-bold">{sec.negativeMarks}</span>
                      {sec.partialMarkingMode === 'JEE_ADV_PARTIAL' && (
                        <span className="text-purple-400">Partial Marking</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Full Question Paper Modal (Original Uploaded PDF + Sliced Questions) */}
      {showQuestionPaperModal && (
        <FullQuestionPaperModal
          paperId={paper.id}
          paperTitle={paper.title}
          activeQNum={session.activeQNum}
          modernDark={cbtInterface === 'DEFAULT'}
          onJumpToQuestion={(qNum) => {
            navigateToQuestion(qNum);
            setShowQuestionPaperModal(false);
          }}
          onClose={() => setShowQuestionPaperModal(false)}
        />
      )}

      {/* Constants Modal */}
      {showConstants && constantsImageUrl && (
        <div className="modal-overlay p-4" onClick={() => setShowConstants(false)}>
          <div
            className="bg-white rounded-2xl p-4 max-w-3xl w-full max-h-[90vh] overflow-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between mb-3">
              <h3 className="font-bold text-slate-800 text-lg">
                Important Constants
              </h3>
              <button
                onClick={() => setShowConstants(false)}
                className="text-slate-500 text-xl"
              >
                ✕
              </button>
            </div>
            <img src={constantsImageUrl} alt="Constants" className="w-full h-auto" />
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
              className="sticky top-2 float-right z-10 w-9 h-9 rounded-full bg-slate-700/85 hover:bg-slate-900 text-white flex items-center justify-center text-lg font-bold shadow-lg"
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
        <div
          className="modal-overlay p-4"
          onClick={() => setShowExitConfirm(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`rounded-2xl border p-6 max-w-md w-full space-y-4 shadow-2xl ${
              isDark || cbtInterface === 'DEFAULT'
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
                <p
                  className={`text-sm mt-1 leading-relaxed ${
                    isDark || cbtInterface === 'DEFAULT' ? 'text-exam-muted' : 'text-slate-600'
                  }`}
                >
                  Your answers and question progress are saved automatically in your
                  local database so you can resume anytime from Tests. Do you want to
                  exit the exam screen?
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className={`px-4 py-2 rounded-xl text-sm font-semibold border transition-colors ${
                  isDark || cbtInterface === 'DEFAULT'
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

      {/* Start Fresh Confirmation Modal */}
      {showStartFreshConfirm && (
        <div
          className="modal-overlay p-4"
          onClick={() => setShowStartFreshConfirm(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="rounded-2xl border p-6 max-w-md w-full space-y-4 shadow-2xl bg-[#202834] border-[#3E4E62] text-[#EDF1F5]"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-400 flex items-center justify-center text-lg flex-shrink-0">
                ↺
              </div>
              <div>
                <h3 className="text-lg font-bold">Start Test Fresh?</h3>
                <p className="text-sm mt-1 leading-relaxed text-[#9AA8AA]">
                  This will clear your current answers and reset the timer back to Q1. Are you sure you want to start fresh?
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowStartFreshConfirm(false)}
                className="px-4 py-2 rounded-xl text-sm font-semibold border bg-[#181E28] border-[#3E4E62] text-[#E8CCB0] hover:border-[#D2AA85] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmStartFresh}
                className="px-4 py-2 rounded-xl text-sm font-bold bg-gradient-purple hover:brightness-105 text-[#181E28] shadow-sm transition-colors"
              >
                Yes, Start Fresh
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---- Scrollable Full Question Paper Modal (Original PDF + Sliced View) ----
function FullQuestionPaperModal({
  paperId,
  paperTitle,
  activeQNum,
  modernDark = false,
  onJumpToQuestion,
  onClose,
}: {
  paperId: string;
  paperTitle: string;
  activeQNum?: number;
  modernDark?: boolean;
  onJumpToQuestion: (qNum: number) => void;
  onClose: () => void;
}) {
  const [viewMode, setViewMode] = useState<'ORIGINAL_PDF' | 'SLICED'>('ORIGINAL_PDF');
  const [items, setItems] = useState<Array<{ qNum: number; url: string; sourcePages: number[] }>>([]);
  const [loading, setLoading] = useState(true);
  const [pdfFileName, setPdfFileName] = useState<string>('');
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pdfZoom, setPdfZoom] = useState(1.0);
  const [renderingPage, setRenderingPage] = useState(false);

  const pdfRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<{ cancel: () => void } | null>(null);

  useEffect(() => {
    let active = true;
    const urls: string[] = [];

    Promise.all([getPaperPdf(paperId), getAllQuestionImages(paperId)])
      .then(async ([pdfRec, records]) => {
        if (!active) return;

        const mapped = records.map((r) => {
          const url = URL.createObjectURL(r.blob);
          urls.push(url);
          return {
            qNum: r.qNum,
            url,
            sourcePages: r.sourcePages || [0],
          };
        });
        setItems(mapped);

        if (pdfRec?.blob) {
          setPdfFileName(pdfRec.fileName || 'Original Question Paper.pdf');
          const doc = await pdfjsLib.getDocument({
            data: await pdfRec.blob.arrayBuffer(),
          }).promise;
          if (!active) return;
          pdfRef.current = doc;
          setNumPages(doc.numPages);

          // Automatically jump directly to the PDF page containing the currently open question
          const activeSlice = mapped.find((m) => m.qNum === activeQNum);
          const initialPage =
            activeSlice && activeSlice.sourcePages.length > 0
              ? Math.min(doc.numPages, Math.max(1, activeSlice.sourcePages[0] + 1))
              : 1;
          setCurrentPage(initialPage);
          setViewMode('ORIGINAL_PDF');
        } else {
          setViewMode('SLICED');
        }

        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      renderTaskRef.current?.cancel();
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [paperId, activeQNum]);

  useEffect(() => {
    if (viewMode !== 'ORIGINAL_PDF' || !pdfRef.current || loading || numPages === 0) {
      return;
    }
    let active = true;
    renderTaskRef.current?.cancel();
    setRenderingPage(true);

    pdfRef.current
      .getPage(currentPage)
      .then(async (page) => {
        if (!active || !canvasRef.current) return;
        const viewport = page.getViewport({ scale: 1.75 * pdfZoom });
        const canvas = canvasRef.current;
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const task = page.render({ canvasContext: ctx, viewport });
        renderTaskRef.current = task;
        try {
          await task.promise;
        } catch (err) {
          // Ignore cancellation errors when rapidly changing pages/zoom
          if ((err as { name?: string })?.name !== 'RenderingCancelledException') {
            console.error(err);
          }
        } finally {
          if (active) setRenderingPage(false);
        }
      })
      .catch(() => {
        if (active) setRenderingPage(false);
      });

    return () => {
      active = false;
      renderTaskRef.current?.cancel();
    };
  }, [viewMode, currentPage, pdfZoom, loading, numPages]);

  const hasOriginalPdf = numPages > 0;
  const currentQSourcePage =
    items.find((i) => i.qNum === activeQNum)?.sourcePages?.[0];

  return (
    <div className="modal-overlay p-3 sm:p-4" onClick={onClose}>
      <div
        className={`rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl border ${
          modernDark
            ? 'bg-[#19202B] text-[#EDF1F5] border-[#3E4E62]'
            : 'bg-white text-slate-800 border-slate-300'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header with Original PDF <-> Sliced View Switcher */}
        <div
          className={`px-4 sm:px-5 py-3 flex items-center justify-between gap-3 flex-wrap flex-shrink-0 border-b ${
            modernDark
              ? 'bg-[#222B38] text-[#EDF1F5] border-[#3E4E62]'
              : 'bg-[#2D70B6] text-white border-transparent'
          }`}
        >
          <div className="min-w-0">
            <div className="font-bold text-sm sm:text-base truncate">
              Question Paper — {paperTitle}
            </div>
            {viewMode === 'ORIGINAL_PDF' && pdfFileName && (
              <div
                className={`text-[11px] truncate ${
                  modernDark ? 'text-[#9AA8AA]' : 'text-white/80'
                }`}
              >
                Original Uploaded PDF: {pdfFileName}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
            {/* Switch between Real Original PDF & Sliced Questions */}
            <div
              className={`inline-flex items-center rounded-lg p-0.5 text-xs font-bold border ${
                modernDark
                  ? 'bg-[#181E28] border-[#3E4E62]'
                  : 'bg-black/20 border-white/20'
              }`}
            >
              <button
                type="button"
                disabled={!hasOriginalPdf}
                onClick={() => setViewMode('ORIGINAL_PDF')}
                className={`px-3 py-1 rounded-md transition-colors disabled:opacity-40 ${
                  viewMode === 'ORIGINAL_PDF'
                    ? modernDark
                      ? 'bg-gradient-purple text-[#181E28]'
                      : 'bg-white text-[#2D70B6]'
                    : modernDark
                    ? 'text-[#9AA8AA] hover:text-[#EDF1F5]'
                    : 'text-white/85 hover:text-white'
                }`}
                title={
                  hasOriginalPdf
                    ? 'View original uploaded PDF directly'
                    : 'Original PDF file was not stored for this paper'
                }
              >
                📄 Original PDF
              </button>
              <button
                type="button"
                onClick={() => setViewMode('SLICED')}
                className={`px-3 py-1 rounded-md transition-colors ${
                  viewMode === 'SLICED'
                    ? modernDark
                      ? 'bg-gradient-purple text-[#181E28]'
                      : 'bg-white text-[#2D70B6]'
                    : modernDark
                    ? 'text-[#9AA8AA] hover:text-[#EDF1F5]'
                    : 'text-white/85 hover:text-white'
                }`}
              >
                ✂ Sliced ({items.length})
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="opacity-80 hover:opacity-100 text-xl leading-none px-1.5"
              aria-label="Close question paper"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Controls Bar for Original PDF */}
        {!loading && viewMode === 'ORIGINAL_PDF' && hasOriginalPdf && (
          <div
            className={`px-4 sm:px-5 py-2.5 border-b flex items-center justify-between gap-3 flex-wrap text-xs flex-shrink-0 ${
              modernDark
                ? 'bg-[#1D2430] border-[#3E4E62] text-[#EDF1F5]'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1}
                className={`px-3 py-1 rounded-lg border font-semibold disabled:opacity-40 ${
                  modernDark
                    ? 'bg-[#252E3D] border-[#3E4E62] hover:border-[#D2AA85]'
                    : 'bg-white border-slate-300 hover:bg-slate-100'
                }`}
              >
                ← Prev Page
              </button>

              <div className="flex items-center gap-1.5 font-mono">
                <span>Page</span>
                <select
                  value={currentPage}
                  onChange={(e) => setCurrentPage(parseInt(e.target.value, 10) || 1)}
                  className={`rounded-lg border px-2 py-1 text-xs font-bold focus:outline-none ${
                    modernDark
                      ? 'bg-[#252E3D] border-[#3E4E62] text-[#E8CCB0]'
                      : 'bg-white border-slate-300 text-slate-800'
                  }`}
                >
                  {Array.from({ length: numPages }, (_, i) => i + 1).map((pg) => (
                    <option key={pg} value={pg}>
                      {pg}
                    </option>
                  ))}
                </select>
                <span>of {numPages}</span>
              </div>

              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
                disabled={currentPage >= numPages}
                className={`px-3 py-1 rounded-lg border font-semibold disabled:opacity-40 ${
                  modernDark
                    ? 'bg-[#252E3D] border-[#3E4E62] hover:border-[#D2AA85]'
                    : 'bg-white border-slate-300 hover:bg-slate-100'
                }`}
              >
                Next Page →
              </button>

              {activeQNum && currentQSourcePage !== undefined && (
                <button
                  type="button"
                  onClick={() =>
                    setCurrentPage(
                      Math.min(numPages, Math.max(1, currentQSourcePage + 1))
                    )
                  }
                  className={`px-2.5 py-1 rounded-lg border font-semibold ${
                    modernDark
                      ? 'bg-[#D2AA85]/18 border-[#D2AA85]/50 text-[#E8CCB0]'
                      : 'bg-blue-50 border-blue-200 text-[#2D70B6]'
                  }`}
                >
                  Jump to Q{activeQNum} (p.{currentQSourcePage + 1})
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPdfZoom((z) => Math.max(0.65, +(z - 0.15).toFixed(2)))}
                className={`px-2.5 py-1 rounded-lg border font-bold ${
                  modernDark
                    ? 'bg-[#252E3D] border-[#3E4E62]'
                    : 'bg-white border-slate-300'
                }`}
                title="Zoom out"
              >
                −
              </button>
              <span className="font-mono text-[11px] w-11 text-center">
                {Math.round(pdfZoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setPdfZoom((z) => Math.min(2.0, +(z + 0.15).toFixed(2)))}
                className={`px-2.5 py-1 rounded-lg border font-bold ${
                  modernDark
                    ? 'bg-[#252E3D] border-[#3E4E62]'
                    : 'bg-white border-slate-300'
                }`}
                title="Zoom in"
              >
                +
              </button>
            </div>
          </div>
        )}

        {/* Body Content */}
        <div
          className={`flex-1 overflow-auto p-4 sm:p-6 ${
            modernDark ? 'bg-[#121922]' : 'bg-slate-100'
          }`}
        >
          {loading ? (
            <div className="py-16 text-center opacity-70 text-sm">
              Loading full question paper…
            </div>
          ) : viewMode === 'ORIGINAL_PDF' && hasOriginalPdf ? (
            <div className="flex flex-col items-center gap-3">
              {renderingPage && (
                <div className="text-xs font-mono opacity-70">
                  Rendering page {currentPage}…
                </div>
              )}
              <canvas
                ref={canvasRef}
                className="max-w-full h-auto rounded-lg shadow-xl border border-black/20 bg-white"
              />
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center opacity-70 text-sm">
              No sliced question images or source PDF stored for this paper.
            </div>
          ) : (
            <div className="space-y-5 max-w-3xl mx-auto">
              {items.map((item) => (
                <div
                  key={item.qNum}
                  className={`rounded-xl border p-4 shadow-sm space-y-2 ${
                    modernDark
                      ? 'bg-[#222B38] border-[#3E4E62]'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div
                    className={`flex items-center justify-between pb-2 border-b ${
                      modernDark ? 'border-white/10' : 'border-slate-100'
                    }`}
                  >
                    <span
                      className={`font-bold text-sm ${
                        modernDark ? 'text-[#E8CCB0]' : 'text-[#2D70B6]'
                      }`}
                    >
                      Question {item.qNum}
                    </span>
                    <button
                      type="button"
                      onClick={() => onJumpToQuestion(item.qNum)}
                      className={`px-3 py-1 rounded text-xs font-bold ${
                        modernDark
                          ? 'bg-gradient-purple text-[#181E28]'
                          : 'bg-[#2D70B6] hover:bg-[#1E5B9A] text-white'
                      }`}
                    >
                      Jump to Q{item.qNum} →
                    </button>
                  </div>
                  <div className="bg-white rounded-lg p-2">
                    <img
                      src={item.url}
                      alt={`Q${item.qNum}`}
                      className="w-full max-w-2xl h-auto block"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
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
    <div className="modal-overlay p-4" onClick={onClose}>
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

function hasResponse(response?: UserResponse): boolean {
  if (!response) return false;
  if (response.type === 'single') return response.value.trim() !== '';
  if (response.type === 'multi') return response.values.length > 0;
  if (response.type === 'numerical') return response.value.trim() !== '';
  return false;
}
