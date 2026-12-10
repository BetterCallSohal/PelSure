import { watch, readDir, readFile, mkdir, exists } from '@tauri-apps/plugin-fs';
import { documentDir, join } from '@tauri-apps/api/path';
import useAppStore from '../store/useAppStore';
import useAuthStore from '../store/useAuthStore';
import { extractDocumentViaPlugin as runDocumentPipeline } from '../plugins/aiPluginBridge';
import { dbGetAiDocuments, dbGetSettings, dbSaveSettings } from '../db/queries';
import { processInboundLead } from './leadAutomationEngine';

const INBOX_FOLDER_NAME = "PelSure Inbox";
const LEADS_SUBFOLDER_NAME = "Leads";
let unwatchFn = null;
let watcherActive = false;
let inboxPath = null;
let pollIntervalId = null;

export async function getInboxPath() {
  try {
    const settings = (await dbGetSettings()) || {};
    if (settings.docIntelSettings?.inboxFolderPath) {
      if (settings.docIntelSettings.inboxFolderPath.endsWith("PelSure Inbox")) {
        const upgraded = settings.docIntelSettings.inboxFolderPath.replace(/PelSure Inbox$/i, INBOX_FOLDER_NAME);
        settings.docIntelSettings.inboxFolderPath = upgraded;
        await dbSaveSettings(settings).catch(() => {});
        return upgraded;
      }
      return settings.docIntelSettings.inboxFolderPath;
    }
  } catch (e) {
    // ignore
  }

  if (inboxPath && !inboxPath.endsWith("PelSure Inbox")) return inboxPath;
  try {
    const docs = await documentDir();
    const pelsureInbox = await join(docs, INBOX_FOLDER_NAME);
    inboxPath = pelsureInbox;
    return inboxPath;
  } catch (err) {
    console.error("Failed to resolve Documents directory", err);
    return null;
  }
}

export async function getLeadsInboxPath() {
  const root = await getInboxPath();
  if (!root) return null;
  try {
    return await join(root, LEADS_SUBFOLDER_NAME);
  } catch {
    return `${root}/${LEADS_SUBFOLDER_NAME}`;
  }
}

export async function setCustomInboxPath(newPath) {
  if (!newPath) return;
  inboxPath = newPath;
  try {
    const settings = (await dbGetSettings()) || {};
    settings.docIntelSettings = settings.docIntelSettings || {};
    settings.docIntelSettings.inboxFolderPath = newPath;
    await dbSaveSettings(settings);
    
    // Restart watcher on new path
    stopInboxWatcher();
    await startInboxWatcher();
    await scanAndSyncInboxFolder();
  } catch (err) {
    console.error("Failed to save custom inbox path", err);
  }
}

export async function ensureInboxFolder() {
  const path = await getInboxPath();
  if (!path) return null;
  
  try {
    const folderExists = await exists(path);
    if (!folderExists) {
      await mkdir(path, { recursive: true });
    }

    // Ensure Leads subfolder exists as well
    const leadsFolder = await join(path, LEADS_SUBFOLDER_NAME);
    const leadsFolderExists = await exists(leadsFolder);
    if (!leadsFolderExists) {
      await mkdir(leadsFolder, { recursive: true });
    }

    return path;
  } catch (err) {
    console.error("Failed to create inbox folder", err);
    return null;
  }
}

export async function scanAndSyncInboxFolder() {
  const path = await ensureInboxFolder();
  if (!path) return [];

  try {
    const entries = await readDir(path);
    const existingDocs = await dbGetAiDocuments();
    const existingNames = new Set(existingDocs.map((d) => d.title || d.filename || d.localPath));
    const currentQueue = new Set(useAppStore.getState().inboxQueue || []);

    const toQueue = [];
    for (const entry of entries) {
      const name = entry.name;
      if (!name) continue;
      const ext = name.toLowerCase().split('.').pop();

      // Policy & Claims Document Ingestion
      if (['pdf', 'png', 'jpg', 'jpeg'].includes(ext)) {
        const fullPath = await join(path, name);
        if (!existingNames.has(name) && !existingNames.has(fullPath) && !currentQueue.has(fullPath)) {
          toQueue.push(fullPath);
        }
      }
      // Automated Text Lead Ingestion
      else if (['txt', 'json', 'eml', 'csv'].includes(ext)) {
        const fullPath = await join(path, name);
        if (!existingNames.has(name) && !existingNames.has(fullPath) && !currentQueue.has(fullPath)) {
          toQueue.push(fullPath);
        }
      }
    }

    // Also scan Leads subfolder
    try {
      const leadsFolder = await join(path, LEADS_SUBFOLDER_NAME);
      if (await exists(leadsFolder)) {
        const leadEntries = await readDir(leadsFolder);
        for (const entry of leadEntries) {
          const name = entry.name;
          if (!name) continue;
          const fullPath = await join(leadsFolder, name);
          if (!existingNames.has(name) && !existingNames.has(fullPath) && !currentQueue.has(fullPath)) {
            toQueue.push(fullPath);
          }
        }
      }
    } catch (e) {
      // ignore
    }

    if (toQueue.length > 0) {
      console.log(`[FolderWatcher] Found ${toQueue.length} unparsed files in inbox folder:`, toQueue);
      toQueue.forEach((filePath) => {
        useAppStore.getState().enqueueInboxDocument(filePath);
      });
      triggerInboxQueue();
    }

    return toQueue;
  } catch (err) {
    console.warn("[FolderWatcher] Failed to scan inbox folder:", err);
    return [];
  }
}

export async function startInboxWatcher() {
  if (watcherActive) return;
  const path = await ensureInboxFolder();
  if (!path) return;

  try {
    unwatchFn = await watch(
      path,
      (event) => {
        const paths = event.paths || (event.path ? [event.path] : []);
        paths.forEach((file) => {
          const ext = file.toLowerCase().split('.').pop();
          if (['pdf', 'png', 'jpg', 'jpeg', 'txt', 'json', 'eml', 'csv'].includes(ext)) {
            console.log("[FolderWatcher] File detected by watcher:", file);
            useAppStore.getState().enqueueInboxDocument(file);
            triggerInboxQueue();
          }
        });
      },
      { recursive: true, delayMs: 1000 }
    );
    watcherActive = true;
    console.log(`[FolderWatcher] Started watching ${path}`);

    // Perform initial folder sync
    await scanAndSyncInboxFolder();
  } catch (err) {
    console.warn("[FolderWatcher] Native filesystem watch unavailable, activating polling fallback:", err?.message || err);
    if (!pollIntervalId) {
      pollIntervalId = setInterval(() => {
        scanAndSyncInboxFolder().catch(() => {});
      }, 30000);
    }
    watcherActive = true;
    await scanAndSyncInboxFolder().catch(() => {});
  }
}

export function stopInboxWatcher() {
  if (unwatchFn) {
    try { unwatchFn(); } catch {}
    unwatchFn = null;
  }
  if (pollIntervalId) {
    clearInterval(pollIntervalId);
    pollIntervalId = null;
  }
  watcherActive = false;
  console.log("[FolderWatcher] Stopped watching.");
}

// ── Background Queue Processor ──

let isProcessing = false;

export async function triggerInboxQueue() {
  if (isProcessing) return;
  
  const state = useAppStore.getState();
  if (state.inboxQueue.length === 0) return;

  isProcessing = true;
  state.setIsProcessingInbox(true);

  while (useAppStore.getState().inboxQueue.length > 0) {
    const auth = useAuthStore.getState();
    const isUnlocked = Boolean(auth?.isUnlocked ?? (auth?.isAuthenticated && !auth?.isLocked));
    if (!isUnlocked) break;

    const file = useAppStore.getState().dequeueInboxDocument();
    if (!file) continue;

    // Yield to the browser/Win32 message loop so the UI is 100% responsive and never freezes
    await new Promise((r) => setTimeout(r, 60));

    console.log(`[InboxQueue] Processing file: ${file}`);
    try {
      const fileName = file.split(/[/\\]/).pop();
      const ext = fileName.toLowerCase().split('.').pop();

      // If it's a text/JSON/EML file or inside the Leads folder -> Lead Ingestion Pipeline!
      if (['txt', 'json', 'eml'].includes(ext) || file.includes(LEADS_SUBFOLDER_NAME)) {
        try {
          const fileBytes = await readFile(file);
          const rawText = new TextDecoder('utf-8').decode(fileBytes);
          if (rawText && rawText.trim()) {
            await processInboundLead(rawText, {
              source: `Hot-Folder (${fileName})`,
            });
            console.log(`[InboxQueue] Ingested lead from hot-folder: ${fileName}`);
          }
        } catch (err) {
          console.error(`[InboxQueue] Failed to parse lead from file ${fileName}:`, err);
        }
        continue;
      }

      // Otherwise -> Document AI Pipeline (PDF, PNG, JPG, WEBP, CSV, XLSX, XLS)
      let fileObj = null;
      try {
        const fileBytes = await readFile(file);
        const lowerName = fileName.toLowerCase();
        const mimeType = lowerName.endsWith('.pdf')
          ? 'application/pdf'
          : lowerName.endsWith('.csv')
            ? 'text/csv'
            : lowerName.endsWith('.xlsx')
              ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
              : lowerName.endsWith('.xls')
                ? 'application/vnd.ms-excel'
                : lowerName.endsWith('.png')
                  ? 'image/png'
                  : 'image/jpeg';
        const blob = new Blob([fileBytes], { type: mimeType });
        fileObj = new File([blob], fileName, { type: mimeType });
      } catch (readErr) {
        console.warn(`[InboxQueue] Could not read file bytes natively:`, readErr);
      }
      
      const existingDocs = await dbGetAiDocuments();
      let matchedDoc = existingDocs.find((d) => d.title === fileName || d.filename === fileName);
      const docId = matchedDoc?.id || crypto.randomUUID();

      const fileObject = {
        id: docId,
        name: fileName,
        file: fileObj,
        path: file,
        filePath: file,
        localPath: file,
        type: fileName.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'
      };

      try {
        const result = await runDocumentPipeline([fileObject], {});
        console.log(`[InboxQueue] Finished processing ${fileName}:`, result?.acceptanceLevel);
        const { dbInsertAiDocument, dbCreateAiDocument, dbUpdateAiDocument } = await import('../db/queries');
        const insertFn = dbInsertAiDocument || dbCreateAiDocument;
        const isSuccess = Boolean(
          result?.validatedJson &&
          Object.keys(result.validatedJson).length > 0 &&
          result.acceptanceLevel !== "FAILED"
        );
        const docPayload = {
          title: fileName,
          filename: fileName,
          fileType: fileObject.type,
          documentType: result?.validatedJson?.documentType || fileObject.type || "POLICY_DOCUMENT",
          fileSize: fileObj?.size || 0,
          status: isSuccess ? "Completed" : "Failed",
          content: JSON.stringify(result?.validatedJson || {}),
          rawText: result?.extractedText || "",
          filePath: file,
          localPath: file,
          extractedSummary: isSuccess
            ? (result?.validatedJson?.policyNumber || result?.validatedJson?.fullName || "Analyzed document")
            : "Deterministic fallback / Pending review",
        };
        if (matchedDoc) {
          await dbUpdateAiDocument(docId, docPayload).catch((e) => console.error("[inboxWatcher] Update failed:", e));
        } else {
          await insertFn({ id: docId, ...docPayload }).catch((e) => console.error("[inboxWatcher] Insert failed:", e));
        }
        useAppStore.getState().removeFromInboxQueue(file);
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("pelsure-ai-document-processed", { detail: { id: docId, fileName } }));
        }
      } catch (pipelineErr) {
        console.error(`[InboxQueue] Pipeline error for ${fileName}:`, pipelineErr);
        const { dbInsertAiDocument, dbCreateAiDocument, dbUpdateAiDocument } = await import('../db/queries');
        const insertFn = dbInsertAiDocument || dbCreateAiDocument;
        const docPayload = {
          title: fileName,
          filename: fileName,
          fileType: fileObject.type,
          documentType: fileObject.type || "POLICY_DOCUMENT",
          fileSize: fileObj?.size || 0,
          status: "Failed",
          content: JSON.stringify({ _error: pipelineErr?.message || "Pipeline processing failed" }),
          filePath: file,
          localPath: file,
        };
        if (matchedDoc) {
          await dbUpdateAiDocument(docId, docPayload).catch((e) => console.error("[inboxWatcher] Update failed:", e));
        } else {
          await insertFn({ id: docId, ...docPayload }).catch((e) => console.error("[inboxWatcher] Insert failed:", e));
        }
        useAppStore.getState().removeFromInboxQueue(file);
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("pelsure-ai-document-processed", { detail: { id: docId, fileName } }));
        }
      }

    } catch (err) {
      console.error(`[InboxQueue] Error processing ${file}:`, err);
    }
  }

  isProcessing = false;
  useAppStore.getState().setIsProcessingInbox(false);
}

// Global listener to auth state
const checkAndToggleWatcher = (state, prevState) => {
  const isUnlocked = Boolean(state?.isAuthenticated && !state?.isLocked);
  const wasUnlocked = Boolean(prevState?.isAuthenticated && !prevState?.isLocked);
  if (isUnlocked && !wasUnlocked) {
    startInboxWatcher().catch((err) => console.warn("[inboxWatcher] Start error:", err));
    triggerInboxQueue().catch((err) => console.warn("[inboxWatcher] Queue trigger error:", err));
  } else if (!isUnlocked && wasUnlocked) {
    stopInboxWatcher();
  }
};

useAuthStore.subscribe(checkAndToggleWatcher);

// Immediate check on module load if already authenticated and unlocked
try {
  const initialAuth = useAuthStore.getState();
  if (initialAuth?.isAuthenticated && !initialAuth?.isLocked) {
    startInboxWatcher().catch((err) => console.warn("[inboxWatcher] Initial start notice:", err));
    triggerInboxQueue().catch((err) => console.warn("[inboxWatcher] Initial queue trigger notice:", err));
  }
} catch {}
