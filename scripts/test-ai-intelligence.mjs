import fs from "fs";
import path from "path";

// Test suite for AI Intelligence improvements
console.log("\n=======================================================");
console.log("    PELSURE AI INTELLIGENCE & PLUGIN AUDIT SUITE v4.2   ");
console.log("=======================================================\n");

let passed = 0;
let total = 0;

function assert(name, condition, details = "") {
  total++;
  if (condition) {
    console.log(`  \x1b[32m[PASS]\x1b[0m ${name}`);
    passed++;
  } else {
    console.log(`  \x1b[31m[FAIL]\x1b[0m ${name} ${details ? "- " + details : ""}`);
  }
}

// 1. Check .bplugin files in pelsure-site/plugins/
const pluginsDir = path.join(process.cwd(), "pelsure-site", "plugins");
const liteFile = path.join(pluginsDir, "pelsure-ai-lite-4gb.bplugin");
const stdFile = path.join(pluginsDir, "pelsure-ai-standard-8gb.bplugin");
const proFile = path.join(pluginsDir, "pelsure-ai-pro-vision.bplugin");

assert("BPLUGIN-1: pelsure-ai-lite-4gb.bplugin exists and is >350 KB", fs.existsSync(liteFile) && fs.statSync(liteFile).size > 350 * 1024, `Size: ${fs.existsSync(liteFile) ? Math.round(fs.statSync(liteFile).size/1024) + " KB" : "missing"}`);
assert("BPLUGIN-2: pelsure-ai-standard-8gb.bplugin exists and is >1.7 MB", fs.existsSync(stdFile) && fs.statSync(stdFile).size > 1700 * 1024, `Size: ${fs.existsSync(stdFile) ? Math.round(fs.statSync(stdFile).size/1024) + " KB" : "missing"}`);
assert("BPLUGIN-3: pelsure-ai-pro-vision.bplugin exists and is >1.7 MB", fs.existsSync(proFile) && fs.statSync(proFile).size > 1700 * 1024, `Size: ${fs.existsSync(proFile) ? Math.round(fs.statSync(proFile).size/1024) + " KB" : "missing"}`);

// 2. Cryptographic Header Integrity
const liteContent = fs.readFileSync(liteFile, "utf8");
const stdContent = fs.readFileSync(stdFile, "utf8");
const proContent = fs.readFileSync(proFile, "utf8");

assert("CRYPTO-1: Lite bplugin starts with PELSURE_RSA2048_AES256_V5 header", liteContent.startsWith("PELSURE_RSA2048_AES256_V5."));
assert("CRYPTO-2: Standard bplugin starts with PELSURE_RSA2048_AES256_V5 header", stdContent.startsWith("PELSURE_RSA2048_AES256_V5."));
assert("CRYPTO-3: Pro Vision bplugin starts with PELSURE_RSA2048_AES256_V5 header", proContent.startsWith("PELSURE_RSA2048_AES256_V5."));

// 3. Manifest & Version Consistency
const manifestPath = path.join(pluginsDir, "manifest.json");
const versionPath = path.join(pluginsDir, "version.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const version = JSON.parse(fs.readFileSync(versionPath, "utf8"));

assert("MANIFEST-1: Manifest version is 4.3.0 for 4gb_lite", manifest.plugins["4gb_lite"]?.version === "4.3.0");
assert("MANIFEST-2: Manifest version is 4.3.0 for 8gb_hybrid", manifest.plugins["8gb_hybrid"]?.version === "4.3.0");
assert("MANIFEST-3: Manifest version is 4.3.0 for 16gb_pro", manifest.plugins["16gb_pro"]?.version === "4.3.0");
assert("VERSION-1: version.json matches manifest version 4.3.0 across all editions", 
  version.plugins["4gb_lite"]?.version === "4.3.0" &&
  version.plugins["8gb_hybrid"]?.version === "4.3.0" &&
  version.plugins["16gb_pro"]?.version === "4.3.0"
);

// 4. Test AI Data Retrieval Tools with mock Zustand storeState
async function runToolTests() {
  const {
    getDashboardSummary,
    getClientPageSummary,
    searchClientsTool,
    getPolicyPageSummary,
    searchPoliciesTool,
    getPolicyTransactionsTool,
    getRenewalPageSummary,
    searchRenewalsTool,
  } = await import("../src/packages/pelsure-ai-plugin/tools/dataRetrieval.js");

  const mockStoreState = {
    settings: {
      regionCode: "SG",
      countryCode: "SG",
      currencySymbol: "S$",
      currency: "SGD",
    },
    // Simulated in-memory 250 cache (like real Zustand store)
    clients: Array.from({ length: 250 }, (_, i) => ({
      id: `cli-${i + 1}`,
      clientNumber: `CLI-SG-2026-${String(i + 1).padStart(4, "0")}`,
      name: `Client ${i + 1}`,
      displayName: `Client ${i + 1}`,
      clientType: "Personal",
      status: i < 112 ? "Active" : "Active",
    })),
    policies: Array.from({ length: 250 }, (_, i) => ({
      id: `pol-${i + 1}`,
      policyNo: `POL-SG-2026-${String(i + 1).padStart(4, "0")}`,
      clientName: `Client ${i + 1}`,
      premium: 100,
      grossPremium: 100,
      status: i < 112 ? "Active" : "Lapsed",
      expiryDate: i < 112 ? "2027-01-01" : "2026-01-01",
    })),
    transactions: [], // Physical SQLite transactions table is 0
    clientKPIs: {
      total: 9937,
      personal: 9937,
      commercial: 0,
      active: 112,
      vip: 0,
    },
    policyKPIs: {
      total: 9937,
      active: 112,
      lapsed: 9825,
      expiring: 0,
      expired: 0,
      pending: 0,
      renewed: 0,
      cancelled: 0,
      totalPremium: 18538.16,
    },
  };

  // Test 1: getDashboardSummary
  const dash = await getDashboardSummary(mockStoreState);
  assert("AI-DASH-1: Dashboard totalClients is 9,937 (not 250)", dash.widgets.totalClients === 9937, `Got: ${dash.widgets.totalClients}`);
  assert("AI-DASH-2: Dashboard activePolicies is 112 (not 0)", dash.widgets.activePolicies === 112, `Got: ${dash.widgets.activePolicies}`);
  assert("AI-DASH-3: Dashboard lapsedPolicies is 9,825", dash.widgets.lapsedPolicies === 9825, `Got: ${dash.widgets.lapsedPolicies}`);
  assert("AI-DASH-4: Dashboard currency formats as S$ (not RM)", String(dash.widgets.premiumBook).includes("S$"), `Got: ${dash.widgets.premiumBook}`);

  // Test 2: getClientPageSummary & searchClientsTool
  const clientPage = await getClientPageSummary(mockStoreState);
  assert("AI-CLIENT-1: Client page totalCounts is 9,937", clientPage.totalCounts === 9937, `Got: ${clientPage.totalCounts}`);
  assert("AI-CLIENT-2: Personal count is 9,937, commercial is 0", clientPage.personalClientsCount === 9937 && clientPage.commercialClientsCount === 0);

  const clientSearch = await searchClientsTool(mockStoreState, { query: "GIVE ME TOTAL COUNT OF CLIENTS" });
  assert("AI-CLIENT-3: searchClientsTool returns 9,937 for total registered clients", clientSearch.totalRegisteredClients === 9937, `Got: ${clientSearch.totalRegisteredClients}`);
  assert("AI-CLIENT-4: searchClientsTool summary states 9,937 registered clients", clientSearch.summary.includes("9937 registered client(s)"), `Got: ${clientSearch.summary}`);

  // Test 3: getPolicyPageSummary & searchPoliciesTool
  const policyPage = await getPolicyPageSummary(mockStoreState);
  assert("AI-POL-1: Policy page totalCounts is 9,937", policyPage.totalCounts === 9937, `Got: ${policyPage.totalCounts}`);
  assert("AI-POL-2: Active policies count is 112, lapsed is 9,825", policyPage.activePoliciesCount === 112 && policyPage.inactiveOrExpiredPoliciesCount === 9825);
  assert("AI-POL-3: Policy premium is formatted with S$", String(policyPage.totalGrossWrittenPremium).includes("S$"), `Got: ${policyPage.totalGrossWrittenPremium}`);

  const policySearch = await searchPoliciesTool(mockStoreState, { query: "give me total count of all policies" });
  assert("AI-POL-4: searchPoliciesTool returns 9,937 total agency policies", policySearch.totalAgencyPoliciesCount === 9937, `Got: ${policySearch.totalAgencyPoliciesCount}`);
  assert("AI-POL-5: searchPoliciesTool directAnswer states 9,937 total policies & 112 active", policySearch.directAnswer.includes("9937 total registered policies") && policySearch.directAnswer.includes("112 Active in-force"), `Got: ${policySearch.directAnswer}`);

  // Test 4: getPolicyTransactionsTool (Policy Lifecycle)
  const lifecycle = await getPolicyTransactionsTool(mockStoreState, { query: "give me details of policy lifecycle" });
  assert("AI-LIFECYCLE-1: getPolicyTransactionsTool returns 250 synthesized records when physical table is 0", lifecycle.totalMatches === 250, `Got: ${lifecycle.totalMatches}`);
  assert("AI-LIFECYCLE-2: Lifecycle summary reports transaction records with S$ currency", lifecycle.summary.includes("Found 250 policy lifecycle") && lifecycle.summary.includes("S$"), `Got: ${lifecycle.summary}`);

  // Test 5: getRenewalPageSummary & searchRenewalsTool
  const renewals = await getRenewalPageSummary(mockStoreState);
  assert("AI-RENEW-1: Renewals radar tracks 9,937 total policies", renewals.totalRenewalsInRadar === 9937, `Got: ${renewals.totalRenewalsInRadar}`);
  assert("AI-RENEW-2: Overdue renewals count is reported (not 0)", renewals.overdueRenewalsCount > 0, `Got: ${renewals.overdueRenewalsCount}`);

  const renewalSearch = await searchRenewalsTool(mockStoreState, { query: "how many renewals we have ?" });
  assert("AI-RENEW-3: searchRenewalsTool directAnswer includes total radar and overdue policies", 
    renewalSearch.directAnswer.includes("9937 total policies in your Renewals Radar") && renewalSearch.directAnswer.includes("overdue policies"),
    `Got: ${renewalSearch.directAnswer}`
  );
}

runToolTests().then(() => {
  console.log("\n=======================================================");
  console.log(`  SUMMARY: ${passed} of ${total} tests passed (${Math.round((passed/total)*100)}%)`);
  console.log("=======================================================\n");
  if (passed === total) {
    process.exit(0);
  } else {
    process.exit(1);
  }
}).catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
