// ============================================================
// Chapter & Section Reports View (Matches Images 1 & 6)
// Groups per Subject by Tagged Chapters (or Paper Sections offline)
// Supports optional 1-click AI Chapter Tagging & Manual Chapter Editor
// ============================================================

import React, { useState, useMemo } from 'react';
import { PaperMetadata, QuestionResult, TestResult } from '../../types';
import { getPaperPdf, savePaper } from '../../services/dbService';
import { autoTagChaptersWithAi, formatGeminiError } from '../../services/geminiService';
import { getQuestionSubjectAndSection } from '../../utils/testAnalytics';
import { formatTimeShort } from './QuestionReviewDrawer';

function titleCase(str: string): string {
  return str.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

interface ChapterGroup {
  key: string;
  subjectName: string;
  chapterName: string;
  questions: QuestionResult[];
  correct: number;
  incorrect: number;
  skipped: number;
  accuracyPct: number | null;
  totalTimeMs: number;
  paceMs: number;
}

export default function ChapterReportsView({
  result,
  paper,
  geminiApiKey,
  defaultModel,
  fallbackModel,
  onPaperUpdated,
  onSelectQuestion,
}: {
  result: TestResult;
  paper: PaperMetadata;
  geminiApiKey: string;
  defaultModel: string;
  fallbackModel?: string;
  onPaperUpdated: (updated: PaperMetadata) => void;
  onSelectQuestion: (qNum: number) => void;
}) {
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [editingMap, setEditingMap] = useState<Record<number, string>>(
    paper.questionChapters ?? {}
  );
  const [aiTagging, setAiTagging] = useState(false);
  const [tagStatus, setTagStatus] = useState<string | null>(null);

  const hasCustomChapters = Boolean(
    paper.questionChapters && Object.keys(paper.questionChapters).length > 0
  );

  // Build grouped rows by Subject -> (Custom Chapter if assigned, otherwise Paper Section)
  const groupedBySubject = useMemo(() => {
    const out: Array<{ subjectName: string; rows: ChapterGroup[] }> = [];

    for (const sub of paper.subjects) {
      const subQs = result.questions.filter(
        (q) =>
          q.qNum >= sub.questionRange.start && q.qNum <= sub.questionRange.end
      );

      const map = new Map<string, QuestionResult[]>();
      for (const qr of subQs) {
        const customChap = paper.questionChapters?.[qr.qNum]?.trim();
        const secMeta = getQuestionSubjectAndSection(qr.qNum, paper);
        const chapLabel =
          customChap ||
          (secMeta.section
            ? `${secMeta.section.sectionName} (${secMeta.section.questionType.replace(/_/g, ' ')})`
            : 'General');
        const list = map.get(chapLabel) ?? [];
        list.push(qr);
        map.set(chapLabel, list);
      }

      const rows: ChapterGroup[] = Array.from(map.entries()).map(
        ([chapterName, qs]) => {
          const correct = qs.filter(
            (q) => q.status === 'CORRECT' || q.status === 'BONUS' || q.status === 'PARTIAL'
          ).length;
          const incorrect = qs.filter((q) => q.status === 'INCORRECT').length;
          const skipped = qs.filter((q) => q.status === 'UNATTEMPTED').length;
          const attempted = correct + incorrect;
          const totalTimeMs = qs.reduce((s, q) => s + q.timeSpentMs, 0);
          return {
            key: `${sub.name}::${chapterName}`,
            subjectName: sub.name,
            chapterName,
            questions: qs,
            correct,
            incorrect,
            skipped,
            accuracyPct:
              attempted > 0 ? Math.round((correct / attempted) * 1000) / 10 : null,
            totalTimeMs,
            paceMs: qs.length > 0 ? Math.round(totalTimeMs / qs.length) : 0,
          };
        }
      );

      out.push({ subjectName: sub.name, rows });
    }

    return out;
  }, [paper, result.questions]);

  const handleAutoTagAi = async () => {
    const key = geminiApiKey.trim();
    if (!key) {
      setTagStatus(
        'No Gemini API key set — click "Edit Chapters" to assign manually, or add an API key in Navbar Settings.'
      );
      return;
    }

    setAiTagging(true);
    setTagStatus('Reading PDF & tagging chapters for all questions…');
    try {
      const pdfRec = await getPaperPdf(paper.id);
      if (!pdfRec) {
        setTagStatus('Source PDF not stored locally — use "Edit Chapters" to label chapters.');
        setAiTagging(false);
        return;
      }

      const mapped = await autoTagChaptersWithAi(
        key,
        pdfRec.blob,
        paper,
        defaultModel,
        fallbackModel,
        (msg) => setTagStatus(msg)
      );

      const updatedPaper: PaperMetadata = {
        ...paper,
        questionChapters: { ...(paper.questionChapters ?? {}), ...mapped },
      };
      await savePaper(updatedPaper);
      onPaperUpdated(updatedPaper);
      setEditingMap(updatedPaper.questionChapters ?? {});
      setTagStatus(
        `✓ Tagged ${Object.keys(mapped).length}/${paper.totalQuestions} questions by chapter.`
      );
    } catch (err) {
      setTagStatus(`⚠ ${formatGeminiError(err)}`);
    } finally {
      setAiTagging(false);
    }
  };

  const handleSaveManualChapters = async () => {
    const cleaned: Record<number, string> = {};
    for (const [k, v] of Object.entries(editingMap)) {
      const qNum = Number(k);
      if (v.trim()) cleaned[qNum] = v.trim();
    }
    const updatedPaper: PaperMetadata = {
      ...paper,
      questionChapters: Object.keys(cleaned).length > 0 ? cleaned : undefined,
    };
    await savePaper(updatedPaper);
    onPaperUpdated(updatedPaper);
    setShowEditor(false);
    setTagStatus(`✓ Saved chapter tags for ${Object.keys(cleaned).length} questions.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">Chapter Reports</h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            {hasCustomChapters
              ? 'Accuracy, skipped count, and pace broken down by chapter'
              : 'Showing breakdown by paper section (tag custom chapters manually or with 1-click AI)'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={aiTagging}
            onClick={handleAutoTagAi}
            className="px-3.5 py-2 rounded-xl bg-brand-purple/20 hover:bg-brand-purple/35 border border-brand-purple/40 text-brand-purple-light text-xs font-bold transition-colors disabled:opacity-50"
          >
            {aiTagging ? '⏳ Tagging Chapters…' : '✨ Auto-Tag Chapters (AI)'}
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingMap(paper.questionChapters ?? {});
              setShowEditor((v) => !v);
            }}
            className="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 text-xs font-semibold transition-colors"
          >
            ✏ Edit Chapter Tags
          </button>
        </div>
      </div>

      {tagStatus && (
        <div className="rounded-xl bg-zinc-900 border border-zinc-800 px-4 py-2.5 text-xs text-zinc-200 flex items-center justify-between gap-2">
          <span>{tagStatus}</span>
          <button
            type="button"
            onClick={() => setTagStatus(null)}
            className="text-zinc-500 hover:text-white"
          >
            ✕
          </button>
        </div>
      )}

      {/* Topics Detected on Cover Page banner if available */}
      {paper.topicsCovered && Object.keys(paper.topicsCovered).length > 0 && (
        <div className="rounded-xl bg-[#0D0F14] border border-zinc-800/80 px-4 py-3 text-xs text-zinc-400 space-y-1">
          <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
            Syllabus Topics Detected From Cover Page
          </div>
          {Object.entries(paper.topicsCovered).map(([sub, topics]) => (
            <div key={sub}>
              <strong className="text-zinc-200">{titleCase(sub)}:</strong>{' '}
              {topics.join(', ')}
            </div>
          ))}
        </div>
      )}

      {/* Manual Chapter Editor */}
      {showEditor && (
        <div className="rounded-2xl bg-[#0D0F14] border border-zinc-800 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-300">
              Assign Chapter Names Per Question
            </span>
            <button
              type="button"
              onClick={handleSaveManualChapters}
              className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
            >
              ✓ Save Chapters
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-72 overflow-y-auto pr-1">
            {result.questions.map((qr) => (
              <div
                key={qr.qNum}
                className="flex items-center gap-2 rounded-lg bg-zinc-950 border border-zinc-800 px-2.5 py-1.5"
              >
                <span className="text-xs font-mono font-bold text-zinc-400 w-8">
                  Q{qr.qNum}
                </span>
                <input
                  type="text"
                  value={editingMap[qr.qNum] ?? ''}
                  onChange={(e) =>
                    setEditingMap((prev) => ({ ...prev, [qr.qNum]: e.target.value }))
                  }
                  placeholder="Chapter name…"
                  className="flex-1 bg-zinc-900 border border-zinc-800 rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-brand-purple"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Subject -> Chapter Tables matching Image 1 & expandable Image 6 drill-down */}
      {groupedBySubject.map((subGroup) => (
        <div key={subGroup.subjectName} className="space-y-2.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#101218] border border-zinc-800 text-xs font-bold text-zinc-200">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
            <span>
              {titleCase(subGroup.subjectName)} ({subGroup.rows.length})
            </span>
          </div>

          <div className="rounded-2xl bg-[#0D0F14] border border-zinc-800/90 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm">
                <thead className="bg-[#11141C] border-b border-zinc-800 text-[11px] font-semibold text-zinc-400">
                  <tr>
                    <th className="text-left px-4 py-3">Chapter / Group</th>
                    <th className="text-center px-3 py-3">Total Qs</th>
                    <th className="text-center px-3 py-3">Correct</th>
                    <th className="text-center px-3 py-3">Incorrect</th>
                    <th className="text-center px-3 py-3">Skipped</th>
                    <th className="text-center px-3 py-3">Accuracy</th>
                    <th className="text-center px-3 py-3">Pace</th>
                    <th className="text-right px-4 py-3">Total Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {subGroup.rows.map((row) => {
                    const isExpanded = expandedKey === row.key;
                    const accColor =
                      row.accuracyPct === null
                        ? 'text-zinc-500'
                        : row.accuracyPct >= 75
                        ? 'text-emerald-400'
                        : row.accuracyPct >= 50
                        ? 'text-amber-400'
                        : 'text-rose-400';

                    const insightTag =
                      row.accuracyPct === null
                        ? 'Unattempted Group'
                        : row.accuracyPct >= 75 && row.paceMs > 180_000
                        ? 'High Accuracy, But Slow — Focus on speed-building.'
                        : row.accuracyPct >= 75
                        ? 'Strong Chapter — Keep this momentum.'
                        : row.accuracyPct >= 45
                        ? 'Moderate Performance — Review wrong picks.'
                        : 'Needs Revision — Strengthen fundamentals.';

                    return (
                      <React.Fragment key={row.key}>
                        <tr
                          onClick={() =>
                            setExpandedKey((k) => (k === row.key ? null : row.key))
                          }
                          className="hover:bg-zinc-900/60 cursor-pointer transition-colors"
                        >
                          <td className="px-4 py-3 font-bold text-white uppercase text-xs">
                            <span className="inline-block mr-2 text-zinc-500">
                              {isExpanded ? '⌄' : '›'}
                            </span>
                            {row.chapterName}
                          </td>
                          <td className="px-3 py-3 text-center text-zinc-300 font-semibold">
                            {row.questions.length}
                          </td>
                          <td className="px-3 py-3 text-center font-bold text-emerald-400">
                            {row.correct}
                          </td>
                          <td className="px-3 py-3 text-center font-bold text-rose-400">
                            {row.incorrect}
                          </td>
                          <td className="px-3 py-3 text-center text-zinc-400">
                            {row.skipped}
                          </td>
                          <td className={`px-3 py-3 text-center font-bold ${accColor}`}>
                            {row.accuracyPct !== null
                              ? `${row.accuracyPct.toFixed(1)}%`
                              : '–'}
                          </td>
                          <td className="px-3 py-3 text-center font-mono text-xs text-zinc-300">
                            {formatTimeShort(row.paceMs)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-zinc-200">
                            {formatTimeShort(row.totalTimeMs)}
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr>
                            <td colSpan={8} className="bg-[#080A0F] p-4 sm:p-5">
                              <div className="rounded-xl bg-[#0D0F14] border border-zinc-800 p-4 space-y-4">
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                  <div className="rounded-xl bg-emerald-950/35 border border-emerald-500/25 p-3 text-center">
                                    <div className="text-lg font-extrabold text-emerald-400">
                                      {row.correct}
                                    </div>
                                    <div className="text-[11px] text-zinc-400">
                                      Correct
                                    </div>
                                  </div>
                                  <div className="rounded-xl bg-rose-950/35 border border-rose-500/25 p-3 text-center">
                                    <div className="text-lg font-extrabold text-rose-400">
                                      {row.incorrect}
                                    </div>
                                    <div className="text-[11px] text-zinc-400">
                                      Incorrect
                                    </div>
                                  </div>
                                  <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-3 text-center">
                                    <div className="text-lg font-extrabold text-zinc-300">
                                      {row.skipped}
                                    </div>
                                    <div className="text-[11px] text-zinc-400">
                                      Skipped
                                    </div>
                                  </div>
                                  <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-3 flex items-center justify-center text-center text-xs text-zinc-300">
                                    {insightTag}
                                  </div>
                                </div>

                                <div className="space-y-2">
                                  <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                                    Chapter Questions (Click to inspect)
                                  </div>
                                  <div className="flex flex-wrap gap-2">
                                    {row.questions.map((qr) => (
                                      <button
                                        key={qr.qNum}
                                        type="button"
                                        onClick={() => onSelectQuestion(qr.qNum)}
                                        className={`w-9 h-8 rounded-lg border text-xs font-mono font-bold transition-transform hover:scale-105 ${
                                          qr.status === 'CORRECT' ||
                                          qr.status === 'BONUS' ||
                                          qr.status === 'PARTIAL'
                                            ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300'
                                            : qr.status === 'INCORRECT'
                                            ? 'bg-rose-950/70 border-rose-500/40 text-rose-300'
                                            : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                                        }`}
                                      >
                                        {qr.qNum}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
