// ============================================================
// Insights & Pacing / Speed View (Matches Images 3 & 4)
// Streaks, Confused, Quick Guesses, Slow Unattempted, Unvisited,
// Avg Time per Status, Quarterly Accuracy & Marks/Min
// ============================================================

import React, { useMemo } from 'react';
import { PaperMetadata, QuestionResult, TestResult } from '../../types';
import { computeTestInsights } from '../../utils/testAnalytics';
import { formatTimeShort } from './QuestionReviewDrawer';

function titleCase(str: string): string {
  return str.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

function QuestionTileRow({
  questions,
  onSelect,
  tone = 'neutral',
  emptyText = 'None',
}: {
  questions: QuestionResult[];
  onSelect: (qNum: number) => void;
  tone?: 'rose' | 'emerald' | 'amber' | 'sky' | 'neutral';
  emptyText?: string;
}) {
  if (questions.length === 0) {
    return <span className="text-xs text-zinc-500">{emptyText}</span>;
  }

  const cls =
    tone === 'emerald'
      ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300 hover:border-emerald-400'
      : tone === 'rose'
      ? 'bg-rose-950/70 border-rose-500/40 text-rose-300 hover:border-rose-400'
      : tone === 'amber'
      ? 'bg-amber-950/70 border-amber-500/40 text-amber-300 hover:border-amber-400'
      : tone === 'sky'
      ? 'bg-sky-950/70 border-sky-500/40 text-sky-300 hover:border-sky-400'
      : 'bg-[#171920] border-zinc-800 text-zinc-300 hover:border-zinc-600';

  return (
    <div className="flex flex-wrap gap-1.5">
      {questions.map((q) => (
        <button
          key={q.qNum}
          type="button"
          onClick={() => onSelect(q.qNum)}
          title={`Q${q.qNum} · ${q.status} · ${formatTimeShort(q.timeSpentMs)}`}
          className={`w-8 h-7 rounded-md border text-[11px] font-mono font-bold flex items-center justify-center transition-transform hover:scale-105 ${cls}`}
        >
          {q.qNum}
        </button>
      ))}
    </div>
  );
}

export default function InsightsView({
  result,
  paper,
  onSelectQuestion,
}: {
  result: TestResult;
  paper: PaperMetadata;
  onSelectQuestion: (qNum: number) => void;
}) {
  const insights = useMemo(
    () => computeTestInsights(result, paper),
    [result, paper]
  );

  const maxMpm = Math.max(
    0.1,
    ...insights.marksPerMinute.map((m) => Math.max(0, m.mpm))
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-white">Performance Insights</h2>
        <p className="text-xs text-zinc-500 mt-0.5">
          Diagnostic patterns across accuracy runs, hesitation/revisits, time sinks, and pacing
        </p>
      </div>

      {/* Diagnostic Pattern Rows Card matching Image 3 */}
      <div className="rounded-2xl bg-[#0D0F14] border border-zinc-800/90 divide-y divide-zinc-800/80 overflow-hidden">
        {/* Incorrect Questions */}
        <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-[200px_1fr] gap-3 items-start">
          <div>
            <div className="text-xs font-bold text-white">Incorrect Questions</div>
            <div className="text-[11px] text-rose-400 font-semibold mt-0.5">
              -{insights.negativeMarksTotal} marks ({insights.incorrectQuestions.length})
            </div>
          </div>
          <QuestionTileRow
            questions={insights.incorrectQuestions}
            onSelect={onSelectQuestion}
            tone="rose"
            emptyText="No wrong attempts — clean accuracy!"
          />
        </div>

        {/* Mastered Questions */}
        <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-[200px_1fr] gap-3 items-start">
          <div>
            <div className="text-xs font-bold text-white">Mastered Questions</div>
            <div className="text-[11px] text-emerald-400 font-semibold mt-0.5">
              {insights.masteredQuestions.length} fast &amp; correct
            </div>
          </div>
          <QuestionTileRow
            questions={insights.masteredQuestions}
            onSelect={onSelectQuestion}
            tone="emerald"
            emptyText="None under target fast threshold yet"
          />
        </div>

        {/* Streaks */}
        <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-[200px_1fr] gap-3 items-start">
          <div>
            <div className="text-xs font-bold text-white">Streaks</div>
            <div className="text-[11px] text-zinc-400 mt-0.5">
              Best:{' '}
              <span className="text-emerald-400 font-bold">
                {insights.bestStreak.length}
              </span>{' '}
              · Worst:{' '}
              <span className="text-rose-400 font-bold">
                {insights.worstStreak.length}
              </span>
            </div>
          </div>
          <div className="space-y-2.5">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-[11px] font-semibold text-emerald-400 w-16">
                Best Run:
              </span>
              <QuestionTileRow
                questions={insights.bestStreak}
                onSelect={onSelectQuestion}
                tone="emerald"
                emptyText="No correct run"
              />
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-[11px] font-semibold text-rose-400 w-16">
                Worst Run:
              </span>
              <QuestionTileRow
                questions={insights.worstStreak}
                onSelect={onSelectQuestion}
                tone="rose"
                emptyText="No consecutive error run"
              />
            </div>
          </div>
        </div>

        {/* Confused Questions */}
        <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-[200px_1fr] gap-3 items-start">
          <div>
            <div className="text-xs font-bold text-white">Confused Questions</div>
            <div className="text-[11px] text-zinc-500 mt-0.5">
              {insights.confusedQuestions.length} questions (re-edited / revisited)
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {insights.confusedQuestions.length === 0 ? (
              <span className="text-xs text-zinc-500">None</span>
            ) : (
              insights.confusedQuestions.map((q) => (
                <button
                  key={q.qNum}
                  type="button"
                  onClick={() => onSelectQuestion(q.qNum)}
                  className={`w-8 h-7 rounded-md border text-[11px] font-mono font-bold flex items-center justify-center ${
                    q.status === 'CORRECT' || q.status === 'BONUS'
                      ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300'
                      : q.status === 'INCORRECT'
                      ? 'bg-rose-950/70 border-rose-500/40 text-rose-300'
                      : 'bg-zinc-800 border-zinc-700 text-zinc-300'
                  }`}
                >
                  {q.qNum}
                </button>
              ))
            )}
          </div>
        </div>

        {/* Quick Guesses (<15s) */}
        <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-[200px_1fr] gap-3 items-start">
          <div>
            <div className="text-xs font-bold text-white">Quick Guesses (&lt;15s)</div>
            <div className="text-[11px] mt-0.5">
              <span className="text-emerald-400 font-semibold">
                +{insights.quickGuessPosMarks}m
              </span>
              <span className="text-zinc-600 mx-1">/</span>
              <span className="text-rose-400 font-semibold">
                -{insights.quickGuessNegMarks}m
              </span>
            </div>
          </div>
          <QuestionTileRow
            questions={insights.quickGuesses}
            onSelect={onSelectQuestion}
            tone="amber"
            emptyText="None"
          />
        </div>

        {/* Slow Unattempted */}
        <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-[200px_1fr] gap-3 items-start">
          <div>
            <div className="text-xs font-bold text-white">Slow Unattempted</div>
            <div className="text-[11px] text-zinc-500 mt-0.5">
              {insights.slowUnattempted.length} questions (&ge;45s spent then skipped)
            </div>
          </div>
          <QuestionTileRow
            questions={insights.slowUnattempted}
            onSelect={onSelectQuestion}
            tone="neutral"
            emptyText="None"
          />
        </div>

        {/* Unvisited (<5s) */}
        <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-[200px_1fr] gap-3 items-start">
          <div>
            <div className="text-xs font-bold text-white">Unvisited (&lt;5s)</div>
            <div className="text-[11px] text-zinc-500 mt-0.5">
              {insights.unvisitedQuick.length} questions
            </div>
          </div>
          <QuestionTileRow
            questions={insights.unvisitedQuick}
            onSelect={onSelectQuestion}
            tone="neutral"
            emptyText="All questions visited (>= 5s)"
          />
        </div>
      </div>

      {/* Pacing & Speed Section matching Image 4 */}
      <div className="rounded-2xl bg-[#0D0F14] border border-zinc-800/90 overflow-hidden">
        <div className="px-5 py-3.5 bg-[#12151C] border-b border-zinc-800 font-bold text-sm text-white">
          Pacing &amp; Speed
        </div>

        <div className="p-5 space-y-6">
          {/* Average Time Per Question */}
          <div className="space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-widest text-zinc-400">
              Average Time Per Question
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl bg-[#11141B] border border-zinc-800 p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                  Correct
                </div>
                <div className="text-xl font-extrabold text-white mt-1">
                  {formatTimeShort(insights.avgTimeCorrectMs)}{' '}
                  <span className="text-xs font-normal text-zinc-500">
                    ({result.correct})
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-[#11141B] border border-zinc-800 p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-rose-400">
                  Incorrect
                </div>
                <div className="text-xl font-extrabold text-white mt-1">
                  {formatTimeShort(insights.avgTimeIncorrectMs)}{' '}
                  <span className="text-xs font-normal text-zinc-500">
                    ({result.incorrect})
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-[#11141B] border border-zinc-800 p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Unattempted
                </div>
                <div className="text-xl font-extrabold text-white mt-1">
                  {formatTimeShort(insights.avgTimeUnattemptedMs)}{' '}
                  <span className="text-xs font-normal text-zinc-500">
                    ({result.unattempted})
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Lower 2-Column Pacing Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-1">
            {/* Quarterly Accuracy */}
            <div className="space-y-3">
              <div className="text-[11px] font-bold uppercase tracking-widest text-zinc-400">
                Quarterly Accuracy
              </div>

              <div className="rounded-xl bg-[#11141B] border border-zinc-800 p-4">
                <div className="grid grid-cols-4 gap-3 items-end h-44 pt-4">
                  {insights.quarterlyAccuracy.map((q) => {
                    const barColor =
                      q.accuracyPct >= 70
                        ? 'bg-emerald-500'
                        : q.accuracyPct >= 45
                        ? 'bg-amber-500'
                        : 'bg-rose-500';

                    return (
                      <div
                        key={q.label}
                        className="h-full flex flex-col items-center justify-end gap-2"
                      >
                        <span className="text-xs font-bold text-white">
                          {q.accuracyPct}%
                        </span>
                        <div className="w-full max-w-[48px] h-28 rounded-xl bg-zinc-900 border border-zinc-800 flex items-end p-1 overflow-hidden">
                          <div
                            className={`w-full rounded-lg transition-all ${barColor}`}
                            style={{
                              height: `${Math.max(q.attempted > 0 ? 12 : 4, q.accuracyPct)}%`,
                            }}
                          />
                        </div>
                        <span className="text-[11px] text-zinc-400">
                          {q.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Marks Per Minute & Subject Comparison */}
            <div className="space-y-5">
              <div className="space-y-2.5">
                <div className="text-[11px] font-bold uppercase tracking-widest text-zinc-400">
                  Marks Per Minute
                </div>
                <div className="space-y-2">
                  {insights.marksPerMinute.map((row, idx) => {
                    const fillPct =
                      row.mpm <= 0
                        ? 0
                        : Math.max(8, Math.round((row.mpm / maxMpm) * 100));
                    return (
                      <div
                        key={row.subjectName}
                        className="rounded-xl bg-[#11141B] border border-zinc-800 px-3.5 py-2.5 flex items-center gap-3"
                      >
                        <span className="text-[11px] font-mono text-zinc-500 w-3">
                          {idx + 1}
                        </span>
                        <span className="text-xs font-semibold text-zinc-200 w-24 truncate">
                          {titleCase(row.subjectName)}
                        </span>
                        <div className="flex-1 h-2 rounded-full bg-zinc-900 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-400"
                            style={{ width: `${fillPct}%` }}
                          />
                        </div>
                        <span className="text-xs font-mono font-bold text-amber-400 w-20 text-right">
                          {row.mpm} <span className="text-zinc-500 text-[10px]">m/min</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Subject Comparison */}
              <div className="space-y-2.5">
                <div className="text-[11px] font-bold uppercase tracking-widest text-zinc-400">
                  Subject Comparison
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {insights.bestSubject && (
                    <div className="rounded-xl bg-[#11141B] border border-zinc-800 p-3.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                        Best Subject
                      </div>
                      <div className="text-sm font-bold text-white mt-0.5">
                        {titleCase(insights.bestSubject.subjectName)}
                      </div>
                      <div className="text-xs text-emerald-400 font-semibold">
                        {Math.round(insights.bestSubject.accuracy * 100)}% accuracy
                      </div>
                    </div>
                  )}
                  {insights.needsWorkSubject && (
                    <div className="rounded-xl bg-[#11141B] border border-zinc-800 p-3.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-rose-400">
                        Needs Work
                      </div>
                      <div className="text-sm font-bold text-white mt-0.5">
                        {titleCase(insights.needsWorkSubject.subjectName)}
                      </div>
                      <div className="text-xs text-rose-400 font-semibold">
                        {Math.round(insights.needsWorkSubject.accuracy * 100)}% accuracy
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
