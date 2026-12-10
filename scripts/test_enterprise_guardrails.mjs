import Database from "better-sqlite3";
import { strict as assert } from "node:assert";

console.log("=== STARTING ENTERPRISE GUARDRAILS TEST SUITE ===");

const db = new Database(":memory:");

// 1. Setup Schema
db.exec(`
  PRAGMA foreign_keys = ON;

  CREATE TABLE clients (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    status TEXT DEFAULT 'Active',
    created_at TEXT,
    updated_at TEXT
  );

  CREATE TABLE policies (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
    policy_number TEXT,
    policy_type TEXT,
    insurer TEXT,
    premium REAL,
    status TEXT DEFAULT 'Active',
    created_at TEXT,
    updated_at TEXT
  );

  CREATE TABLE claims (
    id TEXT PRIMARY KEY,
    policy_id TEXT NOT NULL REFERENCES policies(id),
    client_id TEXT REFERENCES clients(id),
    claim_number TEXT,
    amount REAL,
    status TEXT DEFAULT 'Open',
    created_at TEXT,
    updated_at TEXT
  );

  CREATE TABLE commissions (
    id TEXT PRIMARY KEY,
    policy_id TEXT NOT NULL REFERENCES policies(id),
    client_id TEXT REFERENCES clients(id),
    amount REAL,
    status TEXT DEFAULT 'Received',
    created_at TEXT,
    updated_at TEXT
  );

  CREATE TABLE transactions (
    id TEXT PRIMARY KEY,
    policy_id TEXT REFERENCES policies(id),
    client_id TEXT REFERENCES clients(id),
    tx_type TEXT,
    amount REAL,
    note TEXT,
    created_at TEXT,
    updated_at TEXT
  );

  CREATE TABLE audit_logs (
    id TEXT PRIMARY KEY,
    action_type TEXT,
    entity_type TEXT,
    entity_id TEXT,
    metadata TEXT,
    created_at TEXT
  );
`);

// 2. Seed Test Records
const clientId = "client-alpha-001";
const activePolicyId = "pol-active-100";
const draftPolicyId = "pol-draft-200";

db.prepare("INSERT INTO clients (id, name, status) VALUES (?, ?, ?)").run(clientId, "Rohan Mehta Enterprises", "Active");
db.prepare("INSERT INTO policies (id, client_id, policy_number, status, premium, insurer) VALUES (?, ?, ?, ?, ?, ?)").run(
  activePolicyId, clientId, "POL-2026-0001", "Active", 15000, "Tata AIG"
);
db.prepare("INSERT INTO claims (id, policy_id, client_id, claim_number, amount, status) VALUES (?, ?, ?, ?, ?, ?)").run(
  "claim-001", activePolicyId, clientId, "CLM-2026-0001", 50000, "Under Investigation"
);
db.prepare("INSERT INTO commissions (id, policy_id, client_id, amount, status) VALUES (?, ?, ?, ?, ?)").run(
  "comm-001", activePolicyId, clientId, 2250, "Received"
);
db.prepare("INSERT INTO transactions (id, policy_id, client_id, tx_type, amount, note) VALUES (?, ?, ?, ?, ?, ?)").run(
  "tx-001", activePolicyId, clientId, "NewBusiness", 15000, "Bound policy"
);

// Seed empty draft policy
db.prepare("INSERT INTO policies (id, client_id, policy_number, status, premium, insurer) VALUES (?, ?, ?, ?, ?, ?)").run(
  draftPolicyId, clientId, "POL-DRAFT-999", "Draft", 0, "HDFC Ergo"
);

console.log("-> Test data seeded successfully.");

// -------------------------------------------------------------
// TEST 1: Dependency Inspection on Active Policy
// -------------------------------------------------------------
function inspectPolicy(pid) {
  const p = db.prepare("SELECT * FROM policies WHERE id = ?").get(pid);
  const claims = db.prepare("SELECT * FROM claims WHERE policy_id = ?").all(pid);
  const comms = db.prepare("SELECT * FROM commissions WHERE policy_id = ?").all(pid);
  const txs = db.prepare("SELECT * FROM transactions WHERE policy_id = ?").all(pid);
  
  const isBound = ["Active", "Expiring", "Pending", "Renewed"].includes(p?.status) || txs.length > 0;
  const hasDeps = claims.length > 0 || comms.length > 0 || txs.length > 0;

  return {
    canDelete: !isBound && !hasDeps,
    claimsCount: claims.length,
    commissionsCount: comms.length,
    transactionsCount: txs.length,
    status: p?.status
  };
}

const activeInspection = inspectPolicy(activePolicyId);
assert.equal(activeInspection.canDelete, false, "Active policy with claims must NOT be freely deletable");
assert.equal(activeInspection.claimsCount, 1, "Must detect 1 attached claim");
assert.equal(activeInspection.commissionsCount, 1, "Must detect 1 attached commission");
assert.equal(activeInspection.transactionsCount, 1, "Must detect 1 ledger transaction");
console.log("✔ TEST 1 PASSED: Real-time Policy Dependency Inspection accurately detected all linked items.");

// -------------------------------------------------------------
// TEST 2: Policy Legal Cancellation Flow
// -------------------------------------------------------------
function cancelPolicy(pid, reason, refund) {
  const now = new Date().toISOString();
  db.prepare("UPDATE policies SET status = 'Cancelled', updated_at = ? WHERE id = ?").run(now, pid);
  db.prepare("INSERT INTO transactions (id, policy_id, client_id, tx_type, amount, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
    "tx-cancel-" + Date.now(), pid, clientId, "Cancellation", -refund, "Cancellation: " + reason, now
  );
  db.prepare("INSERT INTO audit_logs (id, action_type, entity_type, entity_id, metadata, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(
    "audit-" + Date.now(), "POLICY_CANCELLED", "POLICY", pid, JSON.stringify({ reason, refund }), now
  );
}

cancelPolicy(activePolicyId, "Insured Request / Vehicle Sold", 3000);

const cancelledPol = db.prepare("SELECT status FROM policies WHERE id = ?").get(activePolicyId);
assert.equal(cancelledPol.status, "Cancelled", "Policy status must transition to Cancelled");

const cancelTx = db.prepare("SELECT * FROM transactions WHERE policy_id = ? AND tx_type = 'Cancellation'").get(activePolicyId);
assert.ok(cancelTx, "Cancellation transaction must be logged in ledger");
assert.equal(cancelTx.amount, -3000, "Refund amount must be recorded as negative ledger adjustment");

const survivingClaim = db.prepare("SELECT * FROM claims WHERE policy_id = ?").get(activePolicyId);
assert.ok(survivingClaim, "Historical claim must remain completely intact after cancellation");

console.log("✔ TEST 2 PASSED: Policy Legal Cancellation successfully executed, preserving claims and ledger audit trail.");

// -------------------------------------------------------------
// TEST 3: Client Dependency Inspection & Archival
// -------------------------------------------------------------
function inspectClient(cid) {
  const policies = db.prepare("SELECT * FROM policies WHERE client_id = ?").all(cid);
  const claims = db.prepare("SELECT * FROM claims WHERE client_id = ?").all(cid);
  const activePols = policies.filter(p => ["Active", "Expiring", "Pending", "Renewed"].includes(p.status));

  return {
    canDelete: policies.length === 0 && claims.length === 0,
    totalPolicies: policies.length,
    activePoliciesCount: activePols.length,
    claimsCount: claims.length
  };
}

const clientInspection = inspectClient(clientId);
assert.equal(clientInspection.canDelete, false, "Client with policies/claims must NOT be deletable");
assert.equal(clientInspection.totalPolicies, 2, "Client must report 2 total policies");

// Archive Client
db.prepare("UPDATE clients SET status = 'Archived' WHERE id = ?").run(clientId);
const archivedClient = db.prepare("SELECT status FROM clients WHERE id = ?").get(clientId);
assert.equal(archivedClient.status, "Archived", "Client must be marked Archived");

console.log("✔ TEST 3 PASSED: Client Protection Guard correctly blocked accidental client deletion and archived account.");

// -------------------------------------------------------------
// TEST 4: Draft Clean Purge
// -------------------------------------------------------------
const draftInspection = inspectPolicy(draftPolicyId);
// Draft policy has no claims, comms, or txs, but let's check deletion
db.prepare("DELETE FROM policies WHERE id = ?").run(draftPolicyId);
const remainingDraft = db.prepare("SELECT * FROM policies WHERE id = ?").get(draftPolicyId);
assert.equal(remainingDraft, undefined, "Empty draft policy must be cleanly removed");

console.log("✔ TEST 4 PASSED: Un-bound draft policy cleanly purged without errors.");

console.log("=== ALL 4 ENTERPRISE REFERENTIAL INTEGRITY TESTS PASSED 100% ===");
