// ============================================================
// App Root — View Router
// ============================================================

import React from 'react';
import { AppProvider, useAppContext } from './context/AppContext';
import HomeView from './views/HomeView';
import TestsView from './views/TestsView';
import ProcessingView from './views/ProcessingView';
import PreTestReview from './views/PreTestReview';
import ExamView from './views/ExamView';
import AnswerKeyInputView from './views/AnswerKeyInputView';
import ResultsView from './views/ResultsView';

function Router() {
  const { state } = useAppContext();

  switch (state.view) {
    case 'HOME':             return <HomeView />;
    case 'TESTS':            return <TestsView />;
    case 'UPLOAD':           return <HomeView />;
    case 'PROCESSING':       return <ProcessingView />;
    case 'PRE_TEST_REVIEW':  return <PreTestReview />;
    case 'EXAM':             return <ExamView />;
    case 'ANSWER_KEY_INPUT': return <AnswerKeyInputView />;
    case 'RESULTS':          return <ResultsView />;
    default:                 return <HomeView />;
  }
}

export default function App() {
  return (
    <AppProvider>
      <Router />
    </AppProvider>
  );
}
