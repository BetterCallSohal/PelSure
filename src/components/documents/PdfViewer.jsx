// src/components/documents/PdfViewer.jsx — High-Performance Canvas PDF Viewer for PelSure
import React, { useState, useEffect, useRef, useCallback } from "react";
import * as pdfjsLib from "pdfjs-dist";
import {
  CaretLeft,
  CaretRight,
  MagnifyingGlassPlus,
  MagnifyingGlassMinus,
  ArrowsInLineHorizontal,
  ArrowSquareOut,
  DownloadSimple,
  Printer,
  FilePdf,
  WarningCircle,
  SpinnerGap,
} from "@phosphor-icons/react";
import useAppStore from "../../store/useAppStore";
import { showToast } from "../../utils/showToast";

// Initialize PDF.js worker safely
if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
  try {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url
    ).toString();
  } catch (e) {
    console.warn("[PdfViewer] Failed initializing worker url:", e);
  }
}

/**
 * Safely converts various data formats (base64 string, data URL, ArrayBuffer, Uint8Array) into Uint8Array.
 */
function toUint8Array(data) {
  if (!data) return null;
  if (data instanceof Uint8Array) {
    if (data.byteLength === 0 || (data.buffer && data.buffer.byteLength === 0)) {
      return null;
    }
    // Always return a fresh copy so PDF.js worker transfer never detaches the source buffer
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    return copy;
  }
  if (data instanceof ArrayBuffer) {
    if (data.byteLength === 0) return null;
    return new Uint8Array(data.slice(0));
  }

  if (typeof data === "string") {
    let base64 = data;
    if (data.startsWith("data:")) {
      const parts = data.split(",");
      base64 = parts[1] || "";
    }
    base64 = base64.trim();
    if (!base64) return null;

    const binaryStr = atob(base64);
    const len = binaryStr.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    return bytes;
  }
  return null;
}

/**
 * Sanitizes a file name for safe filesystem operations.
 */
function sanitizeFileName(name) {
  if (!name || typeof name !== "string") return "document.pdf";
  // Remove directory traversal characters and forbidden filesystem symbols
  const clean = name.replace(/[/\\?%*:|"<>]/g, "_").replace(/\.\.+/g, ".");
  return clean.toLowerCase().endsWith(".pdf") ? clean : `${clean}.pdf`;
}

export default function PdfViewer({
  data,
  filePath = "",
  fileName = "Document.pdf",
  onDownload,
  className = "",
}) {
  const [pdfDoc, setPdfDoc] = useState(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [scale, setScale] = useState(0.90);
  const [loading, setLoading] = useState(true);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState(null);
  const [openingExternal, setOpeningExternal] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);

  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const renderTaskRef = useRef(null);

  // ── 1. Load PDF Document (Using Blob URL so Worker.postMessage NEVER detaches ArrayBuffers) ──
  useEffect(() => {
    let isCancelled = false;
    let activeBlobUrl = null;
    let activeLoadingTask = null;
    setLoading(true);
    setError(null);
    setPdfDoc(null);
    setCurrentPage(1);
    setPageInput("1");

    const loadPdf = async () => {
      try {
        let bytes = toUint8Array(data);

        // Check in-memory document cache
        if ((!bytes || bytes.length === 0) && typeof window !== "undefined" && window.__BROS_DOC_BYTES_CACHE__ && fileName) {
          const cached = window.__BROS_DOC_BYTES_CACHE__[fileName];
          if (cached) {
            bytes = toUint8Array(cached);
          }
        }

        // Self-recovery: if in-memory buffer was detached or empty, read directly from local disk
        if (!bytes || bytes.length === 0) {
          try {
            const { readFile } = await import("@tauri-apps/plugin-fs");
            const { join } = await import("@tauri-apps/api/path");
            const { getInboxPath } = await import("../../lib/inboxWatcher");
            let targetPath = filePath;
            if (!targetPath && fileName) {
              const inbox = await getInboxPath();
              if (inbox) targetPath = await join(inbox, fileName);
            }
            if (targetPath) {
              const diskBytes = await readFile(targetPath);
              if (diskBytes && diskBytes.byteLength > 0) {
                bytes = Uint8Array.from(diskBytes);
              }
            }
          } catch {
            // Handled cleanly by inline fallback UI
          }
        }

        if (!bytes || bytes.length === 0) {
          throw new Error("No readable PDF binary data found in document record.");
        }

        // Allocate a brand-new, unshared Uint8Array & ArrayBuffer for this worker instance
        // Using { data: safeCopy } avoids Tauri's connect-src CSP restriction on blob: URLs,
        // while Uint8Array.from() guarantees the source buffer in React state is never detached.
        const safeCopy = Uint8Array.from(bytes);

        activeLoadingTask = pdfjsLib.getDocument({
          data: safeCopy,
          cMapUrl: "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.0.379/cmaps/",
          cMapPacked: true,
          enableScripting: false,
          isEvalSupported: false,
          disableAutoFetch: true,
        });

        const doc = await activeLoadingTask.promise;
        if (isCancelled) return;

        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setLoading(false);
      } catch (err) {
        if (isCancelled) return;
        setError(err?.message || "Failed to parse PDF document.");
        setLoading(false);
      }
    };

    loadPdf();

    return () => {
      isCancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch (e) {}
      }
      if (activeLoadingTask) {
        try {
          activeLoadingTask.destroy();
        } catch (e) {}
      }
    };
  }, [data]);

  // ── 2. Render Page to Canvas ───────────────────────────────────────────────
  const renderCurrentPage = useCallback(async () => {
    if (!pdfDoc || !canvasRef.current || currentPage < 1 || currentPage > numPages) return;

    // Cancel any ongoing rendering task
    if (renderTaskRef.current) {
      try {
        renderTaskRef.current.cancel();
      } catch (e) {}
    }

    setRendering(true);

    try {
      const page = await pdfDoc.getPage(currentPage);
      const canvas = canvasRef.current;
      if (!canvas) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const viewport = page.getViewport({ scale: scale * dpr });

      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.style.width = `${Math.floor(viewport.width / dpr)}px`;
      canvas.style.height = `${Math.floor(viewport.height / dpr)}px`;

      const ctx = canvas.getContext("2d", { alpha: false });
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const renderContext = {
        canvasContext: ctx,
        viewport: viewport,
      };

      const task = page.render(renderContext);
      renderTaskRef.current = task;

      await task.promise;
      renderTaskRef.current = null;
      setRendering(false);
    } catch (err) {
      if (err?.name === "RenderingCancelledException") {
        // Normal cancellation when user rapidly changes page/zoom
        return;
      }
      console.error("[PdfViewer] Page render error:", err);
      setRendering(false);
    }
  }, [pdfDoc, currentPage, numPages, scale]);

  useEffect(() => {
    renderCurrentPage();
  }, [renderCurrentPage]);

  // Sync pageInput with currentPage
  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  // ── 3. Page Navigation Handlers ────────────────────────────────────────────
  const goToPage = (pageNo) => {
    const target = Math.max(1, Math.min(numPages, pageNo));
    setCurrentPage(target);
    setPageInput(String(target));
  };

  const handlePageInputSubmit = (e) => {
    if (e.key === "Enter") {
      const parsed = parseInt(pageInput, 10);
      if (!isNaN(parsed)) {
        goToPage(parsed);
      } else {
        setPageInput(String(currentPage));
      }
    }
  };

  // ── 4. Zoom Handlers ───────────────────────────────────────────────────────
  const zoomIn = () => setScale((prev) => Math.min(3.0, Number((prev + 0.10).toFixed(2))));
  const zoomOut = () => setScale((prev) => Math.max(0.4, Number((prev - 0.10).toFixed(2))));
  const resetZoom = () => setScale(0.90);

  const fitWidth = () => {
    if (!containerRef.current || !pdfDoc) return;
    pdfDoc.getPage(currentPage).then((page) => {
      const baseViewport = page.getViewport({ scale: 1 });
      const availableWidth = containerRef.current.clientWidth - 48; // padding margin
      if (availableWidth > 100) {
        const targetScale = Number((availableWidth / baseViewport.width).toFixed(2));
        setScale(Math.max(0.5, Math.min(2.5, targetScale)));
      }
    });
  };

  // ── 5. Open in System App Handler (Desktop Native) ──────────────────────────
  const handleOpenInSystemApp = async () => {
    setOpeningExternal(true);
    const safeName = sanitizeFileName(fileName);

    try {
      // 1. Native Tauri Temp File + Opener
      const { tempDir } = await import("@tauri-apps/api/path");
      const { writeFile } = await import("@tauri-apps/plugin-fs");
      const { openPath } = await import("@tauri-apps/plugin-opener");

      const tDir = await tempDir();
      const sep = tDir.endsWith("/") || tDir.endsWith("\\") ? "" : "/";
      const tempFilePath = `${tDir}${sep}pelsure_${Date.now()}_${safeName}`;

      const bytes = toUint8Array(data);
      if (!bytes) throw new Error("Could not decode document bytes.");

      await writeFile(tempFilePath, bytes);
      await openPath(tempFilePath);

      useAppStore.getState().showNotification?.(
        `Opened "${safeName}" in system default viewer.`,
        "success"
      );
      setOpeningExternal(false);
      return;
    } catch (tauriErr) {
      console.warn("[PdfViewer] Tauri native openPath not available, trying browser tab", tauriErr);
    }

    // 2. Browser Blob Fallback
    try {
      const bytes = toUint8Array(data);
      const blob = new Blob([bytes], { type: "application/pdf" });
      const blobUrl = URL.createObjectURL(blob);
      window.open(blobUrl, "_blank");
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
      useAppStore.getState().showNotification?.(`Opened "${safeName}" in browser.`, "success");
    } catch (fallbackErr) {
      console.error("[PdfViewer] Failed opening external:", fallbackErr);
      useAppStore.getState().showNotification?.(
        `Could not open "${safeName}" in system app. Please use Download.`,
        "error"
      );
    } finally {
      setOpeningExternal(false);
    }
  };

  // ── 6. Multi-Page High-Res Print Handler ───────────────────────────────────
  const handlePrint = async () => {
    if (isPrinting) return;

    if (!pdfDoc) {
      handleOpenInSystemApp();
      return;
    }

    setIsPrinting(true);
    useAppStore.getState().showNotification?.(
      `Preparing all ${pdfDoc.numPages} page(s) for print...`,
      "info"
    );

    try {
      // Create a hidden print iframe
      const iframe = document.createElement("iframe");
      iframe.id = "pelsure-pdf-print-iframe";
      iframe.style.position = "fixed";
      iframe.style.right = "0";
      iframe.style.bottom = "0";
      iframe.style.width = "0";
      iframe.style.height = "0";
      iframe.style.border = "0";
      iframe.style.visibility = "hidden";
      document.body.appendChild(iframe);

      const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!iframeDoc) {
        throw new Error("Unable to create print frame");
      }

      // Render all pages in document at crisp 2.0x print scale
      const pageImages = [];
      for (let p = 1; p <= pdfDoc.numPages; p++) {
        const page = await pdfDoc.getPage(p);
        const viewport = page.getViewport({ scale: 2.0 });
        const offscreenCanvas = document.createElement("canvas");
        offscreenCanvas.width = viewport.width;
        offscreenCanvas.height = viewport.height;
        const ctx = offscreenCanvas.getContext("2d");
        await page.render({ canvasContext: ctx, viewport }).promise;
        pageImages.push(offscreenCanvas.toDataURL("image/png"));
      }

      const printHtml = `
        <!DOCTYPE html>
        <html>
        <head>
          <title>${fileName || "Document"}</title>
          <style>
            @page {
              margin: 0;
              size: auto;
            }
            body {
              margin: 0;
              padding: 0;
              background: #fff;
            }
            .pdf-print-sheet {
              page-break-after: always;
              break-after: page;
              width: 100%;
              display: block;
              margin: 0;
              padding: 0;
            }
            .pdf-print-sheet:last-child {
              page-break-after: auto;
              break-after: auto;
            }
            .pdf-print-sheet img {
              width: 100%;
              height: auto;
              display: block;
            }
          </style>
        </head>
        <body>
          ${pageImages.map((src) => `<div class="pdf-print-sheet"><img src="${src}" alt="Page" /></div>`).join("")}
        </body>
        </html>
      `;

      iframeDoc.open();
      iframeDoc.write(printHtml);
      iframeDoc.close();

      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch (printErr) {
          console.warn("[PdfViewer] iframe print error, falling back to system app", printErr);
          handleOpenInSystemApp();
        } finally {
          setIsPrinting(false);
          setTimeout(() => iframe.remove(), 10000);
        }
      }, 350);
    } catch (err) {
      console.error("[PdfViewer] handlePrint error:", err);
      setIsPrinting(false);
      handleOpenInSystemApp();
    }
  };

  // ── Loading State ──────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className={`flex flex-col items-center justify-center py-20 px-4 text-center space-y-3 ${className}`}>
        <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center animate-pulse">
          <SpinnerGap size={26} className="animate-spin" />
        </div>
        <div>
          <p className="text-sm font-bold text-foreground">Rendering PDF Document</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            Loading pages and initializing high-fidelity typography...
          </p>
        </div>
      </div>
    );
  }

  // ── Error State ────────────────────────────────────────────────────────────
  if (error) {
    return (
      <div className={`flex flex-col items-center justify-center py-16 px-6 text-center space-y-4 max-w-lg mx-auto ${className}`}>
        <div className="w-14 h-14 rounded-2xl bg-rose-500/10 text-rose-400 flex items-center justify-center border border-rose-500/20">
          <WarningCircle size={30} weight="duotone" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-foreground">Unable to Display PDF Preview</h3>
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
            The document format could not be rendered inside the embedded viewer ({error}). You can open it in your system's default PDF viewer or download the file directly.
          </p>
        </div>
        <div className="flex items-center gap-2 pt-2 flex-wrap justify-center">
          <button
            type="button"
            onClick={handleOpenInSystemApp}
            disabled={openingExternal}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors border-none cursor-pointer disabled:opacity-50"
          >
            <ArrowSquareOut size={14} weight="bold" />
            <span>{openingExternal ? "Opening..." : "Open in System PDF Viewer"}</span>
          </button>
          {onDownload && (
            <button
              type="button"
              onClick={onDownload}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl border border-border bg-background hover:bg-muted text-foreground text-xs font-semibold transition-colors cursor-pointer"
            >
              <DownloadSimple size={14} weight="bold" />
              <span>Download File</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // ── Standard PDF Viewer Interface ──────────────────────────────────────────
  return (
    <div className={`flex flex-col h-full w-full select-none ${className}`}>
      {/* Viewer Control Toolbar */}
      <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-2 border-b border-border bg-muted/40 flex-wrap text-xs">
        {/* Left: Page Navigation */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => goToPage(currentPage - 1)}
            disabled={currentPage <= 1 || rendering}
            className="w-7 h-7 rounded-lg border border-border/70 bg-card hover:bg-muted text-foreground disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center transition-colors cursor-pointer"
            title="Previous Page"
          >
            <CaretLeft size={13} weight="bold" />
          </button>

          <div className="flex items-center gap-1 text-xs text-muted-foreground font-medium px-1">
            <span>Page</span>
            <input
              type="text"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onKeyDown={handlePageInputSubmit}
              onBlur={() => setPageInput(String(currentPage))}
              className="w-9 h-7 text-center rounded-lg border border-border bg-background text-foreground font-mono text-xs focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <span>of {numPages}</span>
          </div>

          <button
            type="button"
            onClick={() => goToPage(currentPage + 1)}
            disabled={currentPage >= numPages || rendering}
            className="w-7 h-7 rounded-lg border border-border/70 bg-card hover:bg-muted text-foreground disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center transition-colors cursor-pointer"
            title="Next Page"
          >
            <CaretRight size={13} weight="bold" />
          </button>
        </div>

        {/* Center: Zoom Controls */}
        <div className="flex items-center gap-1 bg-background/80 px-2 py-0.5 rounded-xl border border-border/70">
          <button
            type="button"
            onClick={zoomOut}
            disabled={scale <= 0.4 || rendering}
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-40 transition-colors border-none bg-transparent cursor-pointer"
            title="Zoom Out"
          >
            <MagnifyingGlassMinus size={14} />
          </button>

          <button
            type="button"
            onClick={resetZoom}
            className="px-1.5 py-0.5 rounded text-[11px] font-mono text-foreground hover:bg-muted transition-colors border-none bg-transparent cursor-pointer font-semibold"
            title="Reset to 100%"
          >
            {Math.round(scale * 100)}%
          </button>

          <button
            type="button"
            onClick={zoomIn}
            disabled={scale >= 3.0 || rendering}
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-40 transition-colors border-none bg-transparent cursor-pointer"
            title="Zoom In"
          >
            <MagnifyingGlassPlus size={14} />
          </button>

          <div className="w-[1px] h-3.5 bg-border mx-1" />

          <button
            type="button"
            onClick={fitWidth}
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors border-none bg-transparent cursor-pointer"
            title="Fit to Width"
          >
            <ArrowsInLineHorizontal size={14} />
          </button>
        </div>

        {/* Right: External Actions */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleOpenInSystemApp}
            disabled={openingExternal}
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-border/70 bg-card hover:bg-muted text-muted-foreground hover:text-foreground text-xs font-semibold transition-colors cursor-pointer"
            title="Open in System Default PDF Viewer (Adobe Acrobat, Edge, etc.)"
          >
            <ArrowSquareOut size={12} weight="bold" />
            <span className="hidden sm:inline">System App</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            disabled={isPrinting}
            className="pdf-print-action-trigger inline-flex items-center justify-center w-7 h-7 rounded-lg border border-border/70 bg-card hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
            title={isPrinting ? "Preparing all pages for print..." : "Print All Pages"}
          >
            {isPrinting ? (
              <SpinnerGap size={13} className="animate-spin text-primary" />
            ) : (
              <Printer size={13} />
            )}
          </button>

          {onDownload && (
            <button
              type="button"
              onClick={onDownload}
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors border-none cursor-pointer"
              title="Download File"
            >
              <DownloadSimple size={12} weight="bold" />
              <span>Download</span>
            </button>
          )}
        </div>
      </div>

      {/* Canvas Viewport Scroll Area */}
      <div
        ref={containerRef}
        className="flex-1 overflow-auto p-4 sm:p-6 bg-muted/15 min-h-[480px] max-h-[75vh]"
      >
        <div className="relative w-fit mx-auto shadow-2xl rounded-lg border border-border/60 bg-white">
          <canvas ref={canvasRef} className="block shrink-0" />
          {rendering && (
            <div className="absolute inset-0 bg-background/30 backdrop-blur-[1px] flex items-center justify-center">
              <SpinnerGap size={24} className="text-primary animate-spin" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
