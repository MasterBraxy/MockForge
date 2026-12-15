// ============================================================
// Test Analysis & Results Dashboard (Dark Analytics UI)
// Overview · Subject Breakdown · Time Analysis · Review Exam
// + Slide-Over Question Review Drawer & Official Solution PDF
// ============================================================

import React, { useState, useEffect, useRef, useMemo } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { useAppContext, createExamSession } from '../context/AppContext';
import {
  getResultsByPaper,
  getSolutionPdf,
  getQuestionNotesByPaper,
  saveQuestionNote,
  getPaper,
  getSession,
  getAllSessions,
  getAnswerKey,
  saveResult,
  saveSession,
  deleteActiveSessionsForPaper,
} from '../services/dbService';
import {
  evaluateFullTest,
  formatOptionKeyDisplay,
} from '../utils/markingEngine';
import {
  TestResult,
  QuestionResult,
  SubjectResult,
  QuestionNote,
  PaperMetadata,
  AnswerKeyEntry,
  QuestionState,
  QuestionType,
} from '../types';
import QuestionReviewDrawer, {
  formatOfficialAnswer,
  formatTimeShort,
  formatUserResponse,
} from '../components/results/QuestionReviewDrawer';
import {
  ExpandedTimeGraphModal,
  TimeAnalysisView,
  TimePerQuestionCard,
} from '../components/results/TimeAnalysisPanel';
import ShareResultCardModal from '../components/results/ShareResultCardModal';
import UpdateAnswerKeyModal from '../components/results/UpdateAnswerKeyModal';
import ChapterReportsView from '../components/results/ChapterReportsView';
import ScorePotentialView from '../components/results/ScorePotentialView';
import InsightsView from '../components/results/InsightsView';
import {
  QuestionJourneyView,
  ScoreProgressView,
  SubjectJourneyView,
} from '../components/results/JourneyViews';

type AnalysisTab =
  | 'overview'
  | 'review'
  | 'subjects'
  | 'chapters'
  | 'potential'
  | 'insights'
  | 'time'
  | 'progress'
  | 'qjourney'
  | 'sjourney'
  | 'bookmarks';
type ReviewFilter = 'all' | 'correct' | 'partial' | 'incorrect' | 'unattempted';

function titleCase(str: string): string {
  return str.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

function getSubjectAccent(name: string) {
  const upper = name.toUpperCase();
  if (upper.includes('PHYS')) return { text: 'text-sky-400', stroke: '#38BDF8' };
  if (upper.includes('CHEM')) return { text: 'text-amber-400', stroke: '#F59E0B' };
  if (upper.includes('MATH')) return { text: 'text-violet-400', stroke: '#A78BFA' };
  return { text: 'text-teal-400', stroke: '#2EC4B6' };
}

function getPerformanceMessage(result: TestResult): {
  headline: string;
  subline: string;
} {
  const accPct = Math.round(result.accuracy * 100);
  const negLost = result.questions
    .filter((q) => q.marksAwarded < 0)
    .reduce((s, q) => s + Math.abs(q.marksAwarded), 0);

  if (result.attempted === 0) {
    return {
      headline: 'No questions were attempted in this session.',
      subline: 'Review the Question Map below and inspect key problems in Question Review.',
    };
  }
  if (result.percentage >= 75 && accPct >= 80) {
    return {
      headline: 'Outstanding precision and strong command across sections.',
      subline: 'Inspect the remaining skipped or slow questions to push toward peak rank.',
    };
  }
  if (result.percentage >= 45 && accPct >= 70) {
    return {
      headline: 'Solid accuracy foundation — now focus on increasing attempt speed.',
      subline: `You kept negative marks to -${negLost}. Review skipped questions for extra score gains.`,
    };
  }
  if (accPct < 60 && negLost > 0) {
    return {
      headline: `Accuracy check: -${negLost} marks lost in negative marking.`,
      subline: 'Inspect incorrect picks below to separate concept gaps from risky guesses.',
    };
  }
  return {
    headline: 'Keep analyzing — every reviewed mistake builds exam-day consistency.',
    subline: 'Click any question tile in the map below to review the solution and log notes.',
  };
}

// ---- Radial Arc Score Gauge matching Image 6 ----
function ScoreArcGauge({
  score,
  maxScore,
  accuracyPct,
}: {
  score: number;
  maxScore: number;
  accuracyPct: number;
}) {
  const pct = maxScore > 0 ? Math.max(0, Math.min(1, score / maxScore)) : 0;
  const radius = 58;
  const cx = 80;
  const cy = 76;
  const startAngle = 140;
  const sweep = 260;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const polar = (deg: number) => ({
    x: cx + radius * Math.cos(toRad(deg)),
    y: cy + radius * Math.sin(toRad(deg)),
  });

  const arcPath = (fromDeg: number, toDeg: number) => {
    const start = polar(fromDeg);
    const end = polar(toDeg);
    const largeArc = toDeg - fromDeg > 180 ? 1 : 0;
    return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
  };

  const progressDeg = startAngle + Math.max(2, sweep * pct);
  const knob = polar(progressDeg);

  return (
    <div className="relative flex flex-col items-center justify-center pt-1 pb-2">
      <svg viewBox="0 0 160 124" className="w-48 h-36 overflow-visible">
        <defs>
          <linearGradient id="mfScoreArcGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#F43F5E" />
            <stop offset="50%" stopColor="#6C63FF" />
            <stop offset="100%" stopColor="#2EC4B6" />
          </linearGradient>
        </defs>
        {/* Tick marks */}
        {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
          const deg = startAngle + sweep * t;
          const inner = {
            x: cx + (radius + 6) * Math.cos(toRad(deg)),
            y: cy + (radius + 6) * Math.sin(toRad(deg)),
          };
          const outer = {
            x: cx + (radius + 11) * Math.cos(toRad(deg)),
            y: cy + (radius + 11) * Math.sin(toRad(deg)),
          };
          return (
            <line
              key={i}
              x1={inner.x}
              y1={inner.y}
              x2={outer.x}
              y2={outer.y}
              stroke="#3F3F46"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          );
        })}

        {/* Track */}
        <path
          d={arcPath(startAngle, startAngle + sweep)}
          fill="none"
          stroke="#1F2937"
          strokeWidth="10"
          strokeLinecap="round"
        />
        {/* Active Arc */}
        {pct > 0 && (
          <path
            d={arcPath(startAngle, progressDeg)}
            fill="none"
            stroke="url(#mfScoreArcGrad)"
            strokeWidth="10"
            strokeLinecap="round"
          />
        )}
        {/* Indicator Dot */}
        <circle
          cx={knob.x}
          cy={knob.y}
          r="4.5"
          fill={pct >= 0.5 ? '#2EC4B6' : '#FB7185'}
          stroke="#090D16"
          strokeWidth="2"
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center pt-5 pointer-events-none">
        <div className="flex items-baseline gap-1">
          <span className="text-4xl font-black text-white tracking-tight">
            {score}
          </span>
          <span className="text-sm font-semibold text-zinc-400">
            /{maxScore}
          </span>
        </div>
        <div className="text-[11px] font-bold tracking-wider uppercase text-zinc-200 mt-1">
          {accuracyPct.toFixed(1)}% Accuracy
        </div>
      </div>
    </div>
  );
}

// ---- Subject Circular Progress Ring matching Image 8 ----
function SubjectRing({ pct, color }: { pct: number; color: string }) {
  const r = 24;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  const offset = circ - (clamped / 100) * circ;

  return (
    <div className="relative w-16 h-16 flex items-center justify-center flex-shrink-0">
      <svg viewBox="0 0 60 60" className="w-full h-full -rotate-90">
        <circle
          cx="30"
          cy="30"
          r={r}
          fill="none"
          stroke="#27272A"
          strokeWidth="4.5"
        />
        <circle
          cx="30"
          cy="30"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
        />
      </svg>
      <span className="absolute text-xs font-bold text-zinc-200">
        {Math.round(clamped)}%
      </span>
    </div>
  );
}

export default function ResultsView() {
  const { state, dispatch, refreshPapers } = useAppContext();
  const [paper, setPaper] = useState<PaperMetadata>(state.activePaper!);

  const [result, setResult] = useState<TestResult | null>(null);
  const [activeTab, setActiveTab] = useState<AnalysisTab>('overview');
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('ALL');
  const [drawerQNum, setDrawerQNum] = useState<number | null>(null);
  const [showExpandedGraph, setShowExpandedGraph] = useState(false);
  const [showShareResultModal, setShowShareResultModal] = useState(false);
  const [showUpdateKeyModal, setShowUpdateKeyModal] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [recalcNotice, setRecalcNotice] = useState<string | null>(null);
  const [hasSolutionPdf, setHasSolutionPdf] = useState(false);
  const [solutionModalQNum, setSolutionModalQNum] = useState<number | null>(null);
  const [notesMap, setNotesMap] = useState<Map<number, QuestionNote>>(new Map());

  useEffect(() => {
    const targetPaper = state.activePaper!;
    setPaper(targetPaper);

    getPaper(targetPaper.id).then((fresh) => {
      if (fresh) setPaper(fresh);
    });

    getResultsByPaper(targetPaper.id).then((results) => {
      const latest = results.sort((a, b) => b.submittedAt - a.submittedAt)[0];
      if (latest) setResult(latest);
    });

    getSolutionPdf(targetPaper.id).then((pdfRecord) => {
      if (pdfRecord) setHasSolutionPdf(true);
    });

    getQuestionNotesByPaper(targetPaper.id).then((notes) => {
      const map = new Map<number, QuestionNote>();
      for (const n of notes) map.set(n.qNum, n);
      setNotesMap(map);
    });
  }, [state.activePaper]);

  const handleSaveNote = async (note: QuestionNote) => {
    await saveQuestionNote(note);
    setNotesMap((prev) => {
      const next = new Map(prev);
      next.set(note.qNum, note);
      return next;
    });
  };

  const getQuestionTypeOfQ = (qNum: number): QuestionType => {
    for (const sub of paper.subjects) {
      for (const sec of sub.sections) {
        if (qNum >= sec.questionRange.start && qNum <= sec.questionRange.end) {
          return sec.questionType;
        }
      }
    }
    return 'SINGLE_CORRECT';
  };

  const getSubjectOfQ = (qNum: number): string =>
    paper.subjects.find(
      (s) => qNum >= s.questionRange.start && qNum <= s.questionRange.end
    )?.name ?? 'GENERAL';

  const handleRecalculateScore = async (overrideEntries?: AnswerKeyEntry[]) => {
    if (!result) return;
    setRecalculating(true);
    setRecalcNotice(null);
    try {
      const latestPaper = (await getPaper(paper.id)) ?? paper;
      setPaper(latestPaper);

      let savedSession = await getSession(result.sessionId);
      if (!savedSession) {
        const allSess = await getAllSessions();
        savedSession = allSess
          .filter((s) => s.paperId === paper.id && s.submittedAt)
          .sort((a, b) => (b.submittedAt ?? 0) - (a.submittedAt ?? 0))[0];
      }

      const qStates: QuestionState[] =
        savedSession?.questions ??
        result.questions.map((qr) => ({
          qNum: qr.qNum,
          status: qr.userResponse ? 'ANSWERED' : 'NOT_ANSWERED',
          response: qr.userResponse,
          timeSpentMs: qr.timeSpentMs,
        }));

      const savedKey = await getAnswerKey(paper.id);
      const keyEntries: AnswerKeyEntry[] =
        overrideEntries ??
        (savedKey && savedKey.entries.length > 0
          ? savedKey.entries
          : result.questions
              .filter((q) => q.officialAnswer !== '?')
              .map((q) => ({
                qNum: q.qNum,
                answer: q.officialAnswer,
                isBonus: q.status === 'BONUS',
              })));

      if (keyEntries.length === 0) {
        setRecalcNotice('No saved answer key found — use "Update Key" to provide answers first.');
        return;
      }

      const visitLog = savedSession?.visitLog ?? result.visitLog;
      const freshEval = evaluateFullTest(
        result.sessionId,
        paper.id,
        qStates,
        keyEntries,
        latestPaper,
        visitLog
      );
      const updatedResult: TestResult = {
        ...freshEval,
        id: result.id,
        submittedAt: result.submittedAt,
        visitLog,
        answerChangesByQ: freshEval.answerChangesByQ ?? result.answerChangesByQ,
        revisitsByQ: freshEval.revisitsByQ ?? result.revisitsByQ,
      };
      await saveResult(updatedResult);
      const oldScore = result.totalScore;
      setResult(updatedResult);
      refreshPapers();

      if (updatedResult.totalScore !== oldScore || updatedResult.correct !== result.correct) {
        setRecalcNotice(
          `✓ Recalculated cleanly: Score updated from ${oldScore} → ${updatedResult.totalScore} / ${updatedResult.maxScore} (${updatedResult.correct} correct).`
        );
      } else {
        setRecalcNotice(
          `✓ Score verified up to date (${updatedResult.totalScore} / ${updatedResult.maxScore}).`
        );
      }
    } finally {
      setRecalculating(false);
    }
  };

  // Detect if saved result has MCQ questions evaluated before 1/2/3/4 equivalence fix
  const hasOutdatedNumericMcqEval = useMemo(() => {
    if (!result) return false;
    return result.questions.some((qr) => {
      const qType = getQuestionTypeOfQ(qr.qNum);
      if (qType === 'NUMERICAL' || qr.status === 'BONUS') return false;
      const ans = String(qr.officialAnswer).trim();
      if (!/[1-4]/.test(ans)) return false;
      const tempStates: QuestionState[] = [
        {
          qNum: qr.qNum,
          status: qr.userResponse ? 'ANSWERED' : 'NOT_ANSWERED',
          response: qr.userResponse,
          timeSpentMs: qr.timeSpentMs,
        },
      ];
      const fresh = evaluateFullTest(
        result.sessionId,
        paper.id,
        tempStates,
        [{ qNum: qr.qNum, answer: qr.officialAnswer }],
        paper
      ).questions.find((q) => q.qNum === qr.qNum);
      return Boolean(fresh && fresh.marksAwarded !== qr.marksAwarded);
    });
  }, [result, paper]);

  const filteredQuestions = useMemo(() => {
    if (!result) return [];
    return result.questions.filter((q) => {
      if (subjectFilter !== 'ALL' && getSubjectOfQ(q.qNum) !== subjectFilter) {
        return false;
      }
      if (activeTab === 'bookmarks') {
        const rec = notesMap.get(q.qNum);
        return Boolean(rec && (rec.bookmarked || rec.mistakeTag || rec.note.trim()));
      }
      if (reviewFilter === 'all') return true;
      if (reviewFilter === 'correct') {
        return q.status === 'CORRECT' || q.status === 'BONUS';
      }
      return q.status.toLowerCase() === reviewFilter;
    });
  }, [result, subjectFilter, activeTab, reviewFilter, notesMap, paper.subjects]);

  if (!result) {
    return (
      <div className="min-h-screen bg-[#06070A] flex items-center justify-center">
        <div className="text-zinc-400 text-base animate-pulse">
          Loading Test Analysis…
        </div>
      </div>
    );
  }

  const accuracyPct = result.accuracy * 100;
  const totalQ = result.questions.length;
  const positiveMarksEarned = result.questions
    .filter((q) => q.marksAwarded > 0)
    .reduce((s, q) => s + q.marksAwarded, 0);
  const negativeMarksLost = result.questions
    .filter((q) => q.marksAwarded < 0)
    .reduce((s, q) => s + Math.abs(q.marksAwarded), 0);
  const avgSecPerQ = totalQ > 0 ? Math.round(result.totalTimeMs / totalQ / 1000) : 0;
  const unattemptedPct = totalQ > 0 ? Math.round((result.unattempted / totalQ) * 100) : 0;
  const msg = getPerformanceMessage(result);
  const bookmarkCount = Array.from(notesMap.values()).filter(
    (n) => n.bookmarked || n.mistakeTag || n.note.trim()
  ).length;

  const drawerQuestion =
    drawerQNum !== null
      ? result.questions.find((q) => q.qNum === drawerQNum) ?? null
      : null;

  const handleReattemptTest = async () => {
    if (!confirm(`Start a fresh attempt for "${paper.title}"? Your previous scorecard will remain saved.`)) {
      return;
    }
    await deleteActiveSessionsForPaper(paper.id);
    const freshSession = createExamSession(paper);
    await saveSession(freshSession);
    dispatch({ type: 'SET_PAPER', paper });
    dispatch({ type: 'SET_SESSION', session: freshSession });
    dispatch({ type: 'SET_VIEW', view: 'EXAM' });
  };

  const navItems: Array<{
    group?: string;
    id: AnalysisTab;
    label: string;
    badge?: number;
  }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'review', label: 'Review Exam' },
    { group: 'PERFORMANCE', id: 'subjects', label: 'Subject Stats' },
    { id: 'chapters', label: 'Chapter Reports' },
    { id: 'potential', label: 'Score Potential' },
    { id: 'insights', label: 'Insights' },
    { group: 'TIME & PROGRESS', id: 'time', label: 'Time Analysis' },
    { id: 'progress', label: 'Score Progress' },
    { id: 'qjourney', label: 'Question Journey' },
    { id: 'sjourney', label: 'Subject Journey' },
    { id: 'bookmarks', label: 'Bookmarks & Notes', badge: bookmarkCount },
  ];

  return (
    <div className="min-h-screen bg-[#06070A] text-zinc-100 flex flex-col lg:flex-row">
      {/* ================= LEFT ANALYTICS SIDEBAR ================= */}
      <aside className="print-hide sticky top-0 z-30 lg:h-screen lg:w-60 xl:w-64 bg-[#090B0F] border-b lg:border-b-0 lg:border-r border-zinc-800/80 flex flex-col justify-between flex-shrink-0 lg:overflow-hidden">
        <div className="flex flex-col flex-1 min-h-0">
          {/* Brand Title */}
          <div className="px-5 py-4 border-b border-zinc-800/80 flex items-center justify-between gap-2 flex-shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#6C63FF] to-[#2EC4B6] flex items-center justify-center flex-shrink-0 shadow-[0_0_20px_rgba(108,99,255,0.4)]">
                <svg className="w-4 h-4 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              </div>
              <div className="leading-tight min-w-0">
                <div className="text-xs font-extrabold text-white truncate">
                  MockForge Test
                </div>
                <div className="text-[11px] font-semibold text-zinc-400">
                  Analysis
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => dispatch({ type: 'SET_VIEW', view: 'HOME' })}
              className="lg:hidden px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-semibold text-zinc-300"
            >
              ← Home
            </button>
          </div>

          {/* Nav Links (Desktop Vertical Scrollable, Mobile Horizontal) */}
          <nav className="p-2.5 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-y-auto flex-1 min-h-0">
            {navItems.map((item) => (
              <React.Fragment key={item.id}>
                {item.group && (
                  <div className="hidden lg:block px-3 pt-4 pb-1 text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                    {item.group}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    window.scrollTo({ top: 0 });
                  }}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 whitespace-nowrap transition-colors flex-shrink-0 ${
                    activeTab === item.id
                      ? 'bg-zinc-800/90 text-white border border-zinc-700/70'
                      : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/70 border border-transparent'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 ? (
                    <span className="px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                      {item.badge}
                    </span>
                  ) : activeTab === item.id ? (
                    <span className="hidden lg:inline text-zinc-400">›</span>
                  ) : null}
                </button>
              </React.Fragment>
            ))}
          </nav>
        </div>

        {/* Bottom Direct Navigation & Quick Actions */}
        <div className="hidden lg:block p-3 border-t border-zinc-800/80 space-y-1.5 flex-shrink-0">
          <div className="px-2 pb-1 text-[11px] text-zinc-500 truncate" title={paper.title}>
            {paper.title}
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="w-full px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-zinc-300 transition-colors text-left"
          >
            ⬇ Download PDF Report
          </button>
          <button
            type="button"
            onClick={handleReattemptTest}
            className="w-full px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-zinc-300 transition-colors text-left"
          >
            ↻ Reattempt Test
          </button>
          <button
            type="button"
            onClick={() => dispatch({ type: 'SET_VIEW', view: 'TESTS' })}
            className="w-full px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-zinc-200 transition-colors text-left"
          >
            📚 Tests Library
          </button>
          <button
            type="button"
            onClick={() => dispatch({ type: 'SET_VIEW', view: 'HOME' })}
            className="w-full px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-zinc-400 hover:text-white transition-colors text-left"
          >
            ← Back to Home
          </button>
        </div>
      </aside>

      {/* ================= MAIN DASHBOARD WORKSPACE ================= */}
      <main className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 sm:py-8">
        <div className="max-w-5xl mx-auto space-y-6">
          {/* Paper Meta Strip */}
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-white">
                {paper.title}
              </h1>
              <p className="text-xs text-zinc-500">
                Submitted {new Date(result.submittedAt).toLocaleString()} ·{' '}
                {paper.examType.replace('_', ' ')}
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={recalculating}
                onClick={() => handleRecalculateScore()}
                className="px-3.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-300 text-xs font-bold transition-colors disabled:opacity-50"
                title="Re-evaluate your submitted answers against the latest official key & fixed option matcher"
              >
                {recalculating ? '⏳ Recalculating…' : '↻ Recalculate Score'}
              </button>
              <button
                type="button"
                onClick={() => setShowUpdateKeyModal(true)}
                className="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-xs font-semibold transition-colors"
                title="Replace Answer Key PDF or edit individual keys and recalculate"
              >
                🔑 Update Key
              </button>
              {hasSolutionPdf && (
                <button
                  type="button"
                  onClick={() => setSolutionModalQNum(1)}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-500/40 text-indigo-300 text-xs font-semibold transition-colors"
                >
                  📖 Official Solutions PDF
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowShareResultModal(true)}
                aria-label="Share Result Card"
                title="Share Result Card (Ctrl+C inside to copy card)"
                className="w-9 h-9 rounded-xl bg-[#0F1829] hover:bg-[#16233B] border border-sky-500/35 text-sky-400 hover:text-sky-300 flex items-center justify-center transition-colors shadow-sm"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <circle cx="18" cy="5" r="3" />
                  <circle cx="6" cy="12" r="3" />
                  <circle cx="18" cy="19" r="3" />
                  <path strokeLinecap="round" d="M8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => dispatch({ type: 'SET_VIEW', view: 'TESTS' })}
                className="lg:hidden px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-semibold text-zinc-300"
              >
                Tests Library
              </button>
            </div>
          </div>

          {/* Recalculation Prompt or Confirmation Banner */}
          {hasOutdatedNumericMcqEval && (
            <div className="rounded-2xl bg-amber-500/10 border border-amber-500/35 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-amber-200 leading-relaxed">
                <strong className="text-amber-300 block sm:inline mr-1">
                  Updated Score Available:
                </strong>
                Your MCQ answer key uses numeric <code className="font-mono">1 / 2 / 3 / 4</code> options which were previously compared literally against <code className="font-mono">A / B / C / D</code>. Click <strong>Recalculate Score</strong> to update your real score cleanly.
              </div>
              <button
                type="button"
                disabled={recalculating}
                onClick={() => handleRecalculateScore()}
                className="flex-shrink-0 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs transition-colors"
              >
                {recalculating ? 'Updating…' : '↻ Recalculate Real Score'}
              </button>
            </div>
          )}

          {recalcNotice && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-2.5 text-xs text-emerald-300 font-medium flex items-center justify-between gap-2">
              <span>{recalcNotice}</span>
              <button
                type="button"
                onClick={() => setRecalcNotice(null)}
                className="text-emerald-400 hover:text-white"
              >
                ✕
              </button>
            </div>
          )}

          {/* ============ TAB 1: OVERVIEW (Matches Images 6 & 7) ============ */}
          {activeTab === 'overview' && (
            <>
              {/* Hero Two-Card Row */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Score Gauge Card */}
                <div className="rounded-2xl bg-gradient-to-b from-[#0A132C] via-[#0B0E18] to-[#0B0D12] border border-zinc-800/90 p-5 flex flex-col items-center justify-center shadow-lg">
                  <ScoreArcGauge
                    score={result.totalScore}
                    maxScore={result.maxScore}
                    accuracyPct={accuracyPct}
                  />
                  <div className="text-xs text-zinc-400 font-medium mt-1">
                    {result.attempted}/{totalQ} Attempted ·{' '}
                    <span className="text-zinc-200 font-semibold">
                      {result.percentage.toFixed(1)}% Score
                    </span>
                  </div>
                </div>

                {/* Performance Summary Card */}
                <div className="rounded-2xl bg-gradient-to-b from-[#0B1633] via-[#0B0F1A] to-[#0B0D12] border border-zinc-800/90 p-6 flex flex-col justify-between shadow-lg">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded bg-gradient-to-br from-[#6C63FF] to-[#2EC4B6] inline-flex items-center justify-center text-[10px] font-black text-white">
                        M
                      </span>
                      <span className="font-bold text-sm text-white">
                        MockForge
                      </span>
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                      Performance Insight
                    </span>
                  </div>

                  <div className="py-4 space-y-1.5">
                    <div className="text-sm font-bold text-white leading-snug">
                      {msg.headline}
                    </div>
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      {msg.subline}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-white/10 flex items-center justify-between text-[11px] text-zinc-400 flex-wrap gap-2">
                    <span>
                      Positive:{' '}
                      <strong className="text-emerald-400">
                        +{positiveMarksEarned}
                      </strong>{' '}
                      · Negative:{' '}
                      <strong className="text-rose-400">
                        -{negativeMarksLost}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setDrawerQNum(1)}
                      className="text-zinc-200 hover:text-white font-semibold underline-offset-2 hover:underline"
                    >
                      Inspect Q1–Q{totalQ} →
                    </button>
                  </div>
                </div>
              </div>

              {/* Subject Chips Strip + Open Subject Stats link */}
              <div className="flex flex-col items-center gap-2.5 pt-1">
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  {result.subjects.map((sub) => {
                    const pct =
                      sub.maxScore > 0
                        ? Math.round((sub.score / sub.maxScore) * 100)
                        : 0;
                    return (
                      <button
                        key={sub.subjectName}
                        type="button"
                        onClick={() => setActiveTab('subjects')}
                        className="px-4 py-1.5 rounded-xl bg-[#101218] hover:bg-zinc-900 border border-zinc-800 text-xs font-semibold text-zinc-200 transition-colors flex items-center gap-1.5"
                      >
                        <span>{titleCase(sub.subjectName)}</span>
                        <span className="font-extrabold text-white">
                          {sub.score}/{sub.maxScore}
                        </span>
                        <span className="text-zinc-500">({pct}%)</span>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('subjects')}
                  className="text-xs text-zinc-400 hover:text-white font-medium transition-colors"
                >
                  Open Subject Stats ↗
                </button>
              </div>

              {/* 4 / 5 Glowing KPI Cards */}
              <div
                className={`grid grid-cols-2 ${
                  result.partial > 0 ? 'md:grid-cols-5' : 'md:grid-cols-4'
                } gap-4`}
              >
                <div className="rounded-2xl bg-gradient-to-br from-emerald-950/60 via-[#0C0F14] to-[#0B0D12] border border-emerald-500/20 p-5 space-y-2">
                  <div className="text-xs font-medium text-zinc-400">Correct</div>
                  <div className="text-3xl font-black text-white">
                    {result.correct}
                  </div>
                  <div className="text-xs text-zinc-400">
                    (+{result.questions
                      .filter((q) => q.status === 'CORRECT' || q.status === 'BONUS')
                      .reduce((s, q) => s + q.marksAwarded, 0)}{' '}
                    marks)
                  </div>
                </div>

                {result.partial > 0 && (
                  <div className="rounded-2xl bg-gradient-to-br from-sky-950/60 via-[#0C0F14] to-[#0B0D12] border border-sky-500/20 p-5 space-y-2">
                    <div className="text-xs font-medium text-zinc-400">Partial</div>
                    <div className="text-3xl font-black text-white">
                      {result.partial}
                    </div>
                    <div className="text-xs text-zinc-400">
                      (+{result.questions
                        .filter((q) => q.status === 'PARTIAL')
                        .reduce((s, q) => s + q.marksAwarded, 0)}{' '}
                      marks)
                    </div>
                  </div>
                )}

                <div className="rounded-2xl bg-gradient-to-br from-rose-950/60 via-[#0C0F14] to-[#0B0D12] border border-rose-500/20 p-5 space-y-2">
                  <div className="text-xs font-medium text-zinc-400">Incorrect</div>
                  <div className="text-3xl font-black text-white">
                    {result.incorrect}
                  </div>
                  <div className="text-xs text-zinc-400">
                    (-{negativeMarksLost} marks)
                  </div>
                </div>

                <div className="rounded-2xl bg-gradient-to-br from-zinc-900/70 to-[#0B0D12] border border-zinc-800 p-5 space-y-2">
                  <div className="text-xs font-medium text-zinc-400">
                    Unattempted
                  </div>
                  <div className="text-3xl font-black text-white">
                    {result.unattempted}
                  </div>
                  <div className="text-xs text-zinc-400">
                    ({unattemptedPct}% of paper)
                  </div>
                </div>

                <div className="rounded-2xl bg-gradient-to-br from-zinc-900/70 to-[#0B0D12] border border-zinc-800 p-5 space-y-2">
                  <div className="text-xs font-medium text-zinc-400">
                    Total Time
                  </div>
                  <div className="text-3xl font-black text-white">
                    {formatTimeShort(result.totalTimeMs)}
                  </div>
                  <div className="text-xs text-zinc-400">({avgSecPerQ}s / Q)</div>
                </div>
              </div>

              {/* QUESTION MAP (Clickable Grid + Proportional Segmented Bar) */}
              <div className="rounded-2xl bg-[#0D0F14] border border-zinc-800/90 p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-widest text-zinc-400">
                    Question Map
                  </h3>
                  <span className="text-[11px] text-zinc-500">
                    Click any question tile to inspect answer &amp; add notes
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {result.questions.map((q) => {
                    const hasNote = Boolean(
                      notesMap.get(q.qNum)?.bookmarked ||
                        notesMap.get(q.qNum)?.note.trim() ||
                        notesMap.get(q.qNum)?.mistakeTag
                    );
                    const tileColor =
                      q.status === 'CORRECT' || q.status === 'BONUS'
                        ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300 hover:border-emerald-400'
                        : q.status === 'PARTIAL'
                        ? 'bg-sky-950/70 border-sky-500/40 text-sky-300 hover:border-sky-400'
                        : q.status === 'INCORRECT'
                        ? 'bg-rose-950/70 border-rose-500/40 text-rose-300 hover:border-rose-400'
                        : 'bg-[#171920] border-zinc-800 text-zinc-300 hover:border-zinc-600';

                    return (
                      <button
                        key={q.qNum}
                        type="button"
                        onClick={() => setDrawerQNum(q.qNum)}
                        className={`relative w-9 h-8 rounded-lg border text-xs font-bold font-mono flex items-center justify-center transition-all hover:scale-105 ${tileColor}`}
                        title={`Q${q.qNum} · ${q.status} (${formatTimeShort(
                          q.timeSpentMs
                        )})`}
                      >
                        {q.qNum}
                        {hasNote && (
                          <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-amber-400" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Proportional Bar */}
                <div className="h-1.5 w-full rounded-full bg-zinc-900 overflow-hidden flex">
                  {result.correct > 0 && (
                    <div
                      className="bg-emerald-500 h-full"
                      style={{ width: `${(result.correct / Math.max(1, totalQ)) * 100}%` }}
                    />
                  )}
                  {result.partial > 0 && (
                    <div
                      className="bg-sky-500 h-full"
                      style={{ width: `${(result.partial / Math.max(1, totalQ)) * 100}%` }}
                    />
                  )}
                  {result.incorrect > 0 && (
                    <div
                      className="bg-rose-500 h-full"
                      style={{ width: `${(result.incorrect / Math.max(1, totalQ)) * 100}%` }}
                    />
                  )}
                  <div className="bg-zinc-800 h-full flex-1" />
                </div>
              </div>

              {/* TIME PER QUESTION Interactive Chart */}
              <TimePerQuestionCard
                questions={result.questions}
                onSelectQuestion={(qn) => setDrawerQNum(qn)}
                onOpenGraph={() => setShowExpandedGraph(true)}
              />
            </>
          )}

          {/* ============ TAB 2: SUBJECT BREAKDOWN (Matches Image 8) ============ */}
          {activeTab === 'subjects' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl font-bold text-white">Subject Breakdown</h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  {result.subjects.length} subjects analyzed
                </p>
              </div>

              {result.subjects.map((sub) => (
                <SubjectBreakdownCard
                  key={sub.subjectName}
                  sub={sub}
                  paper={paper}
                  questions={result.questions}
                  onInspectSubject={() => {
                    setSubjectFilter(sub.subjectName);
                    setActiveTab('review');
                  }}
                />
              ))}
            </div>
          )}

          {/* ============ TAB 3: CHAPTER REPORTS ============ */}
          {activeTab === 'chapters' && (
            <ChapterReportsView
              result={result}
              paper={paper}
              geminiApiKey={state.settings.geminiApiKey}
              defaultModel={state.settings.defaultModel}
              fallbackModel={state.settings.fallbackModel}
              onPaperUpdated={(updated) => {
                setPaper(updated);
                dispatch({ type: 'SET_PAPER', paper: updated });
                refreshPapers();
              }}
              onSelectQuestion={(qn) => setDrawerQNum(qn)}
            />
          )}

          {/* ============ TAB 4: SCORE POTENTIAL ============ */}
          {activeTab === 'potential' && (
            <ScorePotentialView
              result={result}
              paper={paper}
              onSelectQuestion={(qn) => setDrawerQNum(qn)}
            />
          )}

          {/* ============ TAB 5: INSIGHTS & PACING ============ */}
          {activeTab === 'insights' && (
            <InsightsView
              result={result}
              paper={paper}
              onSelectQuestion={(qn) => setDrawerQNum(qn)}
            />
          )}

          {/* ============ TAB 6: TIME ANALYSIS & MATRIX ============ */}
          {activeTab === 'time' && (
            <TimeAnalysisView
              result={result}
              paper={paper}
              onSelectQuestion={(qn) => setDrawerQNum(qn)}
              onOpenGraph={() => setShowExpandedGraph(true)}
            />
          )}

          {/* ============ TAB 7: SCORE PROGRESS ============ */}
          {activeTab === 'progress' && (
            <ScoreProgressView currentResult={result} currentPaper={paper} />
          )}

          {/* ============ TAB 8: QUESTION JOURNEY ============ */}
          {activeTab === 'qjourney' && (
            <QuestionJourneyView
              result={result}
              onSelectQuestion={(qn) => setDrawerQNum(qn)}
            />
          )}

          {/* ============ TAB 9: SUBJECT JOURNEY ============ */}
          {activeTab === 'sjourney' && (
            <SubjectJourneyView
              result={result}
              paper={paper}
              onSelectQuestion={(qn) => setDrawerQNum(qn)}
            />
          )}

          {/* ============ TAB 4 & 5: REVIEW EXAM / BOOKMARKS ============ */}
          {(activeTab === 'review' || activeTab === 'bookmarks') && (
            <div className="space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div>
                  <h2 className="text-xl font-bold text-white">
                    {activeTab === 'bookmarks'
                      ? 'Bookmarked Questions & Study Notes'
                      : 'Question-by-Question Review'}
                  </h2>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Click any row to open the full Question Review drawer
                  </p>
                </div>

                {/* Subject Filter */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  {['ALL', ...paper.subjects.map((s) => s.name)].map((subName) => (
                    <button
                      key={subName}
                      type="button"
                      onClick={() => setSubjectFilter(subName)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        subjectFilter === subName
                          ? 'bg-zinc-200 text-zinc-950 border-white'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {subName === 'ALL' ? 'All Subjects' : titleCase(subName)}
                    </button>
                  ))}
                </div>
              </div>

              {activeTab === 'review' && (
                <div className="flex gap-2 flex-wrap">
                  {(
                    [
                      ['all', 'All', totalQ],
                      ['correct', 'Correct', result.correct],
                      ['partial', 'Partial', result.partial],
                      ['incorrect', 'Incorrect', result.incorrect],
                      ['unattempted', 'Unattempted', result.unattempted],
                    ] as Array<[ReviewFilter, string, number]>
                  ).map(([key, label, count]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setReviewFilter(key)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                        reviewFilter === key
                          ? 'bg-[#6C63FF] text-white border-[#6C63FF]'
                          : 'bg-[#0D0F14] border-zinc-800 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {label} ({count})
                    </button>
                  ))}
                </div>
              )}

              {filteredQuestions.length === 0 ? (
                <div className="rounded-2xl bg-[#0D0F14] border border-zinc-800 p-10 text-center text-sm text-zinc-500">
                  {activeTab === 'bookmarks'
                    ? 'No bookmarked questions or notes yet. Open any question from the Question Map and bookmark or tag it!'
                    : 'No questions match the current filter.'}
                </div>
              ) : (
                <div className="rounded-2xl bg-[#0D0F14] border border-zinc-800 divide-y divide-zinc-800/70 overflow-hidden">
                  {filteredQuestions.map((qr) => {
                    const note = notesMap.get(qr.qNum);
                    const subName = titleCase(getSubjectOfQ(qr.qNum));
                    const badgeCls =
                      qr.status === 'CORRECT' || qr.status === 'BONUS'
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : qr.status === 'PARTIAL'
                        ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                        : qr.status === 'INCORRECT'
                        ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                        : 'bg-zinc-800 text-zinc-400 border-zinc-700';

                    return (
                      <button
                        key={qr.qNum}
                        type="button"
                        onClick={() => setDrawerQNum(qr.qNum)}
                        className="w-full px-5 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-zinc-900/70 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-10 h-8 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center font-mono text-xs font-bold text-white flex-shrink-0">
                            Q{qr.qNum}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-md border text-[11px] font-bold flex-shrink-0 ${badgeCls}`}
                          >
                            {qr.status}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-zinc-200 truncate">
                              {subName} · Your:{' '}
                              <span className="font-mono">
                                {formatUserResponse(qr.userResponse)}
                              </span>{' '}
                              / Key:{' '}
                              <span className="font-mono text-emerald-400">
                                {getQuestionTypeOfQ(qr.qNum) !== 'NUMERICAL' && qr.status !== 'BONUS'
                                  ? formatOptionKeyDisplay(qr.officialAnswer)
                                  : formatOfficialAnswer(qr.officialAnswer)}
                              </span>
                            </div>
                            {(note?.mistakeTag || note?.note) && (
                              <div className="text-[11px] text-amber-300/90 truncate mt-0.5">
                                {note.mistakeTag && `[${note.mistakeTag.replace('_', ' ')}] `}
                                {note.note}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-4 flex-shrink-0">
                          {note?.bookmarked && (
                            <span className="text-amber-400 text-sm">★</span>
                          )}
                          <span
                            className={`font-mono text-sm font-bold ${
                              qr.marksAwarded > 0
                                ? 'text-emerald-400'
                                : qr.marksAwarded < 0
                                ? 'text-rose-400'
                                : 'text-zinc-500'
                            }`}
                          >
                            {qr.marksAwarded > 0 ? '+' : ''}
                            {qr.marksAwarded}
                          </span>
                          <span className="text-xs font-mono text-zinc-500 w-14 text-right">
                            {formatTimeShort(qr.timeSpentMs)}
                          </span>
                          <span className="text-zinc-500 text-xs">›</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* ================= SLIDE-OVER QUESTION REVIEW DRAWER ================= */}
      {drawerQuestion && (
        <QuestionReviewDrawer
          qResult={drawerQuestion}
          paper={paper}
          totalQuestions={totalQ}
          hasSolutionPdf={hasSolutionPdf}
          geminiApiKey={state.settings.geminiApiKey}
          defaultModel={state.settings.defaultModel}
          fallbackModel={state.settings.fallbackModel}
          noteRecord={notesMap.get(drawerQuestion.qNum)}
          visitEvents={(result.visitLog ?? []).filter(
            (ev) => ev.qNum === drawerQuestion.qNum
          )}
          onSaveNote={handleSaveNote}
          canPrev={drawerQuestion.qNum > 1}
          canNext={drawerQuestion.qNum < totalQ}
          onPrev={() =>
            setDrawerQNum((q) => (q && q > 1 ? q - 1 : q))
          }
          onNext={() =>
            setDrawerQNum((q) => (q && q < totalQ ? q + 1 : q))
          }
          onOpenSolutionPdf={(qn) => setSolutionModalQNum(qn)}
          onClose={() => setDrawerQNum(null)}
        />
      )}

      {/* Expanded Interactive Time Graph Modal */}
      {showExpandedGraph && (
        <ExpandedTimeGraphModal
          questions={result.questions}
          onSelectQuestion={(qn) => setDrawerQNum(qn)}
          onClose={() => setShowExpandedGraph(false)}
        />
      )}

      {/* Official Solutions PDF Viewer Modal */}
      {solutionModalQNum !== null && (
        <SolutionViewerModal
          paperId={paper.id}
          focusQNum={solutionModalQNum}
          onClose={() => setSolutionModalQNum(null)}
        />
      )}

      {/* Share Result Card Modal */}
      {showShareResultModal && (
        <ShareResultCardModal
          result={result}
          paper={paper}
          onClose={() => setShowShareResultModal(false)}
        />
      )}

      {/* Update Answer Key & Recalculate Modal */}
      {showUpdateKeyModal && (
        <UpdateAnswerKeyModal
          paper={paper}
          result={result}
          onApplyAndRecalculate={handleRecalculateScore}
          onSolutionPdfUpdated={() => setHasSolutionPdf(true)}
          onClose={() => setShowUpdateKeyModal(false)}
        />
      )}
    </div>
  );
}

// ---- Subject Breakdown Card (Matches Image 8) ----
function SubjectBreakdownCard({
  sub,
  paper,
  questions,
  onInspectSubject,
}: {
  sub: SubjectResult;
  paper: PaperMetadata;
  questions: QuestionResult[];
  onInspectSubject: () => void;
}) {
  const accent = getSubjectAccent(sub.subjectName);
  const subMeta = paper.subjects.find((s) => s.name === sub.subjectName);
  const totalQ = sub.correct + sub.partial + sub.incorrect + sub.unattempted;
  const subQs = subMeta
    ? questions.filter(
        (q) =>
          q.qNum >= subMeta.questionRange.start &&
          q.qNum <= subMeta.questionRange.end
      )
    : [];
  const negMarks = subQs
    .filter((q) => q.marksAwarded < 0)
    .reduce((s, q) => s + Math.abs(q.marksAwarded), 0);
  const paceMs = totalQ > 0 ? Math.round(sub.timeSpentMs / totalQ) : 0;
  const scorePct = sub.maxScore > 0 ? (sub.score / sub.maxScore) * 100 : 0;

  return (
    <div className="rounded-2xl bg-[#101218] border border-zinc-800/90 overflow-hidden shadow-lg">
      {/* Upper Header Band */}
      <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <SubjectRing pct={scorePct} color={accent.stroke} />
          <div>
            <button
              type="button"
              onClick={onInspectSubject}
              className={`text-lg font-extrabold hover:underline ${accent.text}`}
            >
              {titleCase(sub.subjectName)}
            </button>
            <div className="flex items-baseline gap-1 mt-0.5">
              <span className="text-2xl font-black text-white">{sub.score}</span>
              <span className="text-xs font-semibold text-zinc-500">
                / {sub.maxScore}
              </span>
            </div>
          </div>
        </div>

        <div className="sm:w-72 space-y-2">
          <div className="h-2 rounded-full bg-zinc-800 overflow-hidden flex">
            {sub.correct > 0 && (
              <div
                className="bg-emerald-500 h-full"
                style={{ width: `${(sub.correct / Math.max(1, totalQ)) * 100}%` }}
              />
            )}
            {sub.partial > 0 && (
              <div
                className="bg-sky-500 h-full"
                style={{ width: `${(sub.partial / Math.max(1, totalQ)) * 100}%` }}
              />
            )}
            {sub.incorrect > 0 && (
              <div
                className="bg-rose-500 h-full"
                style={{ width: `${(sub.incorrect / Math.max(1, totalQ)) * 100}%` }}
              />
            )}
            <div className="bg-zinc-700/60 h-full flex-1" />
          </div>

          <div className="flex items-center justify-between text-[11px] font-semibold flex-wrap gap-2">
            <span className="text-emerald-400 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              {sub.correct} Correct
            </span>
            {sub.partial > 0 && (
              <span className="text-sky-400 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
                {sub.partial} Partial
              </span>
            )}
            <span className="text-rose-400 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
              {sub.incorrect} Incorrect
            </span>
            <span className="text-zinc-400 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-zinc-500" />
              {sub.unattempted} Skipped
            </span>
          </div>
        </div>
      </div>

      {/* Lower 4-Column Metric Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 border-t border-zinc-800/80 divide-y sm:divide-y-0 sm:divide-x divide-zinc-800/80 bg-[#0B0D12]">
        <div className="p-4 sm:p-5">
          <div className="text-[11px] font-medium text-zinc-500">Accuracy</div>
          <div className="text-xl font-extrabold text-white mt-1">
            {Math.round(sub.accuracy * 100)}%
          </div>
          <div className="text-[11px] text-zinc-500 mt-0.5">
            {sub.correct} correct
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="text-[11px] font-medium text-zinc-500">Total Time</div>
          <div className="text-xl font-extrabold text-white mt-1">
            {formatTimeShort(sub.timeSpentMs)}
          </div>
          <div className="text-[11px] text-zinc-500 mt-0.5">
            total on subject
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="text-[11px] font-medium text-zinc-500">
            Negative Marks
          </div>
          <div
            className={`text-xl font-extrabold mt-1 ${
              negMarks > 0 ? 'text-rose-400' : 'text-white'
            }`}
          >
            {negMarks > 0 ? `-${negMarks}` : '-0'}
          </div>
          <div className="text-[11px] text-zinc-500 mt-0.5">
            {sub.incorrect} wrong
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="text-[11px] font-medium text-zinc-500">Pace</div>
          <div className="text-xl font-extrabold text-white mt-1">
            {formatTimeShort(paceMs)}
          </div>
          <div className="text-[11px] text-zinc-500 mt-0.5">per question</div>
        </div>
      </div>

      {/* Section Chips Footer if multi-section paper */}
      {sub.sections.length > 1 && (
        <div className="px-5 py-3 border-t border-zinc-800/70 bg-[#090B10] flex flex-wrap gap-2">
          {sub.sections.map((sec) => (
            <span
              key={sec.sectionName}
              className="px-3 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-[11px] text-zinc-300 font-medium"
            >
              <strong className="text-white">{sec.sectionName}:</strong>{' '}
              {sec.score}/{sec.maxScore} · {sec.correct}C / {sec.incorrect}W
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// ---- Official Solution PDF Viewer Modal ----
function SolutionViewerModal({
  paperId,
  focusQNum,
  onClose,
}: {
  paperId: string;
  focusQNum: number;
  onClose: () => void;
}) {
  const [currentPage, setCurrentPage] = useState(2);
  const [numPages, setNumPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);

  useEffect(() => {
    let active = true;
    getSolutionPdf(paperId).then(async (rec) => {
      if (!rec || !active) return;
      try {
        const doc = await pdfjsLib.getDocument({ data: await rec.blob.arrayBuffer() }).promise;
        if (!active) return;
        pdfDocRef.current = doc;
        setNumPages(doc.numPages);
        setCurrentPage(doc.numPages >= 2 ? 2 : 1);
        setLoading(false);
      } catch (err) {
        console.error('Error loading solution PDF:', err);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [paperId]);

  useEffect(() => {
    if (!pdfDocRef.current || loading) return;
    let active = true;

    pdfDocRef.current.getPage(currentPage).then(async (page) => {
      if (!active) return;
      const viewport = page.getViewport({ scale: 2.0 });
      const canvas = canvasRef.current;
      if (!canvas) return;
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
        className="bg-[#161D2E] border border-[#252F47] rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 border-b border-[#252F47]">
          <div>
            <h3 className="font-bold text-lg text-white">
              Official Solution Viewer &nbsp;
              <span className="text-xs text-indigo-400 font-normal">
                (Reviewing Q{focusQNum})
              </span>
            </h3>
            <p className="text-slate-400 text-xs">
              Navigate pages below to read the step-by-step official solution.
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white text-xl"
          >
            ✕
          </button>
        </div>

        <div className="flex items-center justify-between py-2 border-b border-[#252F47]/40 text-xs">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              className="px-3 py-1.5 bg-[#1A2235] border border-[#252F47] rounded text-slate-300 disabled:opacity-40"
            >
              ← Prev Page
            </button>
            <span className="font-mono text-slate-300">
              Page {currentPage} of {numPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
              disabled={currentPage >= numPages}
              className="px-3 py-1.5 bg-[#1A2235] border border-[#252F47] rounded text-slate-300 disabled:opacity-40"
            >
              Next Page →
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-slate-900/60 p-4 flex justify-center items-start">
          {loading ? (
            <div className="text-slate-400 py-20">
              Loading official solution PDF…
            </div>
          ) : (
            <canvas
              ref={canvasRef}
              className="max-w-full h-auto shadow-xl border border-slate-700 bg-white"
            />
          )}
        </div>
      </div>
    </div>
  );
}
