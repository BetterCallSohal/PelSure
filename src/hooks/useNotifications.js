// src/hooks/useNotifications.js — Real-Time Operational Alert & Notification Engine
import { useMemo } from "react";
import useAppStore from "../store/useAppStore";
import { useSettings } from "../SettingsContext";
import { formatDateHuman } from "../utils/formatDate.js";

function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function daysUntil(dateValue) {
  if (!dateValue) return null;
  const today = startOfDay(new Date());
  const target = startOfDay(dateValue);
  return Math.ceil((target - today) / 864e5);
}

function getClientName(client) {
  if (!client) return "Unknown";
  return (
    client.displayName ||
    client.fullName ||
    client.clientName ||
    client.name ||
    [client.firstName, client.lastName].filter(Boolean).join(" ") ||
    client.businessName ||
    "Unknown"
  );
}

function formatRelativeTime(dateStr) {
  if (!dateStr) return "Recent";
  try {
    const diffMs = Date.now() - new Date(dateStr).getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `${diffDays}d ago`;
    return formatDateHuman(dateStr);
  } catch {
    return "Recent";
  }
}

export default function useNotifications() {
  const { settings } = useSettings();
  const clients = useAppStore((s) => s.clients) ?? [];
  const policies = useAppStore((s) => s.policies) ?? [];
  const followups = useAppStore((s) => s.followups) ?? [];
  const claims = useAppStore((s) => s.claims) ?? [];
  const leads = useAppStore((s) => s.leads) ?? [];

  return useMemo(() => {
    const list = [];
    const safeClients = clients.filter(Boolean);
    const safePolicies = policies.filter(Boolean);
    const safeFollowups = followups.filter(Boolean);
    const safeClaims = claims.filter(Boolean);
    const safeLeads = leads.filter(Boolean);

    const clientMap = new Map(safeClients.map((c) => [String(c.id), c]));

    const showRenewals = settings?.renewalReminders !== false;
    const showFollowups = settings?.followupAlerts !== false;
    const showLeads = settings?.leadAlerts !== false;
    const reminderDays = Math.min(Number(settings?.reminderDaysBefore) || 7, 7);

    // ── 1. Inbound Leads (Actionable new inquiries) ────────────────────────
    if (showLeads) {
      safeLeads.forEach((lead) => {
        const status = String(lead.status || "New").toLowerCase();
        if (status === "new" || status === "unread" || status === "open" || !lead.convertedQuoteId) {
          const leadName = lead.name || "Inbound Prospect";
          const lob = lead.lineOfBusiness || "Insurance";
          const src = lead.source || "Web Inquiry";
          const risk = lead.riskSummary ? ` · ${lead.riskSummary}` : "";

          list.push({
            id: `lead-inbound-${lead.id}`,
            category: "lead",
            icon: "lead-new",
            title: leadName,
            sub: `New ${lob} Lead from ${src}${risk}`,
            time: formatRelativeTime(lead.createdAt),
            priority: 0,
            sortDate: new Date(lead.createdAt || Date.now()).getTime(),
            target: {
              page: "Leads",
              leadId: lead.id,
            },
          });
        }
      });
    }

    // ── 2. Urgent Expiring Policies (Next 7 Days Only or Just Lapsed) ──────
    if (showRenewals) {
      safePolicies.forEach((p) => {
        const expDate = p.expiryDate || p.policyEndDate || p.endDate;
        const days = daysUntil(expDate);
        const status = String(p.status || "").toLowerCase();

        if (days === null || Number.isNaN(days)) return;
        if (status === "cancelled" || status === "refunded") return;

        const client = clientMap.get(String(p.clientId));
        const clientName = p.clientName || getClientName(client);
        const policyName = p.policyType || p.lineType || p.label || "Policy";
        const polNo = p.policyNo || p.policyNumber || "";

        // Immediate urgency: 0 to 7 days remaining
        if (days >= 0 && days <= reminderDays) {
          list.push({
            id: `policy-expiring-${p.id}`,
            category: "renewal",
            icon: days <= 3 ? "renewal-urgent" : "renewal-soon",
            title: clientName,
            sub: `${policyName} expires in ${days} day${days === 1 ? "" : "s"} (${polNo})`,
            time: days === 0 ? "Today" : `${days}d left`,
            priority: days <= 3 ? 1 : 2,
            sortDate: new Date(expDate).getTime(),
            target: {
              page: "ClientView",
              clientId: p.clientId,
              policyId: p.id,
              openTab: "policies",
              breadcrumbSource: "Policies",
            },
          });
        } else if (days < 0 && days >= -3 && status !== "lapsed") {
          // Just lapsed in the last 3 days
          list.push({
            id: `policy-lapsed-${p.id}`,
            category: "renewal",
            icon: "renewal-urgent",
            title: clientName,
            sub: `${policyName} lapsed ${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"} ago (${polNo})`,
            time: "Lapsed",
            priority: 1,
            sortDate: new Date(expDate).getTime(),
            target: {
              page: "ClientView",
              clientId: p.clientId,
              policyId: p.id,
              openTab: "policies",
              breadcrumbSource: "Policies",
            },
          });
        }
      });
    }

    // ── 3. Follow-up Tasks (Due Today or Overdue) ──────────────────────────
    if (showFollowups) {
      safeFollowups.forEach((f) => {
        const status = String(f.status || "").toLowerCase();
        if (status === "done" || status === "completed") return;

        const days = daysUntil(f.dueDate);
        if (days === null) return;

        if (days < 0) {
          list.push({
            id: `followup-overdue-${f.id}`,
            category: "task",
            icon: "followup-overdue",
            title: f.clientName || "Follow-up Task",
            sub: `Overdue: ${f.type || f.subject || "Task"} — ${Math.abs(days)} day${
              Math.abs(days) === 1 ? "" : "s"
            } ago`,
            time: "Overdue",
            priority: 0,
            sortDate: new Date(f.dueDate).getTime(),
            target: {
              page: "FollowupsOverdue",
              followupId: f.id,
              clientId: f.clientId || null,
            },
          });
        } else if (days === 0) {
          list.push({
            id: `followup-today-${f.id}`,
            category: "task",
            icon: "followup-today",
            title: f.clientName || "Follow-up Task",
            sub: `Due today: ${f.type || f.subject || "Task"}`,
            time: "Today",
            priority: 1,
            sortDate: new Date(f.dueDate).getTime(),
            target: {
              page: "FollowupsToday",
              followupId: f.id,
              clientId: f.clientId || null,
            },
          });
        }
      });
    }

    // ── 4. Open Claims Requiring Action ────────────────────────────────────
    safeClaims.forEach((cl) => {
      const status = String(cl.status || "").toLowerCase();
      if (status === "submitted" || status === "under review" || status === "pending") {
        list.push({
          id: `claim-${cl.id}`,
          category: "claim",
          icon: "claim-open",
          title: cl.clientName || "Claim Action Required",
          sub: `${cl.status}: ${cl.claimNo || cl.claimNumber || "Pending Claim"}`.trim(),
          time: "Claim",
          priority: 2,
          sortDate: new Date(cl.createdAt || Date.now()).getTime(),
          target: {
            page: "ClaimTransactions",
            claimId: cl.id,
            clientId: cl.clientId || null,
          },
        });
      }
    });

    return list
      .sort((a, b) => {
        if (a.priority !== b.priority) return a.priority - b.priority;
        return b.sortDate - a.sortDate;
      })
      .slice(0, 15);
  }, [clients, policies, followups, claims, leads, settings]);
}