// ============================================================
// 100% Local Instruction & Marking Scheme Parser
// Zero Gemini API calls required — runs 100% in browser
// ============================================================

import { ExamType, PaperMetadata, SectionRule, SubjectInfo, QuestionType } from '../types';

export type UploadPaperPresetId =
  | 'auto'
  | 'jee-main-75'
  | 'jee-main-90'
  | 'jee-adv-p1-48-4444'
  | 'jee-adv-p2-54-4554'
  | 'pw-adv-48'
  | 'pw-adv-paper2-48'
  | 'pw-adv-54';

export interface UploadPaperPresetChoice {
  id: UploadPaperPresetId;
  label: string;
  shortDesc: string;
}

/**
 * Computes sorted unique missing and flagged question numbers that need recovery/repair.
 */
export function findRepairTargetQNums(
  totalQuestions: number,
  slices: Array<{ qNum: number; aspectRatio: number; isFlagged?: boolean }>
): number[] {
  const byQ = new Map(slices.map((s) => [s.qNum, s]));
  const totalQ = Math.max(totalQuestions || 0, ...slices.map((s) => s.qNum));
  const targets: number[] = [];
  for (let q = 1; q <= totalQ; q++) {
    const sl = byQ.get(q);
    if (!sl) {
      targets.push(q);
      continue;
    }
    const isUnusual =
      Boolean(sl.isFlagged) || sl.aspectRatio < 0.25 || sl.aspectRatio > 8.5 || sl.aspectRatio === 0;
    if (isUnusual) {
      targets.push(q);
    }
  }
  return targets;
}

export const UPLOAD_PAPER_PRESET_CHOICES: UploadPaperPresetChoice[] = [
  { id: 'auto', label: 'Auto-Detect', shortDesc: 'Reads PDF layout & front page automatically' },
  { id: 'jee-main-75', label: 'JEE Main (75 Qs)', shortDesc: '25/subj · 20 SCQ (+4/-1) + 5 Num (+4/-1) · 300M' },
  { id: 'jee-main-90', label: 'JEE Main (90 Qs)', shortDesc: '30/subj · 20 SCQ (+4/-1) + 5/10 Num (+4/-1) · 300M' },
  { id: 'jee-adv-p1-48-4444', label: 'Adv Paper 1 (48Q · 4+4+4+4)', shortDesc: '16/subj · 4 SCQ (+3/-1) + 4 MCQ (+4/-1) + 4 Num (+4) + 4 Match (+4/-1) · 180M' },
  { id: 'jee-adv-p2-54-4554', label: 'Adv Paper 2 (54Q · 4+5+5+4)', shortDesc: '18/subj · 4 SCQ (+3/-1) + 5 MCQ (+4/-1) + 5 Num (+4) + 4 Para Num (+2) · 180M' },
  { id: 'pw-adv-48', label: 'Adv Paper 1 (48Q · 4+3+6+3)', shortDesc: '16/subj · 4 SCQ + 3 MCQ + 6 Num + 3 Match · 180M' },
  { id: 'pw-adv-paper2-48', label: 'Adv Paper 2 (48Q · 4+4+8)', shortDesc: '16/subj · 4 SCQ + 4 MCQ + 8 Num · 180M' },
  { id: 'pw-adv-54', label: 'JEE Adv (54Q · 6+6+6)', shortDesc: '18/subj · 6 SCQ + 6 MCQ + 6 Num · 180M' },
];

export interface MarkingSchemePreset {
  id: string;
  name: string;
  description: string;
  totalQuestions: number;
  totalMarks: number;
  examType: ExamType;
  durationMinutes: number;
  subjects: SubjectInfo[];
}

// ---- Standard Coaching Presets ----
export const MARKING_PRESETS: MarkingSchemePreset[] = [
  {
    id: 'jee-adv-p1-48-4444',
    name: 'JEE Adv Paper 1 (48Q: 4+4+4+4, 180M)',
    description: '16 Qs per subject: 4 Single (+3/-1), 4 Multi (+4/-1 partial), 4 Numerical (+4/0), 4 Matching (+4/-1)',
    totalQuestions: 48,
    totalMarks: 180,
    examType: 'JEE_ADVANCED',
    durationMinutes: 180,
    subjects: createJeeAdvSubjectTemplate(48, [
      { name: 'Section 1', type: 'SINGLE_CORRECT', count: 4, full: 3, neg: -1, partial: 'NONE' },
      { name: 'Section 2', type: 'MULTI_CORRECT', count: 4, full: 4, neg: -1, partial: 'JEE_ADV_PARTIAL' },
      { name: 'Section 3', type: 'NUMERICAL', count: 4, full: 4, neg: 0, partial: 'NONE' },
      { name: 'Section 4', type: 'MATCHING_LIST', count: 4, full: 4, neg: -1, partial: 'NONE' },
    ]),
  },
  {
    id: 'jee-adv-p2-54-4554',
    name: 'JEE Adv Paper 2 (54Q: 4+5+5+4, 180M)',
    description: '18 Qs per subject: 4 Single (+3/-1), 5 Multi (+4/-1 partial), 5 Numerical (+4/0), 4 Paragraph Num (+2/0)',
    totalQuestions: 54,
    totalMarks: 180,
    examType: 'JEE_ADVANCED',
    durationMinutes: 180,
    subjects: createJeeAdvSubjectTemplate(54, [
      { name: 'Section 1', type: 'SINGLE_CORRECT', count: 4, full: 3, neg: -1, partial: 'NONE' },
      { name: 'Section 2', type: 'MULTI_CORRECT', count: 5, full: 4, neg: -1, partial: 'JEE_ADV_PARTIAL' },
      { name: 'Section 3', type: 'NUMERICAL', count: 5, full: 4, neg: 0, partial: 'NONE' },
      { name: 'Section 4', type: 'NUMERICAL', count: 4, full: 2, neg: 0, partial: 'NONE' },
    ]),
  },
  {
    id: 'pw-adv-paper2-48',
    name: 'PW / AITS JEE Adv Paper 2 (48Q: 4+4+8, 180M)',
    description: '16 Qs per subject: 4 Single (+3/-1), 4 Multi (+4/-2 partial), 8 Numerical (+4/0)',
    totalQuestions: 48,
    totalMarks: 180,
    examType: 'JEE_ADVANCED',
    durationMinutes: 180,
    subjects: createJeeAdvSubjectTemplate(48, [
      { name: 'Section 1', type: 'SINGLE_CORRECT', count: 4, full: 3, neg: -1, partial: 'NONE' },
      { name: 'Section 2', type: 'MULTI_CORRECT', count: 4, full: 4, neg: -2, partial: 'JEE_ADV_PARTIAL' },
      { name: 'Section 3', type: 'NUMERICAL', count: 8, full: 4, neg: 0, partial: 'NONE' },
    ]),
  },
  {
    id: 'pw-adv-48',
    name: 'PW / Allen JEE Adv Paper 1 (48Q: 4+3+6+3, 180M)',
    description: '16 Qs per subject: 4 Single (+3/-1), 3 Multi (+4/-2 partial), 6 Numerical (+4/0), 3 Matching (+4/-1)',
    totalQuestions: 48,
    totalMarks: 180,
    examType: 'JEE_ADVANCED',
    durationMinutes: 180,
    subjects: createJeeAdvSubjectTemplate(48, [
      { name: 'Section 1', type: 'SINGLE_CORRECT', count: 4, full: 3, neg: -1, partial: 'NONE' },
      { name: 'Section 2', type: 'MULTI_CORRECT', count: 3, full: 4, neg: -2, partial: 'JEE_ADV_PARTIAL' },
      { name: 'Section 3', type: 'NUMERICAL', count: 6, full: 4, neg: 0, partial: 'NONE' },
      { name: 'Section 4', type: 'MATCHING_LIST', count: 3, full: 4, neg: -1, partial: 'NONE' },
    ]),
  },
  {
    id: 'jee-adv-51',
    name: 'Resonance / Allen JEE Adv (51Q, 180M)',
    description: '17 Qs per subject: 4 Single (+3/-1), 3 Multi (+4/-2 partial), 6 Numerical (+4/0), 4 Matching (+3/-1)',
    totalQuestions: 51,
    totalMarks: 180,
    examType: 'JEE_ADVANCED',
    durationMinutes: 180,
    subjects: createJeeAdvSubjectTemplate(51, [
      { name: 'Section 1', type: 'SINGLE_CORRECT', count: 4, full: 3, neg: -1, partial: 'NONE' },
      { name: 'Section 2', type: 'MULTI_CORRECT', count: 3, full: 4, neg: -2, partial: 'JEE_ADV_PARTIAL' },
      { name: 'Section 3', type: 'NUMERICAL', count: 6, full: 4, neg: 0, partial: 'NONE' },
      { name: 'Section 4', type: 'MATCHING_LIST', count: 4, full: 3, neg: -1, partial: 'NONE' },
    ]),
  },
  {
    id: 'pw-adv-54',
    name: 'Official NTA JEE Adv (54Q: 6+6+6, 180M)',
    description: '18 Qs per subject: 6 Single (+3/-1), 6 Multi (+4/-2 partial), 6 Numerical (+4/0)',
    totalQuestions: 54,
    totalMarks: 180,
    examType: 'JEE_ADVANCED',
    durationMinutes: 180,
    subjects: createJeeAdvSubjectTemplate(54, [
      { name: 'Section 1', type: 'SINGLE_CORRECT', count: 6, full: 3, neg: -1, partial: 'NONE' },
      { name: 'Section 2', type: 'MULTI_CORRECT', count: 6, full: 4, neg: -2, partial: 'JEE_ADV_PARTIAL' },
      { name: 'Section 3', type: 'NUMERICAL', count: 6, full: 4, neg: 0, partial: 'NONE' },
    ]),
  },
  {
    id: 'jee-main-75',
    name: 'NTA JEE Main (75Q, 300M)',
    description: '25 Qs per subject: Sec A (20 Single, +4/-1), Sec B (5 Numerical, +4/-1)',
    totalQuestions: 75,
    totalMarks: 300,
    examType: 'JEE_MAIN',
    durationMinutes: 180,
    subjects: createJeeMainSubjectTemplate(75),
  },
  {
    id: 'jee-main-90',
    name: 'NTA JEE Main (90Q, 300M)',
    description: '30 Qs per subject: Sec A (20 Single, +4/-1), Sec B (5 of 10 Numerical, +4/-1)',
    totalQuestions: 90,
    totalMarks: 300,
    examType: 'JEE_MAIN',
    durationMinutes: 180,
    subjects: createJeeMainSubjectTemplate(90),
  },
];

function createJeeAdvSubjectTemplate(
  totalQuestions: number,
  sectionPattern: Array<{
    name: string;
    type: QuestionType;
    count: number;
    full: number;
    neg: number;
    partial: 'JEE_ADV_PARTIAL' | 'NONE';
  }>
): SubjectInfo[] {
  const subjects = ['PHYSICS', 'CHEMISTRY', 'MATHEMATICS'];
  const perSubject = Math.floor(totalQuestions / 3);
  let globalQ = 1;

  return subjects.map((subName) => {
    const subStart = globalQ;
    const sections: SectionRule[] = [];

    for (const sec of sectionPattern) {
      const start = globalQ;
      const end = globalQ + sec.count - 1;
      globalQ = end + 1;

      sections.push({
        sectionName: sec.name,
        questionType: sec.type,
        questionRange: { start, end },
        fullMarks: sec.full,
        negativeMarks: sec.neg,
        partialMarkingMode: sec.partial,
        numericalRule: 'ROUND_OR_TRUNCATE_2_DECIMALS',
      });
    }

    return {
      name: subName,
      questionRange: { start: subStart, end: subStart + perSubject - 1 },
      sections,
    };
  });
}

function createJeeMainSubjectTemplate(totalQuestions: 75 | 90 = 75): SubjectInfo[] {
  const subjects = ['PHYSICS', 'CHEMISTRY', 'MATHEMATICS'];
  const perSubject = totalQuestions === 90 ? 30 : 25;
  const numCount = perSubject - 20;
  let globalQ = 1;

  return subjects.map((subName) => {
    const subStart = globalQ;
    const sections: SectionRule[] = [
      {
        sectionName: 'Section A (MCQ)',
        questionType: 'SINGLE_CORRECT',
        questionRange: { start: globalQ, end: globalQ + 19 },
        fullMarks: 4,
        negativeMarks: -1,
        partialMarkingMode: 'NONE',
      },
      {
        sectionName: 'Section B (Numerical)',
        questionType: 'NUMERICAL',
        questionRange: { start: globalQ + 20, end: globalQ + 19 + numCount },
        fullMarks: 4,
        negativeMarks: -1,
        partialMarkingMode: 'NONE',
        maxAttempts: 5,
        numericalRule: 'ROUND_OR_TRUNCATE_2_DECIMALS',
      },
    ];
    globalQ += perSubject;

    return {
      name: subName,
      questionRange: { start: subStart, end: subStart + perSubject - 1 },
      sections,
    };
  });
}

/**
 * 100% Local Front-matter Text Parser.
 * Scans raw text of instructions pages (before Q1) to automatically detect:
 * durationMinutes, totalMarks, examType, and sections.
 * When `preferredPresetId` is explicitly chosen (not `'auto'`), enforces that
 * preset's exam type, section structure, and minimum expected question count.
 */
export function parseLocalPaperInstructions(
  frontMatterTexts: string[],
  totalQuestionsDetected: number,
  paperId: string,
  fileName = 'JEE Test Paper',
  preferredPresetId?: string
): PaperMetadata {
  const fullText = frontMatterTexts.join('\n');
  const forcedPreset =
    preferredPresetId && preferredPresetId !== 'auto'
      ? MARKING_PRESETS.find((p) => p.id === preferredPresetId)
      : undefined;

  // 1. Duration (prefer explicit "3 hours duration" or largest valid paper duration, ignoring hidden "90 Minutes" template artifact)
  let durationMinutes = forcedPreset?.durationMinutes ?? 180;
  const hrsDurMatch = fullText.match(/(\d+)\s*hours?\s*duration/i);
  const allMinMatches = Array.from(fullText.matchAll(/(\d+)\s*(?:Minutes|Mins|Min)\b/gi)).map((m) =>
    parseInt(m[1], 10)
  );
  const allHrsMatches = Array.from(fullText.matchAll(/(\d+)\s*(?:Hours|Hrs|Hr)\b/gi)).map(
    (m) => parseInt(m[1], 10) * 60
  );

  if (hrsDurMatch) {
    durationMinutes = parseInt(hrsDurMatch[1], 10) * 60;
  } else if (allMinMatches.length > 0) {
    const valid = allMinMatches.filter((v) => v >= 15 && v <= 360);
    durationMinutes = valid.length > 0 ? Math.max(...valid) : allMinMatches[0];
  } else if (allHrsMatches.length > 0) {
    const valid = allHrsMatches.filter((v) => v >= 30 && v <= 360);
    durationMinutes = valid.length > 0 ? Math.max(...valid) : 180;
  }

  const combinedSignalText = `${fileName}\n${fullText}`;
  const explicitMain = /JEE\s*\(?\s*MAIN(?:S)?\s*\)?|AITS.*MAINS|\bMAINS\b/i.test(combinedSignalText);
  const explicitAdv = /JEE\s*\(?\s*ADV(?:ANCED)?\s*\)?|\bADVANCED\b/i.test(combinedSignalText);
  const hasAdvPattern =
    /Partial\s*Mark|One\s+or\s+More\s+Than\s+One|Multiple\s+Correct|SECTION\s*[-–:]\s*3|SECTION\s*[-–:]\s*4|Matching\s+List|Matrix\s+Match/i.test(
      fullText
    );

  // 2. Exam Type (forced preset wins if chosen; else inspect filename + header text + count)
  const examType: ExamType = forcedPreset
    ? forcedPreset.examType
    : explicitAdv && !explicitMain
    ? 'JEE_ADVANCED'
    : explicitMain
    ? 'JEE_MAIN'
    : hasAdvPattern
    ? 'JEE_ADVANCED'
    : totalQuestionsDetected >= 68 && totalQuestionsDetected <= 92
    ? 'JEE_MAIN'
    : 'JEE_ADVANCED';

  // 3. Total Marks
  let totalMarks = forcedPreset?.totalMarks ?? 180;
  const marksMatch =
    fullText.match(/(?:Maximum\s*Marks|Max\s*Marks|Total\s*Marks)[\s:=-]+(\d+)/i) ||
    fullText.match(/(\d{3})\s*Marks/i);
  if (forcedPreset) {
    totalMarks = forcedPreset.totalMarks;
  } else if (marksMatch) {
    totalMarks = parseInt(marksMatch[1], 10);
  } else if (
    totalQuestionsDetected === 75 ||
    (examType === 'JEE_MAIN' && totalQuestionsDetected >= 72 && totalQuestionsDetected <= 90)
  ) {
    totalMarks = 300;
  } else if (totalQuestionsDetected === 48 || totalQuestionsDetected === 54 || totalQuestionsDetected === 51) {
    totalMarks = 180;
  } else {
    totalMarks = totalQuestionsDetected * 4;
  }

  // 4. Title
  let title = fileName.replace(/\.pdf$/i, '').trim();
  const titleMatch = fullText.match(/(PW|Allen|Resonance|FIITJEE|NTA|AITS|FT|Major\s*Test[^\n]+)/i);
  if (titleMatch && titleMatch[0]) {
    title = `${titleMatch[0].trim()} - ${title}`;
  }

  // 5. Try to parse SECTION-1..SECTION-4 blocks independently from front-matter text
  const parsedPattern = parseSectionBlocksFromText(fullText);

  let matchedPreset = forcedPreset ?? MARKING_PRESETS.find((p) => p.totalQuestions === totalQuestionsDetected);
  if (!forcedPreset) {
    if (examType === 'JEE_MAIN') {
      if (totalQuestionsDetected >= 82) {
        matchedPreset = MARKING_PRESETS.find((p) => p.id === 'jee-main-90');
      } else if (totalQuestionsDetected >= 65) {
        matchedPreset = MARKING_PRESETS.find((p) => p.id === 'jee-main-75');
      }
    } else if (totalQuestionsDetected === 54) {
      if (/SECTION\s*[-–:]?\s*4|paragraph/i.test(fullText)) {
        matchedPreset = MARKING_PRESETS.find((p) => p.id === 'jee-adv-p2-54-4554') ?? matchedPreset;
      } else {
        matchedPreset = MARKING_PRESETS.find((p) => p.id === 'pw-adv-54') ?? matchedPreset;
      }
    } else if (totalQuestionsDetected === 48 && !/SECTION\s*[-–:]?\s*4|MATCHING|LIST\s*[-–]?\s*I/i.test(fullText)) {
      matchedPreset = MARKING_PRESETS.find((p) => p.id === 'pw-adv-paper2-48') ?? matchedPreset;
    } else if (totalQuestionsDetected === 48) {
      if (/FOUR\s*\(?0?4\)?\s*Matching|Maximum\s*Marks\s*[:=-]?\s*16\b/i.test(fullText)) {
        matchedPreset = MARKING_PRESETS.find((p) => p.id === 'jee-adv-p1-48-4444') ?? matchedPreset;
      } else {
        matchedPreset = MARKING_PRESETS.find((p) => p.id === 'pw-adv-48') ?? matchedPreset;
      }
    }
    if (!matchedPreset) {
      if (examType === 'JEE_MAIN' || totalQuestionsDetected === 75) {
        matchedPreset = MARKING_PRESETS.find((p) => p.id === 'jee-main-75');
      } else {
        matchedPreset = MARKING_PRESETS[0];
      }
    }
  }

  // Deep clone subjects from forced preset / parsedPattern / auto-matched preset
  const totalQ = forcedPreset
    ? Math.max(totalQuestionsDetected, forcedPreset.totalQuestions)
    : totalQuestionsDetected || matchedPreset?.totalQuestions || 48;
  const perSubject = Math.floor(totalQ / 3);
  const patternCount = parsedPattern.reduce((acc, s) => acc + s.count, 0);
  const useParsedPattern = !forcedPreset && parsedPattern.length >= 2 && patternCount === perSubject;

  let globalQ = 1;

  const subjects: SubjectInfo[] = ['PHYSICS', 'CHEMISTRY', 'MATHEMATICS'].map((name, sIdx) => {
    const subStart = globalQ;

    if (useParsedPattern) {
      const sections: SectionRule[] = parsedPattern.map((p) => {
        const start = globalQ;
        const end = globalQ + p.count - 1;
        globalQ = end + 1;
        return {
          sectionName: p.name,
          questionType: p.type,
          questionRange: { start, end },
          fullMarks: p.full,
          negativeMarks: p.neg,
          partialMarkingMode: p.partial,
          numericalRule: 'ROUND_OR_TRUNCATE_2_DECIMALS',
        };
      });
      return {
        name,
        questionRange: { start: subStart, end: globalQ - 1 },
        sections,
      };
    }

    const baseSections = matchedPreset?.subjects[sIdx]?.sections || [
      {
        sectionName: 'Section 1',
        questionType: 'SINGLE_CORRECT' as QuestionType,
        questionRange: { start: subStart, end: subStart + perSubject - 1 },
        fullMarks: 4,
        negativeMarks: -1,
        partialMarkingMode: 'NONE' as const,
      },
    ];

    // Re-index ranges sequentially
    const sections: SectionRule[] = baseSections.map((sec) => {
      const count = sec.questionRange.end - sec.questionRange.start + 1;
      const start = globalQ;
      const end = globalQ + count - 1;
      globalQ = end + 1;
      return {
        ...sec,
        questionRange: { start, end },
      };
    });

    return {
      name,
      questionRange: { start: subStart, end: globalQ - 1 },
      sections,
    };
  });

  const computedTotalMarks = subjects.reduce(
    (sum, sub) =>
      sum +
      sub.sections.reduce((sSum, sec) => {
        const totalInSec = sec.questionRange.end - sec.questionRange.start + 1;
        const scorableCount = sec.maxAttempts ? Math.min(totalInSec, sec.maxAttempts) : totalInSec;
        return sSum + scorableCount * sec.fullMarks;
      }, 0),
    0
  );

  return {
    id: paperId,
    title,
    examType,
    durationMinutes,
    totalMarks: computedTotalMarks || totalMarks,
    totalQuestions: totalQ,
    subjects,
  };
}

function parseSectionBlocksFromText(fullText: string): Array<{
  name: string;
  type: QuestionType;
  count: number;
  full: number;
  neg: number;
  partial: 'JEE_ADV_PARTIAL' | 'NONE';
}> {
  const sectionRegex = /SECTION\s*[-–:]?\s*(\d+)/gi;
  const matches = Array.from(fullText.matchAll(sectionRegex));
  if (matches.length === 0) return [];

  const seen = new Set<string>();
  const results: Array<{
    name: string;
    type: QuestionType;
    count: number;
    full: number;
    neg: number;
    partial: 'JEE_ADV_PARTIAL' | 'NONE';
  }> = [];

  for (let i = 0; i < matches.length; i++) {
    const secNum = matches[i][1];
    if (seen.has(secNum)) continue;
    seen.add(secNum);

    const startIdx = matches[i].index ?? 0;
    const endIdx = i + 1 < matches.length ? (matches[i + 1].index ?? fullText.length) : fullText.length;
    const block = fullText.slice(startIdx, Math.min(endIdx, startIdx + 1600));

    // Question type
    let type: QuestionType = 'SINGLE_CORRECT';
    if (/MATCHING|LIST\s*[-–]?\s*I/i.test(block)) {
      type = 'MATCHING_LIST';
    } else if (/ONE\s+OR\s+MORE|MORE\s+THAN\s+ONE/i.test(block)) {
      type = 'MULTI_CORRECT';
    } else if (/NUMERICAL|INTEGER|DECIMAL/i.test(block)) {
      type = 'NUMERICAL';
    }

    // Parse section maximum marks if stated e.g. "SECTION-4 (Maximum Marks: 8)"
    const maxSecMatch = block.match(/Maximum\s*Marks\s*[:=-]?\s*(\d+)/i);
    const maxSecMarks = maxSecMatch ? parseInt(maxSecMatch[1], 10) : 0;

    // Question count (handle explicit questions, "Matching List/Column Sets", and "N paragraphs x M questions")
    const countWordMap: Record<string, number> = {
      ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5, SIX: 6, SEVEN: 7, EIGHT: 8, NINE: 9, TEN: 10, TWENTY: 20,
    };
    const parseCountToken = (tok: string): number => {
      const clean = tok.trim().toUpperCase();
      return countWordMap[clean] ?? (parseInt(clean, 10) || 0);
    };

    let count = 0;
    const paraCountMatch = block.match(
      /\b(ONE|TWO|THREE|FOUR|FIVE|SIX|\d+)\s*(?:\(\d+\)\s*)?paragraphs?\b/i
    );
    const perParaQMatch = block.match(
      /each\s+paragraph[^.]{0,120}?\b(ONE|TWO|THREE|FOUR|FIVE|SIX|\d+)\s*(?:\(\d+\)\s*)?questions?\b/i
    );

    if (paraCountMatch && perParaQMatch) {
      const nPara = parseCountToken(paraCountMatch[1]);
      const qPerPara = parseCountToken(perParaQMatch[1]);
      if (nPara > 0 && qPerPara > 0) {
        count = nPara * qPerPara;
      }
    }

    if (count <= 0) {
      const wordMatch = block.match(
        /\b(ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE|TEN|TWENTY)\s*(?:\(\d+\)\s*)?(?:questions?|Q\b|Matching\s*List\/?\s*Column\s*Sets?|Sets?)/i
      );
      if (wordMatch) {
        count = parseCountToken(wordMatch[1]);
      } else {
        const numMatch =
          block.match(/contains\s+(?:\w+\s+)?\(?0?(\d+)\)?\s*(?:questions?|Matching\s*List\/?\s*Column\s*Sets?|Sets?)/i) ||
          block.match(/\(?0?(\d+)\)?\s*(?:questions?|Matching\s*List\/?\s*Column\s*Sets?|Sets?)/i);
        if (numMatch) count = parseInt(numMatch[1], 10);
      }
    }

    // Full marks (parsed independently per section block)
    let full = type === 'SINGLE_CORRECT' ? 3 : 4;
    const fullMatch =
      block.match(/Full\s*Marks\s*[:+\s]*\+?(\d+)/i) ||
      block.match(/\+\s*(\d+)\s*(?:If|for\s*each|mark)/i);
    if (fullMatch) {
      full = parseInt(fullMatch[1] || fullMatch[2], 10) || full;
    }

    // Sanity check / fallback against stated section Maximum Marks (e.g. Maximum Marks: 8 with Full Marks: +2 => 4 questions)
    if (count <= 0 && maxSecMarks > 0 && full > 0 && maxSecMarks % full === 0) {
      count = maxSecMarks / full;
    } else if (
      paraCountMatch &&
      maxSecMarks > 0 &&
      full > 0 &&
      maxSecMarks % full === 0 &&
      maxSecMarks / full !== count
    ) {
      count = maxSecMarks / full;
    }

    if (count <= 0) {
      count = type === 'SINGLE_CORRECT' ? 4 : type === 'MULTI_CORRECT' ? 3 : type === 'NUMERICAL' ? 6 : 3;
    }

    // Negative marks (parsed independently per section block)
    let neg = type === 'NUMERICAL' ? 0 : type === 'MULTI_CORRECT' ? -2 : -1;
    const negMatch =
      block.match(/Negative\s*Marks\s*[:\s]*[–—−-]\s*(\d+)/i) ||
      block.match(/[–—−-]\s*([12])\s*(?:In\s*all|If|mark|for)/i);
    if (negMatch) {
      neg = -parseInt(negMatch[1], 10) || 0;
    } else if (
      /No\s*Negative|Zero\s*Marks\s*[:\s]*0\b|Zero\s*Marks\s*in\s*all\s*other|Negative\s*Marks\s*[:\s]*0\b/i.test(
        block
      )
    ) {
      neg = 0;
    }

    const partial: 'JEE_ADV_PARTIAL' | 'NONE' =
      type === 'MULTI_CORRECT' || /Partial\s*Marks/i.test(block) ? 'JEE_ADV_PARTIAL' : 'NONE';

    results.push({
      name: `Section ${secNum}`,
      type,
      count,
      full,
      neg,
      partial,
    });
  }

  return results;
}
