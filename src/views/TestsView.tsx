// ============================================================
// Tests Database View — Dedicated Library Page
// Shows Unattempted / Ready, In Progress, Attempted & Upcoming
// One-click Start Test for any unattempted paper!
// ============================================================

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { createExamSession, useAppContext } from '../context/AppContext';
import Navbar from '../components/Navbar';
import {
  deleteActiveSessionsForPaper,
  deletePaper,
  getAllPapers,
  getAllResults,
  getAllSessions,
  getQuestionCountByPaper,
  savePaper,
  saveSession,
} from '../services/dbService';
import { exportPaperPack, seedStarterPapersIfNeeded } from '../services/starterPapers';
import { processUploadedFiles } from '../services/paperWorkflow';
import { UploadPaperPresetId } from '../services/localPaperParser';
import { resumeExamSession } from '../utils/examTimer';
import { ExamSession, ExamType, PaperMetadata, TestResult } from '../types';

type StatusFilter = 'ALL' | 'NOT_ATTEMPTED' | 'IN_PROGRESS' | 'ATTEMPTED' | 'UPCOMING';
type ExamFilter = 'ALL' | ExamType;

interface EnrichedPaper {
  paper: PaperMetadata;
  sliceCount: number;
  activeSession?: ExamSession;
  results: TestResult[];
  bestResult?: TestResult;
  derivedStatus: 'UPCOMING' | 'IN_PROGRESS' | 'ATTEMPTED' | 'NOT_ATTEMPTED';
}

export default function TestsView() {
  const { state, dispatch, refreshPapers, updateSettings } = useAppContext();
  const cbtInterface = state.settings.cbtInterface ?? 'DEFAULT';
  const [items, setItems] = useState<EnrichedPaper[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [examFilter, setExamFilter] = useState<ExamFilter>('ALL');
  const [search, setSearch] = useState('');

  // Schedule Upcoming Paper Modal
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [upTitle, setUpTitle] = useState('');
  const [upExamType, setUpExamType] = useState<ExamType>('JEE_ADVANCED');
  const [upDate, setUpDate] = useState(() => new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10));
  const [upSource, setUpSource] = useState('Coaching');
  const [upQuestions, setUpQuestions] = useState(48);
  const [upDuration, setUpDuration] = useState(180);
  const [upNotes, setUpNotes] = useState('');

  // Hidden file inputs for importing .mockforge.json or attaching PDF to an upcoming paper
  const importPackInputRef = useRef<HTMLInputElement>(null);
  const attachPdfInputRef = useRef<HTMLInputElement>(null);
  const [attachingTargetPaper, setAttachingTargetPaper] = useState<PaperMetadata | null>(null);

  const loadDatabase = useCallback(async () => {
    setLoading(true);
    try {
      const [papers, sessions, results] = await Promise.all([
        getAllPapers(),
        getAllSessions(),
        getAllResults(),
      ]);

      const counts = await Promise.all(papers.map((p) => getQuestionCountByPaper(p.id)));

      const enriched: EnrichedPaper[] = papers.map((paper, idx) => {
        const sliceCount = counts[idx] ?? 0;
        const activeSession = sessions
          .filter((s) => s.paperId === paper.id && !s.submittedAt)
          .sort((a, b) => b.startedAt - a.startedAt)[0];
        const paperResults = results
          .filter((r) => r.paperId === paper.id)
          .sort((a, b) => b.submittedAt - a.submittedAt);

        const bestResult = paperResults.reduce<TestResult | undefined>(
          (best, cur) => (!best || cur.totalScore > best.totalScore ? cur : best),
          undefined
        );

        let derivedStatus: EnrichedPaper['derivedStatus'];
        if (paper.paperStatus === 'UPCOMING' && sliceCount === 0) {
          derivedStatus = 'UPCOMING';
        } else if (activeSession) {
          derivedStatus = 'IN_PROGRESS';
        } else if (paperResults.length > 0) {
          derivedStatus = 'ATTEMPTED';
        } else {
          derivedStatus = 'NOT_ATTEMPTED';
        }

        return {
          paper,
          sliceCount,
          activeSession,
          results: paperResults,
          bestResult,
          derivedStatus,
        };
      });

      // Sort: Not Attempted / In Progress first, then Upcoming, then Attempted; newest first within groups
      const order: Record<EnrichedPaper['derivedStatus'], number> = {
        NOT_ATTEMPTED: 0,
        IN_PROGRESS: 1,
        UPCOMING: 2,
        ATTEMPTED: 3,
      };
      enriched.sort((a, b) => {
        const diff = order[a.derivedStatus] - order[b.derivedStatus];
        if (diff !== 0) return diff;
        return (b.paper.createdAt ?? 0) - (a.paper.createdAt ?? 0);
      });

      setItems(enriched);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDatabase();
  }, [loadDatabase, state.papersVersion]);

  // Actions
  const handleStartFreshTest = async (paper: PaperMetadata) => {
    await deleteActiveSessionsForPaper(paper.id);
    const session = createExamSession(paper);
    await saveSession(session);
    dispatch({ type: 'SET_PAPER', paper });
    dispatch({ type: 'SET_SESSION', session });
    dispatch({ type: 'SET_VIEW', view: 'EXAM' });
  };

  const handleResumeTest = async (paper: PaperMetadata, session: ExamSession) => {
    let sessionToLaunch = session;
    if (session.isPaused && session.hasAcceptedInstructions !== false) {
      sessionToLaunch = resumeExamSession(session, Date.now());
      await saveSession(sessionToLaunch);
    }
    dispatch({ type: 'SET_PAPER', paper });
    dispatch({ type: 'SET_SESSION', session: sessionToLaunch });
    dispatch({ type: 'SET_VIEW', view: 'EXAM' });
  };

  const handleOpenReview = (paper: PaperMetadata) => {
    dispatch({ type: 'SET_PAPER', paper });
    dispatch({ type: 'SET_VIEW', view: 'PRE_TEST_REVIEW' });
  };

  const handleViewResults = (paper: PaperMetadata) => {
    dispatch({ type: 'SET_PAPER', paper });
    dispatch({ type: 'SET_VIEW', view: 'RESULTS' });
  };

  const handleDelete = async (paper: PaperMetadata) => {
    if (!confirm(`Delete "${paper.title}" and all saved images & attempt history?`)) return;
    await deletePaper(paper.id);
    refreshPapers();
    await loadDatabase();
  };

  const handleAttachPdfClick = (paper: PaperMetadata) => {
    setAttachingTargetPaper(paper);
    attachPdfInputRef.current?.click();
  };

  const handleAttachFiles = async (files: FileList | null, targetPaper?: PaperMetadata | null) => {
    if (!files || files.length === 0) return;
    let inferredPreset: UploadPaperPresetId = 'auto';
    if (targetPaper) {
      if (targetPaper.examType === 'JEE_MAIN') {
        inferredPreset = targetPaper.totalQuestions >= 85 ? 'jee-main-90' : targetPaper.totalQuestions >= 70 ? 'jee-main-75' : 'auto';
      } else if (targetPaper.examType === 'JEE_ADVANCED') {
        const secCount = targetPaper.subjects[0]?.sections.length ?? 3;
        if (targetPaper.totalQuestions === 54) {
          inferredPreset = secCount === 4 ? 'jee-adv-p2-54-4554' : 'pw-adv-54';
        } else if (targetPaper.totalQuestions === 48) {
          inferredPreset = secCount === 4 ? 'jee-adv-p1-48-4444' : 'pw-adv-paper2-48';
        } else {
          inferredPreset = 'auto';
        }
      }
    }
    await processUploadedFiles(
      files,
      state.settings,
      {
        useAiVision: false,
        preferredPresetId: inferredPreset,
        autoFixWithAi: Boolean(state.settings.geminiApiKey?.trim()),
        targetUpcomingPaper: targetPaper ?? undefined,
        destinationAfterSlice: 'TESTS',
      },
      {
        onStart: (msg) => {
          dispatch({ type: 'SET_VIEW', view: 'PROCESSING' });
          dispatch({ type: 'SET_PROGRESS', pct: 0, msg });
        },
        onProgress: (pct, msg) => dispatch({ type: 'SET_PROGRESS', pct, msg }),
        onComplete: (paper) => {
          refreshPapers();
          dispatch({ type: 'SET_PAPER', paper });
          dispatch({ type: 'SET_VIEW', view: 'TESTS' });
        },
        onError: (msg) => {
          alert(`Import failed: ${msg}`);
          dispatch({ type: 'SET_VIEW', view: 'TESTS' });
        },
      }
    );
  };

  const handleCreateUpcoming = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!upTitle.trim()) return;

    const qCount = Math.max(3, upQuestions);
    const perSub = Math.floor(qCount / 3);
    const rem = qCount - perSub * 3;
    const pEnd = perSub;
    const cStart = pEnd + 1;
    const cEnd = pEnd + perSub;
    const mStart = cEnd + 1;
    const mEnd = qCount;

    const newPaper: PaperMetadata = {
      id: uuidv4(),
      title: upTitle.trim(),
      examType: upExamType,
      durationMinutes: upDuration,
      totalMarks: qCount * 4,
      totalQuestions: qCount,
      createdAt: Date.now(),
      scheduledFor: upDate || undefined,
      paperStatus: 'UPCOMING',
      sourceTag: upSource.trim() || 'Scheduled',
      description: upNotes.trim() || 'Upcoming scheduled paper — attach PDF when released to start immediately.',
      subjects: [
        {
          name: 'PHYSICS',
          questionRange: { start: 1, end: pEnd },
          sections: [
            {
              sectionName: 'Physics',
              questionType: 'SINGLE_CORRECT',
              questionRange: { start: 1, end: pEnd },
              fullMarks: 4,
              negativeMarks: -1,
              partialMarkingMode: 'NONE',
            },
          ],
        },
        {
          name: 'CHEMISTRY',
          questionRange: { start: cStart, end: cEnd },
          sections: [
            {
              sectionName: 'Chemistry',
              questionType: 'SINGLE_CORRECT',
              questionRange: { start: cStart, end: cEnd },
              fullMarks: 4,
              negativeMarks: -1,
              partialMarkingMode: 'NONE',
            },
          ],
        },
        {
          name: 'MATHEMATICS',
          questionRange: { start: mStart, end: mEnd + (rem ? 0 : 0) },
          sections: [
            {
              sectionName: 'Mathematics',
              questionType: 'SINGLE_CORRECT',
              questionRange: { start: mStart, end: mEnd },
              fullMarks: 4,
              negativeMarks: -1,
              partialMarkingMode: 'NONE',
            },
          ],
        },
      ],
    };

    await savePaper(newPaper);
    refreshPapers();
    setShowScheduleModal(false);
    setUpTitle('');
    setUpNotes('');
    await loadDatabase();
  };

  const handleRestoreStarters = async () => {
    await seedStarterPapersIfNeeded(true);
    refreshPapers();
    await loadDatabase();
  };

  // Counts
  const stats = useMemo(() => {
    return {
      total: items.length,
      notAttempted: items.filter((i) => i.derivedStatus === 'NOT_ATTEMPTED').length,
      inProgress: items.filter((i) => i.derivedStatus === 'IN_PROGRESS').length,
      attempted: items.filter((i) => i.derivedStatus === 'ATTEMPTED').length,
      upcoming: items.filter((i) => i.derivedStatus === 'UPCOMING').length,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== 'ALL' && item.derivedStatus !== statusFilter) return false;
      if (examFilter !== 'ALL' && item.paper.examType !== examFilter) return false;
      if (q) {
        const hay = `${item.paper.title} ${item.paper.sourceTag || ''} ${item.paper.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, statusFilter, examFilter, search]);

  const statusBadge = (item: EnrichedPaper) => {
    switch (item.derivedStatus) {
      case 'NOT_ATTEMPTED':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full bg-brand-teal/15 text-brand-teal border border-brand-teal/35">
            <span className="w-1.5 h-1.5 rounded-full bg-brand-teal" />
            Not Attempted · Ready
          </span>
        );
      case 'IN_PROGRESS': {
        const answered = item.activeSession?.questions.filter(
          (q) => q.status === 'ANSWERED' || q.status === 'ANSWERED_AND_MARKED_FOR_REVIEW'
        ).length ?? 0;
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full bg-brand-purple/20 text-brand-purple-light border border-brand-purple/40">
            <span className="w-1.5 h-1.5 rounded-full bg-brand-purple-light animate-pulse" />
            In Progress ({answered}/{item.paper.totalQuestions})
          </span>
        );
      }
      case 'ATTEMPTED':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/35">
            ✓ Attempted ({item.results.length}×)
          </span>
        );
      case 'UPCOMING':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/35">
            🗓 Upcoming {item.paper.scheduledFor ? `· ${item.paper.scheduledFor}` : ''}
          </span>
        );
    }
  };

  return (
    <div className="min-h-screen bg-app-gradient text-exam-text flex flex-col">
      <Navbar activeNav="TESTS" />

      {/* Hidden inputs */}
      <input
        ref={importPackInputRef}
        type="file"
        accept=".json,.mockforge.json"
        className="hidden"
        onChange={(e) => {
          handleAttachFiles(e.target.files, null);
          e.target.value = '';
        }}
      />
      <input
        ref={attachPdfInputRef}
        type="file"
        accept=".pdf,image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          handleAttachFiles(e.target.files, attachingTargetPaper);
          setAttachingTargetPaper(null);
          e.target.value = '';
        }}
      />

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 py-8 space-y-6">
        {/* Page Header + Action Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                Tests Database
              </h1>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-brand-teal/15 text-brand-teal border border-brand-teal/30">
                IndexedDB
              </span>
            </div>
            <p className="text-exam-muted text-sm mt-1">
              Click <strong className="text-exam-text">Start Test</strong> on any unattempted paper to jump straight into CBT exam mode, or schedule upcoming tests.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => importPackInputRef.current?.click()}
              className="px-3.5 py-2.5 rounded-xl bg-exam-surface border border-exam-border hover:border-brand-purple/50 text-xs sm:text-sm font-semibold text-exam-text transition-all flex items-center gap-1.5"
              title="Import a shared .mockforge.json test pack"
            >
              <span>📥</span> Import Pack
            </button>
            <button
              type="button"
              onClick={() => setShowScheduleModal(true)}
              className="px-3.5 py-2.5 rounded-xl bg-exam-surface border border-amber-500/40 hover:bg-amber-500/10 text-xs sm:text-sm font-semibold text-amber-300 transition-all flex items-center gap-1.5"
            >
              <span>🗓</span> + Upcoming Paper
            </button>
            <button
              type="button"
              onClick={() => dispatch({ type: 'SET_VIEW', view: 'HOME', scrollTarget: 'upload' })}
              className="px-4 py-2.5 rounded-xl bg-gradient-purple text-[#161616] text-xs sm:text-sm font-bold shadow-glow-purple hover:brightness-110 transition-all flex items-center gap-1.5"
            >
              <span>+</span> Upload New PDF
            </button>
          </div>
        </div>

        {/* KPI Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { key: 'ALL' as StatusFilter, label: 'All Saved', value: stats.total, color: 'text-white', border: 'border-exam-border' },
            { key: 'NOT_ATTEMPTED' as StatusFilter, label: 'Not Attempted', value: stats.notAttempted, color: 'text-brand-teal', border: 'border-brand-teal/30' },
            { key: 'IN_PROGRESS' as StatusFilter, label: 'In Progress', value: stats.inProgress, color: 'text-brand-purple-light', border: 'border-brand-purple/30' },
            { key: 'ATTEMPTED' as StatusFilter, label: 'Attempted', value: stats.attempted, color: 'text-blue-400', border: 'border-blue-500/30' },
            { key: 'UPCOMING' as StatusFilter, label: 'Upcoming', value: stats.upcoming, color: 'text-amber-400', border: 'border-amber-500/30' },
          ].map((kpi) => (
            <button
              key={kpi.key}
              type="button"
              onClick={() => setStatusFilter(kpi.key)}
              className={`text-left rounded-3xl p-4 card-elevated-hover ${
                statusFilter === kpi.key
                  ? 'ring-2 ring-brand-purple border-brand-purple shadow-glow-purple'
                  : ''
              }`}
            >
              <div className={`text-2xl font-black ${kpi.color}`}>{kpi.value}</div>
              <div className="text-xs text-exam-muted font-medium mt-0.5">{kpi.label}</div>
            </button>
          ))}
        </div>

        {/* Search & Filter Bar */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 card-elevated rounded-2xl p-3">
          <div className="relative flex-1">
            <svg
              className="w-4 h-4 text-exam-muted absolute left-3.5 top-1/2 -translate-y-1/2"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="M21 21l-4.35-4.35" />
            </svg>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search papers by title, coaching source (NTA, PW, Allen…), or notes…"
              className="w-full bg-exam-card border border-exam-border rounded-xl pl-10 pr-4 py-2 text-sm text-exam-text placeholder-exam-muted focus:outline-none focus:border-brand-purple"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* CBT Interface Pre-Start Selector */}
            <div
              className="inline-flex items-center gap-1 bg-exam-card border border-exam-border rounded-xl p-1"
              title="Choose which CBT interface opens when you start or resume a test"
            >
              <span className="text-[11px] font-semibold text-exam-muted pl-2 pr-1">
                CBT UI:
              </span>
              <button
                type="button"
                onClick={() => updateSettings({ cbtInterface: 'DEFAULT' })}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                  cbtInterface === 'DEFAULT'
                    ? 'bg-brand-purple text-[#161616] shadow-sm'
                    : 'text-exam-muted hover:text-exam-text'
                }`}
              >
                Default Dark
              </button>
              <button
                type="button"
                onClick={() => updateSettings({ cbtInterface: 'NTA' })}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                  cbtInterface === 'NTA'
                    ? 'bg-[#2D70B6] text-white shadow-sm'
                    : 'text-exam-muted hover:text-exam-text'
                }`}
              >
                NTA Official
              </button>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: 'ALL', label: 'All Exams' },
                  { id: 'JEE_ADVANCED', label: 'JEE Advanced' },
                  { id: 'JEE_MAIN', label: 'JEE Main' },
                ] as Array<{ id: ExamFilter; label: string }>
              ).map((ef) => (
                <button
                  key={ef.id}
                  type="button"
                  onClick={() => setExamFilter(ef.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    examFilter === ef.id
                      ? 'bg-brand-purple text-[#161616]'
                      : 'bg-exam-card text-exam-muted hover:text-exam-text border border-exam-border'
                  }`}
                >
                  {ef.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Paper Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-48 rounded-2xl bg-exam-surface border border-exam-border animate-pulse" />
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-exam-border bg-exam-surface/40 p-12 text-center space-y-4">
            <div className="text-4xl">📚</div>
            <h3 className="text-lg font-bold text-white">
              {items.length === 0 ? 'Your Tests Database is Empty' : 'No papers match the current filter'}
            </h3>
            <p className="text-sm text-exam-muted max-w-md mx-auto">
              {items.length === 0
                ? 'Upload a PDF on the Homepage, schedule an upcoming paper, or load our built-in starter practice tests.'
                : 'Try clearing the search box or switching to All Saved papers.'}
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              {items.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('ALL');
                    setExamFilter('ALL');
                    setSearch('');
                  }}
                  className="px-5 py-2.5 rounded-xl bg-gradient-purple text-[#10232A] text-sm font-bold shadow-glow-purple"
                >
                  Reset Filters
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => dispatch({ type: 'SET_VIEW', view: 'HOME', scrollTarget: 'upload' })}
                    className="px-5 py-2.5 rounded-xl bg-gradient-purple text-[#10232A] text-sm font-bold shadow-glow-purple"
                  >
                    + Upload First Paper
                  </button>
                  <button
                    type="button"
                    onClick={handleRestoreStarters}
                    className="px-5 py-2.5 rounded-xl bg-exam-card border border-brand-teal/40 text-brand-teal text-sm font-semibold hover:bg-brand-teal/10"
                  >
                    Restore Starter Tests
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredItems.map((item) => {
              const { paper, sliceCount, activeSession, bestResult, derivedStatus } = item;
              const isReady = sliceCount > 0;

              return (
                <div
                  key={paper.id}
                  className={`rounded-3xl card-elevated-hover p-5 flex flex-col justify-between gap-4 ${
                    derivedStatus === 'NOT_ATTEMPTED'
                      ? '!border-brand-teal/45'
                      : derivedStatus === 'IN_PROGRESS'
                      ? '!border-brand-purple/50'
                      : ''
                  }`}
                >
                  <div className="space-y-3">
                    {/* Top row badges */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      {statusBadge(item)}
                      <div className="flex items-center gap-1.5">
                        {paper.sourceTag && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-exam-card border border-exam-border text-exam-muted">
                            {paper.sourceTag}
                          </span>
                        )}
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-brand-purple/15 text-brand-purple-light border border-brand-purple/30">
                          {paper.examType === 'JEE_ADVANCED' ? 'JEE Adv' : 'JEE Main'}
                        </span>
                      </div>
                    </div>

                    {/* Title & Description */}
                    <div>
                      <h3 className="text-lg font-bold text-white leading-snug">{paper.title}</h3>
                      {paper.description && (
                        <p className="text-xs text-exam-muted mt-1 line-clamp-2 leading-relaxed">
                          {paper.description}
                        </p>
                      )}
                    </div>

                    {/* Specs + Subject Badges */}
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="px-2.5 py-1 rounded-lg card-inset text-exam-text font-mono">
                        {isReady ? `${sliceCount}/${paper.totalQuestions} Q` : `${paper.totalQuestions} Q planned`}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg card-inset text-exam-muted font-mono">
                        ⏱ {paper.durationMinutes} min
                      </span>
                      <span className="px-2.5 py-1 rounded-lg card-inset text-exam-muted font-mono">
                        {paper.totalMarks} marks
                      </span>
                      {paper.subjects.map((sub) => (
                        <span
                          key={sub.name}
                          className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-white/5 border border-white/10 text-exam-muted"
                        >
                          {sub.name.slice(0, 4)}
                        </span>
                      ))}
                    </div>

                    {/* Score / Progress Callout if attempted */}
                    {bestResult && (
                      <div className="rounded-2xl card-inset px-3.5 py-2.5 flex items-center justify-between text-xs">
                        <span className="text-exam-muted">
                          Best Score:{' '}
                          <strong className="text-white font-bold">
                            {bestResult.totalScore} / {bestResult.maxScore}
                          </strong>{' '}
                          ({bestResult.percentage.toFixed(1)}%)
                        </span>
                        <span className="text-[#E8CCB0] font-semibold">
                          Accuracy {(bestResult.accuracy * 100).toFixed(0)}%
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Card Footer Buttons */}
                  <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {isReady && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenReview(paper)}
                            className="px-3 py-2 rounded-xl card-inset text-xs font-semibold text-exam-muted hover:text-exam-text hover:border-[#E8CCB0]/40 transition-colors"
                            title="Inspect question crops, marking scheme & answer key"
                          >
                            🔍 Review / Key
                          </button>
                          <button
                            type="button"
                            onClick={() => exportPaperPack(paper)}
                            className="w-8 h-8 rounded-full card-inset flex items-center justify-center text-xs text-exam-muted hover:text-[#E8CCB0] transition-colors"
                            title="Export shareable .mockforge.json test pack"
                          >
                            📤
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(paper)}
                        className="w-8 h-8 rounded-full bg-red-500/15 border border-red-400/25 flex items-center justify-center text-xs text-red-300 hover:bg-red-500/25 transition-colors"
                        title="Delete paper from database"
                      >
                        🗑
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      {derivedStatus === 'UPCOMING' && !isReady ? (
                        <button
                          type="button"
                          onClick={() => handleAttachPdfClick(paper)}
                          className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-brand-navy font-bold text-xs sm:text-sm transition-all shadow-lg flex items-center gap-1.5"
                        >
                          <span>📄</span> Attach PDF & Ready
                        </button>
                      ) : derivedStatus === 'IN_PROGRESS' && activeSession ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleStartFreshTest(paper)}
                            className="px-3 py-2.5 rounded-xl bg-exam-card border border-exam-border text-xs font-semibold text-exam-muted hover:text-white transition-colors"
                          >
                            Restart
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResumeTest(paper, activeSession)}
                            className="px-5 py-2.5 rounded-xl bg-gradient-purple text-[#161616] font-bold text-xs sm:text-sm shadow-glow-purple hover:brightness-110 transition-all"
                          >
                            ▶ Resume Test
                          </button>
                        </>
                      ) : derivedStatus === 'ATTEMPTED' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleViewResults(paper)}
                            className="px-3.5 py-2.5 rounded-xl bg-exam-card border border-[#3E4E62] text-[#E8CCB0] hover:bg-[#2E3A4D] text-xs sm:text-sm font-semibold transition-all"
                          >
                            📊 Scorecard
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStartFreshTest(paper)}
                            className="px-4 py-2.5 rounded-xl bg-brand-purple hover:bg-brand-purple-dark text-[#161616] font-bold text-xs sm:text-sm shadow-glow-purple transition-all"
                          >
                            ↻ Retake Test
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleStartFreshTest(paper)}
                          className="px-6 py-2.5 rounded-xl bg-gradient-purple text-[#181E28] font-extrabold text-xs sm:text-sm shadow-glow-purple hover:scale-[1.03] active:scale-[0.98] transition-all flex items-center gap-1.5"
                        >
                          <span>▶</span> Start Test
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Schedule Upcoming Paper Modal */}
      {showScheduleModal && (
        <div className="modal-overlay p-4" onClick={() => setShowScheduleModal(false)}>
          <form
            onSubmit={handleCreateUpcoming}
            onClick={(e) => e.stopPropagation()}
            className="bg-exam-surface border border-exam-border rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-card-hover"
          >
            <div className="flex items-center justify-between pb-3 border-b border-exam-border">
              <div>
                <h3 className="font-bold text-white text-lg">🗓 Schedule Upcoming Paper</h3>
                <p className="text-xs text-exam-muted">Save an upcoming test into your database and attach its PDF later.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowScheduleModal(false)}
                className="text-exam-muted hover:text-white text-lg"
              >
                ✕
              </button>
            </div>

            <div>
              <label className="label">Paper Title *</label>
              <input
                required
                className="input"
                placeholder="e.g., Allen Major Test Series Paper 04"
                value={upTitle}
                onChange={(e) => setUpTitle(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Exam Pattern</label>
                <select
                  className="input"
                  value={upExamType}
                  onChange={(e) => setUpExamType(e.target.value as ExamType)}
                >
                  <option value="JEE_ADVANCED">JEE Advanced</option>
                  <option value="JEE_MAIN">JEE Main</option>
                </select>
              </div>
              <div>
                <label className="label">Scheduled Date</label>
                <input
                  type="date"
                  className="input"
                  value={upDate}
                  onChange={(e) => setUpDate(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="label">Source Tag</label>
                <input
                  className="input"
                  value={upSource}
                  onChange={(e) => setUpSource(e.target.value)}
                  placeholder="NTA / PW / Allen"
                />
              </div>
              <div>
                <label className="label">Questions</label>
                <input
                  type="number"
                  min={3}
                  max={180}
                  className="input"
                  value={upQuestions}
                  onChange={(e) => setUpQuestions(parseInt(e.target.value, 10) || 48)}
                />
              </div>
              <div>
                <label className="label">Duration (m)</label>
                <input
                  type="number"
                  min={10}
                  max={360}
                  className="input"
                  value={upDuration}
                  onChange={(e) => setUpDuration(parseInt(e.target.value, 10) || 180)}
                />
              </div>
            </div>

            <div>
              <label className="label">Syllabus / Notes (optional)</label>
              <textarea
                rows={2}
                className="input"
                placeholder="Rotational Mechanics, Electrostatics, Organic GOC…"
                value={upNotes}
                onChange={(e) => setUpNotes(e.target.value)}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowScheduleModal(false)}
                className="px-4 py-2 rounded-xl border border-exam-border text-sm text-exam-muted hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-brand-purple hover:bg-brand-purple-dark text-[#161616] text-sm font-bold shadow-glow-purple"
              >
                Save Upcoming Paper
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
