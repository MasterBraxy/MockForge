// ============================================================
// Score Potential View (Matches Dark Score Potential Analytics)
// Projects recoverable marks by reducing negative/incorrect answers
// ============================================================

import React, { useState, useMemo } from 'react';
import { PaperMetadata, TestResult } from '../../types';
import { computeScorePotential } from '../../utils/testAnalytics';

function titleCase(str: string): string {
  return str.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function ScorePotentialView({
  result,
  paper,
  onSelectQuestion,
}: {
  result: TestResult;
  paper: PaperMetadata;
  onSelectQuestion: (qNum: number) => void;
}) {
  const [scope, setScope] = useState<string>('ALL');

  const potential = useMemo(
    () => computeScorePotential(result, paper, scope),
    [result, paper, scope]
  );

  const bars = [
    {
      label: 'Actual score',
      score: potential.actualScore,
      gain: 0,
      isActual: true,
    },
    {
      label: '50% less error',
      score: potential.score50,
      gain: potential.gain50,
      isActual: false,
    },
    {
      label: '75% less error',
      score: potential.score75,
      gain: potential.gain75,
      isActual: false,
    },
    {
      label: '100% less error',
      score: potential.score100,
      gain: potential.gain100,
      isActual: false,
    },
  ];

  const maxChartY = Math.max(1, potential.maxScore);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-white">Score Potential</h2>
        <p className="text-xs text-zinc-500 mt-0.5">
          Estimate your score upside by converting incorrect answers &amp; eliminating negative marks
        </p>
      </div>

      <div className="rounded-2xl bg-[#0D0F14] border border-zinc-800/90 p-5 sm:p-6 space-y-6">
        {/* Scope Tabs */}
        <div className="flex flex-wrap gap-2">
          {['ALL', ...paper.subjects.map((s) => s.name)].map((sc) => {
            const active = scope === sc;
            return (
              <button
                key={sc}
                type="button"
                onClick={() => setScope(sc)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                  active
                    ? 'bg-white text-zinc-950 border-white'
                    : 'bg-zinc-900/90 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                }`}
              >
                {sc === 'ALL' ? '◎ Overall' : titleCase(sc)}
              </button>
            );
          })}
        </div>

        {/* Legend */}
        <div className="flex items-center gap-5 text-xs text-zinc-400">
          <span className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
            Actual Score
          </span>
          <span className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-indigo-300" />
            Improved score by error reduction
          </span>
        </div>

        {/* 4-Bar Vertical Potential Chart */}
        <div className="relative pt-6 pb-2">
          <div className="grid grid-cols-4 gap-4 sm:gap-8 items-end h-64 border-b border-zinc-800/80 pb-3 px-2 sm:px-8">
            {bars.map((bar) => {
              const heightPct =
                bar.score <= 0
                  ? 4
                  : Math.max(8, Math.min(100, Math.round((bar.score / maxChartY) * 100)));

              return (
                <div
                  key={bar.label}
                  className="h-full flex flex-col items-center justify-end gap-2"
                >
                  <div className="text-center">
                    <span className="text-sm sm:text-base font-extrabold text-white">
                      {bar.score}
                    </span>
                    <span className="text-[11px] text-zinc-500 font-medium">
                      /{potential.maxScore}
                    </span>
                  </div>

                  {/* Bar Column */}
                  <div className="w-full max-w-[84px] h-44 rounded-xl bg-zinc-900/60 border border-zinc-800/70 flex items-end overflow-hidden p-0.5">
                    <div
                      className={`w-full rounded-lg transition-all duration-500 ${
                        bar.isActual
                          ? 'bg-gradient-to-t from-indigo-700 via-indigo-500 to-indigo-400 shadow-[0_0_24px_rgba(99,102,241,0.35)]'
                          : 'bg-gradient-to-t from-indigo-700 via-indigo-400 to-zinc-100 shadow-[0_0_24px_rgba(165,180,252,0.3)]'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* X-Axis Labels & Gains */}
          <div className="grid grid-cols-4 gap-4 sm:gap-8 px-2 sm:px-8 pt-3 text-center">
            {bars.map((bar) => (
              <div key={bar.label} className="space-y-0.5">
                <div className="text-[11px] sm:text-xs font-medium text-zinc-400">
                  {bar.label}
                </div>
                {bar.gain > 0 && (
                  <div className="text-[11px] font-bold text-emerald-400">
                    +{bar.gain} pts
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Incorrect Questions List */}
        <div className="pt-2 border-t border-zinc-800/80 space-y-3">
          <div className="text-xs font-bold text-zinc-300">
            {potential.incorrectItems.length} Incorrect Questions in{' '}
            {titleCase(potential.scopeLabel)}
          </div>

          {potential.incorrectItems.length === 0 ? (
            <div className="text-xs text-emerald-400">
              No incorrect answers in this scope — zero negative marks deducted!
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {potential.incorrectItems.map((item) => (
                <button
                  key={item.qNum}
                  type="button"
                  onClick={() => onSelectQuestion(item.qNum)}
                  className="px-3 py-1.5 rounded-lg bg-[#13161E] hover:bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-xs flex items-center gap-2 transition-colors"
                >
                  <span className="font-bold text-white font-mono">Q{item.qNum}</span>
                  <span className="text-zinc-400">{titleCase(item.subjectName)}</span>
                  <span className="font-mono font-bold text-rose-400">
                    {item.marksAwarded}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
