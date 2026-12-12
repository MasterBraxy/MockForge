// ============================================================
// Question Journey, Subject Journey & Score Progress Views
// Matches Images 7 (progress), 8 (Question Journey), 9 (Subject Journey)
// ============================================================

import React, { useEffect, useMemo, useState } from 'react';
import { PaperMetadata, TestResult } from '../../types';
import { getAllPapers, getAllResults } from '../../services/dbService';
import {
  computeQuestionJourneyChunks,
  computeSubjectJourney,
} from '../../utils/testAnalytics';
import { formatTimeShort } from './QuestionReviewDrawer';

function titleCase(str: string): string {
  return str.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatLongDuration(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h} hr ${m} min ${s} sec`;
  if (m > 0) return `${m} min ${s} sec`;
  return `${s} sec`;
}

// ---- Question Journey View (Image 8) ----
export function QuestionJourneyView({
  result,
  onSelectQuestion,
}: {
  result: TestResult;
  onSelectQuestion: (qNum: number) => void;
}) {
  const [chunkMin, setChunkMin] = useState(30);

  const chunks = useMemo(
    () => computeQuestionJourneyChunks(result, chunkMin),
    [result, chunkMin]
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">Question Journey</h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Exact chronological sequence of every question visit, revisit &amp; time spent
          </p>
        </div>

        <select
          value={chunkMin}
          onChange={(e) => setChunkMin(Number(e.target.value))}
          className="px-3 py-1.5 rounded-xl bg-[#0D0F14] border border-zinc-800 text-xs font-semibold text-zinc-200 focus:outline-none focus:border-zinc-600"
        >
          <option value={15}>🕒 15 min chunks</option>
          <option value={30}>🕒 30 min chunks</option>
          <option value={45}>🕒 45 min chunks</option>
        </select>
      </div>

      {/* Legend */}
      <div className="rounded-xl bg-[#0D0F14] border border-zinc-800/90 px-4 py-3 flex flex-wrap items-center gap-5 text-xs">
        <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
          <span className="w-4 h-4 rounded-full bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-[10px]">
            ✓
          </span>
          Answered Correct
        </span>
        <span className="flex items-center gap-1.5 text-rose-400 font-medium">
          <span className="w-4 h-4 rounded-full bg-rose-500/15 border border-rose-500/40 flex items-center justify-center text-[10px]">
            ✕
          </span>
          Answered Wrong
        </span>
        <span className="flex items-center gap-1.5 text-zinc-400 font-medium">
          <span className="w-4 h-4 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-[10px]">
            »
          </span>
          Skipped
        </span>
        <span className="flex items-center gap-1.5 text-amber-400 font-medium">
          <span className="w-4 h-4 rounded-full bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-[10px]">
            ⚑
          </span>
          Marked for Review
        </span>
      </div>

      {chunks.length === 0 ? (
        <div className="rounded-2xl bg-[#0D0F14] border border-zinc-800 p-8 text-center space-y-2">
          <div className="text-sm font-semibold text-zinc-300">
            No visit-by-visit timeline recorded for this attempt
          </div>
          <p className="text-xs text-zinc-500 max-w-md mx-auto">
            Chronological Question Journey tracking captures every navigation event on tests taken or resumed after this update. Start or reattempt a test to inspect your full navigation replay!
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {chunks.map((chunk) => (
            <div
              key={chunk.chunkIndex}
              className="rounded-2xl bg-[#0D0F14] border border-zinc-800/90 overflow-hidden"
            >
              <div className="px-5 py-3 bg-[#11141C] border-b border-zinc-800/80 flex items-center justify-between text-xs">
                <span className="font-bold text-zinc-200">
                  🕒 {chunk.label}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-zinc-900 border border-zinc-800 text-[11px] font-semibold text-zinc-400">
                  {chunk.visits.length} visits
                </span>
              </div>

              <div className="p-4 sm:p-5 flex flex-wrap items-center gap-2">
                {chunk.visits.map((v, idx) => {
                  const isCorrect =
                    v.evalStatus === 'CORRECT' ||
                    v.evalStatus === 'BONUS' ||
                    v.evalStatus === 'PARTIAL';
                  const isWrong = v.evalStatus === 'INCORRECT';
                  const isMarked = Boolean(v.wasMarkedForReview);

                  const glyph = isMarked
                    ? '⚑'
                    : isCorrect
                    ? '✓'
                    : isWrong
                    ? '✕'
                    : '»';
                  const tone = isMarked
                    ? 'text-amber-400'
                    : isCorrect
                    ? 'text-emerald-400'
                    : isWrong
                    ? 'text-rose-400'
                    : 'text-zinc-500';

                  return (
                    <React.Fragment key={`${v.qNum}-${v.enteredAt}-${idx}`}>
                      <button
                        type="button"
                        onClick={() => onSelectQuestion(v.qNum)}
                        className="w-16 rounded-xl bg-[#13161E] hover:bg-zinc-900 border border-zinc-800 hover:border-zinc-700 py-2.5 px-1.5 flex flex-col items-center gap-1 transition-all hover:scale-105"
                        title={`Q${v.qNum} · ${v.outcomeAction ?? 'VISITED'} · ${Math.round(
                          v.durationMs / 1000
                        )}s`}
                      >
                        <span className="text-xs font-extrabold text-white font-mono">
                          {v.qNum}
                        </span>
                        <span className={`text-[10px] font-mono font-bold ${tone}`}>
                          {glyph} {Math.max(0, Math.round(v.durationMs / 1000))}s
                        </span>
                      </button>

                      {idx < chunk.visits.length - 1 && (
                        <span className="text-zinc-700 text-[10px] select-none">
                          →
                        </span>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---- Subject Journey View (Image 9) ----
export function SubjectJourneyView({
  result,
  paper,
  onSelectQuestion,
}: {
  result: TestResult;
  paper: PaperMetadata;
  onSelectQuestion: (qNum: number) => void;
}) {
  const journey = useMemo(
    () => computeSubjectJourney(result, paper),
    [result, paper]
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">Subject Journey</h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Track how you switched between Physics, Chemistry, and Mathematics across the exam
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="px-3.5 py-1.5 rounded-xl bg-[#0D0F14] border border-zinc-800 text-xs">
            <span className="text-[10px] uppercase tracking-wider text-zinc-500 block">
              Total Switches
            </span>
            <span className="font-bold text-white">
              {journey.totalSwitches} switches
            </span>
          </div>
          <div className="px-3.5 py-1.5 rounded-xl bg-[#0D0F14] border border-zinc-800 text-xs">
            <span className="text-[10px] uppercase tracking-wider text-zinc-500 block">
              Segments
            </span>
            <span className="font-bold text-white">
              {journey.segments.length}
            </span>
          </div>
          <div className="px-3.5 py-1.5 rounded-xl bg-[#0D0F14] border border-zinc-800 text-xs">
            <span className="text-[10px] uppercase tracking-wider text-zinc-500 block">
              Total Time
            </span>
            <span className="font-bold text-white">
              {formatLongDuration(journey.totalTimeMs || result.totalTimeMs)}
            </span>
          </div>
        </div>
      </div>

      {journey.segments.length === 0 ? (
        <div className="rounded-2xl bg-[#0D0F14] border border-zinc-800 p-8 text-center space-y-2">
          <div className="text-sm font-semibold text-zinc-300">
            No subject-switching log captured for this older attempt
          </div>
          <p className="text-xs text-zinc-500 max-w-md mx-auto">
            New test attempts automatically log every subject switch segment, visit duration, and question block.
          </p>
        </div>
      ) : (
        <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-4 before:bottom-4 before:w-px before:bg-zinc-800">
          {journey.segments.map((seg) => {
            const subUpper = seg.subjectName.toUpperCase();
            const dotCls = subUpper.includes('PHYS')
              ? 'border-sky-400 text-sky-400 bg-sky-500/10'
              : subUpper.includes('CHEM')
              ? 'border-amber-400 text-amber-400 bg-amber-500/10'
              : 'border-violet-400 text-violet-400 bg-violet-500/10';

            return (
              <div key={seg.segmentIndex} className="relative">
                {/* Timeline node */}
                <span
                  className={`absolute -left-6 top-5 w-5 h-5 rounded-full border-2 flex items-center justify-center text-[9px] font-bold bg-[#06070A] ${dotCls}`}
                >
                  ●
                </span>

                <div className="rounded-2xl bg-[#0D0F14] border border-zinc-800/90 p-5 space-y-4">
                  <div className="flex items-start justify-between flex-wrap gap-3">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                        {seg.isStart
                          ? 'Started With'
                          : `Switch #${seg.segmentIndex - 1} · Switched To`}
                      </div>
                      <div className="text-base font-extrabold text-white mt-0.5">
                        {titleCase(seg.subjectName)}{' '}
                        <span className="text-xs font-normal text-zinc-500">
                          (Segment {seg.segmentIndex} of {journey.segments.length})
                        </span>
                      </div>
                    </div>

                    <div className="px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-semibold text-zinc-300">
                      🕒 Spent:{' '}
                      <strong className="text-white">
                        {formatLongDuration(seg.spentMs)}
                      </strong>
                    </div>
                  </div>

                  {/* Stats row */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300">
                      <strong>{seg.attemptedCount}</strong> attempted
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300">
                      <strong>{seg.visitedCount}</strong> visited
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300">
                      <strong>{seg.totalVisits}</strong> total visits
                    </span>
                    {seg.correctCount > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-950/60 border border-emerald-500/30 text-emerald-300 font-semibold">
                        {seg.correctCount} correct
                      </span>
                    )}
                    {seg.wrongCount > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-rose-950/60 border border-rose-500/30 text-rose-300 font-semibold">
                        {seg.wrongCount} wrong
                      </span>
                    )}
                    {seg.skippedCount > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-zinc-900 text-zinc-400">
                        {seg.skippedCount} skipped
                      </span>
                    )}
                  </div>

                  {/* Questions in segment */}
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                      Questions in Segment ({seg.qNums.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {seg.qNums.map((q) => (
                        <button
                          key={q.qNum}
                          type="button"
                          onClick={() => onSelectQuestion(q.qNum)}
                          className={`px-2.5 py-1 rounded-lg border text-xs font-mono font-bold flex items-center gap-1.5 transition-colors ${
                            q.status === 'CORRECT' ||
                            q.status === 'BONUS' ||
                            q.status === 'PARTIAL'
                              ? 'bg-emerald-950/60 border-emerald-500/35 text-emerald-300 hover:border-emerald-400'
                              : q.status === 'INCORRECT'
                              ? 'bg-rose-950/60 border-rose-500/35 text-rose-300 hover:border-rose-400'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                          }`}
                        >
                          <span>Q{q.qNum}</span>
                          <span>
                            {q.status === 'CORRECT' ||
                            q.status === 'BONUS' ||
                            q.status === 'PARTIAL'
                              ? '✓'
                              : q.status === 'INCORRECT'
                              ? '✕'
                              : '»'}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---- Score Progress View Across Saved Local Attempts ----
export function ScoreProgressView({
  currentResult,
  currentPaper,
}: {
  currentResult: TestResult;
  currentPaper: PaperMetadata;
}) {
  const [allResults, setAllResults] = useState<TestResult[]>([]);
  const [papersMap, setPapersMap] = useState<Map<string, PaperMetadata>>(new Map());
  const [scope, setScope] = useState<'ALL' | 'PAPER'>('ALL');

  useEffect(() => {
    Promise.all([getAllResults(), getAllPapers()]).then(([res, paps]) => {
      setAllResults(res.sort((a, b) => a.submittedAt - b.submittedAt));
      setPapersMap(new Map(paps.map((p) => [p.id, p])));
    });
  }, [currentResult.id]);

  const items =
    scope === 'PAPER'
      ? allResults.filter((r) => r.paperId === currentPaper.id)
      : allResults;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">Score Progress</h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Track your score &amp; accuracy growth across all saved attempts in IndexedDB
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setScope('ALL')}
            className={`px-3 py-1.5 rounded-xl border text-xs font-bold ${
              scope === 'ALL'
                ? 'bg-white text-zinc-950 border-white'
                : 'bg-zinc-900 border-zinc-800 text-zinc-400'
            }`}
          >
            All Attempts ({allResults.length})
          </button>
          <button
            type="button"
            onClick={() => setScope('PAPER')}
            className={`px-3 py-1.5 rounded-xl border text-xs font-bold ${
              scope === 'PAPER'
                ? 'bg-white text-zinc-950 border-white'
                : 'bg-zinc-900 border-zinc-800 text-zinc-400'
            }`}
          >
            This Paper Only
          </button>
        </div>
      </div>

      {/* Visual Vertical Bar Trend */}
      <div className="rounded-2xl bg-[#0D0F14] border border-zinc-800 p-5 space-y-5">
        <div className="h-52 flex items-end gap-4 border-b border-zinc-800 pb-3 px-2 overflow-x-auto">
          {items.map((r, idx) => {
            const pct = Math.max(0, Math.min(100, r.percentage));
            const isCurrent = r.id === currentResult.id;
            const title = papersMap.get(r.paperId)?.title ?? 'Mock Test';
            return (
              <div
                key={r.id}
                className="min-w-[68px] flex-1 max-w-[110px] h-full flex flex-col items-center justify-end gap-2"
                title={`${title} · ${r.totalScore}/${r.maxScore} (${pct.toFixed(1)}%)`}
              >
                <span className="text-xs font-bold text-white font-mono">
                  {pct.toFixed(0)}%
                </span>
                <div className="w-full max-w-[46px] h-32 rounded-xl bg-zinc-900 border border-zinc-800 flex items-end p-0.5 overflow-hidden">
                  <div
                    className={`w-full rounded-lg transition-all ${
                      isCurrent
                        ? 'bg-gradient-to-t from-brand-purple to-brand-teal'
                        : 'bg-indigo-500/60'
                    }`}
                    style={{ height: `${Math.max(8, pct)}%` }}
                  />
                </div>
                <span className="text-[10px] text-zinc-400 truncate max-w-full">
                  #{idx + 1}
                </span>
              </div>
            );
          })}
        </div>

        {/* History List */}
        <div className="divide-y divide-zinc-800/70">
          {[...items].reverse().map((r) => {
            const title = papersMap.get(r.paperId)?.title ?? 'Saved Test';
            const isCurrent = r.id === currentResult.id;
            return (
              <div
                key={r.id}
                className={`py-3 flex items-center justify-between gap-3 flex-wrap ${
                  isCurrent ? 'text-white' : 'text-zinc-400'
                }`}
              >
                <div>
                  <div className="text-xs font-bold flex items-center gap-2">
                    <span>{title}</span>
                    {isCurrent && (
                      <span className="px-2 py-0.5 rounded bg-brand-teal/15 text-brand-teal text-[10px]">
                        Current
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    {new Date(r.submittedAt).toLocaleString()} · Time:{' '}
                    {formatTimeShort(r.totalTimeMs)}
                  </div>
                </div>
                <div className="flex items-center gap-4 text-xs font-mono">
                  <span className="font-bold text-white">
                    {r.totalScore}/{r.maxScore}
                  </span>
                  <span className="text-emerald-400 font-semibold">
                    {Math.round(r.accuracy * 100)}% acc
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
