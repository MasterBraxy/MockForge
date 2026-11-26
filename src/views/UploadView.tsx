// ============================================================
// Upload & Processing View
// ============================================================

import React, { useCallback, useState, useRef } from 'react';
import { useAppContext } from '../context/AppContext';
import { slicePDFWithGeminiVision } from '../services/pdfSlicer';
import {
  savePaper,
  saveQuestionImagesBatch,
  saveConstantsImage,
  savePaperPdf,
} from '../services/dbService';
import { PaperMetadata } from '../types';
import { v4 as uuidv4 } from 'uuid';

export default function UploadView() {
  const { state, dispatch, updateSettings } = useAppContext();
  const [isDragging, setIsDragging] = useState(false);
  const [localKey, setLocalKey] = useState(state.settings.geminiApiKey);
  const [localModel, setLocalModel] = useState(state.settings.defaultModel || 'gemini-3.8-flash');
  const [localFallbackModel, setLocalFallbackModel] = useState(state.settings.fallbackModel || 'gemini-2.0-flash');
  const fileRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    setLocalKey(state.settings.geminiApiKey);
    setLocalModel(state.settings.defaultModel || 'gemini-3.8-flash');
    setLocalFallbackModel(state.settings.fallbackModel || 'gemini-2.0-flash');
  }, [state.settings.geminiApiKey, state.settings.defaultModel, state.settings.fallbackModel]);

  const handleFile = useCallback(
    async (file: File) => {
      if (!file.name.endsWith('.pdf')) {
        alert('Please upload a PDF file.');
        return;
      }

      dispatch({ type: 'SET_VIEW', view: 'PROCESSING' });
      dispatch({ type: 'SET_PROGRESS', pct: 0, msg: 'Starting local PDF processing…' });

      try {
        const paperId = uuidv4();

        // 1. Save original PDF in IndexedDB for re-cropping & offline access
        await savePaperPdf(paperId, file, file.name);

        // 2. Run 100% Local High-Speed Question Slicing Engine
        const result = await slicePDFWithGeminiVision(file, {
          paperId,
          fileName: file.name,
          onProgress: (pct, msg) => dispatch({ type: 'SET_PROGRESS', pct, msg }),
        });

        // 3. Save Question Images to IndexedDB
        dispatch({ type: 'SET_PROGRESS', pct: 90, msg: 'Saving question images to local database…' });
        await saveQuestionImagesBatch(paperId, result.slices);

        // 4. Save Constants Sheet if present
        if (result.constantsBlob) {
          await saveConstantsImage(paperId, result.constantsBlob);
        }

        // 5. Save Paper Metadata
        dispatch({ type: 'SET_PROGRESS', pct: 95, msg: 'Saving paper structure…' });
        await savePaper(result.metadata);

        dispatch({ type: 'SET_PAPER', paper: result.metadata });
        dispatch({
          type: 'SET_PROGRESS',
          pct: 100,
          msg: `Done! ${result.slices.length} questions sliced in <2s. Launching Pre-Test Review…`,
        });

        setTimeout(() => dispatch({ type: 'SET_VIEW', view: 'PRE_TEST_REVIEW' }), 400);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error('Error slicing PDF locally:', err);
        alert(`Error slicing PDF locally:\n\n${msg}\n\nPlease check that the file is a valid JEE question paper PDF.`);
        dispatch({ type: 'SET_VIEW', view: 'UPLOAD' });
      }
    },
    [dispatch]
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const file = e.dataTransfer.files[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  return (
    <div className="min-h-screen bg-exam-bg flex flex-col items-center justify-center p-6 gap-8">
      {/* Header */}
      <div className="text-center">
        <h1 className="text-4xl font-bold text-white mb-2">MockForge</h1>
        <p className="text-slate-400 text-lg">Upload any JEE / coaching question paper PDF to begin</p>
      </div>

      {/* API Key & Model Configuration */}
      <div className="w-full max-w-lg bg-exam-surface rounded-2xl p-6 border border-exam-border space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-2">
            Gemini API Key <span className="text-slate-500 text-xs">(optional — for automatic marking scheme extraction)</span>
          </label>
          <div className="flex gap-2">
            <input
              type="password"
              value={localKey}
              onChange={(e) => setLocalKey(e.target.value)}
              placeholder="AIzaSy..."
              className="flex-1 bg-exam-card border border-exam-border rounded-lg px-4 py-2.5
                         text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500
                         text-sm font-mono"
            />
            <button
              onClick={() => updateSettings({ geminiApiKey: localKey })}
              className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg
                         text-sm font-semibold transition-colors"
            >
              Save
            </button>
          </div>
          {state.settings.geminiApiKey && (
            <p className="text-green-400 text-xs mt-2">✓ API key saved</p>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-300 mb-2">
            Model Name
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              list="upload-model-suggestions"
              value={localModel}
              onChange={(e) => setLocalModel(e.target.value)}
              placeholder="gemini-3.8-flash"
              className="flex-1 bg-exam-card border border-exam-border rounded-lg px-4 py-2.5
                         text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500
                         text-sm font-mono"
            />
            <button
              onClick={() => updateSettings({ defaultModel: localModel.trim() || 'gemini-3.8-flash' })}
              className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg
                         text-sm font-semibold transition-colors"
            >
              Save
            </button>
          </div>
          <datalist id="upload-model-suggestions">
            <option value="gemini-3.8-flash" />
            <option value="gemini-2.0-flash" />
            <option value="gemini-1.5-flash" />
          </datalist>
          <p className="text-slate-400 text-xs mt-1.5">
            Active: <span className="font-mono text-indigo-400">{state.settings.defaultModel || 'gemini-3.8-flash'}</span>
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-300 mb-2">
            Fallback Model <span className="text-slate-500 text-xs">(optional — used if primary model fails after retries)</span>
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              list="upload-fallback-model-suggestions"
              value={localFallbackModel}
              onChange={(e) => setLocalFallbackModel(e.target.value)}
              placeholder="gemini-2.0-flash"
              className="flex-1 bg-exam-card border border-exam-border rounded-lg px-4 py-2.5
                         text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500
                         text-sm font-mono"
            />
            <button
              onClick={() => updateSettings({ fallbackModel: localFallbackModel.trim() || 'gemini-2.0-flash' })}
              className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg
                         text-sm font-semibold transition-colors"
            >
              Save
            </button>
          </div>
          <datalist id="upload-fallback-model-suggestions">
            <option value="gemini-2.0-flash" />
            <option value="gemini-1.5-flash" />
            <option value="gemini-3.8-flash" />
          </datalist>
          <p className="text-slate-400 text-xs mt-1.5">
            Active Fallback: <span className="font-mono text-indigo-400">{state.settings.fallbackModel || 'gemini-2.0-flash'}</span>
          </p>
        </div>
      </div>

      {/* Drop Zone */}
      <div
        className={`w-full max-w-lg border-2 border-dashed rounded-2xl p-12 text-center cursor-pointer
          transition-all duration-200 ${
            isDragging
              ? 'border-indigo-400 bg-indigo-500/10'
              : 'border-exam-border bg-exam-surface hover:border-indigo-500/60 hover:bg-exam-card'
          }`}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={onDrop}
        onClick={() => fileRef.current?.click()}
      >
        <div className="text-5xl mb-4">📄</div>
        <p className="text-slate-200 font-semibold text-lg mb-1">
          Drop your question paper PDF here
        </p>
        <p className="text-slate-400 text-sm">
          or click to browse — PW, Allen, Resonance, FIITJEE, NTA formats supported
        </p>
        <input
          ref={fileRef}
          type="file"
          accept=".pdf"
          className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
        />
      </div>

      {/* Features */}
      <div className="grid grid-cols-3 gap-4 w-full max-w-lg text-center">
        {[
          { icon: '⚡', title: '100% Local', desc: 'No server. PDF rendered in browser.' },
          { icon: '🎯', title: 'Zero LaTeX Errors', desc: 'Images, not OCR. Perfect formulas.' },
          { icon: '📊', title: 'Full Marking', desc: 'Partial, numerical, range support.' },
        ].map((f) => (
          <div key={f.title} className="bg-exam-surface rounded-xl p-4 border border-exam-border">
            <div className="text-2xl mb-1">{f.icon}</div>
            <div className="text-sm font-semibold text-slate-200">{f.title}</div>
            <div className="text-xs text-slate-500 mt-0.5">{f.desc}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
