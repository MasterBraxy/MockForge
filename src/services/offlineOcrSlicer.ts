// ============================================================
// 100% Offline Visual Block + Tiny-Patch OCR Question Detector
// 1. Splits 2-column pages visually using pixel ink density.
// 2. Segments each column into visual ink blocks separated by white gaps.
// 3. Runs full-res (1.0x) Tesseract OCR on narrow left-margin patches
//    of left-aligned blocks to read Q1, Q2, 1., 2., etc. accurately.
// 4. Recovery pass scans left-margin strips with word-level matching
//    to catch any questions merged into a previous block or at the tail.
// ============================================================

import { createWorker } from 'tesseract.js';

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

interface VisualBlock {
  y1: number;
  y2: number;
  leftInkX: number;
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

  const x1 = Math.max(0, colBounds[0] + 6);
  const x2 = Math.min(canvas.width, colBounds[1] - 6);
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
      if (sampled > 0 && dark / sampled < 0.005) {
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
 * Visually segments a column into horizontal ink blocks separated by
 * clean white gaps (>= minGapPx), and records the leftmost ink X of each block's top.
 */
function findVisualTextBlocks(
  canvas: HTMLCanvasElement,
  colBounds: [number, number],
  minGapPx = 5
): VisualBlock[] {
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];

  const x1 = Math.max(0, colBounds[0] + 6);
  const x2 = Math.min(canvas.width, colBounds[1] - 6);
  const w = x2 - x1;
  const yStart = Math.round(canvas.height * 0.04);
  const yEnd = Math.round(canvas.height * 0.935);
  const h = yEnd - yStart;
  if (w <= 20 || h <= 20) return [];

  const data = ctx.getImageData(x1, yStart, w, h).data;
  const rowHasInk: boolean[] = new Array(h).fill(false);

  for (let row = 0; row < h; row++) {
    let dark = 0;
    for (let col = 0; col < w; col += 3) {
      const idx = (row * w + col) * 4;
      // Use < 185 so faint gray background watermarks (e.g. PW logo) never bridge adjacent questions
      if ((data[idx] + data[idx + 1] + data[idx + 2]) / 3 < 185) {
        dark++;
        if (dark >= 3) {
          rowHasInk[row] = true;
          break;
        }
      }
    }
  }

  // Group into raw ink spans, bridging gaps < minGapPx
  const blocks: VisualBlock[] = [];
  let inBlock = false;
  let blockStart = 0;
  let whiteRun = 0;
  let lastInkRow = 0;

  for (let row = 0; row < h; row++) {
    if (rowHasInk[row]) {
      if (!inBlock) {
        inBlock = true;
        blockStart = row;
      }
      lastInkRow = row;
      whiteRun = 0;
    } else if (inBlock) {
      whiteRun++;
      if (whiteRun >= minGapPx) {
        pushBlockIfValid(blocks, data, w, x1, yStart, blockStart, lastInkRow);
        inBlock = false;
      }
    }
  }
  if (inBlock) {
    pushBlockIfValid(blocks, data, w, x1, yStart, blockStart, lastInkRow);
  }

  return blocks;
}

function pushBlockIfValid(
  blocks: VisualBlock[],
  data: Uint8ClampedArray,
  w: number,
  x1: number,
  yStart: number,
  rowStart: number,
  rowEnd: number
) {
  if (rowEnd - rowStart < 12) return; // ignore tiny noise specks

  // Find leftmost ink pixel in the top 45px of this block
  const topH = Math.min(rowEnd, rowStart + 45);
  let leftCol = w;
  for (let row = rowStart; row <= topH; row++) {
    for (let col = 0; col < leftCol; col += 2) {
      const idx = (row * w + col) * 4;
      if ((data[idx] + data[idx + 1] + data[idx + 2]) / 3 < 220) {
        if (col < leftCol) leftCol = col;
        break;
      }
    }
  }

  blocks.push({
    y1: yStart + rowStart,
    y2: yStart + rowEnd,
    leftInkX: x1 + (leftCol < w ? leftCol : 0),
  });
}

/**
 * Extracts OCR lines (with word bounding boxes) from a canvas with white padding.
 */
async function recognizeStripLines(
  worker: Awaited<ReturnType<typeof createWorker>>,
  srcCanvas: HTMLCanvasElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  pad = 24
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
 * Checks whether a token or line prefix matches a specific target question number `targetQ`,
 * tolerating common OCR misreads (Q->0/O/@, 1->l/I/|, 5->S, 0->O).
 */
function matchesTargetQuestion(rawToken: string, targetQ: number, allowBareNumber: boolean): boolean {
  const cleaned = rawToken.trim().replace(/^[|>\-•.\s]+/, '');
  if (!cleaned) return false;

  const qStr = String(targetQ);
  const normalizeDigits = (s: string) =>
    s
      .replace(/[lI|]/g, '1')
      .replace(/[oO]/g, '0')
      .replace(/S/g, '5');

  // Check explicit Q-prefix (Q5, Q.5, Q-5, Q 5, 05, O5, @5)
  const qPrefixMatch = cleaned.match(/^[QO0G@][.\-\s]*([0-9lI|oOS]{1,3})(?:\b|[.\)\s]|$)/i);
  if (qPrefixMatch) {
    const parsed = parseInt(normalizeDigits(qPrefixMatch[1]), 10);
    if (parsed === targetQ) return true;
  }

  // Check bare numbered format (5., 31.)
  if (allowBareNumber) {
    const bareMatch = cleaned.match(/^([0-9lI|]{1,3})\.(?:\s|$)/);
    if (bareMatch) {
      const parsed = parseInt(normalizeDigits(bareMatch[1]), 10);
      if (parsed === targetQ) return true;
    }
  }

  // Exact fallback when Q and number are fused with following word (e.g. "Q5Throughout")
  const fusedRe = new RegExp(`^Q\\s*${qStr}(?=[A-Za-z]|$)`, 'i');
  return fusedRe.test(cleaned);
}

/**
 * Searches OCR lines & their leading words for `targetQ` near the left margin.
 * Returns the page-space Y coordinate if found, else null.
 */
function findQuestionYInLines(
  lines: OcrLine[],
  targetQ: number,
  stripY1: number,
  pad: number,
  maxWordXInStrip: number,
  allowBareNumber: boolean
): number | null {
  for (const line of lines) {
    const rawL = line.text.trim();
    if (rawL && matchesTargetQuestion(rawL, targetQ, allowBareNumber)) {
      const offsetInStrip = Math.max(0, line.bbox.y0 - pad);
      return stripY1 + offsetInStrip - 6;
    }

    // Also inspect the first 2 words near the left margin in case a stray speck precedes Qn
    const leadingWords = line.words.slice(0, 2);
    for (const w of leadingWords) {
      if (w.bbox.x0 - pad > maxWordXInStrip) continue;
      if (matchesTargetQuestion(w.text, targetQ, allowBareNumber)) {
        const offsetInStrip = Math.max(0, w.bbox.y0 - pad);
        return stripY1 + offsetInStrip - 6;
      }
    }
  }
  return null;
}

/**
 * 100% offline scanned-PDF & photo question detector:
 * 1. Skips instruction/constants front-matter pages.
 * 2. Visually segments each column into ink blocks.
 * 3. Reads ONLY tiny full-resolution (1.0x) narrow left-margin patches of left-aligned blocks
 *    with Tesseract so Q1, Q2, 1., 2. are recognized with high accuracy.
 * 4. Recovery pass scans left-margin strips (and full column fallback) with word-level
 *    matching to recover any questions merged into previous blocks.
 */
export async function detectScannedAnchorsOffline(
  pages: OcrScanPageInput[],
  isInstructionText: (txt: string) => boolean,
  onProgress: (pct: number, msg: string) => void
): Promise<{ anchors: OcrAnchor[]; frontMatterTexts: string[] }> {
  onProgress(52, 'Initializing offline visual question detector…');
  const worker = await createWorker('eng');

  const anchors: OcrAnchor[] = [];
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

      for (let cIdx = 0; cIdx < page.colBounds.length; cIdx++) {
        const [colMinX, colMaxX] = page.colBounds[cIdx];
        const blocks = findVisualTextBlocks(page.canvas, [colMinX, colMaxX], 5);
        if (blocks.length === 0) continue;

        // Column's leftmost text margin (5th percentile of block leftInkX)
        const sortedLefts = blocks.map((b) => b.leftInkX).sort((a, b) => a - b);
        const colLeftX = sortedLefts[Math.floor(sortedLefts.length * 0.05)] ?? colMinX;
        const maxLeftX = colLeftX + Math.round((colMaxX - colMinX) * 0.16);

        for (const block of blocks) {
          if (block.leftInkX > maxLeftX) continue;

          // Crop a narrow full-resolution (1.0x) left-margin patch at the top of this block.
          // Keeping width <= 220px avoids wide math fractions/diagrams on the right
          // while 24px white padding prevents Tesseract from dropping the leading 'Q'.
          const pad = 24;
          const srcX = Math.max(colMinX, block.leftInkX - 14);
          const srcY = Math.max(0, block.y1 - 8);
          const srcW = Math.min(220, Math.max(30, colMaxX - srcX));
          const srcH = Math.min(84, block.y2 - srcY + 12);
          if (srcW < 30 || srcH < 18) continue;

          const patchCanvas = document.createElement('canvas');
          patchCanvas.width = srcW + pad * 2;
          patchCanvas.height = srcH + pad * 2;
          const pCtx = patchCanvas.getContext('2d')!;
          pCtx.fillStyle = '#ffffff';
          pCtx.fillRect(0, 0, patchCanvas.width, patchCanvas.height);
          pCtx.drawImage(page.canvas, srcX, srcY, srcW, srcH, pad, pad, srcW, srcH);

          const ocrRes = await worker.recognize(patchCanvas);
          const rawText = (ocrRes.data.text || '').trim();
          if (!rawText) continue;

          // Check first 4 non-empty lines in case of a stray top speck or section header
          const candidateLines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 4);
          let matchedQ: number | null = null;
          const hasSeenExplicitQ = seenExplicitQCount >= 2;

          for (const rawLine of candidateLines) {
            // Normalize Ql->Q1, strip leading stray punctuation, never turn (B)/(8) into Q8
            const cleaned = rawLine.replace(/^[|>\-•.\s]+/, '');
            const normalized = cleaned.replace(/^Q[lI|]\b/i, 'Q1').replace(/^Q\s*[-.]?\s*/i, 'Q');
            const qMatch = normalized.match(/^Q(\d{1,3})\b/i);
            if (qMatch) {
              matchedQ = parseInt(qMatch[1], 10);
              seenExplicitQCount++;
              break;
            }
            if (!hasSeenExplicitQ) {
              const numMatch = cleaned.match(/^(\d{1,3})\.(?:\s+|$)/);
              if (numMatch) {
                matchedQ = parseInt(numMatch[1], 10);
                break;
              }
            }
          }

          if (matchedQ === null || isNaN(matchedQ) || matchedQ < 1 || matchedQ > 180) continue;
          const localQ = matchedQ;

          if (localQ === 1 && localLastQ >= 8) {
            qOffset += localLastQ;
            localLastQ = 0;
          }

          const globalQ = qOffset + localQ;
          if (!seenQNums.has(globalQ) && localQ > localLastQ && localQ <= localLastQ + 12) {
            seenQNums.add(globalQ);
            localLastQ = localQ;

            const snappedY = snapToNearestWhiteGap(page.canvas, [colMinX, colMaxX], block.y1 - 4);
            anchors.push({
              qNum: globalQ,
              pageIndex: pIdx,
              colIdx: cIdx,
              topY: Math.max(Math.round(page.height * 0.04), snappedY),
              colBounds: [colMinX, colMaxX],
            });
          }
        }
      }
    }

    // ================================================================
    // Missing-question recovery pass
    // Handles cases where Qn and Qn+1 share a merged visual block.
    // Scans a left-margin strip first (avoids right-side diagrams/tables),
    // with full-column fallback, using word-level bbox matching.
    // ================================================================
    const recovered: OcrAnchor[] = [];
    const allowBareNumber = seenExplicitQCount < 2;

    for (let i = 0; i < anchors.length - 1; i++) {
      const prev = anchors[i];
      const next = anchors[i + 1];
      if (next.qNum - prev.qNum < 2 || next.qNum - prev.qNum > 4) continue;

      const page = pages[prev.pageIndex];
      const pad = 28;
      const colW = prev.colBounds[1] - prev.colBounds[0];
      const stripY1 = prev.topY + 20;
      const stripY2 =
        prev.pageIndex === next.pageIndex && prev.colIdx === next.colIdx
          ? next.topY - 8
          : Math.round(page.height * 0.935);
      const stripH = stripY2 - stripY1;
      if (colW < 30 || stripH < 24) continue;

      // 1. Scan left-margin strip (42% of column width, capped at 360px) so diagrams don't corrupt OCR
      const leftStripW = Math.min(colW, Math.max(180, Math.min(360, Math.round(colW * 0.42))));
      const leftLines = await recognizeStripLines(
        worker,
        page.canvas,
        prev.colBounds[0],
        stripY1,
        leftStripW,
        stripH,
        pad
      );

      let fullLines: OcrLine[] | null = null;
      let prevRecoveredY = prev.topY;

      for (let missingQ = prev.qNum + 1; missingQ < next.qNum; missingQ++) {
        let foundLineY = findQuestionYInLines(
          leftLines,
          missingQ,
          stripY1,
          pad,
          Math.round(colW * 0.25),
          allowBareNumber
        );

        // 2. Fallback to full column width if left-margin strip missed it
        if (foundLineY === null && leftStripW < colW) {
          if (fullLines === null) {
            fullLines = await recognizeStripLines(
              worker,
              page.canvas,
              prev.colBounds[0],
              stripY1,
              colW,
              stripH,
              pad
            );
          }
          foundLineY = findQuestionYInLines(
            fullLines,
            missingQ,
            stripY1,
            pad,
            Math.round(colW * 0.25),
            allowBareNumber
          );
        }

        if (foundLineY !== null && foundLineY > prevRecoveredY && foundLineY < stripY2 + 40) {
          const clampedY = Math.max(prevRecoveredY + 10, Math.min(foundLineY, page.height - 40));
          const snappedY = snapToNearestWhiteGap(page.canvas, prev.colBounds, clampedY, 22, 8);
          const finalY = Math.max(Math.round(page.height * 0.04), snappedY);

          const isValid =
            finalY > prevRecoveredY &&
            (prev.pageIndex !== next.pageIndex || prev.colIdx !== next.colIdx || finalY < next.topY);

          if (isValid) {
            prevRecoveredY = finalY;
            recovered.push({
              qNum: missingQ,
              pageIndex: prev.pageIndex,
              colIdx: prev.colIdx,
              topY: finalY,
              colBounds: prev.colBounds,
            });
          }
        }
      }
    }

    if (recovered.length > 0) {
      anchors.push(...recovered);
      anchors.sort((a, b) => a.qNum - b.qNum);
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
