// Open-Source Core Empty Stub (Used when building PelSure without D:/pelsure-private-ai-vault)
export default {
  id: "pelsure-open-source-stub",
  isLicensed: () => false,
  AIPanelComponent: null,
  runDocumentPipeline: async () => ({
    validatedJson: null,
    acceptanceLevel: "FAILED",
    trace: { warnings: ["No .bplugin AI Add-on installed."] },
  }),
  parseDocument: async () => ({
    text: "",
    parserUsed: "none",
    qualityScore: 0,
    extractionWarnings: ["AI Add-on not installed."],
  }),
  cleanExtractedText: (rawText) => String(rawText || "").trim(),
  scoreTextQuality: () => 0,
  evaluateQuoteDraft: () => ({ status: "Ready", preset: null, missingCritical: [], warnings: [] }),
};

export function resolveFromFallbackText() {
  return {};
}

export function resolveExtractedData(_rawText, initial = {}) {
  return initial;
}

