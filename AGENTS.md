# Antigravity Workspace Protocol: PelSure

## 1. Two-Tier Verification Requirement (Mandatory on All Changes & Audits)
Every code change, refactor, audit, or feature addition MUST strictly satisfy both verification tiers before being marked complete:

### Tier 1: Build & Type Safety (Compilation)
- Execute `npm run build` to verify 0 TypeScript or Vite bundler errors.
- Ensure all modules, imports, and hooks resolve cleanly without circular or broken module references.
- No dead imports, undeclared variables, or broken JSX syntax.

### Tier 2: Interactive End-to-End User Flow & Runtime Audit
Automated build passes are NOT sufficient on their own. You must systematically audit the real human workflow:
- **State & ID Immutability:** Opening an existing entity (Draft, Quote, Policy, Client) must never mutate, re-seed, or increment unique identifiers (e.g., `QUO-MY-2026-0010` must never turn into `0011` when viewed or edited). Restored entities must retain their exact reference keys.
- **Table & Grid Column Alignment:** When using shared table shells or tables with selection headers (like `<TableShell>`), every row's `<td>` count and column alignment MUST match table `<th>` headers 1:1. Always include the checkbox column cell `<td className="w-10 ..."><TableCheckbox ... /></td>` when selectable.
- **UI Stacking & Dark Mode Legibility:** All dropdowns, popovers, and context menus must have solid opaque backgrounds (`bg-card` / `backgroundColor: "hsl(var(--card))"`) with high elevation (`z-[100]`, drop shadows, and borders). Never leave popovers semi-transparent or allow background text to bleed through in dark or light mode.
- **Document & Print Generation:** All document generation paths (Proposal PDFs, receipts, certificates, WhatsApp triggers) must safely handle missing/optional fields and undefined array references. Modals (like `DocumentPreviewModal`) must be used for interactive previews and printing to guarantee compatibility with desktop WebViews (Tauri / WebView2).
- **Destructive Action Safety:** Hard deletion is only permitted for non-binding internal drafts. Issued/bound policies and claims must follow audit-trail compliance (status transitions: Cancelled, Lapsed, Lost).
- **Physical SQLite Disk Parity & Live Write Verification:** Static code analysis and TypeScript definitions are NOT sufficient on their own. You MUST inspect the physical SQLite database (`PRAGMA table_info`) on disk to ensure 100% column, type, and constraint parity with Drizzle schema and queries. Never assume a running SQLite database has all columns defined in code. Before declaring any import lane, CRUD flow, or data pipeline ready, a real test insert/write must be executed and confirmed against the physical database.

## 2. Design System & Interaction Standards
- **Tier-1 Enterprise Standards Only:** Avoid cluttered raw icon buttons; use clean primary action buttons accompanied by an overflow `···` kebab menu for secondary/destructive actions.
- **Strict Design System Enforcement (No Raw Browser Controls):** NEVER render unstyled native HTML `<select>`, raw OS option pickers, or default browser inputs in modals and core workflows. Always use custom PelSure Design System components: custom floating popover select menus with solid opaque backgrounds (`bg-card`/`bg-[#131b2e]`), borders, shadows, `CaretDown` chevrons, active checkmarks, hover states, and outside-click listeners.
- **Strict Iconography & No Emojis Rule:** NEVER render raw OS emojis (e.g. 🪄, ✨, ⚡, 🔥, 🚀) anywhere in UI components, buttons, badges, tables, or modals. Always use canonical Phosphor icons from `@phosphor-icons/react` (`Sparkle`, `Lightning`, `CheckCircle`, `WarningCircle`, `ArrowRight`, etc.) with consistent stroke weights, sizes, and design system color tokens (`text-primary`, `text-emerald-400`, `text-muted-foreground`). Ensure button labels are concise, single-line, and protected with `whitespace-nowrap` against awkward multi-line text wrapping in constrained views.
- **Local SQLite Persistence:** Preserve full local SQLite persistence across all operations.

## 3. Exhaustive Full-Stack Deep Pipeline Auditing (Anti-Token Waste & Zero Partial Fixes)
Whenever any feature, bug fix, or user directive is requested:
- **Zero Surface-Only Fixes & No Paper-Only Audits:** NEVER apply a shallow UI or schema-only patch when data travels through multiple layers. Auditing code files on paper without verifying the physical SQLite database and live execution is strictly prohibited.
- **Mandatory End-to-End Pipeline Tracing:** Systematically trace and inspect every single layer in one pass:
  1. **Input / Ingestion Layer:** (CSV/Excel parsers, regex extractors, date/number strict parsers)
  2. **Normalization & Dictionary Layer:** (Canonical dictionaries, synonym mappings, fallback retention)
  3. **Schema & Validation Layer:** (Zod shapes, preprocessing, optional vs nullable type coercions)
  4. **Executor & Migration Lane Logic:** (Duplicate cross-matching, auto-numbering source persistence, client relationship resolution)
  5. **Database & Mapping Layer:** (Physical SQLite disk schema verification via `PRAGMA table_info`, Drizzle schema, queries, raw SQL `CREATE TABLE` and additive `ALTER TABLE` in `client.js`, `mapRow` camelCase/snake_case aliases)
  6. **State Management Layer:** (Zustand store actions, selectors, KPI formulas, cache invalidation)
  7. **UI Presentation & Interaction Layer:** (Table shells, status badges, filters, dropdown scroll safety, sort comparators, modals)
- **First-Pass Completeness & Pre-Delivery Live Test:** All root causes across the entire pipeline must be audited, identified, and resolved together in a single execution. Before presenting work as complete, verify a live data write against the physical database to eliminate back-and-forth cycles and prevent user disruption.
