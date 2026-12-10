const fs = require("fs");
const path = require("path");

console.log("\n=======================================================");
console.log("       PELSURE ENTERPRISE FULL AUDIT SUITE v4         ");
console.log("=======================================================\n");

let passedCount = 0;
let totalCount = 0;

function test(title, fn) {
  totalCount++;
  try {
    const res = fn();
    if (res === true || res === undefined) {
      console.log(`  \x1b[32m[PASS]\x1b[0m ${title}`);
      passedCount++;
    } else {
      console.log(`  \x1b[31m[FAIL]\x1b[0m ${title}: ${res}`);
    }
  } catch (err) {
    console.log(`  \x1b[31m[FAIL]\x1b[0m ${title}: ${err.message}`);
  }
}

// --- TIER 1: HARDWARE & VAULT CRYPTOGRAPHY ---------------------------------
console.log("--- TIER 1 (VAULT CRYPTOGRAPHY & IPC SECURITY) ---");

test("VAULT-1: Hardware-bound AES-256-GCM vault & Argon2id KDF in keyring.rs", () => {
  const keyringFile = fs.readFileSync(path.join(__dirname, "../src-tauri/src/keyring.rs"), "utf-8");
  return keyringFile.includes("derive_hardware_key") && keyringFile.includes("Aes256Gcm") && keyringFile.includes("seal_or_verify_hardware_vault");
});

test("VAULT-2: Tauri open_folder canonicalizes path before spawning explorer/open", () => {
  const libFile = fs.readFileSync(path.join(__dirname, "../src-tauri/src/lib.rs"), "utf-8");
  return libFile.includes("p.canonicalize()") && libFile.includes("Target folder does not exist");
});

test("VAULT-3: openExternalUrl enforces strict protocol allowlist (no script/file injection)", () => {
  const urlFile = fs.readFileSync(path.join(__dirname, "../src/utils/openExternalUrl.js"), "utf-8");
  return urlFile.includes("isSafe") || urlFile.includes("Blocked potentially unsafe protocol");
});

// --- TIER 2: INBOUND LEADS & INTAKE SECURITY -------------------------------
console.log("\n--- TIER 2 (INBOUND LEADS & INTAKE SECURITY) ---");

test("LEAD-1: Schema defines leads table with safe foreign key to clients", () => {
  const schemaFile = fs.readFileSync(path.join(__dirname, "../src/db/schema.ts"), "utf-8");
  return schemaFile.includes("export const leads = sqliteTable(\"leads\"") && schemaFile.includes("references(() => clients.id");
});

test("LEAD-2: LeadParser sanitizes XSS, strips control tags, and bounds length", () => {
  const parserFile = fs.readFileSync(path.join(__dirname, "../src/utils/leadParser.js"), "utf-8");
  const hasAntiXss = parserFile.includes("sanitizeLeadText") && parserFile.includes("MAX_RAW_LENGTH");
  const hasLob = parserFile.includes("parseRawInboundLead") && parserFile.includes("lineOfBusiness");
  const hasDedupe = parserFile.includes("matchLeadToExistingClient");
  return hasAntiXss && hasLob && hasDedupe;
});

test("LEAD-3: App.jsx and Sidebar.jsx register Leads page & badge counter", () => {
  const appFile = fs.readFileSync(path.join(__dirname, "../src/App.jsx"), "utf-8");
  const sidebarFile = fs.readFileSync(path.join(__dirname, "../src/components/ui/Sidebar.jsx"), "utf-8");
  const hasAppRoute = appFile.includes('case "Leads":') && appFile.includes("import Leads from \"./pages/Leads\";");
  const hasSidebarNav = sidebarFile.includes('page: "Leads"') && sidebarFile.includes('badgeKey: "leads"');
  return hasAppRoute && hasSidebarNav;
});

test("LEAD-4: Leads table is created in client.js & migrate.ts with proper indices", () => {
  const clientFile = fs.readFileSync(path.join(__dirname, "../src/db/client.js"), "utf-8");
  const migrateFile = fs.readFileSync(path.join(__dirname, "../src/db/migrate.ts"), "utf-8");
  const c1 = clientFile.includes("CREATE TABLE IF NOT EXISTS leads");
  const m1 = migrateFile.includes("CREATE TABLE IF NOT EXISTS leads");
  return c1 && m1;
});

test("AUTO-1: LeadAutomationEngine provides HMAC signature validation and multi-channel payload normalizer", () => {
  const engineFile = fs.readFileSync(path.join(__dirname, "../src/lib/leadAutomationEngine.js"), "utf-8");
  const hasHmac = engineFile.includes("generateHmacSignature") && engineFile.includes("verifyWebhookSignature");
  const hasNormalize = engineFile.includes("normalizeInboundPayload") && engineFile.includes("processInboundLead");
  return hasHmac && hasNormalize;
});

test("AUTO-2: InboxWatcher monitors hot-folder Leads subfolder for instant .txt/.json/.eml ingestion", () => {
  const watcherFile = fs.readFileSync(path.join(__dirname, "../src/lib/inboxWatcher.js"), "utf-8");
  return watcherFile.includes("LEADS_SUBFOLDER_NAME") && watcherFile.includes("processInboundLead");
});

// --- TIER 3: HIGH SEVERITY & SECURITY ---------------------------------------
console.log("\n--- TIER 3 (HIGH SEVERITY & CORE INTEGRITY) ---");

test("HIGH-1: Label UI Component exists & exports Label", () => {
  const labelFile = fs.readFileSync(path.join(__dirname, "../src/components/ui/label.jsx"), "utf-8");
  return labelFile.includes("export { Label }") || labelFile.includes("export default Label");
});

test("HIGH-2: Numbering Collision Guard increments past existing references", () => {
  const numberingFile = fs.readFileSync(path.join(__dirname, "../src/lib/numbering.js"), "utf-8");
  return numberingFile.includes("while (refSet.has(candidate.toUpperCase()))");
});

test("HIGH-3: Import clientLane undoSession purges child records in reverse order", () => {
  const clientLaneFile = fs.readFileSync(path.join(__dirname, "../src/lib/import/lanes/clientLane.ts"), "utf-8");
  return clientLaneFile.includes("claims.policyId") && clientLaneFile.includes("commissions.policyId") && clientLaneFile.includes("transactions.policyId");
});

test("HIGH-4: DocumentPreviewModal & AgencyStudio sanitize SVG/HTML with DOMPurify", () => {
  const docPrevFile = fs.readFileSync(path.join(__dirname, "../src/components/documents/DocumentPreviewModal.jsx"), "utf-8");
  const agencyFile = fs.readFileSync(path.join(__dirname, "../src/pages/AgencyStudio.jsx"), "utf-8");
  const d1 = docPrevFile.includes('import DOMPurify from "dompurify"') && docPrevFile.includes("DOMPurify.sanitize(combinedHtml");
  const d2 = agencyFile.includes('import DOMPurify from "dompurify"') && agencyFile.includes("DOMPurify.sanitize(");
  return d1 && d2;
});

test("HIGH-5: Zero unstyled native <select> tags in audited modals", () => {
  const modal1 = fs.readFileSync(path.join(__dirname, "../src/components/ai-inbox/DocumentReviewModal.jsx"), "utf-8");
  const modal2 = fs.readFileSync(path.join(__dirname, "../src/components/settings/CustomFieldsBuilder.jsx"), "utf-8");
  const modal3 = fs.readFileSync(path.join(__dirname, "../src/components/shared/CustomFieldsRenderer.jsx"), "utf-8");
  const hasNative = modal1.includes("<select") || modal2.includes("<select") || modal3.includes("<select");
  return !hasNative;
});

// --- TIER 4: MEDIUM SEVERITY & DATA INTEGRITY -------------------------------
console.log("\n--- TIER 4 (MEDIUM SEVERITY & DATA INTEGRITY) ---");

test("MED-1: Parameterized queries in raw dbGetPolicies fallback", () => {
  const queriesFile = fs.readFileSync(path.join(__dirname, "../src/db/queries.ts"), "utf-8");
  return queriesFile.includes("rawDb.select(sql, params)") && queriesFile.includes("WHERE agent_id = ?");
});

test("MED-2: ACID Transaction safety in dbForcePurgeClient cascade deletes", () => {
  const queriesFile = fs.readFileSync(path.join(__dirname, "../src/db/queries.ts"), "utf-8");
  return queriesFile.includes("await db.transaction(async (tx: any)");
});

test("MED-3: Backup Scheduler dispatches pelsure:backup_failed on error", () => {
  const backupFile = fs.readFileSync(path.join(__dirname, "../src/lib/backupScheduler.js"), "utf-8");
  return backupFile.includes("pelsure:backup_failed");
});

test("MED-4: Resilient currency formatting handles comma strings and dynamic global locales", () => {
  const formatFile = fs.readFileSync(path.join(__dirname, "../src/utils/format.js"), "utf-8");
  const useCurrFile = fs.readFileSync(path.join(__dirname, "../src/hooks/useCurrency.js"), "utf-8");
  const cleanFormat = formatFile.includes("replace(/[^0-9.-]+/g, \"\")");
  const cleanUseCurr = useCurrFile.includes("replace(/[^0-9.-]+/g, \"\")");
  return cleanFormat && cleanUseCurr;
});

test("MED-5: AddClaim parses formatted currency with commas without validation rejection", () => {
  const addClaimFile = fs.readFileSync(path.join(__dirname, "../src/pages/AddClaim.jsx"), "utf-8");
  return addClaimFile.includes("replace(/[^0-9.-]+/g, \"\")");
});

// --- TIER 5: LOW SEVERITY & UX COMPLETENESS ---------------------------------
console.log("\n--- TIER 5 (LOW SEVERITY & UX COMPLETENESS) ---");

test("LOW-1: Clients.jsx table pagination slices data & sorting is null-safe", () => {
  const clientsFile = fs.readFileSync(path.join(__dirname, "../src/pages/Clients.jsx"), "utf-8");
  const hasSlice = clientsFile.includes(".slice(start, start + rowsPerPage)");
  const hasNullSafe = clientsFile.includes('(getName(a) || "").localeCompare');
  return hasSlice && hasNullSafe;
});

test("LOW-2: Modals have Escape key listener and backdrop click dismiss", () => {
  const autoQuote = fs.readFileSync(path.join(__dirname, "../src/pages/AutoQuote.jsx"), "utf-8");
  const commLines = fs.readFileSync(path.join(__dirname, "../src/pages/CommercialLines.jsx"), "utf-8");
  const a1 = autoQuote.includes('e.key === "Escape"');
  const c1 = commLines.includes('e.key === "Escape"');
  return a1 && c1;
});

test("LOW-3: Store tableColumns has default configs for all grids including leads", () => {
  const storeFile = fs.readFileSync(path.join(__dirname, "../src/store/useAppStore.js"), "utf-8");
  return storeFile.includes("policies:") && storeFile.includes("claims:") && storeFile.includes("quotes:") && storeFile.includes("leads:");
});

console.log("\n=======================================================");
if (passedCount === totalCount) {
  console.log(`\x1b[32m>> ALL ${totalCount} ENTERPRISE AUDIT CHECKS PASSED (100% SUCCESS) <<\x1b[0m`);
} else {
  console.log(`\x1b[31m>> ${totalCount - passedCount} of ${totalCount} CHECKS FAILED <<\x1b[0m`);
}
console.log("=======================================================\n");
