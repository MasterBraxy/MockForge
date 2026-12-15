import { describe, it, expect } from 'vitest';
import {
  getToggledMarkStatus,
  hasValidExamResponse,
  mapShortcutKeyToOption,
  resolveCbtInterfaceMode,
} from '../utils/examInterfaceHelpers';

describe('examInterfaceHelpers', () => {
  it('defaults CBT interface mode to DEFAULT and respects NTA', () => {
    expect(resolveCbtInterfaceMode(undefined)).toBe('DEFAULT');
    expect(resolveCbtInterfaceMode(null)).toBe('DEFAULT');
    expect(resolveCbtInterfaceMode('DEFAULT')).toBe('DEFAULT');
    expect(resolveCbtInterfaceMode('NTA')).toBe('NTA');
  });

  it('maps 1-4 and A-D shortcuts cleanly', () => {
    expect(mapShortcutKeyToOption('1')).toBe('A');
    expect(mapShortcutKeyToOption('2')).toBe('B');
    expect(mapShortcutKeyToOption('3')).toBe('C');
    expect(mapShortcutKeyToOption('4')).toBe('D');
    expect(mapShortcutKeyToOption('a')).toBe('A');
    expect(mapShortcutKeyToOption('D')).toBe('D');
    expect(mapShortcutKeyToOption('5')).toBeNull();
    expect(mapShortcutKeyToOption('Enter')).toBeNull();
  });

  it('validates responses cleanly across types', () => {
    expect(hasValidExamResponse(undefined)).toBe(false);
    expect(hasValidExamResponse({ type: 'single', value: '' })).toBe(false);
    expect(hasValidExamResponse({ type: 'single', value: 'B' })).toBe(true);
    expect(hasValidExamResponse({ type: 'multi', values: [] })).toBe(false);
    expect(hasValidExamResponse({ type: 'multi', values: ['A', 'C'] })).toBe(true);
    expect(hasValidExamResponse({ type: 'numerical', value: '   ' })).toBe(false);
    expect(hasValidExamResponse({ type: 'numerical', value: '42' })).toBe(true);
  });

  it('toggles mark status without losing answered state', () => {
    expect(
      getToggledMarkStatus({
        qNum: 1,
        status: 'NOT_ANSWERED',
        timeSpentMs: 0,
      })
    ).toBe('MARKED_FOR_REVIEW');

    expect(
      getToggledMarkStatus({
        qNum: 1,
        status: 'MARKED_FOR_REVIEW',
        timeSpentMs: 0,
      })
    ).toBe('NOT_ANSWERED');

    expect(
      getToggledMarkStatus({
        qNum: 2,
        status: 'ANSWERED',
        response: { type: 'single', value: 'C' },
        timeSpentMs: 1000,
      })
    ).toBe('ANSWERED_AND_MARKED_FOR_REVIEW');

    expect(
      getToggledMarkStatus({
        qNum: 2,
        status: 'ANSWERED_AND_MARKED_FOR_REVIEW',
        response: { type: 'single', value: 'C' },
        timeSpentMs: 1000,
      })
    ).toBe('ANSWERED');
  });
});
