// ============================================================
// 100% Local Answer Key & Hint/Solutions PDF Parser
// Zero Gemini API calls required — runs 100% in browser
// ============================================================

import * as pdfjsLib from 'pdfjs-dist';
import { AnswerKey, AnswerKeyEntry } from '../types';

export async function parseLocalAnswerKeyPdf(
  file: File,
  paperId: string,
  totalQuestions: number
): Promise<AnswerKey> {
  const arrayBuffer = await file.arrayBuffer();
  const pdfDoc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const numPages = pdfDoc.numPages;

  const entriesMap = new Map<number, AnswerKeyEntry>();

  // Coaching Answer Keys have the full tabular summary on Page 1.
  // Only scan Page 2 if Page 1 yields fewer than 10 answers (to avoid Hints & Solutions interference).
  for (let pageNum = 1; pageNum <= Math.min(2, numPages); pageNum++) {
    if (pageNum === 2 && entriesMap.size >= 10) break;

    const page = await pdfDoc.getPage(pageNum);
    const textContent = await page.getTextContent();
    const viewport = page.getViewport({ scale: 1.0 });

    const items: Array<{ x: number; y: number; width: number; str: string }> = [];

    for (const item of textContent.items as any[]) {
      if (!item.str || item.str.trim() === '') continue;
      const [vx, vy] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
      items.push({
        x: vx,
        y: Math.round(vy),
        width: item.width || 0,
        str: item.str,
      });
    }

    // Group items by vertical Y (within ±8px)
    items.sort((a, b) => a.y - b.y || a.x - b.x);
    const rowGroups: Array<{ y: number; items: typeof items }> = [];

    for (const item of items) {
      let group = rowGroups.find((g) => Math.abs(g.y - item.y) <= 8);
      if (!group) {
        group = { y: item.y, items: [] };
        rowGroups.push(group);
      }
      group.items.push(item);
    }

    // Split each row into isolated column cells whenever horizontal gap > 40px
    const cells: string[] = [];
    for (const row of rowGroups) {
      row.items.sort((a, b) => a.x - b.x);

      let currentCell = row.items[0].str;
      for (let i = 1; i < row.items.length; i++) {
        const prev = row.items[i - 1];
        const curr = row.items[i];
        const gap = curr.x - (prev.x + prev.width);

        if (gap > 40) {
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

    // Parse each isolated cell (handles both letters and numbers: "1. (D)", "5. (A, B, C)", "8. (160)", "27. (0)")
    for (const cell of cells) {
      const mParen = cell.match(/^(?:Q\.?\s*)?(\d{1,3})\.?\s*\(([^)]+)\)/i);
      if (mParen) {
        const qNum = parseInt(mParen[1], 10);
        const rawAns = mParen[2].trim().toUpperCase().replace(/\s+/g, '');
        if (!isNaN(qNum) && qNum >= 1 && qNum <= totalQuestions + 20 && rawAns) {
          entriesMap.set(qNum, {
            qNum,
            answer: rawAns === 'BONUS' ? 'BONUS' : rawAns,
            isBonus: rawAns === 'BONUS',
          });
        }
        continue;
      }

      // Fallback for bare format without parentheses: "1. D", "8. 160"
      const mBare = cell.match(/^(?:Q\.?\s*)?(\d{1,3})[.):\s]+([A-Da-d](?:\s*,\s*[A-Da-d])*|BONUS|[\d.+\-]+(?:\s*(?:to|-)\s*[\d.+\-]+)?)$/i);
      if (mBare) {
        const qNum = parseInt(mBare[1], 10);
        const rawAns = mBare[2].trim().toUpperCase().replace(/\s+/g, '');
        if (!isNaN(qNum) && qNum >= 1 && qNum <= totalQuestions + 20 && !entriesMap.has(qNum)) {
          entriesMap.set(qNum, {
            qNum,
            answer: rawAns === 'BONUS' ? 'BONUS' : rawAns,
            isBonus: rawAns === 'BONUS',
          });
        }
      }
    }
  }

  const entries = Array.from(entriesMap.values()).sort((a, b) => a.qNum - b.qNum);
  return { paperId, entries };
}
