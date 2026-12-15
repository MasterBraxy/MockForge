// ============================================================
// Helpers for CBT Interface Modes, Option Key Mapping, & Mark Toggle
// ============================================================

import { CbtInterfaceMode, QuestionState, QuestionStatus, UserResponse } from '../types';

export function resolveCbtInterfaceMode(mode?: CbtInterfaceMode | null): CbtInterfaceMode {
  return mode === 'NTA' ? 'NTA' : 'DEFAULT';
}

export function mapShortcutKeyToOption(key: string): 'A' | 'B' | 'C' | 'D' | null {
  const upper = key.toUpperCase();
  if (upper === 'A' || upper === '1') return 'A';
  if (upper === 'B' || upper === '2') return 'B';
  if (upper === 'C' || upper === '3') return 'C';
  if (upper === 'D' || upper === '4') return 'D';
  return null;
}

export function hasValidExamResponse(response?: UserResponse): boolean {
  if (!response) return false;
  if (response.type === 'single') return response.value.length > 0;
  if (response.type === 'multi') return response.values.length > 0;
  if (response.type === 'numerical') return response.value.trim().length > 0;
  return false;
}

export function getToggledMarkStatus(qState: QuestionState): QuestionStatus {
  const answered = hasValidExamResponse(qState.response);
  const currentlyMarked =
    qState.status === 'MARKED_FOR_REVIEW' ||
    qState.status === 'ANSWERED_AND_MARKED_FOR_REVIEW';

  if (currentlyMarked) {
    return answered ? 'ANSWERED' : 'NOT_ANSWERED';
  }
  return answered ? 'ANSWERED_AND_MARKED_FOR_REVIEW' : 'MARKED_FOR_REVIEW';
}
