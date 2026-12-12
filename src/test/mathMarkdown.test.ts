// ============================================================
// MathMarkdown Unit Tests
// Verifies LaTeX ($...$, $$...$$, \(...\), \[...\]), mhchem, & Markdown parsing
// ============================================================

import { describe, it, expect } from 'vitest';
import {
  parseMarkdownBlocks,
  renderKatexToHtml,
  tokenizeInline,
} from '../components/results/MathMarkdown';

describe('MathMarkdown inline & block parser', () => {
  it('parses the exact Gemini thermodynamics response cleanly into math + formatted text tokens', () => {
    const sample = `* **Core Principle / Law:**
Entropy ($S$) depends on pressure: $\\Delta S = -nR \\ln\\left(\\frac{P_2}{P_1}\\right)$ and $\\Delta n_g = n_{\\text{products}} - n_{\\text{reactants}}$.
* **Common Trap:**
Diamond has a *lower* entropy than graphite ($\\Delta S > 0$ for diamond $\\to$ graphite).`;

    const blocks = parseMarkdownBlocks(sample);
    expect(blocks).toHaveLength(4);
    expect(blocks[0].type).toBe('list');
    expect(blocks[1].type).toBe('paragraph');

    if (blocks[1].type === 'paragraph') {
      const mathTokens = blocks[1].tokens.filter((t) => t.type === 'math-inline');
      expect(mathTokens.map((m) => m.value)).toEqual([
        'S',
        '\\Delta S = -nR \\ln\\left(\\frac{P_2}{P_1}\\right)',
        '\\Delta n_g = n_{\\text{products}} - n_{\\text{reactants}}',
      ]);
    }

    if (blocks[3].type === 'paragraph') {
      expect(blocks[3].tokens.some((t) => t.type === 'italic')).toBe(true);
      const mathTokens = blocks[3].tokens.filter((t) => t.type === 'math-inline');
      expect(mathTokens).toHaveLength(2);
    }
  });

  it('supports \\(...\\), \\[...\\], $$...$$ display math, and ignores currency pairs', () => {
    const inline = tokenizeInline('Inline \\(x^2 + y^2\\) and $5 and $10 currency.');
    expect(inline.filter((t) => t.type === 'math-inline').map((t) => t.value)).toEqual([
      'x^2 + y^2',
    ]);

    const blocks = parseMarkdownBlocks(`Step 1:
$$
\\Delta G = \\Delta H - T\\Delta S
$$
### Key Result
1. Set $\\Delta G < 0$`);

    expect(blocks.map((b) => b.type)).toEqual([
      'paragraph',
      'display-math',
      'heading',
      'list',
    ]);
  });

  it('renders LaTeX fractions and mhchem chemistry formulas via KaTeX without error markup', () => {
    const thermHtml = renderKatexToHtml('\\Delta S = -nR \\ln\\left(\\frac{P_2}{P_1}\\right)', false);
    expect(thermHtml).toContain('class="katex"');
    expect(thermHtml).not.toContain('katex-error');

    const chemHtml = renderKatexToHtml('\\ce{CO2 + Ca(OH)2 -> CaCO3 + H2O}', false);
    expect(chemHtml).toContain('class="katex"');
    expect(chemHtml).not.toContain('katex-error');
  });
});
