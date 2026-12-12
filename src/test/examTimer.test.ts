// ============================================================
// Exam Timer & Pause/Resume Unit Tests
// Verifies that paused time never leaks into countdown or question timeSpentMs
// ============================================================

import { describe, it, expect } from 'vitest';
import { ExamSession } from '../types';
import {
  beginExamSession,
  finalizeSessionForSubmit,
  getRemainingExamMs,
  pauseExamSession,
  resumeExamSession,
  switchActiveQuestion,
} from '../utils/examTimer';

function makeSession(qCount = 5, startedAt = 1_000_000): ExamSession {
  return {
    id: 'sess-1',
    paperId: 'paper-1',
    startedAt,
    pausedMs: 0,
    isPaused: false,
    hasAcceptedInstructions: false,
    activeQNum: 1,
    activeSubjectName: 'PHYSICS',
    questions: Array.from({ length: qCount }, (_, i) => ({
      qNum: i + 1,
      status: 'NOT_VISITED',
      timeSpentMs: 0,
    })),
  };
}

describe('examTimer pause/resume accounting', () => {
  it('freezes remaining countdown and question timeSpentMs across long pauses (even across reloads)', () => {
    const t0 = 1_000_000_000;
    const durationMin = 180;

    // Candidate accepts instructions at t0
    let s = beginExamSession(makeSession(5, t0 - 60_000), t0);
    expect(s.startedAt).toBe(t0);
    expect(s.questions[0].status).toBe('NOT_ANSWERED');
    expect(s.questions[0].lastViewedAt).toBe(t0);

    // Works on Q1 for 45 seconds
    const tPause = t0 + 45_000;
    s = pauseExamSession(s, tPause);
    expect(s.isPaused).toBe(true);
    expect(s.pauseStartedAt).toBe(tPause);
    expect(s.questions[0].timeSpentMs).toBe(45_000);
    expect(s.questions[0].lastViewedAt).toBeUndefined();

    // Remaining time stays frozen at (180m - 45s) even 12 hours later while paused!
    const t12HoursLater = tPause + 12 * 3600 * 1000;
    expect(getRemainingExamMs(s, durationMin, tPause)).toBe(180 * 60_000 - 45_000);
    expect(getRemainingExamMs(s, durationMin, t12HoursLater)).toBe(
      180 * 60_000 - 45_000
    );

    // Resumes 12 hours later -> 12h goes to pausedMs, Q1 does NOT gain 12h!
    s = resumeExamSession(s, t12HoursLater);
    expect(s.isPaused).toBe(false);
    expect(s.pauseStartedAt).toBeUndefined();
    expect(s.pausedMs).toBe(12 * 3600 * 1000);
    expect(s.questions[0].timeSpentMs).toBe(45_000);
    expect(s.questions[0].lastViewedAt).toBe(t12HoursLater);
    expect(getRemainingExamMs(s, durationMin, t12HoursLater)).toBe(
      180 * 60_000 - 45_000
    );

    // Works 15s more on Q1, then switches to Q2 -> Q1 total must be exactly 60s (45s + 15s)
    const tSwitch = t12HoursLater + 15_000;
    s = switchActiveQuestion(s, 2, 'PHYSICS', tSwitch);
    expect(s.questions[0].timeSpentMs).toBe(60_000);
    expect(s.questions[0].lastViewedAt).toBeUndefined();
    expect(s.questions[1].lastViewedAt).toBe(tSwitch);
    expect(getRemainingExamMs(s, durationMin, tSwitch)).toBe(180 * 60_000 - 60_000);

    // Works 30s on Q2 and submits -> total question time must be 90s (never 12+ hours)
    const tSubmit = tSwitch + 30_000;
    const finalSession = finalizeSessionForSubmit(s, tSubmit);
    const totalMeasuredMs = finalSession.questions.reduce(
      (sum, q) => sum + q.timeSpentMs,
      0
    );
    expect(finalSession.questions[1].timeSpentMs).toBe(30_000);
    expect(totalMeasuredMs).toBe(90_000);
  });

  it('never leaks paused time when navigating or submitting while still paused', () => {
    const t0 = 2_000_000_000;
    let s = beginExamSession(makeSession(5, t0), t0);

    // Spend 20s on Q1, then pause
    const tPause = t0 + 20_000;
    s = pauseExamSession(s, tPause);

    // 2 hours pass, user inspects Q2 & Q3 while still paused, then submits without resuming
    const tBrowse = tPause + 2 * 3600 * 1000;
    s = switchActiveQuestion(s, 2, 'PHYSICS', tBrowse);
    expect(s.questions[1].lastViewedAt).toBeUndefined();

    s = switchActiveQuestion(s, 3, 'PHYSICS', tBrowse + 5_000);
    expect(s.questions[2].lastViewedAt).toBeUndefined();

    const tSubmit = tBrowse + 10_000;
    const finalized = finalizeSessionForSubmit(s, tSubmit);
    const totalMs = finalized.questions.reduce((acc, q) => acc + q.timeSpentMs, 0);

    expect(totalMs).toBe(20_000);
    expect(finalized.isPaused).toBe(false);
    expect(finalized.pauseStartedAt).toBeUndefined();
  });

  it('preserves earliest pauseStartedAt if pauseExamSession is called twice (e.g. Pause then Back)', () => {
    const t0 = 3_000_000_000;
    let s = beginExamSession(makeSession(3, t0), t0);
    s = pauseExamSession(s, t0 + 10_000);
    s = pauseExamSession(s, t0 + 999_000); // e.g. user clicked Back later while paused

    expect(s.pauseStartedAt).toBe(t0 + 10_000);
    expect(s.questions[0].timeSpentMs).toBe(10_000);
  });
});
