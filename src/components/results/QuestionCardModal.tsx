// ============================================================
// Question Card Modal (Dark Theme + Live Toggles + Ctrl+C Copy)
// Generates shareable question cards matching MockForge Review
// ============================================================

import React, { useCallback, useEffect, useState } from 'react';
import { PaperMetadata, QuestionResult } from '../../types';
import { getQuestionSubjectAndSection, getTargetTimeMs } from '../../utils/testAnalytics';
import { formatOptionKeyDisplay, parseOptionKeyTokens } from '../../utils/markingEngine';
import {
  buildQuestionCardDeepLink,
  buildQuestionCardText,
  copyImageBlobToClipboard,
  copyTextToClipboard,
  downloadBlobFile,
  estimateQuestionDifficulty,
  formatShortDuration,
  QuestionCardOptions,
  renderQuestionCardPng,
  shouldHandleCardCopyShortcut,
} from '../../utils/shareCards';
import MathMarkdown from './MathMarkdown';
import { formatOfficialAnswer, formatUserResponse } from './QuestionReviewDrawer';

interface QuestionCardModalProps {
  qResult: QuestionResult;
  paper: PaperMetadata;
  imageUrl: string | null;
  solutionText?: string | null;
  initialNote?: string;
  onClose: () => void;
}

export default function QuestionCardModal({
  qResult,
  paper,
  imageUrl,
  solutionText,
  initialNote = '',
  onClose,
}: QuestionCardModalProps) {
  const [showAnswer, setShowAnswer] = useState(false);
  const [showMarkedStatus, setShowMarkedStatus] = useState(false);
  const [showSolution, setShowSolution] = useState(false);
  const [showDifficulty, setShowDifficulty] = useState(true);
  const [showSubject, setShowSubject] = useState(true);
  const [note, setNote] = useState(initialNote);
  const [busyAction, setBusyAction] = useState<'image' | 'download' | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  const { subjectName, section } = getQuestionSubjectAndSection(qResult.qNum, paper);
  const qType = section?.questionType ?? 'SINGLE_CORRECT';
  const difficulty = estimateQuestionDifficulty(qResult, getTargetTimeMs(paper), qType);

  const officialTokens = qType !== 'NUMERICAL' ? parseOptionKeyTokens(qResult.officialAnswer) : [];
  const userTokens =
    qResult.userResponse?.type === 'single'
      ? qResult.userResponse.value
        ? [qResult.userResponse.value]
        : []
      : qResult.userResponse?.type === 'multi'
      ? qResult.userResponse.values
      : [];

  const officialKeyLabel =
    qType !== 'NUMERICAL' && qResult.status !== 'BONUS'
      ? formatOptionKeyDisplay(qResult.officialAnswer)
      : formatOfficialAnswer(qResult.officialAnswer);

  const cardOptions: QuestionCardOptions = {
    qResult,
    paper,
    imageUrl,
    solutionText,
    note,
    showAnswer,
    showMarkedStatus,
    showSolution,
    showDifficulty,
    showSubject,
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
      const blob = await renderQuestionCardPng(cardOptions);
      await copyImageBlobToClipboard(blob);
      flashStatus('✓ Card image copied to clipboard (Ctrl+C)');
    } catch (err) {
      flashStatus(err instanceof Error ? err.message : 'Could not copy image to clipboard.');
    } finally {
      setBusyAction(null);
    }
  }, [busyAction, cardOptions, flashStatus]);

  const handleDownloadImage = useCallback(async () => {
    if (busyAction) return;
    setBusyAction('download');
    try {
      const blob = await renderQuestionCardPng(cardOptions);
      const safeTitle = paper.title.replace(/[^a-z0-9_-]+/gi, '_').slice(0, 40);
      downloadBlobFile(blob, `${safeTitle}_Q${qResult.qNum}_Card.png`);
      flashStatus('✓ Downloaded Question Card PNG');
    } catch (err) {
      flashStatus(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setBusyAction(null);
    }
  }, [busyAction, cardOptions, flashStatus, paper.title, qResult.qNum]);

  const handleCopyText = useCallback(async () => {
    await copyTextToClipboard(buildQuestionCardText(cardOptions));
    flashStatus('✓ Copied question text');
  }, [cardOptions, flashStatus]);

  const handleCopyLink = useCallback(async () => {
    const link = buildQuestionCardDeepLink(paper.id, qResult.qNum);
    await copyTextToClipboard(link);
    flashStatus('✓ Copied question link');
  }, [flashStatus, paper.id, qResult.qNum]);

  // Global modal keyboard shortcuts: Ctrl+C / Cmd+C -> copy card PNG; Esc -> close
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

  const diffBadgeCls =
    difficulty === 'EASY'
      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
      : difficulty === 'HARD'
      ? 'bg-rose-500/15 border-rose-500/35 text-rose-300'
      : 'bg-amber-500/15 border-amber-500/35 text-amber-300';

  const statusBadgeCls = {
    CORRECT: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    PARTIAL: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
    INCORRECT: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
    UNATTEMPTED: 'bg-zinc-800 text-zinc-300 border-zinc-700',
    BONUS: 'bg-purple-500/15 text-purple-300 border-purple-500/35',
  }[qResult.status];

  const toggles = [
    { label: 'Show Answer', active: showAnswer, onClick: () => setShowAnswer((v) => !v) },
    { label: 'Marked & Correct', active: showMarkedStatus, onClick: () => setShowMarkedStatus((v) => !v) },
    { label: 'Show Solution', active: showSolution, onClick: () => setShowSolution((v) => !v) },
    { label: 'Show Difficulty', active: showDifficulty, onClick: () => setShowDifficulty((v) => !v) },
    { label: 'Show Subject', active: showSubject, onClick: () => setShowSubject((v) => !v) },
  ];

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] bg-[#0B0E14] border border-zinc-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-zinc-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-zinc-800/90 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="text-sm font-bold text-white">Question Card</span>
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-900 border border-zinc-800 text-[10px] font-mono text-zinc-400">
              Press <strong className="text-zinc-200">Ctrl+C</strong> to copy card
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Question Card"
            className="w-8 h-8 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center text-sm"
          >
            ✕
          </button>
        </div>

        {/* Toggle Pills + Note Input */}
        <div className="px-5 pt-4 pb-3 space-y-3 border-b border-zinc-800/60">
          <div className="flex flex-wrap items-center gap-2">
            {toggles.map((t) => (
              <button
                key={t.label}
                type="button"
                onClick={t.onClick}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all ${
                  t.active
                    ? 'bg-blue-600 border-blue-500 text-white shadow-sm'
                    : 'bg-[#121620] border-zinc-800 text-zinc-300 hover:border-zinc-700 hover:text-white'
                }`}
              >
                {t.active ? `✓ ${t.label}` : t.label}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Write note (e.g. Good Solve)…"
            className="w-full rounded-xl bg-[#07090E] border border-zinc-800 focus:border-blue-500/60 px-3.5 py-2 text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none"
          />
        </div>

        {/* Live Card Preview Stage */}
        <div className="flex-1 overflow-y-auto px-5 py-4 bg-[#07090D]">
          <div className="rounded-2xl bg-gradient-to-b from-[#0C1324] via-[#090D16] to-[#07090E] border border-zinc-800/90 p-5 space-y-4 shadow-xl">
            {/* Brand + Title + Pills Header */}
            <div className="flex items-center justify-between gap-3 flex-wrap pb-3 border-b border-zinc-800/80">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-6 h-6 rounded-md bg-gradient-to-br from-[#6C63FF] to-[#2EC4B6] flex items-center justify-center text-[10px] font-black text-white flex-shrink-0">
                  MF
                </div>
                <span className="text-sm font-extrabold text-white">MockForge</span>
                <span className="text-zinc-600">|</span>
                <span className="text-xs font-semibold text-zinc-300 truncate max-w-[260px]">
                  {paper.title}
                </span>
                <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[11px] font-mono font-bold text-zinc-300">
                  Q{qResult.qNum}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {showMarkedStatus && (
                  <span className={`px-2.5 py-0.5 rounded-md border text-[10px] font-extrabold uppercase ${statusBadgeCls}`}>
                    {qResult.status} ({qResult.marksAwarded > 0 ? '+' : ''}
                    {qResult.marksAwarded}) · {formatShortDuration(qResult.timeSpentMs)}
                  </span>
                )}
                {showDifficulty && (
                  <span className={`px-2.5 py-0.5 rounded-md border text-[10px] font-extrabold uppercase tracking-wider ${diffBadgeCls}`}>
                    {difficulty}
                  </span>
                )}
              </div>
            </div>

            {/* Subject & Answer Bar */}
            {(showSubject || showAnswer) && (
              <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
                {showSubject ? (
                  <span className="font-extrabold uppercase tracking-wider text-sky-400">
                    {subjectName}
                  </span>
                ) : (
                  <span />
                )}
                {showAnswer && (
                  <div className="font-mono text-xs text-zinc-300">
                    Your Answer:{' '}
                    <strong className="text-white">{formatUserResponse(qResult.userResponse)}</strong>
                    <span className="mx-2 text-zinc-600">→</span>
                    Correct:{' '}
                    <strong className="text-emerald-400">{officialKeyLabel}</strong>
                  </div>
                )}
              </div>
            )}

            {/* Question Crop White Container */}
            <div className="rounded-xl bg-white p-3.5 border border-zinc-700/60">
              {imageUrl ? (
                <img
                  src={imageUrl}
                  alt={`Question ${qResult.qNum}`}
                  className="w-full max-h-[340px] object-contain mx-auto block"
                />
              ) : (
                <div className="py-10 text-center text-xs text-zinc-500">
                  Question {qResult.qNum} crop preview unavailable.
                </div>
              )}
            </div>

            {/* Options / Numerical Strip */}
            {qType !== 'NUMERICAL' ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {['A', 'B', 'C', 'D'].map((letter, idx) => {
                  const isOfficial = officialTokens.includes(letter);
                  const isPicked = userTokens.includes(letter);
                  const isWrong = isPicked && !isOfficial;

                  return (
                    <div
                      key={letter}
                      className={`rounded-xl border px-3 py-2 flex items-center gap-2.5 text-xs font-bold ${
                        showAnswer && isOfficial
                          ? 'bg-emerald-950/60 border-emerald-500/60 text-emerald-300'
                          : showAnswer && isWrong
                          ? 'bg-rose-950/60 border-rose-500/60 text-rose-300'
                          : 'bg-[#121622] border-zinc-800 text-zinc-300'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-md flex items-center justify-center font-mono text-[11px] ${
                          showAnswer && isOfficial
                            ? 'bg-emerald-500 text-slate-950'
                            : showAnswer && isWrong
                            ? 'bg-rose-500 text-white'
                            : 'bg-zinc-800 text-zinc-200'
                        }`}
                      >
                        {letter}
                      </span>
                      <span>{idx + 1}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl bg-[#121622] border border-zinc-800 px-3.5 py-2.5 text-xs font-mono text-zinc-300 flex items-center justify-between flex-wrap gap-2">
                <span>NUMERICAL QUESTION</span>
                {showAnswer && (
                  <span>
                    Entered: <strong className="text-white">{formatUserResponse(qResult.userResponse)}</strong>
                    {' · '}
                    Key: <strong className="text-emerald-400">{officialKeyLabel}</strong>
                  </span>
                )}
              </div>
            )}

            {/* Optional Solution Preview */}
            {showSolution && (
              <div className="rounded-xl bg-[#101524] border border-zinc-800 p-3.5 space-y-1.5">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-sky-400">
                  Solution Breakdown
                </div>
                {solutionText?.trim() ? (
                  <div className="text-xs text-zinc-200">
                    <MathMarkdown content={solutionText} />
                  </div>
                ) : (
                  <p className="text-xs text-zinc-500">
                    Generate an AI Solution in the Question Review drawer first to include it here.
                  </p>
                )}
              </div>
            )}

            {/* Optional Custom Note */}
            {note.trim() && (
              <div className="rounded-xl bg-[#141A29] border border-zinc-700/60 px-3.5 py-2 text-xs font-semibold text-amber-300">
                📝 {note.trim()}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-zinc-800/90 bg-[#0A0D13] flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-zinc-200 transition-colors"
            >
              🔗 Copy Link
            </button>
            <button
              type="button"
              onClick={handleCopyText}
              className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-zinc-200 transition-colors"
            >
              📄 Copy Text
            </button>
          </div>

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
              onClick={handleDownloadImage}
              className="px-4 py-2 rounded-xl bg-white hover:bg-zinc-200 text-slate-950 text-xs font-extrabold transition-colors disabled:opacity-50"
            >
              {busyAction === 'download' ? '⏳ Exporting…' : '⬇ Download Image'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
