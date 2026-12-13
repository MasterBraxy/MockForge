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

export function stripLeadingBoxChars(rawText: string): string {
  return rawText.replace(/^[\s|│┃¦!•·]+/, '').trim();
}

/**
 * Matches a candidate question number at the start of a line or item.
 * Accepts tight spacing like "8.A particle" (common when PDF kerning < 2px)
 * and strips leading table-border pipes ("| 8. A particle") while rejecting
 * decimal numbers like "8.5" or "12.04".
 */
export function matchQuestionAnchorText(
  rawText: string,
  mode: 'EXPLICIT_Q' | 'NUMBERED'
): { localQ: number; style: AnchorStyle } | null {
  const trimmed = stripLeadingBoxChars(rawText);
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

/** Matches wrapped prose lines inside section instruction banners at top of a page. */
export function isSectionInstructionProseLine(rawText: string): boolean {
  const t = stripLeadingBoxChars(rawText).replace(/\s+/g, ' ');
  if (!t) return false;
  return /(?:this\s+section\s+contains|each\s+question\s+has\s+\d+\s+choices|only\s+one\s+(?:of\s+these\s+(?:four\s+)?options\s+)?is\s+correct|one\s+or\s+more\s+than\s+one\s+correct|marking\s+scheme|full\s+marks\s*:|zero\s+marks\s*:|negative\s+marks\s*:|out\s+of\s+which\s+only\s+one|all\s+the\s+best|rough\s+work)/i.test(
    t
  );
}

/**
 * Determines dominant anchor numbering style ('EXPLICIT_Q' | 'DOT' | 'PAREN_*')
 * so gap recovery does not mistake "(3)" / "(4)" options for missing Q3 / Q4.
 */
export function getDominantAnchorStyle(
  candidates: Array<{ style: AnchorStyle }>
): AnchorStyle | null {
  if (candidates.length === 0) return null;
  const counts = new Map<AnchorStyle, number>();
  for (const c of candidates) {
    counts.set(c.style, (counts.get(c.style) ?? 0) + 1);
  }
  const explicit = counts.get('EXPLICIT_Q') ?? 0;
  const dot = counts.get('DOT') ?? 0;
  if (explicit >= 3) return 'EXPLICIT_Q';
  if (dot >= 3) return 'DOT';
  let best: AnchorStyle = candidates[0].style;
  let bestC = 0;
  for (const [st, cnt] of counts.entries()) {
    if (cnt > bestC) {
      best = st;
      bestC = cnt;
    }
  }
  return best;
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
  preferredGutterX?: number,
  hasSolidPixelDivider: boolean = false
): { hasTextSignal: boolean; isTwoColumn: boolean; gutterX: number } {
  if (textItems.length < (hasSolidPixelDivider ? 8 : 12) || pageWidth <= 0) {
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

  const maxWordGap = Math.max(18, Math.round(pageWidth * 0.015));
  const minGutterGap = Math.max(22, Math.round(pageWidth * 0.018));

  // Pre-scan rows for banners/promos and right-side question anchors near center
  const minSplit = Math.round(pageWidth * 0.40);
  const maxSplit = Math.round(pageWidth * 0.60);
  const candidateSet = new Set<number>();
  if (
    preferredGutterX !== undefined &&
    preferredGutterX >= minSplit &&
    preferredGutterX <= maxSplit
  ) {
    candidateSet.add(preferredGutterX);
  }
  for (let x = minSplit; x <= maxSplit; x += 4) {
    candidateSet.add(x);
  }

  const rowsMeta: Array<{ isBanner: boolean }> = [];
  const midPageAnchors: Array<{ rowIdx: number; startX: number }> = [];

  for (let rIdx = 0; rIdx < rows.length; rIdx++) {
    const row = rows[rIdx];
    const rowText = joinLine(row).text;
    const isBanner =
      isSectionOrSubjectHeaderLine(rowText) ||
      isSectionInstructionProseLine(rowText) ||
      isTrailingPromoLine(rowText) ||
      /^(?:list\s*[-–—]?\s*[1i]+|column\s*[-–—]?\s*[1i]+)$/i.test(rowText);
    rowsMeta.push({ isBanner });

    // Segment row by inter-word gaps > maxWordGap to catch right-col anchors (e.g. "4." / "74.")
    // even when they sit just left of hanging-indent question prose.
    const segments: TextItemBox[][] = [[row[0]]];
    for (let i = 1; i < row.length; i++) {
      const prev = row[i - 1];
      const cur = row[i];
      const gap = cur.x - (prev.x + Math.max(2, prev.width));
      if (gap > maxWordGap) {
        segments.push([cur]);
      } else {
        segments[segments.length - 1].push(cur);
      }
    }
    for (let sIdx = 0; sIdx < segments.length; sIdx++) {
      const seg = segments[sIdx];
      const segX = seg[0].x;
      if (segX >= pageWidth * 0.44 && segX <= pageWidth * 0.62) {
        const segText = joinLine(seg).text;
        const exp = matchQuestionAnchorText(segText, 'EXPLICIT_Q');
        const num = matchQuestionAnchorText(segText, 'NUMBERED');
        if (exp !== null || (num?.style === 'DOT' && (segText.length >= 3 || sIdx < segments.length - 1))) {
          midPageAnchors.push({ rowIdx: rIdx, startX: segX });
          const leftOfAnchor = Math.round(segX - 4);
          if (leftOfAnchor >= minSplit && leftOfAnchor <= maxSplit) {
            candidateSet.add(leftOfAnchor);
          }
        }
      }
    }
  }

  const candidates = Array.from(candidateSet);

  let bestSplit = preferredGutterX ?? Math.round(pageWidth / 2);
  let bestScore = Infinity;
  let bestCrossings = Infinity;
  let bestTrappedAnchors = Infinity;
  let bestProseLeftCrossings = 0;
  let bestCleanDual = -1;
  let bestClearance = -Infinity;
  let bestDist = Infinity;

  for (const s of candidates) {
    let crossingRows = 0;
    let proseLeftCrossings = 0;
    let cleanDualRows = 0;
    let minClearance = Infinity;

    for (let rIdx = 0; rIdx < rows.length; rIdx++) {
      const row = rows[rIdx];
      const isBanner = rowsMeta[rIdx].isBanner;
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

      const rowCrosses =
        hasSpanCross ||
        Boolean(lastLeft && firstRight && firstRight.x - (lastLeft.x + Math.max(2, lastLeft.width)) <= maxWordGap);

      if (rowCrosses) {
        if (!isBanner) {
          crossingRows++;
          // Check if this crossing row begins near left margin as real question/sentence prose
          if (row[0].x < pageWidth * 0.24) {
            proseLeftCrossings++;
          }
        }
        continue;
      }

      if (lastLeft && firstRight) {
        const leftEnd = lastLeft.x + Math.max(2, lastLeft.width);
        const gap = firstRight.x - leftEnd;
        if (gap >= minGutterGap) {
          cleanDualRows++;
          const clearance = Math.min(s - leftEnd, firstRight.x - s);
          if (clearance < minClearance) minClearance = clearance;
        }
      }
    }

    // Never place the column gutter to the right of a right-column question number ("4.", "74.")
    const trappedAnchors = midPageAnchors.filter((a) => a.startX < s + 1).length;
    const score = crossingRows + trappedAnchors * 2;

    if (minClearance === Infinity) minClearance = 0;
    const distToPreferred = Math.abs(s - (preferredGutterX ?? pageWidth / 2));
    const tieBetter =
      preferredGutterX !== undefined
        ? distToPreferred < bestDist || (distToPreferred === bestDist && minClearance > bestClearance)
        : minClearance > bestClearance || (minClearance === bestClearance && distToPreferred < bestDist);
    const isBetter =
      score < bestScore ||
      (score === bestScore &&
        (trappedAnchors < bestTrappedAnchors ||
          (trappedAnchors === bestTrappedAnchors &&
            (cleanDualRows > bestCleanDual || (cleanDualRows === bestCleanDual && tieBetter)))));

    if (isBetter) {
      bestSplit = s;
      bestScore = score;
      bestCrossings = crossingRows;
      bestTrappedAnchors = trappedAnchors;
      bestProseLeftCrossings = proseLeftCrossings;
      bestCleanDual = cleanDualRows;
      bestClearance = minClearance;
      bestDist = distToPreferred;
    }
  }

  const leftItemsCount = sorted.filter((it) => it.x + it.width * 0.5 < bestSplit - 12).length;
  const rightItemsCount = sorted.filter((it) => it.x + it.width * 0.5 > bestSplit + 12).length;

  // Detect Matching List / Column-I | Column-II tables straddling bestSplit without right-col questions
  const hasListTableStraddle = rows.some((row) => {
    const leftTxt = row
      .filter((it) => it.x + it.width * 0.5 < bestSplit)
      .map((it) => it.str)
      .join(' ');
    const rightTxt = row
      .filter((it) => it.x >= bestSplit - 4)
      .map((it) => it.str)
      .join(' ');
    return (
      /\b(?:list|column)\s*[-–—]?\s*(?:i|1)\b/i.test(leftTxt) &&
      /\b(?:list|column)\s*[-–—]?\s*(?:ii|2)\b/i.test(rightTxt)
    );
  });

  const isStrongAnchorText = (txt: string): boolean => {
    if (matchQuestionAnchorText(txt, 'EXPLICIT_Q') !== null) return true;
    return matchQuestionAnchorText(txt, 'NUMBERED')?.style === 'DOT';
  };

  let leftQuestionStarts = 0;
  let rightQuestionStarts = 0;
  const rightStartXs: number[] = [];

  for (let rIdx = 0; rIdx < rows.length; rIdx++) {
    const row = rows[rIdx];
    const leftItems = row.filter((it) => it.x + it.width * 0.5 < bestSplit);
    const rightItems = row.filter((it) => it.x >= bestSplit - 2);
    if (leftItems.length > 0 && isStrongAnchorText(joinLine(leftItems).text)) {
      leftQuestionStarts++;
    }
    if (rightItems.length > 0) {
      if (isStrongAnchorText(joinLine(rightItems).text)) {
        rightQuestionStarts++;
      }
      if (!rowsMeta[rIdx].isBanner && rightItems[0].x <= bestSplit + pageWidth * 0.16) {
        rightStartXs.push(rightItems[0].x);
      }
    }
  }

  // Check consistent vertical left-margin alignment in the right column (catches staggered 2-col pages)
  let rightMarginMaxCluster = 0;
  for (const rx of rightStartXs) {
    let cluster = 0;
    for (const rx2 of rightStartXs) {
      if (Math.abs(rx2 - rx) <= 25) cluster++;
    }
    if (cluster > rightMarginMaxCluster) rightMarginMaxCluster = cluster;
  }

  const bodyRowsCount = Math.max(1, rowsMeta.filter((m) => !m.isBanner).length || rows.length);
  const bestNonCrossingBodyRatio = (bodyRowsCount - bestCrossings) / bodyRowsCount;

  // Allow up to ~14% (min 2) crossing body rows for occasional centered headers,
  // but NEVER split when >= 2 left-margin body prose lines cross center OR a List-I/List-II table has no right questions.
  const maxAllowedCrossings = Math.max(2, Math.floor(bodyRowsCount * 0.14));
  const minItemsPerSide = hasSolidPixelDivider ? 4 : 6;
  const hasStaggeredOrDividedTwoCol =
    (hasSolidPixelDivider && leftItemsCount >= 4 && rightItemsCount >= 4) ||
    (leftQuestionStarts >= 1 && rightQuestionStarts >= 1) ||
    (bestNonCrossingBodyRatio >= 0.85 && rightMarginMaxCluster >= 4 && bodyRowsCount >= 6);

  const isTwoColumn =
    leftItemsCount >= minItemsPerSide &&
    rightItemsCount >= minItemsPerSide &&
    bestProseLeftCrossings < 2 &&
    !(hasListTableStraddle && rightQuestionStarts < 1) &&
    bestCrossings <= maxAllowedCrossings &&
    (bestCleanDual >= 4 ||
      (bestCrossings === 0 && bestCleanDual >= 2) ||
      hasStaggeredOrDividedTwoCol);

  return {
    hasTextSignal: true,
    isTwoColumn,
    gutterX: isTwoColumn ? bestSplit : Math.round(pageWidth / 2),
  };
}

/**
 * Detects mid-page horizontal zone break Y coordinates on a 2-column page when a
 * Subject or Section header cleanly divides the top questions (Zone 0 Col 0 -> Col 1)
 * from the next Subject/Section below (Zone 1 Col 0 -> Col 1), e.g. Physics Q24-Q25
 * above a horizontal "CHEMISTRY" banner and Q26-Q30 below it.
 */
export function detectPageSectionSplitYs(
  textItems: TextItemBox[],
  pageWidth: number,
  pageHeight: number,
  gutterX: number
): number[] {
  if (textItems.length === 0 || pageWidth <= 0 || pageHeight <= 0) return [];

  const yMin = Math.round(pageHeight * 0.14);
  const yMax = Math.round(pageHeight * 0.86);
  const sorted = [...textItems]
    .filter((it) => it.str.trim().length > 0)
    .sort((a, b) => a.baselineY - b.baselineY || a.x - b.x);

  const bands: TextItemBox[][] = [];
  for (const it of sorted) {
    const last = bands[bands.length - 1];
    if (last && Math.abs(last[0].baselineY - it.baselineY) <= 10) {
      last.push(it);
    } else {
      bands.push([it]);
    }
  }

  const maxBannerGap = Math.max(36, Math.round(pageWidth * 0.04));
  const splitYs: number[] = [];

  for (const band of bands) {
    band.sort((a, b) => a.x - b.x);
    const y = band[0].baselineY;
    if (y < yMin || y > yMax) continue;

    // Group horizontally contiguous items into clusters so left-col and right-col text don't falsely merge
    const clusters: TextItemBox[][] = [[band[0]]];
    for (let i = 1; i < band.length; i++) {
      const prev = band[i - 1];
      const cur = band[i];
      if (cur.x - (prev.x + Math.max(2, prev.width)) > maxBannerGap) {
        clusters.push([cur]);
      } else {
        clusters[clusters.length - 1].push(cur);
      }
    }

    let matchedHeader = false;
    let matchedSubjectBanner = false;
    let bannerFontH = 18;
    let crossesGutter = false;
    let bannerCentered = false;

    for (const c of clusters) {
      const cJoined = joinLine(c);
      const cMinX = c[0].x;
      const cMaxX = c[c.length - 1].x + Math.max(2, c[c.length - 1].width);
      if (isSectionOrSubjectHeaderLine(cJoined.text)) {
        matchedHeader = true;
        bannerFontH = Math.max(bannerFontH, cJoined.fontHeight);
        if (/^(?:PHYSICS|CHEMISTRY|MATHEMATICS|MATHS)\b/i.test(cJoined.text.trim())) {
          matchedSubjectBanner = true;
        }
        if (cMinX < gutterX - 8 && cMaxX > gutterX + 8) {
          crossesGutter = true;
        }
        if (cMinX >= pageWidth * 0.22 && cMaxX <= pageWidth * 0.78) {
          bannerCentered = true;
        }
      }
    }

    if (!matchedHeader) continue;

    // Never split the whole 2-col page on a column-local header (e.g. SECTION-2 inside Col 1 while Col 0 has Q19 below):
    // only split on a true page-wide/center-crossing banner OR a centered Subject transition with both columns free of mid-question prose.
    if (!crossesGutter) {
      if (!matchedSubjectBanner || !bannerCentered) continue;
      const leftMidQuestion = sorted.some(
        (it) =>
          it.x < gutterX - 4 &&
          Math.abs(it.baselineY - y) <= 16 &&
          !isSectionOrSubjectHeaderLine(it.str) &&
          !isSectionInstructionProseLine(it.str)
      );
      const rightMidQuestion = sorted.some(
        (it) =>
          it.x >= gutterX - 2 &&
          Math.abs(it.baselineY - y) <= 16 &&
          !isSectionOrSubjectHeaderLine(it.str) &&
          !isSectionInstructionProseLine(it.str)
      );
      if (leftMidQuestion || rightMidQuestion) continue;
    }

    // Require genuine anchors above and below so top/bottom page titles don't trigger empty zones
    const bandHasAnchor = (b: TextItemBox[]): boolean => {
      const left = b.filter((it) => it.x < gutterX);
      const right = b.filter((it) => it.x >= gutterX - 4);
      return [left, right].some((part) => {
        if (part.length === 0) return false;
        const t = joinLine(part).text;
        return (
          matchQuestionAnchorText(t, 'NUMBERED')?.style === 'DOT' ||
          matchQuestionAnchorText(t, 'EXPLICIT_Q') !== null
        );
      });
    };

    const hasAnchorAbove = bands.some((b) => b[0].baselineY < y - 28 && bandHasAnchor(b));
    const hasAnchorBelow = bands.some((b) => b[0].baselineY > y + 10 && bandHasAnchor(b));

    if (hasAnchorAbove && hasAnchorBelow) {
      const splitY = Math.max(yMin, Math.round(y - bannerFontH - 8));
      if (splitYs.length === 0 || splitY - splitYs[splitYs.length - 1] >= Math.round(pageHeight * 0.12)) {
        splitYs.push(splitY);
      }
    }
  }

  return splitYs;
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

  // 2. Partition into subject-reset segments ONLY when a genuine reset to Q1..Q2 is confirmed
  //    by sequential follow-ups reaching at least Q5 (prevents inside-question sub-lists like
  //    Q18's "1. A reacts... 2. B reacts... 3. C reacts..." from falsely resetting numbering!).
  const segments: T[][] = [[]];
  let segmentMaxQ = 0;

  for (let i = 0; i < candidates.length; i++) {
    const cur = candidates[i];
    const currentSeg = segments[segments.length - 1];

    if (cur.localQ === 1 && segmentMaxQ >= 8 && currentSeg.length >= 4 && cur.xOffsetFromMargin <= 24) {
      const lookahead = candidates.slice(i + 1, i + 10);
      const seqSet = new Set<number>([1]);
      let highestInRun = 1;
      for (const nxt of lookahead) {
        if (nxt.localQ > highestInRun && nxt.localQ <= highestInRun + 2) {
          highestInRun = nxt.localQ;
          seqSet.add(nxt.localQ);
        } else if (nxt.localQ === segmentMaxQ + 1) {
          // Resumed original numbering (e.g. 19 right after 18) -> this was an internal sub-list!
          break;
        }
      }
      if (seqSet.size >= 4 && highestInRun >= 5) {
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
  let maxGlobalQ = 0;

  for (let sIdx = 0; sIdx < segments.length; sIdx++) {
    const picked = selectBestIncreasingChain(segments[sIdx]);
    if (picked.length === 0) continue;

    // Only apply qOffset if this segment actually restarted near Q1
    const isResetSegment = sIdx > 0 && picked[0].localQ <= 2 && maxGlobalQ >= 8;
    const effectiveOffset = isResetSegment ? qOffset : 0;

    for (const p of picked) {
      const globalQ = effectiveOffset + p.localQ;
      selectedAll.push({
        ...p,
        qNum: globalQ,
      });
      if (globalQ > maxGlobalQ) maxGlobalQ = globalQ;
    }

    qOffset = maxGlobalQ;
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

/**
 * Matches standalone section/subject/type heading lines (e.g. "SECTION-2",
 * "One or More Than One Correct Type Questions", "Numerical Value Type Questions")
 * without matching ordinary question prose or options.
 */
export function isSectionOrSubjectHeaderLine(rawText: string): boolean {
  const t = rawText.replace(/\s+/g, ' ').trim();
  if (!t || /^\([A-Da-d1-4]\)/.test(t) || /^\d{1,3}[.)]\s+/.test(t)) return false;

  const patterns = [
    /^(?:SECTION|PART)\s*[-–—:.]?\s*(?:[IVX]+|\d{1,2}|[A-D])\b(?:\s*[-–—:(]|$)/i,
    /^(?:PHYSICS|CHEMISTRY|MATHEMATICS|MATHS)\b\s*(?:[-–—:(]|$)/i,
    /^(?:Single\s+Correct|One\s+or\s+More(?:\s+Than\s+One)?(?:\s+Correct)?|Multiple\s+Correct|Numerical(?:\s+Value)?|Integer(?:\s+Value)?|Matching\s+List|Matrix\s+Match|Comprehension|Paragraph)\s*(?:Type\s*)?Questions?\b/i,
    /^(?:Maximum\s+Marks|Marking\s+Scheme)\s*[:\-]/i,
    /^\*?\s*This\s+section\s+contains\b/i,
  ];
  return patterns.some((re) => re.test(t));
}

/**
 * Matches trailing end-of-paper feedback / helpline / app-promo footers (below last question)
 * so QR codes and promo boxes do not get stitched into the final question.
 */
export function isTrailingPromoLine(rawText: string): boolean {
  const t = rawText.replace(/\s+/g, ' ').trim();
  if (!t) return false;
  return /(?:kindly\s+share\s+your\s+feedback|prerna\s+helpline|emotional\s+wellness|pw\s+web\/app|smart\.link\/|end\s+of\s+(?:the\s+)?(?:question\s+)?paper|all\s+the\s+best\s*!)/i.test(
    t
  );
}

/**
 * Computes a dynamic bottom cutoff Y for a page from its bottom-edge text items
 * so questions extending to ~94-95.5% of page height (e.g. option (D)) are not
 * blindly chopped at 93%, while real page footers/page numbers are excluded.
 */
export function detectContentBottomY(
  rawItems: TextItemBox[],
  pageHeight: number
): number {
  const defaultBottom = Math.round(pageHeight * 0.968);
  const scanStartY = pageHeight * 0.91;

  const bottomItems = rawItems
    .filter((it) => it.baselineY >= scanStartY && it.baselineY <= pageHeight * 0.992)
    .sort((a, b) => a.baselineY - b.baselineY || a.x - b.x);

  if (bottomItems.length === 0) return defaultBottom;

  const lines: Array<{ baselineY: number; fontHeight: number; text: string }> = [];
  let cur: TextItemBox[] = [];
  for (const it of bottomItems) {
    if (cur.length > 0 && Math.abs(cur[0].baselineY - it.baselineY) <= 8) {
      cur.push(it);
    } else {
      if (cur.length > 0) lines.push(joinLine(cur));
      cur = [it];
    }
  }
  if (cur.length > 0) lines.push(joinLine(cur));

  const footerRegex =
    /(?:^page\b|rough\s*work|©|copyright|master\s*ncert|pw\s*web|www\.|\.com\b|all\s+rights\s+reserved|test\s+booklet\s+code)/i;

  for (const line of lines) {
    const isExplicitFooter = footerRegex.test(line.text);
    const isBottomPageNumber =
      line.baselineY >= pageHeight * 0.945 &&
      /^(?:-\s*)?\d{1,3}(?:\s*-)?$|^page\s*\d+/i.test(line.text);

    if (isExplicitFooter || isBottomPageNumber) {
      return Math.min(defaultBottom, Math.max(Math.round(pageHeight * 0.91), line.baselineY - line.fontHeight - 6));
    }
  }

  return defaultBottom;
}

function joinLine(items: TextItemBox[]): { baselineY: number; fontHeight: number; text: string } {
  const sorted = [...items].sort((a, b) => a.x - b.x);
  let text = sorted[0].str;
  for (let i = 1; i < sorted.length; i++) {
    const gap = sorted[i].x - (sorted[i - 1].x + sorted[i - 1].width);
    text += gap > 2 ? ' ' + sorted[i].str : sorted[i].str;
  }
  return {
    baselineY: sorted[0].baselineY,
    fontHeight: Math.max(...sorted.map((i) => i.height)),
    text: text.replace(/\s+/g, ' ').trim(),
  };
}

/**
 * Identifies cover / OMR instruction / constants front-matter pages.
 * Carefully avoids false positives on question pages (especially optionless Numerical
 * Value sections whose section header repeats "Maximum Marks / Full Marks / Zero Marks").
 */
export function isInstructionOrFrontMatterPage(rawText: string): boolean {
  const lower = rawText.toLowerCase();

  const coverOnlySignals = [
    /immediately\s+fill\s+in\s+the\s+particulars/,
    /general\s+instructions/,
    /important\s+instructions/,
    /never\s+use\s+whiteners/,
    /writing\s+on\s+the\s+omr/,
    /multiple\s+markings\s+will\s+be\s+treated\s+as\s+invalid/,
    /test\s+booklet\s+code/,
    /do\s+not\s+open\s+(?:this|the)\s+(?:test|question)\s+booklet/,
    /important\s*(?:constants|values)|values\s*of\s*general\s*constants/,
    /rough\s+work\s+should\s+be\s+done/,
    /darkening\s+the\s+(?:bubble|circle|oval)/,
    /\bomr\s+sheet\b/,
  ];

  const coverHits = coverOnlySignals.filter((re) => re.test(lower)).length;
  if (coverHits >= 2) return true;

  // Dedicated constants sheet
  const constantHits = (lower.match(/\b(?:avogadro|planck|boltzmann|rydberg|faraday|permittivity|stefan)\b/g) || []).length;
  if (/important\s*(?:constants|values)|values\s*of\s*general\s*constants/.test(lower) && constantHits >= 2) {
    return true;
  }

  // Cover page with 1 strict cover phrase + paper duration/scheme overview AND very few option markers
  const optionMarkers = (rawText.match(/\([A-D]\)/g) || []).length;
  const hasPaperDuration = /the\s+test\s+is\s+of\s+\d+\s*hours?\s*duration|maximum\s+marks\s*[:\-]\s*\d{3}/i.test(lower);
  if (coverHits >= 1 && hasPaperDuration && optionMarkers < 4) {
    return true;
  }

  return false;
}
