// src/components/clients/ClientSidebarRail.jsx — PelSure Enterprise Client Profile Rail
import React, { useState, useMemo } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowCounterClockwise,
  Camera,
  WhatsappLogo,
  PhoneCall,
  Phone,
  EnvelopeSimple,
  Copy,
  Check,
  Star,
  Buildings,
  User,
  MapPin,
  Shield,
  CaretDown,
} from "@phosphor-icons/react";
import useAppStore from "../../store/useAppStore";
import { useSettings } from "../../SettingsContext";
import { useCurrency } from "../../hooks/useCurrency";
import { selectClientPremiumBook } from "../../lib/kpiSelectors";
import FormattedPhone from "../ui/FormattedPhone.jsx";
import CustomFieldsRenderer from "../shared/CustomFieldsRenderer";
import { formatPhoneNumber } from "../../utils/phoneFormatter";
import { formatDateHuman } from "../../utils/formatDate.js";
import { openExternalUrl } from "../../utils/openExternalUrl.js";

function getDisplayName(c) {
  if (!c) return "Unknown";
  return (
    c.displayName ||
    c.name ||
    c.fullName ||
    `${c.firstName || ""} ${c.lastName || ""}`.trim() ||
    c.businessName ||
    "Unknown"
  );
}

function getInitials(name = "") {
  return (
    name
      .split(" ")
      .filter(Boolean)
      .map((n) => n[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "??"
  );
}

function isCommercialClientRecord(client) {
  const t = String(client?.clientType || client?.type || client?.lineOfBusiness || "").toLowerCase();
  return t.includes("commercial") || t.includes("corporate") || t.includes("sme") || t.includes("fleet") || t.includes("business");
}

function formatShortDate(val) {
  return formatDateHuman(val);
}

export default function ClientSidebarRail({
  client: rawClient,
  premiumBook: premiumBookProp,
  onBack,
  backLabel,
  settings: settingsProp,
  symbol: symbolProp,
  collapsed = false,
  onToggle,
  onUploadPhoto,
  onRemovePhoto,
  onReactivate,
  policies: policiesProp,
  className = "",
  width = 236,
  collapsedWidth = 56,
}) {
  const { settings: contextSettings } = useSettings();
  const settings = settingsProp || contextSettings || {};
  const { symbol: hookSymbol } = useCurrency();
  const symbol = symbolProp || hookSymbol || settings?.currencySymbol || "$";

  const store = useAppStore();
  const storePolicies = store.policies || store.allPolicies || [];
  const effectivePolicies = Array.isArray(policiesProp) && policiesProp.length > 0 ? policiesProp : storePolicies;

  const [copiedField, setCopiedField] = useState(null);
  const [kycCollapsed, setKycCollapsed] = useState(false);
  const [contactCollapsed, setContactCollapsed] = useState(false);
  const [locationCollapsed, setLocationCollapsed] = useState(false);

  // Safely hydrate and normalize all client data & extra JSON blob
  const client = useMemo(() => {
    if (!rawClient) return null;
    let extra = {};
    if (typeof rawClient.data === "string" && rawClient.data.trim()) {
      try {
        extra = JSON.parse(rawClient.data);
      } catch {}
    } else if (typeof rawClient.data === "object" && rawClient.data !== null) {
      extra = rawClient.data;
    }

    const merged = {
      ...extra,
      ...rawClient,
    };

    const cleanIdNumber =
      merged.idNumber ||
      extra.idNumber ||
      rawClient.idNumber ||
      merged.nric ||
      extra.nric ||
      rawClient.nric ||
      merged.regNumber ||
      merged.panNumber ||
      merged.aadharNumber ||
      merged.ssm ||
      "";

    const cleanOccupation =
      merged.occupation ||
      extra.occupation ||
      rawClient.occupation ||
      merged.designation ||
      extra.designation ||
      "";

    const isEntitySuffix = (val) => !val || /^(?:sdn\s*bhd|bhd|pte\s*ltd|ltd|llc|inc|corp|corporation|llp|enterprise|individual|sole\s*proprietorship)$/i.test(String(val).trim());

    const cleanIndustry =
      (!isEntitySuffix(merged.industry) ? merged.industry : null) ||
      (!isEntitySuffix(extra.industry) ? extra.industry : null) ||
      (!isEntitySuffix(rawClient.industry) ? rawClient.industry : null) ||
      (!isEntitySuffix(merged.natureOfBusiness) ? merged.natureOfBusiness : null) ||
      (!isEntitySuffix(extra.natureOfBusiness) ? extra.natureOfBusiness : null) ||
      (!isEntitySuffix(merged.businessDescription) ? merged.businessDescription : null) ||
      (!isEntitySuffix(merged.businessType) ? merged.businessType : null) ||
      "";

    const cleanRegistrationNumber =
      merged.registrationNumber ||
      extra.registrationNumber ||
      rawClient.registrationNumber ||
      merged.businessRegNo ||
      extra.businessRegNo ||
      rawClient.businessRegNo ||
      merged.taxId ||
      extra.taxId ||
      rawClient.taxId ||
      merged.ssmNo ||
      extra.ssmNo ||
      rawClient.ssmNo ||
      merged.uen ||
      extra.uen ||
      rawClient.uen ||
      "";

    const cleanPreferred =
      merged.preferredInsurer ||
      extra.preferredInsurer ||
      rawClient.preferredInsurer ||
      rawClient.preferred_insurer ||
      merged.preferredCarrier ||
      extra.preferredCarrier ||
      "";

    const cleanCurrent =
      merged.currentInsurer ||
      extra.currentInsurer ||
      rawClient.currentInsurer ||
      rawClient.current_insurer ||
      merged.priorInsurer ||
      extra.priorInsurer ||
      "";

    const cleanPhoto =
      merged.photo ||
      extra.photo ||
      rawClient.photo ||
      merged.profilePhoto ||
      extra.profilePhoto ||
      rawClient.profilePhoto ||
      "";

    const isVipAccount = Boolean(
      merged.isVip ||
      extra.isVip ||
      rawClient.isVip ||
      merged.vip ||
      extra.vip ||
      rawClient.vip
    );

    return {
      ...merged,
      idNumber: cleanIdNumber,
      registrationNumber: cleanRegistrationNumber,
      occupation: cleanOccupation,
      industry: cleanIndustry,
      preferredInsurer: cleanPreferred,
      currentInsurer: cleanCurrent,
      photo: cleanPhoto,
      profilePhoto: cleanPhoto,
      isVip: isVipAccount,
      addressLine1: merged.addressLine1 || merged.address || extra.addressLine1 || extra.address || "",
      city: merged.city || extra.city || "",
      stateProvince: merged.stateProvince || merged.state || extra.stateProvince || extra.state || "",
      postalCode: merged.postalCode || extra.postalCode || "",
      country: merged.country || extra.country || "",
      customFields: extra.customFields || extra.extras || rawClient.customFields || {},
    };
  }, [rawClient]);

  // Calculate In-Force Book
  const premium = useMemo(() => {
    if (Number.isFinite(premiumBookProp)) return premiumBookProp;
    if (!client?.id) return 0;
    try {
      return selectClientPremiumBook(effectivePolicies, client.id);
    } catch {
      return 0;
    }
  }, [premiumBookProp, client?.id, effectivePolicies]);

  const handleCopy = (text, fieldName, e) => {
    e?.stopPropagation();
    if (!text) return;
    navigator.clipboard?.writeText(String(text));
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 1800);
  };

  if (!client) return null;

  const name = getDisplayName(client);
  const initials = getInitials(name);
  const clientPhoto = client?.photo || client?.profilePhoto || "";
  const isArchived = String(client?.status).toLowerCase() === "archived";
  const isCommercial = isCommercialClientRecord(client);

  const rawPhone = client?.phone || client?.mobile || "";
  const cleanPhone = rawPhone.replace(/^['"\s]+/, "").trim();
  const phoneDigits = cleanPhone.replace(/[^\d+]/g, "");
  const cleanEmail = (client?.email || "").trim();

  const fullAddress = [
    client?.addressLine1 || client?.address,
    client?.addressLine2,
    client?.city,
    client?.stateProvince || client?.state,
    client?.postalCode,
    client?.country,
  ]
    .filter(Boolean)
    .join(", ");

  const handleCopyDossier = (e) => {
    e?.stopPropagation();
    if (!client) return;
    const text = [
      `Client: ${name}`,
      `Classification: ${isCommercial ? "Commercial / Corporate" : "Individual / Personal"}`,
      `ID / Reg No.: ${client?.idNumber || "—"}`,
      `Phone: ${formatPhoneNumber(cleanPhone) || "—"}`,
      `Email: ${cleanEmail || "—"}`,
      `Address: ${fullAddress || "—"}`,
      `Preferred Underwriter: ${client?.preferredInsurer || "—"}`,
      `In-Force Book: ${symbol}${premium.toLocaleString()}`,
    ].join("\n");

    handleCopy(text, "dossier", e);
  };

  const handleBackClick = (e) => {
    if (typeof onBack === "function") {
      onBack(e);
    } else {
      const setActivePage = store.setActivePage;
      if (typeof setActivePage === "function") setActivePage("Clients");
    }
  };

  const handlePhotoUploadInternal = (e) => {
    if (typeof onUploadPhoto === "function") {
      onUploadPhoto(e);
      return;
    }
    const file = e.target.files?.[0];
    if (!file || !client.id) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const photoData = String(ev.target?.result || "");
      try {
        const updater = store.updateClient;
        if (typeof updater === "function") {
          await updater(client.id, { photo: photoData, profilePhoto: photoData });
        }
      } catch (err) {
        console.error("[ClientSidebarRail] Failed to save photo", err);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleReactivateInternal = async () => {
    if (typeof onReactivate === "function") {
      onReactivate();
      return;
    }
    if (!client.id) return;
    try {
      const reactivator = store.reactivateClient;
      const updater = store.updateClient;
      if (typeof reactivator === "function") {
        await reactivator(client.id);
      } else if (typeof updater === "function") {
        await updater(client.id, { status: "Active" });
      }
    } catch (err) {
      console.error("[ClientSidebarRail] Failed to reactivate client", err);
    }
  };

  return (
    <div
      className={`shrink-0 flex flex-col border-r border-border bg-card overflow-hidden transition-all duration-200 select-none client-profile-rail ${className}`}
      style={{ width: collapsed ? collapsedWidth : width }}
    >
      {/* ── Top Control Bar ── */}
      {collapsed ? (
        <div className="flex flex-col items-center gap-2 pt-3 pb-3 border-b border-border">
          {onToggle && (
            <button
              type="button"
              onClick={onToggle}
              title="Expand Sidebar"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <ArrowRight size={14} />
            </button>
          )}
          <button
            type="button"
            onClick={handleBackClick}
            title={backLabel ? (backLabel.startsWith("Back") ? backLabel : `Back to ${backLabel}`) : "Back to All Clients"}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <ArrowLeft size={14} />
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-between px-4 py-3 border-b border-border/60 shrink-0">
          <button
            type="button"
            onClick={handleBackClick}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer border-none bg-transparent p-0 group"
            title="Back (Esc) • Forward (F1)"
          >
            <ArrowLeft size={13} />
            <span className="truncate">{backLabel || "All Clients"}</span>
            <kbd className="hidden sm:inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground/80 bg-muted/60 border border-border/80 rounded leading-none select-none ml-1 group-hover:text-foreground group-hover:border-primary/50 transition-colors">
              Esc
            </kbd>
          </button>
          {onToggle && (
            <button
              type="button"
              onClick={onToggle}
              title="Collapse Sidebar"
              className="flex h-6 w-6 items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <ArrowLeft size={12} />
            </button>
          )}
        </div>
      )}

      {/* ── Avatar & Profile Identity ── */}
      <div className="flex flex-col items-center pt-4 pb-2 px-3 shrink-0">
        <div className="relative group">
          <div
            className="rounded-2xl flex items-center justify-center overflow-hidden font-bold border-2 transition-all duration-200 shadow-sm"
            style={{
              width: collapsed ? 36 : 52,
              height: collapsed ? 36 : 52,
              fontSize: collapsed ? 12 : 18,
              background: isArchived
                ? "var(--muted)"
                : "color-mix(in srgb, hsl(var(--primary)) 15%, transparent)",
              borderColor: isArchived ? "var(--border)" : "hsl(var(--primary))",
              color: isArchived ? "var(--muted-foreground)" : "hsl(var(--primary))",
            }}
          >
            {clientPhoto ? (
              <img src={clientPhoto} alt={name} className="h-full w-full object-cover" />
            ) : (
              initials
            )}
          </div>

          {/* Quick Photo Upload Overlay */}
          {!collapsed && (
            <label
              className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-card border border-border text-muted-foreground hover:text-foreground shadow-sm cursor-pointer hover:scale-105 transition-all"
              title="Upload Profile Photo"
            >
              <Camera size={11} />
              <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUploadInternal} />
            </label>
          )}
        </div>

        {/* Collapsed view quick icon strip */}
        {collapsed && (
          <div className="flex flex-col items-center gap-2 pt-4">
            {phoneDigits && (
              <button
                type="button"
                onClick={() => openExternalUrl(`https://wa.me/${phoneDigits}`)}
                title="WhatsApp Chat"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-emerald-500 hover:bg-emerald-500/10 transition-colors cursor-pointer"
              >
                <WhatsappLogo size={16} weight="fill" />
              </button>
            )}
            {cleanEmail && (
              <a
                href={`mailto:${cleanEmail}`}
                title={`Email ${cleanEmail}`}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              >
                <EnvelopeSimple size={15} />
              </a>
            )}
            <button
              type="button"
              onClick={handleCopyDossier}
              title={copiedField === "dossier" ? "Dossier Copied!" : "Copy Client Dossier"}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              {copiedField === "dossier" ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
            </button>
          </div>
        )}

        {/* Expanded Profile Info */}
        {!collapsed && (
          <div className="w-full mt-2.5 flex flex-col items-center text-center space-y-1.5">
            <div className="flex items-center justify-center gap-1.5 w-full">
              <h3 className="text-sm font-bold text-foreground leading-snug truncate max-w-[185px]" title={name}>
                {name}
              </h3>
              <button
                type="button"
                onClick={(e) => handleCopy(name, "name", e)}
                className="text-muted-foreground hover:text-foreground border-none bg-transparent p-0 cursor-pointer"
                title="Copy Name"
              >
                {copiedField === "name" ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
              </button>
            </div>

            <div className="flex items-center justify-center gap-2 flex-wrap">
              {client.isVip && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 shadow-2xs">
                  <Star size={11} weight="fill" className="text-amber-500" /> VIP Account
                </span>
              )}

              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-muted text-foreground/80 border border-border/50">
                {isCommercial ? (
                  <>
                    <Buildings size={11} className="text-primary" /> Corporate
                  </>
                ) : (
                  <>
                    <User size={11} className="text-primary" /> Personal
                  </>
                )}
              </span>

              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                  isArchived
                    ? "bg-muted text-muted-foreground"
                    : "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20"
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {isArchived ? "Archived" : client.status || "Active"}
              </span>
            </div>

            {isArchived && (
              <button
                type="button"
                onClick={handleReactivateInternal}
                className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white cursor-pointer transition-colors shadow-sm border-none"
              >
                <ArrowCounterClockwise size={13} weight="bold" />
                Reactivate Client
              </button>
            )}

            {/* ── High-Utility Equal-Width 4-Button Grid ── */}
            <div className="grid grid-cols-4 gap-2 w-full pt-1.5">
              {phoneDigits ? (
                <button
                  type="button"
                  onClick={() => openExternalUrl(`https://wa.me/${phoneDigits}`)}
                  title="WhatsApp"
                  className="flex h-8 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20 transition-colors cursor-pointer"
                >
                  <WhatsappLogo size={16} weight="fill" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  title="No Phone"
                  className="flex h-8 items-center justify-center rounded-lg border border-border bg-muted/20 text-muted-foreground opacity-40 cursor-not-allowed"
                >
                  <WhatsappLogo size={16} />
                </button>
              )}

              {phoneDigits ? (
                <a
                  href={`tel:${phoneDigits}`}
                  title={`Call ${formatPhoneNumber(cleanPhone)}`}
                  className="flex h-8 items-center justify-center rounded-lg border border-border bg-background hover:bg-muted text-foreground transition-colors"
                >
                  <PhoneCall size={15} />
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="flex h-8 items-center justify-center rounded-lg border border-border bg-muted/20 text-muted-foreground opacity-40 cursor-not-allowed"
                >
                  <PhoneCall size={15} />
                </button>
              )}

              {cleanEmail ? (
                <a
                  href={`mailto:${cleanEmail}`}
                  title={`Email ${cleanEmail}`}
                  className="flex h-8 items-center justify-center rounded-lg border border-border bg-background hover:bg-muted text-foreground transition-colors"
                >
                  <EnvelopeSimple size={15} />
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="flex h-8 items-center justify-center rounded-lg border border-border bg-muted/20 text-muted-foreground opacity-40 cursor-not-allowed"
                >
                  <EnvelopeSimple size={15} />
                </button>
              )}

              <button
                type="button"
                onClick={handleCopyDossier}
                title={copiedField === "dossier" ? "Dossier Copied!" : "Copy Client Dossier"}
                className="flex h-8 items-center justify-center rounded-lg border border-border bg-background hover:bg-muted text-foreground transition-colors cursor-pointer"
              >
                {copiedField === "dossier" ? <Check size={15} className="text-emerald-500" /> : <Copy size={15} />}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Expanded Sections ── */}
      {!collapsed && (
        <>
          {/* ── Refined Book Overview Card ── */}
          <div className="mx-3 my-1.5 rounded-xl border border-border/80 bg-muted/30 p-2.5 space-y-0.5 shrink-0 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                Total In-Force Book
              </span>
              <span className="text-[10px] font-bold text-emerald-500">
                ~{symbol} {premium > 0 ? Math.round(premium / 12).toLocaleString() : 0}/mo
              </span>
            </div>
            <p className="text-lg font-bold text-foreground tracking-tight">
              {symbol} {premium.toLocaleString()}
            </p>
          </div>

          {/* ── Scrollable Details Sections ── */}
          <div className="flex flex-col divide-y divide-border/60 text-xs overflow-y-auto flex-1 px-0.5">
            {/* 1. Dynamic KYC Details */}
            <div className="px-3 py-2 space-y-1.5">
              <button
                type="button"
                onClick={() => setKycCollapsed((p) => !p)}
                className="w-full flex items-center justify-between text-[10px] font-bold text-muted-foreground uppercase tracking-wider hover:text-foreground transition-colors cursor-pointer border-none bg-transparent p-0 select-none"
                title={kycCollapsed ? "Expand Identity Details" : "Collapse Identity Details"}
              >
                <span>{isCommercial ? "Corporate KYC & Reg" : "Identity & Demographics"}</span>
                <CaretDown size={12} className={`transition-transform duration-200 ${kycCollapsed ? "-rotate-90 text-muted-foreground" : "text-primary"}`} />
              </button>

              {!kycCollapsed && (
                isCommercial ? (
                  // Commercial Entity Fields
                  <div className="space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">Reg / SSM:</span>
                      <div className="flex items-center gap-1.5 font-mono font-semibold text-foreground">
                        <span>{client.registrationNumber || client.idNumber || "—"}</span>
                        {(client.registrationNumber || client.idNumber) && (
                          <button
                            type="button"
                            onClick={(e) => handleCopy(client.registrationNumber || client.idNumber, "reg", e)}
                            className="text-muted-foreground hover:text-foreground border-none bg-transparent p-0.5 cursor-pointer rounded hover:bg-muted"
                            title="Copy Reg No"
                          >
                            {copiedField === "reg" ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">Industry:</span>
                      <span className="font-semibold text-foreground text-right truncate">
                        {client.industry || "General Commercial"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">Client Since:</span>
                      <span className="font-semibold text-foreground">
                        {client.createdAt ? formatShortDate(client.createdAt) : "—"}
                      </span>
                    </div>
                  </div>
                ) : (
                  // Individual Entity Fields
                  <div className="space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">NRIC / ID:</span>
                      <div className="flex items-center gap-1.5 font-mono font-semibold text-foreground">
                        <span>{client.idNumber || "—"}</span>
                        {client.idNumber && (
                          <button
                            type="button"
                            onClick={(e) => handleCopy(client.idNumber, "nric", e)}
                            className="text-muted-foreground hover:text-foreground border-none bg-transparent p-0.5 cursor-pointer rounded hover:bg-muted"
                            title="Copy NRIC"
                          >
                            {copiedField === "nric" ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">DOB:</span>
                      <span className="font-semibold text-foreground">
                        {client.dob || client.dateOfBirth ? formatShortDate(client.dob || client.dateOfBirth) : "—"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">Occupation:</span>
                      <span className="font-semibold text-foreground text-right truncate">
                        {client.occupation || "—"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">Client Since:</span>
                      <span className="font-semibold text-foreground">
                        {client.createdAt ? formatShortDate(client.createdAt) : "—"}
                      </span>
                    </div>
                  </div>
                )
              )}
            </div>

            {/* 2. Direct Contact Channels */}
            <div className="px-3 py-2 space-y-1.5">
              <button
                type="button"
                onClick={() => setContactCollapsed((p) => !p)}
                className="w-full flex items-center justify-between text-[10px] font-bold text-muted-foreground uppercase tracking-wider hover:text-foreground transition-colors cursor-pointer border-none bg-transparent p-0 select-none"
                title={contactCollapsed ? "Expand Contact Channels" : "Collapse Contact Channels"}
              >
                <span>Contact Channels</span>
                <CaretDown size={12} className={`transition-transform duration-200 ${contactCollapsed ? "-rotate-90 text-muted-foreground" : "text-primary"}`} />
              </button>

              {!contactCollapsed && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 p-1.5 rounded-lg bg-background/60 border border-border/40">
                    <div className="flex items-center gap-2 min-w-0">
                      <Phone size={14} className="text-primary shrink-0" />
                      <span className="font-semibold text-foreground truncate font-mono text-xs">
                        <FormattedPhone phone={cleanPhone} fallback="—" mono />
                      </span>
                    </div>
                    {cleanPhone && (
                      <button
                        type="button"
                        onClick={(e) => handleCopy(cleanPhone, "phone", e)}
                        className="text-muted-foreground hover:text-foreground border-none bg-transparent p-1 cursor-pointer shrink-0 rounded hover:bg-muted"
                        title="Copy Phone"
                      >
                        {copiedField === "phone" ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 p-1.5 rounded-lg bg-background/60 border border-border/40">
                    <div className="flex items-center gap-2 min-w-0">
                      <EnvelopeSimple size={14} className="text-primary shrink-0" />
                      <span className="font-medium text-foreground truncate text-xs" title={cleanEmail}>
                        {cleanEmail || "—"}
                      </span>
                    </div>
                    {cleanEmail && (
                      <button
                        type="button"
                        onClick={(e) => handleCopy(cleanEmail, "email", e)}
                        className="text-muted-foreground hover:text-foreground border-none bg-transparent p-1 cursor-pointer shrink-0 rounded hover:bg-muted"
                        title="Copy Email"
                      >
                        {copiedField === "email" ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* 3. Address & Location */}
            <div className="px-3 py-2 space-y-1">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setLocationCollapsed((p) => !p)}
                  className="flex items-center gap-1.5 text-[10px] font-bold text-muted-foreground uppercase tracking-wider hover:text-foreground transition-colors cursor-pointer border-none bg-transparent p-0 select-none"
                  title={locationCollapsed ? "Expand Location Details" : "Collapse Location Details"}
                >
                  <span>Location / Address</span>
                  <CaretDown size={12} className={`transition-transform duration-200 ${locationCollapsed ? "-rotate-90 text-muted-foreground" : "text-primary"}`} />
                </button>
                {fullAddress && (
                  <button
                    type="button"
                    onClick={(e) => handleCopy(fullAddress, "address", e)}
                    className="text-muted-foreground hover:text-foreground border-none bg-transparent p-0.5 cursor-pointer rounded hover:bg-muted"
                    title="Copy Address"
                  >
                    {copiedField === "address" ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                  </button>
                )}
              </div>

              {!locationCollapsed && (
                <div className="flex items-start gap-2 pt-0.5">
                  <MapPin size={15} className="text-primary mt-0.5 shrink-0" />
                  <span className="text-foreground/90 leading-relaxed text-xs">
                    {fullAddress || "No physical address registered"}
                  </span>
                </div>
              )}
            </div>

            {/* 4. Underwriting & Carrier Preferences */}
            {(client.preferredInsurer || client.currentInsurer || client.insurer) && (
              <div className="px-3 py-2 space-y-1.5">
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <Shield size={12} className="text-primary" /> Underwriter Preferences
                </span>
                <div className="space-y-1.5 text-xs">
                  {(client.preferredInsurer || client.insurer) && (
                    <div className="flex items-center justify-between gap-2 p-1.5 rounded-lg bg-primary/10 border border-primary/20">
                      <span className="text-muted-foreground font-medium text-[11px]">Preferred Carrier:</span>
                      <span className="font-bold text-primary text-right truncate text-[11px]">
                        {client.preferredInsurer || client.insurer}
                      </span>
                    </div>
                  )}
                  {client.currentInsurer && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground text-[11px]">Prior / Incumbent:</span>
                      <span className="font-semibold text-foreground text-right truncate text-[11px]">
                        {client.currentInsurer}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 5. Agency & Servicing Team */}
            <div className="px-3 py-2 space-y-1">
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                Brokerage Assignment
              </span>

              <div className="space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground text-[11px]">Producer:</span>
                  <span className="font-semibold text-foreground text-right truncate text-[11px]">
                    {settings?.brokerName || "Principal Broker"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground text-[11px]">Agency:</span>
                  <span className="font-semibold text-foreground text-right truncate text-[11px]">
                    {settings?.agencyName || "PelSure"}
                  </span>
                </div>
              </div>
            </div>

            {/* 6. Custom Details */}
            <div className="px-4 py-3 space-y-1.5">
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                Custom Details
              </span>
              <CustomFieldsRenderer
                appliesTo="client"
                values={client.customFields || client}
                readOnly={true}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
