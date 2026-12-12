// ============================================================
// MathMarkdown — Safe Markdown + KaTeX LaTeX Renderer
// Converts AI solution Markdown (**bold**, *italic*, `code`,
// bullets, headings) & LaTeX ($...$, $$...$$, \(...\), \[...\])
// into formatted React elements & crisp typeset equations.
// ============================================================

import React from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import 'katex/contrib/mhchem';

export type InlineToken =
  | { type: 'text'; value: string }
  | { type: 'math-inline'; value: string }
  | { type: 'math-display'; value: string }
  | { type: 'bold'; children: InlineToken[] }
  | { type: 'italic'; children: InlineToken[] }
  | { type: 'code'; value: string };

export type BlockNode =
  | { type: 'heading'; level: number; tokens: InlineToken[] }
  | { type: 'display-math'; value: string }
  | {
      type: 'list';
      ordered: boolean;
      items: Array<{ indent: number; number?: string; tokens: InlineToken[] }>;
    }
  | { type: 'paragraph'; tokens: InlineToken[] };

export function renderKatexToHtml(latex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(latex.trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return latex;
  }
}

/**
 * Tokenizes inline LaTeX delimiters (`$$...$$`, `\[...\]`, `\(...\)`, `$...$`)
 * BEFORE bold/italic/code so subscripts (`n_{\text{products}}`) or math operators (`a * b`)
 * inside math are never mangled as Markdown formatting.
 */
export function tokenizeInline(input: string, depth = 0): InlineToken[] {
  if (!input) return [];
  if (depth > 4) return [{ type: 'text', value: input }];

  const tokens: InlineToken[] = [];
  let i = 0;
  let textBuf = '';

  const flushText = () => {
    if (textBuf) {
      tokens.push({ type: 'text', value: textBuf.replace(/\\\$/g, '$') });
      textBuf = '';
    }
  };

  while (i < input.length) {
    // 1. Escaped \$ in prose
    if (input[i] === '\\' && input[i + 1] === '$') {
      textBuf += '\\$';
      i += 2;
      continue;
    }

    // 2. Display math $$...$$
    if (input[i] === '$' && input[i + 1] === '$') {
      const closeIdx = input.indexOf('$$', i + 2);
      if (closeIdx !== -1) {
        flushText();
        tokens.push({
          type: 'math-display',
          value: input.slice(i + 2, closeIdx).trim(),
        });
        i = closeIdx + 2;
        continue;
      }
    }

    // 3. Display math \[...\]
    if (input[i] === '\\' && input[i + 1] === '[') {
      const closeIdx = input.indexOf('\\]', i + 2);
      if (closeIdx !== -1) {
        flushText();
        tokens.push({
          type: 'math-display',
          value: input.slice(i + 2, closeIdx).trim(),
        });
        i = closeIdx + 2;
        continue;
      }
    }

    // 4. Inline math \(...\)
    if (input[i] === '\\' && input[i + 1] === '(') {
      const closeIdx = input.indexOf('\\)', i + 2);
      if (closeIdx !== -1) {
        flushText();
        tokens.push({
          type: 'math-inline',
          value: input.slice(i + 2, closeIdx).trim(),
        });
        i = closeIdx + 2;
        continue;
      }
    }

    // 5. Inline math $...$ (avoid false matching prose currency like "$5 and $10")
    if (input[i] === '$' && input[i + 1] !== '$') {
      let closeIdx = -1;
      for (let j = i + 1; j < input.length; j++) {
        if (input[j] === '\n') break;
        if (input[j] === '\\') {
          j++;
          continue;
        }
        if (input[j] === '$') {
          closeIdx = j;
          break;
        }
      }
      if (closeIdx > i + 1) {
        const expr = input.slice(i + 1, closeIdx);
        const charAfterClose = input[closeIdx + 1] ?? '';
        const looksLikeCurrencyPair =
          /^\d[\d,.\s]*(?:and|to|or)\s*$/i.test(expr) && /\d/.test(charAfterClose);
        if (!looksLikeCurrencyPair && !/^\s+$/.test(expr)) {
          flushText();
          tokens.push({ type: 'math-inline', value: expr.trim() });
          i = closeIdx + 1;
          continue;
        }
      }
    }

    // 6. Inline code `...`
    if (input[i] === '`') {
      const closeIdx = input.indexOf('`', i + 1);
      if (closeIdx !== -1 && !input.slice(i + 1, closeIdx).includes('\n')) {
        flushText();
        tokens.push({ type: 'code', value: input.slice(i + 1, closeIdx) });
        i = closeIdx + 1;
        continue;
      }
    }

    // 7. Bold **...**
    if (input[i] === '*' && input[i + 1] === '*') {
      const closeIdx = input.indexOf('**', i + 2);
      if (closeIdx !== -1 && !input.slice(i + 2, closeIdx).includes('\n')) {
        flushText();
        tokens.push({
          type: 'bold',
          children: tokenizeInline(input.slice(i + 2, closeIdx), depth + 1),
        });
        i = closeIdx + 2;
        continue;
      }
    }

    // 8. Italic *...* (only outside words/spaces edge cases, avoid matching bare multiplication "3 * 4")
    if (input[i] === '*' && input[i + 1] !== '*' && !/\s/.test(input[i + 1] ?? ' ')) {
      let closeIdx = -1;
      for (let j = i + 1; j < input.length; j++) {
        if (input[j] === '\n') break;
        if (input[j] === '$' && input[j + 1] !== '$') {
          const mathEnd = input.indexOf('$', j + 1);
          if (mathEnd !== -1) {
            j = mathEnd;
            continue;
          }
        }
        if (
          input[j] === '*' &&
          input[j + 1] !== '*' &&
          !/\s/.test(input[j - 1] ?? ' ')
        ) {
          closeIdx = j;
          break;
        }
      }
      if (closeIdx > i + 1) {
        flushText();
        tokens.push({
          type: 'italic',
          children: tokenizeInline(input.slice(i + 1, closeIdx), depth + 1),
        });
        i = closeIdx + 1;
        continue;
      }
    }

    textBuf += input[i];
    i++;
  }

  flushText();
  return tokens;
}

export function parseMarkdownBlocks(rawText: string): BlockNode[] {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const blocks: BlockNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Multi-line or single-line display math $$...$$ or \[...\]
    if (trimmed.startsWith('$$') || trimmed.startsWith('\\[')) {
      const openDelim = trimmed.startsWith('$$') ? '$$' : '\\[';
      const closeDelim = openDelim === '$$' ? '$$' : '\\]';
      const afterOpen = trimmed.slice(openDelim.length);
      const sameLineClose = afterOpen.indexOf(closeDelim);

      if (sameLineClose !== -1 && afterOpen.slice(sameLineClose + closeDelim.length).trim() === '') {
        blocks.push({
          type: 'display-math',
          value: afterOpen.slice(0, sameLineClose).trim(),
        });
        i++;
        continue;
      }

      if (sameLineClose === -1) {
        const mathLines: string[] = [afterOpen];
        let closed = false;
        let j = i + 1;
        while (j < lines.length) {
          const cur = lines[j];
          const closeIdx = cur.indexOf(closeDelim);
          if (closeIdx !== -1) {
            mathLines.push(cur.slice(0, closeIdx));
            closed = true;
            j++;
            break;
          }
          mathLines.push(cur);
          j++;
        }
        if (closed) {
          blocks.push({
            type: 'display-math',
            value: mathLines.join('\n').trim(),
          });
          i = j;
          continue;
        }
      }
    }

    // Headings # .. ####
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length,
        tokens: tokenizeInline(headingMatch[2]),
      });
      i++;
      continue;
    }

    // Unordered or Ordered Lists
    const bulletRe = /^(\s*)[*\-•]\s+(.+)$/;
    const orderedRe = /^(\s*)(\d+)[.)]\s+(.+)$/;

    if (bulletRe.test(rawLine) || orderedRe.test(rawLine)) {
      const isOrdered = orderedRe.test(rawLine);
      const items: Array<{ indent: number; number?: string; tokens: InlineToken[] }> = [];

      while (i < lines.length) {
        const cur = lines[i];
        const bMatch = cur.match(bulletRe);
        const oMatch = cur.match(orderedRe);
        if (!isOrdered && bMatch) {
          items.push({
            indent: bMatch[1].length >= 2 ? 1 : 0,
            tokens: tokenizeInline(bMatch[2]),
          });
          i++;
        } else if (isOrdered && oMatch) {
          items.push({
            indent: oMatch[1].length >= 2 ? 1 : 0,
            number: oMatch[2],
            tokens: tokenizeInline(oMatch[3]),
          });
          i++;
        } else {
          break;
        }
      }

      blocks.push({ type: 'list', ordered: isOrdered, items });
      continue;
    }

    // Normal paragraph (combine adjacent non-empty prose lines unless list/heading/math starts)
    const paraLines: string[] = [trimmed];
    i++;
    while (i < lines.length) {
      const nextRaw = lines[i];
      const nextTrim = nextRaw.trim();
      if (
        !nextTrim ||
        nextTrim.startsWith('$$') ||
        nextTrim.startsWith('\\[') ||
        /^#{1,4}\s+/.test(nextTrim) ||
        bulletRe.test(nextRaw) ||
        orderedRe.test(nextRaw)
      ) {
        break;
      }
      paraLines.push(nextTrim);
      i++;
    }

    blocks.push({
      type: 'paragraph',
      tokens: tokenizeInline(paraLines.join(' ')),
    });
  }

  return blocks;
}

function renderInlineNodes(tokens: InlineToken[], keyPrefix: string): React.ReactNode {
  return tokens.map((tok, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (tok.type) {
      case 'text':
        return <React.Fragment key={key}>{tok.value}</React.Fragment>;
      case 'code':
        return (
          <code
            key={key}
            className="px-1.5 py-0.5 rounded bg-zinc-800/90 border border-zinc-700/70 font-mono text-[11px] text-sky-300"
          >
            {tok.value}
          </code>
        );
      case 'bold':
        return (
          <strong key={key} className="font-bold text-white">
            {renderInlineNodes(tok.children, key)}
          </strong>
        );
      case 'italic':
        return (
          <em key={key} className="italic text-zinc-200">
            {renderInlineNodes(tok.children, key)}
          </em>
        );
      case 'math-inline':
        return (
          <span
            key={key}
            className="inline-block align-baseline mx-0.5 text-zinc-100"
            dangerouslySetInnerHTML={{ __html: renderKatexToHtml(tok.value, false) }}
          />
        );
      case 'math-display':
        return (
          <span
            key={key}
            className="block my-1.5 text-zinc-100 overflow-x-auto"
            dangerouslySetInnerHTML={{ __html: renderKatexToHtml(tok.value, true) }}
          />
        );
    }
  });
}

export default function MathMarkdown({ content }: { content: string }) {
  const blocks = React.useMemo(() => parseMarkdownBlocks(content), [content]);

  return (
    <div className="space-y-2.5 text-xs sm:text-[13px] text-zinc-300 leading-relaxed">
      {blocks.map((block, bIdx) => {
        if (block.type === 'display-math') {
          return (
            <div
              key={bIdx}
              className="rounded-lg bg-zinc-900/60 border border-zinc-800/80 px-3 py-2 text-zinc-100 overflow-x-auto"
              dangerouslySetInnerHTML={{
                __html: renderKatexToHtml(block.value, true),
              }}
            />
          );
        }

        if (block.type === 'heading') {
          return (
            <h4 key={bIdx} className="font-bold text-white text-xs sm:text-sm pt-1">
              {renderInlineNodes(block.tokens, `h-${bIdx}`)}
            </h4>
          );
        }

        if (block.type === 'list') {
          return (
            <ul key={bIdx} className="space-y-1.5">
              {block.items.map((item, idx) => (
                <li
                  key={idx}
                  className={`flex items-start gap-2 ${
                    item.indent > 0 ? 'pl-4 text-zinc-300' : ''
                  }`}
                >
                  <span
                    className={`flex-shrink-0 font-bold ${
                      block.ordered
                        ? 'text-sky-400 font-mono text-[11px] pt-0.5'
                        : item.indent > 0
                        ? 'text-zinc-500 pt-0.5'
                        : 'text-sky-400 pt-0.5'
                    }`}
                  >
                    {block.ordered ? `${item.number}.` : item.indent > 0 ? '◦' : '•'}
                  </span>
                  <div className="flex-1 min-w-0">
                    {renderInlineNodes(item.tokens, `l-${bIdx}-${idx}`)}
                  </div>
                </li>
              ))}
            </ul>
          );
        }

        return (
          <p key={bIdx} className="leading-relaxed">
            {renderInlineNodes(block.tokens, `p-${bIdx}`)}
          </p>
        );
      })}
    </div>
  );
}
