// ============================================================
// Official TCS iON / NTA 5-State Question Palette Shapes
// Shared across Instructions, Live CBT Sidebar, & Exam Summary
// ============================================================

import React from 'react';
import { QuestionStatus } from '../../types';

interface PaletteIconProps {
  status: QuestionStatus;
  label?: string | number;
  size?: 'xs' | 'sm' | 'md';
  isDark?: boolean;
  isActive?: boolean;
}

export function PaletteShapeIcon({
  status,
  label = '',
  size = 'md',
  isDark = false,
  isActive = false,
}: PaletteIconProps) {
  const dims =
    size === 'xs'
      ? 'w-6 h-5 text-[10px]'
      : size === 'sm'
      ? 'w-7 h-6 text-[11px]'
      : 'w-9 h-8 text-xs';

  const circleDims =
    size === 'xs'
      ? 'w-6 h-6 text-[10px]'
      : size === 'sm'
      ? 'w-7 h-7 text-[11px]'
      : 'w-8 h-8 text-xs';

  const activeRing = isActive
    ? isDark
      ? 'ring-2 ring-white ring-offset-2 ring-offset-[#141923] scale-105 z-10'
      : 'ring-2 ring-[#1D4ED8] ring-offset-1 scale-105 z-10'
    : '';

  if (status === 'ANSWERED') {
    return (
      <span
        className={`relative inline-flex items-center justify-center font-bold text-white select-none flex-shrink-0 ${dims} ${activeRing}`}
      >
        <span className="absolute inset-0 bg-gradient-to-b from-[#6CC644] to-[#499D24] nta-pentagon-up shadow-sm" />
        <span className="relative z-10 pt-0.5 leading-none">{label}</span>
      </span>
    );
  }

  if (status === 'NOT_ANSWERED') {
    return (
      <span
        className={`relative inline-flex items-center justify-center font-bold text-white select-none flex-shrink-0 ${dims} ${activeRing}`}
      >
        <span className="absolute inset-0 bg-gradient-to-b from-[#F15A24] to-[#C8370C] nta-pentagon-down shadow-sm" />
        <span className="relative z-10 pb-0.5 leading-none">{label}</span>
      </span>
    );
  }

  if (status === 'MARKED_FOR_REVIEW') {
    return (
      <span
        className={`relative inline-flex items-center justify-center font-bold text-white select-none flex-shrink-0 ${circleDims} ${activeRing}`}
      >
        <span className="absolute inset-0 rounded-full bg-gradient-to-b from-[#7E57C2] to-[#512DA8] shadow-sm" />
        <span className="relative z-10 leading-none">{label}</span>
      </span>
    );
  }

  if (status === 'ANSWERED_AND_MARKED_FOR_REVIEW') {
    return (
      <span
        className={`relative inline-flex items-center justify-center font-bold text-white select-none flex-shrink-0 ${circleDims} ${activeRing}`}
      >
        <span className="absolute inset-0 rounded-full bg-gradient-to-b from-[#7E57C2] to-[#512DA8] shadow-sm" />
        <span className="relative z-10 leading-none">{label}</span>
        <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#4CAF50] border border-white flex items-center justify-center text-[8px] font-black z-20 shadow">
          ✓
        </span>
      </span>
    );
  }

  // NOT_VISITED
  return (
    <span
      className={`inline-flex items-center justify-center rounded font-bold border select-none flex-shrink-0 ${dims} ${
        isDark
          ? 'bg-[#263147] border-[#3D4C6B] text-slate-200'
          : 'bg-gradient-to-b from-[#F8FAFC] to-[#E2E8F0] border-[#CBD5E1] text-slate-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]'
      } ${activeRing}`}
    >
      {label}
    </span>
  );
}

export function CandidateAvatar({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const cls =
    size === 'sm'
      ? 'w-9 h-9'
      : size === 'lg'
      ? 'w-16 h-16'
      : 'w-12 h-12';

  return (
    <div
      className={`${cls} rounded-md border border-slate-300 bg-gradient-to-b from-[#F1F5F9] to-[#DCE4EE] flex items-center justify-center overflow-hidden shadow-inner flex-shrink-0`}
    >
      <svg viewBox="0 0 64 64" className="w-5/6 h-5/6">
        <defs>
          <linearGradient id="mfAvatarGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#64748B" />
            <stop offset="55%" stopColor="#334155" />
            <stop offset="100%" stopColor="#0F172A" />
          </linearGradient>
        </defs>
        <circle cx="32" cy="21" r="11" fill="url(#mfAvatarGrad)" />
        <path
          d="M12 56c0-11 9-18 20-18s20 7 20 18z"
          fill="url(#mfAvatarGrad)"
        />
        <polygon points="32,38 29,48 32,54 35,48" fill="#E2E8F0" />
      </svg>
    </div>
  );
}
