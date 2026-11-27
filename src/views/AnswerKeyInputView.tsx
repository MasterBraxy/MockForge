// ============================================================
// Answer Key Input View (Post-Submit)
// ============================================================

import React, { useState, useEffect } from 'react';
import { useAppContext } from '../context/AppContext';
import {
  saveAnswerKey,
  getAnswerKey,
  getSession,
  saveResult,
  saveSolutionPdf,
} from '../services/dbService';
import * as pdfjsLib from 'pdfjs-dist';
import { parseAnswerKeyText, extractAnswerKeyFromSolutions } from '../services/geminiService';
import { parseLocalAnswerKeyPdf } from '../services/localAnswerKeyParser';
import { evaluateFullTest } from '../utils/markingEngine';
import { AnswerKey, AnswerKeyEntry } from '../types';

type InputMethod = 'paste' | 'manual' | 'upload';

export default function AnswerKeyInputView() {
  const { state, dispatch } = useAppContext();
  const paper = state.activePaper!;
  const session = state.activeSession!;

  const [method, setMethod] = useState<InputMethod>('paste');
  const [pasteText, setPasteText] = useState('');
  const [manualEntries, setManualEntries] = useState<AnswerKeyEntry[]>(
    Array.from({ length: paper.totalQuestions }, (_, i) => ({
      qNum: i + 1,
      answer: '',
    }))
  );
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);

  // Check if key was pre-loaded
  useEffect(() => {
    getAnswerKey(paper.id).then((existing) => {
      if (existing && existing.entries.length > 0) {
        setStatus('Pre-loaded answer key found. Click "Evaluate" to get results.');
        setManualEntries(
          Array.from({ length: paper.totalQuestions }, (_, i) => {
            const e = existing.entries.find((en) => en.qNum === i + 1);
            return e ?? { qNum: i + 1, answer: '' };
          })
        );
      }
    });
  }, [paper.id]);

  const evaluate = async (entries: AnswerKeyEntry[]) => {
    setLoading(true);
    try {
      const key: AnswerKey = { paperId: paper.id, entries };
      await saveAnswerKey(key);

      const result = evaluateFullTest(
        session.id,
        paper.id,
        session.questions,
        entries,
        paper
      );
      await saveResult(result);

      dispatch({ type: 'SET_VIEW', view: 'RESULTS' });
    } catch (err: unknown) {
      setStatus('Error: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setLoading(false);
    }
  };

  const handlePaste = async () => {
    setLoading(true);
    try {
      const parsed = parseAnswerKeyText(pasteText, paper.id);
      setStatus(`Parsed ${parsed.entries.length} answers.`);
      await evaluate(parsed.entries);
    } catch (err: unknown) {
      setStatus('Parse error: ' + (err instanceof Error ? err.message : String(err)));
      setLoading(false);
    }
  };

  const handleManualEvaluate = () => {
    const filled = manualEntries.filter((e) => String(e.answer).trim() !== '');
    evaluate(filled);
  };

  const handleManualChange = (qNum: number, value: string, isBonus: boolean) => {
    setManualEntries((prev) =>
      prev.map((e) => (e.qNum === qNum ? { ...e, answer: value, isBonus } : e))
    );
  };

  const handleFileUpload = async (file: File) => {
    setLoading(true);
    setStatus('Extracting official answers locally from file…');
    try {
      let key: AnswerKey;

      if (file.name.endsWith('.pdf')) {
        // 1. Save solution PDF in IndexedDB for post-test solution viewer
        await saveSolutionPdf(paper.id, file, file.name);

        // 2. Extract answers 100% locally in browser
        key = await parseLocalAnswerKeyPdf(file, paper.id, paper.totalQuestions);
      } else {
        // Fallback for image upload if Gemini API key is configured
        if (!state.settings.geminiApiKey) {
          throw new Error('For image upload, Gemini API key is required. Please upload a PDF answer key for 100% local parsing.');
        }
        const apiKey = state.settings.geminiApiKey;
        const model = state.settings.defaultModel || 'gemini-3.8-flash';
        const fallbackModel = state.settings.fallbackModel || 'gemini-2.0-flash';

        const reader = new FileReader();
        const b64 = await new Promise<string>((res) => {
          reader.onload = () => res((reader.result as string).split(',')[1]);
          reader.readAsDataURL(file);
        });

        key = await extractAnswerKeyFromSolutions(
          apiKey,
          [b64],
          paper.id,
          paper.totalQuestions,
          model,
          fallbackModel,
          (statusMsg) => setStatus(statusMsg)
        );
      }

      setStatus(`Extracted ${key.entries.length} answers successfully. Evaluating test…`);
      await evaluate(key.entries);
    } catch (err: unknown) {
      setStatus('Error: ' + (err instanceof Error ? err.message : String(err)));
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-exam-bg text-slate-200 flex flex-col items-center justify-start p-8 gap-6">
      <div className="text-center">
        <h1 className="text-3xl font-bold text-white mb-2">Test Submitted!</h1>
        <p className="text-slate-400">Enter the official answer key to see your results.</p>
      </div>

      {/* Method Tabs */}
      <div className="flex gap-2">
        {(['paste', 'manual', 'upload'] as InputMethod[]).map((m) => (
          <button
            key={m}
            onClick={() => setMethod(m)}
            className={`px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
              method === m
                ? 'bg-brand-purple text-white shadow-glow-purple'
                : 'bg-exam-surface border border-exam-border text-exam-muted hover:text-exam-text'
            }`}
          >
            {m === 'paste' ? '📋 Paste Text' : m === 'manual' ? '✏️ Manual Entry' : '📤 Upload File'}
          </button>
        ))}
      </div>

      {status && (
        <div className="bg-green-900/30 border border-green-500/40 text-green-400 rounded-xl px-5 py-3 text-sm">
          {status}
        </div>
      )}

      <div className="w-full max-w-3xl">
        {/* Paste Method */}
        {method === 'paste' && (
          <div className="bg-exam-surface rounded-2xl border border-exam-border p-6 space-y-4">
            <p className="text-slate-400 text-sm font-mono">
              Format: 1.(A) 2.B,C 5.60 7.1.72-1.75 9.BONUS
            </p>
            <textarea
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              className="w-full h-48 bg-exam-card border border-exam-border rounded-xl p-4
                         font-mono text-sm text-slate-200 resize-none focus:outline-none focus:border-indigo-500"
              placeholder="Paste answer key text here…"
            />
            <button
              onClick={handlePaste}
              disabled={loading || !pasteText.trim()}
              className="px-8 py-3 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50
                         text-white font-bold rounded-xl transition-colors"
            >
              {loading ? 'Evaluating…' : 'Parse & Evaluate'}
            </button>
          </div>
        )}

        {/* Manual Entry */}
        {method === 'manual' && (
          <div className="bg-exam-surface rounded-2xl border border-exam-border p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-96 overflow-auto pr-2">
              {manualEntries.map((entry) => (
                <div key={entry.qNum} className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-400 w-8">Q{entry.qNum}</span>
                  <input
                    className="flex-1 bg-exam-card border border-exam-border rounded-lg px-3 py-1.5
                               text-sm text-slate-200 font-mono focus:outline-none focus:border-indigo-500"
                    placeholder="A / B,C,D / 60 / 1.72-1.75"
                    value={String(entry.answer)}
                    onChange={(e) => handleManualChange(entry.qNum, e.target.value, entry.isBonus ?? false)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === 'Tab') {
                        const nextEl = document.querySelector(
                          `[data-qnum="${entry.qNum + 1}"]`
                        ) as HTMLInputElement;
                        nextEl?.focus();
                      }
                    }}
                    data-qnum={entry.qNum}
                  />
                  <label className="text-xs text-slate-500 flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={entry.isBonus ?? false}
                      onChange={(e) =>
                        handleManualChange(entry.qNum, String(entry.answer), e.target.checked)
                      }
                      className="accent-purple-500"
                    />
                    B
                  </label>
                </div>
              ))}
            </div>
            <button
              onClick={handleManualEvaluate}
              disabled={loading}
              className="mt-4 px-8 py-3 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50
                         text-white font-bold rounded-xl transition-colors"
            >
              {loading ? 'Evaluating…' : 'Evaluate Results'}
            </button>
          </div>
        )}

        {/* Upload Method */}
        {method === 'upload' && (
          <div className="bg-exam-surface rounded-2xl border border-exam-border p-6 space-y-4 text-center">
            <div className="text-4xl mb-2">📸</div>
            <p className="text-slate-400">
              Upload an answer key PDF or image — Gemini will extract all answers automatically.
            </p>
            {!state.settings.geminiApiKey && (
              <p className="text-amber-400 text-sm">⚠ Gemini API key required. Set it on the home screen.</p>
            )}
            <input
              type="file"
              accept=".pdf,image/*"
              className="hidden"
              id="ak-upload"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileUpload(f); }}
            />
            <label
              htmlFor="ak-upload"
              className="inline-block px-8 py-3 bg-indigo-600 hover:bg-indigo-500
                         text-white font-bold rounded-xl cursor-pointer transition-colors"
            >
              {loading ? 'Processing…' : 'Choose File'}
            </label>
          </div>
        )}
      </div>
    </div>
  );
}
