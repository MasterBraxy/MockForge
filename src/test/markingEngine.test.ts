// ============================================================
// Marking Engine — Comprehensive Unit Tests (Vitest)
// ============================================================

import { describe, it, expect } from 'vitest';
import {
  evaluateQuestion,
  evaluateFullTest,
  formatOptionKeyDisplay,
  parseOptionKeyTokens,
} from '../utils/markingEngine';
import {
  QuestionState,
  AnswerKeyEntry,
  PaperMetadata,
  QuestionResult,
} from '../types';

// ---- Helpers ----
function makeState(
  qNum: number,
  status: QuestionState['status'],
  response?: QuestionState['response']
): QuestionState {
  return { qNum, status, response, timeSpentMs: 0 };
}

function makeSingleMeta(
  qNum: number,
  fullMarks = 4,
  negativeMarks = -1
): PaperMetadata {
  return {
    id: 'test',
    title: 'Test',
    examType: 'JEE_MAIN',
    durationMinutes: 180,
    totalMarks: 100,
    totalQuestions: 10,
    subjects: [
      {
        name: 'PHYSICS',
        questionRange: { start: 1, end: 10 },
        sections: [
          {
            sectionName: 'Section 1',
            questionType: 'SINGLE_CORRECT',
            questionRange: { start: 1, end: 10 },
            fullMarks,
            negativeMarks,
            partialMarkingMode: 'NONE',
          },
        ],
      },
    ],
  };
}

function makeAdvancedMultiMeta(qNums: { start: number; end: number }): PaperMetadata {
  return {
    id: 'test-adv',
    title: 'JEE Advanced',
    examType: 'JEE_ADVANCED',
    durationMinutes: 180,
    totalMarks: 100,
    totalQuestions: qNums.end,
    subjects: [
      {
        name: 'PHYSICS',
        questionRange: qNums,
        sections: [
          {
            sectionName: 'Multi Correct',
            questionType: 'MULTI_CORRECT',
            questionRange: qNums,
            fullMarks: 4,
            negativeMarks: -2,
            partialMarkingMode: 'JEE_ADV_PARTIAL',
          },
        ],
      },
    ],
  };
}

function makeNumericalMeta(rule?: 'EXACT' | 'ROUND_OR_TRUNCATE_2_DECIMALS'): PaperMetadata {
  return {
    id: 'test-num',
    title: 'Numerical',
    examType: 'JEE_MAIN',
    durationMinutes: 180,
    totalMarks: 100,
    totalQuestions: 10,
    subjects: [
      {
        name: 'PHYSICS',
        questionRange: { start: 1, end: 10 },
        sections: [
          {
            sectionName: 'Numerical',
            questionType: 'NUMERICAL',
            questionRange: { start: 1, end: 10 },
            fullMarks: 4,
            negativeMarks: 0,
            partialMarkingMode: 'NONE',
            numericalRule: rule ?? 'EXACT',
          },
        ],
      },
    ],
  };
}

function key(qNum: number, answer: string, isBonus = false): AnswerKeyEntry {
  return { qNum, answer, isBonus };
}

// ================================================================
// SINGLE CORRECT
// ================================================================
describe('SINGLE_CORRECT', () => {
  const meta = makeSingleMeta(1);

  it('correct answer → +4', () => {
    const result = evaluateQuestion(
      makeState(1, 'ANSWERED', { type: 'single', value: 'A' }),
      key(1, 'A'),
      meta
    );
    expect(result.marksAwarded).toBe(4);
    expect(result.status).toBe('CORRECT');
  });

  it('wrong answer → -1', () => {
    const result = evaluateQuestion(
      makeState(1, 'ANSWERED', { type: 'single', value: 'B' }),
      key(1, 'A'),
      meta
    );
    expect(result.marksAwarded).toBe(-1);
    expect(result.status).toBe('INCORRECT');
  });

  it('case-insensitive match → correct', () => {
    const result = evaluateQuestion(
      makeState(1, 'ANSWERED', { type: 'single', value: 'a' }),
      key(1, 'A'),
      meta
    );
    expect(result.marksAwarded).toBe(4);
  });

  it('NOT_ANSWERED → 0', () => {
    const result = evaluateQuestion(makeState(1, 'NOT_ANSWERED'), key(1, 'A'), meta);
    expect(result.marksAwarded).toBe(0);
    expect(result.status).toBe('UNATTEMPTED');
  });

  it('NOT_VISITED → 0', () => {
    const result = evaluateQuestion(makeState(1, 'NOT_VISITED'), key(1, 'A'), meta);
    expect(result.marksAwarded).toBe(0);
  });

  it('MARKED_FOR_REVIEW without response → 0', () => {
    const result = evaluateQuestion(makeState(1, 'MARKED_FOR_REVIEW'), key(1, 'A'), meta);
    expect(result.marksAwarded).toBe(0);
  });

  it('ANSWERED_AND_MARKED_FOR_REVIEW → evaluated normally', () => {
    const result = evaluateQuestion(
      makeState(1, 'ANSWERED_AND_MARKED_FOR_REVIEW', { type: 'single', value: 'A' }),
      key(1, 'A'),
      meta
    );
    expect(result.marksAwarded).toBe(4);
  });
});

// ================================================================
// MULTI_CORRECT — JEE Advanced Partial Marking
// ================================================================
describe('MULTI_CORRECT — JEE_ADV_PARTIAL', () => {
  const meta = makeAdvancedMultiMeta({ start: 1, end: 10 });

  function evalMulti(
    selected: string[],
    correct: string
  ): QuestionResult {
    return evaluateQuestion(
      makeState(1, 'ANSWERED', { type: 'multi', values: selected }),
      key(1, correct),
      meta
    );
  }

  // ---- All 4 correct ----
  it('4/4 correct options selected → +4', () => {
    const r = evalMulti(['A', 'B', 'C', 'D'], 'A,B,C,D');
    expect(r.marksAwarded).toBe(4);
    expect(r.status).toBe('CORRECT');
  });

  // ---- Partial: key has 4, student selects subset ----
  it('3/4 correct (key=4) → +3', () => {
    const r = evalMulti(['A', 'B', 'C'], 'A,B,C,D');
    expect(r.marksAwarded).toBe(3);
    expect(r.status).toBe('PARTIAL');
  });

  it('2/4 correct (key=4) → +2', () => {
    const r = evalMulti(['A', 'B'], 'A,B,C,D');
    expect(r.marksAwarded).toBe(2);
    expect(r.status).toBe('PARTIAL');
  });

  it('1/4 correct (key=4) → +1', () => {
    const r = evalMulti(['A'], 'A,B,C,D');
    expect(r.marksAwarded).toBe(1);
    expect(r.status).toBe('PARTIAL');
  });

  // ---- Partial: key has 3 ----
  it('3/3 correct (key=3) → +4', () => {
    const r = evalMulti(['A', 'B', 'C'], 'A,B,C');
    expect(r.marksAwarded).toBe(4);
    expect(r.status).toBe('CORRECT');
  });

  it('2/3 correct (key=3) → +2', () => {
    const r = evalMulti(['A', 'B'], 'A,B,C');
    expect(r.marksAwarded).toBe(2);
    expect(r.status).toBe('PARTIAL');
  });

  it('1/3 correct (key=3) → +1', () => {
    const r = evalMulti(['A'], 'A,B,C');
    expect(r.marksAwarded).toBe(1);
    expect(r.status).toBe('PARTIAL');
  });

  // ---- Partial: key has 2 ----
  it('2/2 correct (key=2) → +4', () => {
    const r = evalMulti(['A', 'B'], 'A,B');
    expect(r.marksAwarded).toBe(4);
    expect(r.status).toBe('CORRECT');
  });

  it('1/2 correct (key=2) → +1', () => {
    const r = evalMulti(['A'], 'A,B');
    expect(r.marksAwarded).toBe(1);
    expect(r.status).toBe('PARTIAL');
  });

  // ---- Any wrong option → -2 ----
  it('1 wrong option included → -2', () => {
    const r = evalMulti(['A', 'D'], 'A,B,C');
    expect(r.marksAwarded).toBe(-2);
    expect(r.status).toBe('INCORRECT');
  });

  it('all wrong → -2', () => {
    const r = evalMulti(['C', 'D'], 'A,B');
    expect(r.marksAwarded).toBe(-2);
    expect(r.status).toBe('INCORRECT');
  });

  it('single wrong with otherwise correct → -2', () => {
    const r = evalMulti(['A', 'B', 'C', 'D'], 'A,B,C');
    expect(r.marksAwarded).toBe(-2);
    expect(r.status).toBe('INCORRECT');
  });

  it('no selection → 0 / UNATTEMPTED', () => {
    const r = evalMulti([], 'A,B');
    expect(r.marksAwarded).toBe(0);
    expect(r.status).toBe('UNATTEMPTED');
  });
});

// ================================================================
// NUMERICAL
// ================================================================
describe('NUMERICAL', () => {
  const meta = makeNumericalMeta('EXACT');

  function evalNum(input: string, answerKey: string): QuestionResult {
    return evaluateQuestion(
      makeState(1, 'ANSWERED', { type: 'numerical', value: input }),
      key(1, answerKey),
      meta
    );
  }

  it('"60" vs key "60" → correct', () => {
    expect(evalNum('60', '60').marksAwarded).toBe(4);
  });

  it('"60.0" vs key "60" → correct (numeric equality)', () => {
    expect(evalNum('60.0', '60').marksAwarded).toBe(4);
  });

  it('"60.00" vs key "60" → correct', () => {
    expect(evalNum('60.00', '60').marksAwarded).toBe(4);
  });

  it('"+60" vs key "60" → correct', () => {
    expect(evalNum('+60', '60').marksAwarded).toBe(4);
  });

  it('"-4.25" vs key "-4.25" → correct', () => {
    expect(evalNum('-4.25', '-4.25').marksAwarded).toBe(4);
  });

  it('negative value wrong → 0 marks (JEE Main numerical no neg)', () => {
    expect(evalNum('-4.5', '-4.25').marksAwarded).toBe(0);
    expect(evalNum('-4.5', '-4.25').status).toBe('INCORRECT');
  });

  it('IEEE-754 trap: 0.1+0.2 key="0.3" → user "0.3" correct', () => {
    expect(evalNum('0.3', '0.3').marksAwarded).toBe(4);
  });

  it('range: "1.72" in "1.72-1.75" → correct', () => {
    expect(evalNum('1.72', '1.72-1.75').marksAwarded).toBe(4);
  });

  it('range: "1.75" in "1.72-1.75" → correct', () => {
    expect(evalNum('1.75', '1.72-1.75').marksAwarded).toBe(4);
  });

  it('range: "1.735" in "1.72-1.75" → correct', () => {
    expect(evalNum('1.735', '1.72-1.75').marksAwarded).toBe(4);
  });

  it('range: "1.76" NOT in "1.72-1.75" → incorrect', () => {
    expect(evalNum('1.76', '1.72-1.75').marksAwarded).toBe(0);
    expect(evalNum('1.76', '1.72-1.75').status).toBe('INCORRECT');
  });

  it('multi-value: "2" in "2 OR 4" → correct', () => {
    expect(evalNum('2', '2 OR 4').marksAwarded).toBe(4);
  });

  it('multi-value: "4" in "2 OR 4" → correct', () => {
    expect(evalNum('4', '2 OR 4').marksAwarded).toBe(4);
  });

  it('multi-value: "3" NOT in "2 OR 4" → incorrect', () => {
    expect(evalNum('3', '2 OR 4').marksAwarded).toBe(0);
  });

  it('empty input → 0 / UNATTEMPTED', () => {
    const r = evaluateQuestion(
      makeState(1, 'ANSWERED', { type: 'numerical', value: '' }),
      key(1, '60'),
      meta
    );
    expect(r.marksAwarded).toBe(0);
    expect(r.status).toBe('UNATTEMPTED');
  });

  it('whitespace-only input → UNATTEMPTED', () => {
    const r = evaluateQuestion(
      makeState(1, 'ANSWERED', { type: 'numerical', value: '   ' }),
      key(1, '60'),
      meta
    );
    expect(r.status).toBe('UNATTEMPTED');
  });
});

describe('NUMERICAL — ROUND_OR_TRUNCATE_2_DECIMALS', () => {
  const meta = makeNumericalMeta('ROUND_OR_TRUNCATE_2_DECIMALS');

  it('"1.67" matches key "1.6666..." (round) → correct', () => {
    const r = evaluateQuestion(
      makeState(1, 'ANSWERED', { type: 'numerical', value: '1.67' }),
      key(1, '1.6666666'),
      meta
    );
    expect(r.marksAwarded).toBe(4);
  });

  it('"1.66" matches key "1.6666..." (truncate) → correct', () => {
    const r = evaluateQuestion(
      makeState(1, 'ANSWERED', { type: 'numerical', value: '1.66' }),
      key(1, '1.6666666'),
      meta
    );
    expect(r.marksAwarded).toBe(4);
  });
});

// ================================================================
// BONUS
// ================================================================
describe('BONUS questions', () => {
  const meta = makeSingleMeta(1);

  it('bonus → +fullMarks regardless of answer', () => {
    const r = evaluateQuestion(
      makeState(1, 'NOT_ANSWERED'),
      { qNum: 1, answer: 'BONUS', isBonus: true },
      meta
    );
    expect(r.marksAwarded).toBe(4);
    expect(r.status).toBe('BONUS');
  });
});

// ================================================================
// ANSWERED_AND_MARKED_FOR_REVIEW — counted for evaluation
// ================================================================
describe('Question status evaluation', () => {
  const meta = makeSingleMeta(1);

  it('ANSWERED_AND_MARKED_FOR_REVIEW is evaluated (not 0)', () => {
    const r = evaluateQuestion(
      makeState(1, 'ANSWERED_AND_MARKED_FOR_REVIEW', { type: 'single', value: 'C' }),
      key(1, 'C'),
      meta
    );
    expect(r.marksAwarded).toBe(4);
  });

  it('MARKED_FOR_REVIEW without saved response → 0', () => {
    const r = evaluateQuestion(makeState(1, 'MARKED_FOR_REVIEW'), key(1, 'C'), meta);
    expect(r.marksAwarded).toBe(0);
  });
});

// ================================================================
// FULL TEST AGGREGATION
// ================================================================
describe('evaluateFullTest — aggregation', () => {
  it('sums subject scores correctly', () => {
    const meta = makeSingleMeta(1);
    const questions: QuestionState[] = [
      makeState(1, 'ANSWERED', { type: 'single', value: 'A' }),
      makeState(2, 'ANSWERED', { type: 'single', value: 'B' }),
      makeState(3, 'NOT_ANSWERED'),
    ];
    // Add q2, q3 to meta
    meta.subjects[0].questionRange.end = 3;
    meta.subjects[0].sections[0].questionRange.end = 3;
    meta.totalQuestions = 3;

    const keyEntries: AnswerKeyEntry[] = [
      key(1, 'A'),
      key(2, 'C'), // wrong
      key(3, 'D'),
    ];

    const result = evaluateFullTest('sess1', 'paper1', questions, keyEntries, meta);
    expect(result.totalScore).toBe(4 + -1 + 0); // 3
    expect(result.correct).toBe(1);
    expect(result.incorrect).toBe(1);
    expect(result.unattempted).toBe(1);
  });
});

// ================================================================
// NUMERIC OPTION NOTATION (1/2/3/4 <-> A/B/C/D EQUIVALENCE)
// ================================================================
describe('Numeric 1/2/3/4 answer key equivalence', () => {
  const singleMeta = makeSingleMeta(1);
  const multiMeta = makeAdvancedMultiMeta({ start: 1, end: 10 });
  const numMeta = makeNumericalMeta('EXACT');

  it('normalizes single & multi numeric tokens cleanly', () => {
    expect(parseOptionKeyTokens('3')).toEqual(['C']);
    expect(parseOptionKeyTokens('(1)')).toEqual(['A']);
    expect(parseOptionKeyTokens('1, 3')).toEqual(['A', 'C']);
    expect(parseOptionKeyTokens('(2)(4)')).toEqual(['B', 'D']);
    expect(formatOptionKeyDisplay('3')).toBe('3 (C)');
    expect(formatOptionKeyDisplay('C')).toBe('C');
  });

  it('evaluates SINGLE_CORRECT user "C" against official key "3" → +4 CORRECT', () => {
    const r = evaluateQuestion(
      makeState(1, 'ANSWERED', { type: 'single', value: 'C' }),
      key(1, '3'),
      singleMeta
    );
    expect(r.status).toBe('CORRECT');
    expect(r.marksAwarded).toBe(4);
  });

  it('evaluates SINGLE_CORRECT wrong pick "B" against official key "(3)" → -1 INCORRECT', () => {
    const r = evaluateQuestion(
      makeState(1, 'ANSWERED', { type: 'single', value: 'B' }),
      key(1, '(3)'),
      singleMeta
    );
    expect(r.status).toBe('INCORRECT');
    expect(r.marksAwarded).toBe(-1);
  });

  it('evaluates MULTI_CORRECT partial and full marks with 1/2/3/4 keys', () => {
    const full = evaluateQuestion(
      makeState(1, 'ANSWERED', { type: 'multi', values: ['A', 'C'] }),
      key(1, '1, 3'),
      multiMeta
    );
    expect(full.status).toBe('CORRECT');
    expect(full.marksAwarded).toBe(4);

    const partial = evaluateQuestion(
      makeState(1, 'ANSWERED', { type: 'multi', values: ['B'] }),
      key(1, '(2)(4)'),
      multiMeta
    );
    expect(partial.status).toBe('PARTIAL');
    expect(partial.marksAwarded).toBe(1);

    const wrong = evaluateQuestion(
      makeState(1, 'ANSWERED', { type: 'multi', values: ['A', 'D'] }),
      key(1, '1,3'),
      multiMeta
    );
    expect(wrong.status).toBe('INCORRECT');
    expect(wrong.marksAwarded).toBe(-2);
  });

  it('does NOT map digits 1-4 inside NUMERICAL sections', () => {
    const match = evaluateQuestion(
      makeState(1, 'ANSWERED', { type: 'numerical', value: '3' }),
      key(1, '3'),
      numMeta
    );
    expect(match.status).toBe('CORRECT');
    expect(match.marksAwarded).toBe(4);
  });
});
