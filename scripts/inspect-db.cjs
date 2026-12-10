const Database = require("better-sqlite3");
const path = require("path");

const appData = process.env.APPDATA || "C:\\Users\\FREEP\\AppData\\Roaming";
const dbPath = path.join(appData, "com.peltell.pelsure", "pelsure.db");
const db = new Database(dbPath);

console.log("=== CLIENTS ===");
const clients = db.prepare(`
  SELECT id, name, business_name, registered_name, registration_number, id_number, business_type, industry, annual_turnover, num_employees, created_at 
  FROM clients 
  ORDER BY created_at DESC 
  LIMIT 5
`).all();
console.log(JSON.stringify(clients, null, 2));

console.log("\n=== PRAGMA table_info(leads) ===");
const leadCols = db.pragma("table_info(leads)");
console.log(leadCols.map(c => `${c.cid}: ${c.name} (${c.type})`).join("\n"));

console.log("\n=== PRAGMA table_info(clients) ===");
const clientCols = db.pragma("table_info(clients)");
console.log(clientCols.map(c => `${c.cid}: ${c.name} (${c.type})`).join("\n"));

console.log("\n=== PRAGMA table_info(quote_drafts) ===");
const draftCols = db.pragma("table_info(quote_drafts)");
console.log(draftCols.map(c => `${c.cid}: ${c.name} (${c.type})`).join("\n"));

console.log("\n=== SAMPLE LEADS ===");
const leads = db.prepare(`SELECT * FROM leads ORDER BY created_at DESC LIMIT 3`).all();
console.log(JSON.stringify(leads, null, 2));
