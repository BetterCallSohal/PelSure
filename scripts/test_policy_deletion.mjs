import Database from "better-sqlite3";
import { v4 as uuidv4 } from "uuid";

console.log("--- STARTING DEEP SQLITE POLICY DELETION WITH NOT NULL CONSTRAINTS ---");

const db = new Database(":memory:");

// Exact schema from client.js
db.exec(`
  PRAGMA foreign_keys = ON;

  CREATE TABLE clients (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    client_number TEXT,
    status TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE policies (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL REFERENCES clients(id),
    policy_number TEXT NOT NULL,
    policy_type TEXT,
    insurer_name TEXT,
    plan_name TEXT,
    premium REAL,
    status TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE claims (
    id TEXT PRIMARY KEY,
    policy_id TEXT NOT NULL REFERENCES policies(id) ON DELETE CASCADE,
    client_id TEXT NOT NULL REFERENCES clients(id),
    claim_number TEXT,
    status TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE commissions (
    id TEXT PRIMARY KEY,
    policy_id TEXT NOT NULL REFERENCES policies(id) ON DELETE CASCADE,
    client_id TEXT NOT NULL REFERENCES clients(id),
    amount REAL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE transactions (
    id TEXT PRIMARY KEY,
    policy_id TEXT REFERENCES policies(id) ON DELETE SET NULL,
    client_id TEXT REFERENCES clients(id),
    type TEXT,
    amount REAL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE VIRTUAL TABLE policies_fts USING fts5(
    id UNINDEXED,
    policy_number,
    policy_type,
    insurer_name,
    plan_name,
    client_name
  );

  CREATE TRIGGER policies_ai AFTER INSERT ON policies BEGIN
    INSERT INTO policies_fts(rowid, id, policy_number, policy_type, insurer_name, plan_name, client_name)
    VALUES (new.rowid, new.id, new.policy_number, new.policy_type, new.insurer_name, new.plan_name, (SELECT name FROM clients WHERE id = new.client_id));
  END;

  CREATE TRIGGER policies_ad AFTER DELETE ON policies BEGIN
    DELETE FROM policies_fts WHERE rowid = old.rowid;
  END;
`);

// Insert Client, Policy, Commission, Claim, Transaction
const clientId = uuidv4();
const policyId = uuidv4();
const claimId = uuidv4();
const commId = uuidv4();
const txId = uuidv4();
const now = new Date().toISOString();

db.prepare("INSERT INTO clients VALUES (?, 'Contoso Pte Ltd', 'contoso@example.com', '+65 9123 4567', 'CLI-MY-2026-0002', 'Active', ?, ?)").run(clientId, now, now);
db.prepare("INSERT INTO policies VALUES (?, ?, 'POL-IN-2026-0002', 'Fire', 'AIA Singapore', 'Commercial Fire', 8200, 'Active', ?, ?)").run(policyId, clientId, now, now);
db.prepare("INSERT INTO claims VALUES (?, ?, ?, 'CLM-0001', 'Pending', ?, ?)").run(claimId, policyId, clientId, now, now);
db.prepare("INSERT INTO commissions VALUES (?, ?, ?, 820, ?, ?)").run(commId, policyId, clientId, now, now);
db.prepare("INSERT INTO transactions VALUES (?, ?, ?, 'Policy Premium', 8200, ?, ?)").run(txId, policyId, clientId, now, now);

console.log("[PASS] Seeded Contoso Pte Ltd policy with NOT NULL commission and claim.");

// Deletion procedure that handles NOT NULL child tables by deleting child records first
function safeDeletePolicy(id) {
  const run = db.transaction(() => {
    // 1. Delete NOT NULL children (claims & commissions)
    db.prepare("DELETE FROM claims WHERE policy_id = ?").run(id);
    db.prepare("DELETE FROM commissions WHERE policy_id = ?").run(id);

    // 2. Unbind nullable children (transactions)
    db.prepare("UPDATE transactions SET policy_id = NULL WHERE policy_id = ?").run(id);

    // 3. Delete parent policy
    return db.prepare("DELETE FROM policies WHERE id = ?").run(id);
  });

  return run();
}

safeDeletePolicy(policyId);

const remainingPolicies = db.prepare("SELECT * FROM policies WHERE id = ?").all(policyId);
const remainingCommissions = db.prepare("SELECT * FROM commissions WHERE policy_id = ?").all(policyId);
const remainingClaims = db.prepare("SELECT * FROM claims WHERE policy_id = ?").all(policyId);
const updatedTx = db.prepare("SELECT * FROM transactions WHERE id = ?").all(txId);
const remainingFts = db.prepare("SELECT * FROM policies_fts WHERE rowid = 1").all();

console.log("[RESULT] Remaining Policies:", remainingPolicies.length, "(Expected: 0)");
console.log("[RESULT] Remaining Commissions:", remainingCommissions.length, "(Expected: 0)");
console.log("[RESULT] Remaining Claims:", remainingClaims.length, "(Expected: 0)");
console.log("[RESULT] Transaction unlinked policy_id:", updatedTx[0]?.policy_id, "(Expected: null)");
console.log("[RESULT] Remaining FTS:", remainingFts.length, "(Expected: 0)");

if (remainingPolicies.length === 0 && remainingCommissions.length === 0 && remainingClaims.length === 0 && updatedTx[0]?.policy_id === null && remainingFts.length === 0) {
  console.log("=== SUCCESS: Contoso Pte Ltd policy and all attached records deleted cleanly! ===");
} else {
  console.error("=== FAILED ===");
  process.exit(1);
}
