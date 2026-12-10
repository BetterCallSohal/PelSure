// src/components/leads/IngestLeadModal.jsx — Smart Anti-XSS Inbound Lead Parser Modal
import { useState, useEffect, useRef } from "react";
import {
  X,
  Sparkle,
  WhatsappLogo,
  EnvelopeSimple,
  Globe,
  User,
  Car,
  Buildings,
  Check,
  Lightning,
  UserPlus,
  LinkBreak,
  Link,
  CaretDown,
} from "@phosphor-icons/react";
import { parseRawInboundLead, matchLeadToExistingClient, sanitizeLeadText } from "../../utils/leadParser.js";
import useAppStore from "../../store/useAppStore";
import { formatPhoneNumber } from "../../utils/phoneFormatter";
import { useCurrency } from "../../hooks/useCurrency";
import { useSettings } from "../../context/SettingsContext.jsx";

const LOB_OPTIONS = [
  { value: "Auto", label: "Auto / Motor Insurance" },
  { value: "Commercial", label: "Commercial / Business Lines" },
  { value: "Health", label: "Health / Medical" },
  { value: "Home", label: "Home / Dwelling" },
  { value: "Life", label: "Life & Protection" },
  { value: "Travel", label: "Travel Insurance" },
];

const SOURCE_OPTIONS = [
  { value: "WhatsApp", label: "WhatsApp Message", icon: WhatsappLogo },
  { value: "Email", label: "Inbound Email", icon: EnvelopeSimple },
  { value: "WebForm", label: "Website Form", icon: Globe },
  { value: "Referral", label: "Direct Referral", icon: User },
  { value: "Manual", label: "Manual Intake", icon: UserPlus },
];

const PRIORITY_OPTIONS = [
  { value: "Urgent", label: "Urgent (Immediate Quote)", dotClass: "bg-rose-500" },
  { value: "High", label: "High Priority", dotClass: "bg-amber-500" },
  { value: "Medium", label: "Medium", dotClass: "bg-blue-500" },
  { value: "Low", label: "Low Priority", dotClass: "bg-slate-400" },
];

function CustomSelectMenu({ label, value, options, onChange, icon: Icon }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const onDocClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const safeOptions = Array.isArray(options) ? options.filter(Boolean) : [];
  const selected = safeOptions.find((o) => o?.value === value) || safeOptions[0];

  return (
    <div className="flex flex-col gap-1.5" ref={ref}>
      <label className="text-xs font-medium text-muted-foreground">{label}</label>
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-border bg-card text-foreground text-sm font-medium hover:border-primary/50 transition-colors cursor-pointer text-left shadow-xs"
        >
          <div className="flex items-center gap-2 truncate">
            {Icon && <Icon size={14} className="text-primary shrink-0" />}
            {selected?.dotClass && <span className={`w-2 h-2 rounded-full shrink-0 ${selected.dotClass}`} />}
            <span className="truncate">{selected?.label || value}</span>
          </div>
          <CaretDown size={12} className={`text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
        </button>

        {open && (
          <div
            className="absolute left-0 right-0 top-full mt-1 z-[120] rounded-lg border border-border bg-card shadow-2xl p-1 max-h-56 overflow-y-auto"
            style={{ backgroundColor: "hsl(var(--card))" }}
          >
            {safeOptions.map((opt, idx) => {
              const isSel = opt.value === value;
              const OptIcon = opt.icon;
              return (
                <button
                  key={`${opt.value}-${idx}`}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium text-left transition-colors cursor-pointer ${
                    isSel
                      ? "bg-primary text-primary-foreground font-semibold"
                      : "text-foreground hover:bg-muted"
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    {OptIcon && <OptIcon size={13} className={isSel ? "text-primary-foreground" : "text-muted-foreground"} />}
                    {opt.dotClass && <span className={`w-2 h-2 rounded-full shrink-0 ${opt.dotClass}`} />}
                    <span className="truncate">{opt.label}</span>
                  </div>
                  {isSel && <Check size={13} />}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default function IngestLeadModal({ isOpen, onClose = () => {}, onConvertedToQuote }) {
  const clients = useAppStore((s) => s.clients) || [];
  const addLead = useAppStore((s) => s.addLead);
  const showNotification = useAppStore((s) => s.showNotification);
  const { symbol } = useCurrency();
  const { settings, regionCode } = useSettings();
  const activeRegion = regionCode || settings?.regionCode || settings?.countryCode || "MY";

  const [rawText, setRawText] = useState("");
  const [source, setSource] = useState("WhatsApp");
  const [priority, setPriority] = useState("High");
  const [isParsed, setIsParsed] = useState(false);

  const [parsed, setParsed] = useState({
    name: "",
    phone: "",
    email: "",
    companyName: "",
    lineOfBusiness: "Auto",
    riskSummary: "",
    estimatedPremium: "",
    notes: "",
    confidence: 0,
  });

  const [matchedClient, setMatchedClient] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && isOpen) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSmartParse = (textOverride) => {
    const textToParse = typeof textOverride === 'string' ? textOverride : rawText;
    if (!textToParse.trim()) return;
    const result = parseRawInboundLead(textToParse, activeRegion);
    setParsed(result);
    setIsParsed(true);

    const match = matchLeadToExistingClient(result, clients);
    setMatchedClient(match);

    showNotification(`Successfully parsed lead (${result.confidence}% confidence)`, "success");
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text && text.trim()) {
        setRawText(text.trim());
        handleSmartParse(text.trim());
        showNotification("Pasted and parsed message from clipboard", "success");
      } else {
        showNotification("Clipboard is empty. Copy a WhatsApp message first.", "info");
      }
    } catch {
      showNotification("Clipboard access denied. Please paste manually.", "info");
    }
  };

  const handleFieldChange = (field, val) => {
    const updated = { ...parsed, [field]: val };
    setParsed(updated);

    if (field === "phone" || field === "email" || field === "name") {
      const match = matchLeadToExistingClient(updated, clients);
      setMatchedClient(match);
    }
  };

  const handleSave = async (andConvertQuote = false) => {
    if (!parsed.name.trim()) {
      showNotification("Prospect name is required", "error");
      return;
    }

    setIsSubmitting(true);
    try {
      const leadPayload = {
        name: sanitizeLeadText(parsed.name),
        phone: sanitizeLeadText(parsed.phone),
        email: sanitizeLeadText(parsed.email),
        companyName: sanitizeLeadText(parsed.companyName),
        lineOfBusiness: parsed.lineOfBusiness || "Auto",
        riskSummary: sanitizeLeadText(parsed.riskSummary),
        estimatedPremium: parseFloat(String(parsed.estimatedPremium || "0").replace(/[^0-9.-]+/g, "")) || 0,
        rawMessage: sanitizeLeadText(rawText),
        source,
        status: andConvertQuote ? "Quoted" : "New",
        priority,
        matchedClientId: matchedClient?.id || null,
        notes: sanitizeLeadText(parsed.notes),
        data: JSON.stringify({
          address: parsed.address || "",
          postalCode: parsed.postalCode || "",
          city: parsed.city || "",
          state: parsed.state || "",
          contactPerson: parsed.contactPerson || "",
          designation: parsed.designation || "",
          occupation: parsed.occupation || "",
          icNumber: parsed.icNumber || "",
          vehiclePlate: parsed.vehiclePlate || "",
          vehicleMake: parsed.vehicleMake || "",
          vehicleModel: parsed.vehicleModel || "",
          vehicleYear: parsed.vehicleYear || "",
          ncd: parsed.ncd || "",
          engineNo: parsed.engineNo || "",
          chassisNo: parsed.chassisNo || "",
          slotsFulfilled: parsed.slotsFulfilled,
        }),
      };

      const newLead = await addLead(leadPayload);
      showNotification(`Lead ${newLead?.leadNumber || ""} created successfully!`, "success");

      if (andConvertQuote && onConvertedToQuote) {
        onConvertedToQuote(newLead, matchedClient);
      }

      onClose();
    } catch (err) {
      console.error("Failed to save lead:", err);
      showNotification("Failed to save lead", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.65)" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl border border-border bg-card shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
        style={{ backgroundColor: "hsl(var(--card))" }}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-muted/20">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <Sparkle size={18} weight="fill" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-foreground">Inbound Quote Lead Ingest</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Paste raw WhatsApp message, email, or web inquiry to auto-extract structured lead data
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer border-none bg-transparent"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <span>1. Paste Raw Inbound Message</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-500 font-bold">Anti-XSS Shield Active</span>
              </label>
              <div className="flex items-center gap-1">
                {SOURCE_OPTIONS.map((s) => {
                  const Icon = s.icon;
                  const isSel = source === s.value;
                  return (
                    <button
                      key={s.value}
                      type="button"
                      onClick={() => setSource(s.value)}
                      className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer border ${
                        isSel
                          ? "bg-primary text-primary-foreground border-transparent shadow-xs"
                          : "bg-muted/40 text-muted-foreground border-border hover:bg-muted"
                      }`}
                    >
                      <Icon size={12} />
                      <span>{s.value}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <textarea
              rows={4}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={
                activeRegion === "UK"
                  ? "e.g. Hi, need car quote for 2024 Honda Civic (AB24 CDE), comprehensive NCB 5 years. Phone: 07123 456789, email: john@example.co.uk"
                  : activeRegion === "US"
                  ? "e.g. Hi, need auto quote for 2024 Honda Civic (7XYZ123), full coverage. Phone: (555) 123-4567, email: john@example.com"
                  : activeRegion === "SG"
                  ? "e.g. Hi, need car quote for 2024 Honda Civic (SBA 1234 A), comprehensive NCD 30%. Phone: +65 9123 4567, email: john@example.com"
                  : activeRegion === "AU"
                  ? "e.g. Hi, need car quote for 2024 Honda Civic (ABC 123), comprehensive rating 1. Phone: 0412 345 678, email: john@example.com.au"
                  : "e.g. Hi, need car quote for 2024 Honda Civic (WXY 1234), comprehensive NCD 30%. Phone: 012-3456789, email: john@example.com"
              }
              className="w-full rounded-xl border border-border bg-background p-3 text-xs text-foreground placeholder:text-muted-foreground/60 outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 resize-none font-mono leading-relaxed"
            />

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-muted-foreground">
                {rawText.length} characters (Max 10,000)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePasteFromClipboard}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-xs font-semibold hover:bg-emerald-600/20 transition-colors cursor-pointer shadow-xs"
                  title="Paste directly from clipboard and parse"
                >
                  <WhatsappLogo size={14} weight="fill" />
                  <span>Paste from Clipboard & Extract</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSmartParse()}
                  disabled={!rawText.trim()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity disabled:opacity-40 cursor-pointer shadow-xs"
                >
                  <Sparkle size={13} weight="bold" />
                  <span>Smart Parse</span>
                </button>
              </div>
            </div>
          </div>

          {isParsed && (
            <div className="flex flex-col gap-4 pt-2 border-t border-border animate-in fade-in duration-200">
              {matchedClient ? (
                <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                  <div className="flex items-center gap-2 text-xs">
                    <Link size={15} weight="bold" />
                    <span>
                      <strong>Matched Existing Client:</strong> {matchedClient.name || matchedClient.displayName} ({formatPhoneNumber(matchedClient.phone) || matchedClient.email || "ID: " + matchedClient.id})
                    </span>
                  </div>
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-emerald-500/20">
                    Linked
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2 p-2.5 rounded-xl bg-muted/40 border border-border text-muted-foreground text-xs">
                  <LinkBreak size={14} />
                  <span>No existing client matched — will auto-create <strong>New Client Profile</strong> on Quote.</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Prospect Full Name *</label>
                  <input
                    type="text"
                    value={parsed.name}
                    onChange={(e) => handleFieldChange("name", e.target.value)}
                    placeholder="e.g. Sarah Jenkins"
                    className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground outline-none focus:border-primary"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Phone Number</label>
                  <input
                    type="text"
                    value={parsed.phone}
                    onChange={(e) => handleFieldChange("phone", e.target.value)}
                    placeholder={
                      activeRegion === "UK"
                        ? "e.g. +44 7123 456789"
                        : activeRegion === "US"
                        ? "e.g. +1 (555) 123-4567"
                        : activeRegion === "SG"
                        ? "e.g. +65 9123 4567"
                        : activeRegion === "AU"
                        ? "e.g. +61 412 345 678"
                        : activeRegion === "IN"
                        ? "e.g. +91 98765 43210"
                        : activeRegion === "MY"
                        ? "e.g. +60 12-345 6789"
                        : "e.g. +1 (555) 123-4567"
                    }
                    className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground outline-none focus:border-primary"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Email Address</label>
                  <input
                    type="email"
                    value={parsed.email}
                    onChange={(e) => handleFieldChange("email", e.target.value)}
                    placeholder="e.g. client@example.com"
                    className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground outline-none focus:border-primary"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Company / Business Name</label>
                  <input
                    type="text"
                    value={parsed.companyName}
                    onChange={(e) => handleFieldChange("companyName", e.target.value)}
                    placeholder="Optional company name"
                    className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground outline-none focus:border-primary"
                  />
                </div>

                <CustomSelectMenu
                  label="Line of Business"
                  value={parsed.lineOfBusiness}
                  options={LOB_OPTIONS}
                  onChange={(val) => handleFieldChange("lineOfBusiness", val)}
                  icon={parsed.lineOfBusiness === "Commercial" ? Buildings : Car}
                />

                <CustomSelectMenu
                  label="Urgency / Priority"
                  value={priority}
                  options={PRIORITY_OPTIONS}
                  onChange={(val) => setPriority(val)}
                />

                <div className="sm:col-span-2 flex flex-col gap-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Vehicle / Risk Specification Summary</label>
                  <input
                    type="text"
                    value={parsed.riskSummary}
                    onChange={(e) => handleFieldChange("riskSummary", e.target.value)}
                    placeholder={
                      activeRegion === "UK"
                        ? "e.g. 2024 Honda Civic | Reg: AB24 CDE | NCB: 5 Years"
                        : activeRegion === "US"
                        ? "e.g. 2024 Honda Civic | Plate: 7XYZ123 | Tier 1"
                        : activeRegion === "SG"
                        ? "e.g. 2024 Honda Civic | Reg: SBA 1234 A | NCD: 30%"
                        : activeRegion === "AU"
                        ? "e.g. 2024 Honda Civic | Rego: ABC 123 | Rating 1"
                        : "e.g. 2024 Honda Civic | Plate: WXY 1234 | NCD: 30%"
                    }
                    className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground outline-none focus:border-primary"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Estimated Budget / Target Premium ({symbol})</label>
                  <input
                    type="number"
                    value={parsed.estimatedPremium || ""}
                    onChange={(e) => handleFieldChange("estimatedPremium", e.target.value)}
                    placeholder="e.g. 2500"
                    className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground outline-none focus:border-primary"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between px-6 py-3.5 border-t border-border bg-muted/20">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-border bg-background text-xs font-medium text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleSave(false)}
              disabled={isSubmitting || !parsed.name}
              className="px-4 py-2 rounded-lg border border-border bg-card text-xs font-semibold text-foreground hover:bg-muted transition-colors disabled:opacity-40 cursor-pointer shadow-xs"
            >
              Save Lead to Pipeline
            </button>

            <button
              type="button"
              onClick={() => handleSave(true)}
              disabled={isSubmitting || !parsed.name}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 transition-opacity disabled:opacity-40 cursor-pointer shadow-sm"
            >
              <Lightning size={14} weight="fill" />
              <span>Convert to Quote</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
