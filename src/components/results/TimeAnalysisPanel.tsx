// ============================================================
// Time Per Question Chart, Expanded Graph Modal & Time Analysis
// ============================================================

import React, { useState } from 'react';
import { PaperMetadata, QuestionResult, TestResult } from '../../types';
import { formatTimeShort } from './QuestionReviewDrawer';

function getBarColorClass(status: QuestionResult['status']): string {
  switch (status) {
    case 'CORRECT':
    case 'BONUS':
      return 'bg-emerald-500 hover:bg-emerald-400';
    case 'PARTIAL':
      return 'bg-sky-500 hover:bg-sky-400';
    case 'INCORRECT':
      return 'bg-rose-500 hover:bg-rose-400';
    default:
      return 'bg-zinc-600 hover:bg-zinc-500';
  }
}

export function TimePerQuestionCard({
  questions,
  onSelectQuestion,
  onOpenGraph,
}: {
  questions: QuestionResult[];
  onSelectQuestion: (qNum: number) => void;
  onOpenGraph: () => void;
}) {
  const [hoveredQ, setHoveredQ] = useState<QuestionResult | null>(null);
  const maxMs = Math.max(1000, ...questions.map((q) => q.timeSpentMs));

  return (
    <div className="rounded-2xl bg-[#0D0F14] border border-zinc-800/90 p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-[11px] font-bold uppercase tracking-widest text-zinc-400">
            Time Per Question
          </h3>
          {hoveredQ ? (
            <p className="text-xs text-zinc-200 mt-0.5 font-medium">
              Q{hoveredQ.qNum} ·{' '}
              <span className="font-mono font-bold">
                {formatTimeShort(hoveredQ.timeSpentMs)}
              </span>{' '}
              · {hoveredQ.status}
              {hoveredQ.marksAwarded !== 0 &&
                ` (${hoveredQ.marksAwarded > 0 ? '+' : ''}${hoveredQ.marksAwarded})`}
            </p>
          ) : (
            <p className="text-xs text-zinc-500 mt-0.5">
              Hover bars to inspect timing, or click any bar to open review
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenGraph}
          className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[11px] font-bold uppercase tracking-wider text-zinc-300 transition-colors"
        >
          ↗ Open Graph
        </button>
      </div>

      {/* Bar Chart */}
      <div className="h-36 flex items-end gap-[3px] pt-3 border-b border-zinc-800/80 pb-1">
        {questions.map((q) => {
          const pct = Math.max(
            q.timeSpentMs > 0 ? 8 : 3,
            Math.round((q.timeSpentMs / maxMs) * 100)
          );
          return (
            <button
              key={q.qNum}
              type="button"
              onMouseEnter={() => setHoveredQ(q)}
              onMouseLeave={() => setHoveredQ(null)}
              onClick={() => onSelectQuestion(q.qNum)}
              title={`Q${q.qNum}: ${formatTimeShort(q.timeSpentMs)} (${q.status})`}
              className="flex-1 h-full flex items-end group focus:outline-none min-w-[3px]"
            >
              <span
                className={`w-full rounded-t transition-all ${getBarColorClass(
                  q.status
                )} ${hoveredQ?.qNum === q.qNum ? 'opacity-100 ring-1 ring-white/60' : 'opacity-90'}`}
                style={{ height: `${pct}%` }}
              />
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-[11px] text-zinc-500 flex-wrap gap-2">
        <span>Click bars or &ldquo;Open Graph&rdquo; to explore with zoom/pan controls</span>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500" /> Correct
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-rose-500" /> Incorrect
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-zinc-600" /> Skipped
          </span>
        </div>
      </div>
    </div>
  );
}

export function ExpandedTimeGraphModal({
  questions,
  onSelectQuestion,
  onClose,
}: {
  questions: QuestionResult[];
  onSelectQuestion: (qNum: number) => void;
  onClose: () => void;
}) {
  const [zoom, setZoom] = useState(1);
  const [hoveredQ, setHoveredQ] = useState<QuestionResult | null>(null);
  const maxMs = Math.max(1000, ...questions.map((q) => q.timeSpentMs));

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#0D0F14] border border-zinc-800 rounded-2xl w-full max-w-5xl p-6 space-y-5 shadow-2xl text-zinc-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h3 className="text-lg font-bold">Time Per Question — Detailed Explorer</h3>
            <p className="text-xs text-zinc-400">
              {hoveredQ
                ? `Q${hoveredQ.qNum}: ${formatTimeShort(hoveredQ.timeSpentMs)} · ${hoveredQ.status}`
                : 'Click any bar to inspect that question in Question Review'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {[1, 1.5, 2].map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoom(z)}
                className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${
                  zoom === z
                    ? 'bg-white text-zinc-950 border-white'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                {z}x
              </button>
            ))}
            <button
              type="button"
              onClick={onClose}
              className="ml-2 w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="overflow-x-auto pb-2">
          <div
            className="h-72 flex items-end gap-1.5 border-b border-zinc-800 pb-2 px-2"
            style={{ width: `${zoom * 100}%`, minWidth: '100%' }}
          >
            {questions.map((q) => {
              const pct = Math.max(
                q.timeSpentMs > 0 ? 6 : 2,
                Math.round((q.timeSpentMs / maxMs) * 100)
              );
              return (
                <button
                  key={q.qNum}
                  type="button"
                  onMouseEnter={() => setHoveredQ(q)}
                  onClick={() => {
                    onClose();
                    onSelectQuestion(q.qNum);
                  }}
                  className="flex-1 h-full flex flex-col justify-end items-center gap-1 min-w-[14px] focus:outline-none"
                >
                  <span
                    className={`w-full rounded-t transition-all ${getBarColorClass(
                      q.status
                    )}`}
                    style={{ height: `${pct}%` }}
                  />
                  <span className="text-[9px] font-mono text-zinc-500">
                    {q.qNum}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export function TimeAnalysisView({
  result,
  paper,
  onSelectQuestion,
  onOpenGraph,
}: {
  result: TestResult;
  paper: PaperMetadata;
  onSelectQuestion: (qNum: number) => void;
  onOpenGraph: () => void;
}) {
  const timeOnCorrect = result.questions
    .filter((q) => q.status === 'CORRECT' || q.status === 'BONUS')
    .reduce((s, q) => s + q.timeSpentMs, 0);
  const timeOnIncorrect = result.questions
    .filter((q) => q.status === 'INCORRECT')
    .reduce((s, q) => s + q.timeSpentMs, 0);
  const timeOnSkipped = result.questions
    .filter((q) => q.status === 'UNATTEMPTED')
    .reduce((s, q) => s + q.timeSpentMs, 0);

  const totalMeasuredMs = Math.max(1, timeOnCorrect + timeOnIncorrect + timeOnSkipped);
  const slowest = [...result.questions]
    .sort((a, b) => b.timeSpentMs - a.timeSpentMs)
    .slice(0, 8);

  const getSubjectName = (qNum: number) =>
    paper.subjects.find(
      (s) => qNum >= s.questionRange.start && qNum <= s.questionRange.end
    )?.name ?? 'GENERAL';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-white">Time Analysis</h2>
        <p className="text-xs text-zinc-500 mt-0.5">
          Track pacing across questions and spot time sinks on wrong or skipped attempts
        </p>
      </div>

      {/* Allocation Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-[#0D0F14] border border-emerald-500/20 p-5">
          <div className="text-xs text-zinc-400">Time on Correct Answers</div>
          <div className="text-2xl font-bold text-emerald-400 mt-1">
            {formatTimeShort(timeOnCorrect)}
          </div>
          <div className="text-xs text-zinc-500 mt-1">
            {Math.round((timeOnCorrect / totalMeasuredMs) * 100)}% of tracked time
          </div>
        </div>

        <div className="rounded-2xl bg-[#0D0F14] border border-rose-500/20 p-5">
          <div className="text-xs text-zinc-400">Time on Incorrect Answers</div>
          <div className="text-2xl font-bold text-rose-400 mt-1">
            {formatTimeShort(timeOnIncorrect)}
          </div>
          <div className="text-xs text-zinc-500 mt-1">
            {Math.round((timeOnIncorrect / totalMeasuredMs) * 100)}% of tracked time
          </div>
        </div>

        <div className="rounded-2xl bg-[#0D0F14] border border-zinc-800 p-5">
          <div className="text-xs text-zinc-400">Time on Skipped Questions</div>
          <div className="text-2xl font-bold text-zinc-200 mt-1">
            {formatTimeShort(timeOnSkipped)}
          </div>
          <div className="text-xs text-zinc-500 mt-1">
            {Math.round((timeOnSkipped / totalMeasuredMs) * 100)}% of tracked time
          </div>
        </div>
      </div>

      <TimePerQuestionCard
        questions={result.questions}
        onSelectQuestion={onSelectQuestion}
        onOpenGraph={onOpenGraph}
      />

      {/* Slowest Questions */}
      <div className="rounded-2xl bg-[#0D0F14] border border-zinc-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-zinc-800 text-xs font-bold uppercase tracking-wider text-zinc-400">
          Slowest Questions (Click to Inspect)
        </div>
        <div className="divide-y divide-zinc-800/70">
          {slowest.map((q) => (
            <button
              key={q.qNum}
              type="button"
              onClick={() => onSelectQuestion(q.qNum)}
              className="w-full px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-zinc-900/70 transition-colors"
            >
              <div className="flex items-center gap-3">
                <span className="w-9 h-8 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center font-mono text-xs font-bold text-zinc-200">
                  Q{q.qNum}
                </span>
                <div>
                  <div className="text-xs font-semibold text-zinc-200">
                    {getSubjectName(q.qNum)} · {q.status}
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    Marks: {q.marksAwarded > 0 ? `+${q.marksAwarded}` : q.marksAwarded}
                  </div>
                </div>
              </div>
              <span className="font-mono text-sm font-bold text-zinc-200">
                {formatTimeShort(q.timeSpentMs)} →
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
