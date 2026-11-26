// ============================================================
// Home View — List past papers, start new test, settings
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

  return (
    <div className="min-h-screen bg-exam-bg text-slate-200 flex flex-col">
      {/* Top Bar */}
      <div className="bg-exam-surface border-b border-exam-border px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-2xl font-bold text-white">🎯 MockForge</span>
          <span className="text-xs text-slate-500 bg-exam-card px-2 py-1 rounded-full">JEE CBT Simulator</span>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() =>
              updateSettings({ theme: state.settings.theme === 'DARK' ? 'LIGHT' : 'DARK' })
            }
            className="px-3 py-2 bg-exam-card border border-exam-border rounded-lg text-sm text-slate-400 hover:text-slate-200"
          >
            {state.settings.theme === 'DARK' ? '☀ Light' : '🌙 Dark'}
          </button>
          <button
            onClick={() => setShowSettings(!showSettings)}
            className="px-3 py-2 bg-exam-card border border-exam-border rounded-lg text-sm text-slate-400 hover:text-slate-200"
          >
            ⚙ Settings
          </button>
          <button
            onClick={startNew}
            className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold text-sm transition-colors"
          >
            + New Test
          </button>
        </div>
      </div>

      <div className="flex-1 p-8 max-w-5xl mx-auto w-full space-y-6">
        {/* Settings Panel */}
        {showSettings && (
          <div className="bg-exam-surface rounded-2xl border border-exam-border p-6 space-y-4">
            <h3 className="font-bold text-slate-200 text-lg">Settings</h3>
            <div>
              <label className="label">Gemini API Key</label>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={localKey}
                  onChange={(e) => setLocalKey(e.target.value)}
                  placeholder="AIzaSy…"
                  className="input flex-1"
                />
                <button
                  onClick={() => { updateSettings({ geminiApiKey: localKey }); }}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-semibold"
                >
                  Save
                </button>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <label className="text-sm text-slate-300">Dark-Invert Question Image</label>
              <input
                type="checkbox"
                checked={state.settings.invertQuestionImage}
                onChange={(e) => updateSettings({ invertQuestionImage: e.target.checked })}
                className="w-4 h-4 accent-indigo-500"
              />
            </div>
            <div>
              <label className="label">Model Name</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  list="model-suggestions"
                  value={localModel}
                  onChange={(e) => setLocalModel(e.target.value)}
                  placeholder="gemini-3.8-flash"
                  className="input flex-1 font-mono text-sm"
                />
                <button
                  onClick={() => {
                    updateSettings({ defaultModel: localModel.trim() || 'gemini-3.8-flash' });
                  }}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-semibold"
                >
                  Save
                </button>
              </div>
              <datalist id="model-suggestions">
                <option value="gemini-3.8-flash" />
                <option value="gemini-2.0-flash" />
                <option value="gemini-1.5-flash" />
              </datalist>
              <p className="text-slate-400 text-xs mt-1.5">
                Active model: <span className="font-mono text-indigo-400 font-semibold">{state.settings.defaultModel || 'gemini-3.8-flash'}</span> (type any custom model name or choose from suggestions)
              </p>
            </div>
            <div>
              <label className="label">Fallback Model (optional)</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  list="home-fallback-model-suggestions"
                  value={localFallbackModel}
                  onChange={(e) => setLocalFallbackModel(e.target.value)}
                  placeholder="gemini-2.0-flash"
                  className="input flex-1 font-mono text-sm"
                />
                <button
                  onClick={() => {
                    updateSettings({ fallbackModel: localFallbackModel.trim() || 'gemini-2.0-flash' });
                  }}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-semibold"
                >
                  Save
                </button>
              </div>
              <datalist id="home-fallback-model-suggestions">
                <option value="gemini-2.0-flash" />
                <option value="gemini-1.5-flash" />
                <option value="gemini-3.8-flash" />
              </datalist>
              <p className="text-slate-400 text-xs mt-1.5">
                Active fallback: <span className="font-mono text-indigo-400 font-semibold">{state.settings.fallbackModel || 'gemini-2.0-flash'}</span> (automatically used if primary model fails after 4 retries)
              </p>
            </div>
          </div>
        )}

        {/* Past Papers */}
        {papers.length === 0 ? (
          <div className="text-center py-24">
            <div className="text-6xl mb-6">📚</div>
            <h2 className="text-2xl font-bold text-white mb-3">No test papers yet</h2>
            <p className="text-slate-400 mb-8">Upload a JEE question paper PDF to get started.</p>
            <button
              onClick={startNew}
              className="px-10 py-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl
                         font-bold text-lg transition-colors shadow-xl shadow-indigo-900/40"
            >
              Upload Question Paper
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-300">Past Papers</h2>
            {papers.map((paper) => (
              <div
                key={paper.id}
                className="bg-exam-surface rounded-2xl border border-exam-border p-5
                           flex items-center gap-6 hover:border-indigo-500/50 transition-colors"
              >
                <div className="flex-1">
                  <h3 className="font-bold text-white text-lg">{paper.title}</h3>
                  <div className="flex gap-4 text-sm text-slate-400 mt-1">
                    <span>{paper.examType.replace('_', ' ')}</span>
                    <span>·</span>
                    <span>{paper.totalQuestions} Qs</span>
                    <span>·</span>
                    <span>{paper.durationMinutes} min</span>
                    <span>·</span>
                    <span>{paper.subjects.map((s) => s.name.slice(0, 4)).join(' | ')}</span>
                  </div>
                </div>
                <div className="flex gap-3">
                  <button
                    onClick={() => handleDelete(paper.id)}
                    className="px-3 py-2 bg-red-900/30 border border-red-500/30 text-red-400
                               rounded-xl text-sm hover:bg-red-900/50 transition-colors"
                  >
                    🗑
                  </button>
                  <button
                    onClick={() => resumePaper(paper)}
                    className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white
                               rounded-xl font-semibold text-sm transition-colors"
                  >
                    Open →
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
