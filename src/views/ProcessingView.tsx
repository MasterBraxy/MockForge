// ============================================================
// Processing View — Progress Screen
// ============================================================

import React from 'react';
import { useAppContext } from '../context/AppContext';

export default function ProcessingView() {
  const { state } = useAppContext();
  const { pct, msg } = state.processingProgress;

  return (
    <div className="min-h-screen bg-exam-bg flex flex-col items-center justify-center gap-8 p-8">
      <div className="text-center">
        <div className="text-5xl mb-6 animate-spin">⚙️</div>
        <h2 className="text-2xl font-bold text-white mb-2">Processing Your PDF</h2>
        <p className="text-slate-400">Please wait — slicing questions locally in your browser…</p>
      </div>

      <div className="w-full max-w-md">
        <div className="flex justify-between text-sm text-slate-400 mb-2">
          <span>{msg}</span>
          <span className="font-mono font-bold text-indigo-400">{pct}%</span>
        </div>
        <div className="w-full h-3 bg-exam-card rounded-full overflow-hidden border border-exam-border">
          <div
            className="h-full bg-gradient-to-r from-indigo-600 to-purple-500 rounded-full transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <p className="text-slate-600 text-xs text-center max-w-xs">
        High-DPI rendering at 2.5× scale · Automatic column detection · Smart question boundary detection
      </p>
    </div>
  );
}
