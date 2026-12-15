// ============================================================
// Processing View – Modern SaaS loading screen
// ============================================================

import React from 'react';
import { useAppContext } from '../context/AppContext';

export default function ProcessingView() {
  const { state } = useAppContext();
  const { pct, msg } = state.processingProgress;

  const steps = [
    { label: 'Rendering pages', threshold: 10 },
    { label: 'Detecting columns', threshold: 45 },
    { label: 'Reading question labels', threshold: 65 },
    { label: 'Slicing & stitching', threshold: 85 },
    { label: 'Saving to database', threshold: 95 },
    { label: 'Done!', threshold: 100 },
  ];

  const currentStep = steps.reduce((acc, s, i) => (pct >= s.threshold ? i : acc), -1);

  return (
    <div className="min-h-screen bg-app-gradient flex flex-col items-center justify-center gap-10 p-8">
      {/* Animated Logo */}
      <div className="relative">
        <div className="w-20 h-20 rounded-2xl bg-gradient-brand flex items-center justify-center shadow-brand-purple text-3xl">
          📄
        </div>
        <div className="absolute inset-0 rounded-2xl animate-ping opacity-20"
          style={{ background: 'linear-gradient(135deg, #E5C4A6, #5D7085)' }} />
      </div>

      {/* Title */}
      <div className="text-center">
        <h2 className="text-2xl font-black text-white mb-2">Slicing Your Paper</h2>
        <p className="text-exam-muted text-sm">Running 100% locally in your browser — no uploads, no servers</p>
      </div>

      {/* Progress Bar */}
      <div className="w-full max-w-sm space-y-3">
        <div className="flex justify-between text-xs">
          <span className="text-exam-muted truncate max-w-[200px]">{msg}</span>
          <span className="font-mono font-bold text-brand-purple">{pct}%</span>
        </div>
        <div className="w-full h-2.5 bg-exam-card rounded-full overflow-hidden border border-exam-border">
          <div
            className="h-full rounded-full transition-all duration-500 ease-out"
              style={{
                width: `${pct}%`,
                background: 'linear-gradient(90deg, #B88B67, #E5C4A6)',
                boxShadow: pct > 0 ? '0 0 12px rgba(210, 170, 133, 0.45)' : 'none',
              }}
          />
        </div>
      </div>

      {/* Step list */}
      <div className="flex flex-col gap-2 w-full max-w-sm">
        {steps.map((step, i) => {
          const done = pct >= step.threshold;
          const active = i === currentStep + 1 && pct < step.threshold;
          return (
            <div key={step.label} className={`flex items-center gap-3 text-sm transition-all duration-300 ${done ? 'opacity-100' : active ? 'opacity-70' : 'opacity-30'}`}>
              <div className={`w-5 h-5 rounded-full flex items-center justify-center text-xs flex-shrink-0 transition-all ${
                done ? 'bg-brand-teal text-white shadow-glow-teal' : 'bg-exam-card border border-exam-border text-exam-muted'
              }`}>
                {done ? '✓' : i + 1}
              </div>
              <span className={done ? 'text-exam-text' : 'text-exam-muted'}>{step.label}</span>
              {active && <div className="w-3 h-3 rounded-full bg-brand-purple animate-pulse ml-auto" />}
            </div>
          );
        })}
      </div>

      <p className="text-exam-muted text-xs text-center max-w-xs opacity-60">
        High-DPI at 2.5× · Auto column detection · Smart boundary detection · IndexedDB storage
      </p>
    </div>
  );
}
