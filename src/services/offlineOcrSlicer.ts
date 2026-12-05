// ============================================================
// 100% Offline Column-Strip + Word-BBox OCR Question Detector
// 1. Splits 2-column pages visually using pixel ink density.
// 2. Runs full-res (1.0x) Tesseract OCR once per column on a
//    left-margin strip (avoiding right-side diagrams/equations).
// 3. Reads exact line/word bounding boxes for Q1..Q48 (or 1..48),
//    completely immune to tight <5px gaps between questions.
// 4. Recovery pass scans full column width for any remaining gaps
//    or tail content after the last detected anchor.
// ============================================================

import { createWorker } from 'tesseract.js';
import {
  recoverMissingAnchors,
  type Anchor,
  type ColumnRef,
  type Raster,
} from './labelRecovery';
import { createLabelWorker, maskToCanvas } from './labelOcr';

export interface OcrAnchor {
  qNum: number;
  pageIndex: number;
  colIdx: number;
  topY: number;
  colBounds: [number, number];
}

export interface OcrScanPageInput {
  pageNumber: number;
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  colBounds: Array<[number, number]>;
}

interface OcrWord {
  text: string;
  bbox: { x0: number; y0: number; x1: number; y1: number };
}

interface OcrLine {
  text: string;
  bbox: { x0: number; y0: number; x1: number; y1: number };
  words: OcrWord[];
}

/**
 * Checks if a canvas has dark ink in a rectangular region.
 */
export function regionHasInk(
  canvas: HTMLCanvasElement,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  minDarkRatio = 0.004
): boolean {
  const w = Math.max(1, Math.round(x2 - x1));
  const h = Math.max(1, Math.round(y2 - y1));
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  try {
    const data = ctx.getImageData(Math.round(x1), Math.round(y1), w, h).data;
    let dark = 0;
    let total = 0;
    for (let row = 0; row < h; row += 4) {
      for (let col = 0; col < w; col += 4) {
        const idx = (row * w + col) * 4;
        total++;
        if ((data[idx] + data[idx + 1] + data[idx + 2]) / 3 < 230) {
          dark++;
        }
      }
    }
    return total > 0 && dark / total >= minDarkRatio;
  } catch {
    return false;
  }
}

/**
 * Snaps an approximate Y coordinate to the nearest clean horizontal
 * white gap within [approxY - searchUp, approxY + searchDown].
 */
export function snapToNearestWhiteGap(
  canvas: HTMLCanvasElement,
  colBounds: [number, number],
  approxY: number,
  searchUp = 26,
  searchDown = 10
): number {
  const ctx = canvas.getContext('2d');
  if (!ctx) return approxY;

  const colW = colBounds[1] - colBounds[0];
  // Inset horizontally by ~4.5% (min 14px) so outer page/frame borders do not block white-gap detection
  const inset = Math.max(14, Math.min(48, Math.round(colW * 0.045)));
  const x1 = Math.max(0, colBounds[0] + inset);
  const x2 = Math.min(canvas.width, colBounds[1] - inset);
  const w = x2 - x1;
  if (w <= 10) return approxY;

  const yStart = Math.max(0, Math.round(approxY - searchUp));
  const yEnd = Math.min(canvas.height - 1, Math.round(approxY + searchDown));
  const h = yEnd - yStart + 1;
  if (h <= 2) return approxY;

  try {
    const data = ctx.getImageData(x1, yStart, w, h).data;
    let bestY = approxY;
    let bestDist = Infinity;

    for (let row = 0; row < h; row++) {
      let dark = 0;
      let sampled = 0;
      for (let col = 0; col < w; col += 3) {
        const idx = (row * w + col) * 4;
        sampled++;
        if ((data[idx] + data[idx + 1] + data[idx + 2]) / 3 < 232) {
          dark++;
        }
      }
      if (sampled > 0 && dark / sampled < 0.01) {
        const candidateY = yStart + row;
        const dist = Math.abs(candidateY - approxY);
        if (dist < bestDist) {
          bestDist = dist;
          bestY = candidateY;
        }
      }
    }
    return bestY;
  } catch {
    return approxY;
  }
}

/**
 * Extracts OCR lines (with word bounding boxes) from a canvas region with white padding.
 */
async function recognizeStripLines(
  worker: Awaited<ReturnType<typeof createWorker>>,
  srcCanvas: HTMLCanvasElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  pad = 28
): Promise<OcrLine[]> {
  const c = document.createElement('canvas');
  c.width = sw + pad * 2;
  c.height = sh + pad * 2;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(srcCanvas, sx, sy, sw, sh, pad, pad, sw, sh);

  const ocrRes = await worker.recognize(c, {}, { blocks: true });
  const lines: OcrLine[] = [];
  for (const b of ocrRes.data.blocks || []) {
    for (const p of b.paragraphs || []) {
      for (const l of p.lines || []) {
        lines.push({
          text: l.text || '',
          bbox: l.bbox || { x0: pad, y0: pad, x1: pad, y1: pad },
          words: (l.words || []).map((w) => ({
            text: w.text || '',
            bbox: w.bbox || l.bbox || { x0: pad, y0: pad, x1: pad, y1: pad },
          })),
        });
      }
    }
  }
  return lines;
}

/**
 * Extracts a question number from a line/word in Stage 1 column-strip OCR.
 */
function parseQuestionNumberFromText(
  rawText: string,
  hasSeenExplicitQ: boolean,
  expectedNextQ: number,
  isNearLeftMargin: boolean
): { qNum: number; isExplicitQ: boolean } | null {
  const cleaned = rawText.trim().replace(/^[|>\-•.\s]+/, '');
  if (!cleaned) return null;

  // Normalize common OCR digit misreads after Q: Ql -> Q1, Q3l -> Q31, Q4O -> Q40
  const normQ = cleaned
    .replace(/^Q[lI|](?=\b|\.|\s|$)/i, 'Q1')
    .replace(/^Q\s*([0-9]+)[lI|](?=\b|\.|\s|$)/i, (_, p) => `Q${p}1`)
    .replace(/^Q\s*([0-9]+)[oO](?=\b|\.|\s|$)/i, (_, p) => `Q${p}0`)
    .replace(/^Q\s*[-.]?\s*/i, 'Q');

  // Explicit Q-prefix: Q1, Q33, Q5Throughout, etc.
  const qMatch = normQ.match(/^Q(\d{1,3})(?:\b|[.\)\s]|(?=[A-Za-z]))/i);
  if (qMatch) {
    const qNum = parseInt(qMatch[1], 10);
    if (qNum >= 1 && qNum <= 180) {
      return { qNum, isExplicitQ: true };
    }
  }

  // If 'Q' was misread as 0/O/@/G right at the left margin AND it matches the exact next question
  if (hasSeenExplicitQ && isNearLeftMargin) {
    const misreadQ = cleaned.match(/^[0OG@][.\-\s]*(\d{1,3})(?:\b|[.\)\s])/i);
    if (misreadQ) {
      const qNum = parseInt(misreadQ[1], 10);
      if (qNum === expectedNextQ) {
        return { qNum, isExplicitQ: true };
      }
    }
  }

  // Bare numbered format (1., 2., 3.) only if paper doesn't use Q-prefix
  if (!hasSeenExplicitQ) {
    const numMatch = cleaned.match(/^(\d{1,3})\.(?:\s+|$)/);
    if (numMatch) {
      const qNum = parseInt(numMatch[1], 10);
      if (qNum >= 1 && qNum <= 180) {
        return { qNum, isExplicitQ: false };
      }
    }
  }

  return null;
}

/**
 * 100% offline scanned-PDF & photo question detector:
 * 1. Skips instruction/constants front-matter pages.
 * 2. Runs Tesseract OCR once per column on a left-margin strip (42% width)
 *    with 28px white padding, reading exact line/word Y coordinates.
 * 3. Stage 2 recovery uses labelRecovery + labelOcr (single-word whitelist OCR
 *    on isolated label-shaped ink blobs across columns/pages).
 */
export async function detectScannedAnchorsOffline(
  pages: OcrScanPageInput[],
  isInstructionText: (txt: string) => boolean,
  onProgress: (pct: number, msg: string) => void,
  renderScale = 2.5
): Promise<{ anchors: OcrAnchor[]; frontMatterTexts: string[] }> {
  onProgress(52, 'Initializing offline visual question detector…');
  const offlineWorkerOptions: Parameters<typeof createWorker>[2] = undefined;
  const worker = await createWorker('eng', 1, offlineWorkerOptions);

  let anchors: OcrAnchor[] = [];
  const columns: ColumnRef[] = [];
  const frontMatterTexts: string[] = [];
  const seenQNums = new Set<number>();
  let localLastQ = 0;
  let qOffset = 0;
  let seenExplicitQCount = 0;

  try {
    for (let pIdx = 0; pIdx < pages.length; pIdx++) {
      const page = pages[pIdx];
      const pct = 54 + Math.round((pIdx / Math.max(1, pages.length)) * 22);
      onProgress(pct, `Scanning page ${pIdx + 1} of ${pages.length} locally…`);

      // Check front-matter / instruction / constants page on first 2 pages
      if (pIdx < 2) {
        const previewCanvas = scaleCanvas(page.canvas, 0.65);
        const res = await worker.recognize(previewCanvas);
        const pageText = res.data.text || '';
        if (isInstructionText(pageText)) {
          frontMatterTexts.push(pageText);
          continue;
        }
      }

      const yStart = Math.round(page.height * 0.04);
      const yEnd = Math.round(page.height * 0.935);
      const stripH = yEnd - yStart;
      if (stripH < 40) continue;

      for (let cIdx = 0; cIdx < page.colBounds.length; cIdx++) {
        const [colMinX, colMaxX] = page.colBounds[cIdx];
        columns.push({ pageIndex: pIdx, colIndex: cIdx, x0: colMinX, x1: colMaxX });
        const colW = colMaxX - colMinX;
        if (colW < 40) continue;

        // Skip empty columns quickly
        if (!regionHasInk(page.canvas, colMinX + 6, yStart, colMaxX - 6, yEnd, 0.002)) {
          continue;
        }

        // Scan the left-margin strip (42% of column width, capped at 380px)
        // with 28px white padding so leading 'Q' is never clipped.
        const pad = 28;
        const leftStripW = Math.min(colW, Math.max(200, Math.min(380, Math.round(colW * 0.42))));
        const lines = await recognizeStripLines(
          worker,
          page.canvas,
          colMinX,
          yStart,
          leftStripW,
          stripH,
          pad
        );

        // Sort lines top-to-bottom by bbox.y0
        lines.sort((a, b) => a.bbox.y0 - b.bbox.y0);

        const maxLeftMarginX = Math.round(colW * 0.16);

        for (const line of lines) {
          const hasSeenExplicitQ = seenExplicitQCount >= 2;
          const isLineNearLeft = line.bbox.x0 - pad <= maxLeftMarginX;

          let parsed = parseQuestionNumberFromText(
            line.text,
            hasSeenExplicitQ,
            localLastQ + 1,
            isLineNearLeft
          );
          let matchY = line.bbox.y0;

          // Fallback to first 2 words if line had leading noise
          if (!parsed && line.words.length > 0) {
            for (const w of line.words.slice(0, 2)) {
              const wNearLeft = w.bbox.x0 - pad <= maxLeftMarginX;
              if (!wNearLeft) continue;
              const wp = parseQuestionNumberFromText(
                w.text,
                hasSeenExplicitQ,
                localLastQ + 1,
                true
              );
              if (wp) {
                parsed = wp;
                matchY = w.bbox.y0;
                break;
              }
            }
          }

          if (!parsed) continue;
          const localQ = parsed.qNum;
          if (parsed.isExplicitQ) seenExplicitQCount++;

          if (localQ === 1 && localLastQ >= 8) {
            qOffset += localLastQ;
            localLastQ = 0;
          }

          const globalQ = qOffset + localQ;
          if (!seenQNums.has(globalQ) && localQ > localLastQ && localQ <= localLastQ + 12) {
            seenQNums.add(globalQ);
            localLastQ = localQ;

            const approxY = yStart + Math.max(0, matchY - pad) - 6;
            const snappedY = snapToNearestWhiteGap(page.canvas, [colMinX, colMaxX], approxY, 22, 8);
            anchors.push({
              qNum: globalQ,
              pageIndex: pIdx,
              colIdx: cIdx,
              topY: Math.max(yStart, snappedY),
              colBounds: [colMinX, colMaxX],
            });
          }
        }
      }
    }

    // ================================================================
    // Stage 2: Label-geometry recovery pass (labelRecovery + labelOcr)
    // ================================================================
    const stage1Anchors: Anchor[] = anchors.map((a) => ({
      qNum: a.qNum,
      pageIndex: a.pageIndex,
      colIndex: a.colIdx,
      topY: a.topY,
    }));

    const rasterCache = new Map<number, Raster>();
    const getRaster = (col: ColumnRef): Raster => {
      let cached = rasterCache.get(col.pageIndex);
      if (!cached) {
        const c = pages[col.pageIndex].canvas;
        const img = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
        cached = { data: img.data, width: img.width, height: img.height };
        rasterCache.set(col.pageIndex, cached);
      }
      return cached;
    };

    const labelWorker = await createLabelWorker(offlineWorkerOptions);
    try {
      const recovered = await recoverMissingAnchors(
        stage1Anchors,
        {
          columns,
          getRaster,
          readLabel: async (mask) => (await labelWorker.recognize(maskToCanvas(mask))).data.text,
          log: (m) => console.debug('[labelRecovery]', m),
        },
        renderScale
      );

      for (const r of recovered) {
        if (r.inferred) {
          console.warn(`[labelRecovery] Inferred Q${r.qNum} on page ${r.pageIndex + 1} col ${r.colIndex + 1} — please check`);
        }
      }

      const mappedRecovered: OcrAnchor[] = recovered.map((r) => ({
        qNum: r.qNum,
        pageIndex: r.pageIndex,
        colIdx: r.colIndex,
        topY: r.topY,
        colBounds: pages[r.pageIndex].colBounds[r.colIndex] ?? [0, pages[r.pageIndex].width],
      }));

      anchors = [...anchors, ...mappedRecovered].sort((a, b) => a.qNum - b.qNum);
    } finally {
      await labelWorker.terminate();
    }
  } finally {
    await worker.terminate();
  }

  return { anchors, frontMatterTexts };
}

function scaleCanvas(src: HTMLCanvasElement, scale: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(10, Math.round(src.width * scale));
  c.height = Math.max(10, Math.round(src.height * scale));
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c;
}
