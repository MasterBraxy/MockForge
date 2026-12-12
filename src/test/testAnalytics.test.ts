// ============================================================
// Test Analytics Engine & Visit Journey Unit Tests
// Covers Score Potential, Speed & Accuracy Matrix, Insights,
// Question Journey 30-min chunks, & Subject Switch Segments
// ============================================================

import { describe, it, expect } from 'vitest';
import { ExamSession, PaperMetadata, QuestionResult, TestResult } from '../types';
import {
  beginExamSession,
  finalizeSessionForSubmit,
  pauseExamSession,
  resumeExamSession,
  switchActiveQuestion,
  updateQuestionInSession,
} from '../utils/examTimer';
import {
  computeQuestionJourneyChunks,
  computeScorePotential,
  computeSpeedAccuracyMatrix,
  computeSubjectJourney,
  computeTestInsights,
} from '../utils/testAnalytics';

function makePaper(): PaperMetadata {
  return {
    id: 'p-adv',
    title: 'Sample Test',
    examType: 'JEE_ADVANCED',
    durationMinutes: 180,
    totalMarks: 180,
    totalQuestions: 48,
    subjects: [
      {
        name: 'PHYSICS',
        questionRange: { start: 1, end: 16 },
        sections: [
          {
            sectionName: 'Sec 1',
            questionType: 'SINGLE_CORRECT',
            questionRange: { start: 1, end: 16 },
            fullMarks: 4,
            negativeMarks: -1,
            partialMarkingMode: 'NONE',
          },
        ],
      },
      {
        name: 'CHEMISTRY',
        questionRange: { start: 17, end: 32 },
        sections: [
          {
            sectionName: 'Sec 1',
            questionType: 'SINGLE_CORRECT',
            questionRange: { start: 17, end: 32 },
            fullMarks: 4,
            negativeMarks: -1,
            partialMarkingMode: 'NONE',
          },
        ],
      },
      {
        name: 'MATHEMATICS',
        questionRange: { start: 33, end: 48 },
        sections: [
          {
            sectionName: 'Sec 1',
            questionType: 'SINGLE_CORRECT',
            questionRange: { start: 33, end: 48 },
            fullMarks: 4,
            negativeMarks: -2,
            partialMarkingMode: 'NONE',
          },
        ],
      },
    ],
  };
}

function makeSampleResult(): TestResult {
  // Construct 48 questions: actual score = 59/180, 8 wrong losing -9 -> +40 swing = 99/180
  const wrongSet = new Map<number, number>([
    [3, -1],
    [10, -1],
    [11, -1],
    [12, -1],
    [14, -1],
    [30, -1],
    [39, -2],
    [43, -1],
  ]);

  // Fast/par/slow times vs target (180m / 48Q = 225s = 3m 45s)
  const questions: QuestionResult[] = Array.from({ length: 48 }, (_, i) => {
    const qNum = i + 1;
    if (wrongSet.has(qNum)) {
      return {
        qNum,
        marksAwarded: wrongSet.get(qNum)!,
        status: 'INCORRECT',
        reason: 'Wrong',
        officialAnswer: 'A',
        timeSpentMs: qNum === 11 ? 60_000 : 300_000, // Q11 Fast & Incorrect, others Slow & Incorrect
      };
    }
    if ((qNum >= 4 && qNum <= 9) || (qNum >= 18 && qNum <= 28)) {
      return {
        qNum,
        marksAwarded: 4,
        status: 'CORRECT',
        reason: 'Correct',
        officialAnswer: 'A',
        timeSpentMs: qNum === 24 ? 90_000 : 250_000,
      };
    }
    return {
      qNum,
      marksAwarded: 0,
      status: 'UNATTEMPTED',
      reason: 'Skip',
      officialAnswer: 'A',
      timeSpentMs: qNum === 2 ? 75_000 : 2_000,
    };
  });

  // Total 17 * 4 - 9 = 68 - 9 = 59
  return {
    id: 'res-1',
    paperId: 'p-adv',
    sessionId: 's-1',
    submittedAt: Date.now(),
    totalScore: 59,
    maxScore: 180,
    percentage: (59 / 180) * 100,
    accuracy: 17 / 25,
    attempted: 25,
    correct: 17,
    partial: 0,
    incorrect: 8,
    unattempted: 23,
    totalTimeMs: questions.reduce((s, q) => s + q.timeSpentMs, 0),
    subjects: [
      {
        subjectName: 'PHYSICS',
        score: 19,
        maxScore: 60,
        correct: 6,
        partial: 0,
        incorrect: 5,
        unattempted: 5,
        accuracy: 6 / 11,
        timeSpentMs: 1_800_000,
        sections: [],
      },
      {
        subjectName: 'CHEMISTRY',
        score: 43,
        maxScore: 60,
        correct: 11,
        partial: 0,
        incorrect: 1,
        unattempted: 4,
        accuracy: 11 / 12,
        timeSpentMs: 1_200_000,
        sections: [],
      },
      {
        subjectName: 'MATHEMATICS',
        score: -3,
        maxScore: 60,
        correct: 0,
        partial: 0,
        incorrect: 2,
        unattempted: 14,
        accuracy: 0,
        timeSpentMs: 900_000,
        sections: [],
      },
    ],
    questions,
  };
}

describe('testAnalytics engine', () => {
  it('computes Score Potential accurately for 50% / 75% / 100% error reduction', () => {
    const paper = makePaper();
    const res = makeSampleResult();

    const pot = computeScorePotential(res, paper, 'ALL');
    expect(pot.actualScore).toBe(59);
    expect(pot.maxScore).toBe(180);
    // 7 incorrect * (4 - (-1)) + Q39 (4 - (-2)) + Q43 (4 - (-1)) = 6*5 + 6 + 5 = 41
    // Note: Q39 wrong gave -2 so +6 swing, others gave -1 so +5 swing -> 7*5 + 6 = 41
    expect(pot.recoverableSwing).toBe(41);
    expect(pot.score100).toBe(100);
    expect(pot.incorrectItems).toHaveLength(8);
  });

  it('classifies Speed & Accuracy Matrix and streaks accurately', () => {
    const paper = makePaper();
    const res = makeSampleResult();

    const matrix = computeSpeedAccuracyMatrix(res, paper, 'ALL');
    expect(matrix.targetTimeMs).toBe(225_000); // 180m / 48Q = 3m 45s
    expect(matrix.fastCorrect.map((q) => q.qNum)).toContain(24);
    expect(matrix.fastIncorrect.map((q) => q.qNum)).toContain(11);
    expect(matrix.slowIncorrect).toHaveLength(7);

    const insights = computeTestInsights(res, paper);
    // Q18..Q28 is 11 consecutive correct questions
    expect(insights.bestStreak.map((q) => q.qNum)).toEqual([
      18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28,
    ]);
    // Q10, Q11, Q12 is 3 consecutive wrong
    expect(insights.worstStreak.map((q) => q.qNum)).toEqual([10, 11, 12]);
    expect(insights.slowUnattempted.map((q) => q.qNum)).toEqual([2]);
    expect(insights.bestSubject?.subjectName).toBe('CHEMISTRY');
    expect(insights.needsWorkSubject?.subjectName).toBe('MATHEMATICS');
  });

  it('records live visitLog transitions across switches & pauses without leaking paused time', () => {
    const t0 = 1_000_000_000;
    const paper = makePaper();
    let sess: ExamSession = {
      id: 's-live',
      paperId: paper.id,
      startedAt: t0,
      pausedMs: 0,
      isPaused: false,
      activeQNum: 1,
      activeSubjectName: 'PHYSICS',
      questions: Array.from({ length: 48 }, (_, i) => ({
        qNum: i + 1,
        status: 'NOT_VISITED',
        timeSpentMs: 0,
      })),
    };

    sess = beginExamSession(sess, t0);
    sess = updateQuestionInSession(sess, {
      ...sess.questions[0],
      status: 'ANSWERED',
      response: { type: 'single', value: 'A' },
    });
    // Change mind on Q1 -> B
    sess = updateQuestionInSession(sess, {
      ...sess.questions[0],
      status: 'ANSWERED',
      response: { type: 'single', value: 'B' },
    });

    // Switch to Chemistry Q17 at +60s
    sess = switchActiveQuestion(sess, 17, 'CHEMISTRY', t0 + 60_000);
    // Pause for 2 hours at +90s
    sess = pauseExamSession(sess, t0 + 90_000);
    sess = resumeExamSession(sess, t0 + 90_000 + 2 * 3600_000);
    // Switch back to Physics Q2 at +90s active + 10s = 100s active
    sess = switchActiveQuestion(sess, 2, 'PHYSICS', t0 + 100_000 + 2 * 3600_000);
    sess = finalizeSessionForSubmit(sess, t0 + 130_000 + 2 * 3600_000);

    const res = makeSampleResult();
    res.visitLog = sess.visitLog;
    res.answerChangesByQ = { 1: sess.questions[0].answerChanges ?? 0 };
    expect(res.answerChangesByQ[1]).toBe(2);

    const subJourney = computeSubjectJourney(res, paper);
    // Physics -> Chemistry -> Physics = 2 switches, 3 segments
    expect(subJourney.totalSwitches).toBe(2);
    expect(subJourney.segments).toHaveLength(3);
    expect(subJourney.totalTimeMs).toBe(130_000); // Never includes the 2-hour pause!

    const chunks = computeQuestionJourneyChunks(res, 30);
    // All visits happened in the first 0 - 30 min of active exam time!
    expect(chunks).toHaveLength(1);
    expect(chunks[0].label).toBe('0 - 30 min');
    expect(chunks[0].visits.length).toBe(4);
  });
});
