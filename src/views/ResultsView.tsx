// ============================================================
// Results / Scorecard View with Official Solution Viewer
// ============================================================

import React, { useState, useEffect, useRef } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { useAppContext } from '../context/AppContext';
import {
  getResultsByPaper,
  getQuestionImage,
  getSolutionPdf,
} from '../services/dbService';
import { generateConceptualHint } from '../services/geminiService';
import { TestResult, QuestionResult, SubjectResult } from '../types';

type Filter = 'all' | 'correct' | 'partial' | 'incorrect' | 'unattempted';

function formatTime(ms: number): string {
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${m}m ${s}s`;
}

function ScoreCard({ label, value, sub, color }: { label: string; value: string | number; sub?: string; color?: string }) {
  return (
    <div className={`bg-exam-surface rounded-2xl border border-exam-border p-5 text-center`}>
      <div className={`text-3xl font-bold ${color ?? 'text-white'}`}>{value}</div>
      <div className="text-slate-400 text-sm mt-1">{label}</div>
      {sub && <div className="text-slate-500 text-xs mt-0.5">{sub}</div>}
    </div>
  );
}

export default function ResultsView() {
  const { state, dispatch } = useAppContext();
  const paper = state.activePaper!;

  const [result, setResult] = useState<TestResult | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [questionImages, setQuestionImages] = useState<Map<number, string>>(new Map());
  const [hasSolutionPdf, setHasSolutionPdf] = useState(false);
  const [solutionModalQNum, setSolutionModalQNum] = useState<number | null>(null);

  useEffect(() => {
    getResultsByPaper(paper.id).then((results) => {
      const latest = results.sort((a, b) => b.submittedAt - a.submittedAt)[0];
      if (latest) setResult(latest);
    });

    getSolutionPdf(paper.id).then((pdfRecord) => {
      if (pdfRecord) setHasSolutionPdf(true);
    });
  }, [paper.id]);

  const filteredQuestions = result?.questions.filter((q) => {
    if (filter === 'all') return true;
    if (filter === 'correct') return q.status === 'CORRECT' || q.status === 'BONUS';
    return q.status.toLowerCase() === filter;
  });

  const loadImage = async (qNum: number) => {
    if (questionImages.has(qNum)) return;
    const img = await getQuestionImage(paper.id, qNum);
    if (img) {
      setQuestionImages((prev) => new Map(prev).set(qNum, URL.createObjectURL(img.blob)));
    }
  };

  if (!result) {
    return (
      <div className="min-h-screen bg-exam-bg flex items-center justify-center">
        <div className="text-slate-400 text-lg animate-pulse">Loading results…</div>
      </div>
    );
  }

  const scoreColor =
    result.percentage >= 70 ? 'text-green-400' :
    result.percentage >= 40 ? 'text-amber-400' : 'text-red-400';

  return (
    <div className="min-h-screen bg-exam-bg text-slate-200 pb-16">
      {/* Header */}
      <div className="bg-exam-surface border-b border-exam-border px-6 py-4 flex items-center justify-between sticky top-0 z-10">
        <div>
          <h1 className="text-xl font-bold text-white">{paper.title}</h1>
          <p className="text-exam-muted text-sm">Results — {new Date(result.submittedAt).toLocaleString()}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => dispatch({ type: 'SET_VIEW', view: 'TESTS' })}
            className="px-4 py-2 bg-exam-card border border-brand-purple/40 rounded-xl text-sm text-brand-purple-light
                       hover:bg-brand-purple/10 transition-colors font-semibold"
          >
            Tests Library
          </button>
          <button
            onClick={() => dispatch({ type: 'SET_VIEW', view: 'HOME' })}
            className="px-4 py-2 bg-exam-card border border-exam-border rounded-xl text-sm text-exam-muted
                       hover:text-white hover:border-brand-teal/50 transition-colors"
          >
            ← Home
          </button>
        </div>
      </div>

      <div className="max-w-6xl mx-auto p-6 space-y-8">
        {/* Summary Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <ScoreCard
            label="Total Score"
            value={`${result.totalScore}/${result.maxScore}`}
            sub={`${result.percentage.toFixed(1)}%`}
            color={scoreColor}
          />
          <ScoreCard label="Accuracy" value={`${(result.accuracy * 100).toFixed(1)}%`} color="text-blue-400" />
          <ScoreCard label="Attempted" value={`${result.attempted}/${result.attempted + result.unattempted}`} />
          <ScoreCard label="Time Taken" value={formatTime(result.totalTimeMs)} color="text-purple-400" />
        </div>

        <div className="grid grid-cols-4 gap-3">
          <div className="bg-green-900/30 border border-green-500/30 rounded-xl p-4 text-center">
            <div className="text-2xl font-bold text-green-400">{result.correct}</div>
            <div className="text-green-500 text-sm">Correct</div>
          </div>
          <div className="bg-blue-900/30 border border-blue-500/30 rounded-xl p-4 text-center">
            <div className="text-2xl font-bold text-blue-400">{result.partial}</div>
            <div className="text-blue-500 text-sm">Partial</div>
          </div>
          <div className="bg-red-900/30 border border-red-500/30 rounded-xl p-4 text-center">
            <div className="text-2xl font-bold text-red-400">{result.incorrect}</div>
            <div className="text-red-500 text-sm">Incorrect</div>
          </div>
          <div className="bg-slate-800/60 border border-exam-border rounded-xl p-4 text-center">
            <div className="text-2xl font-bold text-slate-400">{result.unattempted}</div>
            <div className="text-slate-500 text-sm">Unattempted</div>
          </div>
        </div>

        {/* Subject Table */}
        <div className="bg-exam-surface rounded-2xl border border-exam-border overflow-hidden">
          <table className="w-full text-sm">
            <thead className="border-b border-exam-border">
              <tr className="text-slate-400 text-xs uppercase tracking-wide">
                <th className="text-left p-4">Subject</th>
                <th className="text-center p-4">Score</th>
                <th className="text-center p-4">Correct</th>
                <th className="text-center p-4">Partial</th>
                <th className="text-center p-4">Wrong</th>
                <th className="text-center p-4">Skip</th>
                <th className="text-center p-4">Accuracy</th>
                <th className="text-center p-4">Time</th>
              </tr>
            </thead>
            <tbody>
              {result.subjects.map((sub) => (
                <tr key={sub.subjectName} className="border-b border-exam-border/50 hover:bg-exam-card/50">
                  <td className="p-4 font-semibold text-slate-200">{sub.subjectName}</td>
                  <td className="p-4 text-center font-bold text-indigo-400">
                    {sub.score}/{sub.maxScore}
                  </td>
                  <td className="p-4 text-center text-green-400">{sub.correct}</td>
                  <td className="p-4 text-center text-blue-400">{sub.partial}</td>
                  <td className="p-4 text-center text-red-400">{sub.incorrect}</td>
                  <td className="p-4 text-center text-slate-500">{sub.unattempted}</td>
                  <td className="p-4 text-center text-amber-400">
                    {(sub.accuracy * 100).toFixed(0)}%
                  </td>
                  <td className="p-4 text-center text-slate-400 font-mono text-xs">
                    {formatTime(sub.timeSpentMs)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Question Review */}
        <div>
          <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
            <h2 className="text-xl font-bold text-white">Question-by-Question Review</h2>
            {hasSolutionPdf && (
              <button
                onClick={() => setSolutionModalQNum(1)}
                className="px-4 py-2 bg-indigo-600/30 hover:bg-indigo-600 border border-indigo-500/50 text-indigo-300 hover:text-white rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5"
              >
                📖 Open Full Official Solutions PDF
              </button>
            )}
          </div>

          {/* Filter Pills */}
          <div className="flex gap-2 mb-6 flex-wrap">
            {(['all', 'correct', 'partial', 'incorrect', 'unattempted'] as Filter[]).map((f) => {
              const counts = {
                all: result.questions.length,
                correct: result.correct,
                partial: result.partial,
                incorrect: result.incorrect,
                unattempted: result.unattempted,
              };
              return (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`px-4 py-2 rounded-xl text-sm font-semibold capitalize transition-colors ${
                    filter === f
                      ? 'bg-indigo-600 text-white'
                      : 'bg-exam-surface border border-exam-border text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {f} ({counts[f]})
                </button>
              );
            })}
          </div>

          <div className="space-y-4">
            {filteredQuestions?.map((qr) => (
              <QuestionReviewCard
                key={qr.qNum}
                qResult={qr}
                paperId={paper.id}
                hasSolutionPdf={hasSolutionPdf}
                imageUrl={questionImages.get(qr.qNum)}
                onView={() => loadImage(qr.qNum)}
                onOpenSolution={() => setSolutionModalQNum(qr.qNum)}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Official Solutions PDF Modal */}
      {solutionModalQNum !== null && (
        <SolutionViewerModal
          paperId={paper.id}
          focusQNum={solutionModalQNum}
          onClose={() => setSolutionModalQNum(null)}
        />
      )}
    </div>
  );
}

function QuestionReviewCard({
  qResult,
  paperId,
  hasSolutionPdf,
  imageUrl,
  onView,
  onOpenSolution,
}: {
  qResult: QuestionResult;
  paperId: string;
  hasSolutionPdf: boolean;
  imageUrl?: string;
  onView: () => void;
  onOpenSolution: () => void;
}) {
  const { state } = useAppContext();
  const [expanded, setExpanded] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [hintLoading, setHintLoading] = useState(false);

  const handleGetHint = async () => {
    if (hintLoading) return;
    const apiKey = state.settings.geminiApiKey?.trim();
    if (!apiKey) {
      setHint(
        'Offline First-Principles Checklist:\n' +
        '• Identify the conserved quantity (Energy, Momentum, Charge, or Mass).\n' +
        '• Check units, dimensions, and sign conventions before substituting numbers.\n' +
        '• Test limiting/boundary cases (e.g. x → 0 or θ → 90°) to eliminate wrong options.\n' +
        '• Add a Gemini API key in Settings for AI-generated question-specific hints.'
      );
      return;
    }

    setHintLoading(true);
    try {
      const imgRecord = await getQuestionImage(paperId, qResult.qNum);
      if (!imgRecord) {
        setHint('Question image not found in local storage.');
        return;
      }
      const generated = await generateConceptualHint(
        apiKey,
        imgRecord.blob,
        qResult.qNum,
        String(qResult.officialAnswer),
        state.settings.defaultModel,
        state.settings.fallbackModel
      );
      setHint(generated);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setHint(`Could not fetch AI hint (${msg}).\n\nOffline tip: Re-check the governing law, free-body/circuit diagram, and unit conversions.`);
    } finally {
      setHintLoading(false);
    }
  };

  const statusColors = {
    CORRECT: 'border-green-500/50 bg-green-900/10',
    PARTIAL: 'border-blue-500/50 bg-blue-900/10',
    INCORRECT: 'border-red-500/50 bg-red-900/10',
    UNATTEMPTED: 'border-exam-border bg-exam-surface',
    BONUS: 'border-purple-500/50 bg-purple-900/10',
  };

  const statusBadge = {
    CORRECT: 'bg-green-600 text-white',
    PARTIAL: 'bg-blue-600 text-white',
    INCORRECT: 'bg-red-600 text-white',
    UNATTEMPTED: 'bg-slate-700 text-slate-300',
    BONUS: 'bg-purple-600 text-white',
  };

  const marksColor = qResult.marksAwarded > 0
    ? 'text-green-400'
    : qResult.marksAwarded < 0
    ? 'text-red-400'
    : 'text-slate-400';

  return (
    <div
      className={`rounded-2xl border p-5 ${statusColors[qResult.status]} cursor-pointer`}
      onClick={() => {
        if (!expanded) onView();
        setExpanded(!expanded);
      }}
    >
      <div className="flex items-center gap-4">
        <span className="text-sm font-bold text-slate-200 w-10">Q{qResult.qNum}</span>
        <span className={`text-xs px-2.5 py-1 rounded-full font-semibold ${statusBadge[qResult.status]}`}>
          {qResult.status}
        </span>
        <span className={`font-bold text-lg ml-auto ${marksColor}`}>
          {qResult.marksAwarded > 0 ? '+' : ''}{qResult.marksAwarded}
        </span>
        <span className="text-slate-500 text-xs font-mono">{formatTime(qResult.timeSpentMs)}</span>
        <span className="text-slate-500 text-xs">{expanded ? '▲' : '▼'}</span>
      </div>

      {expanded && (
        <div className="mt-4 space-y-4" onClick={(e) => e.stopPropagation()}>
          {/* Question Image */}
          {imageUrl ? (
            <div className="bg-white rounded-xl overflow-hidden p-2 border border-slate-300">
              <img src={imageUrl} alt={`Q${qResult.qNum}`} className="w-full h-auto" />
            </div>
          ) : (
            <div className="bg-exam-card rounded-xl p-4 text-slate-500 text-sm text-center">
              Loading question image…
            </div>
          )}

          {/* Answer Info */}
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-exam-card rounded-xl p-3 border border-exam-border/50">
              <div className="text-xs text-slate-500 mb-1">Your Answer</div>
              <div className="font-mono text-slate-200 font-semibold text-sm">
                {qResult.userResponse
                  ? qResult.userResponse.type === 'multi'
                    ? qResult.userResponse.values.join(', ')
                    : qResult.userResponse.type === 'single'
                    ? qResult.userResponse.value || '—'
                    : qResult.userResponse.value || '—'
                  : '—'}
              </div>
            </div>
            <div className="bg-exam-card rounded-xl p-3 border border-exam-border/50">
              <div className="text-xs text-slate-500 mb-1">Official Answer</div>
              <div className="font-mono text-slate-200 font-semibold text-sm">
                {String(qResult.officialAnswer)}
              </div>
            </div>
          </div>

          <div className="text-sm text-slate-400 bg-exam-card rounded-xl p-3 italic border border-exam-border/40">
            {qResult.reason}
          </div>

          {hint && (
            <div className="bg-amber-950/30 border border-amber-500/40 rounded-xl p-4 text-sm text-amber-100 whitespace-pre-line">
              <div className="font-bold text-amber-300 mb-1.5 flex items-center gap-1.5">
                <span>🧠</span> First-Principles Conceptual Hint
              </div>
              {hint}
            </div>
          )}

          {/* Action buttons */}
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <button
              onClick={handleGetHint}
              disabled={hintLoading}
              className="px-4 py-2 bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/40 text-amber-300 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 disabled:opacity-50"
            >
              {hintLoading ? '⏳ Thinking…' : '🧠 First-Principles Hint'}
            </button>
            {hasSolutionPdf && (
              <button
                onClick={onOpenSolution}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-1.5"
              >
                💡 View Official Solution for Q{qResult.qNum}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ---- Solution PDF Viewer Modal ----
function SolutionViewerModal({
  paperId,
  focusQNum,
  onClose,
}: {
  paperId: string;
  focusQNum: number;
  onClose: () => void;
}) {
  const [currentPage, setCurrentPage] = useState(2); // coaching solutions usually start on page 2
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
        // If 2+ pages, default to page 2 (solutions body)
        setCurrentPage(doc.numPages >= 2 ? 2 : 1);
        setLoading(false);
      } catch (err) {
        console.error('Error loading solution PDF:', err);
        setLoading(false);
      }
    });
    return () => { active = false; };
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

    return () => { active = false; };
  }, [currentPage, loading]);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="bg-exam-surface border border-exam-border rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 border-b border-exam-border">
          <div>
            <h3 className="font-bold text-lg text-white">
              Official Solution Viewer &nbsp;
              <span className="text-xs text-indigo-400 font-normal">
                (Reviewing Solution for Question {focusQNum})
              </span>
            </h3>
            <p className="text-slate-400 text-xs">
              Navigate pages below to read the step-by-step coaching solution.
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white text-xl">✕</button>
        </div>

        {/* Page Nav */}
        <div className="flex items-center justify-between py-2 border-b border-exam-border/40 text-xs">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              className="px-3 py-1.5 bg-exam-card border border-exam-border rounded text-slate-300 disabled:opacity-40"
            >
              ← Prev Page
            </button>
            <span className="font-mono text-slate-300">
              Page {currentPage} of {numPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
              disabled={currentPage >= numPages}
              className="px-3 py-1.5 bg-exam-card border border-exam-border rounded text-slate-300 disabled:opacity-40"
            >
              Next Page →
            </button>
          </div>
        </div>

        {/* Solution Canvas */}
        <div className="flex-1 overflow-auto bg-slate-900/60 p-4 flex justify-center items-start">
          {loading ? (
            <div className="text-slate-400 py-20">Loading official solution PDF…</div>
          ) : (
            <canvas ref={canvasRef} className="max-w-full h-auto shadow-xl border border-slate-700 bg-white" />
          )}
        </div>
      </div>
    </div>
  );
}
