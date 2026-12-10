// src/components/leads/QuickCallbackModal.jsx — 1-Click Callback & Follow-Up Bridge (PelSure Design System)
import { useState, useMemo, useEffect } from "react";
import {
  PhoneCall,
  Calendar,
  Clock,
  CheckCircle,
  WarningCircle,
  X,
  User,
  NotePencil,
  Lightning,
  Sparkle,
  Phone,
  EnvelopeSimple,
  ShieldCheck,
  Tag,
} from "@phosphor-icons/react";
import useAppStore from "../../store/useAppStore";
import { useSettings } from "../../context/SettingsContext.jsx";
import { cleanProspectName, matchLeadToExistingClient } from "../../utils/leadParser";
import { formatPhoneNumber } from "../../utils/phoneFormatter";
import { openExternalUrl } from "../../utils/openExternalUrl";
import DateField, { extractYmd } from "../ui/DateField";

const PRIORITIES = [
  { value: "Normal", label: "Normal", color: "text-sky-400", border: "border-sky-500/30", bg: "bg-sky-500/10" },
  { value: "High", label: "High Priority", color: "text-amber-400", border: "border-amber-500/30", bg: "bg-amber-500/10" },
  { value: "Urgent", label: "Urgent", color: "text-rose-400", border: "border-rose-500/30", bg: "bg-rose-500/10" },
];

function getPresetDates() {
  const now = new Date();

  // 1. Today + 2 hours (or 4:00 PM)
  const today4pm = new Date(now);
  today4pm.setHours(16, 0, 0, 0);
  if (now.getHours() >= 16) {
    today4pm.setHours(now.getHours() + 2, 0, 0, 0);
  }

  // 2. Tomorrow 10:00 AM
  const tomorrow10am = new Date(now);
  tomorrow10am.setDate(tomorrow10am.getDate() + 1);
  tomorrow10am.setHours(10, 0, 0, 0);

  // 3. Tomorrow 2:30 PM
  const tomorrow230pm = new Date(now);
  tomorrow230pm.setDate(tomorrow230pm.getDate() + 1);
  tomorrow230pm.setHours(14, 30, 0, 0);

  // 4. In 3 Days (10:00 AM)
  const in3Days = new Date(now);
  in3Days.setDate(in3Days.getDate() + 3);
  in3Days.setHours(10, 0, 0, 0);

  // 5. Next Monday (10:00 AM)
  const nextMonday = new Date(now);
  const day = nextMonday.getDay();
  const daysUntilMonday = (day === 0 ? 1 : 8 - day);
  nextMonday.setDate(nextMonday.getDate() + daysUntilMonday);
  nextMonday.setHours(10, 0, 0, 0);

  const toYmd = (d) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };

  const toTimeStr = (d) => {
    const h = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    return `${h}:${min}`;
  };

  return [
    {
      label: "Today 4:00 PM",
      date: toYmd(today4pm),
      time: toTimeStr(today4pm),
    },
    {
      label: "Tomorrow 10:00 AM",
      date: toYmd(tomorrow10am),
      time: "10:00",
    },
    {
      label: "Tomorrow 2:30 PM",
      date: toYmd(tomorrow230pm),
      time: "14:30",
    },
    {
      label: "In 3 Days",
      date: toYmd(in3Days),
      time: "10:00",
    },
    {
      label: "Next Monday",
      date: toYmd(nextMonday),
      time: "10:00",
    },
  ];
}

export default function QuickCallbackModal({
  lead,
  isOpen,
  onClose = () => {},
  onSuccess,
}) {
  const addFollowup = useAppStore((s) => s.addFollowup);
  const updateLead = useAppStore((s) => s.updateLead);
  const clients = useAppStore((s) => s.clients) || [];
  const showNotification = useAppStore((s) => s.showNotification);
  const { settings, regionPreset } = useSettings();
  const symbol = settings?.currencySymbol || regionPreset?.currencySymbol || "$";

  const presets = useMemo(() => getPresetDates(), []);

  const todayStr = useMemo(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }, []);

  const [date, setDate] = useState(() => presets[1].date);
  const [time, setTime] = useState(() => presets[1].time);
  const [priority, setPriority] = useState("High");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [autoMarkContacted, setAutoMarkContacted] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Initialize or reset form when lead changes
  useEffect(() => {
    if (!lead) return;
    const cleanName = cleanProspectName(lead.name) || "Prospect";
    const lob = lead.lineOfBusiness || "Insurance Intake";
    const ref = lead.leadNumber || "Lead";

    setTitle(`Callback: ${cleanName} (${ref})`);
    
    const initialNotes = [
      `Lead Follow-up: ${cleanName}`,
      `Line: ${lob}`,
      lead.riskSummary ? `Risk / Subject: ${lead.riskSummary}` : "",
      lead.phone ? `Phone: ${lead.phone}` : "",
      lead.email ? `Email: ${lead.email}` : "",
      lead.estimatedPremium ? `Est. Premium: ${symbol} ${Number(lead.estimatedPremium).toLocaleString()}` : "",
      lead.notes ? `Intake Note: ${lead.notes}` : "",
    ].filter(Boolean).join("\n");

    setNotes(initialNotes);
    setDate(presets[1].date);
    setTime(presets[1].time);
    setPriority(lead.priority === "Urgent" ? "Urgent" : "High");
    setAutoMarkContacted(lead.status === "New");
  }, [lead, presets]);

  // Handle ESC key to close
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !lead) return null;

  const cleanName = cleanProspectName(lead.name) || "Prospect";

  const handleApplyPreset = (preset) => {
    setDate(preset.date);
    setTime(preset.time);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!date) {
      showNotification("Please select a follow-up date", "error");
      return;
    }
    const cleanDate = extractYmd(date);
    if (!cleanDate) {
      showNotification("Please enter a valid follow-up date", "error");
      return;
    }
    if (cleanDate < todayStr) {
      showNotification("Follow-up date cannot be earlier than today", "error");
      return;
    }
    if (!title.trim()) {
      showNotification("Follow-up title cannot be empty", "error");
      return;
    }

    setIsSubmitting(true);
    try {
      const dueTimestamp = `${date} ${time || "10:00"}`;
      const matchedClient = lead.matchedClientId
        ? clients.find((c) => c.id === lead.matchedClientId) || null
        : matchLeadToExistingClient(lead, clients);
      const resolvedClientId = lead.matchedClientId || matchedClient?.id || "";

      const followupPayload = {
        id: `FOL-${Date.now()}`,
        type: "Call",
        title: title.trim(),
        notes: notes.trim(),
        dueDate: date, // YYYY-MM-DD for standard SQLite followups query indexing
        status: "Pending",
        done: false,
        priority: priority,
        clientId: resolvedClientId,
        clientName: cleanName,
        phone: lead.phone || null,
        policyId: null,
      };

      // 1. Insert into followups SQLite table and Zustand store
      if (typeof addFollowup === "function") {
        await addFollowup(followupPayload);
      }

      // 2. Update lead's followUpDate and optionally transition status to Contacted
      const leadUpdates = {
        followUpDate: dueTimestamp,
      };
      if (autoMarkContacted && (lead.status === "New" || !lead.status)) {
        leadUpdates.status = "Contacted";
      }

      if (typeof updateLead === "function") {
        await updateLead(lead.id, leadUpdates);
      }

      showNotification(`Callback scheduled for ${cleanName} on ${date} at ${time}`, "success");
      onSuccess?.(followupPayload);
      onClose();
    } catch (err) {
      console.error("[QuickCallbackModal] Failed to schedule callback:", err);
      showNotification("Failed to schedule callback: " + (err.message || err), "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-border bg-card shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-150"
        style={{ backgroundColor: "hsl(var(--card))" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-muted/20">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0">
              <PhoneCall size={18} weight="bold" />
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-foreground">Schedule Callback & Follow-Up</h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-primary/10 text-primary font-semibold">
                  {lead.leadNumber}
                </span>
              </div>
              <p className="text-xs text-muted-foreground truncate">
                Direct bridge to PelSure follow-up scheduler and notifications
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
            title="Close"
          >
            <X size={15} />
          </button>
        </div>

        {/* Prospect Info Strip */}
        <div className="px-5 py-2.5 bg-muted/40 border-b border-border flex items-center justify-between gap-3 text-xs flex-wrap">
          <div className="flex items-center gap-2 min-w-0">
            <User size={13} className="text-muted-foreground shrink-0" />
            <span className="font-semibold text-foreground truncate">{cleanName}</span>
            {lead.companyName && (
              <span className="text-muted-foreground truncate max-w-[140px]">({lead.companyName})</span>
            )}
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {lead.phone ? (
              <button
                type="button"
                onClick={() => {
                  const clean = String(lead.phone).replace(/[^0-9+]/g, "");
                  openExternalUrl(`tel:${clean}`);
                }}
                className="flex items-center gap-1 font-mono text-primary hover:underline cursor-pointer"
                title={`Call ${lead.phone}`}
              >
                <Phone size={12} weight="bold" />
                <span>{formatPhoneNumber(lead.phone)}</span>
              </button>
            ) : null}
            {lead.lineOfBusiness && (
              <span className="px-2 py-0.5 rounded bg-card border border-border text-[11px] font-medium text-foreground">
                {lead.lineOfBusiness}
              </span>
            )}
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-4 overflow-y-auto max-h-[75vh]">
          {/* Quick Presets */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Sparkle size={13} weight="fill" className="text-primary" />
                <span>Quick Timing Presets</span>
              </span>
              <span className="text-[11px] text-muted-foreground">Click to populate</span>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {presets.map((preset, idx) => {
                const isSelected = date === preset.date && time === preset.time;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleApplyPreset(preset)}
                    className={`h-7 px-2.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? "bg-primary text-primary-foreground border-primary font-bold shadow-2xs"
                        : "bg-card border-border/80 text-foreground hover:bg-muted"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Date & Time Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Calendar size={13} className="text-primary" />
                <span>Follow-Up Date *</span>
              </label>
              <DateField
                value={date}
                min={todayStr}
                onChange={setDate}
                invalid={!date || Boolean(extractYmd(date) && extractYmd(date) < todayStr)}
              />
              {date && extractYmd(date) && extractYmd(date) < todayStr && (
                <p className="text-[11px] text-amber-500 font-medium mt-0.5 flex items-center gap-1">
                  <WarningCircle size={13} weight="bold" />
                  Follow-up date cannot be earlier than today ({todayStr}).
                </p>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Clock size={13} className="text-primary" />
                <span>Callback Time</span>
              </label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="h-9 px-3 rounded-lg border border-border bg-background text-xs text-foreground font-mono outline-none focus:ring-1 focus:ring-primary shadow-xs"
              />
            </div>
          </div>

          {/* Priority Pills */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <Tag size={13} className="text-primary" />
              <span>Priority Level</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {PRIORITIES.map((p) => {
                const isSelected = priority === p.value;
                return (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setPriority(p.value)}
                    className={`h-8 rounded-lg text-xs font-semibold border flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      isSelected
                        ? `${p.bg} ${p.border} ${p.color} ring-1 ring-primary/40 shadow-xs font-bold`
                        : "bg-card border-border/80 text-muted-foreground hover:text-foreground hover:bg-muted"
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? "bg-current" : "bg-muted-foreground/50"}`} />
                    <span>{p.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Title */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <NotePencil size={13} className="text-primary" />
              <span>Follow-up Title *</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Callback: Client Follow-up (LD-2026-0001)"
              className="h-9 px-3 rounded-lg border border-border bg-background text-xs text-foreground outline-none focus:ring-1 focus:ring-primary shadow-xs"
            />
          </div>

          {/* Notes / Action Items */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-foreground flex items-center justify-between">
              <span>Discussion Notes / Context</span>
              <span className="text-[11px] text-muted-foreground font-normal">Pre-filled with intake risk</span>
            </label>
            <textarea
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Details on what to discuss with the prospect..."
              className="w-full text-xs font-mono p-3 rounded-lg border border-border bg-background text-foreground leading-relaxed outline-none focus:ring-1 focus:ring-primary resize-y shadow-xs"
            />
          </div>

          {/* Status Auto-transition */}
          {lead.status === "New" && (
            <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-border/60 bg-muted/20 cursor-pointer">
              <input
                type="checkbox"
                checked={autoMarkContacted}
                onChange={(e) => setAutoMarkContacted(e.target.checked)}
                className="w-4 h-4 rounded border-border text-primary focus:ring-primary"
              />
              <div className="flex flex-col">
                <span className="text-xs font-semibold text-foreground">
                  Update Lead status from "New" to "Contacted"
                </span>
                <span className="text-[11px] text-muted-foreground">
                  Moves this prospect forward in your pipeline upon scheduling
                </span>
              </div>
            </label>
          )}

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-border mt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-lg border border-border bg-card hover:bg-muted text-xs font-medium text-foreground transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !date || Boolean(extractYmd(date) && extractYmd(date) < todayStr)}
              className="h-9 px-5 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer shadow-xs inline-flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <PhoneCall size={14} weight="bold" />
              <span>{isSubmitting ? "Scheduling..." : "Schedule Callback"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
