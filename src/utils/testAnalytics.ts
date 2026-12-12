// ============================================================
// Pure Test Analytics Computation Engine
// Powers Score Potential, Speed & Accuracy Matrix, Insights,
// Pacing & Speed, Chapter/Section Reports, & Question/Subject Journeys
// ============================================================

import {
  ExamVisitEvent,
  PaperMetadata,
  QuestionResult,
  TestResult,
} from '../types';

export type SpeedBucket = 'FAST' | 'AT_PAR' | 'SLOW';

export function getQuestionSubjectAndSection(qNum: number, paper: PaperMetadata) {
  for (const sub of paper.subjects) {
    for (const sec of sub.sections) {
      if (qNum >= sec.questionRange.start && qNum <= sec.questionRange.end) {
        return { subjectName: sub.name, section: sec };
      }
    }
    if (qNum >= sub.questionRange.start && qNum <= sub.questionRange.end) {
      return { subjectName: sub.name, section: sub.sections[0] ?? null };
    }
  }
  return { subjectName: 'GENERAL', section: null };
}

/** Par target time per question derived directly from paper duration & total questions. */
export function getTargetTimeMs(paper: PaperMetadata): number {
  const totalQ = Math.max(1, paper.totalQuestions);
  return Math.round((paper.durationMinutes * 60_000) / totalQ);
}

export function classifySpeedBucket(
  timeSpentMs: number,
  targetMs: number
): SpeedBucket {
  if (timeSpentMs <= targetMs * 0.75) return 'FAST';
  if (timeSpentMs <= targetMs * 1.25) return 'AT_PAR';
  return 'SLOW';
}

export function getSpeedAccuracyTag(
  qr: QuestionResult,
  targetMs: number
): { label: string; tone: 'emerald' | 'sky' | 'amber' | 'rose' | 'zinc' } {
  if (qr.status === 'UNATTEMPTED') {
    return { label: 'Skipped', tone: 'zinc' };
  }
  const speed = classifySpeedBucket(qr.timeSpentMs, targetMs);
  const isRight =
    qr.status === 'CORRECT' || qr.status === 'BONUS' || qr.status === 'PARTIAL';

  if (isRight) {
    if (speed === 'FAST') return { label: 'Fast & Correct', tone: 'emerald' };
    if (speed === 'AT_PAR') return { label: 'At Par & Correct', tone: 'sky' };
    return { label: 'Slow & Correct', tone: 'amber' };
  }
  if (speed === 'FAST') return { label: 'Fast & Incorrect', tone: 'rose' };
  if (speed === 'AT_PAR') return { label: 'At Par & Incorrect', tone: 'rose' };
  return { label: 'Slow & Incorrect', tone: 'amber' };
}

// ---- Speed & Accuracy Matrix ----
export interface SpeedAccuracyMatrix {
  targetTimeMs: number;
  fastCorrect: QuestionResult[];
  atParCorrect: QuestionResult[];
  slowCorrect: QuestionResult[];
  fastIncorrect: QuestionResult[];
  atParIncorrect: QuestionResult[];
  slowIncorrect: QuestionResult[];
  totalIncorrectTimeMs: number;
  slowIncorrectTimeMs: number;
  wrongTimeSharePct: number;
}

export function computeSpeedAccuracyMatrix(
  result: TestResult,
  paper: PaperMetadata,
  subjectFilter = 'ALL'
): SpeedAccuracyMatrix {
  const targetTimeMs = getTargetTimeMs(paper);
  const filtered = result.questions.filter((q) => {
    if (subjectFilter === 'ALL') return true;
    return getQuestionSubjectAndSection(q.qNum, paper).subjectName === subjectFilter;
  });

  const fastCorrect: QuestionResult[] = [];
  const atParCorrect: QuestionResult[] = [];
  const slowCorrect: QuestionResult[] = [];
  const fastIncorrect: QuestionResult[] = [];
  const atParIncorrect: QuestionResult[] = [];
  const slowIncorrect: QuestionResult[] = [];

  let totalIncorrectTimeMs = 0;
  let slowIncorrectTimeMs = 0;
  const totalScopedTimeMs = Math.max(
    1,
    filtered.reduce((s, q) => s + q.timeSpentMs, 0)
  );

  for (const qr of filtered) {
    const speed = classifySpeedBucket(qr.timeSpentMs, targetTimeMs);
    if (
      qr.status === 'CORRECT' ||
      qr.status === 'BONUS' ||
      qr.status === 'PARTIAL'
    ) {
      if (speed === 'FAST') fastCorrect.push(qr);
      else if (speed === 'AT_PAR') atParCorrect.push(qr);
      else slowCorrect.push(qr);
    } else if (qr.status === 'INCORRECT') {
      totalIncorrectTimeMs += qr.timeSpentMs;
      if (speed === 'FAST') fastIncorrect.push(qr);
      else if (speed === 'AT_PAR') atParIncorrect.push(qr);
      else {
        slowIncorrect.push(qr);
        slowIncorrectTimeMs += qr.timeSpentMs;
      }
    }
  }

  return {
    targetTimeMs,
    fastCorrect,
    atParCorrect,
    slowCorrect,
    fastIncorrect,
    atParIncorrect,
    slowIncorrect,
    totalIncorrectTimeMs,
    slowIncorrectTimeMs,
    wrongTimeSharePct: Math.round(
      (totalIncorrectTimeMs / totalScopedTimeMs) * 100
    ),
  };
}

// ---- Score Potential ----
export interface ScorePotentialSummary {
  scopeLabel: string;
  actualScore: number;
  maxScore: number;
  recoverableSwing: number;
  score50: number;
  gain50: number;
  score75: number;
  gain75: number;
  score100: number;
  gain100: number;
  incorrectItems: Array<{
    qNum: number;
    subjectName: string;
    marksAwarded: number;
    fullMarks: number;
  }>;
}

export function computeScorePotential(
  result: TestResult,
  paper: PaperMetadata,
  scope = 'ALL'
): ScorePotentialSummary {
  const scopedQuestions = result.questions.filter((q) => {
    if (scope === 'ALL') return true;
    return getQuestionSubjectAndSection(q.qNum, paper).subjectName === scope;
  });

  const subObj =
    scope === 'ALL'
      ? null
      : result.subjects.find((s) => s.subjectName === scope) ?? null;

  const actualScore = subObj
    ? subObj.score
    : scopedQuestions.reduce((s, q) => s + q.marksAwarded, 0);
  const maxScore = subObj ? subObj.maxScore : result.maxScore;

  let recoverableSwing = 0;
  const incorrectItems: ScorePotentialSummary['incorrectItems'] = [];

  for (const qr of scopedQuestions) {
    const meta = getQuestionSubjectAndSection(qr.qNum, paper);
    const full = meta.section?.fullMarks ?? 4;
    if (qr.status === 'INCORRECT') {
      recoverableSwing += Math.max(0, full - qr.marksAwarded);
      incorrectItems.push({
        qNum: qr.qNum,
        subjectName: meta.subjectName,
        marksAwarded: qr.marksAwarded,
        fullMarks: full,
      });
    } else if (qr.status === 'PARTIAL') {
      recoverableSwing += Math.max(0, full - qr.marksAwarded);
    }
  }

  const cap = (n: number) => Math.min(maxScore, n);
  const gain50 = Math.round(recoverableSwing * 0.5);
  const gain75 = Math.round(recoverableSwing * 0.75);
  const gain100 = Math.round(recoverableSwing);

  return {
    scopeLabel: scope === 'ALL' ? 'Overall' : scope,
    actualScore,
    maxScore,
    recoverableSwing,
    score50: cap(actualScore + gain50),
    gain50,
    score75: cap(actualScore + gain75),
    gain75,
    score100: cap(actualScore + gain100),
    gain100,
    incorrectItems,
  };
}

// ---- Streaks, Insights & Pacing ----
export interface TestInsightsData {
  targetTimeMs: number;
  incorrectQuestions: QuestionResult[];
  negativeMarksTotal: number;
  masteredQuestions: QuestionResult[];
  bestStreak: QuestionResult[];
  worstStreak: QuestionResult[];
  confusedQuestions: QuestionResult[];
  quickGuesses: QuestionResult[];
  quickGuessPosMarks: number;
  quickGuessNegMarks: number;
  slowUnattempted: QuestionResult[];
  unvisitedQuick: QuestionResult[];
  avgTimeCorrectMs: number;
  avgTimeIncorrectMs: number;
  avgTimeUnattemptedMs: number;
  quarterlyAccuracy: Array<{
    label: string;
    accuracyPct: number;
    correct: number;
    attempted: number;
  }>;
  marksPerMinute: Array<{
    subjectName: string;
    score: number;
    timeMs: number;
    mpm: number;
    accuracyPct: number;
  }>;
  bestSubject: TestResult['subjects'][number] | null;
  needsWorkSubject: TestResult['subjects'][number] | null;
}

export function computeTestInsights(
  result: TestResult,
  paper: PaperMetadata
): TestInsightsData {
  const targetTimeMs = getTargetTimeMs(paper);
  const sortedQs = [...result.questions].sort((a, b) => a.qNum - b.qNum);

  const incorrectQuestions = sortedQs.filter((q) => q.status === 'INCORRECT');
  const negativeMarksTotal = incorrectQuestions.reduce(
    (s, q) => s + Math.abs(q.marksAwarded),
    0
  );

  const masteredQuestions = sortedQs.filter(
    (q) =>
      (q.status === 'CORRECT' || q.status === 'BONUS') &&
      q.timeSpentMs <= targetTimeMs * 0.75
  );

  // Streaks (Best Run & Worst Run across Q1..QN)
  let bestStreak: QuestionResult[] = [];
  let curGood: QuestionResult[] = [];
  let worstStreak: QuestionResult[] = [];
  let curBad: QuestionResult[] = [];

  for (const q of sortedQs) {
    if (q.status === 'CORRECT' || q.status === 'BONUS' || q.status === 'PARTIAL') {
      curGood.push(q);
      if (curGood.length > bestStreak.length) bestStreak = [...curGood];
      curBad = [];
    } else if (q.status === 'INCORRECT') {
      curBad.push(q);
      if (curBad.length > worstStreak.length) worstStreak = [...curBad];
      curGood = [];
    } else {
      curGood = [];
      curBad = [];
    }
  }

  // Confused questions: edited/changed answer multiple times OR visited >= 2 times & missed/partial/marked
  const confusedQuestions = sortedQs.filter((q) => {
    const changes = result.answerChangesByQ?.[q.qNum] ?? 0;
    const revisits = result.revisitsByQ?.[q.qNum] ?? 0;
    if (changes >= 2 || (revisits >= 3 && q.status !== 'UNATTEMPTED')) {
      return true;
    }
    if (result.visitLog) {
      const visits = result.visitLog.filter((v) => v.qNum === q.qNum);
      if (visits.some((v) => v.wasMarkedForReview) && revisits >= 2) return true;
    }
    return false;
  });

  // Quick Guesses (< 15s on attempted)
  const quickGuesses = sortedQs.filter(
    (q) =>
      q.status !== 'UNATTEMPTED' &&
      q.timeSpentMs > 0 &&
      q.timeSpentMs < 15_000
  );
  const quickGuessPosMarks = quickGuesses
    .filter((q) => q.marksAwarded > 0)
    .reduce((s, q) => s + q.marksAwarded, 0);
  const quickGuessNegMarks = quickGuesses
    .filter((q) => q.marksAwarded < 0)
    .reduce((s, q) => s + Math.abs(q.marksAwarded), 0);

  // Slow Unattempted (>= 45s spent then skipped)
  const slowUnattempted = sortedQs.filter(
    (q) => q.status === 'UNATTEMPTED' && q.timeSpentMs >= 45_000
  );

  // Unvisited / barely opened (< 5s skipped)
  const unvisitedQuick = sortedQs.filter(
    (q) => q.status === 'UNATTEMPTED' && q.timeSpentMs < 5_000
  );

  const avg = (list: QuestionResult[]) =>
    list.length > 0
      ? Math.round(list.reduce((s, q) => s + q.timeSpentMs, 0) / list.length)
      : 0;

  const correctList = sortedQs.filter(
    (q) => q.status === 'CORRECT' || q.status === 'BONUS'
  );
  const unattemptedList = sortedQs.filter((q) => q.status === 'UNATTEMPTED');

  // Quarterly Accuracy (4 chronological quarters)
  const chunkSize = Math.max(1, Math.ceil(sortedQs.length / 4));
  const quarterlyAccuracy = [0, 1, 2, 3]
    .map((idx) => {
      const slice = sortedQs.slice(idx * chunkSize, (idx + 1) * chunkSize);
      const corr = slice.filter(
        (q) => q.status === 'CORRECT' || q.status === 'BONUS'
      ).length;
      const att = slice.filter((q) => q.status !== 'UNATTEMPTED').length;
      return {
        label: `Part ${idx + 1}`,
        accuracyPct: att > 0 ? Math.round((corr / att) * 100) : 0,
        correct: corr,
        attempted: att,
      };
    })
    .filter((q) => q.attempted > 0 || sortedQs.length >= 4);

  const marksPerMinute = result.subjects
    .map((sub) => {
      const mins = Math.max(sub.timeSpentMs / 60_000, 1 / 60);
      return {
        subjectName: sub.subjectName,
        score: sub.score,
        timeMs: sub.timeSpentMs,
        mpm: sub.timeSpentMs > 0 ? +(sub.score / mins).toFixed(2) : 0,
        accuracyPct: Math.round(sub.accuracy * 100),
      };
    })
    .sort((a, b) => b.mpm - a.mpm);

  const rankedSubs = [...result.subjects].sort((a, b) => {
    const accDiff = b.accuracy - a.accuracy;
    if (Math.abs(accDiff) > 0.01) return accDiff;
    return b.score - a.score;
  });

  return {
    targetTimeMs,
    incorrectQuestions,
    negativeMarksTotal,
    masteredQuestions,
    bestStreak,
    worstStreak,
    confusedQuestions,
    quickGuesses,
    quickGuessPosMarks,
    quickGuessNegMarks,
    slowUnattempted,
    unvisitedQuick,
    avgTimeCorrectMs: avg(correctList),
    avgTimeIncorrectMs: avg(incorrectQuestions),
    avgTimeUnattemptedMs: avg(unattemptedList),
    quarterlyAccuracy,
    marksPerMinute,
    bestSubject: rankedSubs[0] ?? null,
    needsWorkSubject:
      rankedSubs.length > 1 ? rankedSubs[rankedSubs.length - 1] : null,
  };
}

// ---- Subject Journey & Question Journey ----
export interface SubjectJourneySegment {
  segmentIndex: number;
  subjectName: string;
  isStart: boolean;
  spentMs: number;
  attemptedCount: number;
  visitedCount: number;
  totalVisits: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  qNums: Array<{ qNum: number; status: QuestionResult['status'] }>;
}

export function computeSubjectJourney(
  result: TestResult,
  paper: PaperMetadata
): {
  segments: SubjectJourneySegment[];
  totalSwitches: number;
  totalTimeMs: number;
} {
  const log = result.visitLog ?? [];
  if (log.length === 0) {
    return { segments: [], totalSwitches: 0, totalTimeMs: 0 };
  }

  const qResMap = new Map(result.questions.map((q) => [q.qNum, q]));
  const rawGroups: Array<{ subjectName: string; events: ExamVisitEvent[] }> = [];

  for (const ev of log) {
    const sub =
      ev.subjectName || getQuestionSubjectAndSection(ev.qNum, paper).subjectName;
    const prev = rawGroups[rawGroups.length - 1];
    if (prev && prev.subjectName === sub) {
      prev.events.push(ev);
    } else {
      rawGroups.push({ subjectName: sub, events: [ev] });
    }
  }

  const segments: SubjectJourneySegment[] = rawGroups.map((g, idx) => {
    const uniqueQs = Array.from(new Set(g.events.map((e) => e.qNum)));
    const qNums = uniqueQs.map((qn) => ({
      qNum: qn,
      status: qResMap.get(qn)?.status ?? ('UNATTEMPTED' as const),
    }));
    const correctCount = qNums.filter(
      (q) => q.status === 'CORRECT' || q.status === 'BONUS' || q.status === 'PARTIAL'
    ).length;
    const wrongCount = qNums.filter((q) => q.status === 'INCORRECT').length;
    const skippedCount = qNums.filter((q) => q.status === 'UNATTEMPTED').length;

    return {
      segmentIndex: idx + 1,
      subjectName: g.subjectName,
      isStart: idx === 0,
      spentMs: g.events.reduce((s, e) => s + e.durationMs, 0),
      attemptedCount: correctCount + wrongCount,
      visitedCount: uniqueQs.length,
      totalVisits: g.events.length,
      correctCount,
      wrongCount,
      skippedCount,
      qNums,
    };
  });

  return {
    segments,
    totalSwitches: Math.max(0, segments.length - 1),
    totalTimeMs: segments.reduce((s, seg) => s + seg.spentMs, 0),
  };
}

export interface QuestionJourneyChunk {
  chunkIndex: number;
  label: string;
  visits: Array<
    ExamVisitEvent & {
      evalStatus: QuestionResult['status'];
    }
  >;
}

export function computeQuestionJourneyChunks(
  result: TestResult,
  chunkMinutes = 30
): QuestionJourneyChunk[] {
  const log = result.visitLog ?? [];
  if (log.length === 0) return [];

  const qMap = new Map(result.questions.map((q) => [q.qNum, q.status]));
  const chunkMs = Math.max(5, chunkMinutes) * 60_000;
  const bucketMap = new Map<number, QuestionJourneyChunk['visits']>();

  for (const ev of log) {
    const idx = Math.floor(Math.max(0, ev.elapsedExamMs) / chunkMs);
    const list = bucketMap.get(idx) ?? [];
    list.push({
      ...ev,
      evalStatus: qMap.get(ev.qNum) ?? 'UNATTEMPTED',
    });
    bucketMap.set(idx, list);
  }

  return Array.from(bucketMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([idx, visits]) => ({
      chunkIndex: idx,
      label: `${idx * chunkMinutes} - ${(idx + 1) * chunkMinutes} min`,
      visits,
    }));
}
