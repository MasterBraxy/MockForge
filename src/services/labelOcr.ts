import { createWorker, PSM, type Worker } from 'tesseract.js';
import type { Mask } from './labelRecovery';

/** Black-on-white canvas of one label, upscaled to about 48px tall with a white border. */
export function maskToCanvas(mask: Mask): HTMLCanvasElement {
  const src = document.createElement('canvas');
  src.width = mask.width;
  src.height = mask.height;
  const sctx = src.getContext('2d')!;
  const img = sctx.createImageData(mask.width, mask.height);
  for (let i = 0; i < mask.bits.length; i++) {
    const v = mask.bits[i] ? 0 : 255;
    img.data.set([v, v, v, 255], i * 4);
  }
  sctx.putImageData(img, 0, 0);

  const k = 48 / mask.height;
  const pad = 24;
  const out = document.createElement('canvas');
  out.width = Math.ceil(mask.width * k) + pad * 2;
  out.height = 48 + pad * 2;
  const octx = out.getContext('2d')!;
  octx.fillStyle = '#fff';
  octx.fillRect(0, 0, out.width, out.height);
  octx.drawImage(src, pad, pad, mask.width * k, 48);
  return out;
}

/**
 * A separate worker, so the whitelist and PSM never leak into the main OCR worker.
 * Pass the SAME offline options (workerPath, corePath, langPath, ...) as the main worker.
 */
export async function createLabelWorker(
  options: Parameters<typeof createWorker>[2],
): Promise<Worker> {
  const worker = await createWorker('eng', 1, options);
  await worker.setParameters({
    tessedit_pageseg_mode: PSM.SINGLE_WORD,
    tessedit_char_whitelist: 'Q0123456789.',
  });
  return worker;
}
