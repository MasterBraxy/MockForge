// ============================================================
// Update Answer Key & Recalculate Modal (Inside ResultsView)
// Allows replacing the PDF answer key, pasting text, or editing
// individual keys (including A-D or 1-4 option format) & recalculating
// ============================================================

import React, { useEffect, useState } from 'react';
import { AnswerKeyEntry, PaperMetadata, TestResult } from '../../types';
import {
  getAnswerKey,
  saveAnswerKey,
  saveSolutionPdf,
} from '../../services/dbService';
import { parseLocalAnswerKeyPdf } from '../../services/localAnswerKeyParser';
import { parseAnswerKeyText } from '../../services/geminiService';

interface UpdateAnswerKeyModalProps {
  paper: PaperMetadata;
  result: TestResult;
  onApplyAndRecalculate: (entries: AnswerKeyEntry[]) => Promise<void>;
  onSolutionPdfUpdated: () => void;
  onClose: () => void;
}

export default function UpdateAnswerKeyModal({
  paper,
  result,
  onApplyAndRecalculate,
  onSolutionPdfUpdated,
  onClose,
}: UpdateAnswerKeyModalProps) {
  const [rows, setRows] = useState<
    Array<{ qNum: number; answer: string; isBonus: boolean }>
  >([]);
  const [pasteText, setPasteText] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getAnswerKey(paper.id).then((saved) => {
      setRows(
        Array.from({ length: paper.totalQuestions }, (_, i) => {
          const qNum = i + 1;
          const savedEntry = saved?.entries.find((e) => e.qNum === qNum);
          const resultEntry = result.questions.find((q) => q.qNum === qNum);
          const rawAns = savedEntry
            ? String(savedEntry.answer)
            : resultEntry && resultEntry.officialAnswer !== '?'
            ? String(resultEntry.officialAnswer)
            : '';
          return {
            qNum,
            answer: rawAns,
            isBonus: Boolean(
              savedEntry?.isBonus ||
                rawAns.trim().toUpperCase() === 'BONUS' ||
                resultEntry?.status === 'BONUS'
            ),
          };
        })
      );
    });
  }, [paper.id, paper.totalQuestions, result.questions]);

  const handlePdfUpload = async (file: File) => {
    setBusy(true);
    setStatus('Parsing official answer key locally from PDF…');
    try {
      await saveSolutionPdf(paper.id, file, file.name);
      onSolutionPdfUpdated();

      const extracted = await parseLocalAnswerKeyPdf(
        file,
        paper.id,
        paper.totalQuestions
      );
      if (extracted.entries.length === 0) {
        setStatus('⚠ No answer entries detected in this PDF.');
        setBusy(false);
        return;
      }

      const nextRows = Array.from({ length: paper.totalQuestions }, (_, i) => {
        const qNum = i + 1;
        const found = extracted.entries.find((e) => e.qNum === qNum);
        const existing = rows.find((r) => r.qNum === qNum);
        return {
          qNum,
          answer: found ? String(found.answer) : existing?.answer ?? '',
          isBonus: Boolean(found?.isBonus),
        };
      });
      setRows(nextRows);
      setStatus(
        `✓ Extracted ${extracted.entries.length} answers from PDF. Click "Save & Recalculate" below (or apply directly).`
      );
    } catch (err) {
      setStatus(
        `⚠ PDF parse failed: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleParsePaste = () => {
    if (!pasteText.trim()) return;
    const parsed = parseAnswerKeyText(pasteText, paper.id);
    if (parsed.entries.length === 0) {
      setStatus('⚠ Could not parse entries from pasted text.');
      return;
    }
    setRows((prev) =>
      prev.map((row) => {
        const found = parsed.entries.find((e) => e.qNum === row.qNum);
        return found
          ? {
              qNum: row.qNum,
              answer: String(found.answer),
              isBonus: Boolean(found.isBonus),
            }
          : row;
      })
    );
    setStatus(`✓ Applied ${parsed.entries.length} parsed answers into grid below.`);
  };

  const handleSaveAndRecalculate = async () => {
    setBusy(true);
    try {
      const entries: AnswerKeyEntry[] = rows
        .filter((r) => r.answer.trim() !== '' || r.isBonus)
        .map((r) => ({
          qNum: r.qNum,
          answer: r.isBonus ? 'BONUS' : r.answer.trim().toUpperCase(),
          isBonus: r.isBonus,
        }));
      await saveAnswerKey({ paperId: paper.id, entries });
      await onApplyAndRecalculate(entries);
      onClose();
    } catch (err) {
      setStatus(
        `⚠ Recalculation failed: ${err instanceof Error ? err.message : String(err)}`
      );
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] bg-[#0B0D12] border border-zinc-800 rounded-2xl text-zinc-100 flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between gap-3 flex-shrink-0">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-white">
              Update Official Answer Key &amp; Recalculate
            </h3>
            <p className="text-xs text-zinc-400">
              Supports A–D, 1–4 (mapped to A–D automatically), multi-correct (1,3 or A,C), ranges, and BONUS
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Upload PDF + Paste Box */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl bg-[#10131B] border border-zinc-800 p-4 space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                1. Re-Upload Answer Key PDF
              </div>
              <input
                id="recalc-key-pdf"
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handlePdfUpload(f);
                  e.target.value = '';
                }}
              />
              <label
                htmlFor="recalc-key-pdf"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-purple hover:bg-brand-purple-dark text-white text-xs font-bold cursor-pointer transition-colors"
              >
                📄 Choose Answer Key / Solutions PDF
              </label>
              <p className="text-[11px] text-zinc-500">
                Parsed 100% locally in your browser without losing your test responses.
              </p>
            </div>

            <div className="rounded-xl bg-[#10131B] border border-zinc-800 p-4 space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                2. Quick Paste Key Text
              </div>
              <div className="flex gap-2">
                <textarea
                  rows={2}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder="1.(3) 2.(1,3) 21. 60 or 1.A 2.B,C..."
                  className="flex-1 rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs font-mono text-zinc-200 focus:outline-none focus:border-zinc-600 resize-none"
                />
                <button
                  type="button"
                  onClick={handleParsePaste}
                  className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white self-start"
                >
                  Apply
                </button>
              </div>
            </div>
          </div>

          {status && (
            <div className="px-4 py-2.5 rounded-xl bg-brand-teal/10 border border-brand-teal/35 text-xs text-brand-teal font-medium">
              {status}
            </div>
          )}

          {/* Grid Editor */}
          <div className="rounded-xl bg-[#10131B] border border-zinc-800 p-4 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-zinc-400">
              3. Question-by-Question Official Key ({rows.filter((r) => r.answer || r.isBonus).length}/{paper.totalQuestions} filled)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-72 overflow-y-auto pr-1">
              {rows.map((r) => (
                <div
                  key={r.qNum}
                  className="flex items-center gap-1.5 rounded-lg bg-zinc-950 border border-zinc-800 px-2 py-1.5"
                >
                  <span className="text-[11px] font-mono font-bold text-zinc-400 w-7">
                    Q{r.qNum}
                  </span>
                  <input
                    type="text"
                    value={r.answer}
                    onChange={(e) => {
                      const val = e.target.value;
                      setRows((prev) =>
                        prev.map((item) =>
                          item.qNum === r.qNum ? { ...item, answer: val } : item
                        )
                      );
                    }}
                    placeholder="A/3/60"
                    className="w-full min-w-0 bg-zinc-900 border border-zinc-800 rounded px-1.5 py-1 text-xs font-mono text-white uppercase focus:outline-none focus:border-brand-purple"
                  />
                  <label
                    className="text-[10px] text-zinc-400 flex items-center gap-0.5 cursor-pointer flex-shrink-0"
                    title="Mark Bonus"
                  >
                    <input
                      type="checkbox"
                      checked={r.isBonus}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setRows((prev) =>
                          prev.map((item) =>
                            item.qNum === r.qNum ? { ...item, isBonus: checked } : item
                          )
                        );
                      }}
                      className="w-3 h-3 accent-purple-500"
                    />
                    B
                  </label>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-zinc-800 bg-[#090B10] flex items-center justify-end gap-2.5 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-zinc-300"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleSaveAndRecalculate}
            className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-50"
          >
            {busy ? 'Recalculating…' : '✓ Save Key & Recalculate Score'}
          </button>
        </div>
      </div>
    </div>
  );
}
