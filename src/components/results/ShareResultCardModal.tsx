// ============================================================
// Share Result Card Modal (Dark Analytics Theme + Ctrl+C Copy)
// Interactive toggles + live card preview + 2x Retina PNG export
// ============================================================

import React, { useCallback, useEffect, useState } from 'react';
import { PaperMetadata, TestResult } from '../../types';
import {
  buildResultCardText,
  computeResultCardMetrics,
  copyImageBlobToClipboard,
  copyTextToClipboard,
  downloadBlobFile,
  formatShortDuration,
  renderResultCardPng,
  ResultCardOptions,
  ResultCardToggles,
  shouldHandleCardCopyShortcut,
} from '../../utils/shareCards';

interface ShareResultCardModalProps {
  result: TestResult;
  paper: PaperMetadata;
  onClose: () => void;
}

function titleCase(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

export default function ShareResultCardModal({
  result,
  paper,
  onClose,
}: ShareResultCardModalProps) {
  const [toggles, setToggles] = useState<ResultCardToggles>({
    showTitle: true,
    showGauge: true,
    showKpis: true,
    showSubjects: true,
    showPace: true,
    showQuestionMap: false,
  });
  const [caption, setCaption] = useState('');
  const [busyAction, setBusyAction] = useState<'image' | 'download' | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  const metrics = computeResultCardMetrics(result, paper);
  const totalQ = Math.max(1, paper.totalQuestions || result.questions.length);

  const cardOptions: ResultCardOptions = {
    result,
    paper,
    caption,
    toggles,
  };

  const flashStatus = useCallback((msg: string) => {
    setStatusFeedback(msg);
    setTimeout(() => {
      setStatusFeedback((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  const handleCopyImage = useCallback(async () => {
    if (busyAction) return;
    setBusyAction('image');
    try {
      const blob = await renderResultCardPng(cardOptions);
      await copyImageBlobToClipboard(blob);
      flashStatus('✓ Result card copied to clipboard (Ctrl+C)');
    } catch (err) {
      flashStatus(err instanceof Error ? err.message : 'Could not copy image to clipboard.');
    } finally {
      setBusyAction(null);
    }
  }, [busyAction, cardOptions, flashStatus]);

  const handleDownloadPng = useCallback(async () => {
    if (busyAction) return;
    setBusyAction('download');
    try {
      const blob = await renderResultCardPng(cardOptions);
      const safeTitle = paper.title.replace(/[^a-z0-9_-]+/gi, '_').slice(0, 40);
      downloadBlobFile(blob, `${safeTitle}_Result_Card.png`);
      flashStatus('✓ Downloaded Result Card PNG');
    } catch (err) {
      flashStatus(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setBusyAction(null);
    }
  }, [busyAction, cardOptions, flashStatus, paper.title]);

  const handleCopyText = useCallback(async () => {
    await copyTextToClipboard(buildResultCardText(cardOptions));
    flashStatus('✓ Copied result summary text');
  }, [cardOptions, flashStatus]);

  // Modal shortcuts: Ctrl+C / Cmd+C copies Result Card PNG; Esc closes
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        shouldHandleCardCopyShortcut({
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          altKey: e.altKey,
          shiftKey: e.shiftKey,
          key: e.key,
          targetTagName: target?.tagName,
          isContentEditable: target?.isContentEditable,
          selectedText: window.getSelection()?.toString(),
        })
      ) {
        e.preventDefault();
        e.stopPropagation();
        void handleCopyImage();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [handleCopyImage, onClose]);

  const toggleItems: Array<{ key: keyof ResultCardToggles; label: string }> = [
    { key: 'showTitle', label: 'Test Title' },
    { key: 'showGauge', label: 'Score Gauge' },
    { key: 'showKpis', label: 'KPI Cards' },
    { key: 'showSubjects', label: 'Subject Breakdown' },
    { key: 'showPace', label: 'Time Wasted & Pace' },
    { key: 'showQuestionMap', label: 'Question Map' },
  ];

  // SVG Gauge math matching Result Card arc look
  const radius = 56;
  const cx = 80;
  const cy = 74;
  const startAngle = 142;
  const sweep = 256;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const polar = (deg: number) => ({
    x: cx + radius * Math.cos(toRad(deg)),
    y: cy + radius * Math.sin(toRad(deg)),
  });
  const arcPath = (from: number, to: number) => {
    const p0 = polar(from);
    const p1 = polar(to);
    const largeArc = to - from > 180 ? 1 : 0;
    return `M ${p0.x.toFixed(2)} ${p0.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
  };
  const pct = result.maxScore > 0 ? Math.max(0.02, Math.min(1, result.totalScore / result.maxScore)) : 0;
  const progressEnd = startAngle + sweep * pct;

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] bg-[#0B0E14] border border-zinc-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-zinc-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-zinc-800/90 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <svg className="w-4 h-4 text-sky-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <circle cx="18" cy="5" r="3" />
              <circle cx="6" cy="12" r="3" />
              <circle cx="18" cy="19" r="3" />
              <path strokeLinecap="round" d="M8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98" />
            </svg>
            <span className="text-sm font-bold text-white">Share Result Card</span>
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-900 border border-zinc-800 text-[10px] font-mono text-zinc-400">
              Press <strong className="text-zinc-200">Ctrl+C</strong> to copy card
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Share Result Card"
            className="w-8 h-8 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center text-sm"
          >
            ✕
          </button>
        </div>

        {/* Toggle Pills + Caption Input */}
        <div className="px-5 pt-4 pb-3 space-y-3 border-b border-zinc-800/60">
          <div className="flex flex-wrap items-center gap-2">
            {toggleItems.map((item) => {
              const active = toggles[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() =>
                    setToggles((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                  }
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all ${
                    active
                      ? 'bg-sky-900/50 border-sky-500/60 text-sky-200'
                      : 'bg-[#121620] border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700'
                  }`}
                >
                  {active ? `✓ ${item.label}` : item.label}
                </button>
              );
            })}
          </div>

          <input
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Optional caption or note (e.g. Target 200+ next mock)…"
            className="w-full rounded-xl bg-[#07090E] border border-zinc-800 focus:border-sky-500/60 px-3.5 py-2 text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none"
          />
        </div>

        {/* Result Card Preview Canvas */}
        <div className="flex-1 overflow-y-auto px-5 py-4 bg-[#07090D]">
          <div className="rounded-2xl bg-gradient-to-b from-[#0B1222] via-[#080B13] to-[#06080D] border border-zinc-800/90 p-5 sm:p-6 space-y-5 shadow-xl">
            {/* Title + Branding Header */}
            {(toggles.showTitle || caption.trim()) && (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  {toggles.showTitle ? (
                    <div>
                      <h3 className="text-lg font-extrabold text-white leading-tight">
                        {paper.title}
                      </h3>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        {totalQ} Questions · {result.maxScore} Marks · {paper.examType.replace('_', ' ')}
                      </p>
                    </div>
                  ) : (
                    <div />
                  )}

                  <div className="flex items-center gap-2 ml-auto">
                    <div className="w-6 h-6 rounded-md bg-gradient-to-br from-[#6C63FF] to-[#2EC4B6] flex items-center justify-center text-[10px] font-black text-white">
                      MF
                    </div>
                    <span className="text-sm font-extrabold text-white">MockForge</span>
                  </div>
                </div>

                {caption.trim() && (
                  <div className="rounded-lg bg-[#11192D] border border-[#263452] px-3 py-1.5 text-xs font-semibold text-sky-300">
                    {caption.trim()}
                  </div>
                )}
              </div>
            )}

            {/* Score Gauge + Inline Subject Chips */}
            {toggles.showGauge && (
              <div className="flex flex-col items-center gap-3">
                <div className="w-full max-w-[270px] rounded-2xl bg-gradient-to-b from-[#0E2044] to-[#090D18] border border-[#1E2D4A] py-3 px-4 flex flex-col items-center">
                  <svg viewBox="0 0 160 116" className="w-44 h-32 overflow-visible">
                    <defs>
                      <linearGradient id="shareArcGrad" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#10B981" />
                        <stop offset="55%" stopColor="#2EC4B6" />
                        <stop offset="100%" stopColor="#38BDF8" />
                      </linearGradient>
                    </defs>
                    <path
                      d={arcPath(startAngle, startAngle + sweep)}
                      fill="none"
                      stroke="#1E293B"
                      strokeWidth="9"
                      strokeLinecap="round"
                    />
                    <path
                      d={arcPath(startAngle, progressEnd)}
                      fill="none"
                      stroke="url(#shareArcGrad)"
                      strokeWidth="9"
                      strokeLinecap="round"
                    />
                    <text x={cx} y={cy - 2} textAnchor="middle" fill="#FFFFFF" className="font-black" fontSize="28">
                      {result.totalScore}
                      <tspan fontSize="11" fill="#94A3B8" fontWeight="700">
                        /{result.maxScore}
                      </tspan>
                    </text>
                    <text x={cx} y={cy + 20} textAnchor="middle" fill="#CBD5E1" fontSize="8.5" fontWeight="700">
                      {metrics.accuracyPct}% ACCURACY
                    </text>
                  </svg>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2">
                  {metrics.subjects.map((sub) => (
                    <div
                      key={sub.name}
                      className="px-3 py-1 rounded-lg bg-[#0E121D] border border-zinc-800 text-[11px] font-semibold text-zinc-200 flex items-center gap-1.5"
                    >
                      <span
                        className="w-2 h-2 rounded-full flex-shrink-0"
                        style={{ backgroundColor: sub.accentColor }}
                      />
                      <span>{titleCase(sub.name)}</span>
                      <strong className="text-white">
                        {sub.score}/{sub.maxScore}
                      </strong>
                      <span className="text-zinc-500">({sub.accuracyPct}%)</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* KPI Cards */}
            {toggles.showKpis && (
              <div className={`grid grid-cols-2 ${result.partial > 0 ? 'sm:grid-cols-5' : 'sm:grid-cols-4'} gap-3`}>
                <div className="rounded-xl bg-gradient-to-br from-emerald-950/60 via-[#0C0F14] to-[#0B0D12] border border-emerald-500/20 p-4 space-y-1.5">
                  <div className="text-xs font-medium text-zinc-400">Correct</div>
                  <div className="text-2xl font-black text-white">{result.correct}</div>
                  <div className="text-[11px] text-zinc-400">(+{metrics.positiveMarksEarned} marks)</div>
                </div>
                {result.partial > 0 && (
                  <div className="rounded-xl bg-gradient-to-br from-sky-950/60 via-[#0C0F14] to-[#0B0D12] border border-sky-500/20 p-4 space-y-1.5">
                    <div className="text-xs font-medium text-zinc-400">Partial</div>
                    <div className="text-2xl font-black text-white">{result.partial}</div>
                    <div className="text-[11px] text-zinc-400">(Partial credit)</div>
                  </div>
                )}
                <div className="rounded-xl bg-gradient-to-br from-rose-950/60 via-[#0C0F14] to-[#0B0D12] border border-rose-500/20 p-4 space-y-1.5">
                  <div className="text-xs font-medium text-zinc-400">Incorrect</div>
                  <div className="text-2xl font-black text-white">{result.incorrect}</div>
                  <div className="text-[11px] text-zinc-400">(-{metrics.negativeMarksLost} marks)</div>
                </div>
                <div className="rounded-xl bg-[#111520] border border-zinc-800 p-4 space-y-1.5">
                  <div className="text-xs font-medium text-zinc-400">Unattempted</div>
                  <div className="text-2xl font-black text-white">{result.unattempted}</div>
                  <div className="text-[11px] text-zinc-400">({metrics.unattemptedPct}% of paper)</div>
                </div>
                <div className="rounded-xl bg-[#111520] border border-zinc-800 p-4 space-y-1.5">
                  <div className="text-xs font-medium text-zinc-400">Total Time</div>
                  <div className="text-2xl font-black text-white">{formatShortDuration(result.totalTimeMs)}</div>
                  <div className="text-[11px] text-zinc-400">({metrics.avgSecPerQ}s / Q)</div>
                </div>
              </div>
            )}

            {/* Subject Breakdown Cards */}
            {toggles.showSubjects && metrics.subjects.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {metrics.subjects.map((sub) => (
                  <div
                    key={sub.name}
                    className="rounded-xl bg-[#0D1019] border border-zinc-800 p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span style={{ color: sub.accentColor }}>{titleCase(sub.name)}</span>
                      <span className="text-white font-extrabold">
                        {sub.score}/{sub.maxScore}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-zinc-900 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(4, sub.pctOfMax)}%`,
                          background: `linear-gradient(90deg, #10B981, ${sub.accentColor})`,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-zinc-400">
                      <span>{sub.accuracyPct}% acc</span>
                      <span>{sub.avgSecPerQ}s/Q</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="flex items-center gap-2">
                        <span className="text-emerald-400 font-bold">{sub.correct}C</span>
                        <span className="text-rose-400 font-bold">{sub.incorrect}W</span>
                        <span className="text-zinc-400">{sub.unattempted}S</span>
                      </span>
                      <span className="text-zinc-400">{formatShortDuration(sub.timeSpentMs)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Time Wasted & Pace Cards */}
            {toggles.showPace && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl bg-[#0C1423] border border-[#1E2D4A] p-4 space-y-1">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                    Attempt Pace
                  </div>
                  <div className="text-xl font-black text-white">{metrics.avgSecPerQ}s/Q</div>
                  <div className="text-[11px] text-zinc-400">
                    Target: {formatShortDuration(metrics.targetSecPerQ * 1000)}/Q
                  </div>
                </div>
                <div className="rounded-xl bg-[#1D0F17] border border-[#4C1D2D] p-4 space-y-1">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-rose-300">
                    Time on Wrong Answers
                  </div>
                  <div className="text-xl font-black text-rose-400">
                    {formatShortDuration(metrics.timeOnWrongMs)}
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    {metrics.wrongTimeSharePct}% of exam · {result.incorrect} wrong
                  </div>
                </div>
                <div className="rounded-xl bg-[#1B160D] border border-[#453415] p-4 space-y-1">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-200">
                    Time on Skipped
                  </div>
                  <div className="text-xl font-black text-amber-400">
                    {formatShortDuration(metrics.timeOnSkippedMs)}
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    {result.unattempted} unattempted Qs
                  </div>
                </div>
              </div>
            )}

            {/* Optional Question Map */}
            {toggles.showQuestionMap && (
              <div className="rounded-xl bg-[#0C0F18] border border-zinc-800 p-4 space-y-2.5">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400">
                  Question Map
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {result.questions.map((q) => {
                    const cls =
                      q.status === 'CORRECT' || q.status === 'BONUS'
                        ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-300'
                        : q.status === 'PARTIAL'
                        ? 'bg-sky-950/80 border-sky-500/40 text-sky-300'
                        : q.status === 'INCORRECT'
                        ? 'bg-rose-950/80 border-rose-500/40 text-rose-300'
                        : 'bg-[#161A25] border-zinc-800 text-zinc-400';
                    return (
                      <span
                        key={q.qNum}
                        className={`w-7 h-6 rounded border text-[10px] font-mono font-bold flex items-center justify-center ${cls}`}
                      >
                        {q.qNum}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-zinc-800/90 bg-[#0A0D13] flex items-center justify-between flex-wrap gap-2">
          <button
            type="button"
            onClick={handleCopyText}
            className="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-zinc-200 transition-colors"
          >
            📄 Copy Text
          </button>

          <div className="flex items-center gap-2 ml-auto">
            {statusFeedback && (
              <span className="text-xs font-semibold text-emerald-400 mr-1">
                {statusFeedback}
              </span>
            )}
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleCopyImage}
              title="Shortcut: Ctrl + C"
              className="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-semibold text-zinc-100 transition-colors flex items-center gap-2 disabled:opacity-50"
            >
              <span>{busyAction === 'image' ? '⏳ Copying…' : '⧉ Copy Image'}</span>
              <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 border border-zinc-700 text-[10px] font-mono text-zinc-300">
                Ctrl+C
              </kbd>
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleDownloadPng}
              className="px-4 py-2 rounded-xl bg-white hover:bg-zinc-200 text-slate-950 text-xs font-extrabold transition-colors disabled:opacity-50"
            >
              {busyAction === 'download' ? '⏳ Exporting…' : '⬇ Download PNG'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
