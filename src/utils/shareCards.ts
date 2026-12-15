// ============================================================
// Shareable Question Card & Result Card Renderers + Clipboard
// Pure Canvas2D PNG rendering (2x Retina) + Ctrl+C shortcut guard
// ============================================================

import { AnswerKeyValue, PaperMetadata, QuestionResult, QuestionType, TestResult, UserResponse } from '../types';
import { getQuestionSubjectAndSection, getTargetTimeMs } from './testAnalytics';
import { formatOptionKeyDisplay, parseOptionKeyTokens } from './markingEngine';

export type QuestionDifficulty = 'EASY' | 'MEDIUM' | 'HARD';

export interface QuestionCardOptions {
  qResult: QuestionResult;
  paper: PaperMetadata;
  imageUrl: string | null;
  solutionText?: string | null;
  note: string;
  showAnswer: boolean;
  showMarkedStatus: boolean;
  showSolution: boolean;
  showDifficulty: boolean;
  showSubject: boolean;
}

export interface ResultCardToggles {
  showTitle: boolean;
  showGauge: boolean;
  showKpis: boolean;
  showSubjects: boolean;
  showPace: boolean;
  showQuestionMap: boolean;
}

export interface ResultCardOptions {
  result: TestResult;
  paper: PaperMetadata;
  caption: string;
  toggles: ResultCardToggles;
}

export interface ResultCardMetrics {
  accuracyPct: number;
  positiveMarksEarned: number;
  negativeMarksLost: number;
  unattemptedPct: number;
  avgSecPerQ: number;
  targetSecPerQ: number;
  timeOnWrongMs: number;
  wrongTimeSharePct: number;
  timeOnSkippedMs: number;
  subjects: Array<{
    name: string;
    score: number;
    maxScore: number;
    correct: number;
    incorrect: number;
    unattempted: number;
    accuracyPct: number;
    avgSecPerQ: number;
    timeSpentMs: number;
    pctOfMax: number;
    accentColor: string;
  }>;
}

// ---- Pure Formatters & Analytics Helpers (Unit Testable) ----

export function formatShortDuration(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m === 0) return `${s}s`;
  return `${m}m ${s}s`;
}

export function estimateQuestionDifficulty(
  qResult: Pick<QuestionResult, 'status' | 'timeSpentMs'>,
  targetMs: number,
  questionType: QuestionType
): QuestionDifficulty {
  const effectiveTarget = Math.max(30_000, targetMs);
  if (questionType === 'MULTI_CORRECT' || questionType === 'MATCHING_LIST') {
    if (qResult.timeSpentMs > effectiveTarget * 1.15 || qResult.status === 'INCORRECT') {
      return 'HARD';
    }
    return 'MEDIUM';
  }
  if (qResult.timeSpentMs > effectiveTarget * 1.35) {
    return 'HARD';
  }
  if (
    questionType === 'SINGLE_CORRECT' &&
    qResult.status === 'CORRECT' &&
    qResult.timeSpentMs >= 5_000 &&
    qResult.timeSpentMs <= effectiveTarget * 0.65
  ) {
    return 'EASY';
  }
  return 'MEDIUM';
}

function formatKeyText(val: AnswerKeyValue): string {
  if (typeof val === 'string') return val;
  if ('min' in val && 'max' in val) return `${val.min} - ${val.max}`;
  if ('values' in val) {
    return val.values.map((v) => (typeof v === 'number' ? String(v) : `${v.min}-${v.max}`)).join(' OR ');
  }
  return String(val);
}

function formatResponseText(resp?: UserResponse): string {
  if (!resp) return '—';
  if (resp.type === 'multi') return resp.values.length > 0 ? resp.values.join(', ') : '—';
  return resp.value.trim() ? resp.value : '—';
}

export function computeResultCardMetrics(
  result: TestResult,
  paper: PaperMetadata
): ResultCardMetrics {
  const totalQ = Math.max(1, paper.totalQuestions || result.questions.length);
  const attempted = Math.max(0, result.correct + result.partial + result.incorrect);
  const accuracyPct = attempted > 0 ? Math.round((result.correct / attempted) * 100) : 0;

  const positiveMarksEarned = result.questions
    .filter((q) => q.marksAwarded > 0)
    .reduce((sum, q) => sum + q.marksAwarded, 0);
  const negativeMarksLost = result.questions
    .filter((q) => q.marksAwarded < 0)
    .reduce((sum, q) => sum + Math.abs(q.marksAwarded), 0);

  const unattemptedPct = Math.round((result.unattempted / totalQ) * 100);
  const avgSecPerQ = Math.round(result.totalTimeMs / 1000 / totalQ);
  const targetSecPerQ = Math.round(getTargetTimeMs(paper) / 1000);

  const timeOnWrongMs = result.questions
    .filter((q) => q.status === 'INCORRECT')
    .reduce((s, q) => s + q.timeSpentMs, 0);
  const wrongTimeSharePct =
    result.totalTimeMs > 0 ? Math.round((timeOnWrongMs / result.totalTimeMs) * 100) : 0;
  const timeOnSkippedMs = result.questions
    .filter((q) => q.status === 'UNATTEMPTED')
    .reduce((s, q) => s + q.timeSpentMs, 0);

  const subjectAccentMap: Record<string, string> = {
    PHYSICS: '#38BDF8',
    CHEMISTRY: '#FBBF24',
    MATHEMATICS: '#A78BFA',
  };

  const subjects = result.subjects.map((sub) => {
    const subAttempted = sub.correct + sub.partial + sub.incorrect;
    const subAcc = subAttempted > 0 ? Math.round((sub.correct / subAttempted) * 100) : 0;
    const qInSub = result.questions.filter(
      (q) => getQuestionSubjectAndSection(q.qNum, paper).subjectName === sub.subjectName
    ).length;
    const subAvgSec = qInSub > 0 ? Math.round(sub.timeSpentMs / 1000 / qInSub) : 0;
    const pctOfMax = sub.maxScore > 0 ? Math.max(0, Math.min(100, Math.round((sub.score / sub.maxScore) * 100))) : 0;

    return {
      name: sub.subjectName,
      score: sub.score,
      maxScore: sub.maxScore,
      correct: sub.correct,
      incorrect: sub.incorrect,
      unattempted: sub.unattempted,
      accuracyPct: subAcc,
      avgSecPerQ: subAvgSec,
      timeSpentMs: sub.timeSpentMs,
      pctOfMax,
      accentColor: subjectAccentMap[sub.subjectName.toUpperCase()] ?? '#60A5FA',
    };
  });

  return {
    accuracyPct,
    positiveMarksEarned,
    negativeMarksLost,
    unattemptedPct,
    avgSecPerQ,
    targetSecPerQ,
    timeOnWrongMs,
    wrongTimeSharePct,
    timeOnSkippedMs,
    subjects,
  };
}

/**
 * Pure predicate deciding whether Ctrl+C / Cmd+C inside an open Card modal
 * should copy the card image instead of copying selected/focused input text.
 */
export function shouldHandleCardCopyShortcut(e: {
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  key: string;
  targetTagName?: string;
  isContentEditable?: boolean;
  selectedText?: string;
}): boolean {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return false;
  if (e.key.toLowerCase() !== 'c') return false;
  const tag = (e.targetTagName ?? '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.isContentEditable) {
    return false;
  }
  if (e.selectedText && e.selectedText.trim().length > 0) {
    return false;
  }
  return true;
}

export function buildQuestionCardText(opts: QuestionCardOptions): string {
  const { subjectName, section } = getQuestionSubjectAndSection(opts.qResult.qNum, opts.paper);
  const qType = section?.questionType ?? 'SINGLE_CORRECT';
  const diff = estimateQuestionDifficulty(opts.qResult, getTargetTimeMs(opts.paper), qType);
  const keyLabel =
    qType !== 'NUMERICAL' && opts.qResult.status !== 'BONUS'
      ? formatOptionKeyDisplay(opts.qResult.officialAnswer)
      : formatKeyText(opts.qResult.officialAnswer);

  const lines: string[] = [
    `MockForge Question Card — ${opts.paper.title}`,
    `Question: Q${opts.qResult.qNum}${opts.showSubject ? ` · ${subjectName}` : ''}${opts.showDifficulty ? ` · ${diff}` : ''}`,
  ];
  if (opts.showMarkedStatus) {
    const marksStr = opts.qResult.marksAwarded > 0 ? `+${opts.qResult.marksAwarded}` : `${opts.qResult.marksAwarded}`;
    lines.push(`Status: ${opts.qResult.status} (${marksStr}) · Time: ${formatShortDuration(opts.qResult.timeSpentMs)}`);
  }
  if (opts.showAnswer) {
    lines.push(`Your Answer: ${formatResponseText(opts.qResult.userResponse)} | Official Key: ${keyLabel}`);
  }
  if (opts.note.trim()) {
    lines.push(`Note: ${opts.note.trim()}`);
  }
  if (opts.showSolution && opts.solutionText?.trim()) {
    lines.push('', 'Solution:', stripSolutionFormatting(opts.solutionText));
  }
  return lines.join('\n');
}

export function buildQuestionCardDeepLink(paperId: string, qNum: number): string {
  if (typeof window === 'undefined') return `#paper=${paperId}&q=${qNum}`;
  return `${window.location.origin}${window.location.pathname}#paper=${encodeURIComponent(paperId)}&q=${qNum}`;
}

export function buildResultCardText(opts: ResultCardOptions): string {
  const m = computeResultCardMetrics(opts.result, opts.paper);
  const lines: string[] = [
    `MockForge Result Card — ${opts.paper.title}`,
    `Score: ${opts.result.totalScore}/${opts.result.maxScore} (${m.accuracyPct}% Accuracy)`,
    `Correct: ${opts.result.correct} (+${m.positiveMarksEarned}) · Incorrect: ${opts.result.incorrect} (-${m.negativeMarksLost}) · Unattempted: ${opts.result.unattempted} · Time: ${formatShortDuration(opts.result.totalTimeMs)} (${m.avgSecPerQ}s/Q)`,
  ];
  if (opts.toggles.showSubjects && m.subjects.length > 0) {
    lines.push(
      'Subjects: ' +
        m.subjects.map((s) => `${titleCase(s.name)} ${s.score}/${s.maxScore} (${s.accuracyPct}% acc)`).join(' · ')
    );
  }
  if (opts.toggles.showPace) {
    lines.push(
      `Pace: ${m.avgSecPerQ}s/Q (Target ${m.targetSecPerQ}s/Q) · Wrong Time: ${formatShortDuration(m.timeOnWrongMs)} · Skipped Time: ${formatShortDuration(m.timeOnSkippedMs)}`
    );
  }
  if (opts.caption.trim()) {
    lines.push(`Note: ${opts.caption.trim()}`);
  }
  return lines.join('\n');
}

// ---- Clipboard & Download Helpers ----

export async function copyImageBlobToClipboard(blob: Blob): Promise<void> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.clipboard ||
    typeof navigator.clipboard.write !== 'function' ||
    typeof ClipboardItem === 'undefined'
  ) {
    throw new Error('Clipboard image copy is not supported in this browser context. Use Download PNG instead.');
  }
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
}

export async function copyTextToClipboard(text: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  document.body.removeChild(ta);
}

export function downloadBlobFile(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---- Canvas2D Drawing Utilities ----

function titleCase(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

function stripSolutionFormatting(raw: string): string {
  return raw
    .replace(/\$\$?/g, '')
    .replace(/\\(?:text|mathrm|mathbf)\{([^}]*)\}/g, '$1')
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '($1)/($2)')
    .replace(/\\ce\{([^}]*)\}/g, '$1')
    .replace(/\*\*/g, '')
    .replace(/\r/g, '')
    .trim();
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fillRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient
) {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

function strokeRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  stroke: string,
  lineWidth = 1
) {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, r);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
  ctx.restore();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 14
): string[] {
  const lines: string[] = [];
  const paragraphs = text.split('\n');
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      if (lines.length < maxLines) lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const test = `${current} ${words[i]}`;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        lines.push(current);
        current = words[i];
        if (lines.length >= maxLines) break;
      }
    }
    if (lines.length < maxLines) lines.push(current);
    if (lines.length >= maxLines) break;
  }
  if (lines.length === maxLines) {
    lines[maxLines - 1] = lines[maxLines - 1].replace(/\.*$/, '') + '…';
  }
  return lines;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Failed to export PNG image.'));
      },
      'image/png',
      1.0
    );
  });
}

function drawBrandBadge(ctx: CanvasRenderingContext2D, x: number, y: number) {
  const grad = ctx.createLinearGradient(x, y, x + 26, y + 26);
  grad.addColorStop(0, '#6C63FF');
  grad.addColorStop(1, '#2EC4B6');
  fillRoundRect(ctx, x, y, 26, 26, 7, grad);

  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 11px Inter, system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText('MF', x + 13, y + 13.5);
  ctx.restore();

  ctx.save();
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '800 15px Inter, system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('MockForge', x + 34, y + 13.5);
  ctx.restore();
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  bg: string,
  border: string,
  textColor: string,
  font = '700 11px Inter, system-ui, sans-serif'
): number {
  ctx.save();
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 20;
  const h = 24;
  fillRoundRect(ctx, x, y, w, h, 7, bg);
  strokeRoundRect(ctx, x, y, w, h, 7, border, 1);
  ctx.fillStyle = textColor;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(text, x + w / 2, y + h / 2 + 0.5);
  ctx.restore();
  return w;
}

// ---- Exported Canvas2D PNG Renderer 1: Question Card ----

export async function renderQuestionCardPng(opts: QuestionCardOptions): Promise<Blob> {
  const { qResult, paper, imageUrl, solutionText, note, showAnswer, showMarkedStatus, showSolution, showDifficulty, showSubject } =
    opts;
  const { subjectName, section } = getQuestionSubjectAndSection(qResult.qNum, paper);
  const qType = section?.questionType ?? 'SINGLE_CORRECT';
  const targetMs = getTargetTimeMs(paper);
  const difficulty = estimateQuestionDifficulty(qResult, targetMs, qType);

  let loadedImg: HTMLImageElement | null = null;
  if (imageUrl) {
    try {
      loadedImg = await loadImage(imageUrl);
    } catch {
      loadedImg = null;
    }
  }

  const cardW = 860;
  const pad = 28;
  const innerW = cardW - pad * 2;

  // Measure solution lines with temporary 2D context
  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d')!;
  mCtx.font = '500 13px Inter, system-ui, sans-serif';
  const cleanSol = showSolution && solutionText?.trim() ? stripSolutionFormatting(solutionText) : '';
  const solLines = cleanSol ? wrapTextLines(mCtx, cleanSol, innerW - 32, 12) : [];

  mCtx.font = '600 13px Inter, system-ui, sans-serif';
  const cleanNote = note.trim();
  const noteLines = cleanNote ? wrapTextLines(mCtx, cleanNote, innerW - 32, 3) : [];

  const imgBoxPad = 14;
  const imgMaxW = innerW - imgBoxPad * 2;
  const imgDrawW = loadedImg ? Math.min(imgMaxW, loadedImg.naturalWidth || imgMaxW) : imgMaxW;
  const aspect = loadedImg && loadedImg.naturalHeight > 0 ? loadedImg.naturalWidth / loadedImg.naturalHeight : 2.2;
  const imgDrawH = loadedImg ? Math.min(460, Math.max(96, Math.round(imgDrawW / aspect))) : 110;
  const imgCardH = imgDrawH + imgBoxPad * 2;

  // Calculate total card height dynamically
  let totalH = pad + 44; // header + divider
  if (showSubject || showAnswer || showMarkedStatus) totalH += 34;
  totalH += imgCardH + 16;
  totalH += 50; // Options or Numerical summary strip
  if (solLines.length > 0) totalH += 44 + solLines.length * 19 + 14;
  if (noteLines.length > 0) totalH += 24 + noteLines.length * 18 + 14;
  totalH += pad;

  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = cardW * scale;
  canvas.height = totalH * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  // Card dark background + subtle top sapphire glow
  const bgGrad = ctx.createLinearGradient(0, 0, 0, totalH);
  bgGrad.addColorStop(0, '#0B1120');
  bgGrad.addColorStop(0.35, '#090D16');
  bgGrad.addColorStop(1, '#07090E');
  fillRoundRect(ctx, 0, 0, cardW, totalH, 20, bgGrad);
  strokeRoundRect(ctx, 0.5, 0.5, cardW - 1, totalH - 1, 20, '#1E293B', 1.2);

  // Header row
  let curY = pad;
  drawBrandBadge(ctx, pad, curY);

  ctx.save();
  ctx.font = '600 13px Inter, system-ui, sans-serif';
  const brandEndW = 128;
  ctx.fillStyle = '#94A3B8';
  ctx.textBaseline = 'middle';
  const truncatedTitle =
    paper.title.length > 36 ? paper.title.slice(0, 35) + '…' : paper.title;
  ctx.fillText(`|  ${truncatedTitle}`, pad + brandEndW, curY + 13.5);
  const afterTitleX = pad + brandEndW + ctx.measureText(`|  ${truncatedTitle}`).width + 10;
  ctx.restore();

  drawPill(ctx, afterTitleX, curY + 1, `Q${qResult.qNum}`, '#171C2B', '#2A3248', '#CBD5E1', '700 11px ui-monospace, monospace');

  // Right-aligned Difficulty & Status pills
  let rightCursor = cardW - pad;
  if (showDifficulty) {
    const diffStyle =
      difficulty === 'EASY'
        ? { bg: '#052E24', border: '#10B98166', fg: '#34D399' }
        : difficulty === 'HARD'
        ? { bg: '#3B0D18', border: '#F43F5E66', fg: '#FDA4AF' }
        : { bg: '#332207', border: '#F59E0B66', fg: '#FBBF24' };
    ctx.save();
    ctx.font = '800 11px Inter, system-ui, sans-serif';
    const dw = Math.ceil(ctx.measureText(difficulty).width) + 20;
    ctx.restore();
    rightCursor -= dw;
    drawPill(ctx, rightCursor, curY + 1, difficulty, diffStyle.bg, diffStyle.border, diffStyle.fg, '800 11px Inter, sans-serif');
    rightCursor -= 8;
  }

  if (showMarkedStatus) {
    const mStr = `${qResult.status} (${qResult.marksAwarded > 0 ? '+' : ''}${qResult.marksAwarded})`;
    const stStyle =
      qResult.status === 'CORRECT' || qResult.status === 'BONUS'
        ? { bg: '#063325', border: '#10B98166', fg: '#34D399' }
        : qResult.status === 'PARTIAL'
        ? { bg: '#082A3E', border: '#38BDF866', fg: '#7DD3FC' }
        : qResult.status === 'INCORRECT'
        ? { bg: '#3B0D18', border: '#F43F5E66', fg: '#FDA4AF' }
        : { bg: '#181C26', border: '#334155', fg: '#94A3B8' };
    ctx.save();
    ctx.font = '800 10px Inter, system-ui, sans-serif';
    const sw = Math.ceil(ctx.measureText(mStr).width) + 20;
    ctx.restore();
    drawPill(ctx, rightCursor - sw, curY + 1, mStr, stStyle.bg, stStyle.border, stStyle.fg, '800 10px Inter, sans-serif');
  }

  curY += 36;
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(pad, curY, innerW, 1);
  curY += 12;

  // Subject & Answer status line
  if (showSubject || showAnswer || showMarkedStatus) {
    let leftX = pad;
    if (showSubject) {
      ctx.save();
      ctx.font = '800 11px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#60A5FA';
      ctx.textBaseline = 'middle';
      ctx.fillText(subjectName.toUpperCase(), leftX, curY + 10);
      leftX += ctx.measureText(subjectName.toUpperCase()).width + 16;
      ctx.restore();
    }
    if (showAnswer) {
      const officialLbl =
        qType !== 'NUMERICAL' && qResult.status !== 'BONUS'
          ? formatOptionKeyDisplay(qResult.officialAnswer)
          : formatKeyText(qResult.officialAnswer);
      const ansText = `Your Answer: ${formatResponseText(qResult.userResponse)}   →   Correct Key: ${officialLbl}`;
      ctx.save();
      ctx.font = '700 12px ui-monospace, monospace';
      ctx.fillStyle = '#E2E8F0';
      ctx.textBaseline = 'middle';
      ctx.fillText(ansText, leftX, curY + 10);
      ctx.restore();
    }
    curY += 30;
  }

  // Question Image White Box
  fillRoundRect(ctx, pad, curY, innerW, imgCardH, 14, '#FFFFFF');
  if (loadedImg) {
    const dx = pad + Math.round((innerW - imgDrawW) / 2);
    const dy = curY + imgBoxPad;
    ctx.drawImage(loadedImg, dx, dy, imgDrawW, imgDrawH);
  } else {
    ctx.save();
    ctx.fillStyle = '#64748B';
    ctx.font = '600 14px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`Question ${qResult.qNum} preview`, pad + innerW / 2, curY + imgCardH / 2);
    ctx.restore();
  }
  curY += imgCardH + 16;

  // Options Row (A/B/C/D or Numerical Result Strip)
  const officialTokens = qType !== 'NUMERICAL' ? parseOptionKeyTokens(qResult.officialAnswer) : [];
  const userTokens =
    qResult.userResponse?.type === 'single'
      ? qResult.userResponse.value
        ? [qResult.userResponse.value]
        : []
      : qResult.userResponse?.type === 'multi'
      ? qResult.userResponse.values
      : [];

  if (qType !== 'NUMERICAL') {
    const gap = 12;
    const optW = (innerW - gap * 3) / 4;
    const optH = 38;
    ['A', 'B', 'C', 'D'].forEach((letter, idx) => {
      const ox = pad + idx * (optW + gap);
      const isOff = officialTokens.includes(letter);
      const isUser = userTokens.includes(letter);
      const bg = showAnswer && isOff
        ? '#052E24'
        : showAnswer && isUser && !isOff
        ? '#3B0D18'
        : '#111623';
      const border = showAnswer && isOff
        ? '#10B98199'
        : showAnswer && isUser && !isOff
        ? '#F43F5E99'
        : '#222A3C';
      const badgeBg = showAnswer && isOff ? '#10B981' : showAnswer && isUser && !isOff ? '#F43F5E' : '#262F44';
      const badgeFg = showAnswer && isOff ? '#022C22' : '#F8FAFC';

      fillRoundRect(ctx, ox, curY, optW, optH, 10, bg);
      strokeRoundRect(ctx, ox, curY, optW, optH, 10, border, 1);
      fillRoundRect(ctx, ox + 9, curY + 7, 24, 24, 6, badgeBg);

      ctx.save();
      ctx.font = '800 12px ui-monospace, monospace';
      ctx.fillStyle = badgeFg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(letter, ox + 21, curY + 19.5);

      ctx.textAlign = 'left';
      ctx.font = '600 12px Inter, sans-serif';
      ctx.fillStyle = showAnswer && isOff ? '#6EE7B7' : '#CBD5E1';
      ctx.fillText(`${idx + 1}`, ox + 42, curY + 19.5);
      ctx.restore();
    });
  } else {
    const numH = 38;
    fillRoundRect(ctx, pad, curY, innerW, numH, 10, '#111623');
    strokeRoundRect(ctx, pad, curY, innerW, numH, 10, '#222A3C', 1);
    ctx.save();
    ctx.font = '700 12px ui-monospace, monospace';
    ctx.fillStyle = '#94A3B8';
    ctx.textBaseline = 'middle';
    const text = showAnswer
      ? `Numerical Answer  ·  Your Value: ${formatResponseText(qResult.userResponse)}   |   Official Key: ${formatKeyText(qResult.officialAnswer)}`
      : `Numerical Type Question  ·  Q${qResult.qNum}`;
    ctx.fillText(text, pad + 14, curY + 19.5);
    ctx.restore();
  }
  curY += 50;

  // Optional Solution Box
  if (solLines.length > 0) {
    const solH = 36 + solLines.length * 19 + 12;
    fillRoundRect(ctx, pad, curY, innerW, solH, 12, '#0F1422');
    strokeRoundRect(ctx, pad, curY, innerW, solH, 12, '#22304D', 1);

    ctx.save();
    ctx.font = '800 11px Inter, sans-serif';
    ctx.fillStyle = '#38BDF8';
    ctx.fillText('SOLUTION BREAKDOWN', pad + 16, curY + 22);
    ctx.font = '500 13px Inter, system-ui, sans-serif';
    ctx.fillStyle = '#E2E8F0';
    solLines.forEach((line, idx) => {
      ctx.fillText(line, pad + 16, curY + 44 + idx * 19);
    });
    ctx.restore();
    curY += solH + 12;
  }

  // Optional User Note Box
  if (noteLines.length > 0) {
    const noteH = 18 + noteLines.length * 18 + 10;
    fillRoundRect(ctx, pad, curY, innerW, noteH, 10, '#141927');
    strokeRoundRect(ctx, pad, curY, innerW, noteH, 10, '#334155', 1);
    ctx.save();
    ctx.font = '600 13px Inter, system-ui, sans-serif';
    ctx.fillStyle = '#FCD34D';
    noteLines.forEach((line, idx) => {
      ctx.fillText((idx === 0 ? '📝 ' : '') + line, pad + 14, curY + 20 + idx * 18);
    });
    ctx.restore();
  }

  return canvasToPngBlob(canvas);
}

// ---- Exported Canvas2D PNG Renderer 2: Share Result Card ----

export async function renderResultCardPng(opts: ResultCardOptions): Promise<Blob> {
  const { result, paper, caption, toggles } = opts;
  const metrics = computeResultCardMetrics(result, paper);
  const totalQ = Math.max(1, paper.totalQuestions || result.questions.length);

  const cardW = 920;
  const pad = 32;
  const innerW = cardW - pad * 2;

  const hasCaption = Boolean(caption.trim());
  const mapRows = toggles.showQuestionMap ? Math.ceil(result.questions.length / 22) : 0;
  const mapH = toggles.showQuestionMap ? 44 + mapRows * 30 + 16 : 0;

  let totalH = pad;
  if (toggles.showTitle || hasCaption) totalH += (toggles.showTitle ? 56 : 0) + (hasCaption ? 34 : 0) + 14;
  if (toggles.showGauge) totalH += 210 + 18;
  if (toggles.showKpis) totalH += 108 + 16;
  if (toggles.showSubjects) totalH += 126 + 16;
  if (toggles.showPace) totalH += 106 + 16;
  if (toggles.showQuestionMap) totalH += mapH + 12;
  totalH = Math.max(220, totalH + pad - 6);

  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = cardW * scale;
  canvas.height = totalH * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  const bgGrad = ctx.createLinearGradient(0, 0, 0, totalH);
  bgGrad.addColorStop(0, '#0B1222');
  bgGrad.addColorStop(0.28, '#080B13');
  bgGrad.addColorStop(1, '#06080D');
  fillRoundRect(ctx, 0, 0, cardW, totalH, 22, bgGrad);
  strokeRoundRect(ctx, 0.5, 0.5, cardW - 1, totalH - 1, 22, '#1E293B', 1.2);

  let curY = pad;

  // 1. Header / Title + Caption
  if (toggles.showTitle || hasCaption) {
    if (toggles.showTitle) {
      ctx.save();
      ctx.font = '800 20px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#F8FAFC';
      const title = paper.title.length > 52 ? paper.title.slice(0, 51) + '…' : paper.title;
      ctx.fillText(title, pad, curY + 20);

      ctx.font = '500 12px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(`${totalQ} Questions · ${result.maxScore} Marks · ${paper.examType.replace('_', ' ')}`, pad, curY + 42);
      ctx.restore();

      drawBrandBadge(ctx, cardW - pad - 122, curY + 4);
      curY += 56;
    } else {
      drawBrandBadge(ctx, cardW - pad - 122, curY);
    }

    if (hasCaption) {
      fillRoundRect(ctx, pad, curY, innerW, 28, 8, '#11192D');
      strokeRoundRect(ctx, pad, curY, innerW, 28, 8, '#263452', 1);
      ctx.save();
      ctx.font = '600 12px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#7DD3FC';
      ctx.textBaseline = 'middle';
      ctx.fillText(caption.trim().slice(0, 110), pad + 12, curY + 14.5);
      ctx.restore();
      curY += 34;
    }

    curY += 14;
  }

  // 2. Score Gauge Section
  if (toggles.showGauge) {
    const gaugeBoxW = 290;
    const gaugeBoxH = 166;
    const gaugeBoxX = Math.round((cardW - gaugeBoxW) / 2);

    const gCardGrad = ctx.createRadialGradient(
      cardW / 2,
      curY + 40,
      10,
      cardW / 2,
      curY + 80,
      180
    );
    gCardGrad.addColorStop(0, '#0F244A');
    gCardGrad.addColorStop(1, '#090E1B');
    fillRoundRect(ctx, gaugeBoxX, curY, gaugeBoxW, gaugeBoxH, 16, gCardGrad);
    strokeRoundRect(ctx, gaugeBoxX, curY, gaugeBoxW, gaugeBoxH, 16, '#1E2D4A', 1);

    // Arc Gauge
    const cx = cardW / 2;
    const cy = curY + 98;
    const r = 64;
    const startRad = (145 * Math.PI) / 180;
    const endRad = (395 * Math.PI) / 180;
    const pct = result.maxScore > 0 ? Math.max(0.02, Math.min(1, result.totalScore / result.maxScore)) : 0;
    const valRad = startRad + (endRad - startRad) * pct;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, startRad, endRad);
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.stroke();

    const arcGrad = ctx.createLinearGradient(cx - r, cy, cx + r, cy);
    arcGrad.addColorStop(0, '#10B981');
    arcGrad.addColorStop(0.55, '#2EC4B6');
    arcGrad.addColorStop(1, '#38BDF8');
    ctx.beginPath();
    ctx.arc(cx, cy, r, startRad, valRad);
    ctx.strokeStyle = arcGrad;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Score & Accuracy text
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 34px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const scoreStr = String(result.totalScore);
    const maxStr = `/${result.maxScore}`;
    const totalScoreW = ctx.measureText(scoreStr).width;
    ctx.font = '700 13px Inter, sans-serif';
    const maxW = ctx.measureText(maxStr).width;

    const scoreLeft = cx - (totalScoreW + maxW + 4) / 2;
    ctx.textAlign = 'left';
    ctx.font = '900 34px Inter, system-ui, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(scoreStr, scoreLeft, cy - 2);
    ctx.font = '700 13px Inter, system-ui, sans-serif';
    ctx.fillStyle = '#94A3B8';
    ctx.fillText(maxStr, scoreLeft + totalScoreW + 4, cy + 5);

    ctx.textAlign = 'center';
    ctx.font = '700 10px Inter, sans-serif';
    ctx.fillStyle = '#CBD5E1';
    ctx.fillText(`${metrics.accuracyPct}% ACCURACY`, cx, cy + 28);
    ctx.restore();

    // Subject quick legend pills below gauge
    const pillGap = 12;
    const subChips = metrics.subjects.map((s) => ({
      text: `${titleCase(s.name)} ${s.score}/${s.maxScore} (${s.accuracyPct}%)`,
      color: s.accentColor,
    }));
    ctx.save();
    ctx.font = '700 11px Inter, sans-serif';
    const chipWidths = subChips.map((c) => ctx.measureText(c.text).width + 36);
    const totalChipW = chipWidths.reduce((a, b) => a + b, 0) + Math.max(0, chipWidths.length - 1) * pillGap;
    let cxStart = (cardW - totalChipW) / 2;
    const chipY = curY + gaugeBoxH + 14;
    subChips.forEach((chip, i) => {
      const w = chipWidths[i];
      fillRoundRect(ctx, cxStart, chipY, w, 26, 8, '#0E121D');
      strokeRoundRect(ctx, cxStart, chipY, w, 26, 8, '#1F2937', 1);
      ctx.beginPath();
      ctx.arc(cxStart + 13, chipY + 13, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = chip.color;
      ctx.fill();
      ctx.fillStyle = '#E2E8F0';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(chip.text, cxStart + 22, chipY + 13.5);
      cxStart += w + pillGap;
    });
    ctx.restore();

    curY += gaugeBoxH + 44 + 18;
  }

  // 3. KPI Cards
  if (toggles.showKpis) {
    const kpiCards = [
      {
        label: 'Correct',
        val: String(result.correct),
        sub: `(+${metrics.positiveMarksEarned} marks)`,
        bg0: '#062B20',
        bg1: '#0A0E15',
        border: '#10B98133',
      },
      ...(result.partial > 0
        ? [
            {
              label: 'Partial',
              val: String(result.partial),
              sub: 'Partial marks',
              bg0: '#08263C',
              bg1: '#0A0E15',
              border: '#38BDF833',
            },
          ]
        : []),
      {
        label: 'Incorrect',
        val: String(result.incorrect),
        sub: `(-${metrics.negativeMarksLost} marks)`,
        bg0: '#2E0D17',
        bg1: '#0A0E15',
        border: '#F43F5E33',
      },
      {
        label: 'Unattempted',
        val: String(result.unattempted),
        sub: `(${metrics.unattemptedPct}% of paper)`,
        bg0: '#131722',
        bg1: '#0B0D14',
        border: '#272E3F',
      },
      {
        label: 'Total Time',
        val: formatShortDuration(result.totalTimeMs),
        sub: `(${metrics.avgSecPerQ}s / Q)`,
        bg0: '#131722',
        bg1: '#0B0D14',
        border: '#272E3F',
      },
    ];
    const gap = 14;
    const w = (innerW - gap * (kpiCards.length - 1)) / kpiCards.length;
    const h = 108;

    kpiCards.forEach((k, idx) => {
      const kx = pad + idx * (w + gap);
      const grad = ctx.createLinearGradient(kx, curY, kx + w, curY + h);
      grad.addColorStop(0, k.bg0);
      grad.addColorStop(1, k.bg1);
      fillRoundRect(ctx, kx, curY, w, h, 14, grad);
      strokeRoundRect(ctx, kx, curY, w, h, 14, k.border, 1);

      ctx.save();
      ctx.font = '600 12px Inter, sans-serif';
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(k.label, kx + 16, curY + 26);

      ctx.font = '900 28px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(k.val, kx + 16, curY + 66);

      ctx.font = '600 11px Inter, sans-serif';
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(k.sub, kx + 16, curY + 90);
      ctx.restore();
    });
    curY += h + 16;
  }

  // 4. Subject Breakdown Cards
  if (toggles.showSubjects && metrics.subjects.length > 0) {
    const gap = 14;
    const cols = metrics.subjects.length;
    const w = (innerW - gap * (cols - 1)) / cols;
    const h = 126;

    metrics.subjects.forEach((sub, idx) => {
      const sx = pad + idx * (w + gap);
      fillRoundRect(ctx, sx, curY, w, h, 14, '#0D1019');
      strokeRoundRect(ctx, sx, curY, w, h, 14, '#1E2534', 1);

      ctx.save();
      ctx.font = '700 13px Inter, sans-serif';
      ctx.fillStyle = sub.accentColor;
      ctx.fillText(titleCase(sub.name), sx + 16, curY + 26);

      ctx.textAlign = 'right';
      ctx.font = '800 14px Inter, sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(`${sub.score}/${sub.maxScore}`, sx + w - 16, curY + 26);

      // Bar track + progress
      const barY = curY + 44;
      const barW = w - 32;
      fillRoundRect(ctx, sx + 16, barY, barW, 8, 4, '#182032');
      const fillW = Math.max(8, Math.round((sub.pctOfMax / 100) * barW));
      const bGrad = ctx.createLinearGradient(sx + 16, barY, sx + 16 + barW, barY);
      bGrad.addColorStop(0, '#10B981');
      bGrad.addColorStop(1, sub.accentColor);
      fillRoundRect(ctx, sx + 16, barY, fillW, 8, 4, bGrad);

      ctx.textAlign = 'left';
      ctx.font = '600 12px Inter, sans-serif';
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(`${sub.accuracyPct}% acc`, sx + 16, curY + 78);

      ctx.textAlign = 'right';
      ctx.fillText(`${sub.avgSecPerQ}s/Q`, sx + w - 16, curY + 78);

      ctx.textAlign = 'left';
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.fillStyle = '#34D399';
      ctx.fillText(`${sub.correct}C`, sx + 16, curY + 104);
      ctx.fillStyle = '#FB7185';
      ctx.fillText(`${sub.incorrect}W`, sx + 48, curY + 104);
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(`${sub.unattempted}S`, sx + 82, curY + 104);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(formatShortDuration(sub.timeSpentMs), sx + w - 16, curY + 104);
      ctx.restore();
    });
    curY += h + 16;
  }

  // 5. Time Wasted & Pace Cards
  if (toggles.showPace) {
    const gap = 14;
    const w = (innerW - gap * 2) / 3;
    const h = 106;
    const paceCards = [
      {
        title: 'ATTEMPT PACE',
        value: `${metrics.avgSecPerQ}s/Q`,
        sub: `Target: ${formatShortDuration(metrics.targetSecPerQ * 1000)}/Q`,
        titleColor: '#7DD3FC',
        valColor: '#FFFFFF',
        bg0: '#0C1423',
        border: '#1E2D4A',
      },
      {
        title: 'TIME ON WRONG ANSWERS',
        value: formatShortDuration(metrics.timeOnWrongMs),
        sub: `${metrics.wrongTimeSharePct}% of exam · ${result.incorrect} wrong`,
        titleColor: '#FDA4AF',
        valColor: '#FB7185',
        bg0: '#1D0F17',
        border: '#4C1D2D',
      },
      {
        title: 'TIME ON SKIPPED',
        value: formatShortDuration(metrics.timeOnSkippedMs),
        sub: `${result.unattempted} unattempted Qs`,
        titleColor: '#FDE68A',
        valColor: '#FBBF24',
        bg0: '#1B160D',
        border: '#453415',
      },
    ];

    paceCards.forEach((p, idx) => {
      const px = pad + idx * (w + gap);
      fillRoundRect(ctx, px, curY, w, h, 14, p.bg0);
      strokeRoundRect(ctx, px, curY, w, h, 14, p.border, 1);

      ctx.save();
      ctx.font = '800 10px Inter, sans-serif';
      ctx.fillStyle = p.titleColor;
      ctx.fillText(p.title, px + 16, curY + 26);

      ctx.font = '900 24px Inter, system-ui, sans-serif';
      ctx.fillStyle = p.valColor;
      ctx.fillText(p.value, px + 16, curY + 62);

      ctx.font = '500 11px Inter, sans-serif';
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(p.sub, px + 16, curY + 88);
      ctx.restore();
    });
    curY += h + 16;
  }

  // 6. Optional Question Map Grid
  if (toggles.showQuestionMap) {
    fillRoundRect(ctx, pad, curY, innerW, mapH, 14, '#0C0F18');
    strokeRoundRect(ctx, pad, curY, innerW, mapH, 14, '#1F2637', 1);

    ctx.save();
    ctx.font = '800 10px Inter, sans-serif';
    ctx.fillStyle = '#94A3B8';
    ctx.fillText('QUESTION MAP', pad + 16, curY + 24);

    const perRow = 22;
    const tileGap = 6;
    const tileW = Math.floor((innerW - 32 - tileGap * (perRow - 1)) / perRow);
    const tileH = 24;

    result.questions.forEach((q, idx) => {
      const row = Math.floor(idx / perRow);
      const col = idx % perRow;
      const tx = pad + 16 + col * (tileW + tileGap);
      const ty = curY + 38 + row * (tileH + tileGap);

      const colors =
        q.status === 'CORRECT' || q.status === 'BONUS'
          ? { bg: '#063B2A', border: '#10B98166', fg: '#6EE7B7' }
          : q.status === 'PARTIAL'
          ? { bg: '#082E4A', border: '#38BDF866', fg: '#7DD3FC' }
          : q.status === 'INCORRECT'
          ? { bg: '#3F0E1B', border: '#F43F5E66', fg: '#FDA4AF' }
          : { bg: '#161A25', border: '#273043', fg: '#94A3B8' };

      fillRoundRect(ctx, tx, ty, tileW, tileH, 6, colors.bg);
      strokeRoundRect(ctx, tx, ty, tileW, tileH, 6, colors.border, 1);

      ctx.font = '700 10px ui-monospace, monospace';
      ctx.fillStyle = colors.fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(q.qNum), tx + tileW / 2, ty + tileH / 2 + 0.5);
    });
    ctx.restore();
  }

  return canvasToPngBlob(canvas);
}
