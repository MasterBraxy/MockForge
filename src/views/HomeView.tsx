// ============================================================
// Home View – Modern SaaS design with MockForge branding
// ============================================================

import React, { useEffect, useState } from 'react';
import { useAppContext } from '../context/AppContext';
import { getAllPapers, getPaper, getSessionByPaper, deletePaper } from '../services/dbService';
import { PaperMetadata } from '../types';

export default function HomeView() {
  const { dispatch, updateSettings, state } = useAppContext();
  const [papers, setPapers] = useState<PaperMetadata[]>([]);
  const [showSettings, setShowSettings] = useState(false);
  const [localKey, setLocalKey] = useState(state.settings.geminiApiKey);
  const [localModel, setLocalModel] = useState(state.settings.defaultModel || 'gemini-3.8-flash');
  const [localFallbackModel, setLocalFallbackModel] = useState(state.settings.fallbackModel || 'gemini-2.0-flash');

  useEffect(() => {
    setLocalKey(state.settings.geminiApiKey);
    setLocalModel(state.settings.defaultModel || 'gemini-3.8-flash');
    setLocalFallbackModel(state.settings.fallbackModel || 'gemini-2.0-flash');
  }, [state.settings.geminiApiKey, state.settings.defaultModel, state.settings.fallbackModel]);

  useEffect(() => {
    getAllPapers().then(setPapers);
  }, []);

  const startNew = () => dispatch({ type: 'SET_VIEW', view: 'UPLOAD' });

  const resumePaper = async (paper: PaperMetadata) => {
    const session = await getSessionByPaper(paper.id);
    dispatch({ type: 'SET_PAPER', paper });
    if (session) {
      dispatch({ type: 'SET_SESSION', session });
      dispatch({ type: 'SET_VIEW', view: 'EXAM' });
    } else {
      dispatch({ type: 'SET_VIEW', view: 'PRE_TEST_REVIEW' });
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this paper and all its data?')) return;
    await deletePaper(id);
    setPapers((prev) => prev.filter((p) => p.id !== id));
  };

  const examTypeBadge: Record<string, string> = {
    JEE_ADVANCED: 'JEE Advanced',
    JEE_MAIN: 'JEE Main',
    COACHING: 'Coaching',
    CUSTOM: 'Custom',
  };

  const subjectColor: Record<string, string> = {
    Physics: 'text-brand-purple bg-brand-purple/10 border-brand-purple/30',
    Chemistry: 'text-brand-teal bg-brand-teal/10 border-brand-teal/30',
    Mathematics: 'text-blue-400 bg-blue-400/10 border-blue-400/30',
    Maths: 'text-blue-400 bg-blue-400/10 border-blue-400/30',
  };

  return (
    <div className="min-h-screen bg-exam-bg text-exam-text flex flex-col">
      {/* Top Navigation */}
      <nav className="bg-exam-surface border-b border-exam-border px-6 py-4 flex items-center justify-between sticky top-0 z-50 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-brand flex items-center justify-center shadow-glow-purple">
            <span className="text-white font-bold text-sm">M</span>
          </div>
          <span className="text-xl font-bold text-white tracking-tight">MockForge</span>
          <span className="hidden sm:inline text-xs text-exam-muted bg-exam-card px-2.5 py-1 rounded-full border border-exam-border">
            JEE CBT Simulator
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowSettings(!showSettings)}
            className={`px-3 py-2 rounded-lg text-sm font-medium transition-all border ${
              showSettings
                ? 'bg-brand-purple/20 border-brand-purple/50 text-brand-purple'
                : 'bg-exam-card border-exam-border text-exam-muted hover:text-exam-text hover:border-exam-accent'
            }`}
          >
            ⚙️ Settings
          </button>
          <button
            onClick={startNew}
            className="px-5 py-2.5 rounded-xl font-semibold text-sm text-white transition-all shadow-brand-purple hover:shadow-glow-purple hover:scale-105 active:scale-95"
            style={{ background: 'linear-gradient(135deg, #6C63FF, #8B84FF)' }}
          >
            + New Test
          </button>
        </div>
      </nav>

      <div className="flex-1 p-6 max-w-5xl mx-auto w-full space-y-6">
        {/* Settings Panel */}
        {showSettings && (
          <div className="bg-exam-surface rounded-2xl border border-exam-border p-6 space-y-4 shadow-card">
            <h3 className="font-bold text-exam-text text-lg flex items-center gap-2">
              <span className="text-brand-purple">⚙️</span> AI Settings
              <span className="text-xs font-normal text-exam-muted ml-2">(optional — required only for phone photo AI & hints)</span>
            </h3>
            <div>
              <label className="block text-sm font-medium text-exam-muted mb-2">Gemini API Key</label>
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
                <p className="text-brand-teal text-xs mt-2 flex items-center gap-1">
                  <span>✓</span> API key saved
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-exam-muted mb-2">Primary Model</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    list="home-model-suggestions"
                    value={localModel}
                    onChange={(e) => setLocalModel(e.target.value)}
                    className="flex-1 bg-exam-card border border-exam-border rounded-xl px-4 py-2.5 text-exam-text focus:outline-none focus:border-brand-purple text-sm font-mono transition-colors"
                  />
                  <button
                    onClick={() => updateSettings({ defaultModel: localModel.trim() || 'gemini-3.8-flash' })}
                    className="px-4 py-2.5 bg-brand-purple hover:bg-brand-purple-dark text-white rounded-xl text-sm font-semibold transition-colors"
                  >
                    Save
                  </button>
                </div>
                <datalist id="home-model-suggestions">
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
                    list="home-fallback-model-suggestions"
                    value={localFallbackModel}
                    onChange={(e) => setLocalFallbackModel(e.target.value)}
                    className="flex-1 bg-exam-card border border-exam-border rounded-xl px-4 py-2.5 text-exam-text focus:outline-none focus:border-brand-purple text-sm font-mono transition-colors"
                  />
                  <button
                    onClick={() => updateSettings({ fallbackModel: localFallbackModel.trim() || 'gemini-2.0-flash' })}
                    className="px-4 py-2.5 bg-brand-purple hover:bg-brand-purple-dark text-white rounded-xl text-sm font-semibold transition-colors"
                  >
                    Save
                  </button>
                </div>
                <datalist id="home-fallback-model-suggestions">
                  <option value="gemini-2.0-flash" />
                  <option value="gemini-1.5-flash" />
                  <option value="gemini-3.8-flash" />
                </datalist>
              </div>
            </div>
          </div>
        )}

        {papers.length === 0 ? (
          /* Hero / Empty State */
          <div className="flex flex-col items-center justify-center py-16 text-center">
            {/* Glowing orb */}
            <div className="relative mb-10">
              <div className="w-28 h-28 rounded-3xl bg-gradient-brand flex items-center justify-center shadow-brand-purple text-5xl animate-float">
                📄
              </div>
              <div className="absolute -top-2 -right-2 w-8 h-8 rounded-full bg-brand-teal flex items-center justify-center text-white text-sm font-bold shadow-glow-teal">
                ✦
              </div>
            </div>

            <h1 className="text-4xl font-black text-white mb-3 tracking-tight">
              Welcome to{' '}
              <span style={{ background: 'linear-gradient(135deg, #6C63FF, #2EC4B6)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                MockForge
              </span>
            </h1>
            <p className="text-exam-muted text-lg mb-10 max-w-md leading-relaxed">
              Upload any JEE / coaching question paper PDF and get a fully-featured CBT exam — 100% offline, no data leaves your device.
            </p>

            <button
              onClick={startNew}
              className="group flex items-center gap-3 px-10 py-4 rounded-2xl text-white font-bold text-lg transition-all shadow-brand-purple hover:shadow-glow-purple hover:scale-105 active:scale-95"
              style={{ background: 'linear-gradient(135deg, #6C63FF, #8B84FF)' }}
            >
              <span>Upload Question Paper</span>
              <span className="group-hover:translate-x-1 transition-transform">→</span>
            </button>

            {/* Feature Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-16 w-full max-w-2xl">
              {[
                { icon: '⚡', color: 'brand-purple', title: '100% Offline', desc: 'Runs entirely in browser. Zero hotspot required.' },
                { icon: '🔍', color: 'brand-teal', title: 'Smart Slicing', desc: 'Detects questions automatically in any PDF layout.' },
                { icon: '📊', color: 'blue-400', title: 'JEE Accurate', desc: 'Exact partial marking, ranges & numerical grading.' },
              ].map((f) => (
                <div
                  key={f.title}
                  className="bg-exam-surface border border-exam-border rounded-2xl p-5 text-left hover:border-brand-purple/40 transition-all hover:shadow-card group"
                >
                  <div className="text-2xl mb-3">{f.icon}</div>
                  <div className="text-sm font-bold text-exam-text mb-1">{f.title}</div>
                  <div className="text-xs text-exam-muted leading-relaxed">{f.desc}</div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* Paper List */
          <div className="space-y-5">
            {/* Header Row */}
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-white">Your Papers</h2>
                <p className="text-exam-muted text-sm mt-0.5">{papers.length} paper{papers.length !== 1 ? 's' : ''} saved locally</p>
              </div>
              <button
                onClick={startNew}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-white font-semibold text-sm transition-all shadow-brand-purple hover:shadow-glow-purple hover:scale-105 active:scale-95"
                style={{ background: 'linear-gradient(135deg, #6C63FF, #8B84FF)' }}
              >
                <span>+</span> New Test
              </button>
            </div>

            {/* Paper Cards */}
            {papers.map((paper) => (
              <div
                key={paper.id}
                className="bg-exam-surface rounded-2xl border border-exam-border p-5 flex items-center gap-5 hover:border-brand-purple/40 hover:shadow-card transition-all group"
              >
                {/* Icon */}
                <div className="w-12 h-12 rounded-xl bg-brand-purple/15 border border-brand-purple/30 flex items-center justify-center text-xl flex-shrink-0">
                  📋
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <h3 className="font-bold text-white text-base truncate">{paper.title}</h3>
                  <div className="flex flex-wrap items-center gap-2 mt-1.5">
                    <span className="text-xs bg-brand-purple/15 text-brand-purple border border-brand-purple/30 px-2 py-0.5 rounded-full font-medium">
                      {examTypeBadge[paper.examType] || paper.examType}
                    </span>
                    <span className="text-exam-muted text-xs">{paper.totalQuestions}Q</span>
                    <span className="text-exam-muted text-xs">·</span>
                    <span className="text-exam-muted text-xs">{paper.durationMinutes} min</span>
                    {paper.subjects.map((s) => (
                      <span
                        key={s.name}
                        className={`text-xs border px-2 py-0.5 rounded-full font-medium ${subjectColor[s.name] || 'text-exam-muted border-exam-border'}`}
                      >
                        {s.name.slice(0, 4)}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    onClick={() => handleDelete(paper.id)}
                    className="w-9 h-9 flex items-center justify-center rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 hover:border-red-500/40 transition-all text-sm"
                    title="Delete paper"
                  >
                    🗑
                  </button>
                  <button
                    onClick={() => resumePaper(paper)}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-white font-semibold text-sm transition-all shadow-brand-purple hover:shadow-glow-purple hover:scale-105 active:scale-95"
                    style={{ background: 'linear-gradient(135deg, #6C63FF, #8B84FF)' }}
                  >
                    Open <span className="group-hover:translate-x-0.5 transition-transform">→</span>
                  </button>
                </div>
              </div>
            ))}

            {/* Stats Banner */}
            <div className="grid grid-cols-3 gap-4 mt-2">
              {[
                { label: 'Papers Saved', value: papers.length, color: 'brand-purple' },
                { label: 'Total Questions', value: papers.reduce((a, p) => a + p.totalQuestions, 0), color: 'brand-teal' },
                { label: 'Time Available', value: `${papers.reduce((a, p) => a + p.durationMinutes, 0)} min`, color: 'blue-400' },
              ].map((s) => (
                <div key={s.label} className="bg-exam-surface border border-exam-border rounded-xl p-4 text-center">
                  <div className="text-2xl font-black text-white">{s.value}</div>
                  <div className="text-xs text-exam-muted mt-1">{s.label}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <footer className="border-t border-exam-border px-6 py-4 flex items-center justify-between text-xs text-exam-muted">
        <span>© 2024 MockForge · 100% Offline · No data leaves your device</span>
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-brand-teal animate-pulse-slow" />
          <span>Offline Ready</span>
        </div>
      </footer>
    </div>
  );
}
