// ============================================================
// Pre-Test Review Screen — 3 Tabs with Interactive Re-Cropper
// ============================================================

import React, { useState, useEffect, useRef } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { useAppContext, createExamSession } from '../context/AppContext';
import {
  getAllQuestionImages,
  saveSession,
  saveAnswerKey,
  getAnswerKey,
  getPaperPdf,
  saveQuestionImage,
  saveSolutionPdf,
  savePaper,
} from '../services/dbService';
import {
  extractAnswerKeyFromSolutions,
  formatGeminiError,
  parseAnswerKeyText,
  DEFAULT_MODEL,
} from '../services/geminiService';
import { cropBoxesFromPageCanvas, recoverMissingQuestionsWithAi } from '../services/pdfSlicer';
import { MARKING_PRESETS } from '../services/localPaperParser';
import { parseLocalAnswerKeyPdf } from '../services/localAnswerKeyParser';
import { PaperMetadata, SectionRule, SubjectInfo, QuestionType } from '../types';

type Tab = 'scheme' | 'crops' | 'answerkey';

export default function PreTestReview() {
  const { state, dispatch, refreshPapers, updateSettings } = useAppContext();
  const paper = state.activePaper!;
  const [tab, setTab] = useState<Tab>('scheme');
  const [questionImages, setQuestionImages] = useState<
    Array<{ qNum: number; url: string; aspectRatio: number; isFlagged: boolean; sourcePages: number[] }>
  >([]);
  const [editedPaper, setEditedPaper] = useState<PaperMetadata>(paper);
  const [filterFlagged, setFilterFlagged] = useState(false);
  const [recropQNum, setRecropQNum] = useState<number | null>(null);
  const [aiFixing, setAiFixing] = useState(false);
  const [aiFixStatus, setAiFixStatus] = useState('');
  const [showAiKeyModal, setShowAiKeyModal] = useState(false);
  const [tempApiKey, setTempApiKey] = useState(state.settings.geminiApiKey);
  const [pendingAiTargets, setPendingAiTargets] = useState<number[]>([]);

  useEffect(() => {
    getAllQuestionImages(paper.id).then((imgs) => {
      setQuestionImages(
        imgs.map((img) => ({
          qNum: img.qNum,
          url: URL.createObjectURL(img.blob),
          aspectRatio: img.aspectRatio,
          isFlagged:
            Boolean(img.isFlagged) || img.aspectRatio < 0.25 || img.aspectRatio > 8.5 || img.aspectRatio === 0,
          sourcePages: img.sourcePages || [0],
        }))
      );
    });
  }, [paper.id]);

  const launchExam = async () => {
    const savedMeta: PaperMetadata = { ...editedPaper, paperStatus: 'READY' };
    await savePaper(savedMeta);
    const session = createExamSession(savedMeta);
    await saveSession(session);
    refreshPapers();
    dispatch({ type: 'SET_PAPER', paper: savedMeta });
    dispatch({ type: 'SET_SESSION', session });
    dispatch({ type: 'SET_VIEW', view: 'EXAM' });
  };

  const saveToTestsLibrary = async () => {
    const savedMeta: PaperMetadata = { ...editedPaper, paperStatus: 'READY' };
    await savePaper(savedMeta);
    refreshPapers();
    dispatch({ type: 'SET_PAPER', paper: savedMeta });
    dispatch({ type: 'SET_VIEW', view: 'TESTS' });
  };

  const handleCropUpdated = (qNum: number, newBlob: Blob) => {
    const newUrl = URL.createObjectURL(newBlob);
    setQuestionImages((prev) => {
      const exists = prev.some((q) => q.qNum === qNum);
      if (exists) {
        return prev.map((q) => (q.qNum === qNum ? { ...q, url: newUrl, isFlagged: false } : q));
      }
      return [
        ...prev,
        { qNum, url: newUrl, aspectRatio: 1.0, isFlagged: false, sourcePages: [0] },
      ].sort((a, b) => a.qNum - b.qNum);
    });
  };

  const runTargetedAiFix = async (targetQNums: number[], overrideKey?: string) => {
    const keyToUse = (overrideKey ?? state.settings.geminiApiKey).trim();
    if (!keyToUse) {
      setPendingAiTargets(targetQNums);
      setTempApiKey(state.settings.geminiApiKey);
      setShowAiKeyModal(true);
      return;
    }

    setAiFixing(true);
    setAiFixStatus(`Preparing AI recovery for ${targetQNums.length} question(s)…`);
    try {
      const res = await recoverMissingQuestionsWithAi(
        editedPaper,
        targetQNums,
        questionImages.map((q) => ({ qNum: q.qNum, sourcePages: q.sourcePages })),
        {
          apiKey: keyToUse,
          model: state.settings.defaultModel,
          fallbackModel: state.settings.fallbackModel,
          onStatus: (msg) => setAiFixStatus(msg),
        }
      );

      if (res.recoveredSlices.length > 0) {
        setQuestionImages((prev) => {
          const map = new Map(prev.map((item) => [item.qNum, item]));
          for (const sl of res.recoveredSlices) {
            map.set(sl.qNum, {
              qNum: sl.qNum,
              url: URL.createObjectURL(sl.imageBlob),
              aspectRatio: sl.aspectRatio,
              isFlagged: false,
              sourcePages: sl.sourcePages,
            });
          }
          return Array.from(map.values()).sort((a, b) => a.qNum - b.qNum);
        });
        setAiFixStatus(
          `✓ Recovered ${res.recoveredSlices.length}/${targetQNums.length} questions by scanning only ${res.scannedPagesCount} page(s)!`
        );
      } else {
        setAiFixStatus(
          `Scanned ${res.scannedPagesCount} page(s) — could not auto-match Q${targetQNums.join(', ')}. Use manual Re-Crop.`
        );
      }
    } catch (err) {
      setAiFixStatus(`⚠ ${formatGeminiError(err)}`);
    } finally {
      setAiFixing(false);
    }
  };

  const displayedImages = filterFlagged
    ? questionImages.filter((q) => q.isFlagged)
    : questionImages;

  const flaggedCount = questionImages.filter((q) => q.isFlagged).length;

  return (
    <div className="min-h-screen bg-app-gradient text-exam-text flex flex-col">
      {/* Header */}
      <div className="bg-[#0B1920]/85 backdrop-blur-md border-b border-white/10 px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => dispatch({ type: 'SET_VIEW', view: 'TESTS' })}
            className="px-3 py-2 rounded-xl bg-exam-card border border-exam-border text-xs font-semibold text-exam-muted hover:text-white hover:border-brand-purple/50 transition-colors flex-shrink-0"
          >
            ← Tests
          </button>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-white truncate">{editedPaper.title}</h1>
            <p className="text-exam-muted text-xs sm:text-sm">
              {editedPaper.totalQuestions} questions · {editedPaper.durationMinutes} min ·{' '}
              {editedPaper.examType.replace('_', ' ')}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap flex-shrink-0">
          {/* CBT Interface Mode Pill */}
          <div
            className="inline-flex items-center gap-1 bg-exam-card border border-exam-border rounded-xl p-1"
            title="Select exam CBT interface style"
          >
            <span className="text-[11px] font-semibold text-exam-muted pl-2 pr-1">
              CBT UI:
            </span>
            <button
              type="button"
              onClick={() => updateSettings({ cbtInterface: 'DEFAULT' })}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                (state.settings.cbtInterface ?? 'DEFAULT') === 'DEFAULT'
                  ? 'bg-brand-purple text-[#161616]'
                  : 'text-exam-muted hover:text-exam-text'
              }`}
            >
              Default Dark
            </button>
            <button
              type="button"
              onClick={() => updateSettings({ cbtInterface: 'NTA' })}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                state.settings.cbtInterface === 'NTA'
                  ? 'bg-[#2D70B6] text-white'
                  : 'text-exam-muted hover:text-exam-text'
              }`}
            >
              NTA CBT
            </button>
          </div>
          <button
            type="button"
            onClick={saveToTestsLibrary}
            className="px-4 py-2.5 rounded-xl bg-exam-card border border-brand-teal/40 text-brand-teal hover:bg-brand-teal/10 font-semibold text-sm transition-all"
          >
            💾 Save to Tests DB
          </button>
          <button
            type="button"
            onClick={launchExam}
            className="px-6 py-2.5 bg-gradient-purple hover:brightness-110 text-[#161616] font-bold
                       rounded-xl transition-all text-sm sm:text-base shadow-glow-purple"
          >
            🚀 Launch Exam
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-[#15242C]/90 border-b border-[#465667]/60 px-4 sm:px-6">
        <div className="flex gap-1">
          {(['scheme', 'crops', 'answerkey'] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-5 py-3 text-sm font-semibold capitalize border-b-2 transition-colors ${
                tab === t
                  ? 'border-brand-purple text-brand-purple-light'
                  : 'border-transparent text-exam-muted hover:text-exam-text'
              }`}
            >
              {t === 'scheme' ? '📋 Marking Scheme' : t === 'crops' ? '🖼 Question Crops' : '🔑 Answer Key'}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-6">
        {tab === 'scheme' && (
          <SchemeEditor paper={editedPaper} onChange={setEditedPaper} />
        )}
        {tab === 'crops' && (
          <CropInspector
            images={displayedImages}
            allCount={questionImages.length}
            flaggedCount={flaggedCount}
            filterFlagged={filterFlagged}
            onToggleFilter={() => setFilterFlagged((f) => !f)}
            paper={editedPaper}
            onRecrop={(qNum) => setRecropQNum(qNum)}
            onAiFixTargets={(targets) => runTargetedAiFix(targets)}
            aiFixing={aiFixing}
            aiFixStatus={aiFixStatus}
          />
        )}
        {tab === 'answerkey' && (
          <AnswerKeyTab
            paper={editedPaper}
            apiKey={state.settings.geminiApiKey}
            model={state.settings.defaultModel}
            fallbackModel={state.settings.fallbackModel}
          />
        )}
      </div>

      {/* Inline AI Key Prompt Modal for Targeted Fix */}
      {showAiKeyModal && (
        <div className="modal-overlay p-4" onClick={() => setShowAiKeyModal(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!tempApiKey.trim()) return;
              updateSettings({ geminiApiKey: tempApiKey.trim() });
              setShowAiKeyModal(false);
              runTargetedAiFix(pendingAiTargets, tempApiKey.trim());
            }}
            onClick={(e) => e.stopPropagation()}
            className="bg-exam-surface border border-exam-border rounded-2xl w-full max-w-md p-6 space-y-4 shadow-card-hover"
          >
            <div>
              <h3 className="text-lg font-bold text-white">✨ Auto-Fix Missing Crops with AI</h3>
              <p className="text-xs text-exam-muted mt-1 leading-relaxed">
                Enter your Gemini API key once. MockForge will send <strong>only the specific missing page(s)</strong> (not the whole PDF) to recover Q{pendingAiTargets.join(', ')}.
              </p>
            </div>
            <input
              type="password"
              required
              autoFocus
              value={tempApiKey}
              onChange={(e) => setTempApiKey(e.target.value)}
              placeholder="AIzaSy..."
              className="w-full bg-exam-card border border-exam-border rounded-xl px-4 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-brand-purple"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAiKeyModal(false)}
                className="px-4 py-2 rounded-xl border border-exam-border text-sm text-exam-muted hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-gradient-purple text-white text-sm font-bold shadow-glow-purple"
              >
                Save Key &amp; Fix Now
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Re-Cropper Modal */}
      {recropQNum !== null && (
        <ReCropModal
          paperId={paper.id}
          qNum={recropQNum}
          initialPage={(questionImages.find((q) => q.qNum === recropQNum)?.sourcePages[0] ?? 0) + 1}
          onSave={(qNum, newBlob) => {
            handleCropUpdated(qNum, newBlob);
            setRecropQNum(null);
          }}
          onClose={() => setRecropQNum(null)}
        />
      )}
    </div>
  );
}

// ---- Scheme Editor ----
function SchemeEditor({
  paper,
  onChange,
}: {
  paper: PaperMetadata;
  onChange: (p: PaperMetadata) => void;
}) {
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* 1-Click Marking Scheme Presets */}
      <div className="card-elevated rounded-3xl p-6 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-white text-base flex items-center gap-2">
            <span>⚡ 1-Click Marking Presets</span>
          </h3>
          <span className="text-xs text-slate-400">Apply standard coaching exam patterns in 1 click</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {MARKING_PRESETS.map((preset) => (
            <button
              key={preset.id}
              onClick={() => {
                onChange({
                  ...paper,
                  examType: preset.examType,
                  totalMarks: preset.totalMarks,
                  totalQuestions: preset.totalQuestions,
                  durationMinutes: preset.durationMinutes,
                  subjects: preset.subjects,
                });
              }}
              className="text-left p-3.5 rounded-xl border border-exam-border bg-exam-card hover:border-brand-purple/70 hover:bg-brand-navy/50 transition-all group"
            >
              <div className="font-semibold text-exam-text group-hover:text-brand-purple-light text-sm">
                {preset.name}
              </div>
              <div className="text-xs text-slate-400 mt-1 line-clamp-2">
                {preset.description}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Basic Info */}
      <div className="card-elevated rounded-3xl p-6 grid grid-cols-2 gap-4">
        <div>
          <label className="label">Title</label>
          <input
            className="input"
            value={paper.title}
            onChange={(e) => onChange({ ...paper, title: e.target.value })}
          />
        </div>
        <div>
          <label className="label">Exam Type</label>
          <select
            className="input"
            value={paper.examType}
            onChange={(e) => onChange({ ...paper, examType: e.target.value as PaperMetadata['examType'] })}
          >
            <option value="JEE_MAIN">JEE Main</option>
            <option value="JEE_ADVANCED">JEE Advanced</option>
          </select>
        </div>
        <div>
          <label className="label">Duration (minutes)</label>
          <input
            className="input"
            type="number"
            value={paper.durationMinutes}
            onChange={(e) => onChange({ ...paper, durationMinutes: parseInt(e.target.value) || 180 })}
          />
        </div>
        <div>
          <label className="label">Total Questions</label>
          <input
            className="input"
            type="number"
            value={paper.totalQuestions}
            onChange={(e) => onChange({ ...paper, totalQuestions: parseInt(e.target.value) || 90 })}
          />
        </div>
      </div>

      {/* Section Rules Table */}
      {paper.subjects.map((sub, si) => (
        <div key={sub.name} className="card-elevated rounded-3xl p-6">
          <h3 className="font-bold text-lg text-brand-purple mb-4 flex items-center justify-between">
            <span>
              {sub.name} &nbsp;
              <span className="text-slate-400 text-sm font-normal">
                (Q{sub.questionRange.start} – Q{sub.questionRange.end})
              </span>
            </span>
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-slate-400 border-b border-exam-border">
                  <th className="text-left pb-2">Section</th>
                  <th className="text-left pb-2">Type</th>
                  <th className="text-left pb-2">Range</th>
                  <th className="text-center pb-2">+Marks</th>
                  <th className="text-center pb-2">−Marks</th>
                  <th className="text-center pb-2">Partial</th>
                  <th className="text-center pb-2">Cap</th>
                </tr>
              </thead>
              <tbody>
                {sub.sections.map((sec, seci) => (
                  <tr key={seci} className="border-b border-exam-border/50">
                    <td className="py-2 pr-3">
                      <input
                        className="input text-xs py-1"
                        value={sec.sectionName}
                        onChange={(e) => {
                          const subjects = [...paper.subjects];
                          subjects[si].sections[seci] = { ...sec, sectionName: e.target.value };
                          onChange({ ...paper, subjects });
                        }}
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <select
                        className="input text-xs py-1"
                        value={sec.questionType}
                        onChange={(e) => {
                          const subjects = [...paper.subjects];
                          subjects[si].sections[seci] = { ...sec, questionType: e.target.value as SectionRule['questionType'] };
                          onChange({ ...paper, subjects });
                        }}
                      >
                        <option value="SINGLE_CORRECT">Single Correct</option>
                        <option value="MULTI_CORRECT">Multi Correct</option>
                        <option value="NUMERICAL">Numerical</option>
                        <option value="MATCHING_LIST">Matching List</option>
                      </select>
                    </td>
                    <td className="py-2 pr-3 text-slate-300 font-mono text-xs">
                      Q{sec.questionRange.start}–Q{sec.questionRange.end}
                    </td>
                    <td className="py-2 pr-3">
                      <input
                        className="input text-xs py-1 text-center w-16"
                        type="number"
                        value={sec.fullMarks}
                        onChange={(e) => {
                          const subjects = [...paper.subjects];
                          subjects[si].sections[seci] = { ...sec, fullMarks: parseInt(e.target.value) || 4 };
                          onChange({ ...paper, subjects });
                        }}
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <input
                        className="input text-xs py-1 text-center w-16"
                        type="number"
                        value={sec.negativeMarks}
                        onChange={(e) => {
                          const subjects = [...paper.subjects];
                          subjects[si].sections[seci] = { ...sec, negativeMarks: parseFloat(e.target.value) || 0 };
                          onChange({ ...paper, subjects });
                        }}
                      />
                    </td>
                    <td className="py-2 pr-3 text-center">
                      <input
                        type="checkbox"
                        checked={sec.partialMarkingMode === 'JEE_ADV_PARTIAL'}
                        onChange={(e) => {
                          const subjects = [...paper.subjects];
                          subjects[si].sections[seci] = {
                            ...sec,
                            partialMarkingMode: e.target.checked ? 'JEE_ADV_PARTIAL' : 'NONE',
                          };
                          onChange({ ...paper, subjects });
                        }}
                        className="w-4 h-4 accent-[#B58863]"
                      />
                    </td>
                    <td className="py-2 text-center">
                      <input
                        className="input text-xs py-1 text-center w-14"
                        type="number"
                        placeholder="∞"
                        value={sec.maxAttempts ?? ''}
                        onChange={(e) => {
                          const subjects = [...paper.subjects];
                          const val = parseInt(e.target.value);
                          subjects[si].sections[seci] = {
                            ...sec,
                            maxAttempts: isNaN(val) ? undefined : val,
                          };
                          onChange({ ...paper, subjects });
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}

// ---- Crop Inspector ----
function CropInspector({
  images,
  allCount,
  flaggedCount,
  filterFlagged,
  onToggleFilter,
  paper,
  onRecrop,
  onAiFixTargets,
  aiFixing,
  aiFixStatus,
}: {
  images: Array<{ qNum: number; url: string; aspectRatio: number; isFlagged: boolean }>;
  allCount: number;
  flaggedCount: number;
  filterFlagged: boolean;
  onToggleFilter: () => void;
  paper: PaperMetadata;
  onRecrop: (qNum: number) => void;
  onAiFixTargets: (qNums: number[]) => void;
  aiFixing: boolean;
  aiFixStatus: string;
}) {
  const imageMap = new Map(images.map((img) => [img.qNum, img]));
  const totalQ = Math.max(paper.totalQuestions || 0, ...images.map((i) => i.qNum));
  const missingQNums: number[] = [];
  for (let q = 1; q <= totalQ; q++) {
    if (!filterFlagged && !imageMap.has(q)) {
      missingQNums.push(q);
    }
  }
  const flaggedQNums = images.filter((i) => i.isFlagged).map((i) => i.qNum);
  const repairTargets = Array.from(new Set([...missingQNums, ...flaggedQNums])).sort((a, b) => a - b);

  const slots = filterFlagged
    ? images.map((img) => ({ qNum: img.qNum, img }))
    : Array.from({ length: totalQ }, (_, i) => ({
        qNum: i + 1,
        img: imageMap.get(i + 1) ?? null,
      }));

  return (
    <div>
      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <span className="text-slate-300 font-semibold">
          {allCount} / {totalQ} questions sliced
        </span>
        {missingQNums.length > 0 && (
          <span className="text-xs bg-red-500/20 text-red-400 border border-red-500/40 px-3 py-1 rounded-full font-semibold">
            ⚠ {missingQNums.length} Missing ({missingQNums.map((q) => `Q${q}`).join(', ')})
          </span>
        )}
        {flaggedCount > 0 && (
          <button
            onClick={onToggleFilter}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
              filterFlagged
                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/50'
                : 'bg-exam-card border border-amber-500/30 text-amber-400 hover:bg-amber-500/10'
            }`}
          >
            ⚠ {flaggedCount} Flagged / Unusual — {filterFlagged ? 'Show All' : 'View Only'}
          </button>
        )}
        {repairTargets.length > 0 && (
          <button
            type="button"
            disabled={aiFixing}
            onClick={() => onAiFixTargets(repairTargets)}
            className="ml-auto px-4 py-2 rounded-xl bg-gradient-purple hover:brightness-110 disabled:opacity-50 text-white text-xs sm:text-sm font-bold shadow-glow-purple transition-all flex items-center gap-1.5"
            title="Uses Gemini Vision ONLY on pages containing missing/flagged questions"
          >
            <span>✨</span>
            <span>
              {aiFixing
                ? 'Scanning Missing Pages…'
                : `Auto-Fix ${missingQNums.length > 0 ? `${missingQNums.length} Missing` : `${flaggedCount} Flagged`} with AI`}
            </span>
          </button>
        )}
      </div>

      {aiFixStatus && (
        <div className="mb-5 px-4 py-2.5 rounded-xl bg-brand-purple/15 border border-brand-purple/40 text-xs sm:text-sm text-brand-purple-light font-medium">
          {aiFixStatus}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
        {slots.map(({ qNum, img }) => {
          let subjectName = '';
          let typeName = '';
          for (const sub of paper.subjects) {
            if (qNum >= sub.questionRange.start && qNum <= sub.questionRange.end) {
              subjectName = sub.name;
              for (const sec of sub.sections) {
                if (qNum >= sec.questionRange.start && qNum <= sec.questionRange.end) {
                  typeName = sec.questionType.replace('_', ' ');
                }
              }
            }
          }

          if (!img) {
            return (
              <div
                key={qNum}
                className="card-elevated rounded-2xl !border-red-500/60 p-4 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-base font-bold text-red-400">Question {qNum}</span>
                    <span className="text-xs bg-red-500/20 text-red-400 px-2 py-0.5 rounded font-semibold">
                      ⚠ Missing Crop
                    </span>
                  </div>
                  <div className="bg-red-950/20 rounded-lg border border-dashed border-red-500/40 min-h-[120px] flex flex-col items-center justify-center p-4 mb-3 text-center">
                    <p className="text-xs text-red-300">
                      Q{qNum} marker was not detected automatically.
                    </p>
                  </div>
                </div>
                <div className="flex justify-end pt-2 border-t border-exam-border/40">
                  <button
                    onClick={() => onRecrop(qNum)}
                    className="px-4 py-1.5 bg-red-600/30 hover:bg-red-600 border border-red-500/50 text-red-200 hover:text-white rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5"
                  >
                    ✂ Crop Missing Q{qNum}
                  </button>
                </div>
              </div>
            );
          }

          return (
            <div
              key={img.qNum}
              className={`card-elevated-hover rounded-2xl p-4 flex flex-col justify-between ${
                img.isFlagged ? '!border-amber-500/70' : ''
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-base font-bold text-white">Question {img.qNum}</span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {subjectName && (
                      <span className="text-xs bg-brand-purple/20 text-brand-purple-light border border-brand-purple/35 px-2 py-0.5 rounded font-semibold">
                        {subjectName}
                      </span>
                    )}
                    {typeName && (
                      <span className="text-xs bg-slate-700 text-slate-300 px-2 py-0.5 rounded">
                        {typeName}
                      </span>
                    )}
                    {img.isFlagged && (
                      <span className="text-xs bg-amber-500/20 text-amber-400 px-2 py-0.5 rounded">
                        ⚠ Flagged
                      </span>
                    )}
                  </div>
                </div>

                <div className="bg-white rounded-lg overflow-hidden border border-slate-300 min-h-[120px] flex items-center justify-center p-2 mb-3">
                  <img
                    src={img.url}
                    alt={`Q${img.qNum}`}
                    className="w-full h-auto object-contain max-h-[300px]"
                    style={{ imageRendering: 'crisp-edges' }}
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-exam-border/40">
                <button
                  onClick={() => onRecrop(img.qNum)}
                  className="px-4 py-1.5 bg-brand-purple/25 hover:bg-brand-purple border border-brand-purple/50 text-brand-purple-light hover:text-[#161616] rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5"
                >
                  ✂ Re-Crop
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---- Interactive Manual Re-Cropper Modal ----
function ReCropModal({
  paperId,
  qNum,
  initialPage,
  onSave,
  onClose,
}: {
  paperId: string;
  qNum: number;
  initialPage: number;
  onSave: (qNum: number, newBlob: Blob) => void;
  onClose: () => void;
}) {
  const [currentPage, setCurrentPage] = useState(initialPage);
  const [numPages, setNumPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [isStitchMode, setIsStitchMode] = useState(false);
  const [activeBoxIndex, setActiveBoxIndex] = useState<0 | 1>(0);

  // Boxes stored in normalized 0-1000 coordinates
  const [boxes, setBoxes] = useState<Array<{ pageNumber: number; x1: number; y1: number; x2: number; y2: number }>>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [currentDrag, setCurrentDrag] = useState<{ x: number; y: number } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const highResCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Load PDF
  useEffect(() => {
    let active = true;
    getPaperPdf(paperId).then(async (record) => {
      if (!record || !active) return;
      try {
        const doc = await pdfjsLib.getDocument({ data: await record.blob.arrayBuffer() }).promise;
        if (!active) return;
        pdfDocRef.current = doc;
        setNumPages(doc.numPages);
        setCurrentPage(Math.min(initialPage, doc.numPages));
        setLoading(false);
      } catch (err) {
        console.error('Error loading PDF for recrop:', err);
        setLoading(false);
      }
    });
    return () => { active = false; };
  }, [paperId, initialPage]);

  // Render current page
  useEffect(() => {
    if (!pdfDocRef.current || loading) return;
    let active = true;

    pdfDocRef.current.getPage(currentPage).then(async (page) => {
      if (!active) return;
      const viewport = page.getViewport({ scale: 2.0 });

      const canvas = canvasRef.current;
      if (!canvas) return;

      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvasContext: ctx, viewport }).promise;

      // Keep reference for high-res crop
      highResCanvasRef.current = canvas;
    });

    return () => { active = false; };
  }, [currentPage, loading]);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setIsDrawing(true);
    setDragStart({ x, y });
    setCurrentDrag({ x, y });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDrawing) return;
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
    setCurrentDrag({ x, y });
  };

  const handleMouseUp = () => {
    if (!isDrawing || !dragStart || !currentDrag || !overlayRef.current) {
      setIsDrawing(false);
      return;
    }
    const rect = overlayRef.current.getBoundingClientRect();
    const x1 = Math.min(dragStart.x, currentDrag.x);
    const x2 = Math.max(dragStart.x, currentDrag.x);
    const y1 = Math.min(dragStart.y, currentDrag.y);
    const y2 = Math.max(dragStart.y, currentDrag.y);

    if (x2 - x1 > 20 && y2 - y1 > 20) {
      // Store in normalized 0-1000
      const normBox = {
        pageNumber: currentPage,
        x1: (x1 / rect.width) * 1000,
        y1: (y1 / rect.height) * 1000,
        x2: (x2 / rect.width) * 1000,
        y2: (y2 / rect.height) * 1000,
      };

      setBoxes((prev) => {
        const copy = [...prev];
        if (isStitchMode) {
          copy[activeBoxIndex] = normBox;
        } else {
          copy[0] = normBox;
        }
        return copy;
      });
    }

    setIsDrawing(false);
    setDragStart(null);
    setCurrentDrag(null);
  };

  const handleApplyCrop = async () => {
    if (!highResCanvasRef.current || boxes.length === 0) return;
    try {
      const pixelBoxes = boxes.map((b) => {
        const c = highResCanvasRef.current!;
        const x = Math.round((b.x1 / 1000) * c.width);
        const y = Math.round((b.y1 / 1000) * c.height);
        const w = Math.round(((b.x2 - b.x1) / 1000) * c.width);
        const h = Math.round(((b.y2 - b.y1) / 1000) * c.height);
        return { x, y, w, h };
      });

      const blob = await cropBoxesFromPageCanvas(highResCanvasRef.current, pixelBoxes);
      await saveQuestionImage(paperId, {
        qNum,
        imageBlob: blob,
        aspectRatio: 1.0,
        sourcePages: Array.from(new Set(boxes.map((b) => b.pageNumber - 1))),
      });
      onSave(qNum, blob);
    } catch (err) {
      console.error('Error applying recrop:', err);
      alert('Failed to save crop: ' + (err instanceof Error ? err.message : String(err)));
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="bg-exam-surface border border-exam-border rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-exam-border">
          <div>
            <h3 className="font-bold text-lg text-white">Re-Crop Question {qNum}</h3>
            <p className="text-slate-400 text-xs">
              Drag a box on the PDF page to crop. Use 2-Box mode if question splits across columns or pages.
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white text-xl">✕</button>
        </div>

        {/* Toolbar */}
        <div className="flex items-center justify-between py-3 gap-4 flex-wrap border-b border-exam-border/50 text-sm">
          {/* Page controls */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              className="px-3 py-1 bg-exam-card border border-exam-border rounded text-slate-300 disabled:opacity-40"
            >
              ← Prev Page
            </button>
            <span className="font-mono text-slate-300 text-xs">
              Page {currentPage} of {numPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
              disabled={currentPage >= numPages}
              className="px-3 py-1 bg-exam-card border border-exam-border rounded text-slate-300 disabled:opacity-40"
            >
              Next Page →
            </button>
          </div>

          {/* Mode Toggles */}
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
              <input
                type="checkbox"
                checked={isStitchMode}
                onChange={(e) => setIsStitchMode(e.target.checked)}
                className="w-4 h-4 accent-[#B58863]"
              />
              2-Box Stitch Mode (Cross-column/page)
            </label>

            {isStitchMode && (
              <div className="flex gap-1">
                <button
                  onClick={() => setActiveBoxIndex(0)}
                  className={`px-3 py-1 rounded text-xs font-semibold ${
                    activeBoxIndex === 0 ? 'bg-brand-purple text-[#161616]' : 'bg-exam-card text-exam-muted'
                  }`}
                >
                  Box 1 {boxes[0] ? '✓' : ''}
                </button>
                <button
                  onClick={() => setActiveBoxIndex(1)}
                  className={`px-3 py-1 rounded text-xs font-semibold ${
                    activeBoxIndex === 1 ? 'bg-brand-purple text-[#161616]' : 'bg-exam-card text-exam-muted'
                  }`}
                >
                  Box 2 {boxes[1] ? '✓' : ''}
                </button>
              </div>
            )}

            {boxes.length > 0 && (
              <button
                onClick={() => setBoxes([])}
                className="px-3 py-1 bg-red-900/30 border border-red-500/40 text-red-400 rounded text-xs font-semibold"
              >
                Clear Box
              </button>
            )}
          </div>
        </div>

        {/* Canvas Workspace */}
        <div className="flex-1 overflow-auto bg-slate-900/60 p-4 flex justify-center items-start relative select-none">
          {loading ? (
            <div className="text-slate-400 py-20">Loading source PDF…</div>
          ) : (
            <div
              ref={overlayRef}
              className="relative cursor-crosshair border border-slate-700 shadow-lg"
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
            >
              <canvas ref={canvasRef} className="max-w-full h-auto block" />

              {/* Saved Box 1 */}
              {boxes[0] && boxes[0].pageNumber === currentPage && (
                <div
                  className="absolute border-2 border-[#B58863] bg-[#B58863]/20 pointer-events-none"
                  style={{
                    left: `${boxes[0].x1 / 10}%`,
                    top: `${boxes[0].y1 / 10}%`,
                    width: `${(boxes[0].x2 - boxes[0].x1) / 10}%`,
                    height: `${(boxes[0].y2 - boxes[0].y1) / 10}%`,
                  }}
                >
                  <span className="bg-[#B58863] text-[#161616] font-bold text-[10px] px-1 rounded absolute top-0 left-0">
                    Box 1
                  </span>
                </div>
              )}

              {/* Saved Box 2 */}
              {boxes[1] && boxes[1].pageNumber === currentPage && (
                <div
                  className="absolute border-2 border-[#7FA3AE] bg-[#7FA3AE]/20 pointer-events-none"
                  style={{
                    left: `${boxes[1].x1 / 10}%`,
                    top: `${boxes[1].y1 / 10}%`,
                    width: `${(boxes[1].x2 - boxes[1].x1) / 10}%`,
                    height: `${(boxes[1].y2 - boxes[1].y1) / 10}%`,
                  }}
                >
                  <span className="bg-[#3D4D55] text-white font-bold text-[10px] px-1 rounded absolute top-0 left-0">
                    Box 2
                  </span>
                </div>
              )}

              {/* Active Drag Box */}
              {isDrawing && dragStart && currentDrag && (
                <div
                  className="absolute border-2 border-dashed border-amber-400 bg-amber-500/20 pointer-events-none"
                  style={{
                    left: `${Math.min(dragStart.x, currentDrag.x)}px`,
                    top: `${Math.min(dragStart.y, currentDrag.y)}px`,
                    width: `${Math.abs(currentDrag.x - dragStart.x)}px`,
                    height: `${Math.abs(currentDrag.y - dragStart.y)}px`,
                  }}
                />
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between pt-4 border-t border-exam-border">
          <div className="text-xs text-slate-400">
            {boxes.length === 0 ? 'Click and drag on the page to select the question.' : `✓ ${boxes.length} box(es) selected.`}
          </div>
          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="px-5 py-2 bg-exam-card border border-exam-border text-slate-300 rounded-xl text-sm"
            >
              Cancel
            </button>
            <button
              onClick={handleApplyCrop}
              disabled={boxes.length === 0}
              className="px-6 py-2 bg-brand-purple hover:bg-brand-purple-dark disabled:opacity-40 text-[#161616] rounded-xl text-sm font-bold shadow-md"
            >
              Apply & Save Crop
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---- Answer Key Tab ----
function AnswerKeyTab({
  paper,
  apiKey,
  model,
  fallbackModel,
}: {
  paper: PaperMetadata;
  apiKey: string;
  model: string;
  fallbackModel?: string;
}) {
  const [text, setText] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);
  const [entries, setEntries] = useState<Array<{ qNum: number; answer: string; isBonus: boolean }>>(
    Array.from({ length: paper.totalQuestions }, (_, i) => ({
      qNum: i + 1,
      answer: '',
      isBonus: false,
    }))
  );

  useEffect(() => {
    getAnswerKey(paper.id).then((saved) => {
      if (saved && saved.entries.length > 0) {
        setEntries(
          Array.from({ length: paper.totalQuestions }, (_, i) => {
            const found = saved.entries.find((e) => e.qNum === i + 1);
            return {
              qNum: i + 1,
              answer: found ? String(found.answer) : '',
              isBonus: Boolean(found?.isBonus),
            };
          })
        );
        setStatus(`Loaded ${saved.entries.length} saved answers.`);
      }
    });
  }, [paper.id, paper.totalQuestions]);

  const handleParseText = async () => {
    if (!text.trim()) return;
    const parsed = parseAnswerKeyText(text, paper.id);
    const updated = Array.from({ length: paper.totalQuestions }, (_, i) => {
      const found = parsed.entries.find((e) => e.qNum === i + 1);
      return {
        qNum: i + 1,
        answer: found ? String(found.answer) : entries[i]?.answer || '',
        isBonus: Boolean(found?.isBonus),
      };
    });
    setEntries(updated);
    await saveAnswerKey({ paperId: paper.id, entries: parsed.entries });
    setStatus(`✓ Parsed ${parsed.entries.length} answers from text.`);
  };

  const handleSolutionsPdfUpload = async (file: File) => {
    setLoading(true);
    setStatus('Extracting Answer Key from PDF locally in browser…');
    try {
      // 1. Save solution PDF in IndexedDB for post-test solution viewer
      await saveSolutionPdf(paper.id, file, file.name);

      // 2. Extract answer key with 100% local parser
      const extracted = await parseLocalAnswerKeyPdf(file, paper.id, paper.totalQuestions);

      const updated = Array.from({ length: paper.totalQuestions }, (_, i) => {
        const found = extracted.entries.find((e) => e.qNum === i + 1);
        return {
          qNum: i + 1,
          answer: found ? String(found.answer) : entries[i]?.answer || '',
          isBonus: Boolean(found?.isBonus),
        };
      });

      setEntries(updated);
      await saveAnswerKey(extracted);
      setStatus(`✓ Successfully extracted ${extracted.entries.length} answers locally from Hint & Solutions PDF! (PDF stored for solutions viewer)`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatus(`Error extracting answers from PDF: ${msg}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveManual = async () => {
    const valid = entries
      .filter((e) => e.answer.trim() !== '' || e.isBonus)
      .map((e) => ({
        qNum: e.qNum,
        answer: e.isBonus ? 'BONUS' : e.answer.trim().toUpperCase(),
        isBonus: e.isBonus,
      }));
    await saveAnswerKey({ paperId: paper.id, entries: valid });
    setStatus(`✓ Saved ${valid.length} answers to database.`);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Upload Solutions PDF Card */}
      <div className="card-elevated rounded-3xl p-6">
        <h3 className="font-bold text-white text-base mb-1">
          Upload Coaching Answer Key or Hint & Solutions PDF (1-Click Extract)
        </h3>
        <p className="text-slate-400 text-xs mb-4">
          Upload the coaching institute's Answer Key / Hints & Solutions PDF. All 48+ answers (including multi-correct and numerical values) are extracted 100% locally in your browser and the PDF is saved for the post-test Official Solutions viewer.
        </p>

        <div className="flex items-center gap-4">
          <input
            type="file"
            accept=".pdf,image/*"
            id="sol-pdf-upload"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleSolutionsPdfUpload(f);
            }}
          />
          <label
            htmlFor="sol-pdf-upload"
            className="px-6 py-2.5 bg-brand-purple hover:bg-brand-purple-dark text-[#161616] font-semibold rounded-xl text-sm cursor-pointer transition-colors"
          >
            {loading ? 'Extracting Answers…' : '📁 Choose Answer Key / Solutions PDF'}
          </label>
          {status && <span className="text-xs text-brand-purple-light font-mono">{status}</span>}
        </div>
      </div>

      {/* Quick Paste Box */}
      <div className="card-elevated rounded-3xl p-6 space-y-3">
        <h3 className="font-bold text-slate-200 text-sm">Or Paste Answer Key Text</h3>
        <p className="text-slate-400 text-xs font-mono">
          Format: 1.(D) 2.(A,B) 5.(160) 8.(1.72-1.75) 12.(0)
        </p>
        <div className="flex gap-3">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="flex-1 h-24 bg-exam-card border border-exam-border rounded-xl p-3 font-mono text-xs text-slate-200 resize-none focus:outline-none focus:border-brand-purple"
            placeholder="Paste raw answer key text here…"
          />
          <button
            onClick={handleParseText}
            className="px-5 py-2 bg-exam-card border border-exam-border hover:border-brand-purple text-slate-200 font-semibold rounded-xl text-sm self-start"
          >
            Parse Text
          </button>
        </div>
      </div>

      {/* Editable Answers Grid */}
      <div className="card-elevated rounded-3xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-slate-200 text-sm">Verified Answers Table</h3>
          <button
            onClick={handleSaveManual}
            className="px-6 py-2 bg-brand-purple hover:bg-brand-purple-dark text-[#161616] font-bold rounded-xl text-sm transition-colors"
          >
            Save Answers
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 max-h-[450px] overflow-auto pr-2">
          {entries.map((entry) => (
            <div key={entry.qNum} className="flex items-center gap-1.5 bg-exam-card border border-exam-border/60 p-2 rounded-lg">
              <span className="text-xs font-bold text-slate-400 w-8">Q{entry.qNum}</span>
              <input
                className="flex-1 bg-exam-bg border border-exam-border rounded px-2 py-1 text-xs text-white font-mono uppercase focus:outline-none focus:border-brand-purple"
                placeholder="A / A,B / 60"
                value={entry.answer}
                onChange={(e) => {
                  const val = e.target.value;
                  setEntries((prev) =>
                    prev.map((item) => (item.qNum === entry.qNum ? { ...item, answer: val } : item))
                  );
                }}
              />
              <label className="text-[10px] text-slate-400 flex items-center gap-0.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={entry.isBonus}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setEntries((prev) =>
                      prev.map((item) => (item.qNum === entry.qNum ? { ...item, isBonus: checked } : item))
                    );
                  }}
                  className="w-3 h-3 accent-[#B58863]"
                />
                Bonus
              </label>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
