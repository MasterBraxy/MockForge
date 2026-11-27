// ============================================================
// Starter Papers Seeder & Portable Test Pack Import/Export
// Seeds ready-to-attempt JEE practice tests + upcoming template
// into IndexedDB on first launch so users can click "Start Test"
// immediately, and enables sharing papers via .mockforge.json.
// ============================================================

import { v4 as uuidv4 } from 'uuid';
import {
  AnswerKey,
  AnswerKeyEntry,
  PaperMetadata,
  QuestionSlice,
} from '../types';
import {
  getAllPapers,
  getAllQuestionImages,
  getAnswerKey,
  getConstantsImage,
  saveAnswerKey,
  saveConstantsImage,
  savePaper,
  saveQuestionImagesBatch,
} from './dbService';

const SEED_FLAG_KEY = 'mockforge_starter_seeded_v1';

interface StarterQuestionSpec {
  qNum: number;
  subject: string;
  sectionLabel: string;
  lines: string[];
  options?: string[];
}

/**
 * Renders a crisp high-DPI white question card onto canvas and returns a WebP blob + aspectRatio.
 */
async function renderQuestionCardBlob(q: StarterQuestionSpec): Promise<{ blob: Blob; aspectRatio: number }> {
  const width = 920;
  const padX = 36;
  const padY = 28;
  const lineHeight = 32;

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d')!;
  mctx.font = '500 20px Inter, system-ui, sans-serif';

  // Word-wrap lines
  const wrappedLines: string[] = [];
  const maxTextW = width - padX * 2 - 48;
  for (const paragraph of q.lines) {
    const words = paragraph.split(' ');
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (mctx.measureText(test).width > maxTextW && current) {
        wrappedLines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    if (current) wrappedLines.push(current);
  }

  const optionsRows = q.options ? Math.ceil(q.options.length / 2) : 0;
  const height = Math.max(
    220,
    padY * 2 + 44 + wrappedLines.length * lineHeight + (optionsRows > 0 ? 18 + optionsRows * 38 : 16)
  );

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // White paper background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Subtle top tag
  ctx.fillStyle = '#6C63FF';
  ctx.font = '700 13px Inter, system-ui, sans-serif';
  ctx.fillText(`${q.subject} · ${q.sectionLabel}`, padX + 48, padY + 4);

  // Question label badge
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 22px Inter, system-ui, sans-serif';
  ctx.fillText(`Q${q.qNum}.`, padX, padY + 34);

  // Body lines
  ctx.fillStyle = '#1e293b';
  ctx.font = '500 20px Inter, system-ui, sans-serif';
  let curY = padY + 34;
  for (const line of wrappedLines) {
    ctx.fillText(line, padX + 52, curY);
    curY += lineHeight;
  }

  // Options in 2-column grid
  if (q.options && q.options.length > 0) {
    curY += 14;
    const colW = (width - padX * 2 - 52) / 2;
    q.options.forEach((opt, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const ox = padX + 52 + col * colW;
      const oy = curY + row * 38;
      ctx.fillStyle = '#0f172a';
      ctx.font = '600 19px Inter, system-ui, sans-serif';
      ctx.fillText(opt, ox, oy);
    });
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to render starter question card'))),
      'image/webp',
      0.92
    );
  });

  return { blob, aspectRatio: width / height };
}

function getFutureDateIso(daysAhead: number): string {
  const d = new Date(Date.now() + daysAhead * 86400000);
  return d.toISOString().slice(0, 10);
}

async function buildAndSaveStarterPaper(
  meta: PaperMetadata,
  questions: StarterQuestionSpec[],
  answerEntries: AnswerKeyEntry[]
): Promise<void> {
  const slices: QuestionSlice[] = [];
  for (const q of questions) {
    const { blob, aspectRatio } = await renderQuestionCardBlob(q);
    slices.push({
      qNum: q.qNum,
      imageBlob: blob,
      aspectRatio,
      sourcePages: [0],
      subject: q.subject,
    });
  }

  await savePaper(meta);
  if (slices.length > 0) {
    await saveQuestionImagesBatch(meta.id, slices);
  }
  if (answerEntries.length > 0) {
    await saveAnswerKey({ paperId: meta.id, entries: answerEntries });
  }
}

/**
 * Seeds starter papers into IndexedDB once on first launch.
 * If the user later deletes them, the localStorage flag keeps them deleted unless manually restored.
 */
export async function seedStarterPapersIfNeeded(force = false): Promise<boolean> {
  if (!force && localStorage.getItem(SEED_FLAG_KEY) === '1') {
    return false;
  }

  const existing = await getAllPapers();
  if (!force && existing.length > 0) {
    localStorage.setItem(SEED_FLAG_KEY, '1');
    return false;
  }

  const now = Date.now();

  // 1. JEE Advanced Mini Mock (6 Questions with pre-loaded key)
  const advMeta: PaperMetadata = {
    id: 'starter-jee-adv-mini-01',
    title: 'JEE Advanced Starter Mock 01 — Physics & Chemistry',
    examType: 'JEE_ADVANCED',
    durationMinutes: 30,
    totalMarks: 22,
    totalQuestions: 6,
    createdAt: now - 3600_000 * 4,
    paperStatus: 'READY',
    sourceTag: 'Starter Pack',
    isStarter: true,
    description: 'Ready-to-attempt 6-question JEE Advanced sample with Single, Multi-Correct (+4/-2 partial) & Numerical questions + official Answer Key.',
    subjects: [
      {
        name: 'PHYSICS',
        questionRange: { start: 1, end: 3 },
        sections: [
          {
            sectionName: 'Section 1 (Single Correct)',
            questionType: 'SINGLE_CORRECT',
            questionRange: { start: 1, end: 1 },
            fullMarks: 3,
            negativeMarks: -1,
            partialMarkingMode: 'NONE',
          },
          {
            sectionName: 'Section 2 (One or More Correct)',
            questionType: 'MULTI_CORRECT',
            questionRange: { start: 2, end: 2 },
            fullMarks: 4,
            negativeMarks: -2,
            partialMarkingMode: 'JEE_ADV_PARTIAL',
          },
          {
            sectionName: 'Section 3 (Non-Negative Integer)',
            questionType: 'NUMERICAL',
            questionRange: { start: 3, end: 3 },
            fullMarks: 4,
            negativeMarks: 0,
            partialMarkingMode: 'NONE',
          },
        ],
      },
      {
        name: 'CHEMISTRY',
        questionRange: { start: 4, end: 6 },
        sections: [
          {
            sectionName: 'Section 1 (Single Correct)',
            questionType: 'SINGLE_CORRECT',
            questionRange: { start: 4, end: 4 },
            fullMarks: 3,
            negativeMarks: -1,
            partialMarkingMode: 'NONE',
          },
          {
            sectionName: 'Section 2 (One or More Correct)',
            questionType: 'MULTI_CORRECT',
            questionRange: { start: 5, end: 5 },
            fullMarks: 4,
            negativeMarks: -2,
            partialMarkingMode: 'JEE_ADV_PARTIAL',
          },
          {
            sectionName: 'Section 3 (Non-Negative Integer)',
            questionType: 'NUMERICAL',
            questionRange: { start: 6, end: 6 },
            fullMarks: 4,
            negativeMarks: 0,
            partialMarkingMode: 'NONE',
          },
        ],
      },
    ],
  };

  const advQuestions: StarterQuestionSpec[] = [
    {
      qNum: 1,
      subject: 'PHYSICS',
      sectionLabel: 'SINGLE CORRECT (+3, -1)',
      lines: [
        'A particle is projected from the origin in the x-y plane with velocity v = 20 m/s at an angle 60 deg above the horizontal (+x axis). Taking g = 10 m/s^2, find the radius of curvature of its trajectory at the highest point.',
      ],
      options: ['(A) 10 m', '(B) 20 m', '(C) 30 m', '(D) 40 m'],
    },
    {
      qNum: 2,
      subject: 'PHYSICS',
      sectionLabel: 'ONE OR MORE CORRECT (+4, -2, Partial)',
      lines: [
        'A uniform solid sphere of mass M and radius R rolls without slipping down an inclined plane of inclination theta. Which of the following statements is/are correct?',
      ],
      options: [
        '(A) Acceleration a = (5/7) g sin(theta)',
        '(B) Static friction does zero net work',
        '(C) Friction force f = (2/5) Mg sin(theta)',
        '(D) Rotational KE equals translational KE',
      ],
    },
    {
      qNum: 3,
      subject: 'PHYSICS',
      sectionLabel: 'NUMERICAL INTEGER (+4, 0)',
      lines: [
        'Two capacitors of capacitances 3 uF and 6 uF are connected in series across a 12 V battery. Find the potential difference (in Volts) across the 6 uF capacitor.',
      ],
    },
    {
      qNum: 4,
      subject: 'CHEMISTRY',
      sectionLabel: 'SINGLE CORRECT (+3, -1)',
      lines: [
        'Among the following species, which one has a square planar geometry according to VSEPR theory?',
      ],
      options: ['(A) SF4', '(B) XeF4', '(C) SiF4', '(D) BF4-'],
    },
    {
      qNum: 5,
      subject: 'CHEMISTRY',
      sectionLabel: 'ONE OR MORE CORRECT (+4, -2, Partial)',
      lines: [
        'For an ideal gas undergoing a reversible isothermal expansion at temperature T, identify the correct thermodynamic relation(s):',
      ],
      options: [
        '(A) Delta U = 0',
        '(B) Delta H = 0',
        '(C) q = 0',
        '(D) Delta S_system > 0',
      ],
    },
    {
      qNum: 6,
      subject: 'CHEMISTRY',
      sectionLabel: 'NUMERICAL INTEGER (+4, 0)',
      lines: [
        'Calculate the spin-only magnetic moment (in BM, nearest integer) for [Fe(H2O)6]2+ where Fe has atomic number 26 and H2O is a weak field ligand. (Take sqrt(24) approx 4.9)',
      ],
    },
  ];

  const advKeys: AnswerKeyEntry[] = [
    { qNum: 1, answer: 'A' },
    { qNum: 2, answer: 'A,B' },
    { qNum: 3, answer: '4' },
    { qNum: 4, answer: 'B' },
    { qNum: 5, answer: 'A,B,D' },
    { qNum: 6, answer: '5' },
  ];

  // 2. JEE Main Practice Sprint (6 Questions, Physics + Chemistry + Maths)
  const mainMeta: PaperMetadata = {
    id: 'starter-jee-main-sprint-01',
    title: 'JEE Main Full-Subject Sprint 01 — PCM',
    examType: 'JEE_MAIN',
    durationMinutes: 25,
    totalMarks: 24,
    totalQuestions: 6,
    createdAt: now - 3600_000 * 2,
    paperStatus: 'READY',
    sourceTag: 'Starter Pack',
    isStarter: true,
    description: 'Balanced 6-question PCM practice sprint (+4/-1) covering Rotational Motion, Electrochemistry & Definite Integration.',
    subjects: [
      {
        name: 'PHYSICS',
        questionRange: { start: 1, end: 2 },
        sections: [
          {
            sectionName: 'Physics Section A',
            questionType: 'SINGLE_CORRECT',
            questionRange: { start: 1, end: 2 },
            fullMarks: 4,
            negativeMarks: -1,
            partialMarkingMode: 'NONE',
          },
        ],
      },
      {
        name: 'CHEMISTRY',
        questionRange: { start: 3, end: 4 },
        sections: [
          {
            sectionName: 'Chemistry Section A',
            questionType: 'SINGLE_CORRECT',
            questionRange: { start: 3, end: 4 },
            fullMarks: 4,
            negativeMarks: -1,
            partialMarkingMode: 'NONE',
          },
        ],
      },
      {
        name: 'MATHEMATICS',
        questionRange: { start: 5, end: 6 },
        sections: [
          {
            sectionName: 'Mathematics Section A',
            questionType: 'SINGLE_CORRECT',
            questionRange: { start: 5, end: 6 },
            fullMarks: 4,
            negativeMarks: -1,
            partialMarkingMode: 'NONE',
          },
        ],
      },
    ],
  };

  const mainQuestions: StarterQuestionSpec[] = [
    {
      qNum: 1,
      subject: 'PHYSICS',
      sectionLabel: 'SINGLE CORRECT (+4, -1)',
      lines: [
        'A wire of resistance 16 ohm is bent into the form of a closed circle. What is the effective resistance between two diametrically opposite points of the circle?',
      ],
      options: ['(A) 2 ohm', '(B) 4 ohm', '(C) 8 ohm', '(D) 16 ohm'],
    },
    {
      qNum: 2,
      subject: 'PHYSICS',
      sectionLabel: 'SINGLE CORRECT (+4, -1)',
      lines: [
        'The de Broglie wavelength of an electron accelerated from rest through a potential difference of 100 V is approximately:',
      ],
      options: ['(A) 0.123 nm', '(B) 1.23 nm', '(C) 12.3 nm', '(D) 0.012 nm'],
    },
    {
      qNum: 3,
      subject: 'CHEMISTRY',
      sectionLabel: 'SINGLE CORRECT (+4, -1)',
      lines: [
        'What is the pH of a 10^-8 M aqueous solution of HCl at 298 K (Kw = 10^-14)?',
      ],
      options: ['(A) 8.00', '(B) 7.00', '(C) 6.98', '(D) 6.00'],
    },
    {
      qNum: 4,
      subject: 'CHEMISTRY',
      sectionLabel: 'SINGLE CORRECT (+4, -1)',
      lines: [
        'Which of the following alkenes exhibits geometrical (cis-trans) isomerism?',
      ],
      options: ['(A) Propene', '(B) 2-Methylpropene', '(C) But-1-ene', '(D) But-2-ene'],
    },
    {
      qNum: 5,
      subject: 'MATHEMATICS',
      sectionLabel: 'SINGLE CORRECT (+4, -1)',
      lines: [
        'Evaluate the definite integral I = integral from 0 to pi/2 of [ sin(x) / (sin(x) + cos(x)) ] dx:',
      ],
      options: ['(A) pi / 2', '(B) pi / 4', '(C) pi / 6', '(D) 1'],
    },
    {
      qNum: 6,
      subject: 'MATHEMATICS',
      sectionLabel: 'SINGLE CORRECT (+4, -1)',
      lines: [
        'If A is a 3x3 square matrix such that |A| = 4, then what is the value of |2 * adj(A)|?',
      ],
      options: ['(A) 32', '(B) 64', '(C) 128', '(D) 256'],
    },
  ];

  const mainKeys: AnswerKeyEntry[] = [
    { qNum: 1, answer: 'B' },
    { qNum: 2, answer: 'A' },
    { qNum: 3, answer: 'C' },
    { qNum: 4, answer: 'D' },
    { qNum: 5, answer: 'B' },
    { qNum: 6, answer: 'C' },
  ];

  // 3. Upcoming Scheduled Test placeholder (demonstrates Upcoming DB queue)
  const upcomingMeta: PaperMetadata = {
    id: 'starter-upcoming-mock-02',
    title: 'All-India JEE Advanced Mock Test 02 (Upcoming)',
    examType: 'JEE_ADVANCED',
    durationMinutes: 180,
    totalMarks: 180,
    totalQuestions: 54,
    createdAt: now,
    scheduledFor: getFutureDateIso(3),
    paperStatus: 'UPCOMING',
    sourceTag: 'Upcoming',
    isStarter: true,
    description: 'Scheduled full-syllabus paper. Attach your question paper PDF once released to slice and attempt immediately.',
    subjects: [
      {
        name: 'PHYSICS',
        questionRange: { start: 1, end: 18 },
        sections: [
          {
            sectionName: 'Physics',
            questionType: 'SINGLE_CORRECT',
            questionRange: { start: 1, end: 18 },
            fullMarks: 3,
            negativeMarks: -1,
            partialMarkingMode: 'NONE',
          },
        ],
      },
      {
        name: 'CHEMISTRY',
        questionRange: { start: 19, end: 36 },
        sections: [
          {
            sectionName: 'Chemistry',
            questionType: 'SINGLE_CORRECT',
            questionRange: { start: 19, end: 36 },
            fullMarks: 3,
            negativeMarks: -1,
            partialMarkingMode: 'NONE',
          },
        ],
      },
      {
        name: 'MATHEMATICS',
        questionRange: { start: 37, end: 54 },
        sections: [
          {
            sectionName: 'Mathematics',
            questionType: 'SINGLE_CORRECT',
            questionRange: { start: 37, end: 54 },
            fullMarks: 3,
            negativeMarks: -1,
            partialMarkingMode: 'NONE',
          },
        ],
      },
    ],
  };

  await buildAndSaveStarterPaper(advMeta, advQuestions, advKeys);
  await buildAndSaveStarterPaper(mainMeta, mainQuestions, mainKeys);
  await savePaper(upcomingMeta);

  localStorage.setItem(SEED_FLAG_KEY, '1');
  return true;
}

// ---- Export / Import Portable Test Packs (.mockforge.json) ----

interface PaperPackPayload {
  format: 'mockforge-pack-v1';
  exportedAt: number;
  metadata: PaperMetadata;
  images: Array<{
    qNum: number;
    aspectRatio: number;
    sourcePages: number[];
    dataUrl: string;
  }>;
  constantsDataUrl?: string;
  answerKey?: AnswerKey;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to encode blob'));
    reader.readAsDataURL(blob);
  });
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

export async function exportPaperPack(paper: PaperMetadata): Promise<void> {
  const imgs = await getAllQuestionImages(paper.id);
  const constantsBlob = await getConstantsImage(paper.id);
  const answerKey = await getAnswerKey(paper.id);

  const encodedImages = await Promise.all(
    imgs.map(async (img) => ({
      qNum: img.qNum,
      aspectRatio: img.aspectRatio,
      sourcePages: img.sourcePages,
      dataUrl: await blobToDataUrl(img.blob),
    }))
  );

  const payload: PaperPackPayload = {
    format: 'mockforge-pack-v1',
    exportedAt: Date.now(),
    metadata: paper,
    images: encodedImages,
    constantsDataUrl: constantsBlob ? await blobToDataUrl(constantsBlob) : undefined,
    answerKey,
  };

  const jsonBlob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
  const url = URL.createObjectURL(jsonBlob);
  const a = document.createElement('a');
  const safeName = paper.title.replace(/[^a-z0-9-_]+/gi, '_').slice(0, 60) || 'mockforge_paper';
  a.href = url;
  a.download = `${safeName}.mockforge.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function importPaperPack(file: File): Promise<PaperMetadata> {
  const text = await file.text();
  const parsed = JSON.parse(text) as PaperPackPayload;

  if (parsed.format !== 'mockforge-pack-v1' || !parsed.metadata || !Array.isArray(parsed.images)) {
    throw new Error('Invalid .mockforge.json test pack file.');
  }

  const newPaperId = uuidv4();
  const meta: PaperMetadata = {
    ...parsed.metadata,
    id: newPaperId,
    createdAt: Date.now(),
    paperStatus: parsed.images.length > 0 ? 'READY' : parsed.metadata.paperStatus ?? 'UPCOMING',
    isStarter: false,
  };

  const slices: QuestionSlice[] = await Promise.all(
    parsed.images.map(async (img) => ({
      qNum: img.qNum,
      imageBlob: await dataUrlToBlob(img.dataUrl),
      aspectRatio: img.aspectRatio,
      sourcePages: img.sourcePages || [0],
    }))
  );

  await savePaper(meta);
  if (slices.length > 0) {
    await saveQuestionImagesBatch(newPaperId, slices);
  }
  if (parsed.constantsDataUrl) {
    await saveConstantsImage(newPaperId, await dataUrlToBlob(parsed.constantsDataUrl));
  }
  if (parsed.answerKey && parsed.answerKey.entries?.length > 0) {
    await saveAnswerKey({ paperId: newPaperId, entries: parsed.answerKey.entries });
  }

  return meta;
}
