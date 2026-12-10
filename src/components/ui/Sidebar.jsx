import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useSettings } from "../../SettingsContext";
import useAppStore from "../../store/useAppStore";
import PelSureLogo, { PelSureMark } from "./PelSureLogo";
import {
  SquaresFour,
  Users,
  FileText,
  Files,
  ArrowsClockwise,
  Money,
  Megaphone,
  ChartBar,
  Gear,
  Question,
  CaretDown,
  CaretLeft,
  CaretRight,
  Tray,
  Buildings,
  Funnel,
  Bank,
  Notepad,
  SidebarSimple,
} from "@phosphor-icons/react";

const navItems = [
  {
    icon: SquaresFour,
    label: "Dashboard",
    page: "Dashboard",
  },
  {
    icon: Tray,
    label: "AI Inbox",
    page: "AIInbox",
  },
  {
    icon: Funnel,
    label: "Leads",
    page: "Leads",
    badgeKey: "leads",
  },
  {
    icon: Megaphone,
    label: "Follow-ups",
    submenu: [
      { label: "All Follow-ups",  page: "FollowupsAll"     },
      { label: "Today",           page: "FollowupsToday"   },
      { label: "Overdue",         page: "FollowupsOverdue" },
      { label: "Completed",       page: "FollowupsDone"    },
    ],
  },
  {
    icon: Users,
    label: "Clients",
    submenu: [
      { label: "All Clients",     page: "Clients"         },
      { label: "Add Client",      page: "AddClient"       },
      { label: "Import Clients",  page: "ImportClients"   },
    ],
  },
  {
    icon: Files,
    label: "Quotes",
    page: "Quotes",
  },
  {
    icon: FileText,
    label: "Policies",
    submenu: [
      { label: "All Policies",     page: "Policies"        },
      { label: "Policy Lifecycle", page: "PolicyLifecycle" },
    ],
  },
  {
    icon: ArrowsClockwise,
    label: "Renewals",
    page: "Renewals",
    submenu: [
      { label: "All Renewals",   page: "Renewals"          },
      { label: "Due This Month", page: "RenewalsThisMonth" },
      { label: "Due Next Month", page: "RenewalsNextMonth" },
      { label: "Overdue",        page: "RenewalsOverdue"   },
    ],
  },
  {
    icon: Notepad,
    label: "Claims",
    submenu: [
      { label: "All Claims",  page: "ClaimTransactions" },
      { label: "New Claim",   page: "AddClaim"          },
    ],
  },
  {
    icon: Bank,
    label: "Accounting & Trust",
    submenu: [
      { label: "Cash & Receipts",         page: "CashReceipts"   },
      { label: "Tax Invoices & Billing",  page: "TaxInvoices"    },
      { label: "General Ledger & Trust",  page: "GeneralLedger"  },
      { label: "Statutory Registers",     page: "StatutoryDocs"  },
    ],
  },
  {
    icon: Money,
    label: "Commission",
    submenu: [
      { label: "Overview",            page: "CommissionOverview" },
      { label: "Received",            page: "CommissionReceived" },
      { label: "Pending",             page: "CommissionPending"  },
      { label: "Trust & Remittance",  page: "CommissionTrust"    },
    ],
  },
  {
    icon: ChartBar,
    label: "Reports",
    submenu: [
      { label: "Business Summary",  page: "ReportBusiness"   },
      { label: "Client Report",     page: "ReportClients"    },
      { label: "Commission Report", page: "ReportCommission" },
    ],
  },
];

const bottomNavItems = [
  { icon: Buildings, label: "Agency Studio", page: "AgencyStudio" },
  { icon: Gear,      label: "Settings",      page: "Settings" },
  { icon: Question,  label: "Help",          page: "Help" },
];

function NavItem({ item, activePage, setActivePage, openMenu, setOpenMenu, compact, collapsed }) {
  const clearClientDraft = useAppStore((s) => s.clearClientDraft);
  const leads = useAppStore((s) => s.leads) || [];
  const Icon = item.icon;
  const isDirectActive = activePage === item.page;
  const isSubActive = Boolean(item.submenu && item.submenu.some((s) => s.page === activePage));
  const isActive = isDirectActive || isSubActive;
  const isOpen = openMenu === item.label;

  const [hoverFlyout, setHoverFlyout] = useState(false);
  const [flyoutCoords, setFlyoutCoords] = useState({ top: 0, left: 64 });
  const itemRef = useRef(null);
  const closeTimerRef = useRef(null);

  const newLeadsCount = item.badgeKey === "leads" ? leads.filter((l) => (l.status || "New") === "New").length : 0;

  const tourId = item.page
    ? `nav-${item.page.toLowerCase()}`
    : `nav-${item.label.toLowerCase().replace(/\s+/g, "")}`;

  const openCollapsedFlyout = () => {
    if (!collapsed) return;
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    if (itemRef.current) {
      const rect = itemRef.current.getBoundingClientRect();
      const maxTop = Math.max(12, window.innerHeight - (item.submenu ? item.submenu.length * 36 + 56 : 44));
      setFlyoutCoords({
        top: Math.min(rect.top, maxTop),
        left: rect.right + 8,
      });
    }
    setHoverFlyout(true);
  };

  const scheduleCloseFlyout = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setHoverFlyout(false);
    }, 120);
  };

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  if (collapsed) {
    return (
      <div
        ref={itemRef}
        className="relative flex justify-center select-none"
        data-tour-id={tourId}
        onMouseEnter={openCollapsedFlyout}
        onMouseLeave={scheduleCloseFlyout}
      >
        <button
          type="button"
          onClick={() => {
            if (item.submenu && item.submenu.length > 0) {
              const firstSub = item.submenu[0];
              if (firstSub.page === "AddClient" && clearClientDraft) clearClientDraft();
              setActivePage(firstSub.page);
              setHoverFlyout(true);
            } else if (item.page) {
              if (item.page === "AddClient" && clearClientDraft) clearClientDraft();
              setActivePage(item.page);
              setHoverFlyout(false);
            }
          }}
          className={`relative w-8 h-8 2xl:w-8.5 2xl:h-8.5 aspect-square rounded-lg border-none outline-none flex items-center justify-center cursor-pointer transition-all duration-150 ${
            isActive
              ? "bg-primary/15 text-primary"
              : "bg-transparent text-sidebar-foreground/65 hover:text-foreground hover:bg-primary/10"
          }`}
        >
          {Icon && <Icon size={16} weight={isActive ? "bold" : "regular"} />}
          {newLeadsCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[13px] h-[13px] px-0.5 rounded-full text-[8px] font-bold bg-emerald-500 text-slate-950 flex items-center justify-center shadow-xs">
              {newLeadsCount}
            </span>
          )}
        </button>

        {hoverFlyout &&
          typeof document !== "undefined" &&
          createPortal(
            <div
              onMouseEnter={() => {
                if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
                setHoverFlyout(true);
              }}
              onMouseLeave={scheduleCloseFlyout}
              style={{
                position: "fixed",
                top: flyoutCoords.top,
                left: flyoutCoords.left,
                zIndex: 99999,
                backgroundColor: "hsl(var(--card))",
                boxShadow: "0 14px 36px -4px rgba(0, 0, 0, 0.78), 0 0 0 1px hsl(var(--border))",
              }}
              className="rounded-xl border border-border bg-card text-foreground select-none animate-in fade-in-50 zoom-in-95 duration-100"
            >
              {item.submenu ? (
                <div className="p-1.5 min-w-[178px]">
                  <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground border-b border-border/60 mb-1 flex items-center justify-between">
                    <span>{item.label}</span>
                  </div>
                  <div className="space-y-0.5">
                    {item.submenu.map((sub, j) => {
                      const isChildActive = activePage === sub.page;
                      return (
                        <button
                          key={j}
                          type="button"
                          onClick={() => {
                            if (sub.page === "AddClient" && clearClientDraft) clearClientDraft();
                            setActivePage(sub.page);
                            setHoverFlyout(false);
                          }}
                          className={`w-full text-left flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition-colors ${
                            isChildActive
                              ? "bg-primary/15 text-primary font-semibold"
                              : "text-foreground/85 hover:text-foreground hover:bg-secondary"
                          }`}
                        >
                          <span className="truncate">{sub.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="px-2.5 py-1.5 text-xs font-semibold text-foreground whitespace-nowrap flex items-center gap-2">
                  <span>{item.label}</span>
                  {newLeadsCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
                      {newLeadsCount}
                    </span>
                  )}
                </div>
              )}
            </div>,
            document.body
          )}
      </div>
    );
  }

  return (
    <div className="relative select-none" data-tour-id={tourId}>
      <div
        onClick={() => {
          if (item.submenu) {
            setOpenMenu(isOpen ? null : item.label);
          } else {
            if (item.page === "AddClient" && clearClientDraft) clearClientDraft();
            setActivePage(item.page);
            setOpenMenu(null);
          }
        }}
        className={`group flex items-center gap-2 2xl:gap-2.5 mx-1.5 2xl:mx-2 px-2 2xl:px-2.5 py-1.5 rounded-[6px] cursor-pointer ${
          compact ? "text-[0.75rem]" : "text-[0.75rem] 2xl:text-[0.8125rem]"
        } transition-all duration-150 ${
          isDirectActive
            ? "bg-primary/15 text-primary font-semibold"
            : isSubActive
            ? "text-primary font-medium bg-primary/10"
            : "text-sidebar-foreground/80 hover:text-foreground hover:bg-primary/10 font-normal"
        }`}
      >
        {Icon && (
          <span
            className={`h-4 w-4 2xl:h-4.5 2xl:w-4.5 shrink-0 flex items-center justify-center transition-colors ${
              isActive ? "text-primary" : "text-sidebar-foreground/60 group-hover:text-foreground"
            }`}
          >
            <Icon size={16} weight={isActive ? "bold" : "regular"} />
          </span>
        )}

        <span className="flex-1 truncate tracking-tight">{item.label}</span>

        {/* Unread / New Count Badge */}
        {newLeadsCount > 0 && (
          <span className="px-1.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
            {newLeadsCount}
          </span>
        )}

        {item.submenu && (
          <CaretDown
            size={12}
            className={`text-sidebar-foreground/40 group-hover:text-sidebar-foreground/80 transition-transform duration-200 ease-out ${
              isOpen ? "rotate-180 text-foreground" : ""
            }`}
          />
        )}
      </div>

      {/* Submenu with proper vertical spacing and clean guide line */}
      {item.submenu && isOpen && (
        <div className="relative ml-5 2xl:ml-6 mr-1.5 2xl:mr-2 pl-2.5 2xl:pl-3 pt-1.5 pb-2 my-1 border-l border-sidebar-border/40 space-y-1">
          {item.submenu.map((sub, j) => {
            const isChildActive = activePage === sub.page;
            return (
              <div
                key={j}
                onClick={() => {
                  if (sub.page === "AddClient" && clearClientDraft) clearClientDraft();
                  setActivePage(sub.page);
                }}
                className={`flex items-center px-2 2xl:px-2.5 py-1.5 rounded-[6px] text-[0.72rem] 2xl:text-[0.75rem] cursor-pointer transition-all duration-150 ${
                  isChildActive
                    ? "bg-primary/15 text-primary font-semibold"
                    : "text-sidebar-foreground/70 hover:text-foreground hover:bg-primary/10"
                }`}
                data-tour-id={sub.page === "AddClient" ? "btn-add-client" : undefined}
              >
                <span className="truncate">{sub.label}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function Sidebar({
  activePage,
  setActivePage,
  openMenu,
  setOpenMenu,
}) {
  const { settings } = useSettings();
  const compact = Boolean(settings?.sidebarCompact);
  const showAI = useAppStore((s) => s.showAI);
  const lastNonProfilePageRef = useRef("Dashboard");

  const [manualCollapsed, setManualCollapsed] = useState(null);

  // Auto-collapse on ClientView or Quote Wizards (CommercialLines, AutoQuote, GenericQuote, ReviewQuoteDraft)
  // to avoid dual-sidebar collision and give maximum workspace on laptops and smaller screens
  const normPage = String(activePage || "").trim().toLowerCase();
  const isQuoteWizard = [
    "clientview",
    "commerciallines",
    "autoquote",
    "genericquote",
    "quoteresults",
    "reviewquotedraft"
  ].includes(normPage);
  const prevPageRef = useRef(activePage);

  useEffect(() => {
    if (prevPageRef.current !== activePage) {
      const prevNorm = String(prevPageRef.current || "").trim().toLowerCase();
      const currNorm = String(activePage || "").trim().toLowerCase();
      const quotePages = ["clientview", "commerciallines", "autoquote", "genericquote", "quoteresults", "reviewquotedraft"];
      if (quotePages.includes(currNorm) || quotePages.includes(prevNorm)) {
        setManualCollapsed(null);
      }
      prevPageRef.current = activePage;
    }
  }, [activePage]);

  // Reset manual override whenever AI Panel is opened/closed so opening AI Panel always auto-collapses the sidebar
  useEffect(() => {
    setManualCollapsed(null);
  }, [showAI]);

  const isCollapsed = manualCollapsed !== null ? manualCollapsed : Boolean(showAI || isQuoteWizard);

  useEffect(() => {
    const onToggleSidebar = () => {
      setManualCollapsed((prev) => {
        const current = prev !== null ? prev : Boolean(useAppStore.getState().showAI);
        return !current;
      });
    };
    window.addEventListener("pelsure-toggle-sidebar", onToggleSidebar);
    return () => window.removeEventListener("pelsure-toggle-sidebar", onToggleSidebar);
  }, []);

  useEffect(() => {
    if (activePage && activePage !== "AccountSettings") {
      lastNonProfilePageRef.current = activePage;
    }
  }, [activePage]);

  const isProfileOpen = activePage === "AccountSettings";

  const handleProfileToggle = () => {
    if (isProfileOpen) {
      setActivePage(lastNonProfilePageRef.current || "Dashboard");
      return;
    }
    setActivePage("AccountSettings");
  };
  const initials = (settings?.brokerName || "AD")
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div
      className={`${
        isCollapsed
          ? "w-[50px] 2xl:w-[54px]"
          : compact
          ? "w-[184px] 2xl:w-52"
          : "w-[188px] 2xl:w-60"
      } shrink-0 bg-sidebar border-r border-sidebar-border/80 flex flex-col transition-all duration-200 select-none`}
    >
      {/* Brand Header */}
      <div
        className={`${
          isCollapsed
            ? "px-1 py-2 justify-center"
            : compact
            ? "px-3 py-2.5 justify-between"
            : "px-3 py-2.5 2xl:px-4 2xl:py-3.5 justify-between"
        } border-b border-sidebar-border/50 flex items-center gap-1.5 transition-all duration-200`}
      >
        {isCollapsed ? (
          <button
            type="button"
            onClick={() => setManualCollapsed(false)}
            title="Expand Sidebar"
            className="w-8 h-7 2xl:w-9 2xl:h-8 rounded-md flex items-center justify-center hover:bg-primary/10 transition-colors cursor-pointer group"
          >
            <PelSureMark className="w-5 h-5 shrink-0 drop-shadow-[0_0_10px_rgba(65,191,232,0.25)]" />
          </button>
        ) : (
          <>
            <div className="flex items-center gap-2 min-w-0">
              <PelSureLogo
                sidebar={true}
                className={`${compact ? "w-[76px]" : "w-[80px] 2xl:w-[105px]"} h-auto shrink-0 drop-shadow-[0_0_12px_rgba(65,191,232,0.18)]`}
              />
            </div>
            <button
              type="button"
              onClick={() => setManualCollapsed(true)}
              title="Collapse Sidebar to Icon Rail"
              className="h-7 w-7 rounded-md flex items-center justify-center text-sidebar-foreground/50 hover:text-foreground hover:bg-primary/10 transition-colors cursor-pointer shrink-0"
            >
              <SidebarSimple size={15} />
            </button>
          </>
        )}
      </div>

      {/* Main navigation */}
      <div className={`flex-1 overflow-y-auto overflow-x-hidden ${isCollapsed ? "py-1.5 space-y-0.5" : "py-2 2xl:py-2.5 space-y-0.5 2xl:space-y-1"}`}>
        {!isCollapsed && (
          <div className={`${compact ? "px-2.5" : "px-3 2xl:px-3.5"} py-1 text-[0.65rem] 2xl:text-[0.6875rem] font-semibold uppercase tracking-wider text-sidebar-foreground/40 select-none transition-all duration-200`}>
            Workspace
          </div>
        )}
        {navItems.map((item, i) => (
          <NavItem
            key={item.label || i}
            item={item}
            activePage={activePage}
            setActivePage={setActivePage}
            openMenu={openMenu}
            setOpenMenu={setOpenMenu}
            compact={compact}
            collapsed={isCollapsed}
          />
        ))}
      </div>

      {/* Bottom nav */}
      <div className="border-t border-sidebar-border/50 py-1 space-y-0.5">
        {bottomNavItems.map((item, i) => (
          <NavItem
            key={item.label || i}
            item={item}
            activePage={activePage}
            setActivePage={setActivePage}
            openMenu={openMenu}
            setOpenMenu={setOpenMenu}
            compact={compact}
            collapsed={isCollapsed}
          />
        ))}
      </div>

      {/* User profile (Dribbble avatar rail when collapsed, full row when expanded) */}
      <div className={`${isCollapsed ? "px-1 py-1.5 flex justify-center" : "px-1.5 2xl:px-2 py-1.5 2xl:py-2"} border-t border-sidebar-border/60`}>
        {isCollapsed ? (
          <button
            type="button"
            onClick={handleProfileToggle}
            title={`${settings?.brokerName || "Admin"} (${settings?.email || "admin@example.com"})`}
            className={`w-7 h-7 2xl:w-8 2xl:h-8 rounded-full flex items-center justify-center cursor-pointer transition-all ${
              isProfileOpen
                ? "ring-2 ring-primary bg-primary/25 text-primary"
                : "bg-primary/20 border border-primary/30 text-primary hover:ring-2 hover:ring-primary/40"
            }`}
          >
            {settings?.avatar ? (
              <img
                src={settings.avatar}
                alt={settings?.brokerName || "Profile"}
                className="h-full w-full rounded-full object-cover"
              />
            ) : (
              <span className="text-[11px] font-bold">{initials}</span>
            )}
          </button>
        ) : (
          <div
            className={`px-2 2xl:px-2.5 py-1.5 2xl:py-2 rounded-[6px] flex items-center gap-2 2xl:gap-2.5 cursor-pointer transition-colors ${
              isProfileOpen
                ? "bg-primary/10 text-primary"
                : "hover:bg-primary/10 text-foreground"
            }`}
            onClick={handleProfileToggle}
          >
            <div className="relative shrink-0">
              <div className={`${compact ? "w-6.5 h-6.5 text-[11px]" : "w-7 h-7 2xl:w-8 2xl:h-8 text-xs"} rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center font-bold text-primary transition-all duration-200`}>
                {settings?.avatar ? (
                  <img
                    src={settings.avatar}
                    alt={settings?.brokerName || "Profile"}
                    className="h-full w-full rounded-full object-cover"
                  />
                ) : (
                  initials
                )}
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <div className={`${compact ? "text-[0.72rem]" : "text-[0.75rem] 2xl:text-[0.8125rem]"} font-semibold text-foreground truncate transition-all duration-200`}>
                {settings?.brokerName || "Admin"}
              </div>
              <div className="text-[0.65rem] 2xl:text-[0.6875rem] text-muted-foreground truncate">
                {settings?.email || "admin@example.com"}
              </div>
            </div>
            <CaretDown
              size={12}
              className={`shrink-0 transition-transform duration-200 ${
                isProfileOpen ? "rotate-180 text-primary" : "text-sidebar-foreground/40"
              }`}
            />
          </div>
        )}
      </div>

    </div>
  );
}