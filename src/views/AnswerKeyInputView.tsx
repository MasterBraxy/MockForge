// ============================================================
// Answer Key Input View (Post-Submit)
// PDF-only answer key upload (100% offline local parser)
// + direct Back to Home button (no re-entry into submitted exam)
// ============================================================

import React, { useState, useEffect, useRef } from 'react';
import { useAppContext } from '../context/AppContext';
import {
  saveAnswerKey,
  getAnswerKey,
  saveResult,
  saveSolutionPdf,
} from '../services/dbService';
import { parseLocalAnswerKeyPdf } from '../services/localAnswerKeyParser';
import { evaluateFullTest } from '../utils/markingEngine';
import { AnswerKey, AnswerKeyEntry } from '../types';

export default function AnswerKeyInputView() {
  const { state, dispatch, refreshPapers } = useAppContext();
  const paper = state.activePaper!;
  const session = state.activeSession!;

  const [preloadedEntries, setPreloadedEntries] = useState<AnswerKeyEntry[] | null>(null);
  const [status, setStatus] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const attemptedCount = session.questions.filter(
    (q) => q.status === 'ANSWERED' || q.status === 'ANSWERED_AND_MARKED_FOR_REVIEW'
  ).length;

  // Check if an answer key was already saved for this paper
  useEffect(() => {
    getAnswerKey(paper.id).then((existing) => {
      if (existing && existing.entries.length > 0) {
        setPreloadedEntries(existing.entries);
      }
    });
  }, [paper.id]);

  const evaluate = async (entries: AnswerKeyEntry[]) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const key: AnswerKey = { paperId: paper.id, entries };
      await saveAnswerKey(key);

      const result = evaluateFullTest(
        session.id,
        paper.id,
        session.questions,
        entries,
        paper,
        session.visitLog
      );
      await saveResult(result);
      refreshPapers();

      dispatch({ type: 'SET_VIEW', view: 'RESULTS' });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      setLoading(false);
    }
  };

  const handlePdfUpload = async (file: File) => {
    const isPdf = file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf';
    if (!isPdf) {
      setErrorMsg('Please upload a valid PDF answer key or solutions file (.pdf).');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setStatus('Extracting official answers locally from PDF…');
    try {
      await saveSolutionPdf(paper.id, file, file.name);
      const key = await parseLocalAnswerKeyPdf(file, paper.id, paper.totalQuestions);

      if (key.entries.length === 0) {
        throw new Error('No answer key entries were detected in this PDF. Please try another answer key / solutions PDF.');
      }

      setStatus(`Extracted ${key.entries.length} answers from PDF. Calculating score…`);
      await evaluate(key.entries);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      setStatus('');
      setLoading(false);
    }
  };

  const goHome = () => {
    dispatch({ type: 'SET_VIEW', view: 'HOME' });
  };

  return (
    <div className="min-h-screen bg-app-gradient text-exam-text flex flex-col">
      {/* Top Bar with Direct Back to Home Button */}
      <header className="bg-[#0B1920]/85 backdrop-blur-md border-b border-white/10 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={goHome}
          className="px-4 py-2 rounded-xl bg-exam-card border border-exam-border hover:border-brand-purple text-sm font-semibold text-exam-text transition-all flex items-center gap-2"
        >
          <span>←</span>
          <span>Back to Home</span>
        </button>

        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-gradient-brand flex items-center justify-center shadow-glow-purple">
            <svg className="w-4 h-4 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <span className="font-extrabold text-white tracking-tight hidden sm:inline">
            Mock<span className="text-brand-purple-light">Forge</span>
          </span>
        </div>

        <button
          type="button"
          onClick={() => dispatch({ type: 'SET_VIEW', view: 'TESTS' })}
          className="px-4 py-2 rounded-xl bg-exam-card border border-exam-border hover:border-brand-teal text-xs sm:text-sm font-semibold text-exam-muted hover:text-brand-teal transition-all"
        >
          Tests DB →
        </button>
      </header>

      {/* Main Centered Content */}
      <main className="flex-1 flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-xl space-y-6">
          {/* Submission Banner */}
          <div className="text-center space-y-2">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-brand-teal/15 border border-brand-teal/35 text-brand-teal text-xs font-bold">
              <span>✓</span> Submitted &amp; Saved
            </div>
            <h1 className="text-3xl font-black text-white tracking-tight">Test Submitted!</h1>
            <p className="text-exam-muted text-sm">
              <strong className="text-exam-text">{paper.title}</strong> · {attemptedCount} of {paper.totalQuestions} questions answered
            </p>
          </div>

          {/* Pre-loaded Answer Key Option (if already stored) */}
          {preloadedEntries && (
            <div className="rounded-2xl bg-brand-teal/10 border border-brand-teal/35 p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <div className="text-sm font-bold text-white">
                  Saved Answer Key Found ({preloadedEntries.length} answers)
                </div>
                <div className="text-xs text-exam-muted mt-0.5">
                  Evaluate immediately with the existing key, or upload a new PDF below.
                </div>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => evaluate(preloadedEntries)}
                className="flex-shrink-0 px-5 py-2.5 rounded-xl bg-brand-teal hover:bg-brand-teal-light text-brand-navy font-extrabold text-sm shadow-glow-teal transition-all disabled:opacity-50"
              >
                {loading ? 'Evaluating…' : 'Evaluate Now →'}
              </button>
            </div>
          )}

          {/* Status / Error Alerts */}
          {status && (
            <div className="bg-brand-teal/15 border border-brand-teal/40 text-brand-teal rounded-xl px-5 py-3 text-sm text-center font-medium">
              {status}
            </div>
          )}
          {errorMsg && (
            <div className="bg-red-500/15 border border-red-500/40 text-red-300 rounded-xl px-5 py-3 text-sm text-center font-medium">
              ⚠ {errorMsg}
            </div>
          )}

          {/* PDF-Only Answer Key Upload Card */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const f = e.dataTransfer.files?.[0];
              if (f) handlePdfUpload(f);
            }}
            onClick={() => !loading && fileInputRef.current?.click()}
            className={`rounded-3xl border-2 border-dashed p-10 text-center cursor-pointer transition-all space-y-4 ${
              isDragging
                ? 'border-brand-purple bg-brand-purple/10 shadow-brand-purple'
                : 'border-exam-border bg-exam-surface hover:border-brand-purple/60 hover:bg-exam-card'
            }`}
          >
            <div className="w-16 h-16 mx-auto rounded-2xl bg-brand-purple/20 border border-brand-purple/35 flex items-center justify-center text-3xl shadow-glow-purple">
              📄
            </div>

            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-white">
                Upload Official Answer Key / Solutions PDF
              </h2>
              <p className="text-sm text-exam-muted max-w-md mx-auto">
                Drop your coaching answer key or hints &amp; solutions PDF here — parsed 100% offline in your browser and saved for post-test review.
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handlePdfUpload(f);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              disabled={loading}
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              className="inline-flex items-center gap-2 px-7 py-3 rounded-xl bg-gradient-purple text-white font-bold text-sm shadow-glow-purple hover:brightness-110 transition-all disabled:opacity-50"
            >
              {loading ? 'Processing PDF…' : '📤 Choose Answer Key PDF'}
            </button>

            <p className="text-xs text-exam-muted opacity-75">
              Supports PW · Allen · Resonance · FIITJEE · NTA Answer Key &amp; Solution PDFs
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
