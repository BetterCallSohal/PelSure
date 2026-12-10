const Database = require("better-sqlite3");
const path = require("path");

const appData = process.env.APPDATA || "C:\\Users\\FREEP\\AppData\\Roaming";
const dbPath = path.join(appData, "com.peltell.pelsure", "pelsure.db");
const db = new Database(dbPath);

console.log("=== PRAGMA table_info(leads) ===");
const leadCols = db.pragma("table_info(leads)");
console.log(leadCols.map(c => `${c.cid}: ${c.name} (${c.type})`).join("\n"));

console.log("\n=== TESTING LIVE INSERT TO PHYSICAL LEADS TABLE ===");
const testLeadId = "test-live-lead-" + Date.now();
const testPayload = {
  id: testLeadId,
  lead_number: "LD-TST-" + Math.floor(1000 + Math.random() * 9000),
  name: "Tan Sri Dato Alex Wong",
  email: "alex.wong@example.com",
  phone: "+60123456789",
  company_name: null,
  line_of_business: "Health",
  risk_summary: "Family Healthcare Card (4 Pax) • SI: RM 1,000,000",
  estimated_premium: 4800,
  preferred_insurer: "Allianz",
  raw_message: "Inquiry for family health coverage",
  source: "New Lead Intake",
  status: "New",
  priority: "High",
  lost_reason: null,
  matched_client_id: null,
  converted_quote_id: null,
  converted_policy_id: null,
  follow_up_date: null,
  tags: null,
  notes: "Family floater intake with cashless GL & outpatient cover",
  data: JSON.stringify({
    name: "Tan Sri Dato Alex Wong",
    email: "alex.wong@example.com",
    phone: "+60123456789",
    icNumber: "850714-14-5567",
    lineOfBusiness: "Health",
    healthPlanType: "Family Floater",
    headcount: "4",
    medicalLimit: "1000000",
    planTier: "No Capping (Single Bedded Private Room)",
    inpatientHospital: true,
    outpatientCover: true,
    cashlessGl: true,
    dentalOpticalCover: true,
    maternityCover: false,
    criticalIllnessHealth: true,
    region: "MY",
    currency: "RM"
  }),
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString()
};

const insertStmt = db.prepare(`
  INSERT INTO leads (
    id, lead_number, name, email, phone, company_name, line_of_business,
    risk_summary, estimated_premium, preferred_insurer, raw_message,
    source, status, priority, lost_reason, matched_client_id,
    converted_quote_id, converted_policy_id, follow_up_date, tags,
    notes, data, created_at, updated_at
  ) VALUES (
    @id, @lead_number, @name, @email, @phone, @company_name, @line_of_business,
    @risk_summary, @estimated_premium, @preferred_insurer, @raw_message,
    @source, @status, @priority, @lost_reason, @matched_client_id,
    @converted_quote_id, @converted_policy_id, @follow_up_date, @tags,
    @notes, @data, @created_at, @updated_at
  )
`);

insertStmt.run(testPayload);
console.log("Successfully wrote test lead to physical disk SQLite db!");

const fetched = db.prepare("SELECT * FROM leads WHERE id = ?").get(testLeadId);
console.log("Verified physical read back:");
console.log("- ID:", fetched.id);
console.log("- Name:", fetched.name);
console.log("- LOB:", fetched.line_of_business);
console.log("- Status:", fetched.status);
const dataObj = JSON.parse(fetched.data);
console.log("- Data healthPlanType:", dataObj.healthPlanType);
console.log("- Data medicalLimit:", dataObj.medicalLimit);
console.log("- Data cashlessGl:", dataObj.cashlessGl);
console.log("- Data dentalOpticalCover:", dataObj.dentalOpticalCover);

// Cleanup
db.prepare("DELETE FROM leads WHERE id = ?").run(testLeadId);
console.log("Test lead cleaned up successfully.");

console.log("\n=== TESTING LIVE INSERT TO PHYSICAL QUOTE_DRAFTS TABLE ===");
const testDraftId = "test-draft-" + Date.now();
const testDraftPayload = {
  id: testDraftId,
  client_id: "test-client-1",
  client_name: fetched.name,
  policy_type: "Medical / Health",
  quote_ref: "QUO-MY-2026-9999",
  status: "Draft",
  data: JSON.stringify({
    setup: {
      policyType: "Medical / Health",
      refNum: "QUO-MY-2026-9999"
    },
    medical: dataObj
  }),
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString()
};

db.prepare(`
  INSERT INTO quote_drafts (
    id, client_id, client_name, policy_type, quote_ref, status, data, created_at, updated_at
  ) VALUES (
    @id, @client_id, @client_name, @policy_type, @quote_ref, @status, @data, @created_at, @updated_at
  )
`).run(testDraftPayload);
console.log("Successfully wrote test quote draft to physical disk SQLite db!");

const fetchedDraft = db.prepare("SELECT * FROM quote_drafts WHERE id = ?").get(testDraftId);
console.log("Verified physical draft read back:");
console.log("- Draft ID:", fetchedDraft.id);
console.log("- Policy Type:", fetchedDraft.policy_type);
console.log("- Quote Ref:", fetchedDraft.quote_ref);
const draftDataObj = JSON.parse(fetchedDraft.data);
console.log("- Draft Data Medical Plan:", draftDataObj.medical?.healthPlanType);

// Cleanup
db.prepare("DELETE FROM quote_drafts WHERE id = ?").run(testDraftId);
console.log("Test draft cleaned up successfully.");

console.log("\n[SUCCESS] Physical SQLite Disk Parity and Live Writes 100% Verified!");
db.close();
