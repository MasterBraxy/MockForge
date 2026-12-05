// ============================================================
// PDF Layout & Anchor Sequence Unit Tests
// ============================================================

import { describe, it, expect } from 'vitest';
import {
  AnchorCandidate,
  detectTwoColumnFromTextItems,
  matchQuestionAnchorText,
  selectConsistentQuestionAnchors,
  TextItemBox,
} from '../services/pdfLayoutAlgorithms';

function makeCandidate(
  localQ: number,
  pageIndex: number,
  colIdx: number,
  topY: number,
  style: AnchorCandidate['style'] = 'DOT',
  xOffsetFromMargin = 0
): AnchorCandidate {
  return {
    localQ,
    pageIndex,
    colIdx,
    topY,
    baselineY: topY + 12,
    x: 60 + xOffsetFromMargin,
    xOffsetFromMargin,
    style,
  };
}

describe('detectTwoColumnFromTextItems', () => {
  it('classifies a full-width 1-column AITS page as 1 column (does not chop center)', () => {
    const pageW = 1480;
    const items: TextItemBox[] = [];
    // Simulate 8 lines of prose spanning x = 120..1320 broken into words near center
    for (let row = 0; row < 8; row++) {
      const y = 200 + row * 40;
      const words = [
        { x: 120, w: 240, str: 'A stone is released from rest' },
        { x: 370, w: 350, str: 'at the top of a vertical mine' },
        { x: 728, w: 280, str: 'shaft and is heard at the' }, // 8px gap right across center 740!
        { x: 1018, w: 260, str: 'top a time T after drop.' },
      ];
      for (const w of words) {
        items.push({ x: w.x, baselineY: y, width: w.w, height: 18, str: w.str });
      }
    }

    const res = detectTwoColumnFromTextItems(items, pageW, 740);
    expect(res.hasTextSignal).toBe(true);
    expect(res.isTwoColumn).toBe(false);
  });

  it('classifies a true 2-column coaching PDF (with top full-width banner) as 2 columns', () => {
    const pageW = 1480;
    const items: TextItemBox[] = [
      // One full-width section banner crossing center
      { x: 380, baselineY: 120, width: 720, height: 22, str: 'SECTION 1 - PHYSICS SINGLE CORRECT' },
    ];
    // Left column (100..690) and right column (780..1380) across 12 shared rows
    for (let row = 0; row < 12; row++) {
      const y = 180 + row * 45;
      items.push({ x: 100, baselineY: y, width: 280, height: 18, str: 'Left column text part one' });
      items.push({ x: 390, baselineY: y, width: 290, height: 18, str: 'ends cleanly before gutter' });
      items.push({ x: 785, baselineY: y, width: 280, height: 18, str: 'Right column text starts' });
      items.push({ x: 1075, baselineY: y, width: 290, height: 18, str: 'after clean wide gap' });
    }

    const res = detectTwoColumnFromTextItems(items, pageW);
    expect(res.isTwoColumn).toBe(true);
    expect(res.gutterX).toBeGreaterThanOrEqual(690);
    expect(res.gutterX).toBeLessThanOrEqual(785);
  });

  it('detects asymmetric 2-column gutter around 44% of page width', () => {
    const pageW = 1500;
    const items: TextItemBox[] = [];
    for (let row = 0; row < 10; row++) {
      const y = 200 + row * 50;
      items.push({ x: 90, baselineY: y, width: 520, height: 18, str: 'Narrower left col' }); // ends at 610 (40.6%)
      items.push({ x: 700, baselineY: y, width: 680, height: 18, str: 'Wider right col' }); // starts at 700 (46.6%)
    }

    const res = detectTwoColumnFromTextItems(items, pageW);
    expect(res.isTwoColumn).toBe(true);
    expect(res.gutterX).toBeGreaterThanOrEqual(610);
    expect(res.gutterX).toBeLessThanOrEqual(700);
  });
});

describe('matchQuestionAnchorText', () => {
  it('matches normal and tight-kerned question labels while ignoring decimal values', () => {
    expect(matchQuestionAnchorText('1. A particle moves', 'NUMBERED')?.localQ).toBe(1);
    expect(matchQuestionAnchorText('8.A stone falls', 'NUMBERED')?.localQ).toBe(8);
    expect(matchQuestionAnchorText('Q14. Find work', 'EXPLICIT_Q')?.localQ).toBe(14);
    expect(matchQuestionAnchorText('8.5 m/s is speed', 'NUMBERED')).toBeNull();
    expect(matchQuestionAnchorText('12.04', 'NUMBERED')).toBeNull();
  });
});

describe('selectConsistentQuestionAnchors', () => {
  it('rejects a stray 14 outlier after Q7 so Q8..Q13 are preserved', () => {
    const candidates: AnchorCandidate[] = [
      makeCandidate(1, 0, 0, 150),
      makeCandidate(2, 0, 0, 350),
      makeCandidate(3, 0, 0, 550),
      makeCandidate(4, 1, 0, 150),
      makeCandidate(5, 1, 0, 350),
      makeCandidate(6, 1, 0, 550),
      makeCandidate(7, 2, 0, 150),
      makeCandidate(14, 2, 1, 180, 'DOT', 80), // Stray number from indented text!
      makeCandidate(8, 2, 0, 350),
      makeCandidate(9, 2, 0, 550),
      makeCandidate(10, 3, 0, 150),
      makeCandidate(11, 3, 0, 350),
      makeCandidate(12, 3, 0, 550),
      makeCandidate(13, 4, 0, 150),
      makeCandidate(14, 4, 0, 350),
      makeCandidate(15, 4, 0, 550),
    ];

    const selected = selectConsistentQuestionAnchors(candidates);
    expect(selected.map((s) => s.qNum)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
    ]);
  });

  it('handles per-subject resets (1..10 Physics, 1..10 Chemistry) while ignoring stray "1." inside a question', () => {
    const candidates: AnchorCandidate[] = [
      ...Array.from({ length: 10 }, (_, i) => makeCandidate(i + 1, Math.floor(i / 4), 0, 150 + (i % 4) * 180)),
      makeCandidate(1, 2, 0, 200), // genuine reset for Chemistry
      makeCandidate(2, 2, 0, 400),
      makeCandidate(3, 2, 0, 600),
      makeCandidate(1, 3, 0, 120, 'DOT', 80), // false "1." before jumping straight back to 4, 5
      makeCandidate(4, 3, 0, 200),
      makeCandidate(5, 3, 0, 400),
      makeCandidate(6, 3, 0, 600),
    ];

    const selected = selectConsistentQuestionAnchors(candidates);
    expect(selected.map((s) => s.qNum)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
      11, 12, 13, 14, 15, 16,
    ]);
  });
});
