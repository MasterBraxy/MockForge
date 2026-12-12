// ============================================================
// Global App State & Context (React Context + useReducer)
// ============================================================

import React, {
  createContext,
  useContext,
  useReducer,
  useCallback,
  useEffect,
  useRef,
} from 'react';
import {
  AppSettings,
  AppView,
  ExamSession,
  PaperMetadata,
  QuestionState,
  QuestionStatus,
  UserResponse,
  Theme,
} from '../types';
import {
  saveSession,
  getSettings,
  saveSettings,
} from '../services/dbService';
import { seedStarterPapersIfNeeded } from '../services/starterPapers';
import {
  beginExamSession,
  pauseExamSession,
  resumeExamSession,
  switchActiveQuestion,
} from '../utils/examTimer';

// ---- State Shape ----
interface AppState {
  view: AppView;
  scrollTarget: 'upload' | null;
  papersVersion: number;
  settings: AppSettings;
  activePaper: PaperMetadata | null;
  activeSession: ExamSession | null;
  processingProgress: { pct: number; msg: string };
}

const DEFAULT_SETTINGS: AppSettings = {
  geminiApiKey: '',
  theme: 'DARK',
  invertQuestionImage: false,
  defaultModel: 'gemini-3.8-flash',
  fallbackModel: '',
  candidateName: 'Candidate',
};

const initialState: AppState = {
  view: 'HOME',
  scrollTarget: null,
  papersVersion: 0,
  settings: DEFAULT_SETTINGS,
  activePaper: null,
  activeSession: null,
  processingProgress: { pct: 0, msg: '' },
};

// ---- Actions ----
type Action =
  | { type: 'SET_VIEW'; view: AppView; scrollTarget?: 'upload' | null }
  | { type: 'CLEAR_SCROLL_TARGET' }
  | { type: 'BUMP_PAPERS_VERSION' }
  | { type: 'SET_SETTINGS'; settings: Partial<AppSettings> }
  | { type: 'SET_PAPER'; paper: PaperMetadata }
  | { type: 'SET_SESSION'; session: ExamSession }
  | { type: 'UPDATE_QUESTION'; qState: QuestionState }
  | { type: 'SET_ACTIVE_Q'; qNum: number; subjectName: string }
  | { type: 'SET_PROGRESS'; pct: number; msg: string }
  | { type: 'PAUSE_RESUME' }
  | { type: 'BEGIN_EXAM' }
  | { type: 'SUBMIT_EXAM' }
  | { type: 'RESET' };

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'SET_VIEW':
      return {
        ...state,
        view: action.view === 'UPLOAD' ? 'HOME' : action.view,
        scrollTarget:
          action.view === 'UPLOAD'
            ? 'upload'
            : action.scrollTarget ?? null,
      };

    case 'CLEAR_SCROLL_TARGET':
      return { ...state, scrollTarget: null };

    case 'BUMP_PAPERS_VERSION':
      return { ...state, papersVersion: state.papersVersion + 1 };

    case 'SET_SETTINGS':
      return { ...state, settings: { ...state.settings, ...action.settings } };

    case 'SET_PAPER':
      return { ...state, activePaper: action.paper };

    case 'SET_SESSION':
      return { ...state, activeSession: action.session };

    case 'UPDATE_QUESTION': {
      if (!state.activeSession) return state;
      const updated = state.activeSession.questions.map((q) =>
        q.qNum === action.qState.qNum ? action.qState : q
      );
      return {
        ...state,
        activeSession: { ...state.activeSession, questions: updated },
      };
    }

    case 'SET_ACTIVE_Q':
      if (!state.activeSession) return state;
      return {
        ...state,
        activeSession: switchActiveQuestion(
          state.activeSession,
          action.qNum,
          action.subjectName,
          Date.now()
        ),
      };

    case 'SET_PROGRESS':
      return { ...state, processingProgress: { pct: action.pct, msg: action.msg } };

    case 'PAUSE_RESUME': {
      if (!state.activeSession) return state;
      const now = Date.now();
      const toggled = state.activeSession.isPaused
        ? resumeExamSession(state.activeSession, now)
        : pauseExamSession(state.activeSession, now);
      saveSession(toggled).catch(console.error);
      return {
        ...state,
        activeSession: toggled,
      };
    }

    case 'BEGIN_EXAM': {
      if (!state.activeSession) return state;
      const started = beginExamSession(state.activeSession, Date.now());
      saveSession(started).catch(console.error);
      return {
        ...state,
        activeSession: started,
      };
    }

    case 'SUBMIT_EXAM':
      if (!state.activeSession) return state;
      return {
        ...state,
        activeSession: {
          ...state.activeSession,
          submittedAt: Date.now(),
        },
        view: 'ANSWER_KEY_INPUT',
      };

    case 'RESET':
      return { ...initialState, settings: state.settings };

    default:
      return state;
  }
}

// ---- Context ----
interface AppContextValue {
  state: AppState;
  dispatch: React.Dispatch<Action>;
  updateQuestion: (qState: QuestionState) => void;
  navigateToQuestion: (qNum: number) => void;
  updateSettings: (settings: Partial<AppSettings>) => void;
  refreshPapers: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

// ---- Provider ----
export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const autoSaveRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Load settings & seed starter papers into IndexedDB on mount
  useEffect(() => {
    seedStarterPapersIfNeeded()
      .then((seeded) => {
        if (seeded) dispatch({ type: 'BUMP_PAPERS_VERSION' });
      })
      .catch(console.error);

    getSettings().then((saved) => {
      if (saved) {
        // Auto-migrate deprecated Gemini models (1.5 / 2.0 / 2.5) stored in IndexedDB
        let settingsChanged = false;
        const isDeprecated = (m?: string) =>
          Boolean(m && (m.includes('gemini-2.5') || m.includes('gemini-2.0') || m.includes('gemini-1.5')));
        if (!saved.defaultModel || isDeprecated(saved.defaultModel)) {
          saved.defaultModel = 'gemini-3.8-flash';
          settingsChanged = true;
        }
        if (isDeprecated(saved.fallbackModel)) {
          saved.fallbackModel = '';
          settingsChanged = true;
        }
        if (settingsChanged) {
          saveSettings(saved).catch(console.error);
        }
        dispatch({ type: 'SET_SETTINGS', settings: saved });
      } else {
        saveSettings(DEFAULT_SETTINGS).catch(console.error);
      }
    });
  }, []);

  // Apply theme class on body
  useEffect(() => {
    document.documentElement.classList.toggle('dark', state.settings.theme === 'DARK');
  }, [state.settings.theme]);

  // Auto-save session every 5 seconds
  useEffect(() => {
    if (!state.activeSession || state.activeSession.submittedAt) {
      if (autoSaveRef.current) clearInterval(autoSaveRef.current);
      return;
    }
    autoSaveRef.current = setInterval(() => {
      if (state.activeSession) {
        saveSession(state.activeSession).catch(console.error);
      }
    }, 5000);
    return () => {
      if (autoSaveRef.current) clearInterval(autoSaveRef.current);
    };
  }, [state.activeSession]);

  const updateQuestion = useCallback((qState: QuestionState) => {
    dispatch({ type: 'UPDATE_QUESTION', qState });
  }, []);

  const navigateToQuestion = useCallback(
    (qNum: number) => {
      if (!state.activePaper) return;
      let subjectName = '';
      for (const sub of state.activePaper.subjects) {
        if (qNum >= sub.questionRange.start && qNum <= sub.questionRange.end) {
          subjectName = sub.name;
          break;
        }
      }
      dispatch({ type: 'SET_ACTIVE_Q', qNum, subjectName });
    },
    [state.activePaper]
  );

  const updateSettings = useCallback((settings: Partial<AppSettings>) => {
    dispatch({ type: 'SET_SETTINGS', settings });
    saveSettings({ ...state.settings, ...settings }).catch(console.error);
  }, [state.settings]);

  const refreshPapers = useCallback(() => {
    dispatch({ type: 'BUMP_PAPERS_VERSION' });
  }, []);

  return (
    <AppContext.Provider value={{ state, dispatch, updateQuestion, navigateToQuestion, updateSettings, refreshPapers }}>
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppContext must be used inside AppProvider');
  return ctx;
}

// ---- Session Factory ----
export function createExamSession(paper: PaperMetadata): ExamSession {
  const questions: QuestionState[] = Array.from({ length: paper.totalQuestions }, (_, i) => ({
    qNum: i + 1,
    status: 'NOT_VISITED' as QuestionStatus,
    timeSpentMs: 0,
  }));

  return {
    id: `session-${Date.now()}`,
    paperId: paper.id,
    startedAt: Date.now(),
    pausedMs: 0,
    isPaused: false,
    hasAcceptedInstructions: false,
    questions,
    activeQNum: 1,
    activeSubjectName: paper.subjects[0]?.name ?? '',
  };
}
