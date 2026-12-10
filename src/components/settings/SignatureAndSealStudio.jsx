import { useState, useRef, useEffect, useCallback } from "react";
import {
  PenNib,
  Stamp,
  Eraser,
  ArrowCounterClockwise,
  UploadSimple,
  Trash,
  CheckCircle,
  Sparkle,
  Image,
  Eye,
  SlidersHorizontal,
} from "@phosphor-icons/react";

import { useSettings } from "../../SettingsContext";
import { REGION_PRESETS } from "../../config/regionPresets";

const PEN_COLORS = [
  { label: "Executive Blue", value: "#1e3a8a", preview: "#1e3a8a" },
  { label: "Classic Black", value: "#0f172a", preview: "#0f172a" },
  { label: "Royal Ink", value: "#2563eb", preview: "#2563eb" },
];

const PEN_WIDTHS = [
  { label: "Fine (2px)", value: 2 },
  { label: "Normal (3px)", value: 3 },
  { label: "Bold (4px)", value: 4 },
];

export default function SignatureAndSealStudio({
  signature,
  onSignatureChange,
  seal,
  onSealChange,
  signatoryName = "",
  onSignatoryNameChange,
  signatoryTitle = "",
  onSignatoryTitleChange,
  sealScale = 90,
  onSealScaleChange,
  sealOpacity = 85,
  onSealOpacityChange,
}) {
  const { settings } = useSettings();
  const activeRegionCode = String(settings?.agencyRegion || settings?.region || settings?.regionCode || "MY").toUpperCase();
  const activePreset = REGION_PRESETS[activeRegionCode] || REGION_PRESETS.MY;
  const canvasRef = useRef(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [penColor, setPenColor] = useState("#1e3a8a");
  const [penWidth, setPenWidth] = useState(3);
  const [strokeHistory, setStrokeHistory] = useState([]);
  const [activeMode, setActiveMode] = useState("draw"); // "draw" | "upload"
  const fileInputRef = useRef(null);
  const sealInputRef = useRef(null);

  // Initialize canvas with existing signature or transparent background
  const redrawCanvas = useCallback(
    (history) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (history.length === 0 && signature && signature.startsWith("data:image")) {
        const img = new window.Image();
        img.crossOrigin = "anonymous";
        img.onload = () => {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        };
        img.src = signature;
        return;
      }

      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      history.forEach((stroke) => {
        if (stroke.points.length < 2) return;
        ctx.beginPath();
        ctx.strokeStyle = stroke.color;
        ctx.lineWidth = stroke.width;
        ctx.moveTo(stroke.points[0].x, stroke.points[0].y);

        for (let i = 1; i < stroke.points.length; i++) {
          const xc = (stroke.points[i - 1].x + stroke.points[i].x) / 2;
          const yc = (stroke.points[i - 1].y + stroke.points[i].y) / 2;
          ctx.quadraticCurveTo(stroke.points[i - 1].x, stroke.points[i - 1].y, xc, yc);
        }
        ctx.stroke();
      });
    },
    [signature]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = 460;
    canvas.height = 160;
    redrawCanvas(strokeHistory);
  }, [redrawCanvas, strokeHistory]);

  const getCoordinates = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDrawing(true);
    const coords = getCoordinates(e);
    const newStroke = {
      color: penColor,
      width: penWidth,
      points: [coords],
    };
    setStrokeHistory((prev) => [...prev, newStroke]);
  };

  const handlePointerMove = (e) => {
    if (!isDrawing) return;
    const coords = getCoordinates(e);
    setStrokeHistory((prev) => {
      if (prev.length === 0) return prev;
      const lastStroke = { ...prev[prev.length - 1] };
      lastStroke.points = [...lastStroke.points, coords];
      const updated = [...prev.slice(0, -1), lastStroke];
      redrawCanvas(updated);
      return updated;
    });
  };

  const handlePointerUp = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    exportCanvas();
  };

  const exportCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL("image/png");
    onSignatureChange?.(dataUrl);
  };

  const handleClear = () => {
    setStrokeHistory([]);
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    onSignatureChange?.("");
  };

  const handleUndo = () => {
    if (strokeHistory.length === 0) return;
    const updated = strokeHistory.slice(0, -1);
    setStrokeHistory(updated);
    redrawCanvas(updated);
    setTimeout(exportCanvas, 50);
  };

  const handleSignatureFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      onSignatureChange?.(ev.target.result);
      setStrokeHistory([]);
    };
    reader.readAsDataURL(file);
  };

  const handleSealFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      onSealChange?.(ev.target.result);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6">
      {/* ── Signatory Metadata ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-foreground">
            Authorized Signatory Name
          </label>
          <input
            type="text"
            value={signatoryName}
            onChange={(e) => onSignatoryNameChange?.(e.target.value)}
            placeholder={activePreset?.exampleBrokerName || "e.g. Ahmad Razali Bin Rosli"}
            className="w-full rounded-md border border-border bg-input px-3.5 py-2 text-xs text-foreground outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all placeholder:text-muted-foreground"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-foreground">
            Signatory Designation / Official Title
          </label>
          <input
            type="text"
            value={signatoryTitle}
            onChange={(e) => onSignatoryTitleChange?.(e.target.value)}
            placeholder="e.g. Principal Officer & Licensed Broker"
            className="w-full rounded-md border border-border bg-input px-3.5 py-2 text-xs text-foreground outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all placeholder:text-muted-foreground"
          />
        </div>
      </div>

      {/* ── Two Columns: Signature Pad & Rubber Stamp ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Column: Digital Signature Pad */}
        <div className="rounded-xl border border-border/80 bg-muted/10 p-5 flex flex-col justify-between shadow-xs">
          <div>
            <div className="flex items-center justify-between border-b border-border/60 pb-3 mb-4">
              <div className="flex items-center gap-2">
                <PenNib size={16} className="text-primary" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                  Digital Signature Pad
                </h4>
              </div>
              <div className="flex items-center gap-1 bg-background/80 p-0.5 rounded-lg border border-border/60">
                <button
                  type="button"
                  onClick={() => setActiveMode("draw")}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-all cursor-pointer ${
                    activeMode === "draw"
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Draw Pad
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMode("upload")}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-all cursor-pointer ${
                    activeMode === "upload"
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Upload File
                </button>
              </div>
            </div>

            {activeMode === "draw" ? (
              <div className="space-y-3">
                {/* Canvas Controls */}
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-muted-foreground font-medium">Ink:</span>
                    {PEN_COLORS.map((c) => (
                      <button
                        key={c.value}
                        type="button"
                        onClick={() => setPenColor(c.value)}
                        style={{ backgroundColor: c.preview }}
                        className={`h-5 w-5 rounded-full border-2 transition-transform cursor-pointer ${
                          penColor === c.value
                            ? "border-primary scale-110 shadow-xs"
                            : "border-transparent hover:scale-105"
                        }`}
                        title={c.label}
                      />
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-muted-foreground font-medium">Width:</span>
                    <div className="flex gap-1">
                      {PEN_WIDTHS.map((w) => (
                        <button
                          key={w.value}
                          type="button"
                          onClick={() => setPenWidth(w.value)}
                          className={`px-2 py-0.5 text-[10px] font-semibold rounded-md border cursor-pointer transition-all ${
                            penWidth === w.value
                              ? "border-primary bg-primary/10 text-primary"
                              : "border-border text-muted-foreground hover:bg-muted"
                          }`}
                        >
                          {w.label.split(" ")[0]}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Canvas Drawing Area */}
                <div className="relative rounded-lg border border-dashed border-border/90 bg-white/95 dark:bg-[#090e17] overflow-hidden shadow-inner flex items-center justify-center p-2">
                  <canvas
                    ref={canvasRef}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    className="w-full h-36 touch-none cursor-crosshair"
                  />
                  {!signature && strokeHistory.length === 0 && (
                    <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center text-muted-foreground/50 gap-1.5">
                      <PenNib size={22} weight="light" />
                      <span className="text-[11px] font-medium tracking-wide">
                        Draw signature here with mouse or touch
                      </span>
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="flex items-center justify-between pt-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleUndo}
                      disabled={strokeHistory.length === 0}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-border bg-background text-[11px] font-medium text-foreground hover:bg-muted disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      <ArrowCounterClockwise size={13} /> Undo
                    </button>
                    <button
                      type="button"
                      onClick={handleClear}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-border bg-background text-[11px] font-medium text-foreground hover:bg-muted transition-colors cursor-pointer"
                    >
                      <Eraser size={13} /> Clear
                    </button>
                  </div>
                  {signature && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                      <CheckCircle size={13} weight="fill" /> Active Signature Captured
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-4 py-2">
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-border/80 hover:border-primary/70 rounded-xl bg-background/50 hover:bg-primary/5 transition-all cursor-pointer text-center group"
                >
                  <UploadSimple
                    size={28}
                    className="text-muted-foreground group-hover:text-primary transition-colors mb-2"
                  />
                  <p className="text-xs font-semibold text-foreground">
                    Click to browse signature image
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Transparent PNG, JPG, or SVG recommended
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/svg+xml"
                    onChange={handleSignatureFileUpload}
                    className="hidden"
                  />
                </div>

                {signature && (
                  <div className="flex items-center justify-between p-3 rounded-lg border border-border/80 bg-background">
                    <div className="flex items-center gap-3">
                      <img
                        src={signature}
                        alt="Signature Preview"
                        className="h-10 max-w-[120px] object-contain bg-white/90 rounded-md p-1 border border-border"
                      />
                      <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1">
                        <CheckCircle size={13} weight="fill" /> Signature Loaded
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSignatureChange?.("")}
                      className="p-1.5 rounded-md text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                      title="Remove signature"
                    >
                      <Trash size={14} />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Official Agency Rubber Stamp / Seal */}
        <div className="rounded-xl border border-border/80 bg-muted/10 p-5 flex flex-col justify-between shadow-xs">
          <div>
            <div className="flex items-center justify-between border-b border-border/60 pb-3 mb-4">
              <div className="flex items-center gap-2">
                <Stamp size={16} className="text-primary" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                  Agency Rubber Stamp / Seal
                </h4>
              </div>
              {seal && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-400">
                  <CheckCircle size={12} weight="fill" /> Stamp Active
                </span>
              )}
            </div>

            {!seal ? (
              <div
                onClick={() => sealInputRef.current?.click()}
                className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-border/80 hover:border-primary/70 rounded-xl bg-background/50 hover:bg-primary/5 transition-all cursor-pointer text-center group"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary border border-primary/20 group-hover:scale-110 transition-transform mb-3">
                  <Stamp size={24} weight="duotone" />
                </div>
                <p className="text-xs font-semibold text-foreground">
                  Upload Official Circular / Oval Rubber Stamp
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5 max-w-xs">
                  Upload your agency's official seal (transparent PNG recommended) to auto-stamp policy documents
                </p>
                <input
                  ref={sealInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/svg+xml"
                  onChange={handleSealFileUpload}
                  className="hidden"
                />
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between p-3 rounded-lg border border-border/80 bg-background">
                  <div className="flex items-center gap-3">
                    <img
                      src={seal}
                      alt="Rubber Stamp Preview"
                      style={{ opacity: (sealOpacity ?? 85) / 100 }}
                      className="h-14 w-14 object-contain rounded-md border border-border bg-white/95 p-1"
                    />
                    <div>
                      <div className="text-xs font-bold text-foreground">
                        Official Rubber Stamp
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Auto-stamps authorized endorsement & schedule boxes
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSealChange?.("")}
                    className="p-1.5 rounded-md text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                    title="Remove rubber stamp"
                  >
                    <Trash size={14} />
                  </button>
                </div>

                {/* Stamp Appearance Controls */}
                <div className="space-y-3 rounded-lg border border-border/60 bg-muted/20 p-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-foreground">
                      Stamp Scale / Diameter:
                    </span>
                    <span className="font-mono font-bold text-primary">
                      {sealScale ?? 90}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min="65"
                    max="130"
                    value={sealScale ?? 90}
                    onChange={(e) => onSealScaleChange?.(Number(e.target.value))}
                    className="w-full h-1.5 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
                  />

                  <div className="flex items-center justify-between pt-1">
                    <span className="font-medium text-foreground">
                      Stamp Inking Opacity:
                    </span>
                    <span className="font-mono font-bold text-primary">
                      {sealOpacity ?? 85}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="50"
                    max="100"
                    value={sealOpacity ?? 85}
                    onChange={(e) => onSealOpacityChange?.(Number(e.target.value))}
                    className="w-full h-1.5 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Bottom Section: Realistic Live Document Verification Box ── */}
      <div className="rounded-xl border border-border/80 bg-card p-5 shadow-xs">
        <div className="flex items-center justify-between border-b border-border/60 pb-3 mb-4">
          <div className="flex items-center gap-2">
            <Eye size={16} className="text-primary" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
              Live A4 Document Stamp & Signature Preview
            </h4>
          </div>
          <span className="text-[11px] text-muted-foreground">
            How your official signature & seal appear on printed A4 policy schedules
          </span>
        </div>

        <div className="bg-[#ffffff] text-[#0f172a] p-6 rounded-lg border border-[#cbd5e1] max-w-md mx-auto shadow-md">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748b] border-b border-[#e2e8f0] pb-1.5 mb-3">
            Authorized Signatory & Seal Verification
          </div>

          <div className="relative min-h-[95px] flex items-center justify-center p-2">
            {/* Live Handwritten Signature */}
            {signature ? (
              <img
                src={signature}
                alt="Digital Signature"
                className="max-h-20 max-w-[220px] object-contain relative z-10"
              />
            ) : (
              <div className="text-xs italic text-[#94a3b8] py-4">
                [ No signature drawn yet ]
              </div>
            )}

            {/* Overlapping Agency Rubber Stamp */}
            {seal && (
              <img
                src={seal}
                alt="Agency Seal"
                style={{
                  width: `${sealScale ?? 90}px`,
                  height: `${sealScale ?? 90}px`,
                  opacity: (sealOpacity ?? 85) / 100,
                }}
                className="absolute right-3 top-0 object-contain pointer-events-none z-20"
              />
            )}
          </div>

          <div className="border-t border-[#0f172a] pt-1.5 mt-1 text-center">
            <div className="text-xs font-extrabold text-[#0f172a]">
              {signatoryName || "Authorized Signatory"}
            </div>
            <div className="text-[10.5px] text-[#475569] font-medium">
              {signatoryTitle || "Licensed Insurance Broker"}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
