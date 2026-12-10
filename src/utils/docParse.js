import {
  parseDocumentViaPlugin as parseDocument,
  cleanExtractedTextViaPlugin as _cleanExtractedText,
  scoreTextQualityViaPlugin as _scoreTextQuality,
} from "../plugins/aiPluginBridge";

/**
 * Backward compatibility wrapper for Stage 1.1: Quality Scorer
 */
export function scoreTextQuality(text, pageCount = 1) {
  return _scoreTextQuality(text, pageCount);
}

/**
 * Backward compatibility wrapper for Stage 1.2: Clean Extracted Text
 */
export function cleanExtractedText(text) {
  return _cleanExtractedText(text);
}

/**
 * Backward compatibility wrapper for Orchestrator: Staged Parser Pipeline
 */
export async function extractTextStaged(file) {
  return parseDocument(file);
}

/**
 * Backward compatibility interface for extractTextFromFile
 */
export async function extractTextFromFile(file) {
  const result = await extractTextStaged(file);
  return result.text;
}
