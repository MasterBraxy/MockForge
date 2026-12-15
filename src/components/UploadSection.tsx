// ============================================================
// Upload Section — Embedded directly on Homepage after Hero
// Supports Digital PDFs, Scanned Sheets, Phone Photos & .mockforge.json
// ============================================================

import React, { useCallback, useRef, useState } from 'react';
import { useAppContext } from '../context/AppContext';
import { processUploadedFiles } from '../services/paperWorkflow';
import { UPLOAD_PAPER_PRESET_CHOICES, UploadPaperPresetId } from '../services/localPaperParser';

export default function UploadSection() {
  const { state, dispatch, updateSettings, refreshPapers } = useAppContext();
  const [isDragging, setIsDragging] = useState(false);
  const [selectedPreset, setSelectedPreset] = useState<UploadPaperPresetId>('auto');
  const [autoFixWithAi, setAutoFixWithAi] = useState(true);
  const [useAiVision, setUseAiVision] = useState(false);
  const [saveDirectToTests, setSaveDirectToTests] = useState(false);
  const [showAiSettings, setShowAiSettings] = useState(false);
  const [localKey, setLocalKey] = useState(state.settings.geminiApiKey);
  const [localModel, setLocalModel] = useState(state.settings.defaultModel || 'gemini-3.8-flash');
  const [localFallbackModel, setLocalFallbackModel] = useState(state.settings.fallbackModel || '');
  const fileRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    setLocalKey(state.settings.geminiApiKey);
    setLocalModel(state.settings.defaultModel || 'gemini-3.8-flash');
    setLocalFallbackModel(state.settings.fallbackModel || '');
  }, [state.settings.geminiApiKey, state.settings.defaultModel, state.settings.fallbackModel]);

  const handleFiles = useCallback(
    async (fileList: FileList | File[]) => {
      await processUploadedFiles(
        fileList,
        state.settings,
        {
          useAiVision,
          preferredPresetId: selectedPreset,
          autoFixWithAi: autoFixWithAi && Boolean(state.settings.geminiApiKey?.trim()),
          destinationAfterSlice: saveDirectToTests ? 'TESTS' : 'PRE_TEST_REVIEW',
        },
        {
          onStart: (initialMsg) => {
            dispatch({ type: 'SET_VIEW', view: 'PROCESSING' });
            dispatch({ type: 'SET_PROGRESS', pct: 0, msg: initialMsg });
          },
          onProgress: (pct, msg) => {
            dispatch({ type: 'SET_PROGRESS', pct, msg });
          },
          onComplete: (paper, nextView) => {
            refreshPapers();
            dispatch({ type: 'SET_PAPER', paper });
            dispatch({ type: 'SET_VIEW', view: nextView });
          },
          onError: (msg) => {
            console.error('Error slicing paper:', msg);
            alert(
              `Error processing paper:\n\n${msg}\n\nPlease check that the file is a valid question paper PDF, image, or .mockforge.json pack.`
            );
            dispatch({ type: 'SET_VIEW', view: 'HOME', scrollTarget: 'upload' });
          },
        }
      );
    },
    [autoFixWithAi, dispatch, refreshPapers, saveDirectToTests, selectedPreset, state.settings, useAiVision]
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
    <section
      id="upload-section"
      className="scroll-mt-24 py-16 px-4 sm:px-6 max-w-5xl mx-auto w-full"
    >
      {/* Section Container */}
      <div className="relative rounded-3xl card-elevated p-6 sm:p-10 overflow-hidden">
        {/* Sweeping architectural champagne-slate radial glow */}
        <div
          className="pointer-events-none -top-24 -right-24 absolute w-80 h-80 rounded-full opacity-25 blur-3xl"
          style={{ background: 'radial-gradient(circle, #E5C4A6 0%, #B58863 45%, transparent 72%)' }}
        />
        <div
          className="pointer-events-none -bottom-24 -left-24 absolute w-72 h-72 rounded-full opacity-25 blur-3xl"
          style={{ background: 'radial-gradient(circle, #3D4D55 0%, transparent 70%)' }}
        />

        <div className="relative z-10 max-w-2xl mx-auto space-y-6">
          {/* Header */}
          <div className="text-center space-y-2">
            <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand-teal bg-brand-teal/10 border border-brand-teal/25 px-3 py-1 rounded-full">
              ⚡ Upload & Slice Locally
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-exam-text tracking-tight">
              Add a New Paper to Your Database
            </h2>
            <p className="text-exam-muted text-sm sm:text-base">
              Drop any coaching / NTA PDF, phone photos, or a <code className="text-brand-purple-light">.mockforge.json</code> test pack — sliced at 2.5× DPI right in your browser.
            </p>
          </div>

          {/* Step 1: Paper Format Selector */}
          <div className="card-inset rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-exam-muted">
                Paper Pattern & Question Count
              </span>
              <span className="text-[11px] text-brand-teal font-medium">
                {UPLOAD_PAPER_PRESET_CHOICES.find((c) => c.id === selectedPreset)?.shortDesc}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {UPLOAD_PAPER_PRESET_CHOICES.map((preset) => {
                const active = selectedPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setSelectedPreset(preset.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                      active
                        ? 'bg-brand-purple/25 text-brand-purple-light border-brand-purple shadow-glow-purple'
                        : 'bg-exam-surface/70 text-exam-muted border-exam-border hover:text-exam-text hover:border-brand-purple/40'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Drop Zone */}
          <div
            className={`w-full border-2 border-dashed rounded-2xl p-8 sm:p-10 text-center cursor-pointer transition-all duration-200 ${
              isDragging
                ? 'border-brand-purple bg-brand-purple/10 shadow-brand-purple scale-[1.01]'
                : 'border-white/15 card-inset hover:border-brand-purple/60'
            }`}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={onDrop}
            onClick={() => fileRef.current?.click()}
          >
            <div className="flex justify-center gap-3 mb-4">
              <div className="w-14 h-14 rounded-2xl bg-brand-purple/20 border border-brand-purple/35 flex items-center justify-center text-2xl shadow-glow-purple">
                📄
              </div>
              <div className="w-14 h-14 rounded-2xl bg-brand-teal/20 border border-brand-teal/35 flex items-center justify-center text-2xl shadow-glow-teal">
                📸
              </div>
            </div>
            <p className="text-exam-text font-bold text-lg mb-1">
              {isDragging ? 'Drop your paper right here!' : 'Drop your exam PDF or phone photos'}
            </p>
            <p className="text-exam-muted text-sm">
              or <span className="text-brand-purple-light font-semibold underline decoration-brand-purple/50 underline-offset-4">click to browse</span> — Digital PDFs, Scanned Sheets, Photos & Test Packs
            </p>
            <p className="text-exam-muted text-xs mt-3 opacity-80">
              PW · Allen · Resonance · FIITJEE · NTA · .mockforge.json
            </p>
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,image/*,.json,.mockforge.json"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) handleFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </div>

          {/* Toggles Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Save Directly to Tests DB Toggle */}
            <label className="flex items-center gap-3 bg-exam-card/80 border border-exam-border rounded-xl px-3.5 py-3 cursor-pointer hover:border-brand-teal/40 transition-colors">
              <div
                className={`relative w-10 h-6 rounded-full transition-colors flex-shrink-0 ${
                  saveDirectToTests ? 'bg-brand-teal' : 'bg-exam-border'
                }`}
              >
                <div
                  className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-all ${
                    saveDirectToTests ? 'left-5' : 'left-1'
                  }`}
                />
              </div>
              <input
                type="checkbox"
                checked={saveDirectToTests}
                onChange={(e) => setSaveDirectToTests(e.target.checked)}
                className="sr-only"
              />
              <div className="flex-1 min-w-0">
                <span className="text-xs sm:text-sm font-semibold text-exam-text block">Save straight to Tests</span>
                <span className="text-[11px] text-exam-muted block truncate">
                  {saveDirectToTests ? 'Opens Tests DB after slicing' : 'Review crops & scheme first'}
                </span>
              </div>
            </label>

            {/* Instant AI Auto-Heal Toggle */}
            <label className="flex items-center gap-3 bg-exam-card/80 border border-exam-border rounded-xl px-3.5 py-3 cursor-pointer hover:border-brand-purple/40 transition-colors">
              <div
                className={`relative w-10 h-6 rounded-full transition-colors flex-shrink-0 ${
                  autoFixWithAi && state.settings.geminiApiKey ? 'bg-brand-teal' : autoFixWithAi ? 'bg-amber-500/80' : 'bg-exam-border'
                }`}
              >
                <div
                  className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-all ${
                    autoFixWithAi ? 'left-5' : 'left-1'
                  }`}
                />
              </div>
              <input
                type="checkbox"
                checked={autoFixWithAi}
                onChange={(e) => {
                  const next = e.target.checked;
                  setAutoFixWithAi(next);
                  if (next && !state.settings.geminiApiKey.trim()) {
                    setShowAiSettings(true);
                  }
                }}
                className="sr-only"
              />
              <div className="flex-1 min-w-0">
                <span className="text-xs sm:text-sm font-semibold text-exam-text block">✨ Auto-Heal on Upload</span>
                <span className="text-[11px] text-exam-muted block truncate">
                  {state.settings.geminiApiKey.trim()
                    ? autoFixWithAi
                      ? 'Auto-fixes missing/flagged pages'
                      : 'Manual AI fix in Review only'
                    : 'Add API key below to enable'}
                </span>
              </div>
            </label>

            {/* AI Vision Toggle */}
            <label className="flex items-center gap-3 bg-exam-card/80 border border-exam-border rounded-xl px-3.5 py-3 cursor-pointer hover:border-brand-purple/40 transition-colors">
              <div
                className={`relative w-10 h-6 rounded-full transition-colors flex-shrink-0 ${
                  useAiVision ? 'bg-brand-purple' : 'bg-exam-border'
                }`}
              >
                <div
                  className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-all ${
                    useAiVision ? 'left-5' : 'left-1'
                  }`}
                />
              </div>
              <input
                type="checkbox"
                checked={useAiVision}
                onChange={(e) => setUseAiVision(e.target.checked)}
                className="sr-only"
              />
              <div className="flex-1 min-w-0">
                <span className="text-xs sm:text-sm font-semibold text-exam-text block">Full Gemini AI Vision</span>
                <span className="text-[11px] text-exam-muted block truncate">
                  For crooked phone photos (slower)
                </span>
              </div>
            </label>
          </div>

          {/* Collapsible Optional AI Settings */}
          <div className="w-full">
            <button
              type="button"
              onClick={() => setShowAiSettings((prev) => !prev)}
              className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-exam-card/60 border border-exam-border hover:border-brand-purple/40 text-sm text-exam-muted transition-all"
            >
              <span className="flex items-center gap-2 font-medium">
                <span>⚙</span>
                <span>Optional AI Vision Settings</span>
                <span className="text-xs font-normal hidden sm:inline">(not needed for PDFs)</span>
              </span>
              <span className="flex items-center gap-2">
                {state.settings.geminiApiKey && (
                  <span className="text-brand-teal text-xs font-medium">✓ Key saved</span>
                )}
                <span className="text-exam-muted text-xs">{showAiSettings ? '▲' : '▼'}</span>
              </span>
            </button>

            {showAiSettings && (
              <div className="mt-2 bg-exam-card rounded-2xl p-5 border border-exam-border space-y-4">
                <div>
                  <label className="block text-sm font-medium text-exam-muted mb-2">
                    Gemini API Key <span className="text-xs opacity-60">(optional)</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={localKey}
                      onChange={(e) => setLocalKey(e.target.value)}
                      placeholder="AIzaSy..."
                      className="flex-1 bg-exam-surface border border-exam-border rounded-xl px-4 py-2.5 text-exam-text placeholder-exam-muted focus:outline-none focus:border-brand-purple text-sm font-mono transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => updateSettings({ geminiApiKey: localKey })}
                      className="px-4 py-2.5 bg-brand-purple hover:bg-brand-purple-dark text-white rounded-xl text-sm font-semibold transition-colors"
                    >
                      Save
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-exam-muted mb-2">Model</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        list="upload-model-suggestions"
                        value={localModel}
                        onChange={(e) => setLocalModel(e.target.value)}
                        className="flex-1 bg-exam-surface border border-exam-border rounded-xl px-3 py-2 text-exam-text focus:outline-none focus:border-brand-purple text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => updateSettings({ defaultModel: localModel.trim() || 'gemini-3.8-flash' })}
                        className="px-3 py-2 bg-brand-purple hover:bg-brand-purple-dark text-white rounded-xl text-xs font-semibold"
                      >
                        Save
                      </button>
                    </div>
                    <datalist id="upload-model-suggestions">
                      <option value="gemini-3.8-flash" />
                      <option value="gemini-3.8-pro" />
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-exam-muted mb-2">Fallback Model <span className="text-xs opacity-60">(optional)</span></label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        list="upload-fallback-model-suggestions"
                        value={localFallbackModel}
                        placeholder="gemini-3.8-flash"
                        onChange={(e) => setLocalFallbackModel(e.target.value)}
                        className="flex-1 bg-exam-surface border border-exam-border rounded-xl px-3 py-2 text-exam-text focus:outline-none focus:border-brand-purple text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => updateSettings({ fallbackModel: localFallbackModel.trim() })}
                        className="px-3 py-2 bg-brand-purple hover:bg-brand-purple-dark text-white rounded-xl text-xs font-semibold"
                      >
                        Save
                      </button>
                    </div>
                    <datalist id="upload-fallback-model-suggestions">
                      <option value="gemini-3.8-flash" />
                      <option value="gemini-3.8-pro" />
                    </datalist>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Feature Pills */}
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            {[
              { icon: '⚡', label: 'Zero API calls for PDFs' },
              { icon: '💾', label: 'Auto-saved to Tests DB' },
              { icon: '🎯', label: 'JEE Advanced marking' },
              { icon: '📐', label: '2-column auto-detect' },
            ].map((f) => (
              <div
                key={f.label}
                className="flex items-center gap-1.5 text-xs text-exam-muted bg-exam-bg/70 border border-exam-border px-3 py-1.5 rounded-full"
              >
                <span>{f.icon}</span> {f.label}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
