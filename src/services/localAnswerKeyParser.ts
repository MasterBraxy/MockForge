// ============================================================
// 100% Local Answer Key & Hint/Solutions PDF Parser
// Zero Gemini API calls required — runs 100% in browser
// Supports: (A), (B, C, D), (B),(C),(D), (B)(C)(D), B C D,
// tabular multi-column keys, numeric ranges & BONUS.
// ============================================================

import * as pdfjsLib from 'pdfjs-dist';
import { AnswerKey, AnswerKeyEntry } from '../types';

export interface RawAnswerPdfItem {
  x: number;
  y: number;
  width: number;
  str: string;
}

function startsWithQuestionPrefix(str: string): boolean {
  return /^(?:Q\.?\s*|Ques\.?\s*)?\d{1,3}(?:[.):\s]|$)/i.test(str.trim());
}

function isPureAnswerFragment(str: string): boolean {
  const t = str.trim();
  if (!t) return false;
  return /^(?:[,;/&\s()]*[A-Da-d][,;/&\s()*]*)+$|^[,;/&\s()]*[1-4](?:[,;/&\s()*+]*[1-4])*[,;/&\s()*+]*$|^[,;/&\s()]+$|^(?:BONUS|OR|\(?\s*-?\d+(?:\.\d+)?(?:\s*(?:to|-)\s*-?\d+(?:\.\d+)?)?\s*\)?)$/i.test(t);
}

/**
 * Normalizes multi-correct / single-correct / numeric / range / BONUS answer strings.
 * Handles: "(B, C, D)", "(B), (C), (D)", "(B)(C)(D)", "B C D", "(1, 3)", "(1)(3)", "3", "1.72-1.75", "BONUS".
 */
export function normalizeAnswerToken(rawBody: string): string | null {
  let body = rawBody.trim();
  if (!body) return null;

  // Strip trailing annotations like " *", " (Bonus)", " (or ...)" unless part of OR value
  body = body.replace(/[\s*]+$/, '').trim();

  if (/^\(?\s*BONUS\s*\)?$/i.test(body)) {
    return 'BONUS';
  }

  // Case 1: Pure option-letter combination in ANY notation:
  // "(B, C, D)", "(B), (C), (D)", "(B) (C) (D)", "(B)(C)(D)", "B, C, D", "B C D", "B/C/D", "B;C;D"
  const optionComboRe = /^(?:[,;/&\s()*+]*[A-Da-d][,;/&\s()*+]*)+$/;
  if (optionComboRe.test(body)) {
    const letters = body.toUpperCase().match(/[A-D]/g) || [];
    const deduped = Array.from(new Set(letters));
    if (deduped.length > 0) {
      return deduped.join(',');
    }
  }

  // Case 1b: Numeric-option notation (1/2/3/4) including multi-correct "(1, 3)", "(1)(3)", "1, 3, 4", "1 & 3"
  // Guard against multi-digit integers ("12"), decimals ("1.5"), negatives ("-3"), or ranges ("1-3").
  const digitOptionComboRe = /^(?:[,;/&\s()*+]*[1-4][,;/&\s()*+]*)+$/;
  if (digitOptionComboRe.test(body) && !/\d\d/.test(body) && !/[.-]/.test(body)) {
    const nums = body.match(/[1-4]/g) || [];
    const deduped = Array.from(new Set(nums));
    if (deduped.length > 0) {
      return deduped.join(',');
    }
  }

  // Strip a single wrapping pair of parentheses: "(1.72-1.75)" -> "1.72-1.75", "(2 OR 4)" -> "2 OR 4"
  if (body.startsWith('(') && body.endsWith(')')) {
    const inner = body.slice(1, -1).trim();
    if (!inner.includes('(') && !inner.includes(')')) {
      body = inner;
    }
  }

  // Case 2: Multiple parenthesized numeric/option answers separated by OR (e.g. "(A) OR (B)", "2 OR 4")
  if (/\bOR\b/i.test(body)) {
    const cleanedOr = body
      .toUpperCase()
      .replace(/[()]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (/^[A-D0-9.,\s-]+(?:\s+OR\s+[A-D0-9.,\s-]+)+$/.test(cleanedOr)) {
      return cleanedOr;
    }
  }

  // Case 3: Numerical / integer / decimal / negative / range (e.g. "60", "-4.5", "1.72-1.75", "1.72 to 1.75")
  const normalizedNum = body
    .replace(/\s+to\s+/i, '-')
    .replace(/\s+/g, '')
    .toUpperCase();
  if (/^-?\d+(?:\.\d+)?(?:\s*-\s*-?\d+(?:\.\d+)?)?$/.test(normalizedNum)) {
    return normalizedNum;
  }

  return null;
}

/**
 * Parses isolated row/column text items from a PDF answer key page into AnswerKeyEntry items.
 */
export function parseAnswerKeyItems(
  items: RawAnswerPdfItem[],
  totalQuestions: number
): AnswerKeyEntry[] {
  if (items.length === 0) return [];

  // Group items by vertical Y (within ±8px)
  const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  const rowGroups: Array<{ y: number; items: RawAnswerPdfItem[] }> = [];

  for (const item of sorted) {
    const group = rowGroups.find((g) => Math.abs(g.y - item.y) <= 8);
    if (group) {
      group.items.push(item);
    } else {
      rowGroups.push({ y: item.y, items: [item] });
    }
  }

  // Build cells conservatively: never split "21." from "(B, C, D)" or "21. B" from ", C, D"
  const cells: string[] = [];
  for (const row of rowGroups) {
    row.items.sort((a, b) => a.x - b.x);

    let currentCell = row.items[0].str;
    for (let i = 1; i < row.items.length; i++) {
      const prev = row.items[i - 1];
      const curr = row.items[i];
      const gap = curr.x - (prev.x + prev.width);

      const cellAlreadyComplete =
        /^(?:Q\.?\s*)?\d{1,3}[.):\s]+\S+/i.test(currentCell.trim());
      const startsNewQuestionCol =
        gap > 18 && cellAlreadyComplete && startsWithQuestionPrefix(curr.str);
      // Allow wide gap up to 140px between a bare "21." label and its answer column,
      // and up to 85px between "21. B" and a pure ", C, D" option continuation token.
      const hugeNonAnswerGap =
        gap > 140 ||
        (gap > 85 && (cellAlreadyComplete || !isPureAnswerFragment(curr.str))) ||
        (gap > 48 && cellAlreadyComplete && !isPureAnswerFragment(curr.str));

      if (startsNewQuestionCol || hugeNonAnswerGap) {
        cells.push(currentCell.trim());
        currentCell = curr.str;
      } else {
        currentCell += gap > 2 ? ' ' + curr.str : curr.str;
      }
    }
    if (currentCell.trim()) {
      cells.push(currentCell.trim());
    }
  }

  const maxAllowedQ = Math.max(180, totalQuestions + 20);
  const entryMap = new Map<number, AnswerKeyEntry>();

  for (const cell of cells) {
    const m = cell.match(/^(?:Q\.?\s*|Ques\.?\s*)?(\d{1,3})(?:\s*[.):\-]\s*|\s+)(.+)$/i);
    if (!m) continue;

    const qNum = parseInt(m[1], 10);
    if (isNaN(qNum) || qNum < 1 || qNum > maxAllowedQ) continue;

    const normalized = normalizeAnswerToken(m[2]);
    if (!normalized) continue;

    entryMap.set(qNum, {
      qNum,
      answer: normalized,
      isBonus: normalized === 'BONUS',
    });
  }

  return Array.from(entryMap.values()).sort((a, b) => a.qNum - b.qNum);
}

export async function parseLocalAnswerKeyPdf(
  file: File,
  paperId: string,
  totalQuestions: number
): Promise<AnswerKey> {
  const arrayBuffer = await file.arrayBuffer();
  const pdfDoc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const numPages = pdfDoc.numPages;

  const entriesMap = new Map<number, AnswerKeyEntry>();

  // Scan initial summary key pages (up to 4 pages if a large key spans multiple pages),
  // stopping once we have all questions or reach long solution paragraphs.
  for (let pageNum = 1; pageNum <= Math.min(4, numPages); pageNum++) {
    if (entriesMap.size >= totalQuestions) break;

    const page = await pdfDoc.getPage(pageNum);
    const textContent = await page.getTextContent();
    const viewport = page.getViewport({ scale: 1.0 });

    const items: RawAnswerPdfItem[] = [];
    let totalChars = 0;

    for (const item of textContent.items as any[]) {
      if (!item.str || item.str.trim() === '') continue;
      totalChars += item.str.trim().length;
      const [vx, vy] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
      items.push({
        x: vx,
        y: Math.round(vy),
        width: item.width || 0,
        str: item.str,
      });
    }

    const pageEntries = parseAnswerKeyItems(items, totalQuestions);
    // Avoid pulling stray numbers from verbose Hints & Solutions pages once summary key is loaded
    if (pageNum >= 2 && entriesMap.size >= 10 && totalChars > 2200 && pageEntries.length < 8) {
      break;
    }

    for (const entry of pageEntries) {
      if (!entriesMap.has(entry.qNum)) {
        entriesMap.set(entry.qNum, entry);
      }
    }
  }

  const entries = Array.from(entriesMap.values()).sort((a, b) => a.qNum - b.qNum);
  return { paperId, entries };
}
