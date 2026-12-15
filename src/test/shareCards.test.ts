// ============================================================
// Question Card & Share Result Card Unit Tests
// ============================================================

import { describe, it, expect } from 'vitest';
import {
  buildQuestionCardText,
  buildResultCardText,
  computeResultCardMetrics,
  estimateQuestionDifficulty,
  shouldHandleCardCopyShortcut,
} from '../utils/shareCards';
import { PaperMetadata, TestResult } from '../types';

const SAMPLE_PAPER: PaperMetadata = {
  id: 'p-share-1',
  title: 'AITS 05 (JEE Mains)',
  examType: 'JEE_MAIN',
  durationMinutes: 180,
  totalMarks: 300,
  totalQuestions: 75,
  subjects: [
    {
      name: 'PHYSICS',
      questionRange: { start: 1, end: 25 },
      sections: [
        {
          sectionName: 'Sec A',
          questionType: 'SINGLE_CORRECT',
          questionRange: { start: 1, end: 20 },
          fullMarks: 4,
          negativeMarks: -1,
          partialMarkingMode: 'NONE',
        },
        {
          sectionName: 'Sec B',
          questionType: 'NUMERICAL',
          questionRange: { start: 21, end: 25 },
          fullMarks: 4,
          negativeMarks: -1,
          partialMarkingMode: 'NONE',
        },
      ],
    },
    {
      name: 'CHEMISTRY',
      questionRange: { start: 26, end: 50 },
      sections: [
        {
          sectionName: 'Sec A',
          questionType: 'SINGLE_CORRECT',
          questionRange: { start: 26, end: 45 },
          fullMarks: 4,
          negativeMarks: -1,
          partialMarkingMode: 'NONE',
        },
        {
          sectionName: 'Sec B',
          questionType: 'NUMERICAL',
          questionRange: { start: 46, end: 50 },
          fullMarks: 4,
          negativeMarks: -1,
          partialMarkingMode: 'NONE',
        },
      ],
    },
    {
      name: 'MATHEMATICS',
      questionRange: { start: 51, end: 75 },
      sections: [
        {
          sectionName: 'Sec A',
          questionType: 'SINGLE_CORRECT',
          questionRange: { start: 51, end: 70 },
          fullMarks: 4,
          negativeMarks: -1,
          partialMarkingMode: 'NONE',
        },
        {
          sectionName: 'Sec B',
          questionType: 'NUMERICAL',
          questionRange: { start: 71, end: 75 },
          fullMarks: 4,
          negativeMarks: -1,
          partialMarkingMode: 'NONE',
        },
      ],
    },
  ],
};

describe('shouldHandleCardCopyShortcut (Ctrl+C)', () => {
  it('handles Ctrl+C / Cmd+C when no input is focused and no text is selected', () => {
    expect(
      shouldHandleCardCopyShortcut({
        ctrlKey: true,
        metaKey: false,
        altKey: false,
        shiftKey: false,
        key: 'c',
        targetTagName: 'DIV',
      })
    ).toBe(true);

    expect(
      shouldHandleCardCopyShortcut({
        ctrlKey: false,
        metaKey: true,
        altKey: false,
        shiftKey: false,
        key: 'C',
        targetTagName: 'BUTTON',
        selectedText: '   ',
      })
    ).toBe(true);
  });

  it('does NOT hijack normal copy inside inputs, textareas, or active text selections', () => {
    expect(
      shouldHandleCardCopyShortcut({
        ctrlKey: true,
        metaKey: false,
        altKey: false,
        shiftKey: false,
        key: 'c',
        targetTagName: 'INPUT',
      })
    ).toBe(false);

    expect(
      shouldHandleCardCopyShortcut({
        ctrlKey: true,
        metaKey: false,
        altKey: false,
        shiftKey: false,
        key: 'c',
        targetTagName: 'DIV',
        selectedText: 'selected formula text',
      })
    ).toBe(false);

    expect(
      shouldHandleCardCopyShortcut({
        ctrlKey: true,
        metaKey: false,
        altKey: false,
        shiftKey: true,
        key: 'c',
        targetTagName: 'DIV',
      })
    ).toBe(false);
  });
});

describe('estimateQuestionDifficulty & Card Text Builders', () => {
  it('estimates difficulty cleanly and respects Question Card toggles', () => {
    const targetMs = 144_000; // 2m 24s per Q for 75Q in 180m
    expect(estimateQuestionDifficulty({ status: 'CORRECT', timeSpentMs: 45_000 }, targetMs, 'SINGLE_CORRECT')).toBe('EASY');
    expect(estimateQuestionDifficulty({ status: 'CORRECT', timeSpentMs: 120_000 }, targetMs, 'SINGLE_CORRECT')).toBe('MEDIUM');
    expect(estimateQuestionDifficulty({ status: 'INCORRECT', timeSpentMs: 240_000 }, targetMs, 'MULTI_CORRECT')).toBe('HARD');

    const q62 = {
      qNum: 62,
      status: 'CORRECT' as const,
      marksAwarded: 4,
      officialAnswer: 'A',
      userResponse: { type: 'single' as const, value: 'A' },
      reason: 'Matched',
      timeSpentMs: 2_000,
    };

    const maskedText = buildQuestionCardText({
      qResult: q62,
      paper: SAMPLE_PAPER,
      imageUrl: null,
      note: 'Good Solve',
      showAnswer: false,
      showMarkedStatus: false,
      showSolution: false,
      showDifficulty: true,
      showSubject: true,
    });
    expect(maskedText).toContain('MockForge Question Card');
    expect(maskedText).toContain('MATHEMATICS');
    expect(maskedText).toContain('Note: Good Solve');
    expect(maskedText).not.toContain('Official Key: A');

    const fullText = buildQuestionCardText({
      qResult: q62,
      paper: SAMPLE_PAPER,
      imageUrl: null,
      solutionText: 'Sum formula yields $2^{20}$',
      note: '',
      showAnswer: true,
      showMarkedStatus: true,
      showSolution: true,
      showDifficulty: true,
      showSubject: true,
    });
    expect(fullText).toContain('Official Key: A');
    expect(fullText).toContain('CORRECT (+4)');
    expect(fullText).toContain('Solution:');
  });

  it('computes Result Card pace, wasted time & text summary accurately', () => {
    const result: TestResult = {
      id: 'r1',
      sessionId: 's1',
      paperId: 'p-share-1',
      submittedAt: 1700000000000,
      totalScore: 20,
      maxScore: 300,
      attempted: 6,
      correct: 5,
      partial: 0,
      incorrect: 1,
      unattempted: 69,
      accuracy: 83.3,
      percentage: 6.7,
      totalTimeMs: 360_000,
      subjects: [
        { subjectName: 'PHYSICS', score: 12, maxScore: 100, correct: 3, partial: 0, incorrect: 0, unattempted: 22, accuracy: 100, sections: [], timeSpentMs: 120_000 },
        { subjectName: 'CHEMISTRY', score: 8, maxScore: 100, correct: 2, partial: 0, incorrect: 0, unattempted: 23, accuracy: 100, sections: [], timeSpentMs: 120_000 },
        { subjectName: 'MATHEMATICS', score: -1, maxScore: 100, correct: 0, partial: 0, incorrect: 1, unattempted: 24, accuracy: 0, sections: [], timeSpentMs: 120_000 },
      ],
      questions: [
        { qNum: 1, status: 'CORRECT', marksAwarded: 4, officialAnswer: 'A', reason: 'Ok', timeSpentMs: 60_000 },
        { qNum: 2, status: 'CORRECT', marksAwarded: 4, officialAnswer: 'B', reason: 'Ok', timeSpentMs: 60_000 },
        { qNum: 51, status: 'INCORRECT', marksAwarded: -1, officialAnswer: 'C', reason: 'Wrong', timeSpentMs: 90_000 },
        { qNum: 52, status: 'UNATTEMPTED', marksAwarded: 0, officialAnswer: 'D', reason: 'Skip', timeSpentMs: 30_000 },
      ],
    };

    const m = computeResultCardMetrics(result, SAMPLE_PAPER);
    expect(m.accuracyPct).toBe(83);
    expect(m.positiveMarksEarned).toBe(8);
    expect(m.negativeMarksLost).toBe(1);
    expect(m.timeOnWrongMs).toBe(90_000);
    expect(m.wrongTimeSharePct).toBe(25);
    expect(m.timeOnSkippedMs).toBe(30_000);

    const txt = buildResultCardText({
      result,
      paper: SAMPLE_PAPER,
      caption: 'Target 200+ next mock',
      toggles: {
        showTitle: true,
        showGauge: true,
        showKpis: true,
        showSubjects: true,
        showPace: true,
        showQuestionMap: false,
      },
    });
    expect(txt).toContain('MockForge Result Card — AITS 05 (JEE Mains)');
    expect(txt).toContain('20/300 (83% Accuracy)');
    expect(txt).toContain('Note: Target 200+ next mock');
  });
});
