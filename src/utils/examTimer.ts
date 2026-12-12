// ============================================================
// Exam Timer, Pause/Resume & Visit Timeline State Transitions
// Pure functions ensuring paused wall-clock time never leaks into
// countdown, question timeSpentMs, or chronological visit timelines.
// ============================================================

import { ExamSession, ExamVisitEvent, QuestionState, UserResponse } from '../types';

export function formatResponseSnapshot(resp?: UserResponse): string | undefined {
  if (!resp) return undefined;
  if (resp.type === 'single') return resp.value.trim() || undefined;
  if (resp.type === 'multi') {
    return resp.values.length > 0 ? [...resp.values].sort().join(', ') : undefined;
  }
  return resp.value.trim() ? resp.value.trim() : undefined;
}

/** Active exam elapsed time up to `now` (excluding any paused time). */
export function getElapsedActiveExamMs(
  session: ExamSession,
  now = Date.now()
): number {
  const ongoingPauseMs =
    session.isPaused && session.pauseStartedAt
      ? Math.max(0, now - session.pauseStartedAt)
      : 0;
  return Math.max(0, now - session.startedAt - session.pausedMs - ongoingPauseMs);
}

/** Closes the trailing unclosed visit entry cleanly up to `now`. */
function closeTrailingVisit(
  visitLog: ExamVisitEvent[] | undefined,
  qState: QuestionState | undefined,
  now: number
): ExamVisitEvent[] {
  const log = visitLog ? [...visitLog] : [];
  if (log.length === 0) return log;
  const lastIdx = log.length - 1;
  const last = log[lastIdx];
  if (last.leftAt !== undefined) return log;

  const snap = formatResponseSnapshot(qState?.response) ?? last.answerSnapshot;
  const isMarked =
    qState?.status === 'MARKED_FOR_REVIEW' ||
    qState?.status === 'ANSWERED_AND_MARKED_FOR_REVIEW' ||
    Boolean(last.wasMarkedForReview);

  const outcomeAction: ExamVisitEvent['outcomeAction'] = isMarked
    ? 'MARKED_REVIEW'
    : snap
    ? 'ANSWERED'
    : 'SKIPPED';

  log[lastIdx] = {
    ...last,
    leftAt: now,
    durationMs: Math.max(0, now - last.enteredAt),
    answerSnapshot: snap,
    wasMarkedForReview: isMarked || undefined,
    outcomeAction,
  };
  return log;
}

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

/** Pauses an active session: flushes active question time, closes visit log entry, and stores `pauseStartedAt`. */
export function pauseExamSession(
  session: ExamSession,
  now = Date.now()
): ExamSession {
  const activeQ = session.questions.find((q) => q.qNum === session.activeQNum);
  const closedLog = session.isPaused
    ? session.visitLog
    : closeTrailingVisit(session.visitLog, activeQ, now);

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
    visitLog: closedLog,
  };
}

/** Resumes a paused session: credits full paused duration to `pausedMs` and opens a resumed visit event. */
export function resumeExamSession(
  session: ExamSession,
  now = Date.now()
): ExamSession {
  const pausedDelta =
    session.isPaused && session.pauseStartedAt
      ? Math.max(0, now - session.pauseStartedAt)
      : 0;

  const updatedPausedMs = session.pausedMs + pausedDelta;
  const elapsedExamMs = Math.max(0, now - session.startedAt - updatedPausedMs);

  const questions = session.questions.map((q) => {
    if (q.qNum === session.activeQNum) {
      return {
        ...q,
        status: q.status === 'NOT_VISITED' ? ('NOT_ANSWERED' as const) : q.status,
        lastViewedAt: now,
        revisitCount: (q.revisitCount ?? 0) + 1,
      };
    }
    return q.lastViewedAt !== undefined ? { ...q, lastViewedAt: undefined } : q;
  });

  const nextLog = [...(session.visitLog ?? [])];
  if (session.isPaused || nextLog.length === 0 || nextLog[nextLog.length - 1].leftAt !== undefined) {
    nextLog.push({
      qNum: session.activeQNum,
      subjectName: session.activeSubjectName,
      enteredAt: now,
      elapsedExamMs,
      durationMs: 0,
      outcomeAction: 'OPENED',
    });
  }

  return {
    ...session,
    pausedMs: updatedPausedMs,
    isPaused: false,
    pauseStartedAt: undefined,
    questions,
    visitLog: nextLog,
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
          revisitCount: 1,
        }
      : { ...q, lastViewedAt: undefined }
  );

  const initialVisit: ExamVisitEvent = {
    qNum: session.activeQNum,
    subjectName: session.activeSubjectName,
    enteredAt: now,
    elapsedExamMs: 0,
    durationMs: 0,
    outcomeAction: 'OPENED',
  };

  return {
    ...session,
    hasAcceptedInstructions: true,
    startedAt: now,
    pausedMs: 0,
    isPaused: false,
    pauseStartedAt: undefined,
    questions,
    visitLog: [initialVisit],
  };
}

/** Switches active question atomically, flushing active time & recording chronological visit transitions. */
export function switchActiveQuestion(
  session: ExamSession,
  nextQNum: number,
  nextSubjectName: string,
  now = Date.now()
): ExamSession {
  const prevActiveQ = session.questions.find((q) => q.qNum === session.activeQNum);

  if (session.isPaused) {
    const questions = session.questions.map((q) =>
      q.lastViewedAt !== undefined ? { ...q, lastViewedAt: undefined } : q
    );
    return {
      ...session,
      activeQNum: nextQNum,
      activeSubjectName: nextSubjectName,
      questions,
    };
  }

  const nextLog = closeTrailingVisit(session.visitLog, prevActiveQ, now);
  nextLog.push({
    qNum: nextQNum,
    subjectName: nextSubjectName,
    enteredAt: now,
    elapsedExamMs: getElapsedActiveExamMs(session, now),
    durationMs: 0,
    outcomeAction: 'OPENED',
  });

  const flushedQuestions = flushQuestionTime(session.questions, session.activeQNum, now);
  const questions = flushedQuestions.map((q) => {
    if (q.qNum !== nextQNum) return q;
    return {
      ...q,
      status: q.status === 'NOT_VISITED' ? ('NOT_ANSWERED' as const) : q.status,
      lastViewedAt: now,
      revisitCount: (q.revisitCount ?? 0) + 1,
    };
  });

  return {
    ...session,
    activeQNum: nextQNum,
    activeSubjectName: nextSubjectName,
    questions,
    visitLog: nextLog,
  };
}

/** Updates a question state while also tracking answer changes & active visit outcome snapshot. */
export function updateQuestionInSession(
  session: ExamSession,
  nextQState: QuestionState
): ExamSession {
  const prevQ = session.questions.find((q) => q.qNum === nextQState.qNum);
  const prevSnap = formatResponseSnapshot(prevQ?.response);
  const nextSnap = formatResponseSnapshot(nextQState.response);
  const changedResponse = prevSnap !== nextSnap && (Boolean(prevSnap) || Boolean(nextSnap));

  const updatedState: QuestionState = {
    ...nextQState,
    answerChanges:
      (prevQ?.answerChanges ?? 0) + (changedResponse ? 1 : 0),
    revisitCount: nextQState.revisitCount ?? prevQ?.revisitCount,
  };

  const questions = session.questions.map((q) =>
    q.qNum === updatedState.qNum ? updatedState : q
  );

  // Sync open visit event snapshot if active question updated
  let visitLog = session.visitLog;
  if (visitLog && visitLog.length > 0) {
    const lastIdx = visitLog.length - 1;
    const last = visitLog[lastIdx];
    if (last.qNum === updatedState.qNum && last.leftAt === undefined) {
      const isMarked =
        updatedState.status === 'MARKED_FOR_REVIEW' ||
        updatedState.status === 'ANSWERED_AND_MARKED_FOR_REVIEW';
      visitLog = [...visitLog];
      visitLog[lastIdx] = {
        ...last,
        answerSnapshot: nextSnap,
        wasMarkedForReview: isMarked || last.wasMarkedForReview,
        outcomeAction: isMarked
          ? 'MARKED_REVIEW'
          : nextSnap
          ? 'ANSWERED'
          : prevSnap
          ? 'CLEARED'
          : last.outcomeAction,
      };
    }
  }

  return {
    ...session,
    questions,
    visitLog,
  };
}

/** Finalizes timings & closes trailing visit log entry cleanly on submission (never counting paused duration). */
export function finalizeSessionForSubmit(
  session: ExamSession,
  now = Date.now()
): ExamSession {
  const pausedDelta =
    session.isPaused && session.pauseStartedAt
      ? Math.max(0, now - session.pauseStartedAt)
      : 0;

  const activeQ = session.questions.find((q) => q.qNum === session.activeQNum);
  const finalLog = session.isPaused
    ? session.visitLog
    : closeTrailingVisit(session.visitLog, activeQ, now);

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
    visitLog: finalLog,
    submittedAt: now,
  };
}
