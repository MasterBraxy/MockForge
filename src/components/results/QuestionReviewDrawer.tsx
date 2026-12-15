// ============================================================
// Question Review Slide-Over Drawer (Dark Analytics Theme)
// Displays Question Crop, Answer Comparison, Mistake Tags & Notes,
// Official Solution PDF shortcut, and Optional AI Conceptual Hint
// ============================================================

import React, { useState, useEffect, useRef } from 'react';
import {
  AnswerKeyValue,
  ExamVisitEvent,
  MistakeTag,
  PaperMetadata,
  QuestionNote,
  QuestionResult,
  UserResponse,
} from '../../types';
import { getQuestionImage } from '../../services/dbService';
import { formatGeminiError, generateConceptualHint } from '../../services/geminiService';
import { formatOptionKeyDisplay, parseOptionKeyTokens } from '../../utils/markingEngine';
import { getSpeedAccuracyTag, getTargetTimeMs } from '../../utils/testAnalytics';
import MathMarkdown from './MathMarkdown';
import QuestionCardModal from './QuestionCardModal';

const MISTAKE_TAGS: Array<{ id: MistakeTag; label: string }> = [
  { id: 'CONCEPT_GAP', label: 'Concept Gap' },
  { id: 'SILLY_MISTAKE', label: 'Silly Mistake' },
  { id: 'CALCULATION', label: 'Calculation' },
  { id: 'TIME_PRESSURE', label: 'Time Pressure' },
  { id: 'GUESSED', label: 'Guessed' },
  { id: 'IMPORTANT', label: 'Important' },
];

export function formatTimeShort(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  if (m === 0) return `${s}s`;
  return `${m}m ${s}s`;
}

export function formatOfficialAnswer(val: AnswerKeyValue): string {
  if (typeof val === 'string') return val;
  if ('min' in val && 'max' in val) return `${val.min} – ${val.max}`;
  if ('values' in val) {
    return val.values
      .map((v) => (typeof v === 'number' ? String(v) : `${v.min}–${v.max}`))
      .join(' OR ');
  }
  return String(val);
}

export function formatUserResponse(resp?: UserResponse): string {
  if (!resp) return '—';
  if (resp.type === 'multi') return resp.values.length > 0 ? resp.values.join(', ') : '—';
  return resp.value.trim() ? resp.value : '—';
}

function getQuestionSectionMeta(qNum: number, paper: PaperMetadata) {
  for (const sub of paper.subjects) {
    for (const sec of sub.sections) {
      if (qNum >= sec.questionRange.start && qNum <= sec.questionRange.end) {
        return { subject: sub.name, section: sec.sectionName, type: sec.questionType };
      }
    }
  }
  return { subject: 'PAPER', section: 'General', type: 'SINGLE_CORRECT' as const };
}

interface QuestionReviewDrawerProps {
  qResult: QuestionResult;
  paper: PaperMetadata;
  totalQuestions: number;
  hasSolutionPdf: boolean;
  geminiApiKey: string;
  defaultModel: string;
  fallbackModel?: string;
  noteRecord?: QuestionNote;
  visitEvents?: ExamVisitEvent[];
  onSaveNote: (note: QuestionNote) => void;
  onPrev: () => void;
  onNext: () => void;
  canPrev: boolean;
  canNext: boolean;
  onOpenSolutionPdf: (qNum: number) => void;
  onClose: () => void;
}

export default function QuestionReviewDrawer({
  qResult,
  paper,
  totalQuestions,
  hasSolutionPdf,
  geminiApiKey,
  defaultModel,
  fallbackModel,
  noteRecord,
  visitEvents = [],
  onSaveNote,
  onPrev,
  onNext,
  canPrev,
  canNext,
  onOpenSolutionPdf,
  onClose,
}: QuestionReviewDrawerProps) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageLoading, setImageLoading] = useState(true);
  const [invertImage, setInvertImage] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [hintLoading, setHintLoading] = useState(false);
  const [showQuestionCard, setShowQuestionCard] = useState(false);
  const [localNote, setLocalNote] = useState(noteRecord?.note ?? '');
  const journeyStripRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setLocalNote(noteRecord?.note ?? '');
  }, [noteRecord?.note, qResult.qNum]);

  useEffect(() => {
    setHint(null);
    setHintLoading(false);
  }, [qResult.qNum]);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    setImageLoading(true);
    setImageUrl(null);
    getQuestionImage(paper.id, qResult.qNum)
      .then((rec) => {
        if (!active) return;
        if (rec) {
          createdUrl = URL.createObjectURL(rec.blob);
          setImageUrl(createdUrl);
        }
        setImageLoading(false);
      })
      .catch(() => {
        if (active) setImageLoading(false);
      });
    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [paper.id, qResult.qNum]);

  // Keyboard navigation inside drawer (Esc / ArrowLeft / ArrowRight)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')
      ) {
        if (e.key === 'Escape') onClose();
        return;
      }
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && canPrev) onPrev();
      if (e.key === 'ArrowRight' && canNext) onNext();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, onPrev, onNext, canPrev, canNext]);

  const targetMs = getTargetTimeMs(paper);
  const speedTag = getSpeedAccuracyTag(qResult, targetMs);
  const chapterTag = paper.questionChapters?.[qResult.qNum];
  const speedBadgeCls =
    speedTag.tone === 'emerald'
      ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
      : speedTag.tone === 'sky'
      ? 'bg-sky-500/10 text-sky-300 border-sky-500/30'
      : speedTag.tone === 'amber'
      ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
      : speedTag.tone === 'rose'
      ? 'bg-rose-500/10 text-rose-300 border-rose-500/30'
      : 'bg-zinc-900 text-zinc-400 border-zinc-800';
  const meta = getQuestionSectionMeta(qResult.qNum, paper);
  const officialLetters =
    meta.type !== 'NUMERICAL' ? parseOptionKeyTokens(qResult.officialAnswer) : [];
  const officialKeyLabel =
    meta.type !== 'NUMERICAL' && qResult.status !== 'BONUS'
      ? formatOptionKeyDisplay(qResult.officialAnswer)
      : formatOfficialAnswer(qResult.officialAnswer);
  const userLetters =
    qResult.userResponse?.type === 'single'
      ? qResult.userResponse.value
        ? [qResult.userResponse.value]
        : []
      : qResult.userResponse?.type === 'multi'
      ? qResult.userResponse.values
      : [];

  const statusPill = {
    CORRECT: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    PARTIAL: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
    INCORRECT: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    UNATTEMPTED: 'bg-zinc-800 text-zinc-300 border-zinc-700',
    BONUS: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  }[qResult.status];

  const handleToggleBookmark = () => {
    onSaveNote({
      paperId: paper.id,
      qNum: qResult.qNum,
      bookmarked: !(noteRecord?.bookmarked ?? false),
      mistakeTag: noteRecord?.mistakeTag,
      note: localNote,
      updatedAt: Date.now(),
    });
  };

  const handleSelectTag = (tag: MistakeTag) => {
    const nextTag = noteRecord?.mistakeTag === tag ? undefined : tag;
    onSaveNote({
      paperId: paper.id,
      qNum: qResult.qNum,
      bookmarked: noteRecord?.bookmarked ?? false,
      mistakeTag: nextTag,
      note: localNote,
      updatedAt: Date.now(),
    });
  };

  const handleSaveTextNote = () => {
    onSaveNote({
      paperId: paper.id,
      qNum: qResult.qNum,
      bookmarked: noteRecord?.bookmarked ?? false,
      mistakeTag: noteRecord?.mistakeTag,
      note: localNote,
      updatedAt: Date.now(),
    });
  };

  const handleGenerateHint = async () => {
    if (hintLoading) return;
    const key = geminiApiKey.trim();
    if (!key) {
      setHint(
        'Offline First-Principles Review Checklist:\n' +
          '• Re-read the question stem for limiting conditions, units, and sign conventions.\n' +
          '• Check whether energy, momentum, charge, or mass conservation applies.\n' +
          '• For MCQ/Multi-correct, verify boundary cases ($x \\to 0$, $x \\to \\infty$, $\\theta = 0^\\circ / 90^\\circ$).\n' +
          '• Optional: Add a Gemini API key in Navbar Settings to generate full AI solutions.'
      );
      return;
    }

    setHintLoading(true);
    try {
      const rec = await getQuestionImage(paper.id, qResult.qNum);
      if (!rec) {
        setHint('Question image not found in local storage.');
        return;
      }
      const res = await generateConceptualHint(
        key,
        rec.blob,
        qResult.qNum,
        formatOfficialAnswer(qResult.officialAnswer),
        defaultModel,
        fallbackModel
      );
      setHint(res);
    } catch (err) {
      setHint(formatGeminiError(err));
    } finally {
      setHintLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex justify-end"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl h-full bg-[#0B0D12] border-l border-zinc-800 text-zinc-100 flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Drawer Header */}
        <div className="px-5 py-3.5 border-b border-zinc-800/90 flex items-center justify-between gap-3 flex-shrink-0">
          <div className="text-sm font-bold text-zinc-100">
            Question Review <span className="text-zinc-500 font-normal">·</span>{' '}
            <span className="text-zinc-400 font-medium">
              {qResult.qNum} of {totalQuestions}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowQuestionCard(true)}
              className="px-3 py-1.5 rounded-lg bg-[#151A26] hover:bg-[#1E2538] border border-zinc-700/80 text-xs font-semibold text-zinc-200 transition-colors flex items-center gap-1.5"
              title="Open shareable Question Card (supports Ctrl+C image copy)"
            >
              <svg className="w-3.5 h-3.5 text-zinc-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <path strokeLinecap="round" d="M8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98" />
              </svg>
              <span>Question Card</span>
            </button>

            <button
              type="button"
              onClick={handleToggleBookmark}
              className={`px-3 py-1 rounded-lg border text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                noteRecord?.bookmarked
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <span>{noteRecord?.bookmarked ? '★' : '☆'}</span>
              <span>{noteRecord?.bookmarked ? 'Bookmarked' : 'Bookmark'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center text-sm"
              aria-label="Close Question Review"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {/* Status Badges Row */}
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-1 rounded-md bg-zinc-900 border border-zinc-800 text-xs font-mono font-bold text-zinc-200">
                Q{qResult.qNum} / {totalQuestions}
              </span>
              <span
                className={`px-2.5 py-1 rounded-md border text-xs font-bold ${statusPill}`}
              >
                {qResult.status} ({qResult.marksAwarded > 0 ? '+' : ''}
                {qResult.marksAwarded})
              </span>
              <span className={`px-2.5 py-1 rounded-md border text-xs font-semibold ${speedBadgeCls}`}>
                {speedTag.label}
              </span>
              <span
                className="px-2.5 py-1 rounded-md bg-zinc-900 border border-zinc-800 text-xs font-mono"
                title="Time spent vs target time per question"
              >
                <span className="text-zinc-200 font-bold">
                  ⏱ {formatTimeShort(qResult.timeSpentMs)}
                </span>{' '}
                <span className="text-zinc-500">/</span>{' '}
                <span className="text-sky-400 font-semibold">
                  {formatTimeShort(targetMs)}
                </span>
              </span>
            </div>

            <button
              type="button"
              onClick={() => setInvertImage((v) => !v)}
              className="px-2.5 py-1 rounded-md bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-[11px] font-semibold text-zinc-400 hover:text-zinc-200"
            >
              {invertImage ? '☀ Original Crop' : '🌙 Invert Crop'}
            </button>
          </div>

          {/* Breadcrumb & Your Answer -> Correct Strip */}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold tracking-wide">
              <span className="text-sky-400 uppercase">{meta.subject}</span>
              <span className="text-zinc-600 mx-1.5">/</span>
              <span className="text-zinc-300">
                {chapterTag ? chapterTag : meta.section}
              </span>
              <span className="text-zinc-600 mx-1.5">/</span>
              <span className="text-zinc-500">
                {meta.type.replace(/_/g, ' ')}
              </span>
            </div>

            <div className="flex items-center gap-2.5 text-xs flex-wrap pt-1">
              <span className="text-zinc-500">Your Answer:</span>
              <span
                className={`px-2 py-0.5 rounded font-mono font-bold border ${
                  qResult.status === 'CORRECT' || qResult.status === 'BONUS'
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : qResult.status === 'INCORRECT'
                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                    : 'bg-zinc-900 border-zinc-700 text-zinc-300'
                }`}
              >
                {formatUserResponse(qResult.userResponse)}
              </span>
              <span className="text-zinc-600">→</span>
              <span className="text-zinc-500">Official Answer:</span>
              <span className="px-2 py-0.5 rounded font-mono font-bold bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">
                {officialKeyLabel}
              </span>
            </div>
          </div>

          {/* Sliced Question Image Card */}
          <div
            className={`rounded-xl border overflow-hidden p-3 ${
              invertImage
                ? 'bg-[#090B10] border-zinc-800'
                : 'bg-white border-zinc-700'
            }`}
          >
            {imageLoading ? (
              <div className="py-12 text-center text-zinc-500 text-sm">
                Loading sliced question image…
              </div>
            ) : imageUrl ? (
              <img
                src={imageUrl}
                alt={`Question ${qResult.qNum}`}
                className={`w-full h-auto mx-auto block ${
                  invertImage ? 'invert hue-rotate-180' : ''
                }`}
              />
            ) : (
              <div className="py-10 text-center text-zinc-500 text-sm">
                Question image not available in local DB.
              </div>
            )}
          </div>

          {/* 2x2 Option Comparison Grid matching Image 9 */}
          {meta.type !== 'NUMERICAL' ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {['A', 'B', 'C', 'D'].map((letter) => {
                const isOfficial = officialLetters.includes(letter);
                const isPicked = userLetters.includes(letter);
                const isWrongPick = isPicked && !isOfficial;

                return (
                  <div
                    key={letter}
                    className={`rounded-xl border px-3 py-2.5 flex items-center justify-between text-xs font-bold ${
                      isOfficial
                        ? 'bg-emerald-950/60 border-emerald-500/60 text-emerald-300'
                        : isWrongPick
                        ? 'bg-rose-950/60 border-rose-500/60 text-rose-300'
                        : 'bg-[#12151E] border-zinc-800 text-zinc-400'
                    }`}
                  >
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-1.5 min-w-[26px] h-6 rounded-md flex items-center justify-center font-mono text-[11px] ${
                            isOfficial
                              ? 'bg-emerald-500 text-slate-950'
                              : isWrongPick
                              ? 'bg-rose-500 text-white'
                              : 'bg-zinc-800 text-zinc-300'
                          }`}
                        >
                          {letter}
                          <span className="opacity-65 ml-0.5 text-[9px]">
                            /{letter.charCodeAt(0) - 64}
                          </span>
                        </span>
                        <span>
                          {isOfficial && isPicked
                            ? 'Your Pick ✓'
                            : isOfficial
                            ? 'Correct'
                            : isWrongPick
                            ? 'Your Pick ✕'
                            : 'Option'}
                        </span>
                      </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-[#12151E] border border-zinc-800 p-3">
                <div className="text-[11px] uppercase tracking-wider text-zinc-500 font-bold">
                  Your Entered Value
                </div>
                <div className="mt-1 font-mono text-base font-bold text-zinc-100">
                  {formatUserResponse(qResult.userResponse)}
                </div>
              </div>
              <div className="rounded-xl bg-emerald-950/25 border border-emerald-500/35 p-3">
                <div className="text-[11px] uppercase tracking-wider text-emerald-400/80 font-bold">
                  Official Key Value
                </div>
                <div className="mt-1 font-mono text-base font-bold text-emerald-300">
                  {formatOfficialAnswer(qResult.officialAnswer)}
                </div>
              </div>
            </div>
          )}

          {/* Evaluation Explanation */}
          <div className="rounded-xl bg-[#11141C] border border-zinc-800/90 px-4 py-3 text-xs text-zinc-300 leading-relaxed">
            <span className="font-bold text-zinc-400 uppercase tracking-wider mr-2 text-[10px]">
              Evaluation:
            </span>
            {qResult.reason}
          </div>

          {/* Mistake Tag & Study Notes Card (Saved Offline in IndexedDB) */}
          <div className="rounded-xl bg-[#10131B] border border-zinc-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Mistake Classification &amp; Personal Notes
              </span>
              {noteRecord?.updatedAt && (
                <span className="text-[10px] text-emerald-400 font-medium">
                  ✓ Saved locally
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {MISTAKE_TAGS.map((t) => {
                const active = noteRecord?.mistakeTag === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleSelectTag(t.id)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                      active
                        ? 'bg-brand-purple/25 border-brand-purple text-white'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            <div className="space-y-2">
              <textarea
                rows={2}
                value={localNote}
                onChange={(e) => setLocalNote(e.target.value)}
                onBlur={handleSaveTextNote}
                placeholder="Write a quick takeaway, formula reminder, or why you missed this…"
                className="w-full rounded-xl bg-zinc-950/90 border border-zinc-800 focus:border-zinc-600 px-3 py-2 text-xs text-zinc-200 placeholder-zinc-600 focus:outline-none resize-none"
              />
              {localNote !== (noteRecord?.note ?? '') && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleSaveTextNote}
                    className="px-3 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white"
                  >
                    Save Note
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Solution / Hint Box */}
          {hint && (
            <div className="rounded-xl bg-[#10131C] border border-zinc-800 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-zinc-200">
                <span>📖 Solution &amp; Conceptual Breakdown</span>
                <button
                  type="button"
                  onClick={handleGenerateHint}
                  disabled={hintLoading}
                  className="text-[11px] text-zinc-400 hover:text-white"
                >
                  ↻ Refresh
                </button>
              </div>
              <MathMarkdown content={hint} />
            </div>
          )}

          {/* Question Visit Timeline matching Image 6 */}
          <div className="rounded-xl bg-[#10131C] border border-zinc-800 p-4 space-y-3">
            <div className="text-xs font-bold text-zinc-200">
              Question Journey
            </div>
            {visitEvents.length === 0 ? (
              <div className="text-[11px] text-zinc-500">
                Visit-by-visit timestamps are recorded on exams taken/resumed after this update.
              </div>
            ) : (
              <>
                <div
                  ref={journeyStripRef}
                  className="flex items-start gap-3 overflow-x-auto pb-2"
                >
                  {visitEvents.map((ev, idx) => {
                    const timeStr = new Date(ev.enteredAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    });
                    const nodes: Array<{
                      icon: string;
                      tone: string;
                      title: string;
                      sub?: string;
                    }> = [
                      {
                        icon: '👁',
                        tone: 'bg-zinc-900 border-zinc-700 text-zinc-300',
                        title: idx === 0 ? 'Opened the Qs' : 'Reopened the Qs',
                        sub: `${timeStr} · Spent ${formatTimeShort(ev.durationMs)}`,
                      },
                    ];

                    if (ev.answerSnapshot) {
                      nodes.push({
                        icon: '✓',
                        tone: 'bg-blue-600 border-blue-400 text-white',
                        title: `Submitted ${ev.answerSnapshot}`,
                        sub: timeStr,
                      });
                    } else if (ev.wasMarkedForReview) {
                      nodes.push({
                        icon: '⚑',
                        tone: 'bg-amber-600 border-amber-400 text-white',
                        title: 'Marked for Review',
                        sub: timeStr,
                      });
                    }

                    return nodes.map((node, nIdx) => (
                      <React.Fragment key={`${idx}-${nIdx}`}>
                        <div className="flex flex-col items-center text-center min-w-[96px] flex-shrink-0 space-y-1.5">
                          <span
                            className={`w-9 h-9 rounded-full border flex items-center justify-center text-xs ${node.tone}`}
                          >
                            {node.icon}
                          </span>
                          <div className="text-[11px] font-semibold text-zinc-200 leading-tight">
                            {node.title}
                          </div>
                          {node.sub && (
                            <div className="text-[10px] text-zinc-500 leading-tight">
                              {node.sub}
                            </div>
                          )}
                        </div>
                        {!(idx === visitEvents.length - 1 && nIdx === nodes.length - 1) && (
                          <span className="text-zinc-600 pt-2.5 text-xs flex-shrink-0">
                            ›
                          </span>
                        )}
                      </React.Fragment>
                    ));
                  })}
                </div>

                <div className="flex items-center justify-between text-[11px] pt-1 border-t border-zinc-800/70">
                  <button
                    type="button"
                    onClick={() =>
                      journeyStripRef.current?.scrollBy({ left: -200, behavior: 'smooth' })
                    }
                    className="px-2.5 py-1 rounded bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white"
                  >
                    ‹ Scroll Left
                  </button>
                  <span className="text-zinc-500 hidden sm:inline">
                    Horizontal timeline
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      journeyStripRef.current?.scrollBy({ left: 200, behavior: 'smooth' })
                    }
                    className="px-2.5 py-1 rounded bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white"
                  >
                    Scroll Right ›
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Sticky Bottom Drawer Action Strip matching Images 9 & 10 */}
        <div className="px-5 py-3 border-t border-zinc-800 bg-[#0B0D12] flex items-center justify-between gap-2 flex-wrap flex-shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            {hasSolutionPdf && (
              <button
                type="button"
                onClick={() => onOpenSolutionPdf(qResult.qNum)}
                className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-semibold text-zinc-200 transition-colors"
              >
                📖 Official Solution PDF
              </button>
            )}
            <button
              type="button"
              onClick={handleGenerateHint}
              disabled={hintLoading}
              className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-zinc-200 transition-colors disabled:opacity-50"
            >
              {hintLoading
                ? '⏳ Generating…'
                : geminiApiKey.trim()
                ? '✨ AI Solution'
                : '🧠 First-Principles Checklist'}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!canPrev}
              onClick={onPrev}
              className="px-3.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-bold text-zinc-200 disabled:opacity-35 transition-colors"
            >
              ‹ Prev
            </button>
            <button
              type="button"
              disabled={!canNext}
              onClick={onNext}
              className="px-4 py-1.5 rounded-lg bg-white hover:bg-zinc-200 text-zinc-950 text-xs font-extrabold disabled:opacity-35 transition-colors"
            >
              Next ›
            </button>
          </div>
        </div>
      </div>

      {showQuestionCard && (
        <QuestionCardModal
          qResult={qResult}
          paper={paper}
          imageUrl={imageUrl}
          solutionText={hint}
          initialNote={localNote}
          onClose={() => setShowQuestionCard(false)}
        />
      )}
    </div>
  );
}
