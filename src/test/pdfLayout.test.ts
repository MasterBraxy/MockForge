// ============================================================
// PDF Layout & Anchor Sequence Unit Tests
// ============================================================

import { describe, it, expect } from 'vitest';
import {
  AnchorCandidate,
  detectContentBottomY,
  detectPageSectionSplitYs,
  detectTwoColumnFromTextItems,
  getDominantAnchorStyle,
  isInstructionOrFrontMatterPage,
  isSectionOrSubjectHeaderLine,
  isTrailingPromoLine,
  matchQuestionAnchorText,
  selectConsistentQuestionAnchors,
  TextItemBox,
} from '../services/pdfLayoutAlgorithms';
import {
  normalizeAnswerToken,
  parseAnswerKeyItems,
  RawAnswerPdfItem,
} from '../services/localAnswerKeyParser';
import { findRepairTargetQNums, parseLocalPaperInstructions } from '../services/localPaperParser';
import { normalizeModel, parseAnswerKeyText } from '../services/geminiService';
import { parseLabel } from '../services/labelRecovery';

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

  it('does NOT split a 1-column Matching List (List-I | List-II) page in half (Q31/Q32)', () => {
    const pageW = 1480;
    const items: TextItemBox[] = [
      // Q31 prompt crossing center from left margin
      { x: 140, baselineY: 160, width: 1180, height: 18, str: '31. Match each sample in List-I with the parameter in List-II.' },
      // List-I / List-II table rows straddling x=740
      { x: 350, baselineY: 220, width: 90, height: 18, str: 'List-I' },
      { x: 960, baselineY: 220, width: 100, height: 18, str: 'List-II' },
      { x: 200, baselineY: 270, width: 420, height: 18, str: 'I   Oxygen atoms in 18.0 g H2O' },
      { x: 780, baselineY: 270, width: 320, height: 18, str: 'P   6.022 x 10^23' },
      { x: 200, baselineY: 320, width: 420, height: 18, str: 'II  Hydrogen atoms in 4.48 L H2' },
      { x: 780, baselineY: 320, width: 320, height: 18, str: 'Q   2.408 x 10^23' },
      { x: 200, baselineY: 370, width: 420, height: 18, str: 'III Chloride ions in 0.100 mol CaCl2' },
      { x: 780, baselineY: 370, width: 320, height: 18, str: 'R   1.204 x 10^23' },
      { x: 200, baselineY: 420, width: 420, height: 18, str: 'IV  Total atoms in 8.50 g NH3' },
      { x: 780, baselineY: 420, width: 320, height: 18, str: 'S   3.011 x 10^23' },
      // Left-aligned options (A)-(D)
      { x: 200, baselineY: 480, width: 300, height: 18, str: '(A) I-Q; II-R; III-T; IV-S' },
      { x: 200, baselineY: 510, width: 300, height: 18, str: '(B) I-R; II-P; III-Q; IV-S' },
      // Q32 prompt + second List-I / List-II table
      { x: 140, baselineY: 600, width: 1120, height: 18, str: '32. Match each pair of elements in List-I with properties in List-II.' },
      { x: 350, baselineY: 660, width: 90, height: 18, str: 'List-I' },
      { x: 960, baselineY: 660, width: 100, height: 18, str: 'List-II' },
      { x: 200, baselineY: 710, width: 380, height: 18, str: 'I   (B, Si)' },
      { x: 780, baselineY: 710, width: 300, height: 18, str: 'P   Diagonal relation' },
      { x: 200, baselineY: 760, width: 380, height: 18, str: 'II  (Be, Al)' },
      { x: 780, baselineY: 760, width: 300, height: 18, str: 'Q   Amphoteric' },
    ];

    const res = detectTwoColumnFromTextItems(items, pageW, 740);
    expect(res.isTwoColumn).toBe(false);
  });

  it('keeps staggered-baseline 2-column pages (Q71..73 | Q74..75) split into 2 columns', () => {
    const pageW = 1480;
    const items: TextItemBox[] = [
      // Multi-line section instruction banner + promo footer that should not collapse 2-column layout
      { x: 140, baselineY: 110, width: 950, height: 18, str: 'SECTION-2 (Numerical Value Type Questions)' },
      { x: 140, baselineY: 138, width: 1120, height: 18, str: 'This section contains 5 questions. Each question has a numerical answer.' },
      // Left column Q71, Q72, Q73 at Y = 220, 360, 500
      { x: 120, baselineY: 220, width: 42, height: 18, str: '71.' },
      { x: 175, baselineY: 220, width: 490, height: 18, str: 'Find the total number of integers satisfying' },
      { x: 175, baselineY: 255, width: 450, height: 18, str: 'the logarithmic inequality.' },
      { x: 120, baselineY: 360, width: 42, height: 18, str: '72.' },
      { x: 175, baselineY: 360, width: 480, height: 18, str: 'Evaluate the exact integer value of the sum.' },
      { x: 120, baselineY: 500, width: 42, height: 18, str: '73.' },
      { x: 175, baselineY: 500, width: 480, height: 18, str: 'Let alpha and beta be distinct prime numbers.' },
      // Right column Q74, Q75 at staggered Y = 242, 395 (> 8px offset from left column)
      { x: 760, baselineY: 242, width: 42, height: 18, str: '74.' },
      { x: 815, baselineY: 242, width: 510, height: 18, str: 'Let S_n denote the sum of first n terms.' },
      { x: 815, baselineY: 280, width: 460, height: 18, str: 'Then evaluate the maximum value of S_n.' },
      { x: 760, baselineY: 395, width: 42, height: 18, str: '75.' },
      { x: 815, baselineY: 395, width: 510, height: 18, str: 'Find the total number of non-negative integers' },
      { x: 815, baselineY: 432, width: 430, height: 18, str: 'satisfying the given constraints.' },
      // Centered trailing footer banner
      { x: 380, baselineY: 900, width: 720, height: 18, str: 'Kindly Share Your Feedback for This Paper' },
    ];

    const res = detectTwoColumnFromTextItems(items, pageW, 738, true);
    expect(res.isTwoColumn).toBe(true);
    expect(res.gutterX).toBeGreaterThanOrEqual(665);
    expect(res.gutterX).toBeLessThanOrEqual(760);
  });

  it('never lets gutterX drift past hanging-indent right-column anchors (4., 5.)', () => {
    const pageW = 1480;
    const items: TextItemBox[] = [];
    // Simulate Q1/Q2 on left (ending <= 700) and Q4/Q5 on right with anchor at x=752 + 32px hanging indent to x=798
    const rightAnchors = [
      { y: 200, num: '4.', prose: 'Three coplanar vectors have equal magnitude' },
      { y: 420, num: '5.', prose: 'The system shown is in equilibrium on incline' },
    ];
    for (const ra of rightAnchors) {
      items.push({ x: 110, baselineY: ra.y, width: 560, height: 18, str: '1. A light ring supporting 25 N load' });
      items.push({ x: 752, baselineY: ra.y, width: 22, height: 18, str: ra.num });
      items.push({ x: 798, baselineY: ra.y, width: 520, height: 18, str: ra.prose });
      for (let d = 1; d <= 3; d++) {
        const yy = ra.y + d * 40;
        items.push({ x: 150, baselineY: yy, width: 510, height: 18, str: 'Left column wrapped stem or option line' });
        items.push({ x: 798, baselineY: yy, width: 510, height: 18, str: 'Right column wrapped stem or option line' });
      }
    }

    const res = detectTwoColumnFromTextItems(items, pageW, 740);
    expect(res.isTwoColumn).toBe(true);
    expect(res.gutterX).toBeLessThanOrEqual(752);
  });
});

describe('matchQuestionAnchorText & getDominantAnchorStyle', () => {
  it('matches normal, tight-kerned, and table-pipe-prefixed question labels while ignoring decimals', () => {
    expect(matchQuestionAnchorText('1. A particle moves', 'NUMBERED')?.localQ).toBe(1);
    expect(matchQuestionAnchorText('8.A stone falls', 'NUMBERED')?.localQ).toBe(8);
    expect(matchQuestionAnchorText('| 15. A block of mass 2 kg', 'NUMBERED')?.localQ).toBe(15);
    expect(matchQuestionAnchorText('Q14. Find work', 'EXPLICIT_Q')?.localQ).toBe(14);
    expect(matchQuestionAnchorText('8.5 m/s is speed', 'NUMBERED')).toBeNull();
    expect(matchQuestionAnchorText('12.04', 'NUMBERED')).toBeNull();
  });

  it('identifies dominant DOT style so option labels (3)/(4) are ignored in gap recovery', () => {
    const dominant = getDominantAnchorStyle([
      { style: 'DOT' },
      { style: 'DOT' },
      { style: 'DOT' },
      { style: 'PAREN_BOTH' },
      { style: 'PAREN_BOTH' },
    ]);
    expect(dominant).toBe('DOT');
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

  it('ignores sub-question numbered lists inside Q18 (1., 2., 3.) so Q19..Q48 stay unshifted (AITS Paper 2 bug)', () => {
    const candidates: AnchorCandidate[] = [
      ...Array.from({ length: 18 }, (_, i) =>
        makeCandidate(i + 1, Math.floor(i / 3), 0, 150 + (i % 3) * 200)
      ),
      // Sub-list 1., 2., 3. inside Question 18 (slightly indented, then Q19 resumes)
      makeCandidate(1, 6, 0, 400, 'DOT', 30),
      makeCandidate(2, 6, 0, 440, 'DOT', 30),
      makeCandidate(3, 6, 0, 480, 'DOT', 30),
      ...Array.from({ length: 30 }, (_, i) =>
        makeCandidate(19 + i, 6 + Math.floor((i + 1) / 3), 0, 150 + ((i + 1) % 3) * 200)
      ),
    ];

    const selected = selectConsistentQuestionAnchors(candidates);
    expect(selected.length).toBe(48);
    expect(selected[0].qNum).toBe(1);
    expect(selected[18].qNum).toBe(19);
    expect(selected[47].qNum).toBe(48);
  });
});

describe('isTrailingPromoLine & AITS Paper 2 4+4+8 marking parser', () => {
  it('detects PW feedback / Prerna helpline / app link footers', () => {
    expect(isTrailingPromoLine('Kindly Share Your Feedback for This Paper')).toBe(true);
    expect(isTrailingPromoLine('PRERNA Helpline: +91 99905 00122')).toBe(true);
    expect(isTrailingPromoLine('Find the value of |M . m|.')).toBe(false);
  });

  it('parses AITS 04 Paper 2 (4 Single +3/-1, 4 Multi +4/-2, 8 Numerical +4/0, 180 min)', () => {
    const page1 = `
      Topics Covered
      General Instructions: The test is of 3 hours duration. The test booklet consists of 48 questions. The maximum marks are 180.
      SECTION-1 (Maximum Marks: 12)
      This section contains FOUR (04) questions. ONLY ONE of these four options is the correct answer.
      Full Marks : +3 If ONLY the correct option is chosen; Zero Marks : 0; Negative Marks : –1 In all other cases.
      SECTION-2 (Maximum Marks: 16)
      This section contains FOUR (04) questions. ONE OR MORE THAN ONE of these four option(s) is(are) correct answer(s).
      Full Marks : +4 ONLY if (all) the correct option(s) is(are) chosen; Partial Marks : +3; Partial Marks : +2; Partial Marks : +1; Zero Marks : 0; Negative Marks : –2 In all other cases.
      DURATION : 90 Minutes DURATION : 180 Minutes DATE : 11/10/2026 M.MARKS : 180
    `;
    const page2 = `
      SECTION-3 (Maximum Marks: 32)
      This section contains EIGHT (08) questions.
      The answer to each question is a NUMERICAL VALUE.
      Full Marks : +4 If ONLY the correct numerical value is entered in the designated place; Zero Marks : 0 In all other cases.
    `;

    const meta = parseLocalPaperInstructions([page1, page2], 48, 'p2', 'AITS 04 Paper 2.pdf');
    expect(meta.durationMinutes).toBe(180);
    expect(meta.totalQuestions).toBe(48);
    expect(meta.totalMarks).toBe(180);
    expect(meta.subjects[0].sections).toHaveLength(3);
    expect(meta.subjects[0].sections.map((s) => ({
      type: s.questionType,
      count: s.questionRange.end - s.questionRange.start + 1,
      full: s.fullMarks,
      neg: s.negativeMarks,
      partial: s.partialMarkingMode,
    }))).toEqual([
      { type: 'SINGLE_CORRECT', count: 4, full: 3, neg: -1, partial: 'NONE' },
      { type: 'MULTI_CORRECT', count: 4, full: 4, neg: -2, partial: 'JEE_ADV_PARTIAL' },
      { type: 'NUMERICAL', count: 8, full: 4, neg: 0, partial: 'NONE' },
    ]);
  });

  it('classifies AITS 05 (JEE Mains) 73Q/75Q papers with SECTION-2 as JEE_MAIN 300M (not JEE_ADVANCED)', () => {
    const pageHeader = `
      PHYSICS
      SECTION-1
      This section contains TWENTY (20) questions. Only ONE of the four options is correct.
      SECTION-2
      This section contains FIVE (5) Numerical Value Type questions.
    `;
    const meta73 = parseLocalPaperInstructions(
      [pageHeader],
      73,
      'aits-05-mains',
      'ft - AITS 05 (JEE Mains) _ Test Papers.pdf'
    );
    expect(meta73.examType).toBe('JEE_MAIN');
    expect(meta73.totalMarks).toBe(300);
    expect(meta73.subjects[0].sections[0].questionType).toBe('SINGLE_CORRECT');
    expect(meta73.subjects[0].sections[0].questionRange).toEqual({ start: 1, end: 20 });
    expect(meta73.subjects[0].sections[1].questionType).toBe('NUMERICAL');

    const meta90 = parseLocalPaperInstructions([''], 90, 'main-90', 'Full Test 90Q.pdf');
    expect(meta90.examType).toBe('JEE_MAIN');
    expect(meta90.totalMarks).toBe(300);
    expect(meta90.subjects[0].sections[1].questionRange).toEqual({ start: 21, end: 30 });
  });
});

describe('isSectionOrSubjectHeaderLine', () => {
  it('identifies section headers without false-matching questions or options', () => {
    expect(isSectionOrSubjectHeaderLine('SECTION-2')).toBe(true);
    expect(isSectionOrSubjectHeaderLine('One or More Than One Correct Type Questions')).toBe(true);
    expect(isSectionOrSubjectHeaderLine('Numerical Value Type Questions')).toBe(true);
    expect(isSectionOrSubjectHeaderLine('PART-II : CHEMISTRY')).toBe(true);

    expect(isSectionOrSubjectHeaderLine('(D) 9.8%')).toBe(false);
    expect(isSectionOrSubjectHeaderLine('23. An 80% pure Na2CO3 sample')).toBe(false);
    expect(isSectionOrSubjectHeaderLine('One or more spheres roll without slipping')).toBe(false);
  });
});

describe('detectContentBottomY', () => {
  it('preserves option (D) reaching 94.2% when no footer exists below it', () => {
    const H = 2100;
    const items: TextItemBox[] = [
      { x: 180, baselineY: Math.round(H * 0.942), width: 120, height: 18, str: '(D) 9.8%' },
    ];
    const bottomY = detectContentBottomY(items, H);
    expect(bottomY).toBeGreaterThan(Math.round(H * 0.945));
  });

  it('stops cleanly above a real Page footer at 96%', () => {
    const H = 2100;
    const items: TextItemBox[] = [
      { x: 180, baselineY: Math.round(H * 0.938), width: 120, height: 18, str: '(D) 9.8%' },
      { x: 700, baselineY: Math.round(H * 0.962), width: 80, height: 16, str: 'Page 2' },
    ];
    const bottomY = detectContentBottomY(items, H);
    expect(bottomY).toBeGreaterThan(Math.round(H * 0.938));
    expect(bottomY).toBeLessThan(Math.round(H * 0.962));
  });
});

describe('isInstructionOrFrontMatterPage', () => {
  it('never discards an optionless Numerical Section-3 question page containing Full/Zero Marks boxes', () => {
    const numericalPageText = `
      SECTION-3
      Numerical Value Type Questions
      Maximum Marks: 24
      Full Marks: +4 If ONLY the correct numerical value is entered.
      Zero Marks: 0 In all other cases.
      8. A block of mass 2 kg moves with Planck constant h...
      9. Find the current in the circuit in Amperes.
      10. Calculate the Boltzmann factor ratio.
    `;
    expect(isInstructionOrFrontMatterPage(numericalPageText)).toBe(false);
  });

  it('still catches actual cover / OMR instruction pages', () => {
    const coverText = `
      GENERAL INSTRUCTIONS
      Read the instructions carefully. Test Booklet Code: A
      1. Immediately fill in the particulars on this page with blue/black ball point pen.
      2. Never use whiteners on the OMR sheet. Multiple markings will be treated as invalid.
    `;
    expect(isInstructionOrFrontMatterPage(coverText)).toBe(true);
  });
});

describe('localAnswerKeyParser', () => {
  it('normalizes all multi-correct formats without truncating B,C,D to B', () => {
    expect(normalizeAnswerToken('(B, C, D)')).toBe('B,C,D');
    expect(normalizeAnswerToken('(B), (C), (D)')).toBe('B,C,D');
    expect(normalizeAnswerToken('(B)(C)(D)')).toBe('B,C,D');
    expect(normalizeAnswerToken('B C D')).toBe('B,C,D');
    expect(normalizeAnswerToken('B; C; D')).toBe('B,C,D');
    expect(normalizeAnswerToken('(1.72-1.75)')).toBe('1.72-1.75');
    expect(normalizeAnswerToken('BONUS')).toBe('BONUS');
  });

  it('parses wide-gap and multi-column tabular answer keys cleanly', () => {
    const items: RawAnswerPdfItem[] = [
      // Physics Q5 (single column cell)
      { x: 50, y: 120, width: 45, str: '5. (A, C)' },
      // Chemistry Q21 split across B and , C, D with a 48px gap
      { x: 220, y: 120, width: 32, str: '21. B' },
      { x: 300, y: 120, width: 34, str: ', C, D' },
      // Chemistry Q22 with separate paren tokens "(B), (C), (D)"
      { x: 220, y: 150, width: 85, str: '22. (B), (C), (D)' },
      // Chemistry Q23 tabular gap 100px between Q.No and answer
      { x: 220, y: 180, width: 20, str: '23.' },
      { x: 340, y: 180, width: 55, str: 'B, C, D' },
      // Maths Q35 numerical range in 3rd column
      { x: 430, y: 120, width: 70, str: '35. (1.72-1.75)' },
    ];

    const entries = parseAnswerKeyItems(items, 48);
    expect(entries).toEqual([
      { qNum: 5, answer: 'A,C', isBonus: false },
      { qNum: 21, answer: 'B,C,D', isBonus: false },
      { qNum: 22, answer: 'B,C,D', isBonus: false },
      { qNum: 23, answer: 'B,C,D', isBonus: false },
      { qNum: 35, answer: '1.72-1.75', isBonus: false },
    ]);
  });

  it('handles 1/2/3/4 option keys and multi-digit numericals without ambiguity', () => {
    expect(normalizeAnswerToken('(3)')).toBe('3');
    expect(normalizeAnswerToken('(1, 3)')).toBe('1,3');
    expect(normalizeAnswerToken('(1)(4)')).toBe('1,4');
    expect(normalizeAnswerToken('1; 2; 4')).toBe('1,2,4');
    // Must keep multi-digit integers, decimals, negatives, and ranges numeric
    expect(normalizeAnswerToken('12')).toBe('12');
    expect(normalizeAnswerToken('1.5')).toBe('1.5');
    expect(normalizeAnswerToken('-3')).toBe('-3');
    expect(normalizeAnswerToken('1-3')).toBe('1-3');

    const textParsed = parseAnswerKeyText('1.(3) 2.(1,3) 3. 12 4. 1.72-1.75', 'p-num');
    expect(textParsed.entries).toEqual([
      { qNum: 1, answer: '3', isBonus: false },
      { qNum: 2, answer: '1,3', isBonus: false },
      { qNum: 3, answer: '12', isBonus: false },
      { qNum: 4, answer: '1.72-1.75', isBonus: false },
    ]);
  });
});

describe('preferredGutterX locking, mid-page Subject zone breaks, preset overrides & repair targets', () => {
  it('locks gutterX to preferredGutterX when short left lines would otherwise pull minClearance left', () => {
    const pageW = 1480;
    const items: TextItemBox[] = [
      // Short left column lines (ending at 520 = 35%), while right col starts at 765 (51.7%)
      { x: 120, baselineY: 220, width: 32, height: 18, str: '71.' },
      { x: 162, baselineY: 220, width: 340, height: 18, str: 'Find the number of integers' },
      { x: 162, baselineY: 260, width: 270, height: 18, str: 'satisfying inequality' },
      { x: 120, baselineY: 360, width: 32, height: 18, str: '72.' },
      { x: 162, baselineY: 360, width: 350, height: 18, str: 'Evaluate the integer' },
      { x: 162, baselineY: 400, width: 260, height: 18, str: 'trigonometric sum' },
      { x: 120, baselineY: 500, width: 32, height: 18, str: '73.' },
      { x: 162, baselineY: 500, width: 355, height: 18, str: 'Determine positive k' },
      { x: 765, baselineY: 240, width: 32, height: 18, str: '74.' },
      { x: 808, baselineY: 240, width: 470, height: 18, str: 'Let S_n denote sum of terms' },
      { x: 808, baselineY: 280, width: 440, height: 18, str: 'where a_1 = 2023 is given.' },
      { x: 765, baselineY: 390, width: 32, height: 18, str: '75.' },
      { x: 808, baselineY: 390, width: 470, height: 18, str: 'Find total non-negative' },
      { x: 808, baselineY: 430, width: 420, height: 18, str: 'solutions to the system.' },
    ];
    const res = detectTwoColumnFromTextItems(items, pageW, 740, true);
    expect(res.isTwoColumn).toBe(true);
    expect(res.gutterX).toBe(740);
  });

  it('splits 2-column transition pages into horizontal zones at mid-page CHEMISTRY/MATHEMATICS banners', () => {
    const pageW = 1480;
    const pageH = 2100;
    const gutterX = 740;
    const items: TextItemBox[] = [
      // Top Zone (Physics Q24 on left, Q25 on right)
      { x: 120, baselineY: 200, width: 450, height: 18, str: '24. Find acceleration of block.' },
      { x: 765, baselineY: 200, width: 460, height: 18, str: '25. A particle of mass 0.3 kg falls.' },
      // Mid-page centered CHEMISTRY header
      { x: 640, baselineY: 620, width: 200, height: 22, str: 'CHEMISTRY' },
      // Bottom Zone (Chemistry Q26 on left, Q29 on right)
      { x: 120, baselineY: 740, width: 480, height: 18, str: '26. Which oxide is amphoteric?' },
      { x: 765, baselineY: 740, width: 480, height: 18, str: '29. Aluminium reacts with chlorine.' },
    ];
    const splits = detectPageSectionSplitYs(items, pageW, pageH, gutterX);
    expect(splits).toHaveLength(1);
    expect(splits[0]).toBeGreaterThan(220);
    expect(splits[0]).toBeLessThan(620);

    // Must NOT split mid-page if right column has ongoing question prose at the same Y
    const continuousItems: TextItemBox[] = [
      { x: 120, baselineY: 200, width: 450, height: 18, str: '24. Left question one.' },
      { x: 120, baselineY: 620, width: 160, height: 22, str: 'SECTION-2' },
      { x: 765, baselineY: 620, width: 520, height: 18, str: 'ongoing question prose on right side' },
      { x: 120, baselineY: 740, width: 450, height: 18, str: '26. Left question after section.' },
    ];
    expect(detectPageSectionSplitYs(continuousItems, pageW, pageH, gutterX)).toEqual([]);
  });

  it('enforces explicit upload preset totalQuestions & finds missing/merged/sliver targets for auto-heal', () => {
    // User picked JEE Main (75Q), even though slicer initially only found 73 questions (missing Q74 & Q75)
    const meta = parseLocalPaperInstructions([''], 73, 'p-forced', 'UnknownScan.pdf', 'jee-main-75');
    expect(meta.examType).toBe('JEE_MAIN');
    expect(meta.totalQuestions).toBe(75);
    expect(meta.totalMarks).toBe(300);

    const targets = findRepairTargetQNums(meta.totalQuestions, [
      { qNum: 1, aspectRatio: 1.2 },
      { qNum: 2, aspectRatio: 1.1 },
      { qNum: 3, aspectRatio: 10.5 }, // thin single-line sliver (> 8.5)
      { qNum: 28, aspectRatio: 0.85, isFlagged: true }, // flagged merged Q28+25 crop
      ...Array.from({ length: 70 }, (_, idx) => ({ qNum: idx + 4, aspectRatio: 1.4 })).filter(
        (s) => s.qNum !== 28 && s.qNum !== 25
      ),
    ]);
    // Missing Q25, Q74, Q75 PLUS flagged Q3 & Q28 must all be queued for targeted AI self-heal
    expect(targets).toEqual([3, 25, 28, 74, 75]);
  });

  it('does NOT split a whole 2-col page on a Col-1-only SECTION-2 banner (protects Q20 and Q45)', () => {
    const pageW = 1480;
    const pageH = 2100;
    const gutterX = 740;
    // Left Col: Q18 at top, Q19 below y=520; Right Col: Q20 above SECTION-2 at y=520, Q21 below
    const items: TextItemBox[] = [
      { x: 120, baselineY: 200, width: 450, height: 18, str: '18. First physics question.' },
      { x: 765, baselineY: 200, width: 460, height: 18, str: '20. Last single correct physics.' },
      { x: 785, baselineY: 520, width: 220, height: 22, str: 'SECTION-2' },
      { x: 120, baselineY: 620, width: 450, height: 18, str: '19. Second left question.' },
      { x: 765, baselineY: 640, width: 460, height: 18, str: '21. First numerical question.' },
    ];
    expect(detectPageSectionSplitYs(items, pageW, pageH, gutterX)).toEqual([]);
  });

  it('supports DOT & EXPLICIT_Q labels in pixel labelRecovery and preserves Gemini 2.5 fallback models', () => {
    expect(parseLabel('36.', 'DOT')).toBe(36);
    expect(parseLabel('70.', 'DOT')).toBe(70);
    expect(parseLabel('(36)', 'DOT')).toBeNull();
    expect(parseLabel('Q31', 'EXPLICIT_Q')).toBe(31);
    expect(parseLabel('O31', 'EXPLICIT_Q')).toBe(31);
    expect(parseLabel('36.', 'BOTH')).toBe(36);

    expect(normalizeModel('gemini-2.5-flash')).toBe('gemini-2.5-flash');
    expect(normalizeModel('gemini-2.5-flash-lite')).toBe('gemini-2.5-flash-lite');
    expect(normalizeModel('models/gemini-3.8-flash')).toBe('gemini-3.8-flash');
  });

  it('auto-detects & preserves JEE Adv Paper 1 (48Q: 4+4+4+4) and Paper 2 (54Q: 4+5+5+4) marking patterns', () => {
    const paper1FrontMatter = [
      `
      SECTION-1 (Maximum Marks: 12)
      This section contains FOUR (04) questions.
      Each question has FOUR options (A), (B), (C) and (D). ONLY ONE of these four options is the correct answer.
      Full Marks : +3 If ONLY the correct option is chosen;
      Zero Marks : 0 If none of the options is chosen;
      Negative Marks : -1 In all other cases.

      SECTION-2 (Maximum Marks: 16)
      This section contains FOUR (04) questions.
      Each question has FOUR options (A), (B), (C) and (D). ONE OR MORE THAN ONE of these four option(s) is(are) correct answer(s).
      Full Marks : +4 ONLY if (all) the correct option(s) is(are) chosen;
      Partial Marks : +3 / +2 / +1
      Zero Marks : 0 If none of the options is chosen;
      Negative Marks : -1 In all other cases.

      SECTION-3 (Maximum Marks: 16)
      This section contains FOUR (04) questions.
      The answer to each question is a NUMERICAL TYPE QUESTIONS.
      Full Marks : +4 If ONLY the correct integer is entered;
      Zero Marks : 0 In all other cases.

      SECTION-4 (Maximum Marks: 16)
      This section contains FOUR (04) Matching List/Column Sets.
      Each set has ONE Multiple Choice Question.
      FOUR options are given in each Multiple Choice Question based on List-I and List-II and ONLY ONE of these four options satisfies.
      Full Marks : +4 ONLY if the option corresponding to the correct combination is chosen;
      Zero Marks : 0 If none of the options is chosen
      Negative Marks : -1 In all other cases.
      `,
    ];

    const p1 = parseLocalPaperInstructions(paper1FrontMatter, 48, 'adv-p1-new', 'JEE_Adv_Paper1.pdf', 'auto');
    expect(p1.examType).toBe('JEE_ADVANCED');
    expect(p1.totalQuestions).toBe(48);
    expect(p1.totalMarks).toBe(180);
    expect(p1.subjects[0].sections).toHaveLength(4);
    expect(p1.subjects[0].sections.map((s) => ({
      type: s.questionType,
      count: s.questionRange.end - s.questionRange.start + 1,
      full: s.fullMarks,
      neg: s.negativeMarks,
      partial: s.partialMarkingMode,
    }))).toEqual([
      { type: 'SINGLE_CORRECT', count: 4, full: 3, neg: -1, partial: 'NONE' },
      { type: 'MULTI_CORRECT', count: 4, full: 4, neg: -1, partial: 'JEE_ADV_PARTIAL' },
      { type: 'NUMERICAL', count: 4, full: 4, neg: 0, partial: 'NONE' },
      { type: 'MATCHING_LIST', count: 4, full: 4, neg: -1, partial: 'NONE' },
    ]);

    const paper2FrontMatter = [
      `
      SECTION-1 (Maximum Marks: 12)
      This section contains FOUR (04) questions.
      ONLY ONE of these four options is the correct answer.
      Full Marks : +3 If ONLY the correct option is chosen;
      Zero Marks : 0 If none of the options is chosen;
      Negative Marks : -1 In all other cases.

      SECTION-2 (Maximum Marks: 20)
      This section contains FIVE (05) questions.
      ONE OR MORE THAN ONE of these four option(s) is(are) correct answer(s).
      Full Marks : +4 ONLY if (all) the correct option(s) is(are) chosen;
      Partial Marks : +3 / +2 / +1
      Zero Marks : 0 If none of the options is chosen;
      Negative Marks : -1 In all other cases.

      SECTION-3 (Maximum Marks: 20)
      This section contains FIVE (05) questions.
      The answer to each question is a NUMERICAL TYPE QUESTIONS.
      Full Marks : +4 If ONLY the correct integer is entered;
      Zero Marks : 0 In all other cases.

      SECTION-4 (Maximum Marks: 8)
      This section contains TWO (02) paragraphs.
      Based on each paragraph, there are TWO (02) questions.
      The answer to each question is a NUMERICAL VALUE.
      Full Marks : +2 If ONLY the correct numerical value is entered in the designated place;
      Zero Marks : 0 In all other cases.
      `,
    ];

    const p2 = parseLocalPaperInstructions(paper2FrontMatter, 54, 'adv-p2-new', 'JEE_Adv_Paper2.pdf', 'auto');
    expect(p2.examType).toBe('JEE_ADVANCED');
    expect(p2.totalQuestions).toBe(54);
    expect(p2.totalMarks).toBe(180);
    expect(p2.subjects[0].sections).toHaveLength(4);
    expect(p2.subjects[0].sections.map((s) => ({
      type: s.questionType,
      count: s.questionRange.end - s.questionRange.start + 1,
      full: s.fullMarks,
      neg: s.negativeMarks,
      partial: s.partialMarkingMode,
    }))).toEqual([
      { type: 'SINGLE_CORRECT', count: 4, full: 3, neg: -1, partial: 'NONE' },
      { type: 'MULTI_CORRECT', count: 5, full: 4, neg: -1, partial: 'JEE_ADV_PARTIAL' },
      { type: 'NUMERICAL', count: 5, full: 4, neg: 0, partial: 'NONE' },
      { type: 'NUMERICAL', count: 4, full: 2, neg: 0, partial: 'NONE' },
    ]);

    // Also verify forced upload presets resolve cleanly
    const p1Forced = parseLocalPaperInstructions([''], 46, 'p1-forced', 'scan.pdf', 'jee-adv-p1-48-4444');
    expect(p1Forced.totalQuestions).toBe(48);
    expect(p1Forced.totalMarks).toBe(180);

    const p2Forced = parseLocalPaperInstructions([''], 52, 'p2-forced', 'scan.pdf', 'jee-adv-p2-54-4554');
    expect(p2Forced.totalQuestions).toBe(54);
    expect(p2Forced.totalMarks).toBe(180);
  });
});
