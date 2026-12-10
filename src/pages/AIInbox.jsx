import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import useAppStore from "../store/useAppStore";
import { dbGetAiDocuments, dbInsertAiDocument, dbUpdateAiDocument, dbDeleteAiDocument } from "../db/queries";
import { 
  Folder, CheckCircle, Clock, XCircle, FileText, UploadSimple, 
  Trash, Eye, Sparkle, ShieldCheck, ArrowsClockwise, 
  CloudArrowUp, GearSix, Cpu, Package, CurrencyDollar, Lightning,
  DotsThreeVertical, ClipboardText
} from "@phosphor-icons/react";
import { formatDistanceToNow } from "date-fns";
import { ensureInboxFolder, getInboxPath, setCustomInboxPath, scanAndSyncInboxFolder } from "../lib/inboxWatcher";
import { TableShell, EmptyState, TableCheckbox } from "../components/ui/TableUI";
import { Card } from "../components/ui/Card";
import useDebounce from "../hooks/useDebounce";
import DocumentReviewModal from "../components/ai-inbox/DocumentReviewModal";
import {
  extractDocumentViaPlugin as runDocumentPipeline,
  getAiAddonConfig,
  saveAiAddonConfig,
  installAiAddonFromPackage,
  resolveExtractedDataViaPlugin,
} from "../plugins/aiPluginBridge";
import { showToast } from "../utils/showToast";

const HEADERS = [
  { id: "name", label: "Document" },
  { id: "status", label: "Status" },
  { id: "accuracy", label: "Accuracy" },
  { id: "summary", label: "Extracted Summary" },
  { id: "actions", label: "Actions" },
];

export default function AIInbox({ setActivePage }) {
  const [documents, setDocuments] = useState([]);
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [selectedDocIds, setSelectedDocIds] = useState([]);

  useEffect(() => {
    if (selectedDoc) {
      import("@tauri-apps/api/core").then(({ invoke }) => {
        invoke("hide_embedded_whatsapp").catch(() => {});
      }).catch(() => {});
    }
  }, [selectedDoc]);
  const [isUploading, setIsUploading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [currentFolderPath, setCurrentFolderPath] = useState("");
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
  const [folderInput, setFolderInput] = useState("");
  const [addonConfig, setAddonConfig] = useState(() => getAiAddonConfig());
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(50);
  const headerMenuRef = useRef(null);

  const handleNavigateToPlugins = () => {
    window.__pelsure_target_tab = "doc-intel";
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("pelsure-set-agency-studio-tab", { detail: { tab: "doc-intel" } })
      );
    }
    if (typeof setActivePage === "function") {
      setActivePage("AgencyStudio");
    }
  };

  useEffect(() => {
    const onAddonUpdate = () => {
      setAddonConfig(getAiAddonConfig());
      refreshDocuments();
    };
    const onDocProcessed = () => {
      refreshDocuments();
    };
    window.addEventListener("pelsure-ai-addon-updated", onAddonUpdate);
    window.addEventListener("pelsure-ai-document-processed", onDocProcessed);
    window.addEventListener("focus", onAddonUpdate);
    return () => {
      window.removeEventListener("pelsure-ai-addon-updated", onAddonUpdate);
      window.removeEventListener("pelsure-ai-document-processed", onDocProcessed);
      window.removeEventListener("focus", onAddonUpdate);
    };
  }, []);

  const fileInputRef = useRef(null);

  const inboxQueue = useAppStore((s) => s.inboxQueue ?? []);
  const isProcessingInbox = useAppStore((s) => s.isProcessingInbox ?? false);
  
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 250);
  const [activeTab, setActiveTab] = useState("All");

  const refreshDocuments = async () => {
    try {
      const docs = await dbGetAiDocuments();
      const nowMs = Date.now();
      
      // Auto-heal documents stuck in "Processing" or "parsedtext" AND repair policy schedules misclassified as Identity Cards
      for (const d of docs || []) {
        if (d.status === "Processing" || d.status === "parsedtext") {
          const ageMs = nowMs - new Date(d.createdAt || d.updatedAt || 0).getTime();
          if (ageMs > 30000 || !isProcessingInbox) {
            try {
              await dbUpdateAiDocument(d.id, { status: "Failed" });
              d.status = "Failed";
            } catch (e) {}
          }
        }
        if (d.content && typeof d.content === "string") {
          try {
            const parsed = JSON.parse(d.content);
            const hasPolicy = Boolean(parsed?.policyNumber || parsed?.carrier || parsed?.vehicleRegistration);
            if (hasPolicy && (/Identity\s+Card|NRIC|MyKad/i.test(String(parsed.documentType || "")) || /ROAD\s+WARRIOR/i.test(String(parsed.policyType || "")))) {
              const isRW = /ROAD\s+WARRIOR/i.test(String(parsed.policyType || "")) || (/ALLIANZ/i.test(String(parsed.carrier || "")) && Number(parsed.sumInsured) === 50000);
              parsed.documentType = isRW ? "Road Warrior / Motor PA Schedule" : "Motor Insurance Policy Schedule";
              parsed.policySubType = isRW ? "Road Warrior" : (parsed.policySubType || "Motor");
              parsed.policyType = "Personal Auto";
              if (parsed.notes && /Verified\s+Singapore\s+Identity\s+Card|Identity\s+Card\s+\(NRIC\)/i.test(String(parsed.notes))) {
                const veh = [parsed.vehicleRegistration, parsed.vehicleMakeModel ? `(${parsed.vehicleMakeModel})` : null].filter(Boolean).join(" ");
                parsed.notes = isRW
                  ? `Road Warrior Motor & Driver/Passenger PA Schedule${veh ? ` — Vehicle: ${veh}` : ""}`
                  : `Motor Insurance Policy Schedule${veh ? ` — Vehicle: ${veh}` : ""}`;
              }
              const nextContent = JSON.stringify(parsed);
              d.content = nextContent;
              await dbUpdateAiDocument(d.id, { content: nextContent });
              useAppStore.getState().setDocumentReviewDraft?.(d.id, parsed);
            }
          } catch (e) {}
        }
      }

      setDocuments(docs || []);
      const p = await getInboxPath();
      if (p) setCurrentFolderPath(p);
    } catch (err) {
      console.error("Failed to fetch documents", err);
    }
  };

  useEffect(() => {
    refreshDocuments();
  }, [isProcessingInbox]);

  const handleOpenFolder = async () => {
    try {
      const path = await ensureInboxFolder();
      if (path) {
        const { invoke } = await import('@tauri-apps/api/core');
        await invoke('open_folder', { path });
      }
    } catch (e) {
      console.error("Failed to open inbox folder:", e);
    }
  };

  const handleSyncFolder = async () => {
    setIsSyncing(true);
    try {
      await scanAndSyncInboxFolder();
      await refreshDocuments();
    } catch (e) {
      console.error("Sync failed:", e);
    } finally {
      setTimeout(() => setIsSyncing(false), 800);
    }
  };

  const processFileObject = async (file) => {
    let rawBytes = null;
    let localFilePath = null;
    try {
      const arrayBuffer = await file.arrayBuffer();
      rawBytes = new Uint8Array(arrayBuffer);

      // Write to watched inbox directory so local file path exists
      const inbox = await ensureInboxFolder();
      if (inbox) {
        const { join } = await import('@tauri-apps/api/path');
        const { writeFile } = await import('@tauri-apps/plugin-fs');
        localFilePath = await join(inbox, file.name);
        await writeFile(localFilePath, rawBytes);
      }
    } catch (e) {
      console.warn("[AIInbox] Could not write uploaded file to inbox folder:", e);
    }

    const lowerFileName = file.name.toLowerCase();
    const resolvedMime =
      file.type ||
      (lowerFileName.endsWith(".pdf")
        ? "application/pdf"
        : lowerFileName.endsWith(".csv")
          ? "text/csv"
          : lowerFileName.endsWith(".xlsx")
            ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            : lowerFileName.endsWith(".xls")
              ? "application/vnd.ms-excel"
              : lowerFileName.endsWith(".png")
                ? "image/png"
                : "image/jpeg");

    const fileObject = {
      id: crypto.randomUUID(),
      name: file.name,
      file: file,
      type: resolvedMime,
      filePath: localFilePath,
      path: localFilePath,
    };

    if (rawBytes && typeof window !== "undefined") {
      window.__BROS_DOC_BYTES_CACHE__ = window.__BROS_DOC_BYTES_CACHE__ || {};
      window.__BROS_DOC_BYTES_CACHE__[fileObject.id] = rawBytes;
      window.__BROS_DOC_BYTES_CACHE__[file.name] = rawBytes;
    }

    const result = await runDocumentPipeline([fileObject], {});
    const detectedDocType =
      result.validatedJson?.documentType ||
      (lowerFileName.endsWith(".pdf")
        ? "policy_schedule"
        : lowerFileName.endsWith(".csv") || lowerFileName.endsWith(".xlsx") || lowerFileName.endsWith(".xls")
          ? "csv_census"
          : "image_scan");
    
    const enrichedJson = { ...(result.validatedJson || {}) };
    enrichedJson._meta = { ...(enrichedJson._meta || {}) };
    if (localFilePath && !enrichedJson._meta._filePath) {
      enrichedJson._meta._filePath = localFilePath;
    }
    if (rawBytes && rawBytes.byteLength > 0 && rawBytes.byteLength <= 8 * 1024 * 1024 && !enrichedJson._meta._fileBase64) {
      try {
        let binary = "";
        const chunkSize = 8192;
        for (let i = 0; i < rawBytes.length; i += chunkSize) {
          binary += String.fromCharCode.apply(null, Array.from(rawBytes.subarray(i, i + chunkSize)));
        }
        enrichedJson._meta._fileBase64 = btoa(binary);
      } catch {}
    }

    const docRecord = {
      id: fileObject.id,
      title: fileObject.name,
      filename: fileObject.name,
      filePath: localFilePath,
      path: localFilePath,
      rawBytes: rawBytes,
      file: file,
      documentType: detectedDocType,
      content: JSON.stringify(enrichedJson),
      status: result.acceptanceLevel === "FAILED" ? "Failed" : "Completed",
      createdAt: new Date().toISOString(),
    };

    try {
      const inserted = await dbInsertAiDocument({
        id: docRecord.id,
        title: docRecord.title,
        filename: docRecord.filename,
        documentType: docRecord.documentType,
        filePath: docRecord.filePath,
        content: docRecord.content,
        status: docRecord.status,
      });
      if (inserted) {
        return { ...docRecord, ...inserted };
      }
    } catch (dbErr) {
      console.error("[processFileObject] Failed to insert ai document into db:", dbErr);
    }

    return docRecord;
  };

  const handleFileUpload = async (e) => {
    const rawFiles = Array.from(e.target.files || []);
    if (rawFiles.length === 0) return;

    const files = rawFiles.filter((f) => {
      const ext = f.name.toLowerCase().split('.').pop();
      return ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'tiff', 'csv', 'xlsx', 'xls'].includes(ext);
    });

    if (files.length === 0) {
      showToast("Unsupported file format. Please upload PDF, Image (PNG, JPG), CSV, or Excel (.xlsx) files.", "warning");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    try {
      setIsUploading(true);
      let lastDoc = null;
      for (const file of files) {
        lastDoc = await processFileObject(file);
      }
      await refreshDocuments();
      if (lastDoc) {
        if (lastDoc.status === "Failed") {
          showToast(`Document "${lastDoc.title || lastDoc.filename}" could not be parsed automatically. Added to inbox table.`, "warning");
        } else {
          const allDocs = await dbGetAiDocuments();
          const matched = allDocs.find((d) => d.id === lastDoc.id);
          setSelectedDoc({
            ...(matched || {}),
            ...lastDoc,
          });
        }
      }
    } catch (err) {
      console.error("Failed to process uploaded file:", err);
      showToast("Failed to process document. Please check the file and try again.", "error");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // Drag & Drop handlers
  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = "copy";
      }
    } catch {}
    setIsDragging(true);
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = "copy";
      }
    } catch {}
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    let rawFiles = Array.from(e.dataTransfer?.files || []);
    if (!rawFiles.length && e.dataTransfer?.items) {
      rawFiles = Array.from(e.dataTransfer.items)
        .filter((item) => item.kind === 'file')
        .map((item) => item.getAsFile())
        .filter(Boolean);
    }

    // Support dragged base64 data-URI images (e.g. from web canvas or web snippet)
    if (!rawFiles.length && e.dataTransfer) {
      try {
        const html = e.dataTransfer.getData("text/html");
        if (html) {
          const match = html.match(/src=["'](data:image\/([a-zA-Z0-9+]+);base64,([^"']+))["']/i);
          if (match) {
            const ext = match[2].toLowerCase().replace("jpeg", "jpg");
            const binary = atob(match[3]);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) {
              bytes[i] = binary.charCodeAt(i);
            }
            const blob = new Blob([bytes], { type: `image/${match[2]}` });
            const file = new File([blob], `dragged_image_${Date.now()}.${ext}`, { type: `image/${match[2]}` });
            rawFiles.push(file);
          }
        }
      } catch (dragErr) {
        console.warn("[AIInbox] Error parsing dragged HTML:", dragErr);
      }
    }

    const files = rawFiles.filter((f) => {
      const ext = f.name?.toLowerCase().split('.').pop();
      return ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'tiff', 'csv', 'xlsx', 'xls'].includes(ext);
    });

    if (files.length === 0) {
      showToast(
        "To import from WhatsApp: right-click photo -> 'Copy image', then click Paste Image (or Ctrl + V).",
        "warning"
      );
      return;
    }

    try {
      setIsUploading(true);
      let lastDoc = null;
      for (const file of files) {
        lastDoc = await processFileObject(file);
      }
      await refreshDocuments();
      if (lastDoc) {
        if (lastDoc.status === "Failed") {
          showToast(`Document "${lastDoc.title || lastDoc.filename}" could not be parsed automatically. Added to inbox table.`, "warning");
        } else {
          const allDocs = await dbGetAiDocuments();
          const matched = allDocs.find((d) => d.id === lastDoc.id);
          setSelectedDoc({
            ...(matched || {}),
            ...lastDoc,
          });
        }
      }
    } catch (err) {
      console.error("Failed to process dropped files:", err);
      showToast("Failed to process document. Please check the file and try again.", "error");
    } finally {
      setIsUploading(false);
    }
  };

  const handlePasteFromClipboard = useCallback(async () => {
    try {
      if (typeof navigator === "undefined" || !navigator.clipboard?.read) {
        showToast("Press Ctrl + V to paste copied images directly into AI Inbox.", "info");
        return;
      }
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Clipboard timeout")), 2500)
      );
      const clipboardItems = await Promise.race([
        navigator.clipboard.read(),
        timeoutPromise,
      ]);
      const files = [];
      for (const item of clipboardItems) {
        for (const type of item.types) {
          if (type.startsWith("image/") || type === "application/pdf") {
            const blob = await item.getType(type);
            const ext = type.split("/")[1] || "png";
            const file = new File([blob], `clip_${Date.now()}.${ext}`, { type });
            files.push(file);
          }
        }
      }
      if (files.length === 0) {
        showToast("No image found in clipboard. Right-click photo in WhatsApp -> 'Copy image', then click Paste.", "warning");
        return;
      }
      setIsUploading(true);
      showToast(`Processing ${files.length} image(s) from clipboard with AI...`, "info");
      let lastDoc = null;
      for (const file of files) {
        lastDoc = await processFileObject(file);
      }
      await refreshDocuments();
      if (lastDoc) {
        const allDocs = await dbGetAiDocuments();
        const matched = allDocs.find((d) => d.id === lastDoc.id);
        setSelectedDoc({
          ...(matched || {}),
          ...lastDoc,
        });
        showToast("Document extracted and added to AI Inbox!", "success");
      }
    } catch {
      showToast("Press Ctrl + V to paste copied images directly into AI Inbox.", "info");
    } finally {
      setIsUploading(false);
    }
  }, [processFileObject, refreshDocuments, showToast]);

  const handlePaste = useCallback(async (e) => {
    const target = e.target;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') && target.type !== 'file') {
      return;
    }

    const items = Array.from(e.clipboardData?.items || []);
    const fileItems = items.filter((item) => item.kind === 'file');
    if (!fileItems.length) return;

    const files = fileItems
      .map((item) => item.getAsFile())
      .filter((file) => {
        if (!file) return false;
        const ext = file.name ? file.name.toLowerCase().split('.').pop() : '';
        const mime = file.type || '';
        return (
          ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'tiff'].includes(ext) ||
          mime.startsWith('image/') ||
          mime === 'application/pdf'
        );
      });

    if (files.length === 0) return;

    try {
      setIsUploading(true);
      showToast(`Pasted ${files.length} item(s) from clipboard. Extracting with AI...`, "info");
      let lastDoc = null;
      for (const file of files) {
        lastDoc = await processFileObject(file);
      }
      await refreshDocuments();
      if (lastDoc) {
        const allDocs = await dbGetAiDocuments();
        const matched = allDocs.find((d) => d.id === lastDoc.id);
        setSelectedDoc({
          ...(matched || {}),
          ...lastDoc,
        });
        showToast("Document extracted and added to AI Inbox!", "success");
      }
    } catch (err) {
      console.error("Failed to process clipboard file:", err);
      showToast("Failed to process clipboard file.", "error");
    } finally {
      setIsUploading(false);
    }
  }, [processFileObject, refreshDocuments, showToast]);

  useEffect(() => {
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [handlePaste]);

  const selectedDocSet = useMemo(() => new Set(selectedDocIds), [selectedDocIds]);

  const toggleSelectAll = () => {
    const pageIds = paginated.map((d) => d.id);
    const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedDocSet.has(id));
    if (allPageSelected) {
      setSelectedDocIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedDocIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const toggleSelectDoc = (id, e) => {
    e?.stopPropagation();
    setSelectedDocIds((prev) =>
      selectedDocSet.has(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleBulkDelete = async () => {
    if (selectedDocIds.length === 0) return;
    try {
      let removeFn = null;
      try {
        const fsMod = await import('@tauri-apps/plugin-fs');
        removeFn = fsMod.remove;
      } catch (e) {}

      const idsToDelete = [...selectedDocIds];
      for (const id of idsToDelete) {
        const doc = filtered.find((d) => d.id === id) || documents.find((d) => d.id === id);
        const path = doc?.filePath || doc?.localPath || doc?.path || (typeof id === "string" && id.startsWith("queue-") ? id.replace(/^queue-/, '') : null);

        if (path || (typeof id === "string" && id.startsWith("queue-"))) {
          useAppStore.getState().removeFromInboxQueue(path || id);
        }

        if (typeof id === "string" && !id.startsWith("queue-")) {
          await dbDeleteAiDocument(id);
        }

        if (path && removeFn) {
          try {
            await removeFn(path);
          } catch (e) {}
        }
      }

      setSelectedDocIds([]);
      if (selectedDoc && idsToDelete.includes(selectedDoc.id)) {
        setSelectedDoc(null);
      }
      await refreshDocuments();
      showToast(`Deleted ${idsToDelete.length} document(s).`, "success");
    } catch (err) {
      console.error("Bulk delete failed:", err);
      showToast("Failed to delete selected documents.", "error");
    }
  };

  const handleMergeSelectedDocs = async () => {
    if (selectedDocIds.length < 2) {
      showToast("Select at least 2 documents (e.g. Front + Back ID or Page 1 + Page 2) to merge.", "warning");
      return;
    }
    try {
      const selectedDocs = documents.filter((d) => selectedDocIds.includes(d.id));
      if (selectedDocs.length < 2) return;

      const mergedJson = {};
      const rawTextSegments = [];
      const titles = [];

      for (const d of selectedDocs) {
        titles.push(d.title || d.filename || "Page");
        const parsed = typeof d.content === "string"
          ? (() => { try { return JSON.parse(d.content); } catch { return {}; } })()
          : (d.content || d.extractedJson || {});
        if (parsed.rawText) {
          rawTextSegments.push(`--- [${d.title || d.filename}] ---\n${parsed.rawText}`);
        }
        Object.entries(parsed).forEach(([k, v]) => {
          if (k === "rawText") return;
          const isValid = v !== null && v !== undefined && String(v).trim() !== "" && !/^(N\/A|NIL|NONE|UNKNOWN|NOT APPLICABLE)$/i.test(String(v).trim());
          if (isValid && !mergedJson[k]) {
            mergedJson[k] = v;
          }
        });
      }

      const combinedRawText = rawTextSegments.join("\n\n");
      if (combinedRawText) {
        try {
          const reResolved = await resolveExtractedDataViaPlugin(combinedRawText, {});
          Object.entries(reResolved || {}).forEach(([k, v]) => {
            const isValid = v !== null && v !== undefined && String(v).trim() !== "" && !/^(N\/A|NIL|NONE|UNKNOWN|NOT APPLICABLE)$/i.test(String(v).trim());
            if (isValid && !mergedJson[k]) {
              mergedJson[k] = v;
            }
          });
        } catch (reErr) {
          console.warn("[AIInbox] Secondary merge resolver skipped:", reErr);
        }
      }

      mergedJson.rawText = combinedRawText;
      mergedJson.notes = `Merged (${selectedDocs.length} files): ${titles.join(" + ")}`;

      const primaryDoc = selectedDocs[0];
      const mergedId = crypto.randomUUID();
      const mergedTitle = `Merged: ${titles.join(" + ")}`;

      await dbInsertAiDocument({
        id: mergedId,
        title: mergedTitle,
        filename: mergedTitle,
        filePath: primaryDoc.filePath || primaryDoc.path || primaryDoc.localPath || "",
        documentType: mergedJson.documentCategory || mergedJson.documentType || primaryDoc.documentType || "KYC_IDENTITY",
        content: JSON.stringify(mergedJson),
        status: "Completed",
        createdAt: new Date().toISOString(),
      });

      setSelectedDocIds([]);
      await refreshDocuments();
      const allDocs = await dbGetAiDocuments();
      const createdMerged = allDocs.find((d) => d.id === mergedId);
      if (createdMerged) {
        setSelectedDoc(createdMerged);
      }
      showToast(`Merged ${selectedDocs.length} documents (${titles.join(" + ")}) into a unified record.`, "success");
    } catch (err) {
      console.error("[AIInbox] Merge failed:", err);
      showToast("Failed to merge selected documents.", "error");
    }
  };

  const handleDeleteDoc = async (docOrId, e) => {
    e?.stopPropagation();
    try {
      const doc = typeof docOrId === "object" && docOrId !== null
        ? docOrId
        : (filtered.find((d) => d.id === docOrId) || documents.find((d) => d.id === docOrId));
      const id = typeof docOrId === "string" ? docOrId : docOrId?.id;
      const path = doc?.filePath || doc?.localPath || doc?.path || (typeof id === "string" && id.startsWith("queue-") ? id.replace(/^queue-/, '') : null);

      // 1. Remove from in-memory queue immediately
      if (path || (typeof id === "string" && id.startsWith("queue-"))) {
        useAppStore.getState().removeFromInboxQueue(path || id);
      }

      // 2. Delete from SQLite if persisted
      if (typeof id === "string" && !id.startsWith("queue-")) {
        await dbDeleteAiDocument(id);
      }

      // 3. Delete physical file from watched folder so watcher does not re-import it
      if (path) {
        try {
          const { remove } = await import('@tauri-apps/plugin-fs');
          await remove(path);
        } catch (fsErr) {
          console.warn("[AIInbox] Could not delete physical file:", fsErr);
        }
      }

      // 4. Update UI states
      setSelectedDocIds((prev) => prev.filter((i) => i !== id && i !== doc?.id));
      if (selectedDoc?.id === id || (doc && selectedDoc?.id === doc.id)) {
        setSelectedDoc(null);
      }
      await refreshDocuments();
      showToast("Document deleted", "info");
    } catch (err) {
      console.error("Failed to delete document:", err);
      showToast("Failed to delete document", "error");
    }
  };

  const handleSaveCustomFolder = async () => {
    if (!folderInput.trim()) return;
    await setCustomInboxPath(folderInput.trim());
    const p = await getInboxPath();
    setCurrentFolderPath(p);
    setShowFolderModal(false);
  };

  const filtered = useMemo(() => {
    let list = [...documents];
    
    // Add items from the queue visually only if not already in documents list
    inboxQueue.forEach((path) => {
      const name = path.split(/[/\\]/).pop();
      const existsInList = list.some((d) => (d.title === name || d.filename === name || d.localPath === path || d.filePath === path || d.path === path));
      if (!existsInList) {
        list.unshift({
          id: `queue-${path}`,
          title: name,
          filename: name,
          localPath: path,
          filePath: path,
          path: path,
          status: "Processing",
          content: "{}",
          createdAt: new Date().toISOString(),
        });
      }
    });

    if (activeTab !== "All") {
      list = list.filter((d) => {
        const s = String(d.status || "").trim().toLowerCase();
        if (activeTab === "Ready for Review") return s === "completed" || s === "review" || s === "ready for review";
        if (activeTab === "Processing") return s === "processing";
        if (activeTab === "Failed") return s === "failed";
        return true;
      });
    }

    if (debouncedSearch.trim()) {
      const q = debouncedSearch.toLowerCase().trim();
      list = list.filter((d) => {
        const title = (d.title || d.filename || "").toLowerCase();
        const docType = (d.documentType || "").toLowerCase();
        if (title.includes(q) || docType.includes(q)) return true;
        const contentStr = typeof d.content === "string" ? d.content.slice(0, 3000).toLowerCase() : "";
        return contentStr.includes(q);
      });
    }

    // Sort newest first
    list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

    return list;
  }, [documents, inboxQueue, debouncedSearch, activeTab]);

  const totalPages = Math.ceil(filtered.length / rowsPerPage) || 1;
  const paginated = useMemo(() => {
    const start = (page - 1) * rowsPerPage;
    return filtered.slice(start, start + rowsPerPage);
  }, [filtered, page, rowsPerPage]);

  const tabs = ["All", "Ready for Review", "Processing", "Failed"];

  const getStatusBadge = (status) => {
    const s = String(status || "").trim().toLowerCase();
    if (s === "completed" || s === "review" || s === "ready for review") return (
      <span
        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/25 whitespace-nowrap"
        title="Ready for Review"
      >
        <CheckCircle size={12} weight="bold" className="shrink-0" /> Ready
      </span>
    );
    if (s === "failed") return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-destructive/15 text-destructive border border-destructive/25 whitespace-nowrap">
        <XCircle size={12} weight="bold" className="shrink-0" /> Failed
      </span>
    );
    if (s === "processing") return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-500/15 text-blue-400 border border-blue-500/25 animate-pulse whitespace-nowrap">
        <Clock size={12} weight="bold" className="shrink-0" /> Processing
      </span>
    );
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-muted text-muted-foreground whitespace-nowrap">
        {status}
      </span>
    );
  };

  const getAcceptanceBadge = (doc) => {
    const json = typeof doc.content === "string" 
      ? (() => { try { return JSON.parse(doc.content); } catch { return {}; } })()
      : (doc.content || doc.extractedJson || {});
    
    const s = String(doc.status || "").trim().toLowerCase();
    const level = json._meta?.confidenceScore >= 80 ? "HIGH" : (json._meta?.confidenceScore >= 50 ? "MEDIUM" : ((s === "completed" || s === "review") ? "HIGH" : "LOW"));

    if (level === "HIGH") return <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 whitespace-nowrap"><ShieldCheck size={13} weight="bold" className="shrink-0" /> High</span>;
    if (level === "MEDIUM") return <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400 whitespace-nowrap">Medium</span>;
    if (level === "LOW") return <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-400 whitespace-nowrap">Low</span>;
    return <span className="text-xs text-muted-foreground">—</span>;
  };

  const formatSummary = (doc) => {
    if (doc.status === "Processing") return <span className="text-xs text-muted-foreground italic whitespace-nowrap">Analyzing document...</span>;
    const json = typeof doc.content === "string" 
      ? (() => { try { return JSON.parse(doc.content); } catch { return {}; } })()
      : (doc.content || doc.extractedJson || {});

    const cleanField = (v) => {
      if (!v) return "";
      const s = String(v).trim();
      if (/^(NOT\s+APPLICABLE|N\/A|NIL|NONE|UNKNOWN|ACCOUNT|INSURED|POLICY\s+NO)$/i.test(s)) return "";
      return s;
    };
    
    const client = cleanField(json.fullName) || cleanField(json.insuredName) || cleanField(json.clientName) || cleanField(json.proposerName) || cleanField(json.businessName);
    const insurer = cleanField(json.carrier) || cleanField(json.insurer) || cleanField(json.insuranceCompany);
    const policyNo = cleanField(json.policyNumber) || cleanField(json.certificateNumber) || cleanField(json.coverNoteNumber);
    const plate = cleanField(json.vehicleRegistration) || cleanField(json.vehicleNumber);
    const docType = cleanField(json.documentType) || cleanField(json.policyType);

    if (client || insurer || policyNo || plate || docType) {
      const fullTooltip = [client, plate, insurer, policyNo].filter(Boolean).join(" · ");
      return (
        <div
          className="text-xs text-foreground font-medium truncate max-w-[115px] lg:max-w-[150px] xl:max-w-[190px] 2xl:max-w-[320px]"
          title={fullTooltip}
        >
          {client ? <strong>{client}</strong> : (plate ? <strong className="font-mono">{plate}</strong> : (docType ? <strong className="text-primary">{docType}</strong> : null))}
          {plate && client && <span className="text-primary font-mono font-semibold"> · {plate}</span>}
          {insurer && <span className="text-muted-foreground"> · {insurer}</span>}
          {policyNo && <span className="text-muted-foreground font-mono"> · {policyNo}</span>}
        </div>
      );
    }

    return <span className="text-xs text-muted-foreground">Document analyzed</span>;
  };

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (headerMenuRef.current && !headerMenuRef.current.contains(e.target)) {
        setShowHeaderMenu(false);
      }
    };
    if (showHeaderMenu) {
      document.addEventListener("mousedown", handleOutsideClick);
    }
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [showHeaderMenu]);

  return (
    <div 
      className="h-full w-full flex flex-col overflow-hidden px-3 2xl:px-6 py-3 2xl:py-4 gap-2.5 2xl:gap-3"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
        
        {/* Header Bar — Clean 2-Button + Overflow Menu Layout */}
        <div className="shrink-0 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg font-bold text-foreground whitespace-nowrap shrink-0">AI Inbox</h1>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 whitespace-nowrap shrink-0">
                <Sparkle size={11} weight="fill" className="shrink-0" /> Policy Auto-Reader
              </span>
              {addonConfig?.installed && (
                <button
                  type="button"
                  onClick={handleNavigateToPlugins}
                  className="hidden sm:inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 hover:bg-emerald-500/20 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="Click to manage AI Engine in Agency Studio"
                >
                  <Package size={11} className="shrink-0" />
                  <span>
                    {addonConfig?.packageEdition === "4gb_lite"
                      ? "4 GB Lite"
                      : addonConfig?.packageEdition === "8gb_hybrid"
                      ? "8 GB Hybrid"
                      : "16 GB+ Pro"}
                  </span>
                </button>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5 truncate hidden md:block">
              Automated document intake, classification, and policy data extraction.
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <input 
              type="file" 
              ref={fileInputRef} 
              onChange={handleFileUpload} 
              accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.xlsx,.xls" 
              multiple
              className="hidden" 
            />

            <button
              type="button"
              onClick={handleSyncFolder}
              disabled={isSyncing}
              className="flex items-center gap-1.5 h-8 px-2.5 bg-secondary text-secondary-foreground border border-border rounded-lg text-xs font-semibold hover:bg-secondary/80 transition-colors cursor-pointer whitespace-nowrap"
              title="Scan Watched Folder for new files"
            >
              <ArrowsClockwise size={13} className={isSyncing ? "animate-spin text-primary shrink-0" : "shrink-0"} />
              <span>{isSyncing ? "Scanning..." : "Scan Folder"}</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              className="flex items-center gap-1.5 h-8 px-3 bg-primary text-primary-foreground rounded-lg text-xs font-bold hover:bg-primary/90 transition-all border-none cursor-pointer shadow-xs disabled:opacity-50 whitespace-nowrap"
            >
              <UploadSimple size={13} weight="bold" className="shrink-0" />
              <span>{isUploading ? "Reading..." : "Upload Document"}</span>
            </button>

            {/* Secondary Actions Overflow (···) Menu */}
            <div className="relative" ref={headerMenuRef}>
              <button
                type="button"
                onClick={() => setShowHeaderMenu((prev) => !prev)}
                className="flex items-center justify-center h-8 w-8 bg-card text-muted-foreground hover:text-foreground border border-border rounded-lg hover:bg-muted transition-colors cursor-pointer"
                title="Folder & AI Engine Settings"
              >
                <DotsThreeVertical size={16} weight="bold" />
              </button>

              {showHeaderMenu && (
                <div
                  className="absolute right-0 top-9 z-[100] w-60 rounded-xl border border-border bg-card shadow-2xl p-1.5 flex flex-col gap-0.5 animate-in fade-in zoom-in-95 duration-100"
                  style={{ backgroundColor: "hsl(var(--card))" }}
                >
                  <div className="px-2.5 py-1.5 border-b border-border/60 mb-0.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Watched Folder</p>
                    <p className="text-[11px] font-mono text-foreground truncate mt-0.5" title={currentFolderPath || "Documents/PelSure Inbox"}>
                      {currentFolderPath || "Documents/PelSure Inbox"}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setShowHeaderMenu(false);
                      handleOpenFolder();
                    }}
                    className="flex items-center gap-2 w-full px-2.5 py-2 rounded-lg text-xs font-medium text-foreground hover:bg-muted transition-colors text-left cursor-pointer"
                  >
                    <Folder size={14} className="text-primary shrink-0" />
                    <span>Open Watched Folder</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowHeaderMenu(false);
                      setFolderInput(currentFolderPath);
                      setShowFolderModal(true);
                    }}
                    className="flex items-center gap-2 w-full px-2.5 py-2 rounded-lg text-xs font-medium text-foreground hover:bg-muted transition-colors text-left cursor-pointer"
                  >
                    <GearSix size={14} className="text-muted-foreground shrink-0" />
                    <span>Configure Folder Path</span>
                  </button>

                  <div className="my-0.5 border-t border-border/60" />

                  <button
                    type="button"
                    onClick={() => {
                      setShowHeaderMenu(false);
                      handleNavigateToPlugins();
                    }}
                    className="flex items-center justify-between gap-2 w-full px-2.5 py-2 rounded-lg text-xs font-medium text-foreground hover:bg-muted transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Package size={14} className="text-emerald-400 shrink-0" />
                      <span className="truncate">AI Engine Settings</span>
                    </div>
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 shrink-0">
                      {!addonConfig?.installed
                        ? "Install"
                        : addonConfig?.packageEdition === "4gb_lite"
                        ? "4GB Lite"
                        : addonConfig?.packageEdition === "8gb_hybrid"
                        ? "8GB"
                        : "16GB+ Pro"}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Drag & Drop Visual Hub */}
        <div 
          onClick={() => fileInputRef.current?.click()}
          className={`shrink-0 relative rounded-xl border-2 border-dashed transition-all p-3.5 2xl:p-5 text-center cursor-pointer flex flex-col items-center justify-center gap-1.5 2xl:gap-2 ${
            isDragging 
              ? "border-primary bg-primary/10 shadow-lg scale-[1.004]" 
              : "border-border/80 bg-card/60 hover:border-primary/60 hover:bg-muted/20"
          }`}
        >
          <div className="flex h-9 w-9 2xl:h-10 2xl:w-10 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20">
            <CloudArrowUp size={20} weight="bold" />
          </div>
          <div>
            <p className="text-xs font-bold text-foreground">
              {isDragging ? "Drop your files here to start scan!" : "Drag & drop policy documents, schedules, or client scans here"}
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Supports <strong className="text-foreground">PDF, PNG, JPG, WEBP, CSV, XLSX</strong> · Automatic regional extraction
            </p>
          </div>

          <div className="flex items-center gap-2.5 text-[11px] text-muted-foreground max-w-full flex-wrap justify-center mt-0.5">
            <div className="flex items-center gap-1.5">
              <Folder size={13} className="text-primary shrink-0" />
              <span className="truncate">Watched Folder: <span className="font-mono text-foreground font-medium">{currentFolderPath || "Documents/PelSure Inbox"}</span></span>
            </div>
            <span className="text-border">·</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handlePasteFromClipboard();
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-secondary text-foreground hover:bg-secondary/80 border border-border/80 transition-colors text-[11px] font-medium cursor-pointer shadow-2xs"
              title="Paste image directly from clipboard (or press Ctrl + V)"
            >
              <ClipboardText size={13} className="text-primary" />
              <span>Paste from Clipboard (Ctrl+V)</span>
            </button>
            <span className="text-border">·</span>
            <span className="text-[10.5px] text-muted-foreground">
              Tip: Copy WhatsApp image → Paste here (Ctrl+V)
            </span>
          </div>
        </div>

        {/* Documents Table */}
        <TableShell
          search={search}
          onSearch={(v) => { setSearch(v); setPage(1); }}
          searchPlaceholder="Search filename, client, policy..."
          tabs={tabs}
          activeTab={activeTab}
          onTabChange={(tab) => { setActiveTab(tab); setPage(1); }}
          headers={HEADERS}
          selectedCount={selectedDocIds.length}
          totalCount={documents.length}
          allChecked={paginated.length > 0 && paginated.every((d) => selectedDocSet.has(d.id))}
          someChecked={selectedDocIds.length > 0 && paginated.some((d) => selectedDocSet.has(d.id)) && !paginated.every((d) => selectedDocSet.has(d.id))}
          onSelectAll={toggleSelectAll}
          resultCount={filtered.length}
          entityLabel="documents"
          page={page}
          totalPages={totalPages}
          onPageChange={setPage}
          rowsPerPage={rowsPerPage}
          onRowsChange={(n) => { setRowsPerPage(n); setPage(1); }}
          extraActions={
            selectedDocIds.length > 0 ? (
              <div className="flex items-center gap-2">
                {selectedDocIds.length >= 2 && (
                  <button
                    type="button"
                    onClick={handleMergeSelectedDocs}
                    className="flex items-center gap-1.5 h-8 px-3 bg-primary/15 text-primary border border-primary/30 rounded-md text-xs font-bold hover:bg-primary/25 transition-colors cursor-pointer whitespace-nowrap"
                    title="Merge Front + Back ID cards or multi-page scans into a single unified record"
                  >
                    <Sparkle size={14} weight="fill" />
                    Merge ({selectedDocIds.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleBulkDelete}
                  className="flex items-center gap-1.5 h-8 px-3 bg-destructive/10 text-destructive border border-destructive/20 rounded-md text-xs font-semibold hover:bg-destructive/20 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Trash size={14} />
                  Delete ({selectedDocIds.length})
                </button>
              </div>
            ) : null
          }
        >
          {paginated.length === 0 ? (
            <EmptyState
              icon={<FileText size={24} weight="duotone" />}
              title="No documents yet"
              subtitle="Drop any policy PDF into your 'PelSure Inbox' folder or click 'Upload Document' above."
              colSpan={HEADERS.length + 1}
            />
          ) : (
            paginated.map((doc) => {
              const isChecked = selectedDocSet.has(doc.id);
              const ext = (doc.title || doc.filename || "")?.split(".").pop()?.toUpperCase() || "DOC";
              const ageText = doc.createdAt ? formatDistanceToNow(new Date(doc.createdAt), { addSuffix: true }) : "Just now";
              return (
                <tr 
                  key={doc.id} 
                  onClick={() => setSelectedDoc(doc)}
                  className={`border-b border-border/60 transition-colors hover:bg-muted/40 cursor-pointer ${
                    isChecked ? "bg-primary/5" : ""
                  }`}
                >
                  <td className="w-9 2xl:w-10 px-2 py-2 text-center align-middle" onClick={(e) => e.stopPropagation()}>
                    <TableCheckbox
                      checked={isChecked}
                      onChange={() => toggleSelectDoc(doc.id)}
                    />
                  </td>
                  
                  <td className="px-2 2xl:px-2.5 py-2">
                    <div className="flex items-center gap-2">
                      <div className="flex h-7 w-7 items-center justify-center rounded-md bg-muted/60 text-primary shrink-0">
                        <FileText size={14} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground truncate max-w-[115px] lg:max-w-[145px] xl:max-w-[180px] 2xl:max-w-[230px]" title={doc.title || doc.filename}>
                          {doc.title || doc.filename}
                        </p>
                        <p className="text-[10px] text-muted-foreground whitespace-nowrap truncate">
                          <span className="uppercase font-medium">{ext}</span> · {ageText}
                        </p>
                      </div>
                    </div>
                  </td>

                  <td className="px-2 py-2 whitespace-nowrap">{getStatusBadge(doc.status)}</td>
                  
                  <td className="px-2 py-2 whitespace-nowrap">{getAcceptanceBadge(doc)}</td>
                  
                  <td className="px-2.5 py-2">{formatSummary(doc)}</td>

                  <td className="px-2.5 py-2 text-right pr-3 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-end gap-1 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedDoc(doc)}
                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-primary text-primary-foreground text-[11px] font-semibold hover:bg-primary/90 transition-colors cursor-pointer shadow-xs whitespace-nowrap"
                        title="Review & Bind Policy"
                      >
                        <Eye size={12} weight="bold" className="shrink-0" />
                        <span>Review</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => handleDeleteDoc(doc, e)}
                        className="inline-flex items-center justify-center h-7 w-7 rounded-lg border border-border bg-card text-muted-foreground hover:text-destructive hover:bg-destructive/10 hover:border-destructive/30 transition-colors cursor-pointer shrink-0"
                        title="Delete Document"
                      >
                        <Trash size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })
          )}
        </TableShell>

      {/* Change Watched Folder Modal */}
      {showFolderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="relative flex flex-col w-full max-w-lg bg-card border border-border rounded-xl shadow-2xl overflow-hidden p-6 gap-4">
            <div>
              <h2 className="text-sm font-bold text-foreground">Configure Watched Inbox Folder</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                PelSure monitors this folder on your system. Any dropped PDF or image will be auto-scanned.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Folder Absolute Path</label>
              <input
                type="text"
                value={folderInput}
                onChange={(e) => setFolderInput(e.target.value)}
                placeholder="e.g. C:\Users\YourName\Documents\PelSure Inbox"
                className="w-full rounded-md border border-border bg-input px-3 py-2 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowFolderModal(false)}
                className="h-8 px-3.5 rounded-md border border-border bg-background text-xs font-medium text-foreground hover:bg-muted cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveCustomFolder}
                className="h-8 px-4 rounded-md bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 cursor-pointer shadow-xs"
              >
                Save & Watch
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Side-by-Side Review Studio Modal */}
      {selectedDoc && (
        <DocumentReviewModal
          isOpen={Boolean(selectedDoc)}
          onClose={async () => {
            setSelectedDoc(null);
            await refreshDocuments();
          }}
          document={selectedDoc}
          setActivePage={setActivePage}
          onPolicyCreated={async () => {
            await refreshDocuments();
          }}
          onLeadCreated={async () => {
            await refreshDocuments();
            if (typeof setActivePage === "function") {
              setActivePage("Leads");
            }
          }}
          onDeleted={async () => {
            await refreshDocuments();
          }}
        />
      )}
    </div>
  );
}
