// ============================================================
// Exam Timer & Pause/Resume State Transitions (Pure Functions)
// Ensures paused wall-clock time never leaks into remaining exam
// time or active per-question timeSpentMs (including across reloads/exits).
// ============================================================

import { ExamSession, QuestionState } from '../types';

/** Flushes elapsed time for a specific question up to `now` and clears its active timestamp. */
export function flushQuestionTime(
  questions: QuestionState[],
  qNum: number,
  now: number
): QuestionState[] {
  return questions.map((q) => {
    if (q.qNum === qNum && q.lastViewedAt !== undefined) {
      const delta = Math.max(0, now - q.lastViewedAt);
      return {
        ...q,
        timeSpentMs: q.timeSpentMs + delta,
        lastViewedAt: undefined,
      };
    }
    if (q.lastViewedAt !== undefined) {
      return { ...q, lastViewedAt: undefined };
    }
    return q;
  });
}

/**
 * Returns remaining milliseconds for the exam.
 * When `session.isPaused` and `session.pauseStartedAt` are set, `now` cancels out
 * mathematically so the remaining clock stays frozen at the exact moment of pause.
 */
export function getRemainingExamMs(
  session: ExamSession,
  durationMinutes: number,
  now = Date.now()
): number {
  const ongoingPauseMs =
    session.isPaused && session.pauseStartedAt
      ? Math.max(0, now - session.pauseStartedAt)
      : 0;
  const endMs =
    session.startedAt +
    session.pausedMs +
    ongoingPauseMs +
    durationMinutes * 60 * 1000;
  return Math.max(0, endMs - now);
}

/** Pauses an active session: flushes active question time and stores `pauseStartedAt`. */
export function pauseExamSession(
  session: ExamSession,
  now = Date.now()
): ExamSession {
  const cleanedQuestions = session.isPaused
    ? session.questions.map((q) =>
        q.lastViewedAt !== undefined ? { ...q, lastViewedAt: undefined } : q
      )
    : flushQuestionTime(session.questions, session.activeQNum, now);

  return {
    ...session,
    questions: cleanedQuestions,
    isPaused: true,
    pauseStartedAt: session.isPaused
      ? session.pauseStartedAt ?? now
      : now,
  };
}

/** Resumes a paused session: credits full paused duration to `pausedMs` and restarts question clock. */
export function resumeExamSession(
  session: ExamSession,
  now = Date.now()
): ExamSession {
  const pausedDelta =
    session.isPaused && session.pauseStartedAt
      ? Math.max(0, now - session.pauseStartedAt)
      : 0;

  const questions = session.questions.map((q) => {
    if (q.qNum === session.activeQNum) {
      return {
        ...q,
        status: q.status === 'NOT_VISITED' ? ('NOT_ANSWERED' as const) : q.status,
        lastViewedAt: now,
      };
    }
    return q.lastViewedAt !== undefined ? { ...q, lastViewedAt: undefined } : q;
  });

  return {
    ...session,
    pausedMs: session.pausedMs + pausedDelta,
    isPaused: false,
    pauseStartedAt: undefined,
    questions,
  };
}

/** Starts or resets the clock right when the candidate clicks "I am ready to begin". */
export function beginExamSession(
  session: ExamSession,
  now = Date.now()
): ExamSession {
  const questions = session.questions.map((q) =>
    q.qNum === session.activeQNum
      ? {
          ...q,
          status: q.status === 'NOT_VISITED' ? ('NOT_ANSWERED' as const) : q.status,
          lastViewedAt: now,
        }
      : { ...q, lastViewedAt: undefined }
  );

  return {
    ...session,
    hasAcceptedInstructions: true,
    startedAt: now,
    pausedMs: 0,
    isPaused: false,
    pauseStartedAt: undefined,
    questions,
  };
}

/** Switches active question atomically, flushing active time only when unpaused. */
export function switchActiveQuestion(
  session: ExamSession,
  nextQNum: number,
  nextSubjectName: string,
  now = Date.now()
): ExamSession {
  const baseQuestions = session.isPaused
    ? session.questions.map((q) =>
        q.lastViewedAt !== undefined ? { ...q, lastViewedAt: undefined } : q
      )
    : flushQuestionTime(session.questions, session.activeQNum, now);

  const questions = baseQuestions.map((q) => {
    if (q.qNum !== nextQNum) return q;
    return {
      ...q,
      status: q.status === 'NOT_VISITED' ? ('NOT_ANSWERED' as const) : q.status,
      lastViewedAt: session.isPaused ? undefined : now,
    };
  });

  return {
    ...session,
    activeQNum: nextQNum,
    activeSubjectName: nextSubjectName,
    questions,
  };
}

/** Finalizes timings cleanly on submission (without counting ongoing pause time). */
export function finalizeSessionForSubmit(
  session: ExamSession,
  now = Date.now()
): ExamSession {
  const pausedDelta =
    session.isPaused && session.pauseStartedAt
      ? Math.max(0, now - session.pauseStartedAt)
      : 0;

  const questions = session.isPaused
    ? session.questions.map((q) =>
        q.lastViewedAt !== undefined ? { ...q, lastViewedAt: undefined } : q
      )
    : flushQuestionTime(session.questions, session.activeQNum, now);

  return {
    ...session,
    pausedMs: session.pausedMs + pausedDelta,
    isPaused: false,
    pauseStartedAt: undefined,
    questions,
    submittedAt: now,
  };
}
