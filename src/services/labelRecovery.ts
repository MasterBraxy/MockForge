/**
 * Recovers question anchors that the primary OCR pass missed.
 * No page layout analysis: finds label-shaped ink where known "Qn" labels sit,
 * then OCRs only that small box.
 */

export type LabelStyleMode = 'EXPLICIT_Q' | 'DOT' | 'BOTH';

export interface Anchor { qNum: number; pageIndex: number; colIndex: number; topY: number; }
export interface ColumnRef { pageIndex: number; colIndex: number; x0: number; x1: number; }
export interface Raster { data: Uint8ClampedArray; width: number; height: number; }
export interface Box { x: number; y: number; w: number; h: number; }
/** 1 = ink, 0 = background. */
export interface Mask { bits: Uint8Array; width: number; height: number; }
export interface LabelGeometry { dxMin: number; dxMax: number; wMin: number; wMax: number; h: number; }
export interface Candidate { column: ColumnRef; box: Box; mask: Mask; }
export interface RecoveredAnchor extends Anchor {
  /** true = number deduced from reading order, not read by OCR. Show it for user review. */
  inferred: boolean;
}
export interface RecoveryDeps {
  /** Columns of every non-front-matter page, in reading order. */
  columns: ColumnRef[];
  getRaster(column: ColumnRef): Raster;
  /** OCR one isolated label; returns the raw string. */
  readLabel(mask: Mask): Promise<string>;
  log?: (msg: string) => void;
}

/** Pixels darker than this are ink. Light grey watermarks fall above it. */
const INK_LUMA = 140;
/** Same page margins as the primary detector. */
const TOP_FRAC = 0.04;
const BOTTOM_FRAC = 0.935;

/** Binarises a region and erases long straight rules (table borders, dividers). */
export function inkMask(r: Raster, region: Box, maxRun: number): Mask {
  const x0 = Math.max(0, Math.floor(region.x));
  const y0 = Math.max(0, Math.floor(region.y));
  const width = Math.max(0, Math.min(r.width, Math.ceil(region.x + region.w)) - x0);
  const height = Math.max(0, Math.min(r.height, Math.ceil(region.y + region.h)) - y0);
  const raw = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = ((y + y0) * r.width + (x + x0)) * 4;
      const luma = 0.299 * r.data[i] + 0.587 * r.data[i + 1] + 0.114 * r.data[i + 2];
      raw[y * width + x] = r.data[i + 3] > 0 && luma < INK_LUMA ? 1 : 0;
    }
  }
  const bits = raw.slice();
  const erase = (outer: number, inner: number, index: (o: number, n: number) => number) => {
    for (let o = 0; o < outer; o++) {
      let start = -1;
      for (let n = 0; n <= inner; n++) {
        const on = n < inner && raw[index(o, n)] === 1;
        if (on && start < 0) start = n;
        if (!on && start >= 0) {
          if (n - start > maxRun) for (let k = start; k < n; k++) bits[index(o, k)] = 0;
          start = -1;
        }
      }
    }
  };
  erase(height, width, (y, x) => y * width + x);
  erase(width, height, (x, y) => y * width + x);
  return { bits, width, height };
}

/** Vertical runs of inked rows, bridging gaps of up to 2px. */
function rowBands(m: Mask): Array<[number, number]> {
  const bands: Array<[number, number]> = [];
  for (let y = 0; y < m.height; y++) {
    let count = 0;
    for (let x = 0; x < m.width; x++) count += m.bits[y * m.width + x];
    if (count === 0) continue;
    const last = bands[bands.length - 1];
    if (last && y - last[1] <= 3) last[1] = y + 1;
    else bands.push([y, y + 1]);
  }
  return bands;
}

/** First "word" in rows [top, bottom): starts at the leftmost ink, ends at the first wide gap. */
function firstWord(m: Mask, top: number, bottom: number, maxGap: number): Box | null {
  let left = -1, right = -1;
  for (let x = 0; x < m.width; x++) {
    let on = false;
    for (let y = top; y < bottom && !on; y++) on = m.bits[y * m.width + x] === 1;
    if (on) { if (left < 0) left = x; right = x; }
    else if (left >= 0 && x - right > maxGap) break;
  }
  if (left < 0) return null;
  let y0 = bottom, y1 = top;
  for (let y = top; y < bottom; y++) {
    for (let x = left; x <= right; x++) {
      if (m.bits[y * m.width + x]) { y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); break; }
    }
  }
  return { x: left, y: y0, w: right - left + 1, h: y1 - y0 };
}

function crop(m: Mask, b: Box): Mask {
  const bits = new Uint8Array(b.w * b.h);
  for (let y = 0; y < b.h; y++) {
    bits.set(m.bits.subarray((b.y + y) * m.width + b.x, (b.y + y) * m.width + b.x + b.w), y * b.w);
  }
  return { bits, width: b.w, height: b.h };
}

const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];

/**
 * Measures where labels sit, from anchors already found. One geometry per colIndex.
 * `scale` is RENDER_SCALE.
 */
export function measureLabels(
  anchors: Anchor[], deps: Pick<RecoveryDeps, 'columns' | 'getRaster'>, scale: number,
): Map<number, LabelGeometry> {
  const samples = new Map<number, Array<{ dx: number; w: number; h: number }>>();
  for (const a of anchors) {
    const col = deps.columns.find(c => c.pageIndex === a.pageIndex && c.colIndex === a.colIndex);
    if (!col) continue;
    const region: Box = { x: col.x0, y: Math.max(0, a.topY - 2 * scale), w: (col.x1 - col.x0) * 0.55, h: 24 * scale };
    const mask = inkMask(deps.getRaster(col), region, 24 * scale);    for (const [top, bottom] of rowBands(mask)) {
      if (bottom - top < 5 * scale) continue;
      const word = firstWord(mask, top, bottom, Math.ceil((bottom - top) * 0.4));
      // A "Qn" or "n." label is compact, neither a thin vertical border nor a full phrase.
      if (!word || word.w < word.h * 0.45 || word.w > word.h * 4.5) continue;
      const list = samples.get(a.colIndex) ?? [];
      list.push({ dx: Math.floor(region.x) + word.x - col.x0, w: word.w, h: word.h });
      samples.set(a.colIndex, list);
      break;
    }
  }
  const out = new Map<number, LabelGeometry>();
  for (const [colIndex, list] of samples) {
    const h = median(list.map(s => s.h));
    const mdx = median(list.map(s => s.dx));
    // Drop bad samples (e.g. a stray figure label picked up as the first word).
    const good = list.filter(s => Math.abs(s.dx - mdx) <= 1.5 * h && Math.abs(s.h - h) <= 0.35 * h);
    if (good.length === 0) continue;
    out.set(colIndex, {
      dxMin: Math.min(...good.map(s => s.dx)), dxMax: Math.max(...good.map(s => s.dx)),
      wMin: Math.min(...good.map(s => s.w)), wMax: Math.max(...good.map(s => s.w)), h,
    });
  }
  return out;
}

/** Label-shaped ink blobs in one column between yFrom and yTo. */
export function findCandidates(
  column: ColumnRef, raster: Raster, g: LabelGeometry, yFrom: number, yTo: number,
): Candidate[] {
  if (yTo - yFrom < g.h) return [];
  const tol = Math.ceil(g.h * 0.7);
  const left = Math.max(column.x0, column.x0 + g.dxMin - tol);
  const right = Math.min(column.x1, column.x0 + g.dxMax + g.wMax * 2 + tol);
  const region: Box = { x: left, y: yFrom, w: right - left, h: yTo - yFrom };
  // Use a larger maxRun to erase matching-list table rules (which can span the whole column).
  const mask = inkMask(raster, region, Math.ceil(g.h * 5));
  // Rows are grouped using only the strip where a label can START, so indented text is ignored.
  const startW = Math.min(mask.width, Math.ceil(g.dxMax - g.dxMin + 2 * tol));
  const startStrip = crop(mask, { x: 0, y: 0, w: startW, h: mask.height });
  const out: Candidate[] = [];
  for (const [top, bottom] of rowBands(startStrip)) {
    const height = bottom - top;
    if (height < g.h * 0.65 || height > g.h * 1.6) continue;
    const word = firstWord(mask, top, bottom, Math.ceil(g.h * 0.5));
    if (!word || word.x >= startW) continue;
    if (word.w < g.wMin * 0.6 || word.w > g.wMax * 2) continue;
    out.push({
      column,
      box: { x: Math.floor(region.x) + word.x, y: Math.floor(region.y) + word.y, w: word.w, h: word.h },
      mask: crop(mask, word),
    });
  }
  return out;
}

/** Parses a question label in EXPLICIT_Q ("Q31"), DOT ("36."), or BOTH mode. Parenthesized option tokens "(3)" are rejected. */
export function parseLabel(raw: string, style: LabelStyleMode = 'EXPLICIT_Q'): number | null {
  const clean = raw.replace(/\s+/g, '').toUpperCase();
  if (!clean || /[()]/.test(clean)) return null;

  if (style === 'EXPLICIT_Q' || style === 'BOTH') {
    const m = (style === 'BOTH' ? /^Q(\d{1,3})\D?$/ : /^[Q0O](\d{1,3})\D?$/).exec(clean);
    if (m) {
      const n = Number(m[1]);
      return n >= 1 && n <= 200 ? n : null;
    }
  }

  if (style === 'DOT' || style === 'BOTH') {
    const dm = /^(\d{1,3})\.$/.exec(clean);
    if (dm) {
      const n = Number(dm[1]);
      return n >= 1 && n <= 200 ? n : null;
    }
  }

  return null;
}

/**
 * Returns ONLY the newly recovered anchors.
 * Handles gaps that cross columns or pages, and optional trailing questions up to `expectedMaxQ`.
 */
export async function recoverMissingAnchors(
  anchors: Anchor[],
  deps: RecoveryDeps,
  scale: number,
  labelStyle: LabelStyleMode = 'EXPLICIT_Q',
  expectedMaxQ?: number,
): Promise<RecoveredAnchor[]> {
  const log = deps.log ?? (() => {});
  const cols = deps.columns;
  const colPos = (a: Anchor) => cols.findIndex(c => c.pageIndex === a.pageIndex && c.colIndex === a.colIndex);
  const sorted = [...anchors].sort((a, b) => a.qNum - b.qNum);
  const geometry = measureLabels(sorted, deps, scale);
  const recovered: RecoveredAnchor[] = [];

  const scanGap = async (
    prev: Anchor,
    next: Anchor | null,
    missing: number[],
    from: number,
    to: number
  ) => {
    const candidates: Candidate[] = [];
    for (let c = from; c <= to; c++) {
      const col = cols[c];
      const g = geometry.get(col.colIndex);
      if (!g) { log(`no label geometry for column ${col.colIndex}`); continue; }
      const raster = deps.getRaster(col);
      const yFrom = c === from ? prev.topY + Math.round(g.h * 0.5) : raster.height * TOP_FRAC;
      const yTo = next && c === to ? next.topY - 2 : raster.height * BOTTOM_FRAC;
      candidates.push(...findCandidates(col, raster, g, yFrom, yTo));
    }

    const reads: Array<{ c: Candidate; raw: string; n: number | null }> = [];
    for (const c of candidates) {
      const raw = (await deps.readLabel(c.mask)).trim();
      reads.push({ c, raw, n: parseLabel(raw, labelStyle) });
      log(`gap ${prev.qNum}-${next?.qNum ?? expectedMaxQ} page ${c.column.pageIndex} col ${c.column.colIndex} ` +
          `y ${c.box.y} ${c.box.w}x${c.box.h} read ${JSON.stringify(raw)}`);
    }

    const toAnchor = (c: Candidate, qNum: number, inferred: boolean): RecoveredAnchor => ({
      qNum, inferred, pageIndex: c.column.pageIndex, colIndex: c.column.colIndex,
      topY: Math.max(0, Math.floor(c.box.y - c.box.h * 0.35)),
    });

    // Exact reads, which must also be in increasing reading order.
    const found = new Map<number, number>(); // qNum -> index into reads
    let lastIdx = -1;
    for (const q of missing) {
      const idx = reads.findIndex((r, k) => k > lastIdx && r.n === q);
      if (idx >= 0) { found.set(q, idx); lastIdx = idx; }
    }
    for (const [q, idx] of found) recovered.push(toAnchor(reads[idx].c, q, false));

    // Accept a bare number (e.g. if OCR dropped Q or trailing dot) only when exact expected integer sits in reading order.
    for (const q of missing) {
      if (found.has(q)) continue;
      const idx = reads.findIndex((r, k) =>
        r.raw.replace(/\.$/, '') === String(q) &&
        [...found].every(([other, at]) => (other < q ? at < k : at > k)));
      if (idx >= 0) {
        found.set(q, idx);
        recovered.push(toAnchor(reads[idx].c, q, true));
      }
    }

    // Sequence fallback: only if label-like candidates match the missing count exactly.
    const qLike = reads.map((r, k) => ({ r, k })).filter(({ r }) =>
      labelStyle === 'DOT' ? /^\d{1,3}\.?$/.test(r.raw) : /^[Q0O]/i.test(r.raw)
    );
    if (found.size < missing.length && qLike.length === missing.length) {
      const consistent = missing.every((q, j) => {
        const at = found.get(q);
        return at === undefined || at === qLike[j].k;
      });
      if (consistent) {
        missing.forEach((q, j) => { if (!found.has(q)) recovered.push(toAnchor(qLike[j].r.c, q, true)); });
      }
    }
  };

  for (let i = 0; i + 1 < sorted.length; i++) {
    const prev = sorted[i], next = sorted[i + 1];
    const missing: number[] = [];
    for (let q = prev.qNum + 1; q < next.qNum; q++) missing.push(q);
    if (missing.length === 0) continue;

    const from = colPos(prev), to = colPos(next);
    if (from < 0 || to < 0 || to < from) { log(`gap ${prev.qNum}-${next.qNum}: anchors not in reading order`); continue; }
    await scanGap(prev, next, missing, from, to);
  }

  if (expectedMaxQ && sorted.length > 0) {
    const last = sorted[sorted.length - 1];
    if (last.qNum < expectedMaxQ) {
      const missing: number[] = [];
      for (let q = last.qNum + 1; q <= Math.min(expectedMaxQ, last.qNum + 10); q++) missing.push(q);
      const from = colPos(last);
      if (from >= 0 && missing.length > 0) {
        await scanGap(last, null, missing, from, cols.length - 1);
      }
    }
  }
  return recovered.sort((a, b) => a.qNum - b.qNum);
}
