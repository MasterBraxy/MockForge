// ============================================================
// Shared Modern SaaS Navbar (FlowStack-inspired)
// Links: Home · Upload · Tests (with live unattempted count)
// ============================================================

import React, { useEffect, useState } from 'react';
import { useAppContext } from '../context/AppContext';
import { getAllPapers, getAllResults, getAllSessions } from '../services/dbService';

interface NavbarProps {
  activeNav?: 'HOME' | 'UPLOAD' | 'TESTS';
}

export default function Navbar({ activeNav = 'HOME' }: NavbarProps) {
  const { state, dispatch, updateSettings } = useAppContext();
  const [unattemptedCount, setUnattemptedCount] = useState(0);
  const [totalPapersCount, setTotalPapersCount] = useState(0);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [localKey, setLocalKey] = useState(state.settings.geminiApiKey);
  const [localCandidateName, setLocalCandidateName] = useState(state.settings.candidateName || 'Candidate');
  const [localModel, setLocalModel] = useState(state.settings.defaultModel || 'gemini-3.8-flash');
  const [localFallbackModel, setLocalFallbackModel] = useState(state.settings.fallbackModel || '');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setLocalKey(state.settings.geminiApiKey);
    setLocalCandidateName(state.settings.candidateName || 'Candidate');
    setLocalModel(state.settings.defaultModel || 'gemini-3.8-flash');
    setLocalFallbackModel(state.settings.fallbackModel || '');
  }, [
    state.settings.geminiApiKey,
    state.settings.candidateName,
    state.settings.defaultModel,
    state.settings.fallbackModel,
  ]);

  useEffect(() => {
    Promise.all([getAllPapers(), getAllSessions(), getAllResults()])
      .then(([papers, sessions, results]) => {
        setTotalPapersCount(papers.length);
        const activePaperIds = new Set(sessions.filter((s) => !s.submittedAt).map((s) => s.paperId));
        const resultPaperIds = new Set(results.map((r) => r.paperId));
        const unattempted = papers.filter(
          (p) => p.paperStatus !== 'UPCOMING' && !activePaperIds.has(p.id) && !resultPaperIds.has(p.id)
        ).length;
        setUnattemptedCount(unattempted);
      })
      .catch(console.error);
  }, [state.papersVersion, state.view]);

  const goHome = () => {
    if (state.view === 'HOME') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      dispatch({ type: 'SET_VIEW', view: 'HOME' });
      window.scrollTo({ top: 0 });
    }
  };

  const goUpload = () => {
    if (state.view === 'HOME') {
      document.getElementById('upload-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      dispatch({ type: 'SET_VIEW', view: 'HOME', scrollTarget: 'upload' });
    }
  };

  const goTests = () => {
    dispatch({ type: 'SET_VIEW', view: 'TESTS' });
    window.scrollTo({ top: 0 });
  };

  const handleSaveAllSettings = () => {
    updateSettings({
      candidateName: localCandidateName.trim() || 'Candidate',
      geminiApiKey: localKey.trim(),
      defaultModel: localModel.trim() || 'gemini-3.8-flash',
      fallbackModel: localFallbackModel.trim(),
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <>
      <nav className="sticky top-0 z-40 border-b border-white/10 bg-[#0B1920]/90 backdrop-blur-md shadow-[0_8px_28px_rgba(4,10,14,0.42)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Brand Logo */}
          <button
            type="button"
            onClick={goHome}
            className="flex items-center gap-2.5 group focus:outline-none"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-brand flex items-center justify-center shadow-glow-purple group-hover:scale-105 transition-transform">
              <svg className="w-5 h-5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-lg sm:text-xl font-extrabold text-exam-text tracking-tight">
                Mock<span className="text-brand-purple-light">Forge</span>
              </span>
              <span className="hidden lg:inline-flex items-center gap-1.5 text-[11px] font-medium text-brand-teal bg-brand-teal/10 border border-brand-teal/25 px-2.5 py-0.5 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-brand-teal animate-pulse" />
                Offline DB
              </span>
            </div>
          </button>

          {/* Primary Center Links: Home · Upload · Tests */}
          <div className="flex items-center gap-1 sm:gap-1.5 bg-exam-surface/90 border border-exam-border p-1 rounded-xl">
              <button
                type="button"
                onClick={goHome}
                className={`px-3 sm:px-4 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                  activeNav === 'HOME'
                    ? 'bg-brand-purple text-[#161616] shadow-glow-purple'
                    : 'text-exam-muted hover:text-exam-text'
                }`}
              >
                Home
              </button>

              <button
                type="button"
                onClick={goUpload}
                className={`px-3 sm:px-4 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all flex items-center gap-1.5 ${
                  activeNav === 'UPLOAD'
                    ? 'bg-brand-purple text-[#161616] shadow-glow-purple'
                    : 'text-exam-muted hover:text-exam-text'
                }`}
              >
                <span>Upload</span>
              </button>

              <button
                type="button"
                onClick={goTests}
                className={`px-3 sm:px-4 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all flex items-center gap-1.5 ${
                  activeNav === 'TESTS'
                    ? 'bg-brand-purple text-[#161616] shadow-glow-purple'
                    : 'text-exam-muted hover:text-exam-text'
                }`}
              >
              <span>Tests</span>
              {totalPapersCount > 0 && (
                <span
                  className={`text-[11px] px-1.5 py-0.2 rounded-full font-bold ${
                    activeNav === 'TESTS'
                      ? 'bg-white/20 text-white'
                      : unattemptedCount > 0
                      ? 'bg-brand-teal/20 text-brand-teal border border-brand-teal/30'
                      : 'bg-exam-card text-exam-muted'
                  }`}
                  title={unattemptedCount > 0 ? `${unattemptedCount} ready & unattempted` : `${totalPapersCount} saved`}
                >
                  {unattemptedCount > 0 ? unattemptedCount : totalPapersCount}
                </span>
              )}
            </button>
          </div>

          {/* Right Utility Actions */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSettingsModal(true)}
              className="p-2 sm:px-3 sm:py-2 rounded-xl text-xs font-medium bg-exam-surface border border-exam-border text-exam-muted hover:text-exam-text hover:border-brand-purple/50 transition-all flex items-center gap-1.5"
              title="AI & Display Settings"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
              <span className="hidden md:inline">Settings</span>
              {state.settings.geminiApiKey && (
                <span className="w-1.5 h-1.5 rounded-full bg-brand-teal" title="API Key configured" />
              )}
            </button>

            <button
              type="button"
              onClick={goTests}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-[#161616] bg-gradient-purple shadow-glow-purple hover:brightness-110 transition-all"
            >
              <span>Start a Test</span>
              <span>→</span>
            </button>
          </div>
        </div>
      </nav>

      {/* Settings Modal */}
      {showSettingsModal && (
        <div className="modal-overlay p-4" onClick={() => setShowSettingsModal(false)}>
          <div
            className="bg-exam-surface border border-exam-border rounded-2xl w-full max-w-lg p-6 space-y-5 shadow-card-hover"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-exam-border">
              <div>
                <h3 className="font-bold text-exam-text text-lg flex items-center gap-2">
                  <span className="text-brand-purple-light">⚙</span> Preferences & AI Settings
                </h3>
                <p className="text-xs text-exam-muted mt-0.5">
                  Optional — PDF slicing & exam mode run 100% offline without an API key.
                </p>
              </div>
              <button
                onClick={() => setShowSettingsModal(false)}
                className="text-exam-muted hover:text-exam-text text-lg px-2 py-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-exam-muted uppercase tracking-wide mb-1.5">
                  Candidate Display Name (shown on Exam &amp; Instructions)
                </label>
                <input
                  type="text"
                  value={localCandidateName}
                  onChange={(e) => setLocalCandidateName(e.target.value)}
                  placeholder="Candidate"
                  maxLength={32}
                  className="w-full bg-exam-card border border-exam-border rounded-xl px-4 py-2 text-exam-text placeholder-exam-muted focus:outline-none focus:border-brand-purple text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-exam-muted uppercase tracking-wide mb-1.5">
                  Gemini API Key (optional: phone photos & AI solutions)
                </label>
                <input
                  type="password"
                  value={localKey}
                  onChange={(e) => setLocalKey(e.target.value)}
                  placeholder="AIzaSy..."
                  className="w-full bg-exam-card border border-exam-border rounded-xl px-4 py-2.5 text-exam-text placeholder-exam-muted focus:outline-none focus:border-brand-purple text-sm font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-exam-muted uppercase tracking-wide mb-1.5">
                    Primary Model
                  </label>
                  <input
                    type="text"
                    list="nav-model-suggestions"
                    value={localModel}
                    onChange={(e) => setLocalModel(e.target.value)}
                    className="w-full bg-exam-card border border-exam-border rounded-xl px-3 py-2 text-exam-text focus:outline-none focus:border-brand-purple text-xs font-mono"
                  />
                  <datalist id="nav-model-suggestions">
                    <option value="gemini-3.8-flash" />
                    <option value="gemini-3.8-pro" />
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-exam-muted uppercase tracking-wide mb-1.5">
                    Fallback Model <span className="opacity-60 font-normal">(optional)</span>
                  </label>
                  <input
                    type="text"
                    list="nav-fallback-suggestions"
                    value={localFallbackModel}
                    placeholder="gemini-3.8-flash"
                    onChange={(e) => setLocalFallbackModel(e.target.value)}
                    className="w-full bg-exam-card border border-exam-border rounded-xl px-3 py-2 text-exam-text focus:outline-none focus:border-brand-purple text-xs font-mono"
                  />
                  <datalist id="nav-fallback-suggestions">
                    <option value="gemini-3.8-flash" />
                    <option value="gemini-3.8-pro" />
                  </datalist>
                </div>
              </div>

              {/* CBT Exam Interface Mode */}
              <div className="p-3.5 rounded-xl bg-exam-card border border-exam-border space-y-2">
                <div>
                  <span className="text-sm font-medium text-exam-text block">Default CBT Exam Interface</span>
                  <span className="text-xs text-exam-muted">Choose between Modern Dark CBT or Classic Official NTA view</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'DEFAULT', label: 'Modern Dark (Default)', sub: 'Minimal slate & bronze UI' },
                      { id: 'NTA', label: 'NTA Official CBT', sub: 'Classic TCS iON exam layout' },
                    ] as const
                  ).map((mode) => {
                    const active = (state.settings.cbtInterface ?? 'DEFAULT') === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => updateSettings({ cbtInterface: mode.id })}
                        className={`p-2.5 rounded-xl border text-left transition-all ${
                          active
                            ? 'bg-brand-purple/20 border-brand-purple text-exam-text shadow-sm'
                            : 'bg-exam-surface border-exam-border text-exam-muted hover:text-exam-text'
                        }`}
                      >
                        <div className="text-xs font-bold">{mode.label}</div>
                        <div className="text-[10px] opacity-80 mt-0.5">{mode.sub}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Night-mode question inversion toggle */}
              <label className="flex items-center justify-between p-3.5 rounded-xl bg-exam-card border border-exam-border cursor-pointer">
                <div>
                  <span className="text-sm font-medium text-exam-text block">Invert Question Images in Exam</span>
                  <span className="text-xs text-exam-muted">Dark background for white paper crops during night practice</span>
                </div>
                <input
                  type="checkbox"
                  checked={state.settings.invertQuestionImage}
                  onChange={(e) => updateSettings({ invertQuestionImage: e.target.checked })}
                  className="w-4 h-4 accent-brand-purple"
                />
              </label>
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-brand-teal font-medium">
                {savedNotice ? '✓ Settings saved to local DB' : state.settings.geminiApiKey ? '✓ API key configured' : ''}
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => setShowSettingsModal(false)}
                  className="px-4 py-2 rounded-xl border border-exam-border text-sm text-exam-muted hover:text-exam-text"
                >
                  Close
                </button>
                <button
                  onClick={handleSaveAllSettings}
                  className="px-5 py-2 rounded-xl bg-brand-purple hover:bg-brand-purple-dark text-[#161616] text-sm font-bold shadow-glow-purple transition-all"
                >
                  Save Settings
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
