// ============================================================
// IndexedDB Persistence Service (via `idb`)
// Stores: papers, question images, constants images, sessions, results
// ============================================================

import { openDB, DBSchema, IDBPDatabase } from 'idb';
import {
  PaperMetadata,
  QuestionSlice,
  ExamSession,
  TestResult,
  AnswerKey,
  AppSettings,
  QuestionNote,
} from '../types';

interface JeeDB extends DBSchema {
  papers: {
    key: string;
    value: PaperMetadata;
  };
  paperPdfs: {
    key: string; // paperId
    value: { paperId: string; blob: Blob; fileName: string };
  };
  solutionPdfs: {
    key: string; // paperId
    value: { paperId: string; blob: Blob; fileName: string };
  };
  questionImages: {
    key: string; // `${paperId}:${qNum}`
    value: { paperId: string; qNum: number; blob: Blob; aspectRatio: number; sourcePages: number[]; isFlagged?: boolean };
    indexes: { byPaper: string };
  };
  constantsImages: {
    key: string; // paperId
    value: { paperId: string; blob: Blob };
  };
  sessions: {
    key: string; // sessionId
    value: ExamSession;
    indexes: { byPaper: string };
  };
  results: {
    key: string; // resultId
    value: TestResult;
    indexes: { byPaper: string };
  };
  answerKeys: {
    key: string; // paperId
    value: AnswerKey;
  };
  questionNotes: {
    key: [string, number]; // [paperId, qNum]
    value: QuestionNote;
    indexes: { byPaper: string };
  };
  settings: {
    key: 'app';
    value: AppSettings;
  };
}

let dbPromise: Promise<IDBPDatabase<JeeDB>> | null = null;

function getDB(): Promise<IDBPDatabase<JeeDB>> {
  if (!dbPromise) {
    dbPromise = openDB<JeeDB>('jee-cbt-simulator', 4, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          db.createObjectStore('papers', { keyPath: 'id' });

          const qi = db.createObjectStore('questionImages', {
            keyPath: ['paperId', 'qNum'],
          });
          qi.createIndex('byPaper', 'paperId');

          db.createObjectStore('constantsImages', { keyPath: 'paperId' });

          const sess = db.createObjectStore('sessions', { keyPath: 'id' });
          sess.createIndex('byPaper', 'paperId');

          const res = db.createObjectStore('results', { keyPath: 'id' });
          res.createIndex('byPaper', 'paperId');

          db.createObjectStore('answerKeys', { keyPath: 'paperId' });
          db.createObjectStore('settings');
        }
        if (oldVersion < 3) {
          if (!db.objectStoreNames.contains('paperPdfs')) {
            db.createObjectStore('paperPdfs', { keyPath: 'paperId' });
          }
          if (!db.objectStoreNames.contains('solutionPdfs')) {
            db.createObjectStore('solutionPdfs', { keyPath: 'paperId' });
          }
        }
        if (oldVersion < 4) {
          if (!db.objectStoreNames.contains('questionNotes')) {
            const qn = db.createObjectStore('questionNotes', {
              keyPath: ['paperId', 'qNum'],
            });
            qn.createIndex('byPaper', 'paperId');
          }
        }
      },
    });
  }
  return dbPromise;
}

// ---- Papers ----
export async function savePaper(paper: PaperMetadata): Promise<void> {
  const db = await getDB();
  await db.put('papers', paper);
}

export async function getPaper(id: string): Promise<PaperMetadata | undefined> {
  const db = await getDB();
  return db.get('papers', id);
}

export async function getAllPapers(): Promise<PaperMetadata[]> {
  const db = await getDB();
  return db.getAll('papers');
}

export async function deletePaper(id: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(
    ['papers', 'questionImages', 'constantsImages', 'sessions', 'results', 'answerKeys', 'paperPdfs', 'solutionPdfs', 'questionNotes'],
    'readwrite'
  );
  await Promise.all([
    tx.objectStore('papers').delete(id),
    tx.objectStore('constantsImages').delete(id),
    tx.objectStore('answerKeys').delete(id),
    tx.objectStore('paperPdfs').delete(id),
    tx.objectStore('solutionPdfs').delete(id),
  ]);
  // delete question images, sessions, results, and notes by index
  for (const storeName of ['questionImages', 'sessions', 'results', 'questionNotes'] as const) {
    const store = tx.objectStore(storeName);
    const idx = store.index('byPaper');
    let cursor = await idx.openCursor(id);
    while (cursor) {
      await cursor.delete();
      cursor = await cursor.continue();
    }
  }
  await tx.done;
}

// ---- Source & Solution PDFs ----
export async function savePaperPdf(paperId: string, blob: Blob, fileName: string): Promise<void> {
  const db = await getDB();
  await db.put('paperPdfs', { paperId, blob, fileName });
}

export async function getPaperPdf(paperId: string): Promise<{ paperId: string; blob: Blob; fileName: string } | undefined> {
  const db = await getDB();
  return db.get('paperPdfs', paperId);
}

export async function saveSolutionPdf(paperId: string, blob: Blob, fileName: string): Promise<void> {
  const db = await getDB();
  await db.put('solutionPdfs', { paperId, blob, fileName });
}

export async function getSolutionPdf(paperId: string): Promise<{ paperId: string; blob: Blob; fileName: string } | undefined> {
  const db = await getDB();
  return db.get('solutionPdfs', paperId);
}

// ---- Question Images ----
export async function saveQuestionImage(
  paperId: string,
  slice: QuestionSlice
): Promise<void> {
  const db = await getDB();
  await db.put('questionImages', {
    paperId,
    qNum: slice.qNum,
    blob: slice.imageBlob,
    aspectRatio: slice.aspectRatio,
    sourcePages: slice.sourcePages,
    isFlagged: slice.isFlagged,
  });
}

export async function saveQuestionImagesBatch(
  paperId: string,
  slices: QuestionSlice[]
): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('questionImages', 'readwrite');
  await Promise.all([
    ...slices.map((s) =>
      tx.store.put({
        paperId,
        qNum: s.qNum,
        blob: s.imageBlob,
        aspectRatio: s.aspectRatio,
        sourcePages: s.sourcePages,
        isFlagged: s.isFlagged,
      })
    ),
    tx.done,
  ]);
}

export async function getQuestionImage(
  paperId: string,
  qNum: number
): Promise<{ blob: Blob; aspectRatio: number; sourcePages: number[]; isFlagged?: boolean } | undefined> {
  const db = await getDB();
  // idb compound key: cast needed for TypeScript strict mode
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rec = await db.get('questionImages', [paperId, qNum] as any);
  if (!rec) return undefined;
  return { blob: rec.blob, aspectRatio: rec.aspectRatio, sourcePages: rec.sourcePages, isFlagged: rec.isFlagged };
}

export async function getAllQuestionImages(
  paperId: string
): Promise<Array<{ qNum: number; blob: Blob; aspectRatio: number; sourcePages: number[]; isFlagged?: boolean }>> {
  const db = await getDB();
  const all = await db.getAllFromIndex('questionImages', 'byPaper', paperId);
  return all.sort((a, b) => a.qNum - b.qNum);
}

export async function getQuestionCountByPaper(paperId: string): Promise<number> {
  const db = await getDB();
  return db.countFromIndex('questionImages', 'byPaper', paperId);
}

// ---- Constants Images ----
export async function saveConstantsImage(paperId: string, blob: Blob): Promise<void> {
  const db = await getDB();
  await db.put('constantsImages', { paperId, blob });
}

export async function getConstantsImage(paperId: string): Promise<Blob | undefined> {
  const db = await getDB();
  const rec = await db.get('constantsImages', paperId);
  return rec?.blob;
}

// ---- Sessions ----
export async function saveSession(session: ExamSession): Promise<void> {
  const db = await getDB();
  await db.put('sessions', session);
}

export async function getSession(id: string): Promise<ExamSession | undefined> {
  const db = await getDB();
  return db.get('sessions', id);
}

export async function getSessionByPaper(paperId: string): Promise<ExamSession | undefined> {
  const db = await getDB();
  const all = await db.getAllFromIndex('sessions', 'byPaper', paperId);
  // return the most recent unsubmitted session
  return all.filter((s) => !s.submittedAt).sort((a, b) => b.startedAt - a.startedAt)[0];
}

export async function getAllSessions(): Promise<ExamSession[]> {
  const db = await getDB();
  return db.getAll('sessions');
}

export async function deleteActiveSessionsForPaper(paperId: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('sessions', 'readwrite');
  const idx = tx.store.index('byPaper');
  let cursor = await idx.openCursor(paperId);
  while (cursor) {
    if (!cursor.value.submittedAt) {
      await cursor.delete();
    }
    cursor = await cursor.continue();
  }
  await tx.done;
}

// ---- Results ----
export async function saveResult(result: TestResult): Promise<void> {
  const db = await getDB();
  await db.put('results', result);
}

export async function getResult(id: string): Promise<TestResult | undefined> {
  const db = await getDB();
  return db.get('results', id);
}

export async function getResultsByPaper(paperId: string): Promise<TestResult[]> {
  const db = await getDB();
  return db.getAllFromIndex('results', 'byPaper', paperId);
}

export async function getAllResults(): Promise<TestResult[]> {
  const db = await getDB();
  return db.getAll('results');
}

// ---- Answer Keys ----
export async function saveAnswerKey(key: AnswerKey): Promise<void> {
  const db = await getDB();
  await db.put('answerKeys', key);
}

export async function getAnswerKey(paperId: string): Promise<AnswerKey | undefined> {
  const db = await getDB();
  return db.get('answerKeys', paperId);
}

// ---- Question Notes & Bookmarks ----
export async function saveQuestionNote(note: QuestionNote): Promise<void> {
  const db = await getDB();
  await db.put('questionNotes', note);
}

export async function getQuestionNotesByPaper(paperId: string): Promise<QuestionNote[]> {
  const db = await getDB();
  return db.getAllFromIndex('questionNotes', 'byPaper', paperId);
}

// ---- Settings ----
export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await getDB();
  await db.put('settings', settings, 'app');
}

export async function getSettings(): Promise<AppSettings | undefined> {
  const db = await getDB();
  return db.get('settings', 'app');
}
