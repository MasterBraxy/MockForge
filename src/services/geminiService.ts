// ============================================================
// Gemini Service — Gemini Vision Paper Analyzer & Slicer
// Model default: gemini-3.8-flash
// ============================================================

import { GoogleGenAI, Part } from '@google/genai';
import { PaperMetadata, AnswerKey, AnswerKeyEntry, SubjectInfo, SectionRule } from '../types';
import { normalizeAnswerToken } from './localAnswerKeyParser';

export const DEFAULT_MODEL = 'gemini-3.8-flash';
const AUTO_FALLBACK_CHAIN = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-3.8-flash'];

export function normalizeModel(model?: string): string {
  const m = (model ?? '').trim().replace(/^models\//, '');
  if (!m || m.includes('gemini-1.5') || m.includes('gemini-2.0')) {
    return DEFAULT_MODEL;
  }
  return m;
}

function getClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({ apiKey });
}

// ---- Retry & Fallback Helper ----
export interface GeminiCallExecutionOptions {
  primaryModel: string;
  fallbackModel?: string;
  onStatusUpdate?: (msg: string) => void;
}

export function isRetryableError(err: unknown): boolean {
  if (!err) return false;
  const msg = err instanceof Error ? err.message : String(err);
  // Daily quota exhaustion ("PerDay") will not recover in seconds — fail fast instead of burning 30s
  if (/PerDay|GenerateRequestsPerDay/i.test(msg)) return false;
  const status = (err as any)?.status || (err as any)?.code || (err as any)?.error?.code;
  if (status === 429 || status === 503) return true;
  return /429|503|RESOURCE_EXHAUSTED|UNAVAILABLE|rate limit|quota|busy|overloaded|try again later/i.test(msg);
}

export function formatGeminiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (/PerDay|GenerateRequestsPerDay|RESOURCE_EXHAUSTED|429/i.test(raw)) {
    const retryMatch = raw.match(/retry in\s*([^\s."']+)/i);
    const waitNote = retryMatch ? ` Retry after ${retryMatch[1]}.` : '';
    return `Gemini API free-tier quota exceeded (20 requests/day limit).${waitNote} Offline cropping and the manual Re-Crop tool still work with zero limits.`;
  }
  return raw;
}

export async function executeGeminiWithRetry<T>(
  operation: (model: string) => Promise<T>,
  options: GeminiCallExecutionOptions
): Promise<T> {
  const primary = normalizeModel(options.primaryModel);
  const explicitFallback = options.fallbackModel ? normalizeModel(options.fallbackModel) : undefined;
  const candidateModels = Array.from(
    new Set([primary, ...(explicitFallback ? [explicitFallback] : []), ...AUTO_FALLBACK_CHAIN])
  );
  const delays = [2000, 4000, 8000, 16000];

  const tryWithModel = async (modelIdx: number): Promise<T> => {
    const targetModel = candidateModels[modelIdx];
    let lastError: unknown;
    for (let attempt = 0; attempt <= delays.length; attempt++) {
      try {
        return await operation(targetModel);
      } catch (err: unknown) {
        lastError = err;
        if (attempt < delays.length && isRetryableError(err)) {
          const retryCount = attempt + 1;
          const waitMs = delays[attempt];
          const statusMsg = `Gemini is busy, retrying (${retryCount}/${delays.length})…`;
          console.warn(`[Gemini Retry] Attempt ${retryCount} failed for ${targetModel}. Waiting ${waitMs}ms.`, err);
          options.onStatusUpdate?.(statusMsg);
          await new Promise((res) => setTimeout(res, waitMs));
        } else {
          if (modelIdx + 1 < candidateModels.length) {
            const nextModel = candidateModels[modelIdx + 1];
            console.warn(`[Gemini Fallback] Switching from ${targetModel} to ${nextModel}.`, err);
            options.onStatusUpdate?.(`Model ${targetModel} unavailable — trying ${nextModel}…`);
            return await tryWithModel(modelIdx + 1);
          }
          throw err;
        }
      }
    }
    throw lastError;
  };

  return await tryWithModel(0);
}

// ---- Step A: Front-Matter & Marking Scheme Analysis ----
export interface SchemeAnalysisResult {
  metadata: PaperMetadata;
  firstQuestionPageIndex: number; // 1-based page where Q1 appears
  constantsPageIndex?: number;    // 1-based page of constants sheet, if present
}

export async function analyzeFrontMatterAndScheme(
  apiKey: string,
  previewJpegBase64s: string[],
  paperId: string,
  model = DEFAULT_MODEL,
  fallbackModel?: string,
  onStatusUpdate?: (msg: string) => void
): Promise<SchemeAnalysisResult> {
  const ai = getClient(apiKey);

  const parts: Part[] = [];

  for (let i = 0; i < previewJpegBase64s.length; i++) {
    parts.push({
      inlineData: { mimeType: 'image/jpeg', data: previewJpegBase64s[i] },
    });
  }

  parts.push({
    text: `You are an expert layout & marking-scheme analyzer for Indian competitive exams (JEE Main & JEE Advanced, e.g. PW, Allen, Resonance, FIITJEE, NTA).

Examine these first ${previewJpegBase64s.length} pages (Instructions, Marking Scheme, OMR rules, Important Constants, or first question page).

Extract and return strict JSON with this exact structure:
{
  "title": "...",                               // e.g. "PW JEE Advanced 2024 Paper 1"
  "examType": "JEE_ADVANCED" or "JEE_MAIN",      // Use JEE_ADVANCED if multi-correct/partial marking exists, else JEE_MAIN
  "durationMinutes": 180,                       // test duration in minutes
  "totalMarks": 180,                            // total marks of the paper
  "totalQuestions": 48,                         // total number of questions across all subjects
  "firstQuestionPageIndex": 2,                  // 1-based page number where Question 1 (Q1) actually appears (1 if Q1 is on page 1)
  "constantsPageIndex": null,                   // 1-based page number of 'Important Constants/Data' sheet if present, else null
  "subjects": [
    {
      "name": "PHYSICS",
      "sections": [
        {
          "sectionName": "Section 1",
          "questionType": "SINGLE_CORRECT",      // SINGLE_CORRECT | MULTI_CORRECT | NUMERICAL | MATCHING_LIST
          "questionCount": 4,
          "fullMarks": 3,
          "negativeMarks": -1,                  // negative number or 0
          "partialMarkingMode": "NONE",          // JEE_ADV_PARTIAL or NONE
          "maxAttempts": null,                  // optional integer cap (e.g. 5 for JEE Main Sec B)
          "numericalRule": "ROUND_OR_TRUNCATE_2_DECIMALS" // EXACT | ROUND_OR_TRUNCATE_2_DECIMALS | NEAREST_INTEGER
        }
      ]
    },
    {
      "name": "CHEMISTRY",
      "sections": [...]
    },
    {
      "name": "MATHEMATICS",
      "sections": [...]
    }
  ]
}

RULES:
1. Always populate all 3 subjects (PHYSICS, CHEMISTRY, MATHEMATICS). If sections repeat across all 3 subjects (standard in JEE), replicate the section pattern for each subject.
2. Sum of questionCount across all sections of all 3 subjects MUST equal totalQuestions.
3. For JEE Advanced Multi-Correct sections: partialMarkingMode MUST be "JEE_ADV_PARTIAL" and negativeMarks is usually -2.
4. Return ONLY valid, parseable JSON. Do not wrap in markdown quotes. No explanations.`,
  });

  const response = await executeGeminiWithRetry(
    async (activeModel) => {
      return await ai.models.generateContent({
        model: activeModel,
        contents: [{ role: 'user', parts }],
        config: {
          responseMimeType: 'application/json',
          temperature: 0.1,
        },
      });
    },
    {
      primaryModel: model,
      fallbackModel,
      onStatusUpdate,
    }
  );

  const rawText = response.text?.trim() ?? '{}';
  let parsed: any = {};
  try {
    parsed = JSON.parse(rawText);
  } catch {
    const match = rawText.match(/\{[\s\S]+\}/);
    if (match) parsed = JSON.parse(match[0]);
    else throw new Error(`Gemini returned non-JSON response: ${rawText.slice(0, 100)}`);
  }

  const examType = parsed.examType === 'JEE_ADVANCED' ? 'JEE_ADVANCED' : 'JEE_MAIN';
  const totalQuestions = Number(parsed.totalQuestions) || 54;
  const durationMinutes = Number(parsed.durationMinutes) || 180;
  const totalMarks = Number(parsed.totalMarks) || (totalQuestions * 4);
  const firstQuestionPageIndex = Math.max(1, Number(parsed.firstQuestionPageIndex) || 1);
  const constantsPageIndex = parsed.constantsPageIndex ? Number(parsed.constantsPageIndex) : undefined;

  // Build sequential question ranges for subjects and sections
  let currentQ = 1;
  const rawSubjects = Array.isArray(parsed.subjects) && parsed.subjects.length > 0
    ? parsed.subjects
    : buildDefaultSubjectTemplates(totalQuestions, examType);

  const subjects: SubjectInfo[] = rawSubjects.map((sub: any, sIdx: number) => {
    const sName = (sub.name || ['PHYSICS', 'CHEMISTRY', 'MATHEMATICS'][sIdx] || `SUBJECT ${sIdx + 1}`).toUpperCase();
    const rawSections = Array.isArray(sub.sections) && sub.sections.length > 0
      ? sub.sections
      : [{ sectionName: 'Section 1', questionType: 'SINGLE_CORRECT', questionCount: Math.floor(totalQuestions / 3), fullMarks: 4, negativeMarks: -1, partialMarkingMode: 'NONE' }];

    const sections: SectionRule[] = [];
    const subStart = currentQ;

    for (let secIdx = 0; secIdx < rawSections.length; secIdx++) {
      const sec = rawSections[secIdx];
      const count = Math.max(1, Number(sec.questionCount) || 1);
      const start = currentQ;
      const end = currentQ + count - 1;
      currentQ = end + 1;

      sections.push({
        sectionName: sec.sectionName || `Section ${secIdx + 1}`,
        questionType: sec.questionType || 'SINGLE_CORRECT',
        questionRange: { start, end },
        fullMarks: Number(sec.fullMarks) || 4,
        negativeMarks: sec.negativeMarks !== undefined ? Number(sec.negativeMarks) : -1,
        partialMarkingMode: sec.partialMarkingMode === 'JEE_ADV_PARTIAL' ? 'JEE_ADV_PARTIAL' : 'NONE',
        maxAttempts: sec.maxAttempts ? Number(sec.maxAttempts) : undefined,
        numericalRule: sec.numericalRule || 'ROUND_OR_TRUNCATE_2_DECIMALS',
      });
    }

    const subEnd = currentQ - 1;

    return {
      name: sName,
      questionRange: { start: subStart, end: subEnd },
      sections,
    };
  });

  const metadata: PaperMetadata = {
    id: paperId,
    title: parsed.title || 'JEE Test Paper',
    examType,
    durationMinutes,
    totalMarks,
    totalQuestions: currentQ - 1 || totalQuestions,
    subjects,
    constantsPageIndex: constantsPageIndex ? constantsPageIndex - 1 : undefined, // 0-based in metadata
  };

  return {
    metadata,
    firstQuestionPageIndex,
    constantsPageIndex,
  };
}

function buildDefaultSubjectTemplates(totalQ: number, examType: 'JEE_MAIN' | 'JEE_ADVANCED') {
  const perSub = Math.floor(totalQ / 3);
  const subjects = ['PHYSICS', 'CHEMISTRY', 'MATHEMATICS'];
  return subjects.map((name) => ({
    name,
    sections: [
      {
        sectionName: 'Section 1',
        questionType: 'SINGLE_CORRECT',
        questionCount: perSub,
        fullMarks: 4,
        negativeMarks: examType === 'JEE_ADVANCED' ? -2 : -1,
        partialMarkingMode: 'NONE',
      },
    ],
  }));
}

// ---- Step B: Page-by-Page Question Bounding Box Detection ----
export interface QuestionFragment {
  qNum: number;
  subject?: string;
  isContinuation: boolean;
  box: [number, number, number, number]; // [ymin, xmin, ymax, xmax] 0-1000
  pageNumber: number; // 1-based page
}

export async function detectBatchPageQuestionBoxes(
  apiKey: string,
  batchPages: Array<{ pageNumber: number; jpegBase64: string }>,
  model = DEFAULT_MODEL,
  fallbackModel?: string,
  onStatusUpdate?: (msg: string) => void,
  targetQNumsHint?: number[]
): Promise<QuestionFragment[]> {
  if (batchPages.length === 0) return [];
  const ai = getClient(apiKey);
  const pageListStr = batchPages.map((p) => p.pageNumber).join(', ');
  const targetNote =
    targetQNumsHint && targetQNumsHint.length > 0
      ? `\nPRIORITY TARGETS TO LOCATE CAREFULLY: Q${targetQNumsHint.join(', Q')}.`
      : '';

  const parts: Part[] = [];
  for (const p of batchPages) {
    parts.push({ text: `--- PAGE ${p.pageNumber} ---` });
    parts.push({ inlineData: { mimeType: 'image/jpeg', data: p.jpegBase64 } });
  }

  const prompt = `You are a precision layout extractor for Indian competitive exam question papers (JEE Main & JEE Advanced, e.g. PW, Allen, Resonance, FIITJEE, NTA).

Attached are ${batchPages.length} page(s) labeled in order: PAGE ${pageListStr}. Each page may be a 2-column or single-column layout.${targetNote}

Detect EVERY question or question fragment visible on each attached page.
Return strict JSON:
{
  "fragments": [
    {
      "pageNumber": ${batchPages[0].pageNumber},
      "qNum": 1,
      "subject": "PHYSICS",
      "isContinuation": false,
      "box": [ymin, xmin, ymax, xmax]
    }
  ]
}

BOUNDING BOX RULES:
1. "pageNumber" MUST match the integer page number printed above the image (${pageListStr}).
2. Coordinates MUST be integers from 0 to 1000 in [ymin, xmin, ymax, xmax] order relative to that specific page image.
3. Detect EVERY question in both the left column and right column, in normal reading order (left column top-to-bottom, then right column top-to-bottom).
4. For each question, the bounding box MUST encompass:
   - The question number and stem text
   - All formulas, Greek letters, math symbols, circuit diagrams, pulley diagrams, graphs
   - All options: (A), (B), (C), (D) or (1), (2), (3), (4)
   - Any List-I / List-II matching tables belonging to that question
5. EXCLUDE:
   - Top headers, coaching institute logos/watermarks/mascots
   - Bottom promo footers (e.g. 'Master NCERT with PW...', 'PW Web/App...', page numbers, QR boxes)
6. SPLIT QUESTIONS (across columns or pages):
   - If a question starts near the bottom of column 1 and continues in column 2, output TWO fragments with the SAME qNum:
     - Fragment 1: box of first part, isContinuation: false
     - Fragment 2: box of continued part, isContinuation: true
7. Return ONLY valid JSON. If no questions are on a page (e.g. instructions or blank), omit fragments for that page.`;

  parts.push({ text: prompt });

  const response = await executeGeminiWithRetry(
    async (activeModel) => {
      return await ai.models.generateContent({
        model: activeModel,
        contents: [{ role: 'user', parts }],
        config: {
          responseMimeType: 'application/json',
          temperature: 0,
        },
      });
    },
    {
      primaryModel: model,
      fallbackModel,
      onStatusUpdate,
    }
  );

  const validPageSet = new Set(batchPages.map((p) => p.pageNumber));
  const rawText = response.text?.trim() ?? '{"fragments":[]}';
  try {
    const parsed = JSON.parse(rawText);
    const frags: any[] = Array.isArray(parsed.fragments) ? parsed.fragments : [];
    return frags
      .filter((f) => f && typeof f.qNum === 'number' && Array.isArray(f.box) && f.box.length === 4)
      .map((f) => {
        const rawPage = Number(f.pageNumber);
        const pageNumber = validPageSet.has(rawPage) ? rawPage : batchPages[0].pageNumber;
        return {
          qNum: Math.round(f.qNum),
          subject: f.subject ? String(f.subject).toUpperCase() : undefined,
          isContinuation: Boolean(f.isContinuation),
          box: [
            Math.max(0, Math.min(1000, Math.round(f.box[0]))),
            Math.max(0, Math.min(1000, Math.round(f.box[1]))),
            Math.max(0, Math.min(1000, Math.round(f.box[2]))),
            Math.max(0, Math.min(1000, Math.round(f.box[3]))),
          ] as [number, number, number, number],
          pageNumber,
        };
      });
  } catch (err) {
    console.warn(`Failed to parse question boxes for batch [${pageListStr}]:`, err);
    return [];
  }
}

export async function detectPageQuestionBoxes(
  apiKey: string,
  pageJpegBase64: string,
  pageNumber: number,
  model = DEFAULT_MODEL,
  fallbackModel?: string,
  onStatusUpdate?: (msg: string) => void
): Promise<QuestionFragment[]> {
  return detectBatchPageQuestionBoxes(
    apiKey,
    [{ pageNumber, jpegBase64: pageJpegBase64 }],
    model,
    fallbackModel,
    onStatusUpdate
  );
}

// ---- Answer Key & Solutions PDF Extraction ----
export async function extractAnswerKeyFromSolutions(
  apiKey: string,
  pageJpegBase64s: string[],
  paperId: string,
  totalQuestions: number,
  model = DEFAULT_MODEL,
  fallbackModel?: string,
  onStatusUpdate?: (msg: string) => void
): Promise<AnswerKey> {
  const ai = getClient(apiKey);

  const parts: Part[] = [];
  for (const b64 of pageJpegBase64s.slice(0, 3)) {
    parts.push({ inlineData: { mimeType: 'image/jpeg', data: b64 } });
  }

  parts.push({
    text: `You are an expert at extracting official JEE Answer Keys from coaching institute "Hint & Solutions" or "Answer Key" documents.

Examine the provided image(s) (typically Page 1 or 2 contains the complete Answer Key summary table, e.g. multi-column format like 1. (D), 2. (A, B), 5. (160), 8. (1.72-1.75)).

Extract the official answer for every question (target: ${totalQuestions} questions).

Return strict JSON:
{
  "entries": [
    { "qNum": 1, "answer": "D" },
    { "qNum": 2, "answer": "A,B" },
    { "qNum": 5, "answer": "160" },
    { "qNum": 8, "answer": "1.72-1.75" },
    { "qNum": 12, "answer": "0" },
    { "qNum": 15, "answer": "BONUS", "isBonus": true }
  ]
}

NORMALIZATION RULES:
- Single correct: Strip parentheses. e.g. "(D)" -> "D", "(B)" -> "B"
- Multi-correct: Comma-separated sorted uppercase with NO spaces. e.g. "(A, B, C)" -> "A,B,C", "(B, D)" -> "B,D"
- Numerical: Strip parentheses. e.g. "(160)" -> "160", "(0)" -> "0", "(1.72-1.75)" -> "1.72-1.75"
- Bonus / Dropped: answer = "BONUS", isBonus = true
- Return ONLY valid JSON.`,
  });

  const response = await executeGeminiWithRetry(
    async (activeModel) => {
      return await ai.models.generateContent({
        model: activeModel,
        contents: [{ role: 'user', parts }],
        config: {
          responseMimeType: 'application/json',
          temperature: 0,
        },
      });
    },
    {
      primaryModel: model,
      fallbackModel,
      onStatusUpdate,
    }
  );

  const rawText = response.text?.trim() ?? '{"entries":[]}';
  let entries: AnswerKeyEntry[] = [];
  try {
    const parsed = JSON.parse(rawText);
    entries = (parsed.entries ?? []).map((e: any) => ({
      qNum: Number(e.qNum),
      answer: String(e.answer).trim().toUpperCase().replace(/\s+/g, ''),
      isBonus: Boolean(e.isBonus || String(e.answer).toUpperCase().includes('BONUS')),
    }));
  } catch {
    const match = rawText.match(/\{[\s\S]+\}/);
    if (match) {
      const parsed = JSON.parse(match[0]);
      entries = (parsed.entries ?? []).map((e: any) => ({
        qNum: Number(e.qNum),
        answer: String(e.answer).trim().toUpperCase().replace(/\s+/g, ''),
        isBonus: Boolean(e.isBonus || String(e.answer).toUpperCase().includes('BONUS')),
      }));
    }
  }

  return { paperId, entries };
}

// ---- Legacy Compatibility Callers ----
export async function analyzePaperInstructions(
  apiKey: string,
  _instructionText: string[],
  frontMatterCanvases: HTMLCanvasElement[],
  totalQuestionsDetected: number,
  paperId: string,
  model = DEFAULT_MODEL,
  fallbackModel?: string,
  onStatusUpdate?: (msg: string) => void
): Promise<PaperMetadata> {
  const previewJpegs: string[] = [];
  for (const c of frontMatterCanvases.slice(0, 3)) {
    previewJpegs.push(await canvasToBase64(c));
  }
  const res = await analyzeFrontMatterAndScheme(apiKey, previewJpegs, paperId, model, fallbackModel, onStatusUpdate);
  return res.metadata;
}

export async function parseAnswerKeyImage(
  apiKey: string,
  imageData: string | HTMLCanvasElement[],
  paperId: string,
  totalQuestions: number,
  model = DEFAULT_MODEL,
  fallbackModel?: string,
  onStatusUpdate?: (msg: string) => void
): Promise<AnswerKey> {
  const previews: string[] = [];
  if (typeof imageData === 'string') {
    previews.push(imageData);
  } else {
    for (const c of imageData.slice(0, 3)) {
      previews.push(await canvasToBase64(c));
    }
  }
  return extractAnswerKeyFromSolutions(apiKey, previews, paperId, totalQuestions, model, fallbackModel, onStatusUpdate);
}

export function parseAnswerKeyText(raw: string, paperId: string): AnswerKey {
  const entries: AnswerKeyEntry[] = [];
  const lineRe =
    /(?:Q\.?\s*)?(\d+)[.):\s]+((?:\(?[A-Da-d]\)?(?:\s*[,;/&\s]\s*|\s*\)\s*\(\s*|\s+)*)+|\(?BONUS\)?|\(\s*-?[\d.]+(?:\s*(?:,|;|&|\/|OR|to|-)\s*\(?\s*-?[\d.]+)*\s*\)|(?:\([1-4]\)(?:\s*[,;/&\s]*\([1-4]\))+)|-?[\d.]+(?:\s*(?:,|;|&|OR|to|-)\s*-?[\d.]+)*)/gi;
  let m: RegExpExecArray | null;
  while ((m = lineRe.exec(raw)) !== null) {
    const qNum = parseInt(m[1], 10);
    const body = m[2].trim();
    if (isNaN(qNum) || qNum < 1) continue;

    const ans = normalizeAnswerToken(body);
    if (!ans) continue;
    entries.push({
      qNum,
      answer: ans,
      isBonus: ans === 'BONUS',
    });
  }
  return { paperId, entries };
}

async function canvasToBase64(canvas: HTMLCanvasElement): Promise<string> {
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
        reader.readAsDataURL(blob!);
      },
      'image/jpeg',
      0.75
    );
  });
}

// ---- AI Step-by-Step Solution Generator ----
export async function generateConceptualHint(
  apiKey: string,
  questionBlob: Blob,
  qNum: number,
  officialAnswer?: string,
  model = DEFAULT_MODEL,
  fallbackModel?: string,
  onStatusUpdate?: (msg: string) => void
): Promise<string> {
  const ai = getClient(apiKey);
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = String(reader.result || '');
      resolve(res.split(',')[1] || '');
    };
    reader.onerror = reject;
    reader.readAsDataURL(questionBlob);
  });

  const mimeType = questionBlob.type || 'image/webp';
  const prompt = `You are a JEE Physics/Chemistry/Mathematics mentor writing a complete, crystal-clear solution for Question ${qNum}.
${officialAnswer ? `The official answer key is: ${officialAnswer}.` : ''}

Provide a complete **step-by-step solution** (use clean Markdown headings/bullets and standard LaTeX math delimiters \`$...$\` for inline math or \`$$...$$\` for display equations):
1. **Core Principle / Law:** Name the exact fundamental law, theorem, or reaction mechanism involved.
2. **Starting Setup & Key Equation:** Show the governing formula, conservation law, or boundary condition.
3. **Step-by-Step Solution:** Walk through every algebraic or conceptual step cleanly to arrive at the final answer${officialAnswer ? ` (${officialAnswer})` : ''}.
4. **Common Trap:** Briefly warn about the most frequent sign, unit, or conceptual mistake students make here.

Keep it well-structured, accurate, and easy to follow.`;

  const response = await executeGeminiWithRetry(
    async (activeModel) => {
      return await ai.models.generateContent({
        model: activeModel,
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: { mimeType, data: base64 } },
              { text: prompt },
            ],
          },
        ],
        config: { temperature: 0.2 },
      });
    },
    {
      primaryModel: model,
      fallbackModel,
      onStatusUpdate,
    }
  );

  return response.text?.trim() || 'Could not generate a solution for this question.';
}

// ---- Optional 1-Call AI Chapter Tagger (PDF -> Q# -> Chapter map) ----
export async function autoTagChaptersWithAi(
  apiKey: string,
  pdfBlob: Blob,
  paper: PaperMetadata,
  model = DEFAULT_MODEL,
  fallbackModel?: string,
  onStatusUpdate?: (msg: string) => void
): Promise<Record<number, string>> {
  const ai = getClient(apiKey);
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = String(reader.result || '');
      resolve(res.split(',')[1] || '');
    };
    reader.onerror = reject;
    reader.readAsDataURL(pdfBlob);
  });

  const subjectHints = paper.subjects
    .map((s) => `${s.name} (Q${s.questionRange.start}-Q${s.questionRange.end})`)
    .join(', ');
  const topicHint = paper.topicsCovered
    ? `\nTopics metadata found on cover page: ${JSON.stringify(paper.topicsCovered)}`
    : '';

  const prompt = `Classify every question from Q1 to Q${paper.totalQuestions} in this JEE exam PDF into its standard JEE / NCERT chapter name (in concise Title Case or UPPER CASE, e.g. "Electrostatics", "Chemical Bonding", "Quadratic Equations").
Subject ranges: ${subjectHints}.${topicHint}

Return strictly valid JSON mapping question numbers as string keys to concise chapter names, e.g.:
{"1": "Units and Dimensions", "2": "Kinematics", ...}`;

  const response = await executeGeminiWithRetry(
    async (activeModel) => {
      return await ai.models.generateContent({
        model: activeModel,
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: { mimeType: 'application/pdf', data: base64 } },
              { text: prompt },
            ],
          },
        ],
        config: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      });
    },
    {
      primaryModel: model,
      fallbackModel,
      onStatusUpdate,
    }
  );

  const rawText = response.text?.trim() || '{}';
  const cleaned = rawText.replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
  const parsed = JSON.parse(cleaned) as Record<string, string>;
  const out: Record<number, string> = {};
  for (const [k, v] of Object.entries(parsed)) {
    const qNum = parseInt(k, 10);
    if (!isNaN(qNum) && qNum >= 1 && qNum <= paper.totalQuestions && typeof v === 'string' && v.trim()) {
      out[qNum] = v.trim();
    }
  }
  return out;
}
