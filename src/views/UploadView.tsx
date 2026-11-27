// ============================================================
// Upload View – Modern SaaS design
// ============================================================

import React, { useCallback, useState, useRef } from 'react';
import { useAppContext } from '../context/AppContext';
import { slicePDFWithGeminiVision, sliceImagesToQuestions } from '../services/pdfSlicer';
import {
  savePaper,
  saveQuestionImagesBatch,
  saveConstantsImage,
  savePaperPdf,
} from '../services/dbService';
import { v4 as uuidv4 } from 'uuid';

export default function UploadView() {
  const { state, dispatch, updateSettings } = useAppContext();
  const [isDragging, setIsDragging] = useState(false);
  const [useAiVision, setUseAiVision] = useState(false);
  const [showAiSettings, setShowAiSettings] = useState(false);
  const [localKey, setLocalKey] = useState(state.settings.geminiApiKey);
  const [localModel, setLocalModel] = useState(state.settings.defaultModel || 'gemini-3.8-flash');
  const [localFallbackModel, setLocalFallbackModel] = useState(state.settings.fallbackModel || 'gemini-2.0-flash');
  const fileRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    setLocalKey(state.settings.geminiApiKey);
    setLocalModel(state.settings.defaultModel || 'gemini-3.8-flash');
    setLocalFallbackModel(state.settings.fallbackModel || 'gemini-2.0-flash');
  }, [state.settings.geminiApiKey, state.settings.defaultModel, state.settings.fallbackModel]);

  const handleFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      const pdfFile = files.find((f) => f.name.toLowerCase().endsWith('.pdf') || f.type === 'application/pdf');
      const imageFiles = files.filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic)$/i.test(f.name));

      if (!pdfFile && imageFiles.length === 0) {
        alert('Please upload a PDF file or phone photos (.jpg, .png, .webp).');
        return;
      }

      dispatch({ type: 'SET_VIEW', view: 'PROCESSING' });
      dispatch({
        type: 'SET_PROGRESS',
        pct: 0,
        msg: pdfFile ? 'Starting local PDF processing…' : `Loading ${imageFiles.length} phone photo(s)…`,
      });

      try {
        const paperId = uuidv4();
        let result;

        if (pdfFile) {
          await savePaperPdf(paperId, pdfFile, pdfFile.name);
          result = await slicePDFWithGeminiVision(pdfFile, {
            paperId,
            fileName: pdfFile.name,
            apiKey: state.settings.geminiApiKey,
            model: state.settings.defaultModel,
            fallbackModel: state.settings.fallbackModel,
            useAiVision,
            onProgress: (pct, msg) => dispatch({ type: 'SET_PROGRESS', pct, msg }),
          });
        } else {
          const baseName = imageFiles.length === 1
            ? imageFiles[0].name.replace(/\.[^.]+$/, '')
            : `Photo Test (${imageFiles.length} pages)`;

          result = await sliceImagesToQuestions(imageFiles, {
            paperId,
            fileName: baseName,
            apiKey: state.settings.geminiApiKey,
            model: state.settings.defaultModel,
            fallbackModel: state.settings.fallbackModel,
            useAiVision,
            onProgress: (pct, msg) => dispatch({ type: 'SET_PROGRESS', pct, msg }),
          });
        }

        dispatch({ type: 'SET_PROGRESS', pct: 90, msg: 'Saving question images to local database…' });
        await saveQuestionImagesBatch(paperId, result.slices);

        if (result.constantsBlob) {
          await saveConstantsImage(paperId, result.constantsBlob);
        }

        dispatch({ type: 'SET_PROGRESS', pct: 95, msg: 'Saving paper structure…' });
        await savePaper(result.metadata);

        dispatch({ type: 'SET_PAPER', paper: result.metadata });
        dispatch({
          type: 'SET_PROGRESS',
          pct: 100,
          msg: `Done! ${result.slices.length} questions sliced. Launching Pre-Test Review…`,
        });

        setTimeout(() => dispatch({ type: 'SET_VIEW', view: 'PRE_TEST_REVIEW' }), 400);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error('Error slicing paper:', err);
        alert(`Error processing paper:\n\n${msg}\n\nPlease check that the file is a valid question paper PDF or image.`);
        dispatch({ type: 'SET_VIEW', view: 'UPLOAD' });
      }
    },
    [dispatch, state.settings.geminiApiKey, state.settings.defaultModel, state.settings.fallbackModel, useAiVision]
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      if (e.dataTransfer.files?.length) handleFiles(e.dataTransfer.files);
    },
    [handleFiles]
  );

  return (
    <div className="min-h-screen bg-exam-bg text-exam-text flex flex-col">
      {/* Nav */}
      <nav className="bg-exam-surface border-b border-exam-border px-6 py-4 flex items-center justify-between sticky top-0 z-50">
        <div className="flex items-center gap-3 cursor-pointer" onClick={() => dispatch({ type: 'SET_VIEW', view: 'HOME' })}>
          <div className="w-8 h-8 rounded-lg bg-gradient-brand flex items-center justify-center shadow-glow-purple">
            <span className="text-white font-bold text-sm">M</span>
          </div>
          <span className="text-xl font-bold text-white tracking-tight">MockForge</span>
        </div>
        <button
          onClick={() => dispatch({ type: 'SET_VIEW', view: 'HOME' })}
          className="text-exam-muted hover:text-exam-text text-sm transition-colors flex items-center gap-1"
        >
          ← Back to Papers
        </button>
      </nav>

      <div className="flex-1 flex flex-col items-center justify-center p-6 gap-6 max-w-2xl mx-auto w-full">
        {/* Header */}
        <div className="text-center">
          <h1 className="text-3xl font-black text-white mb-2 tracking-tight">
            Upload Paper
          </h1>
          <p className="text-exam-muted">
            Any JEE / coaching PDF or phone photo — sliced locally, offline
          </p>
        </div>

        {/* Drop Zone */}
        <div
          className={`w-full border-2 border-dashed rounded-2xl p-10 text-center cursor-pointer transition-all duration-200 ${
            isDragging
              ? 'border-brand-purple bg-brand-purple/10 shadow-brand-purple'
              : 'border-exam-border bg-exam-surface hover:border-brand-purple/50 hover:bg-exam-card hover:shadow-card'
          }`}
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={onDrop}
          onClick={() => fileRef.current?.click()}
        >
          <div className="flex justify-center gap-3 mb-4">
            <div className="w-14 h-14 rounded-2xl bg-brand-purple/20 border border-brand-purple/30 flex items-center justify-center text-2xl">
              📄
            </div>
            <div className="w-14 h-14 rounded-2xl bg-brand-teal/20 border border-brand-teal/30 flex items-center justify-center text-2xl">
              📸
            </div>
          </div>
          <p className="text-white font-bold text-lg mb-1">
            {isDragging ? 'Drop it here!' : 'Drop your exam PDF or phone photos'}
          </p>
          <p className="text-exam-muted text-sm">
            or <span className="text-brand-purple font-medium">click to browse</span> — Digital PDFs, Scanned Sheets & Phone Photos
          </p>
          <p className="text-exam-muted text-xs mt-2">PW · Allen · Resonance · FIITJEE · NTA</p>
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,image/*"
            multiple
            className="hidden"
            onChange={(e) => { if (e.target.files?.length) handleFiles(e.target.files); }}
          />
        </div>

        {/* AI Vision Toggle */}
        <label className="flex items-center gap-3 w-full bg-exam-surface border border-exam-border rounded-xl px-4 py-3 cursor-pointer hover:border-brand-purple/40 transition-colors group">
          <div className={`relative w-10 h-6 rounded-full transition-colors ${useAiVision ? 'bg-brand-purple' : 'bg-exam-border'}`}>
            <div className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-all ${useAiVision ? 'left-5' : 'left-1'}`} />
          </div>
          <input
            type="checkbox"
            checked={useAiVision}
            onChange={(e) => setUseAiVision(e.target.checked)}
            className="sr-only"
          />
          <div className="flex-1">
            <span className="text-sm font-medium text-exam-text">Use Gemini AI Vision</span>
            <span className="text-xs text-exam-muted block">For crooked phone photos — default is <strong className="text-exam-text">100% offline</strong></span>
          </div>
        </label>

        {/* Collapsible AI Settings */}
        <div className="w-full">
          <button
            type="button"
            onClick={() => setShowAiSettings((prev) => !prev)}
            className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-exam-surface border border-exam-border hover:border-brand-purple/40 text-sm text-exam-muted transition-all"
          >
            <span className="flex items-center gap-2 font-medium">
              <span>⚙️</span>
              <span>AI Settings</span>
              <span className="text-xs font-normal">(optional — for hints & AI vision)</span>
            </span>
            <span className="flex items-center gap-2">
              {state.settings.geminiApiKey && (
                <span className="text-brand-teal text-xs font-medium">✓ Key saved</span>
              )}
              <span className="text-exam-muted text-xs">{showAiSettings ? '▲' : '▼'}</span>
            </span>
          </button>

          {showAiSettings && (
            <div className="mt-2 bg-exam-surface rounded-2xl p-5 border border-exam-border space-y-4">
              <div>
                <label className="block text-sm font-medium text-exam-muted mb-2">
                  Gemini API Key <span className="text-exam-border text-xs">(optional)</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={localKey}
                    onChange={(e) => setLocalKey(e.target.value)}
                    placeholder="AIzaSy..."
                    className="flex-1 bg-exam-card border border-exam-border rounded-xl px-4 py-2.5 text-exam-text placeholder-exam-muted focus:outline-none focus:border-brand-purple text-sm font-mono transition-colors"
                  />
                  <button
                    onClick={() => updateSettings({ geminiApiKey: localKey })}
                    className="px-4 py-2.5 bg-brand-purple hover:bg-brand-purple-dark text-white rounded-xl text-sm font-semibold transition-colors"
                  >
                    Save
                  </button>
                </div>
                {state.settings.geminiApiKey && (
                  <p className="text-brand-teal text-xs mt-2">✓ API key saved</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-exam-muted mb-2">Model</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      list="upload-model-suggestions"
                      value={localModel}
                      onChange={(e) => setLocalModel(e.target.value)}
                      className="flex-1 bg-exam-card border border-exam-border rounded-xl px-3 py-2.5 text-exam-text focus:outline-none focus:border-brand-purple text-xs font-mono transition-colors"
                    />
                    <button
                      onClick={() => updateSettings({ defaultModel: localModel.trim() || 'gemini-3.8-flash' })}
                      className="px-3 py-2.5 bg-brand-purple hover:bg-brand-purple-dark text-white rounded-xl text-xs font-semibold transition-colors"
                    >
                      Save
                    </button>
                  </div>
                  <datalist id="upload-model-suggestions">
                    <option value="gemini-3.8-flash" />
                    <option value="gemini-2.0-flash" />
                    <option value="gemini-1.5-flash" />
                  </datalist>
                </div>
                <div>
                  <label className="block text-sm font-medium text-exam-muted mb-2">Fallback Model</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      list="upload-fallback-model-suggestions"
                      value={localFallbackModel}
                      onChange={(e) => setLocalFallbackModel(e.target.value)}
                      className="flex-1 bg-exam-card border border-exam-border rounded-xl px-3 py-2.5 text-exam-text focus:outline-none focus:border-brand-purple text-xs font-mono transition-colors"
                    />
                    <button
                      onClick={() => updateSettings({ fallbackModel: localFallbackModel.trim() || 'gemini-2.0-flash' })}
                      className="px-3 py-2.5 bg-brand-purple hover:bg-brand-purple-dark text-white rounded-xl text-xs font-semibold transition-colors"
                    >
                      Save
                    </button>
                  </div>
                  <datalist id="upload-fallback-model-suggestions">
                    <option value="gemini-2.0-flash" />
                    <option value="gemini-1.5-flash" />
                    <option value="gemini-3.8-flash" />
                  </datalist>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Feature Pills */}
        <div className="flex flex-wrap justify-center gap-2">
          {[
            { icon: '⚡', label: 'Zero API calls for PDFs' },
            { icon: '🔒', label: 'All data stays local' },
            { icon: '🎯', label: 'JEE Advanced marking' },
            { icon: '📐', label: '2-column auto-detect' },
          ].map((f) => (
            <div key={f.label} className="flex items-center gap-1.5 text-xs text-exam-muted bg-exam-surface border border-exam-border px-3 py-1.5 rounded-full">
              <span>{f.icon}</span> {f.label}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
