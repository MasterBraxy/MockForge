// ============================================================
// Pure PDF Layout & Question Anchor Sequence Algorithms
// Zero DOM / Canvas / Worker dependencies (unit-testable)
// ============================================================

export interface TextItemBox {
  x: number;
  baselineY: number;
  str: string;
  width: number;
  height: number;
}

export type AnchorStyle = 'EXPLICIT_Q' | 'DOT' | 'PAREN_BOTH' | 'PAREN_RIGHT';

export interface AnchorCandidate {
  localQ: number;
  pageIndex: number;
  colIdx: number;
  topY: number;
  baselineY: number;
  x: number;
  xOffsetFromMargin: number;
  style: AnchorStyle;
}

export interface SelectedAnchor extends AnchorCandidate {
  qNum: number;
}

/**
 * Matches a candidate question number at the start of a line or item.
 * Accepts tight spacing like "8.A particle" (common when PDF kerning < 2px)
 * while still rejecting decimal numbers like "8.5" or "12.04".
 */
export function matchQuestionAnchorText(
  rawText: string,
  mode: 'EXPLICIT_Q' | 'NUMBERED'
): { localQ: number; style: AnchorStyle } | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  if (mode === 'EXPLICIT_Q') {
    const m = trimmed.match(
      /^(?:Q\s*[-.]?\s*|Question\s*\.?\s*|Ques\s*\.?\s*)(\d{1,3})(?=\s*[.:)\]]|\s+(?!\d)|$|(?=[A-Za-z(\[]))/i
    );
    if (!m) return null;
    const localQ = parseInt(m[1], 10);
    return localQ >= 1 && localQ <= 200 ? { localQ, style: 'EXPLICIT_Q' } : null;
  }

  // "8. Text" or "8.Text" (dot followed by space, end, letter, or bracket — NOT digit!)
  const dotMatch = trimmed.match(/^(\d{1,3})\.(?:\s+|$|(?=[A-Za-z(\[]))/);
  if (dotMatch) {
    const localQ = parseInt(dotMatch[1], 10);
    return localQ >= 1 && localQ <= 200 ? { localQ, style: 'DOT' } : null;
  }

  // "(8) Text"
  const parenBothMatch = trimmed.match(/^\((\d{1,3})\)(?:\s+|$|(?=[A-Za-z(\[]))/);
  if (parenBothMatch) {
    const localQ = parseInt(parenBothMatch[1], 10);
    return localQ >= 1 && localQ <= 200 ? { localQ, style: 'PAREN_BOTH' } : null;
  }

  // "8) Text"
  const parenRightMatch = trimmed.match(/^(\d{1,3})\)(?:\s+|$|(?=[A-Za-z(\[]))/);
  if (parenRightMatch) {
    const localQ = parseInt(parenRightMatch[1], 10);
    return localQ >= 1 && localQ <= 200 ? { localQ, style: 'PAREN_RIGHT' } : null;
  }

  return null;
}

/**
 * Determines accurately whether a page with PDF text items is 1-column or 2-column.
 * Key invariant: in a 1-column paper (e.g. AITS full-width layout), normal prose lines
 * cross the horizontal center with tight inter-word gaps (<= 18px) or wide text spans.
 * In a true 2-column paper, left column stops cleanly before the gutter and right column
 * starts cleanly after the gutter across most shared rows.
 */
export function detectTwoColumnFromTextItems(
  textItems: TextItemBox[],
  pageWidth: number,
  preferredGutterX?: number
): { hasTextSignal: boolean; isTwoColumn: boolean; gutterX: number } {
  if (textItems.length < 12 || pageWidth <= 0) {
    return {
      hasTextSignal: false,
      isTwoColumn: false,
      gutterX: preferredGutterX ?? Math.round(pageWidth / 2),
    };
  }

  // Group text items into horizontal baseline bands (±8px)
  const sorted = [...textItems]
    .filter((it) => it.str.trim().replace(/[-_|.=]+/g, '').length > 0)
    .sort((a, b) => a.baselineY - b.baselineY || a.x - b.x);

  const rows: TextItemBox[][] = [];
  for (const item of sorted) {
    const last = rows[rows.length - 1];
    if (last && Math.abs(last[0].baselineY - item.baselineY) <= 8) {
      last.push(item);
    } else {
      rows.push([item]);
    }
  }
  for (const r of rows) {
    r.sort((a, b) => a.x - b.x);
  }

  // Sweep candidate split X across [40%, 60%] of pageWidth
  const minSplit = Math.round(pageWidth * 0.40);
  const maxSplit = Math.round(pageWidth * 0.60);
  const candidates: number[] = [];
  if (
    preferredGutterX !== undefined &&
    preferredGutterX >= minSplit &&
    preferredGutterX <= maxSplit
  ) {
    candidates.push(preferredGutterX);
  }
  for (let x = minSplit; x <= maxSplit; x += 4) {
    candidates.push(x);
  }

  const maxWordGap = Math.max(18, Math.round(pageWidth * 0.015));
  const minGutterGap = Math.max(22, Math.round(pageWidth * 0.018));

  let bestSplit = preferredGutterX ?? Math.round(pageWidth / 2);
  let bestCrossings = Infinity;
  let bestCleanDual = -1;
  let bestClearance = -Infinity;
  let bestDist = Infinity;

  for (const s of candidates) {
    let crossingRows = 0;
    let cleanDualRows = 0;
    let minClearance = Infinity;

    for (const row of rows) {
      let hasSpanCross = false;
      let lastLeft: TextItemBox | null = null;
      let firstRight: TextItemBox | null = null;

      for (const it of row) {
        const itEnd = it.x + Math.max(2, it.width);
        if (it.x <= s - 1 && itEnd >= s + 1) {
          hasSpanCross = true;
          break;
        }
        if (itEnd <= s) {
          lastLeft = it;
        } else if (!firstRight) {
          firstRight = it;
        }
      }

      if (hasSpanCross) {
        crossingRows++;
        continue;
      }

      if (lastLeft && firstRight) {
        const leftEnd = lastLeft.x + Math.max(2, lastLeft.width);
        const gap = firstRight.x - leftEnd;
        if (gap <= maxWordGap) {
          crossingRows++;
        } else if (gap >= minGutterGap) {
          cleanDualRows++;
          const clearance = Math.min(s - leftEnd, firstRight.x - s);
          if (clearance < minClearance) minClearance = clearance;
        }
      }
    }

    if (minClearance === Infinity) minClearance = 0;
    const distToPreferred = Math.abs(s - (preferredGutterX ?? pageWidth / 2));
    const isBetter =
      crossingRows < bestCrossings ||
      (crossingRows === bestCrossings &&
        (cleanDualRows > bestCleanDual ||
          (cleanDualRows === bestCleanDual &&
            (minClearance > bestClearance ||
              (minClearance === bestClearance && distToPreferred < bestDist)))));

    if (isBetter) {
      bestSplit = s;
      bestCrossings = crossingRows;
      bestCleanDual = cleanDualRows;
      bestClearance = minClearance;
      bestDist = distToPreferred;
    }
  }

  const leftItemsCount = sorted.filter((it) => it.x + it.width * 0.5 < bestSplit - 12).length;
  const rightItemsCount = sorted.filter((it) => it.x + it.width * 0.5 > bestSplit + 12).length;

  // Allow up to ~14% (min 2) crossing rows for occasional full-width subject/section headers
  const maxAllowedCrossings = Math.max(2, Math.floor(rows.length * 0.14));

  const isTwoColumn =
    leftItemsCount >= 6 &&
    rightItemsCount >= 6 &&
    bestCrossings <= maxAllowedCrossings &&
    (bestCleanDual >= 4 || (bestCrossings === 0 && bestCleanDual >= 2));

  return {
    hasTextSignal: true,
    isTwoColumn,
    gutterX: isTwoColumn ? bestSplit : Math.round(pageWidth / 2),
  };
}

/**
 * Outlier-resistant DP sequence selector over candidate anchors in reading order.
 * Prevents a single stray "14." from jumping past real Q8..Q13 while still supporting
 * legitimate per-subject resets (e.g. Physics 1..18, Chemistry 1..18, Maths 1..18).
 */
export function selectConsistentQuestionAnchors<T extends AnchorCandidate>(
  rawCandidates: T[]
): Array<T & { qNum: number }> {
  if (rawCandidates.length === 0) return [];

  // 1. Style filtering: if strong 'DOT' or 'EXPLICIT_Q' counts dominate, drop stray 'PAREN_*'
  const styleCounts = new Map<AnchorStyle, number>();
  for (const c of rawCandidates) {
    styleCounts.set(c.style, (styleCounts.get(c.style) ?? 0) + 1);
  }
  const explicitCount = styleCounts.get('EXPLICIT_Q') ?? 0;
  const dotCount = styleCounts.get('DOT') ?? 0;

  let candidates = rawCandidates;
  if (explicitCount >= 3) {
    candidates = rawCandidates.filter((c) => c.style === 'EXPLICIT_Q');
  } else if (dotCount >= 4) {
    candidates = rawCandidates.filter((c) => c.style === 'DOT');
  }

  if (candidates.length === 0) return [];

  // 2. Partition into subject-reset segments only when a genuine reset to 1..2 is confirmed
  //    by sequential follow-ups (e.g. ..., 16, 17, 18 -> 1, 2, 3...)
  const segments: T[][] = [[]];
  let segmentMaxQ = 0;

  for (let i = 0; i < candidates.length; i++) {
    const cur = candidates[i];
    const currentSeg = segments[segments.length - 1];

    if (cur.localQ === 1 && segmentMaxQ >= 8 && currentSeg.length >= 4) {
      // Look ahead within next 6 candidates to confirm real reset (1 followed by 2 or 3)
      const lookahead = candidates.slice(i + 1, i + 7);
      const hasResetFollowUp = lookahead.some((n) => n.localQ === 2 || n.localQ === 3);
      if (hasResetFollowUp) {
        segments.push([cur]);
        segmentMaxQ = 1;
        continue;
      }
    }

    currentSeg.push(cur);
    if (cur.localQ <= segmentMaxQ + 5) {
      segmentMaxQ = Math.max(segmentMaxQ, cur.localQ);
    }
  }

  // 3. Weighted Longest Increasing Subsequence per segment
  const selectedAll: Array<T & { qNum: number }> = [];
  let qOffset = 0;

  for (const seg of segments) {
    const picked = selectBestIncreasingChain(seg);
    if (picked.length === 0) continue;

    for (const p of picked) {
      selectedAll.push({
        ...p,
        qNum: qOffset + p.localQ,
      });
    }

    const segMax = picked[picked.length - 1].localQ;
    qOffset += segMax;
  }

  return selectedAll;
}

function selectBestIncreasingChain<T extends AnchorCandidate>(seg: T[]): T[] {
  const n = seg.length;
  if (n === 0) return [];

  const dp = new Array<number>(n).fill(0);
  const parent = new Array<number>(n).fill(-1);

  for (let i = 0; i < n; i++) {
    const c = seg[i];
    // Favor question numbers tight against column left margin, and starting near Q1..Q3
    const marginScore = c.xOffsetFromMargin <= 36 ? 6 : c.xOffsetFromMargin <= 70 ? 0 : -8;
    const startBonus = c.localQ <= 2 ? 10 : c.localQ <= 5 ? 4 : -c.localQ * 0.5;
    dp[i] = 12 + marginScore + startBonus;
    parent[i] = -1;

    for (let j = i - 1; j >= 0; j--) {
      const prev = seg[j];
      const gap = c.localQ - prev.localQ;
      if (gap <= 0 || gap > 10) continue;

      // Transition bonus strongly rewards contiguous Q -> Q+1 chains
      const stepBonus =
        gap === 1 ? 32 : gap === 2 ? 14 : gap <= 4 ? 4 : -(gap * 3);

      // Tiny tie-breaker: prefer tight reading-order neighbor for identical qNums
      const colSpanPenalty =
        c.pageIndex === prev.pageIndex && c.colIdx === prev.colIdx
          ? 0
          : (c.pageIndex - prev.pageIndex) * 0.2;

      const candidateScore = dp[j] + 12 + marginScore + stepBonus - colSpanPenalty;
      if (candidateScore > dp[i]) {
        dp[i] = candidateScore;
        parent[i] = j;
      }
    }
  }

  // Reconstruct highest-scoring chain
  let bestEnd = 0;
  for (let i = 1; i < n; i++) {
    if (dp[i] > dp[bestEnd]) bestEnd = i;
  }

  const chain: T[] = [];
  let cur = bestEnd;
  while (cur !== -1) {
    chain.push(seg[cur]);
    cur = parent[cur];
  }
  chain.reverse();
  return chain;
}
