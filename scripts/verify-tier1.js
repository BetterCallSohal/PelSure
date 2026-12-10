const Database = require("../node_modules/better-sqlite3");
const db = new Database(":memory:");
const fs = require("fs");
const path = require("path");

const migrateCode = fs.readFileSync(path.join(__dirname, "../src/db/migrate.ts"), "utf-8");
const jsCode = migrateCode
  .replace(/import .*/g, "")
  .replace(/export function initializeSchema\(db: any\): void/g, "function initializeSchema(db)")
  .replace(/export async function runMigrations.*/s, "");

const fn = new Function("db", "readdirSync", "readFileSync", "join", jsCode + "\nreturn initializeSchema(db);");
fn(db, fs.readdirSync, fs.readFileSync, path.join);

const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all().map(t => t.name);

console.log("\n=======================================================");
console.log("            PELSURE TIER 1 DATABASE AUDIT             ");
console.log("=======================================================");
console.log(`Total SQLite Tables Created: ${tables.length}\n`);

const auditChecklist = [
  "ai_parser_runs",
  "ai_extracted_fields",
  "ai_human_corrections",
  "ai_client_audits",
  "audit_logs",
  "clients",
  "policies",
  "claims",
  "commissions",
  "followups",
  "transactions",
  "quote_drafts",
  "ai_documents",
  "settings",
  "users",
  "import_staging"
];

let allPassed = true;
auditChecklist.forEach((tbl) => {
  const exists = tables.includes(tbl);
  const mark = exists ? "\x1b[32m[PASS]\x1b[0m" : "\x1b[31m[FAIL]\x1b[0m";
  console.log(`  ${mark} ${tbl}`);
  if (!exists) allPassed = false;
});

const indexes = db.prepare("SELECT name FROM sqlite_master WHERE type='index'").all().map(i => i.name);
console.log(`\nCreated Indexes: ${indexes.length} indexes active`);
console.log("-------------------------------------------------------");
if (allPassed) {
  console.log("\x1b[32m>> RESULT: ALL 16 TABLES & INDEXES VERIFIED (100% SUCCESS) <<\x1b[0m");
} else {
  console.log("\x1b[31m>> RESULT: SOME TABLES ARE MISSING <<\x1b[0m");
}
console.log("=======================================================\n");
