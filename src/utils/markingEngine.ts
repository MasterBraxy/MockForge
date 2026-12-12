// ============================================================
// Marking Engine — Pure, Zero-Error TypeScript
// No side effects. All functions are deterministic.
// ============================================================

import {
  QuestionResult,
  QuestionState,
  AnswerKeyEntry,
  AnswerKeyValue,
  PaperMetadata,
  SectionRule,
  SubjectInfo,
  SubjectResult,
  SectionResult,
  TestResult,
  UserResponse,
  PartialMarkingMode,
  ExamVisitEvent,
} from '../types';

// ---- Option Token Helpers (A/B/C/D <-> 1/2/3/4 equivalence) ----
const DIGIT_TO_OPTION_LETTER: Record<string, string> = {
  '1': 'A',
  '2': 'B',
  '3': 'C',
  '4': 'D',
};

/** Normalizes a single option token (`"3"`, `"(3)"`, `"c"`, `"(C)"`) to `"A".."D"`. */
export function normalizeOptionToken(raw: string): string {
  const cleaned = raw.trim().replace(/^[(\s]+|[)\s]+$/g, '').toUpperCase();
  return DIGIT_TO_OPTION_LETTER[cleaned] ?? cleaned;
}

/**
 * Parses single- or multi-correct option keys in either A–D or 1–4 notation:
 * e.g. "C", "3", "(3)", "1,3", "(1)(3)", "1 OR 3", "B, C, D", "1 & 4".
 */
export function parseOptionKeyTokens(keyAnswer: AnswerKeyValue): string[] {
  const raw = String(keyAnswer).trim().toUpperCase();
  if (!raw || raw === 'BONUS') return [];

  const parts = raw
    .replace(/\bOR\b/g, ',')
    .replace(/\)\s*\(/g, ',')
    .replace(/[()]/g, '')
    .split(/[\s,/;&+]+/)
    .map((t) => normalizeOptionToken(t))
    .filter(Boolean);

  if (parts.length === 1 && /^[A-D1-4]{2,4}$/.test(parts[0])) {
    return Array.from(new Set(parts[0].split('').map((c) => normalizeOptionToken(c))));
  }

  return Array.from(new Set(parts));
}

/** Formats an option key for UI display, showing both `"3"` and `"C"` when numeric notation is used. */
export function formatOptionKeyDisplay(keyAnswer: AnswerKeyValue): string {
  const raw = String(keyAnswer).trim();
  const normalized = parseOptionKeyTokens(keyAnswer);
  if (normalized.length === 0) return raw;
  const rawUpper = raw.replace(/[()\s]+/g, '').toUpperCase();
  const normJoined = normalized.join(',');
  if (rawUpper === normJoined || rawUpper.replace(/,/g, '') === normalized.join('')) {
    return normJoined;
  }
  return `${raw} (${normalized.join(', ')})`;
}

// ---- Numeric Helpers ----
const EPS = 1e-9;

function parseNumericInput(raw: string | undefined): number | null {
  if (!raw) return null;
  const s = raw.trim().replace(/^[+]/, '');
  const n = parseFloat(s);
  if (!isFinite(n)) return null;
  return n;
}

function roundTo2(n: number): number {
  return Math.round(n * 100) / 100;
}

function truncateTo2(n: number): number {
  return Math.trunc(n * 100) / 100;
}

function numericsMatch(
  userVal: number,
  keyVal: number,
  numericalRule?: string
): boolean {
  if (Math.abs(userVal - keyVal) <= EPS) return true;
  if (numericalRule === 'ROUND_OR_TRUNCATE_2_DECIMALS') {
    return (
      Math.abs(userVal - roundTo2(keyVal)) <= EPS ||
      Math.abs(userVal - truncateTo2(keyVal)) <= EPS
    );
  }
  if (numericalRule === 'NEAREST_INTEGER') {
    return Math.abs(userVal - Math.round(keyVal)) <= EPS;
  }
  return false;
}

// ---- Answer Key Value Parsing ----
function parseKeyValue(keyVal: AnswerKeyValue): Array<number | { min: number; max: number }> {
  if (typeof keyVal === 'object' && 'min' in keyVal) return [keyVal];
  if (typeof keyVal === 'object' && 'values' in keyVal) return keyVal.values;

  const s = String(keyVal).trim();

  // Range: "1.72-1.75" or "1.72 to 1.75" (handle negative: "-5 to -3" or "-5--3")
  const rangeRe =
    /^(-?[\d.]+)\s*(?:to|-(?![\d.]*$))\s*(-?[\d.]+)$|^(-?[\d.]+)-(-?[\d.]+)$/;
  const rangeMatch = s.match(rangeRe);
  if (rangeMatch) {
    const minV = parseFloat(rangeMatch[1] ?? rangeMatch[3]);
    const maxV = parseFloat(rangeMatch[2] ?? rangeMatch[4]);
    if (!isNaN(minV) && !isNaN(maxV))
      return [{ min: Math.min(minV, maxV), max: Math.max(minV, maxV) }];
  }

  // Multiple values: "2 OR 4" or "2,4"
  if (/\bOR\b|,/.test(s)) {
    return s.split(/\bOR\b|,/).map((p) => {
      const n = parseFloat(p.trim());
      return isNaN(n) ? 0 : n;
    });
  }

  // Single numeric
  const n = parseFloat(s);
  if (!isNaN(n)) return [n];

  return [];
}

function checkNumericalAnswer(
  userInput: string,
  keyVal: AnswerKeyValue,
  numericalRule?: string
): boolean {
  const userVal = parseNumericInput(userInput);
  if (userVal === null) return false;

  const possibilities = parseKeyValue(keyVal);

  for (const p of possibilities) {
    if (typeof p === 'object' && 'min' in p) {
      if (userVal >= p.min - EPS && userVal <= p.max + EPS) return true;
    } else {
      if (numericsMatch(userVal, p as number, numericalRule)) return true;
    }
  }
  return false;
}

// ---- Section Lookup ----
function getSectionForQuestion(
  qNum: number,
  metadata: PaperMetadata
): { section: SectionRule; subject: SubjectInfo } | null {
  for (const subject of metadata.subjects) {
    for (const section of subject.sections) {
      if (qNum >= section.questionRange.start && qNum <= section.questionRange.end) {
        return { section, subject };
      }
    }
  }
  return null;
}

// ---- Core Evaluator ----
export function evaluateQuestion(
  state: QuestionState,
  keyEntry: AnswerKeyEntry,
  metadata: PaperMetadata
): QuestionResult {
  const qNum = state.qNum;
  const info = getSectionForQuestion(qNum, metadata);
  const section = info?.section;

  const base: Omit<QuestionResult, 'marksAwarded' | 'status' | 'reason'> = {
    qNum,
    userResponse: state.response,
    officialAnswer: keyEntry.answer,
    timeSpentMs: state.timeSpentMs,
  };

  // Bonus questions
  if (keyEntry.isBonus || String(keyEntry.answer).trim().toUpperCase() === 'BONUS') {
    const award = section?.fullMarks ?? 4;
    return {
      ...base,
      marksAwarded: award,
      status: 'BONUS',
      reason: `Bonus question — +${award} to all.`,
    };
  }

  // Unattempted statuses
  if (
    state.status === 'NOT_VISITED' ||
    state.status === 'NOT_ANSWERED' ||
    (state.status === 'MARKED_FOR_REVIEW' && !hasResponse(state.response))
  ) {
    return { ...base, marksAwarded: 0, status: 'UNATTEMPTED', reason: 'Not attempted.' };
  }

  if (!section) {
    return { ...base, marksAwarded: 0, status: 'UNATTEMPTED', reason: 'Section not found.' };
  }

  const { fullMarks, negativeMarks, partialMarkingMode, numericalRule } = section;

  switch (section.questionType) {
    case 'SINGLE_CORRECT':
    case 'MATCHING_LIST':
      return evalSingleCorrect(base, state.response, keyEntry.answer, fullMarks, negativeMarks);

    case 'MULTI_CORRECT':
      return evalMultiCorrect(
        base,
        state.response,
        keyEntry.answer,
        fullMarks,
        negativeMarks,
        partialMarkingMode
      );

    case 'NUMERICAL':
      return evalNumerical(
        base,
        state.response,
        keyEntry.answer,
        fullMarks,
        negativeMarks,
        numericalRule
      );

    default:
      return { ...base, marksAwarded: 0, status: 'UNATTEMPTED', reason: 'Unknown question type.' };
  }
}

function hasResponse(response?: UserResponse): boolean {
  if (!response) return false;
  if (response.type === 'single') return response.value.trim() !== '';
  if (response.type === 'multi') return response.values.length > 0;
  if (response.type === 'numerical') return response.value.trim() !== '';
  return false;
}

function evalSingleCorrect(
  base: Omit<QuestionResult, 'marksAwarded' | 'status' | 'reason'>,
  response: UserResponse | undefined,
  keyAnswer: AnswerKeyValue,
  fullMarks: number,
  negativeMarks: number
): QuestionResult {
  if (!response || response.type !== 'single' || !response.value) {
    return { ...base, marksAwarded: 0, status: 'UNATTEMPTED', reason: 'No answer given.' };
  }

  const userAns = normalizeOptionToken(response.value);
  const validOptions = parseOptionKeyTokens(keyAnswer);
  const displayKey = formatOptionKeyDisplay(keyAnswer);

  if (validOptions.includes(userAns)) {
    return {
      ...base,
      marksAwarded: fullMarks,
      status: 'CORRECT',
      reason:
        displayKey !== userAns
          ? `Correct (+${fullMarks}): Selected ${userAns} (matches ${displayKey}).`
          : `Correct (+${fullMarks}): Selected ${userAns}.`,
    };
  }
  return {
    ...base,
    marksAwarded: negativeMarks,
    status: 'INCORRECT',
    reason: `Incorrect (${negativeMarks}): Selected ${userAns}, correct is ${displayKey}.`,
  };
}

function evalMultiCorrect(
  base: Omit<QuestionResult, 'marksAwarded' | 'status' | 'reason'>,
  response: UserResponse | undefined,
  keyAnswer: AnswerKeyValue,
  fullMarks: number,
  negativeMarks: number,
  partialMarkingMode: PartialMarkingMode
): QuestionResult {
  const correctTokens = parseOptionKeyTokens(keyAnswer);
  const correctSet = new Set(correctTokens);

  if (!response || response.type !== 'multi' || response.values.length === 0) {
    return { ...base, marksAwarded: 0, status: 'UNATTEMPTED', reason: 'No options selected.' };
  }

  const userSet = new Set(response.values.map((v) => normalizeOptionToken(v)));

  // Check for any wrong option
  const hasWrong = correctSet.size === 0 || [...userSet].some((v) => !correctSet.has(v));

  if (partialMarkingMode === 'NONE') {
    if (hasWrong || userSet.size !== correctSet.size) {
      return {
        ...base,
        marksAwarded: negativeMarks,
        status: 'INCORRECT',
        reason: `Incorrect (${negativeMarks}): Selected [${[...userSet].join(',')}], correct is [${[...correctSet].join(',')}].`,
      };
    }
    return {
      ...base,
      marksAwarded: fullMarks,
      status: 'CORRECT',
      reason: `Correct (+${fullMarks}): All correct options selected.`,
    };
  }

  // JEE_ADV_PARTIAL mode
  if (hasWrong) {
    return {
      ...base,
      marksAwarded: negativeMarks,
      status: 'INCORRECT',
      reason: `Incorrect (${negativeMarks}): Selected at least one wrong option.`,
    };
  }

  // All selected are correct — compute partial marks
  const c = correctSet.size;
  const s = userSet.size;

  if (s === c) {
    return {
      ...base,
      marksAwarded: fullMarks,
      status: 'CORRECT',
      reason: `Correct (+${fullMarks}): All ${c} correct options selected.`,
    };
  }

  // Partial marking table (JEE Advanced scheme)
  let partial = 0;
  if (c === 4 && s === 3) partial = 3;
  else if (c >= 3 && s === 2) partial = 2;
  else if (c >= 2 && s === 1) partial = 1;
  else if (c === 3 && s === 2) partial = 2;
  else if (c === 2 && s === 1) partial = 1;
  // Any remaining (s > c handled above by exact match, s < c with no wrong)
  else partial = Math.max(1, s);

  return {
    ...base,
    marksAwarded: partial,
    status: 'PARTIAL',
    reason: `Partial (+${partial}): Selected [${[...userSet].join(',')}] out of [${[...correctSet].join(',')}].`,
  };
}

function evalNumerical(
  base: Omit<QuestionResult, 'marksAwarded' | 'status' | 'reason'>,
  response: UserResponse | undefined,
  keyAnswer: AnswerKeyValue,
  fullMarks: number,
  negativeMarks: number,
  numericalRule?: string
): QuestionResult {
  if (!response || response.type !== 'numerical' || !response.value.trim()) {
    return { ...base, marksAwarded: 0, status: 'UNATTEMPTED', reason: 'No numerical answer entered.' };
  }

  const userInput = response.value.trim();
  const isCorrect = checkNumericalAnswer(userInput, keyAnswer, numericalRule);

  if (isCorrect) {
    return {
      ...base,
      marksAwarded: fullMarks,
      status: 'CORRECT',
      reason: `Correct (+${fullMarks}): ${userInput} matches key ${keyAnswer}.`,
    };
  }

  return {
    ...base,
    marksAwarded: negativeMarks,
    status: 'INCORRECT',
    reason: `Incorrect (${negativeMarks}): ${userInput} does not match key ${keyAnswer}.`,
  };
}

// ---- Full Test Evaluation ----
export function evaluateFullTest(
  sessionId: string,
  paperId: string,
  questions: QuestionState[],
  keyEntries: AnswerKeyEntry[],
  metadata: PaperMetadata,
  visitLog?: ExamVisitEvent[]
): TestResult {
  const keyMap = new Map(keyEntries.map((e) => [e.qNum, e]));

  const questionResults: QuestionResult[] = questions.map((qState) => {
    const keyEntry = keyMap.get(qState.qNum);
    if (!keyEntry) {
      return {
        qNum: qState.qNum,
        marksAwarded: 0,
        status: 'UNATTEMPTED' as const,
        reason: 'No answer key entry.',
        officialAnswer: '?',
        timeSpentMs: qState.timeSpentMs,
      };
    }
    return evaluateQuestion(qState, keyEntry, metadata);
  });

  // Aggregate by subject
  const subjectResults: SubjectResult[] = metadata.subjects.map((sub) => {
    const subQNums = new Set<number>();
    for (let n = sub.questionRange.start; n <= sub.questionRange.end; n++) subQNums.add(n);

    const subQResults = questionResults.filter((r) => subQNums.has(r.qNum));
    const sectionResults: SectionResult[] = sub.sections.map((sec) => {
      const secResults = subQResults.filter(
        (r) => r.qNum >= sec.questionRange.start && r.qNum <= sec.questionRange.end
      );
      return {
        sectionName: sec.sectionName,
        score: secResults.reduce((s, r) => s + r.marksAwarded, 0),
        maxScore: (sec.questionRange.end - sec.questionRange.start + 1) * sec.fullMarks,
        correct: secResults.filter((r) => r.status === 'CORRECT').length,
        partial: secResults.filter((r) => r.status === 'PARTIAL').length,
        incorrect: secResults.filter((r) => r.status === 'INCORRECT').length,
        unattempted: secResults.filter((r) => r.status === 'UNATTEMPTED').length,
      };
    });

    const score = subQResults.reduce((s, r) => s + r.marksAwarded, 0);
    const maxScore = sectionResults.reduce((s, r) => s + r.maxScore, 0);
    const correct = subQResults.filter((r) => r.status === 'CORRECT' || r.status === 'BONUS').length;
    const partial = subQResults.filter((r) => r.status === 'PARTIAL').length;
    const incorrect = subQResults.filter((r) => r.status === 'INCORRECT').length;
    const unattempted = subQResults.filter((r) => r.status === 'UNATTEMPTED').length;
    const attempted = correct + partial + incorrect;

    return {
      subjectName: sub.name,
      score,
      maxScore,
      correct,
      partial,
      incorrect,
      unattempted,
      accuracy: attempted > 0 ? (correct + partial * 0.5) / attempted : 0,
      timeSpentMs: subQResults.reduce((s, r) => s + r.timeSpentMs, 0),
      sections: sectionResults,
    };
  });

  const totalScore = questionResults.reduce((s, r) => s + r.marksAwarded, 0);
  const maxScore = subjectResults.reduce((s, r) => s + r.maxScore, 0);
  const correct = questionResults.filter((r) => r.status === 'CORRECT' || r.status === 'BONUS').length;
  const partial = questionResults.filter((r) => r.status === 'PARTIAL').length;
  const incorrect = questionResults.filter((r) => r.status === 'INCORRECT').length;
  const unattempted = questionResults.filter((r) => r.status === 'UNATTEMPTED').length;
  const attempted = correct + partial + incorrect;

  const answerChangesByQ: Record<number, number> = {};
  const revisitsByQ: Record<number, number> = {};
  for (const q of questions) {
    if (q.answerChanges !== undefined) answerChangesByQ[q.qNum] = q.answerChanges;
    if (q.revisitCount !== undefined) revisitsByQ[q.qNum] = q.revisitCount;
  }

  return {
    id: `result-${Date.now()}`,
    paperId,
    sessionId,
    submittedAt: Date.now(),
    totalScore,
    maxScore,
    percentage: maxScore > 0 ? (totalScore / maxScore) * 100 : 0,
    accuracy: attempted > 0 ? correct / attempted : 0,
    attempted,
    correct,
    partial,
    incorrect,
    unattempted,
    totalTimeMs: questions.reduce((s, q) => s + q.timeSpentMs, 0),
    subjects: subjectResults,
    questions: questionResults,
    visitLog,
    answerChangesByQ: Object.keys(answerChangesByQ).length > 0 ? answerChangesByQ : undefined,
    revisitsByQ: Object.keys(revisitsByQ).length > 0 ? revisitsByQ : undefined,
  };
}
