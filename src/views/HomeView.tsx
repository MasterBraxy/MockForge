// ============================================================
// Home View — Modern SaaS Hero + Features + Embedded Upload
// FlowStack-inspired dark navy / purple / teal UI
// ============================================================

import React, { useEffect, useState } from 'react';
import { useAppContext } from '../context/AppContext';
import Navbar from '../components/Navbar';
import UploadSection from '../components/UploadSection';
import { getAllPapers, getAllResults, getAllSessions } from '../services/dbService';
import { PaperMetadata, TestResult } from '../types';

export default function HomeView() {
  const { state, dispatch } = useAppContext();
  const [papers, setPapers] = useState<PaperMetadata[]>([]);
  const [unattemptedCount, setUnattemptedCount] = useState(0);
  const [attemptedCount, setAttemptedCount] = useState(0);
  const [upcomingCount, setUpcomingCount] = useState(0);
  const [latestResults, setLatestResults] = useState<TestResult[]>([]);

  // Scroll to Upload section if navigated from another page via Navbar "Upload"
  useEffect(() => {
    if (state.scrollTarget === 'upload') {
      const timer = setTimeout(() => {
        document.getElementById('upload-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        dispatch({ type: 'CLEAR_SCROLL_TARGET' });
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [state.scrollTarget, dispatch]);

  // Load live DB metrics for the Hero dashboard preview
  useEffect(() => {
    Promise.all([getAllPapers(), getAllSessions(), getAllResults()])
      .then(([allPapers, sessions, results]) => {
        setPapers(allPapers);
        const activeIds = new Set(sessions.filter((s) => !s.submittedAt).map((s) => s.paperId));
        const attemptedIds = new Set(results.map((r) => r.paperId));

        setUpcomingCount(allPapers.filter((p) => p.paperStatus === 'UPCOMING').length);
        setAttemptedCount(attemptedIds.size);
        setUnattemptedCount(
          allPapers.filter(
            (p) => p.paperStatus !== 'UPCOMING' && !activeIds.has(p.id) && !attemptedIds.has(p.id)
          ).length
        );
        setLatestResults(results.sort((a, b) => b.submittedAt - a.submittedAt).slice(0, 3));
      })
      .catch(console.error);
  }, [state.papersVersion]);

  const scrollToUpload = () => {
    document.getElementById('upload-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const openTests = () => {
    dispatch({ type: 'SET_VIEW', view: 'TESTS' });
    window.scrollTo({ top: 0 });
  };

  const readyPapersCount = papers.filter((p) => p.paperStatus !== 'UPCOMING').length;

  return (
    <div className="min-h-screen bg-exam-bg text-exam-text flex flex-col overflow-x-hidden">
      <Navbar activeNav="HOME" />

      {/* ================= HERO SECTION ================= */}
      <section className="relative pt-12 pb-16 sm:pt-20 sm:pb-24 px-4 sm:px-6 overflow-hidden">
        {/* Background ambient glow */}
        <div
          className="pointer-events-none absolute -top-32 left-1/4 w-[520px] h-[520px] rounded-full opacity-20 blur-[120px]"
          style={{ background: 'radial-gradient(circle, #6C63FF, transparent 70%)' }}
        />
        <div
          className="pointer-events-none absolute top-20 right-1/6 w-[420px] h-[420px] rounded-full opacity-15 blur-[120px]"
          style={{ background: 'radial-gradient(circle, #2EC4B6, transparent 70%)' }}
        />

        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center relative z-10">
          {/* Hero Left: Copy & 2 CTAs */}
          <div className="lg:col-span-6 space-y-7 text-center lg:text-left">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-purple/10 border border-brand-purple/30 text-xs font-semibold text-brand-purple-light tracking-wide">
              <span className="w-2 h-2 rounded-full bg-brand-teal animate-pulse" />
              SLICE · PRACTICE · ANALYZE — 100% OFFLINE
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-black text-white leading-[1.1] tracking-tight">
              Smarter JEE Mock Prep in{' '}
              <span
                className="block sm:inline"
                style={{
                  background: 'linear-gradient(135deg, #6C63FF 0%, #8B84FF 45%, #2EC4B6 100%)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                }}
              >
                True CBT Mode
              </span>
            </h1>

            <p className="text-exam-muted text-base sm:text-lg leading-relaxed max-w-xl mx-auto lg:mx-0">
              Turn any JEE / coaching PDF into a crisp exam-grade computer-based test in seconds, or pick an unattempted paper straight from your saved Test Database and start immediately.
            </p>

            {/* 2 Requested CTA Buttons */}
            <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4 pt-1">
              <button
                type="button"
                onClick={scrollToUpload}
                className="w-full sm:w-auto group flex items-center justify-center gap-2.5 px-7 py-4 rounded-2xl text-white font-bold text-base bg-gradient-purple shadow-brand-purple hover:shadow-glow-purple hover:scale-[1.02] active:scale-[0.98] transition-all"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 16V4m0 0l-4 4m4-4l4 4M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2" />
                </svg>
                <span>Upload Section</span>
                <span className="group-hover:translate-y-0.5 transition-transform">↓</span>
              </button>

              <button
                type="button"
                onClick={openTests}
                className="w-full sm:w-auto group flex items-center justify-center gap-2.5 px-7 py-4 rounded-2xl font-bold text-base bg-exam-surface border border-brand-teal/40 text-exam-text hover:bg-brand-teal/10 hover:border-brand-teal shadow-card hover:shadow-glow-teal hover:scale-[1.02] active:scale-[0.98] transition-all"
              >
                <svg className="w-5 h-5 text-brand-teal" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                </svg>
                <span>TESTS</span>
                {unattemptedCount > 0 && (
                  <span className="px-2 py-0.5 text-xs rounded-full bg-brand-teal text-brand-navy font-extrabold">
                    {unattemptedCount} Ready
                  </span>
                )}
              </button>
            </div>

            {/* Trust / Feature Micro-badges */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-2.5 pt-2 text-xs text-exam-muted">
              <span className="flex items-center gap-1.5">
                <span className="text-brand-purple-light font-bold">⚡</span> Zero-Server Privacy
              </span>
              <span className="flex items-center gap-1.5">
                <span className="text-brand-teal font-bold">🗂</span> Saved Papers Database
              </span>
              <span className="flex items-center gap-1.5">
                <span className="text-blue-400 font-bold">🎯</span> Exact JEE Partial Marking
              </span>
            </div>
          </div>

          {/* Hero Right: FlowStack-inspired Live SaaS Preview Dashboard */}
          <div className="lg:col-span-6">
            <div className="relative rounded-3xl border border-exam-border bg-brand-navy/95 p-5 sm:p-6 shadow-card-hover">
              {/* Top window chrome */}
              <div className="flex items-center justify-between pb-4 mb-5 border-b border-exam-border/80">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-400/80" />
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
                  <span className="w-2.5 h-2.5 rounded-full bg-brand-teal" />
                  <span className="ml-2 text-xs font-mono text-exam-muted">mockforge.local / workspace</span>
                </div>
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-brand-teal/15 text-brand-teal border border-brand-teal/30">
                  IndexedDB Synced
                </span>
              </div>

              {/* 3 Live KPI Cards (just like FlowStack reference!) */}
              <div className="grid grid-cols-3 gap-3 mb-5">
                <div className="rounded-2xl bg-exam-surface border border-exam-border p-3.5">
                  <div className="text-[11px] text-exam-muted font-medium">Ready in DB</div>
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="text-2xl font-black text-white">{readyPapersCount}</span>
                    <span className="text-[11px] font-semibold text-brand-teal bg-brand-teal/15 px-1.5 py-0.5 rounded">
                      Papers
                    </span>
                  </div>
                </div>
                <div className="rounded-2xl bg-exam-surface border border-exam-border p-3.5">
                  <div className="text-[11px] text-exam-muted font-medium">Unattempted</div>
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="text-2xl font-black text-brand-purple-light">{unattemptedCount}</span>
                    <span className="text-[11px] font-semibold text-brand-purple-light bg-brand-purple/15 px-1.5 py-0.5 rounded">
                      New
                    </span>
                  </div>
                </div>
                <div className="rounded-2xl bg-exam-surface border border-exam-border p-3.5">
                  <div className="text-[11px] text-exam-muted font-medium">Upcoming</div>
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="text-2xl font-black text-white">{upcomingCount}</span>
                    <span className="text-[11px] font-semibold text-amber-400 bg-amber-400/15 px-1.5 py-0.5 rounded">
                      {attemptedCount} Done
                    </span>
                  </div>
                </div>
              </div>

              {/* Two Bottom Mini Panels: Chart + Question Palette Preview */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                {/* Score / Readiness Curve */}
                <div className="sm:col-span-7 rounded-2xl bg-exam-surface border border-exam-border p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <div className="text-xs font-bold text-white">CBT Engine & Accuracy</div>
                      <div className="text-[11px] text-exam-muted">
                        {latestResults.length > 0
                          ? `Latest: ${latestResults[0].percentage.toFixed(0)}% score`
                          : '2.5× high-DPI cropper'}
                      </div>
                    </div>
                    <span className="text-[11px] font-mono text-brand-purple-light bg-brand-purple/15 px-2 py-0.5 rounded-full">
                      2.5× DPI
                    </span>
                  </div>
                  <svg viewBox="0 0 260 80" className="w-full h-20 overflow-visible">
                    <defs>
                      <linearGradient id="heroCurveFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#6C63FF" stopOpacity="0.45" />
                        <stop offset="100%" stopColor="#2EC4B6" stopOpacity="0" />
                      </linearGradient>
                      <linearGradient id="heroCurveLine" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#6C63FF" />
                        <stop offset="100%" stopColor="#2EC4B6" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M 4 64 C 42 60, 65 44, 100 46 C 138 48, 160 22, 198 24 C 224 25, 240 12, 256 10 L 256 78 L 4 78 Z"
                      fill="url(#heroCurveFill)"
                    />
                    <path
                      d="M 4 64 C 42 60, 65 44, 100 46 C 138 48, 160 22, 198 24 C 224 25, 240 12, 256 10"
                      fill="none"
                      stroke="url(#heroCurveLine)"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                    <circle cx="198" cy="24" r="4" fill="#6C63FF" stroke="#F8FAFC" strokeWidth="1.5" />
                    <circle cx="256" cy="10" r="4.5" fill="#2EC4B6" stroke="#F8FAFC" strokeWidth="1.5" />
                  </svg>
                </div>

                {/* Live Queue Quick Card */}
                <div className="sm:col-span-5 rounded-2xl bg-exam-surface border border-exam-border p-4 flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">Ready Papers</span>
                    <button
                      type="button"
                      onClick={openTests}
                      className="text-[11px] font-semibold text-brand-teal hover:underline"
                    >
                      View all →
                    </button>
                  </div>
                  <div className="space-y-2">
                    {papers.slice(0, 3).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={openTests}
                        className="w-full text-left flex items-center gap-2.5 p-2 rounded-xl bg-exam-card/80 hover:bg-exam-card border border-exam-border/60 hover:border-brand-purple/40 transition-colors"
                      >
                        <span
                          className={`w-2 h-2 rounded-full flex-shrink-0 ${
                            p.paperStatus === 'UPCOMING' ? 'bg-amber-400' : 'bg-brand-teal'
                          }`}
                        />
                        <span className="text-xs font-medium text-exam-text truncate flex-1">{p.title}</span>
                        <span className="text-[10px] font-mono text-exam-muted">{p.totalQuestions}Q</span>
                      </button>
                    ))}
                    {papers.length === 0 && (
                      <div className="text-xs text-exam-muted py-4 text-center">
                        Upload a PDF below to populate your database
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================= FEATURES BENTO SECTION ================= */}
      <section className="px-4 sm:px-6 pb-8 max-w-7xl mx-auto w-full">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <span className="text-xs font-bold uppercase tracking-widest text-brand-purple-light">
            Built for Serious JEE Aspirants
          </span>
          <h2 className="text-2xl sm:text-3xl font-black text-white mt-2">
            Everything You Need From PDF to Scorecard
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[
            {
              icon: (
                <svg className="w-6 h-6 text-brand-purple-light" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h10M4 18h14" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M18 10v8m-3-3l3 3 3-3" />
                </svg>
              ),
              accent: 'brand-purple',
              title: 'High-DPI Offline Slicing',
              desc: 'Detects 2-column coaching PDFs, skips instruction sheets, isolates tricky matching lists & diagrams at 2.5× resolution without any internet.',
            },
            {
              icon: (
                <svg className="w-6 h-6 text-brand-teal" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <ellipse cx="12" cy="5" rx="9" ry="3" />
                  <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
                  <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
                </svg>
              ),
              accent: 'brand-teal',
              title: 'Saved & Upcoming Test DB',
              desc: 'Store practice sets and schedule upcoming papers in IndexedDB. Unattempted tests are marked Ready — click once to start immediately.',
            },
            {
              icon: (
                <svg className="w-6 h-6 text-blue-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              ),
              accent: 'blue-400',
              title: 'Exact JEE Partial Marking',
              desc: 'Full support for JEE Advanced +4/+3/+2/+1/-2 partial scoring, numerical tolerance ranges, OR keys, Bonus questions & Section caps.',
            },
            {
              icon: (
                <svg className="w-6 h-6 text-amber-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M14.121 14.121L19 19m-7-7l7-7m-7 7l-2.879 2.879M12 12L9.121 9.121m0 5.758a3 3 0 10-4.243 4.243 3 3 0 004.243-4.243zm0-5.758a3 3 0 10-4.243-4.243 3 3 0 004.243 4.243z" />
                </svg>
              ),
              accent: 'amber-400',
              title: '2-Box Manual Re-Cropper',
              desc: 'Spot a tight split? Draw a quick box or stitch two regions across columns/pages in the interactive Pre-Test Inspector before starting.',
            },
            {
              icon: (
                <svg className="w-6 h-6 text-brand-teal" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="2" y="3" width="20" height="14" rx="2" />
                  <path d="M8 21h8m-4-4v4" />
                </svg>
              ),
              accent: 'brand-teal',
              title: 'Authentic JEE CBT Interface',
              desc: 'Question palette status dots, subject switchers, pause/resume timer, zoom-pan viewer, Constants modal & virtual numerical keypad.',
            },
            {
              icon: (
                <svg className="w-6 h-6 text-brand-purple-light" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M9 19l3 3m0 0l3-3m-3 3V10" />
                </svg>
              ),
              accent: 'brand-purple',
              title: 'Shareable Test Packs',
              desc: 'Export any sliced paper + answer key as a portable .mockforge.json file so friends can import and attempt without re-slicing.',
            },
          ].map((feat) => (
            <div
              key={feat.title}
              className="group rounded-2xl bg-exam-surface/75 border border-exam-border p-6 hover:border-brand-purple/50 hover:bg-exam-surface transition-all hover:shadow-card"
            >
              <div className="w-11 h-11 rounded-xl bg-exam-card border border-exam-border flex items-center justify-center mb-4 group-hover:scale-105 transition-transform">
                {feat.icon}
              </div>
              <h3 className="text-base font-bold text-white mb-2">{feat.title}</h3>
              <p className="text-xs sm:text-sm text-exam-muted leading-relaxed">{feat.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ================= UPLOAD SECTION (SHIFTED TO HOMEPAGE) ================= */}
      <UploadSection />

      {/* ================= QUICK TESTS DATABASE BANNER ================= */}
      <section className="px-4 sm:px-6 pb-16 max-w-5xl mx-auto w-full">
        <div className="rounded-2xl border border-brand-teal/30 bg-gradient-to-r from-exam-surface via-exam-card to-exam-surface p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="space-y-1 text-center sm:text-left">
            <h3 className="text-lg sm:text-xl font-bold text-white">
              Ready to attempt a saved paper?
            </h3>
            <p className="text-sm text-exam-muted">
              You have <strong className="text-brand-teal">{unattemptedCount} unattempted</strong> and{' '}
              <strong className="text-white">{papers.length} total</strong> paper{papers.length !== 1 ? 's' : ''} in your Tests database.
            </p>
          </div>
          <button
            type="button"
            onClick={openTests}
            className="flex-shrink-0 px-6 py-3 rounded-xl font-bold text-sm text-brand-navy bg-brand-teal hover:bg-brand-teal-light shadow-glow-teal transition-all hover:scale-105"
          >
            Open Tests Library →
          </button>
        </div>
      </section>

      {/* ================= FOOTER ================= */}
      <footer className="mt-auto border-t border-exam-border px-6 py-5 bg-exam-surface/40">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-exam-muted">
          <span>MockForge · 100% Offline JEE CBT Engine · All data stored locally in IndexedDB</span>
          <div className="flex items-center gap-4">
            <button type="button" onClick={scrollToUpload} className="hover:text-exam-text transition-colors">
              Upload
            </button>
            <button type="button" onClick={openTests} className="hover:text-exam-text transition-colors">
              Tests DB
            </button>
            <span className="flex items-center gap-1.5 text-brand-teal font-medium">
              <span className="w-2 h-2 rounded-full bg-brand-teal animate-pulse-slow" />
              Offline Ready
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
