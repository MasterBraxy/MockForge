// ============================================================
// Shared Paper Import & Processing Workflow
// Used by both Homepage UploadSection and TestsView "Attach PDF"
// ============================================================

import { v4 as uuidv4 } from 'uuid';
import { AppSettings, PaperMetadata } from '../types';
import { slicePDFWithGeminiVision, sliceImagesToQuestions, recoverMissingQuestionsWithAi } from './pdfSlicer';
import { UploadPaperPresetId, findRepairTargetQNums } from './localPaperParser';
export { findRepairTargetQNums };
import {
  saveConstantsImage,
  savePaper,
  savePaperPdf,
  saveQuestionImagesBatch,
} from './dbService';
import { importPaperPack } from './starterPapers';

export interface ProcessPaperCallbacks {
  onStart: (initialMsg: string) => void;
  onProgress: (pct: number, msg: string) => void;
  onComplete: (paper: PaperMetadata, nextView: 'PRE_TEST_REVIEW' | 'TESTS') => void;
  onError: (msg: string) => void;
}

export async function processUploadedFiles(
  fileList: FileList | File[],
  settings: AppSettings,
  options: {
    useAiVision: boolean;
    preferredPresetId?: UploadPaperPresetId;
    autoFixWithAi?: boolean;
    targetUpcomingPaper?: PaperMetadata;
    destinationAfterSlice?: 'PRE_TEST_REVIEW' | 'TESTS';
  },
  callbacks: ProcessPaperCallbacks
): Promise<void> {
  const files = Array.from(fileList);
  if (files.length === 0) return;

  // Support portable .mockforge.json test pack import
  const packFile = files.find((f) => f.name.toLowerCase().endsWith('.mockforge.json') || f.name.toLowerCase().endsWith('.json'));
  if (packFile) {
    callbacks.onStart('Importing MockForge test pack…');
    try {
      const meta = await importPaperPack(packFile);
      callbacks.onProgress(100, `Imported "${meta.title}" into Tests database!`);
      callbacks.onComplete(meta, 'TESTS');
    } catch (err) {
      callbacks.onError(err instanceof Error ? err.message : String(err));
    }
    return;
  }

  const pdfFile = files.find(
    (f) => f.name.toLowerCase().endsWith('.pdf') || f.type === 'application/pdf'
  );
  const imageFiles = files.filter(
    (f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic)$/i.test(f.name)
  );

  if (!pdfFile && imageFiles.length === 0) {
    callbacks.onError('Please upload a PDF file, phone photos (.jpg, .png, .webp), or a .mockforge.json test pack.');
    return;
  }

  callbacks.onStart(
    pdfFile
      ? 'Starting local PDF processing…'
      : `Loading ${imageFiles.length} phone photo(s)…`
  );

  try {
    const paperId = options.targetUpcomingPaper?.id ?? uuidv4();
    const result = pdfFile
      ? await (async () => {
          await savePaperPdf(paperId, pdfFile, pdfFile.name);
          return slicePDFWithGeminiVision(pdfFile, {
            paperId,
            fileName: pdfFile.name,
            apiKey: settings.geminiApiKey,
            model: settings.defaultModel,
            fallbackModel: settings.fallbackModel,
            useAiVision: options.useAiVision,
            preferredPresetId: options.preferredPresetId,
            onProgress: callbacks.onProgress,
          });
        })()
      : await (() => {
          const baseName =
            imageFiles.length === 1
              ? imageFiles[0].name.replace(/\.[^.]+$/, '')
              : `Photo Test (${imageFiles.length} pages)`;

          return sliceImagesToQuestions(imageFiles, {
            paperId,
            fileName: baseName,
            apiKey: settings.geminiApiKey,
            model: settings.defaultModel,
            fallbackModel: settings.fallbackModel,
            useAiVision: options.useAiVision,
            preferredPresetId: options.preferredPresetId,
            onProgress: callbacks.onProgress,
          });
        })();

    callbacks.onProgress(86, 'Saving question images to local database…');
    await saveQuestionImagesBatch(paperId, result.slices);

    if (result.constantsBlob) {
      await saveConstantsImage(paperId, result.constantsBlob);
    }

    const enrichedMeta: PaperMetadata = {
      ...result.metadata,
      id: paperId,
      title: options.targetUpcomingPaper?.title || result.metadata.title,
      scheduledFor: options.targetUpcomingPaper?.scheduledFor,
      sourceTag: options.targetUpcomingPaper?.sourceTag || detectSourceTag(pdfFile?.name || result.metadata.title),
      description: options.targetUpcomingPaper?.description,
      createdAt: options.targetUpcomingPaper?.createdAt ?? Date.now(),
      paperStatus: 'READY',
      isStarter: false,
    };

    callbacks.onProgress(89, 'Saving paper to Tests database…');
    await savePaper(enrichedMeta);

    // Hybrid Self-Healing: if any questions are missing vs expected preset/total OR flagged,
    // immediately run targeted page-level Gemini Vision repair right inside upload!
    let finalSlices = [...result.slices];
    let autoHealedCount = 0;
    const repairTargets = findRepairTargetQNums(enrichedMeta.totalQuestions, finalSlices);
    const shouldAutoHeal =
      Boolean(pdfFile) &&
      !options.useAiVision &&
      options.autoFixWithAi !== false &&
      Boolean(settings.geminiApiKey?.trim()) &&
      repairTargets.length > 0;

    if (shouldAutoHeal) {
      try {
        callbacks.onProgress(
          91,
          `Detected ${repairTargets.length} missing/flagged question(s) — auto-healing targeted pages with AI…`
        );
        const healRes = await recoverMissingQuestionsWithAi(
          enrichedMeta,
          repairTargets,
          finalSlices.map((s) => ({ qNum: s.qNum, sourcePages: s.sourcePages })),
          {
            apiKey: settings.geminiApiKey.trim(),
            model: settings.defaultModel,
            fallbackModel: settings.fallbackModel,
            onStatus: (msg) => callbacks.onProgress(94, msg),
          }
        );
        if (healRes.recoveredSlices.length > 0) {
          autoHealedCount = healRes.recoveredSlices.length;
          const merged = new Map(finalSlices.map((s) => [s.qNum, s]));
          for (const sl of healRes.recoveredSlices) {
            merged.set(sl.qNum, { ...sl, isFlagged: false });
          }
          finalSlices = Array.from(merged.values()).sort((a, b) => a.qNum - b.qNum);
        }
      } catch (healErr) {
        console.warn('[paperWorkflow] Non-fatal auto-heal error during upload:', healErr);
      }
    }

    const nextView = options.destinationAfterSlice ?? 'PRE_TEST_REVIEW';
    callbacks.onProgress(
      100,
      autoHealedCount > 0
        ? `Done! ${finalSlices.length}/${enrichedMeta.totalQuestions} questions ready (auto-repaired ${autoHealedCount} via AI).`
        : `Done! ${finalSlices.length} questions sliced and saved to database.`
    );

    setTimeout(() => callbacks.onComplete(enrichedMeta, nextView), 350);
  } catch (err: unknown) {
    callbacks.onError(err instanceof Error ? err.message : String(err));
  }
}

function detectSourceTag(name: string): string {
  const lower = name.toLowerCase();
  if (/\bnta\b/.test(lower)) return 'NTA';
  if (/\bpw\b|physics\s*wallah/.test(lower)) return 'PW';
  if (/allen/.test(lower)) return 'Allen';
  if (/resonance/.test(lower)) return 'Resonance';
  if (/fiitjee/.test(lower)) return 'FIITJEE';
  return 'Uploaded PDF';
}
