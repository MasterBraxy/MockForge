// ============================================================
// Exam Interface — Full JEE CBT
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
  SectionRule,
  SubjectInfo,
} from '../types';

// ---- Sub-components ----

function CountdownTimer({
  endMs,
  onExpire,
}: {
  endMs: number;
  onExpire: () => void;
}) {
  const [remaining, setRemaining] = useState(Math.max(0, endMs - Date.now()));
  const expired = useRef(false);

  useEffect(() => {
    const id = setInterval(() => {
      const r = Math.max(0, endMs - Date.now());
      setRemaining(r);
      if (r <= 0 && !expired.current) {
        expired.current = true;
        onExpire();
      }
    }, 500);
    return () => clearInterval(id);
  }, [endMs, onExpire]);

  const h = Math.floor(remaining / 3600000);
  const m = Math.floor((remaining % 3600000) / 60000);
  const s = Math.floor((remaining % 60000) / 1000);
  const fmt = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;

  const cls =
    remaining < 300000
      ? 'timer-red'
      : remaining < 900000
      ? 'timer-amber'
      : 'text-slate-200 font-bold font-mono';

  return <span className={`text-xl font-mono ${cls}`}>{fmt}</span>;
}

function OptionCard({
  letter,
  selected,
  multi,
  onClick,
}: {
  letter: string;
  selected: boolean;
  multi: boolean;
  onClick: () => void;
}) {
  return (
    <div
      className={`option-card ${selected ? 'selected' : 'border-exam-border bg-exam-card'}`}
      onClick={onClick}
    >
      <div
        className={`flex-shrink-0 w-8 h-8 rounded-full border-2 flex items-center justify-center
          text-sm font-bold transition-colors ${
            selected
              ? 'border-brand-purple-light bg-brand-purple text-white'
              : 'border-exam-border text-exam-muted'
          }`}
      >
        {multi ? (selected ? '✓' : '') : letter}
      </div>
      <span className={`font-semibold text-base ${selected ? 'text-brand-purple-light' : 'text-exam-text'}`}>
        Option {letter}
      </span>
    </div>
  );
}

function NumericalKeypad({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const handleKey = (k: string) => {
    if (k === 'C') { onChange(''); return; }
    if (k === '⌫') { onChange(value.slice(0, -1)); return; }
    if (k === '-') {
      if (value.startsWith('-')) onChange(value.slice(1));
      else onChange('-' + value);
      return;
    }
    if (k === '.' && value.includes('.')) return; // only one decimal
    if (value === '0' && k !== '.') { onChange(k); return; }
    onChange(value + k);
  };

  return (
    <div className="space-y-3 max-w-xs mx-auto">
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full bg-exam-card border-2 border-indigo-500 rounded-xl px-5 py-3
                   text-2xl font-mono text-white text-center focus:outline-none"
        placeholder="Enter answer…"
      />
      <div className="grid grid-cols-3 gap-2">
        {['7', '8', '9', '4', '5', '6', '1', '2', '3', '-', '0', '.'].map((k) => (
          <button
            key={k}
            className="keypad-btn"
            onClick={() => handleKey(k)}
          >
            {k}
          </button>
        ))}
        <button
          className="keypad-btn col-span-2 text-sm"
          onClick={() => handleKey('⌫')}
        >
          ⌫ Backspace
        </button>
        <button
          className="keypad-btn bg-red-900/40 hover:bg-red-700 text-red-300 text-sm"
          onClick={() => handleKey('C')}
        >
          Clear
        </button>
      </div>
    </div>
  );
}

function QuestionPalette({
  questions,
  paper,
  activeQNum,
  activeSubject,
  onSelect,
}: {
  questions: QuestionState[];
  paper: PaperMetadata;
  activeQNum: number;
  activeSubject: string;
  onSelect: (n: number) => void;
}) {
  const statusColor = (s: QuestionStatus): string => {
    switch (s) {
      case 'NOT_VISITED': return 'bg-slate-700 text-slate-400';
      case 'NOT_ANSWERED': return 'bg-red-600/80 text-white';
      case 'ANSWERED': return 'bg-green-600/90 text-white';
      case 'MARKED_FOR_REVIEW': return 'bg-purple-600/80 text-white';
      case 'ANSWERED_AND_MARKED_FOR_REVIEW': return 'bg-blue-600/90 text-white';
    }
  };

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

  return (
    <div className="flex flex-col h-full bg-exam-surface border-l border-exam-border">
      {/* Legend */}
      <div className="p-4 border-b border-exam-border space-y-1.5 text-xs">
        {[
          { label: 'Not Visited', color: 'bg-slate-700', count: counts.notVisited },
          { label: 'Not Answered', color: 'bg-red-600', count: counts.notAnswered },
          { label: 'Answered', color: 'bg-green-600', count: counts.answered },
          { label: 'Marked for Review', color: 'bg-purple-600', count: counts.marked },
          { label: 'Answered & Marked', color: 'bg-blue-600', count: counts.answeredMarked },
        ].map(({ label, color, count }) => (
          <div key={label} className="flex items-center gap-2">
            <div className={`w-5 h-5 rounded ${color} flex-shrink-0`} />
            <span className="text-slate-400 flex-1">{label}</span>
            <span className="text-slate-300 font-bold">{count}</span>
          </div>
        ))}
      </div>

      {/* Grid */}
      <div className="flex-1 overflow-auto p-4">
        <p className="text-xs text-slate-500 uppercase tracking-wide mb-3 font-semibold">
          {activeSubject}
        </p>
        <div className="grid grid-cols-5 gap-1.5">
          {subQuestions.map((q) => (
            <button
              key={q.qNum}
              onClick={() => onSelect(q.qNum)}
              className={`palette-dot ${statusColor(q.status)} ${
                q.qNum === activeQNum ? 'ring-2 ring-white scale-110' : ''
              }`}
            >
              {q.qNum}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---- Main Exam View ----
export default function ExamView() {
  const { state, dispatch, updateQuestion, navigateToQuestion } = useAppContext();
  const session = state.activeSession!;
  const paper = state.activePaper!;

  const [questionImageUrl, setQuestionImageUrl] = useState<string | null>(null);
  const [imageLoading, setImageLoading] = useState(true);
  const [constantsImageUrl, setConstantsImageUrl] = useState<string | null>(null);
  const [showConstants, setShowConstants] = useState(false);
  const [showScheme, setShowScheme] = useState(false);
  const [showSourcePdf, setShowSourcePdf] = useState(false);
  const [showFullQuestion, setShowFullQuestion] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const activeQ = session.questions.find((q) => q.qNum === session.activeQNum)!;
  const sectionInfo = useMemo(() => getSectionInfo(session.activeQNum, paper), [session.activeQNum, paper]);

  // Reset scroll position when switching questions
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
    return () => { active = false; };
  }, [paper.id, session.activeQNum]);

  // Load constants image once
  useEffect(() => {
    if (paper.constantsPageIndex !== undefined) {
      getConstantsImage(paper.id).then((blob) => {
        if (blob) setConstantsImageUrl(URL.createObjectURL(blob));
      });
    }
  }, [paper.id]);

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
  }, [session.activeQNum]);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const key = e.key.toUpperCase();
      if (['A', 'B', 'C', 'D'].includes(key) && sectionInfo?.section.questionType === 'SINGLE_CORRECT') {
        setResponse({ type: 'single', value: key });
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [sectionInfo]);

  const setResponse = (resp: UserResponse) => {
    if (activeQ.status === 'ANSWERED_AND_MARKED_FOR_REVIEW') {
      updateQuestion({ ...activeQ, response: resp });
    } else {
      updateQuestion({ ...activeQ, response: resp, status: 'ANSWERED' });
    }
  };

  const handleMultiToggle = (letter: string) => {
    const current = activeQ.response?.type === 'multi' ? activeQ.response.values : [];
    const next = current.includes(letter) ? current.filter((v) => v !== letter) : [...current, letter];
    setResponse({ type: 'multi', values: next });
  };

  const saveAndNext = (markForReview = false, withoutSaving = false) => {
    let newStatus: QuestionStatus;
    if (withoutSaving) {
      newStatus = 'MARKED_FOR_REVIEW';
    } else if (markForReview) {
      newStatus = 'ANSWERED_AND_MARKED_FOR_REVIEW';
    } else {
      newStatus = hasResponse(activeQ.response) ? 'ANSWERED' : 'NOT_ANSWERED';
    }

    updateQuestion({ ...activeQ, status: newStatus });

    const nextQ = session.activeQNum < paper.totalQuestions ? session.activeQNum + 1 : null;
    if (nextQ) navigateToQuestion(nextQ);
  };

  const clearResponse = () => {
    updateQuestion({ ...activeQ, response: undefined, status: 'NOT_ANSWERED' });
  };

  const submitExam = async () => {
    if (!confirm('Are you sure you want to submit the exam? This cannot be undone.')) return;
    // Save final time for active question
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

    // If Answer Key was already provided before the test, evaluate immediately and go straight to Scorecard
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
    <div className="h-screen flex flex-col bg-exam-bg overflow-hidden">
      {/* Top Bar */}
      <div className="bg-exam-surface border-b border-exam-border flex items-center px-4 py-2 gap-4 flex-shrink-0">
        <div className="text-sm font-semibold text-slate-300 flex-1 truncate">{paper.title}</div>

        <CountdownTimer endMs={endMs} onExpire={submitExam} />

        <div className="flex gap-2">
          {constantsImageUrl && (
            <button
              onClick={() => setShowConstants(true)}
              className="px-3 py-1.5 bg-exam-card border border-exam-border rounded-lg text-xs text-slate-300 hover:border-indigo-500"
            >
              📐 Constants
            </button>
          )}
          <button
            onClick={() => setShowScheme(true)}
            className="px-3 py-1.5 bg-exam-card border border-exam-border rounded-lg text-xs text-slate-300 hover:border-indigo-500"
          >
            📋 Scheme
          </button>
          <button
            onClick={() => dispatch({ type: 'PAUSE_RESUME' })}
            className="px-3 py-1.5 bg-exam-card border border-exam-border rounded-lg text-xs text-slate-300 hover:border-indigo-500"
          >
            {session.isPaused ? '▶ Resume' : '⏸ Pause'}
          </button>
          <button
            onClick={submitExam}
            className="px-4 py-1.5 bg-red-700 hover:bg-red-600 text-white rounded-lg text-xs font-bold"
          >
            Submit Test
          </button>
        </div>
      </div>

      {/* Subject Tabs */}
      <div className="bg-exam-surface border-b border-exam-border flex flex-shrink-0">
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
              key={sub.name}
              onClick={() => navigateToQuestion(sub.questionRange.start)}
              className={`px-6 py-2.5 text-sm font-semibold flex items-center gap-2 border-b-2 transition-colors ${
                isActive
                  ? 'border-indigo-500 text-indigo-400'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {sub.name}
              <span
                className={`text-xs px-1.5 py-0.5 rounded-full ${
                  answered === total
                    ? 'bg-green-600 text-white'
                    : 'bg-exam-card text-slate-400'
                }`}
              >
                {answered}/{total}
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Area */}
      <div className="flex flex-1 overflow-hidden">
        {/* Question Area (75%) — unified scrollable body + sticky bottom action bar */}
        <div className="flex-1 flex flex-col overflow-hidden">
          <div ref={scrollContainerRef} className="flex-1 overflow-y-auto p-5 space-y-4">
            {/* Question Header */}
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-lg font-bold text-white">Question {session.activeQNum}:</span>
                {sectionInfo && (
                  <>
                    <span className="text-xs bg-green-600/20 text-green-400 border border-green-500/30 px-2.5 py-1 rounded-full font-semibold">
                      +{sectionInfo.section.fullMarks}
                    </span>
                    {sectionInfo.section.negativeMarks !== 0 && (
                      <span className="text-xs bg-red-600/20 text-red-400 border border-red-500/30 px-2.5 py-1 rounded-full font-semibold">
                        {sectionInfo.section.negativeMarks}
                      </span>
                    )}
                    {sectionInfo.section.partialMarkingMode === 'JEE_ADV_PARTIAL' && (
                      <span className="text-xs bg-purple-600/20 text-purple-400 border border-purple-500/30 px-2.5 py-1 rounded-full">
                        Partial
                      </span>
                    )}
                    <span className="text-xs bg-blue-600/20 text-blue-400 border border-blue-500/30 px-2.5 py-1 rounded-full">
                      {sectionInfo.section.questionType.replace('_', ' ')}
                    </span>
                  </>
                )}
              </div>

              {questionImageUrl && (
                <button
                  onClick={() => setShowFullQuestion(true)}
                  className="px-3 py-1.5 bg-exam-card hover:bg-indigo-600/30 border border-exam-border hover:border-indigo-500/50 text-slate-300 hover:text-indigo-300 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5"
                  title="View full question in one frame"
                >
                  🔍 Full View
                </button>
              )}
            </div>

            {/* Question Image Card (Full natural height, scrolls smoothly with options below) */}
            <div className="question-image-card bg-white rounded-2xl shadow-xl min-h-32 p-4">
              {imageLoading ? (
                <div className="text-slate-400 p-8 text-center">Loading question image…</div>
              ) : questionImageUrl ? (
                <img
                  src={questionImageUrl}
                  alt={`Question ${session.activeQNum}`}
                  onClick={() => setShowFullQuestion(true)}
                  title="Click to view full question in one frame"
                  className={`max-w-[780px] w-full sm:w-auto h-auto mx-auto block cursor-zoom-in ${
                    state.settings.invertQuestionImage ? 'invert hue-rotate-180' : ''
                  }`}
                  style={{ imageRendering: 'crisp-edges' }}
                />
              ) : (
                <div className="p-8 text-center space-y-3">
                  <p className="text-slate-600 font-medium">
                    Question image not found for Q{session.activeQNum}.
                  </p>
                  <button
                    onClick={() => setShowSourcePdf(true)}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-semibold transition-colors"
                  >
                    Question image not found — click to view source PDF page
                  </button>
                </div>
              )}
            </div>

            {/* Response Controls */}
            <div className="bg-exam-surface rounded-2xl border border-exam-border p-5">
              {sectionInfo?.section.questionType === 'SINGLE_CORRECT' ||
              sectionInfo?.section.questionType === 'MATCHING_LIST' ? (
                <div className="grid grid-cols-2 gap-3">
                  {['A', 'B', 'C', 'D'].map((letter) => (
                    <OptionCard
                      key={letter}
                      letter={letter}
                      selected={activeQ.response?.type === 'single' && activeQ.response.value === letter}
                      multi={false}
                      onClick={() =>
                        setResponse(
                          activeQ.response?.type === 'single' && activeQ.response.value === letter
                            ? { type: 'single', value: '' }
                            : { type: 'single', value: letter }
                        )
                      }
                    />
                  ))}
                </div>
              ) : sectionInfo?.section.questionType === 'MULTI_CORRECT' ? (
                <div className="grid grid-cols-2 gap-3">
                  {['A', 'B', 'C', 'D'].map((letter) => (
                    <OptionCard
                      key={letter}
                      letter={letter}
                      selected={
                        activeQ.response?.type === 'multi' &&
                        activeQ.response.values.includes(letter)
                      }
                      multi={true}
                      onClick={() => handleMultiToggle(letter)}
                    />
                  ))}
                </div>
              ) : sectionInfo?.section.questionType === 'NUMERICAL' ? (
                <NumericalKeypad
                  value={activeQ.response?.type === 'numerical' ? activeQ.response.value : ''}
                  onChange={(v) => setResponse({ type: 'numerical', value: v })}
                />
              ) : null}
            </div>
          </div>

          {/* Sticky Bottom Action Bar */}
          <div className="flex-shrink-0 border-t border-exam-border bg-exam-surface px-5 py-3 flex items-center gap-3 flex-wrap">
            <button
              onClick={() => session.activeQNum > 1 && navigateToQuestion(session.activeQNum - 1)}
              className="px-4 py-2.5 bg-exam-card border border-exam-border text-slate-300
                         rounded-xl text-sm font-semibold hover:border-slate-500 transition-colors"
              disabled={session.activeQNum <= 1}
            >
              ← Back
            </button>
            <button
              onClick={clearResponse}
              className="px-4 py-2.5 bg-exam-card border border-red-500/40 text-red-400
                         rounded-xl text-sm font-semibold hover:bg-red-500/10 transition-colors"
            >
              Clear
            </button>
            <button
              onClick={() => saveAndNext(false, true)}
              className="px-4 py-2.5 bg-amber-500/20 border border-amber-500/50 text-amber-400
                         rounded-xl text-sm font-semibold hover:bg-amber-500/30 transition-colors"
            >
              Mark & Next
            </button>
            <button
              onClick={() => saveAndNext(true)}
              className="px-4 py-2.5 bg-blue-600/20 border border-blue-500/50 text-blue-400
                         rounded-xl text-sm font-semibold hover:bg-blue-600/30 transition-colors"
            >
              Save & Mark ★
            </button>
            <button
              onClick={() => saveAndNext(false)}
              className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white
                         rounded-xl text-sm font-bold transition-colors shadow-md"
            >
              Save & Next →
            </button>
          </div>
        </div>

        {/* Palette Sidebar (25%) */}
        <div className="w-56 flex-shrink-0">
          <QuestionPalette
            questions={session.questions}
            paper={paper}
            activeQNum={session.activeQNum}
            activeSubject={session.activeSubjectName}
            onSelect={navigateToQuestion}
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
              <button onClick={() => setShowConstants(false)} className="text-slate-500 text-xl">✕</button>
            </div>
            <img src={constantsImageUrl} alt="Constants" className="w-full h-auto" />
          </div>
        </div>
      )}

      {/* Marking Scheme Modal */}
      {showScheme && (
        <div className="modal-overlay" onClick={() => setShowScheme(false)}>
          <div
            className="bg-exam-surface border border-exam-border rounded-2xl p-6 max-w-2xl w-full max-h-[90vh] overflow-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between mb-4">
              <h3 className="font-bold text-slate-200 text-lg">Marking Scheme</h3>
              <button onClick={() => setShowScheme(false)} className="text-slate-500 text-xl hover:text-slate-300">✕</button>
            </div>
            {paper.subjects.map((sub) => (
              <div key={sub.name} className="mb-6">
                <h4 className="text-indigo-400 font-bold mb-2">{sub.name}</h4>
                {sub.sections.map((sec) => (
                  <div key={sec.sectionName} className="bg-exam-card rounded-xl p-3 mb-2 text-sm">
                    <div className="font-semibold text-slate-200">{sec.sectionName}</div>
                    <div className="text-slate-400 mt-1 flex gap-4">
                      <span>Type: {sec.questionType.replace(/_/g, ' ')}</span>
                      <span>+{sec.fullMarks}</span>
                      <span>{sec.negativeMarks}</span>
                      {sec.partialMarkingMode === 'JEE_ADV_PARTIAL' && <span className="text-purple-400">Partial Marking</span>}
                      {sec.maxAttempts && <span className="text-amber-400">Cap: {sec.maxAttempts}</span>}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
      {/* Full-Question Lightbox Modal (Fits entire question in one frame) */}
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
    return () => { active = false; };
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
    return () => { active = false; };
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
                <span>Page {currentPage} / {numPages}</span>
                <button
                  onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
                  disabled={currentPage >= numPages}
                  className="px-2.5 py-1 bg-exam-card rounded border border-exam-border disabled:opacity-40"
                >
                  →
                </button>
              </div>
            )}
            <button onClick={onClose} className="text-slate-400 hover:text-white text-xl">✕</button>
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
