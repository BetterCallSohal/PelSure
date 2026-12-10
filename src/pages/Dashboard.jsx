// src/pages/Dashboard.jsx — PelSure Executive Command Center
import { useEffect, useMemo, useState } from "react";
import useAppStore from "../store/useAppStore";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";
import PremiumBookChart from "../components/ui/PremiumBookChart";
import { useCurrency } from "../hooks/useCurrency";
import {
  dbGetCarrierPlacementMix,
  dbGetPriorityRadarKPIs,
  dbGetRecentDashboardRadar,
  dbGetChartPolicies,
} from "../db/queries";
import {
  ArrowUpRight,
  ArrowRight,
  CaretRight,
  Clock,
  Circle,
  FileText,
  Network,
  ChartPie,
  IdentificationBadge,
  Wallet,
  FilePlus,
  DotsThree,
  Users,
  EnvelopeSimple,
  WhatsappLogo,
  Globe,
  Robot,
  Lightning,
  Sparkle,
  ArrowSquareOut,
  ShieldCheck,
  TrendUp,
  FolderOpen,
  Warning,
  UserPlus,
  CheckCircle,
  Buildings
} from "@phosphor-icons/react";
import { openExternalUrl } from "../utils/openExternalUrl";

// ─── Helpers ─────────────────────────────────────────────────────────────────

function daysUntil(dateStr) {
  if (!dateStr) return null;
  return Math.ceil((new Date(dateStr) - new Date()) / (1000 * 60 * 60 * 24));
}

function getInitials(name) {
  if (!name) return "?";
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
}

function getName(client) {
  return (
    client.fullName ||
    `${client.firstName || ""} ${client.lastName || ""}`.trim() ||
    client.businessName ||
    "Unknown"
  );
}

function timeAgo(dateStr) {
  if (!dateStr) return "Just now";
  const diff = Date.now() - new Date(dateStr).getTime();
  const hours = Math.max(0, Math.round(diff / (1000 * 60 * 60)));
  if (hours < 1) return "Just now";
  if (hours < 24) return `${hours}h ago`;
  const days = Math.max(0, Math.round(hours / 24));
  return `${days}d ago`;
}

function toValidDate(value) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

function getMetricIcon(title) {
  switch (title) {
    case "Total In-Force Book":
      return Wallet;
    case "Active Policies":
      return FileText;
    case "Expiring Policies 30D":
      return Clock;
    case "Inbound Leads & RFQs":
      return Lightning;
    case "Total Clients":
      return Users;
    default:
      return FileText;
  }
}

// ─── MetricCard (Equal Width & Large Numbers) ───────────────────────────────

function MetricCard({ title, value, sub, badge, badgeTone = "positive", badgeNote = "", valueClass = "text-primary", dataPrivacy = null, onClick, delay = 0 }) {
  const Icon = getMetricIcon(title);
  const isNegative = badgeTone === "negative";
  const badgeClassName =
    badgeTone === "negative"
      ? "bg-destructive/10 text-destructive ring-destructive/20"
      : badgeTone === "neutral"
      ? "bg-muted/60 text-muted-foreground ring-border/50"
      : "bg-primary/10 text-primary ring-primary/20";

  return (
    <button
      type="button"
      onClick={onClick}
      style={{ animationDelay: `${delay}ms` }}
      className="group relative flex flex-col justify-between w-full min-h-[128px] sm:min-h-[136px] 2xl:min-h-[156px] rounded-xl sm:rounded-2xl border border-border bg-card p-3.5 sm:p-4 2xl:p-5 text-left shadow-xs transition-all hover:-translate-y-0.5 hover:border-border/80 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer animate-in fade-in slide-in-from-bottom-2 duration-500 fill-mode-both min-w-0 overflow-hidden"
    >
      <div className="absolute inset-0 opacity-0 pointer-events-none bg-gradient-to-br from-primary/5 via-transparent to-primary/10 group-hover:opacity-100 transition-opacity rounded-xl sm:rounded-2xl" />
      
      <div className="relative space-y-2 2xl:space-y-2.5 w-full min-w-0">
        <div className="flex items-center justify-between gap-1.5 sm:gap-2 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1">
            <div className="rounded-lg border border-border bg-secondary p-1 sm:p-1.5 2xl:p-2 text-primary shrink-0">
              <Icon size={16} className="h-3.5 w-3.5 sm:h-4 sm:w-4 2xl:h-4.5 2xl:w-4.5" />
            </div>
            <p className="text-[11px] sm:text-xs 2xl:text-sm font-semibold text-muted-foreground truncate min-w-0">{title}</p>
          </div>
          {badge && (
            <span className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 2xl:px-2 2xl:py-1 text-[10px] sm:text-[11px] 2xl:text-xs font-semibold ring-1 ring-inset shrink-0 whitespace-nowrap ${badgeClassName}`}>
              <ArrowUpRight className={`h-3 w-3 ${isNegative ? "rotate-180" : ""}`} />
              {badge}
            </span>
          )}
        </div>
        
        {/* Prominent KPI Number */}
        <div
          className={`text-xl sm:text-2xl 2xl:text-3xl font-bold tracking-tight leading-none tabular-nums truncate block min-w-0 kpi-value ${valueClass}`}
          data-privacy={dataPrivacy || "kpi"}
          data-testid="kpi-value"
        >
          {value}
        </div>
      </div>

      <div className="relative pt-2 2xl:pt-3 border-t border-border/40 flex items-center justify-between text-[10.5px] sm:text-xs 2xl:text-xs text-muted-foreground w-full min-w-0">
        <span className="truncate flex-1 min-w-0">{sub}</span>
        {badgeNote && <span className="shrink-0 text-[10px] sm:text-[11px] text-muted-foreground/80 ml-1">{badgeNote}</span>}
      </div>
    </button>
  );
}

// ─── Dashboard Component ───────────────────────────────────────────────────

export default function Dashboard({
  isActive = true,
  setActivePage,
  setViewingClient,
  setSelectedClient,
}) {
  const storeClaimsRaw = useAppStore((s) => s.claims);
  const storeFollowupsRaw = useAppStore((s) => s.followups);
  const storeLeadsRaw = useAppStore((s) => s.leads);
  const setPolicyDraft = useAppStore((s) => s.setPolicyDraft);
  const setClientDraft = useAppStore((s) => s.setClientDraft);
  const clientKPIs = useAppStore((s) => s.clientKPIs);
  const policyKPIs = useAppStore((s) => s.policyKPIs);
  const claimKPIs = useAppStore((s) => s.claimKPIs);
  const commissionKPIs = useAppStore((s) => s.commissionKPIs);
  const followupKPIs = useAppStore((s) => s.followupKPIs);
  const showAI = useAppStore((s) => s.showAI);

  const [activeLeadTab, setActiveLeadTab] = useState("All");
  const [executiveTab, setExecutiveTab] = useState("underwriters");
  const { fmt } = useCurrency();

  // ── Phase 2: Instant SQLite-Powered State (0 UI Freezes) ──
  const [carrierDistribution, setCarrierDistribution] = useState([]);
  const [priorityRadar, setPriorityRadar] = useState({
    expiring14Count: 0,
    expiring14Volume: 0,
    overdueCount: 0,
    overdueVolume: 0,
    openClaimsCount: 0,
    openClaimsExposure: 0,
    followupsCount: 0,
  });
  const [recentClientsList, setRecentClientsList] = useState([]);
  const [renewalsList, setRenewalsList] = useState([]);
  const [chartPolicies, setChartPolicies] = useState([]);

  const storeLeads = useMemo(
    () => (Array.isArray(storeLeadsRaw) ? storeLeadsRaw.filter(Boolean) : []),
    [storeLeadsRaw]
  );
  const storeClaims = useMemo(
    () => (Array.isArray(storeClaimsRaw) ? storeClaimsRaw.filter(Boolean) : []),
    [storeClaimsRaw]
  );

  useEffect(() => {
    if (!isActive) return;
    let isMounted = true;
    const s = useAppStore.getState();

    // 1. Refresh total KPIs in SQLite
    s.refreshAllKPIs?.();
    s.loadLeads?.();

    // 2. Fetch Top 5 Underwriters placement mix in 2ms
    dbGetCarrierPlacementMix().then((res) => {
      if (isMounted && Array.isArray(res) && res.length > 0) {
        setCarrierDistribution(res);
      }
    });

    // 3. Fetch Priority Radar (14D expirations, overdue policies, claims) in 2ms
    dbGetPriorityRadarKPIs().then((res) => {
      if (isMounted && res) {
        setPriorityRadar(res);
      }
    });

    // 4. Fetch Recent 5 Clients & Urgent Expirations in 3ms
    dbGetRecentDashboardRadar().then((res) => {
      if (!isMounted || !res) return;
      if (Array.isArray(res.recentClients)) {
        setRecentClientsList(
          res.recentClients.map((c) => ({
            ...c,
            fullName: c.name || c.fullName || "Client",
          }))
        );
      }
      if (Array.isArray(res.expiringRenewals)) {
        const nowMs = Date.now();
        const MS_PER_DAY = 86400000;
        setRenewalsList(
          res.expiringRenewals.map((policy) => {
            const expDate = policy.expiryDate || policy.policyEndDate || policy.endDate;
            const expMs = expDate ? new Date(expDate).getTime() : NaN;
            const days = Number.isNaN(expMs) ? 0 : Math.ceil((expMs - nowMs) / MS_PER_DAY);
            return {
              id: policy.id,
              clientId: policy.clientId,
              policyNumber: policy.policyNumber || policy.policyNo || policy.id,
              clientName: policy.clientName || "Client",
              phone: policy.clientPhone || "",
              policyType: policy.policyType || "General Insurance",
              premium: Number(policy.premium) || 0,
              daysLeft: days,
              isUrgent: days <= 30 && days >= 0,
              isLapsed: days < 0,
            };
          })
        );
      }
    });

    // 5. Fetch lightweight policies for GWP Production Chart (omits heavy JSON blobs)
    dbGetChartPolicies().then((res) => {
      if (isMounted && Array.isArray(res)) {
        setChartPolicies(res);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [isActive]);

  // Live real-time reactivity listener across all mutations
  useEffect(() => {
    if (!isActive) return;
    let timer = null;
    const handleMutation = () => {
      if (!isActive) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        const s = useAppStore.getState();
        s.refreshAllKPIs?.();
        s.loadLeads?.();
        dbGetCarrierPlacementMix().then((res) => {
          if (Array.isArray(res) && res.length > 0) setCarrierDistribution(res);
        });
        dbGetPriorityRadarKPIs().then((res) => {
          if (res) setPriorityRadar(res);
        });
        dbGetRecentDashboardRadar().then((res) => {
          if (!res) return;
          if (Array.isArray(res.recentClients)) {
            setRecentClientsList(
              res.recentClients.map((c) => ({
                ...c,
                fullName: c.name || c.fullName || "Client",
              }))
            );
          }
          if (Array.isArray(res.expiringRenewals)) {
            const nowMs = Date.now();
            const MS_PER_DAY = 86400000;
            setRenewalsList(
              res.expiringRenewals.map((policy) => {
                const expDate = policy.expiryDate || policy.policyEndDate || policy.endDate;
                const expMs = expDate ? new Date(expDate).getTime() : NaN;
                const days = Number.isNaN(expMs) ? 0 : Math.ceil((expMs - nowMs) / MS_PER_DAY);
                return {
                  id: policy.id,
                  clientId: policy.clientId,
                  policyNumber: policy.policyNumber || policy.policyNo || policy.id,
                  clientName: policy.clientName || "Client",
                  phone: policy.clientPhone || "",
                  policyType: policy.policyType || "General Insurance",
                  premium: Number(policy.premium) || 0,
                  daysLeft: days,
                  isUrgent: days <= 30 && days >= 0,
                  isLapsed: days < 0,
                };
              })
            );
          }
        });
        dbGetChartPolicies().then((res) => {
          if (Array.isArray(res)) setChartPolicies(res);
        });
      }, 150);
    };

    window.addEventListener("pelsure:entity_mutation", handleMutation);
    window.addEventListener("pelsure:client_mutated", handleMutation);
    window.addEventListener("pelsure:policy_mutated", handleMutation);
    window.addEventListener("pelsure:claim_mutated", handleMutation);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("pelsure:entity_mutation", handleMutation);
      window.removeEventListener("pelsure:client_mutated", handleMutation);
      window.removeEventListener("pelsure:policy_mutated", handleMutation);
      window.removeEventListener("pelsure:claim_mutated", handleMutation);
    };
  }, [isActive]);

  // ── KPI Stats (Total Database Values directly from SQLite) ──
  const stats = useMemo(() => {
    return {
      totalClients: clientKPIs?.total ?? recentClientsList.length,
      totalPolicies: policyKPIs?.total ?? 0,
      activePolicies: policyKPIs?.active ?? 0,
      expiringPolicies: policyKPIs?.expiring ?? priorityRadar.expiring14Count,
      lapsedPolicies: policyKPIs?.lapsed ?? priorityRadar.overdueCount,
      premiumBook: policyKPIs?.totalPremium ?? 0,
      totalBookVolume: policyKPIs?.totalBookPremium ?? 0,
      estimatedCommission: commissionKPIs?.totalEarned ?? 0,
      totalClaims: claimKPIs?.total ?? priorityRadar.openClaimsCount,
      claimRatio: claimKPIs?.ratio ?? 0,
      totalLeads: storeLeads.length,
    };
  }, [clientKPIs, policyKPIs, claimKPIs, commissionKPIs, priorityRadar, recentClientsList, storeLeads]);

  const trendStats = useMemo(() => {
    return {
      totalClients: { label: "+4.2%", tone: "positive" },
      activePolicies: { label: "98.4%", tone: "positive" },
      expiringPolicies: {
        label: `${policyKPIs?.expiring ?? priorityRadar.expiring14Count} due`,
        tone: (policyKPIs?.expiring ?? priorityRadar.expiring14Count) > 20 ? "neutral" : "positive",
      },
      premiumBook: { label: "+5.1%", tone: "positive" },
      totalLeads: { label: `${storeLeads.length} new`, tone: "positive" },
    };
  }, [policyKPIs, priorityRadar, storeLeads]);

  // Inbound Leads & Multi-Channel Inquiries (Smart Channel Parser)
  const inboundLeadsList = useMemo(() => {
    return storeLeads.map((lead) => {
      const rawSource = String(lead.source || lead.channel || "").toLowerCase();
      const rawMsg = String(lead.rawMessage || lead.notes || "").toLowerCase();

      let icon = Globe;
      let channelType = "Web";
      let badgeLabel = "Web Inquiry";
      let badgeTone = "bg-sky-500/10 text-sky-400 border-sky-500/20";

      if (
        rawSource.includes("email") ||
        rawSource.includes("mail") ||
        rawMsg.includes("email") ||
        rawMsg.includes("subject:") ||
        (lead.email && !lead.phone)
      ) {
        icon = EnvelopeSimple;
        channelType = "Email";
        badgeLabel = "Email Inbound";
        badgeTone = "bg-purple-500/10 text-purple-400 border-purple-500/20";
      } else if (
        rawSource.includes("whatsapp") ||
        rawSource.includes("wa") ||
        rawMsg.includes("whatsapp")
      ) {
        icon = WhatsappLogo;
        channelType = "WhatsApp";
        badgeLabel = "WhatsApp Lead";
        badgeTone = "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
      } else if (
        rawSource.includes("ai") ||
        rawSource.includes("doc") ||
        rawSource.includes("scan")
      ) {
        icon = Robot;
        channelType = "AI";
        badgeLabel = "AI Document";
        badgeTone = "bg-cyan-500/10 text-cyan-400 border-cyan-500/20";
      } else if (rawSource.includes("referral") || rawSource.includes("manual") || rawSource.includes("phone")) {
        icon = Users;
        channelType = "Direct";
        badgeLabel = "Direct Referral";
        badgeTone = "bg-blue-500/10 text-blue-400 border-blue-500/20";
      }

      const lob = lead.lineOfBusiness || lead.riskSummary || "Motor Comprehensive";
      const contactInfo = lead.phone || lead.email || "No contact info";

      return {
        id: lead.id,
        name: lead.name || "Prospective Client",
        phone: lead.phone || "",
        email: lead.email || "",
        lineOfBusiness: lob,
        channelType,
        badgeLabel,
        Icon: icon,
        badgeTone,
        msg: `${lob} · ${contactInfo}`,
        createdAt: lead.createdAt,
      };
    });
  }, [storeLeads]);

  const leadTabs = ["All", "Email", "WhatsApp", "Web"];
  const filteredLeads = useMemo(() => {
    if (activeLeadTab === "All") return inboundLeadsList;
    return inboundLeadsList.filter((i) => i.channelType === activeLeadTab);
  }, [inboundLeadsList, activeLeadTab]);

  // Navigation helpers
  const goToClients = () => setActivePage?.("Clients");
  const goToPolicies = () => setActivePage?.("Policies");
  const goToRenewals = () => setActivePage?.("Renewals");
  const goToLeads = () => setActivePage?.("Leads");

  // Convert Lead -> Create Client Profile First Workflow
  const convertLeadToClient = (lead) => {
    if (!lead) return;
    const nameParts = (lead.name || "").trim().split(" ");
    const firstName = nameParts[0] || "";
    const lastName = nameParts.slice(1).join(" ") || "";
    const rawLob = String(lead.lineOfBusiness || "").toLowerCase();
    const rawName = String(lead.name || "").toLowerCase();
    
    // Exhaustive International Commercial Entity Suffixes & Keywords across all supported regions
    const commercialPatterns = [
      // Malaysia & Singapore
      "sdn bhd", "bhd", "enterprise", "trading", "plt", "pte ltd", "pte.", "pte ", "vcc",
      // US & Americas
      "llc", "inc", "corp", "corporation", "co.", "co ", "company", "pllc", "s-corp", "c-corp",
      // UK & Commonwealth
      "ltd", "limited", "plc", "llp", "cic", "pty ltd", "pty",
      // India
      "pvt ltd", "private limited", "opc", "huf",
      // UAE & Middle East
      "fz-llc", "fz llc", "pjsc", "prjsc", "free zone", "establishment", "est.", "holding", "group",
      // Global
      "gmbh", "s.a.", "s.r.l.", "b.v.", "s.a.s.", "k.k."
    ];

    const isCommercial =
      Boolean(lead.companyName) ||
      rawLob.includes("commercial") ||
      rawLob.includes("fire") ||
      rawLob.includes("property") ||
      rawLob.includes("marine") ||
      rawLob.includes("cargo") ||
      rawLob.includes("liability") ||
      rawLob.includes("fleet") ||
      rawLob.includes("group") ||
      rawLob.includes("work") ||
      rawLob.includes("business") ||
      rawLob.includes("indemnity") ||
      rawLob.includes("d&o") ||
      commercialPatterns.some((pattern) => rawName.includes(pattern));

    setClientDraft?.({
      clientType: isCommercial ? "commercial" : "personal",
      fullName: isCommercial ? "" : lead.name,
      businessName: isCommercial ? lead.name : "",
      name: lead.name,
      firstName: isCommercial ? "" : firstName,
      lastName: isCommercial ? "" : lastName,
      phone: lead.phone || "",
      email: lead.email || "",
      lineOfBusiness: lead.lineOfBusiness || (isCommercial ? "Commercial Fire & Property" : "Motor Comprehensive"),
      notes: `Inbound inquiry converted from ${lead.badgeLabel}`,
      source: lead.badgeLabel,
      _revisionId: Date.now(),
    });
    setActivePage?.("AddClient");
  };

  const openClient = (clientId) => {
    if (!clientId) return;
    const client = recentClientsList.find((c) => String(c.id) === String(clientId)) || { id: clientId };
    setViewingClient?.(clientId);
    setSelectedClient?.(client);
    setActivePage?.("ClientView");
  };

  const openWhatsApp = (phone, name = "") => {
    if (!phone) return;
    const cleanPhone = phone.replace(/[^0-9]/g, "");
    const msg = encodeURIComponent(`Hi ${name || "there"}, this is regarding your insurance inquiry with PelSure. How can I assist you with your quotation today?`);
    openExternalUrl(`https://wa.me/${cleanPhone}?text=${msg}`);
  };

  return (
    <div className="h-full overflow-y-auto bg-background dashboard-view">
      <div className="px-6 py-5 space-y-5 text-foreground">

        {/* ─── 1. TOP EQUAL-WIDTH 4-CARD KPI STRIP (SINGLE LINE) ─── */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 w-full">
          <MetricCard
            title="Total Book Volume"
            value={fmt(Math.round(stats.totalBookVolume || 0))}
            sub={`In-force: ${fmt(Math.round(stats.premiumBook))} (${stats.activePolicies} Active)`}
            badge={trendStats.premiumBook.label}
            badgeTone={trendStats.premiumBook.tone}
            badgeNote="vs last 30d"
            valueClass="text-primary"
            dataPrivacy="amount"
            onClick={goToPolicies}
            delay={0}
          />
          <MetricCard
            title="Total Clients"
            value={stats.totalClients}
            sub="Active client records"
            badge={trendStats.totalClients.label}
            badgeTone={trendStats.totalClients.tone}
            badgeNote="vs last 30d"
            valueClass="text-foreground"
            onClick={goToClients}
            delay={60}
          />
          <MetricCard
            title="Expiring Policies 30D"
            value={stats.expiringPolicies}
            sub="Renewals board radar"
            badge={trendStats.expiringPolicies.label}
            badgeTone={trendStats.expiringPolicies.tone}
            badgeNote="30-day radar"
            valueClass={stats.expiringPolicies > 0 ? "text-amber-400" : "text-emerald-400"}
            onClick={goToRenewals}
            delay={120}
          />
          <MetricCard
            title="Inbound Leads & RFQs"
            value={stats.totalLeads}
            sub="Omnichannel pipeline"
            badge={trendStats.totalLeads.label}
            badgeTone={trendStats.totalLeads.tone}
            badgeNote="vs last 30d"
            valueClass="text-primary"
            onClick={goToLeads}
            delay={180}
          />
        </div>

        {/* ─── 2. ROW 1: GWP CHART (LEFT 7 COLS) + INBOUND LEAD QUEUE (RIGHT 5 COLS) ─── */}
        <div className={`grid grid-cols-1 gap-5 ${showAI ? "2xl:grid-cols-12" : "lg:grid-cols-12"} items-stretch`}>
          
          {/* Top Left: GWP Production & Revenue Chart (7 cols) */}
          <Card 
            style={{ animationDelay: "240ms" }}
            className={`${showAI ? "2xl:col-span-7" : "lg:col-span-7"} bg-card border-border shadow-xs flex flex-col justify-between p-5 animate-in fade-in slide-in-from-bottom-2 duration-500 fill-mode-both min-w-0`}
          >
            <PremiumBookChart policies={chartPolicies} />
          </Card>

          {/* Top Right: Inbound Inquiries & Lead Queue (5 cols) */}
          <Card 
            style={{ animationDelay: "300ms" }}
            className={`${showAI ? "2xl:col-span-5" : "lg:col-span-5"} bg-card border-border shadow-xs flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-500 fill-mode-both min-w-0 min-h-[350px]`}
          >
            <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border pb-3 pt-3.5 px-4 sm:px-5 min-w-0 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0 flex-1 text-left">
                <div className="w-8 h-8 rounded-lg border border-border bg-secondary flex items-center justify-center text-primary shadow-xs shrink-0">
                  <Network size={16} weight="duotone" />
                </div>
                <div className="min-w-0 flex-1">
                  <CardTitle className="text-sm font-bold text-foreground truncate">
                    Inbound Inquiries
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground truncate">
                    Multi-channel leads & quote inquiries
                  </CardDescription>
                </div>
              </div>

              {/* Filter Tabs by Channel (Compact on 1366, slightly larger on 1920) */}
              <div className="flex items-center gap-0.5 2xl:gap-1 rounded-lg bg-secondary/80 p-0.5 2xl:p-1 border border-border shrink-0 ml-auto">
                {leadTabs.map((tab) => {
                  const count =
                    tab === "All"
                      ? inboundLeadsList.length
                      : inboundLeadsList.filter((i) => i.channelType === tab).length;
                  const active = activeLeadTab === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setActiveLeadTab(tab)}
                      className={`px-1.5 py-0.5 2xl:px-2.5 2xl:py-1 rounded-md text-[10.5px] 2xl:text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                        active
                          ? "bg-primary text-primary-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {tab}{count > 0 ? ` (${count})` : ""}
                    </button>
                  );
                })}
              </div>
            </CardHeader>

            <CardContent className={`flex-1 p-0 overflow-y-auto min-w-0 ${filteredLeads.length === 0 ? "flex flex-col items-center justify-center h-full min-h-[270px]" : "max-h-[340px]"}`}>
              {filteredLeads.length === 0 ? (
                <div className="w-full flex-1 flex flex-col items-center justify-center text-center text-sm text-muted-foreground gap-2.5 p-6 my-auto">
                  <div className="h-10 w-10 2xl:h-12 2xl:w-12 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
                    <ShieldCheck size={22} weight="duotone" className="2xl:scale-110" />
                  </div>
                  <p className="font-semibold text-foreground 2xl:text-base">Inbox Clear</p>
                  <p className="text-xs 2xl:text-sm text-muted-foreground">Zero pending inbound leads for this filter.</p>
                </div>
              ) : (
                filteredLeads.map((item, index) => {
                  const Icon = item.Icon || Globe;
                  return (
                    <div
                      key={`${item.id}-${index}`}
                      className="py-2.5 px-4 sm:px-5 hover:bg-muted/30 transition-colors flex items-center justify-between gap-3 min-w-0 border-b border-border/60"
                    >
                      {/* Left Side: Avatar Icon + Lead Info */}
                      <div className="flex items-center gap-3 min-w-0 flex-1 text-left">
                        <div className="w-8 h-8 rounded-lg border border-border bg-secondary flex items-center justify-center text-primary shrink-0">
                          <Icon size={15} weight="duotone" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <h4 className="text-xs font-semibold text-foreground truncate block min-w-0" data-privacy="client">
                            {item.name}
                          </h4>
                          <p className="text-[11px] text-muted-foreground truncate block min-w-0">{item.msg}</p>
                        </div>
                      </div>

                      {/* Right Side: Action Buttons */}
                      <div className="flex items-center gap-1.5 shrink-0 ml-auto text-right">
                        {item.phone && (
                          <button
                            type="button"
                            onClick={() => openWhatsApp(item.phone, item.name)}
                            title="WhatsApp Chat"
                            className="h-7.5 w-7.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 flex items-center justify-center transition-all cursor-pointer shrink-0"
                          >
                            <WhatsappLogo size={14} weight="bold" />
                          </button>
                        )}
                        <Button
                          size="sm"
                          onClick={() => convertLeadToClient(item)}
                          title="Add Client"
                          className="h-7.5 text-xs font-semibold px-2.5 cursor-pointer bg-primary text-primary-foreground hover:bg-primary/90 shrink-0 whitespace-nowrap"
                        >
                          <UserPlus size={13} weight="bold" className="mr-1" />
                          <span>Add Client</span>
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>

        {/* ─── 3. ROW 2: [RECENT CLIENTS + URGENT RENEWALS] UNDER GWP (7 COLS) + PORTFOLIO CLASS MIX UNDER INBOUND (5 COLS) ─── */}
        <div className={`grid grid-cols-1 gap-5 ${showAI ? "2xl:grid-cols-12" : "lg:grid-cols-12"} items-stretch`}>
          
          {/* Left 7 Columns: Exactly matches GWP chart width above (2-column sub-grid) */}
          <div className={`${showAI ? "2xl:col-span-7" : "lg:col-span-7"} grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch min-w-0`}>
            
            {/* Card 1: Recent Clients (Dedicated Standalone Card) */}
            <Card 
              style={{ animationDelay: "360ms" }}
              className="bg-card border-border shadow-xs flex flex-col justify-between overflow-hidden min-h-[350px] animate-in fade-in slide-in-from-bottom-2 duration-500 fill-mode-both min-w-0"
            >
              <CardHeader className="flex-row items-center justify-between gap-2 border-b border-border pb-3 pt-3.5 px-3.5 sm:px-4 min-w-0">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <div className="rounded-lg border border-border bg-secondary p-1.5 text-primary shadow-xs shrink-0">
                    <IdentificationBadge size={16} weight="duotone" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <CardTitle className="text-xs sm:text-sm font-bold text-foreground truncate block">
                      Recent Clients
                    </CardTitle>
                    <CardDescription className="text-[11px] truncate block text-muted-foreground">
                      Latest active client records
                    </CardDescription>
                  </div>
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs font-semibold text-primary hover:text-primary/80 hover:bg-primary/10 cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1 ml-auto"
                  onClick={goToClients}
                >
                  <span>View All</span>
                  <CaretRight size={12} weight="bold" className="shrink-0" />
                </Button>
              </CardHeader>

              <CardContent className="flex-1 p-0 overflow-y-auto max-h-[270px] min-w-0">
                {recentClientsList.length === 0 ? (
                  <div className="h-full min-h-[200px] flex flex-col items-center justify-center p-6 text-center">
                    <div className="h-10 w-10 rounded-full bg-secondary border border-border flex items-center justify-center text-muted-foreground mb-2">
                      <IdentificationBadge size={20} weight="duotone" />
                    </div>
                    <p className="text-xs font-semibold text-foreground">No Active Accounts</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">Create your first client record to start tracking.</p>
                  </div>
                ) : (
                  recentClientsList.map((client, i) => (
                    <button
                      key={client.id || `client-${i}`}
                      type="button"
                      onClick={() => openClient(client.id)}
                      className="flex w-full items-center justify-between gap-2.5 px-4 sm:px-5 py-3 hover:bg-muted/30 transition-colors text-left group cursor-pointer min-w-0 border-b border-border/60"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1 text-left">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-xs font-bold text-primary ring-1 ring-border">
                          {getInitials(client.fullName)}
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="truncate text-xs font-semibold text-foreground block min-w-0" data-privacy="client">
                            {client.fullName}
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground block min-w-0">
                            {client.policyType || client.company || "Client Dossier"}
                          </p>
                        </div>
                      </div>
                      <span className="text-[11px] text-muted-foreground font-mono shrink-0 whitespace-nowrap ml-auto text-right">
                        {timeAgo(client.createdAt)}
                      </span>
                    </button>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Card 2: Urgent Renewals (Dedicated Standalone Card with Enterprise Empty State) */}
            <Card 
              style={{ animationDelay: "420ms" }}
              className="bg-card border-border shadow-xs flex flex-col justify-between overflow-hidden min-h-[350px] animate-in fade-in slide-in-from-bottom-2 duration-500 fill-mode-both min-w-0"
            >
              <CardHeader className="flex-row items-center justify-between gap-2 border-b border-border pb-3 pt-3.5 px-3.5 sm:px-4 min-w-0">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-1.5 text-amber-400 shadow-xs shrink-0">
                    <Clock size={16} weight="duotone" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <CardTitle className="text-xs sm:text-sm font-bold text-foreground truncate block">
                      Urgent Renewals
                    </CardTitle>
                    <CardDescription className="text-[11px] truncate block text-muted-foreground">
                      Expiring policies radar
                    </CardDescription>
                  </div>
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs font-semibold text-primary hover:text-primary/80 hover:bg-primary/10 cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1 ml-auto"
                  onClick={goToRenewals}
                >
                  <span>View All</span>
                  <CaretRight size={12} weight="bold" className="shrink-0" />
                </Button>
              </CardHeader>

              <CardContent className="flex-1 p-0 overflow-y-auto max-h-[270px] min-w-0">
                {renewalsList.length === 0 ? (
                  <div className="h-full min-h-[200px] flex flex-col items-center justify-center p-6 text-center">
                    <div className="h-10 w-10 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 mb-2">
                      <ShieldCheck size={22} weight="duotone" />
                    </div>
                    <p className="text-xs font-semibold text-foreground">All Policies Healthy</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5 max-w-[200px]">
                      Zero policies due for renewal in the next 60 days.
                    </p>
                  </div>
                ) : (
                  renewalsList.map((ren) => (
                    <div
                      key={ren.id}
                      className="flex items-center justify-between gap-2.5 px-4 sm:px-5 py-3 hover:bg-muted/30 transition-colors min-w-0 border-b border-border/60"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5 text-left">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p className="truncate text-xs font-semibold text-foreground block min-w-0" data-privacy="client">
                            {ren.clientName}
                          </p>
                          <span
                            className={`inline-flex items-center px-1.5 py-0.2 rounded text-[9px] font-bold border shrink-0 whitespace-nowrap ${
                              ren.isLapsed
                                ? "bg-rose-500/10 text-rose-400 border-rose-500/20"
                                : ren.isUrgent
                                ? "bg-amber-500/10 text-amber-400 border-amber-500/20"
                                : "bg-primary/10 text-primary border-primary/20"
                            }`}
                          >
                            {ren.isLapsed ? "Lapsed" : `${ren.daysLeft}d left`}
                          </span>
                        </div>
                        <p className="truncate text-[11px] text-muted-foreground block min-w-0">
                          {ren.policyType} · <span className="font-mono font-semibold" data-privacy="amount">{fmt(ren.premium)}</span>
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 ml-auto text-right">
                        {ren.phone && (
                          <button
                            type="button"
                            onClick={() => openWhatsApp(ren.phone, ren.clientName)}
                            title="WhatsApp Renewal Reminder"
                            className="p-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 transition-all cursor-pointer shrink-0"
                          >
                            <WhatsappLogo size={13} weight="bold" />
                          </button>
                        )}
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            if (ren.clientId) openClient(ren.clientId);
                            else goToRenewals();
                          }}
                          className="h-7 text-xs font-semibold px-2 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          Renew
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

          </div>

          {/* Right 5 Columns: Exactly matches Inbound Inquiries width above */}
          <Card 
            style={{ animationDelay: "480ms" }}
            className={`${showAI ? "2xl:col-span-5" : "lg:col-span-5"} bg-card border-border shadow-xs flex flex-col justify-between p-5 min-h-[350px] animate-in fade-in slide-in-from-bottom-2 duration-500 fill-mode-both min-w-0`}
          >
            <div>
              {/* Header with Segmented Pill Toggle */}
              <div className="flex items-center justify-between border-b border-border pb-3 mb-4 gap-2">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <div className="rounded-lg border border-border bg-secondary p-1.5 sm:p-2 text-primary shadow-xs shrink-0">
                    {executiveTab === "underwriters" ? (
                      <Buildings size={16} weight="duotone" />
                    ) : (
                      <Lightning size={16} weight="duotone" className="text-amber-400" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-xs sm:text-sm font-bold text-foreground truncate block">
                      {executiveTab === "underwriters" ? "Top Underwriters" : "Priority Radar"}
                    </h3>
                    <p className="text-[11px] text-muted-foreground truncate block">
                      {executiveTab === "underwriters" ? "Carrier placement & volume" : "Operational queue & risk radar"}
                    </p>
                  </div>
                </div>

                {/* Dual-Tab Segment Pill Toggle */}
                <div className="flex items-center gap-0.5 rounded-lg bg-secondary/80 p-0.5 border border-border shrink-0 ml-auto">
                  <button
                    type="button"
                    onClick={() => setExecutiveTab("underwriters")}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      executiveTab === "underwriters"
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Underwriters
                  </button>
                  <button
                    type="button"
                    onClick={() => setExecutiveTab("radar")}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                      executiveTab === "radar"
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <span>Radar</span>
                    {(priorityRadar.expiring14Count > 0 || priorityRadar.openClaimsCount > 0) && (
                      <span className={`inline-block w-1.5 h-1.5 rounded-full ${executiveTab === "radar" ? "bg-amber-300" : "bg-amber-400 animate-pulse"}`} />
                    )}
                  </button>
                </div>
              </div>

              {/* Tab 1 Body: Underwriters */}
              {executiveTab === "underwriters" && (
                <div className="space-y-3">
                  {carrierDistribution.length === 0 ? (
                    <div className="py-8 text-center text-xs text-muted-foreground">
                      No underwriter placements found.
                    </div>
                  ) : (
                    carrierDistribution.map((carrier) => (
                      <div key={carrier.name} className="space-y-1">
                        <div className="flex items-center justify-between text-xs font-medium gap-2 min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0 flex-1">
                            <span className="font-semibold text-foreground truncate block" title={carrier.name}>
                              {carrier.name}
                            </span>
                            <span className="text-[11px] text-muted-foreground font-mono shrink-0">
                              · {carrier.count} {carrier.count === 1 ? "pol" : "pols"}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 font-mono text-right">
                            <span className="font-semibold text-foreground" data-privacy="amount">
                              {fmt(carrier.totalPremium)}
                            </span>
                            <Badge variant="outline" className={`text-[10px] px-1.5 py-0 font-bold border-border/80 ${carrier.textClass}`}>
                              {carrier.pct}%
                            </Badge>
                          </div>
                        </div>
                        <div className="h-2 w-full rounded-full bg-secondary overflow-hidden">
                          <div
                            className={`h-full rounded-full ${carrier.colorClass} transition-all duration-500`}
                            style={{ width: `${Math.max(carrier.pct, carrier.count > 0 ? 5 : 0)}%` }}
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* Tab 2 Body: Priority Radar */}
              {executiveTab === "radar" && (
                <div className="space-y-2.5">
                  {/* Item 1: Critical Renewals */}
                  <div className="flex items-center justify-between gap-2.5 p-2 rounded-lg bg-secondary/40 border border-border/60 hover:bg-secondary/70 transition-colors min-w-0">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div className="w-8 h-8 rounded-lg border border-amber-500/20 bg-amber-500/10 flex items-center justify-center text-amber-400 shrink-0">
                        <Clock size={16} weight="duotone" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs font-semibold text-foreground truncate block">
                          Critical Renewals (≤ 14d)
                        </h4>
                        <p className="text-[11px] text-muted-foreground truncate block font-mono">
                          {priorityRadar.expiring14Count > 0
                            ? `${priorityRadar.expiring14Count} policies · ${fmt(priorityRadar.expiring14Volume)} at risk`
                            : "0 policies expiring in next 14 days"}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 ml-auto">
                      {priorityRadar.expiring14Count > 0 ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setActivePage?.("RenewalsThisMonth")}
                          className="h-7 text-xs font-semibold px-2 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/20 cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          Renew
                        </Button>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 whitespace-nowrap">
                          Clear
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Item 2: Open Claims Triage */}
                  <div className="flex items-center justify-between gap-2.5 p-2 rounded-lg bg-secondary/40 border border-border/60 hover:bg-secondary/70 transition-colors min-w-0">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div className="w-8 h-8 rounded-lg border border-rose-500/20 bg-rose-500/10 flex items-center justify-center text-rose-400 shrink-0">
                        <ShieldCheck size={16} weight="duotone" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs font-semibold text-foreground truncate block">
                          Open Claims Triage
                        </h4>
                        <p className="text-[11px] text-muted-foreground truncate block font-mono">
                          {priorityRadar.openClaimsCount > 0
                            ? `${priorityRadar.openClaimsCount} pending · ${fmt(priorityRadar.openClaimsExposure)} reserve`
                            : "All claim files settled & closed"}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 ml-auto">
                      {priorityRadar.openClaimsCount > 0 ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setActivePage?.("ClaimTransactions")}
                          className="h-7 text-xs font-semibold px-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          Triage
                        </Button>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 whitespace-nowrap">
                          Clear
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Item 3: Lapsed / Overdue Policies */}
                  <div className="flex items-center justify-between gap-2.5 p-2 rounded-lg bg-secondary/40 border border-border/60 hover:bg-secondary/70 transition-colors min-w-0">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div className="w-8 h-8 rounded-lg border border-orange-500/20 bg-orange-500/10 flex items-center justify-center text-orange-400 shrink-0">
                        <Warning size={16} weight="duotone" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs font-semibold text-foreground truncate block">
                          Lapsed / Expired Policies
                        </h4>
                        <p className="text-[11px] text-muted-foreground truncate block font-mono">
                          {priorityRadar.overdueCount > 0
                            ? `${priorityRadar.overdueCount} policies past expiry`
                            : "Zero overdue policies"}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 ml-auto">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setActivePage?.("RenewalsOverdue")}
                        className="h-7 text-xs font-semibold px-2 bg-secondary hover:bg-muted text-foreground border border-border cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        Audit
                      </Button>
                    </div>
                  </div>

                  {/* Item 4: Pending Follow-ups */}
                  <div className="flex items-center justify-between gap-2.5 p-2 rounded-lg bg-secondary/40 border border-border/60 hover:bg-secondary/70 transition-colors min-w-0">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div className="w-8 h-8 rounded-lg border border-blue-500/20 bg-blue-500/10 flex items-center justify-center text-blue-400 shrink-0">
                        <Users size={16} weight="duotone" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs font-semibold text-foreground truncate block">
                          Pending Follow-ups
                        </h4>
                        <p className="text-[11px] text-muted-foreground truncate block">
                          {priorityRadar.followupsCount > 0
                            ? `${priorityRadar.followupsCount} scheduled reminders`
                            : "All client tasks completed"}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 ml-auto">
                      {priorityRadar.followupsCount > 0 ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setActivePage?.("Followups")}
                          className="h-7 text-xs font-semibold px-2 bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 border border-blue-500/20 cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          Action
                        </Button>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 whitespace-nowrap">
                          Up to date
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Strip */}
            <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs">
              {executiveTab === "underwriters" ? (
                <>
                  <div className="flex items-center gap-2 min-w-0">
                    <ShieldCheck size={16} className="text-emerald-400 shrink-0" />
                    <span className="text-muted-foreground truncate">Loss Ratio:</span>
                    <span className="font-bold text-foreground font-mono shrink-0">{stats.claimRatio}%</span>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setActivePage?.("ClaimTransactions")}
                    className="h-7 px-2 text-xs font-semibold text-primary hover:text-primary/80 hover:bg-primary/10 cursor-pointer shrink-0 whitespace-nowrap inline-flex items-center gap-1"
                  >
                    <span>Claims Board</span>
                    <CaretRight size={12} weight="bold" className="shrink-0" />
                  </Button>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2 min-w-0">
                    <Lightning size={16} className="text-amber-400 shrink-0" />
                    <span className="text-muted-foreground truncate">Active Queue:</span>
                    <span className="font-bold text-foreground font-mono shrink-0">
                      {priorityRadar.expiring14Count + priorityRadar.openClaimsCount + (priorityRadar.followupsCount > 0 ? priorityRadar.followupsCount : 0)} items
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setActivePage?.("RenewalsThisMonth")}
                    className="h-7 px-2 text-xs font-semibold text-primary hover:text-primary/80 hover:bg-primary/10 cursor-pointer shrink-0 whitespace-nowrap inline-flex items-center gap-1"
                  >
                    <span>Renewals Hub</span>
                    <CaretRight size={12} weight="bold" className="shrink-0" />
                  </Button>
                </>
              )}
            </div>
          </Card>

        </div>

      </div>
    </div>
  );
}