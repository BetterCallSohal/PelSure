import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

// Define the path to the SQLite database
// This assumes the user places their pelsure.db in the root or provides it as an argument
const dbPath = process.argv[2] || path.join(process.cwd(), 'pelsure.db');

if (!fs.existsSync(dbPath)) {
    console.error(`Database not found at ${dbPath}. Please provide the correct path to pelsure.db as an argument.`);
    process.exit(1);
}

console.log(`Connecting to ${dbPath}...`);
const db = new Database(dbPath);

console.log("Starting normalization of JSON blobs (snake_case -> camelCase)...");

const tables = ['clients', 'policies'];

db.transaction(() => {
    for (const table of tables) {
        console.log(`Processing table: ${table}`);
        const rows = db.prepare(`SELECT id, data FROM ${table} WHERE data IS NOT NULL`).all();
        
        let updatedCount = 0;
        const updateStmt = db.prepare(`UPDATE ${table} SET data = ? WHERE id = ?`);

        for (const row of rows) {
            try {
                const dataObj = JSON.parse(row.data);
                let changed = false;

                // Simple recursive function to map snake_case to camelCase
                const toCamelCase = (str) => str.replace(/_([a-z])/g, (g) => g[1].toUpperCase());

                const normalizeObject = (obj) => {
                    if (obj === null || typeof obj !== 'object') return obj;
                    if (Array.isArray(obj)) return obj.map(normalizeObject);
                    
                    const newObj = {};
                    for (const [key, value] of Object.entries(obj)) {
                        const camelKey = toCamelCase(key);
                        if (camelKey !== key) {
                            changed = true;
                        }
                        // Always prioritize camelCase if both exist, otherwise take the mapped key
                        newObj[camelKey] = obj[camelKey] !== undefined ? normalizeObject(obj[camelKey]) : normalizeObject(value);
                    }
                    return newObj;
                };

                const normalizedData = normalizeObject(dataObj);

                if (changed) {
                    updateStmt.run(JSON.stringify(normalizedData), row.id);
                    updatedCount++;
                }
            } catch (e) {
                console.error(`Failed to parse data for ${table} row ${row.id}`, e);
            }
        }
        console.log(`Updated ${updatedCount} rows in ${table}.`);
    }

    console.log("JSON Blob normalization complete.");

    // Check for orphans
    console.log("\nChecking for orphaned records...");
    
    // Policies with missing clients
    const orphanPolicies = db.prepare(`SELECT id, client_id FROM policies WHERE client_id NOT IN (SELECT id FROM clients)`).all();
    console.log(`Found ${orphanPolicies.length} orphaned policies (missing clients).`);
    
    // Claims with missing policies
    const orphanClaims = db.prepare(`SELECT id, policy_id FROM claims WHERE policy_id NOT IN (SELECT id FROM policies)`).all();
    console.log(`Found ${orphanClaims.length} orphaned claims (missing policies).`);
    
    // Commissions with missing policies
    const orphanCommissions = db.prepare(`SELECT id, policy_id FROM commissions WHERE policy_id NOT IN (SELECT id FROM policies)`).all();
    console.log(`Found ${orphanCommissions.length} orphaned commissions (missing policies).`);

    // Transactions with missing policies
    const orphanTransactions = db.prepare(`SELECT id, policy_id FROM transactions WHERE policy_id NOT IN (SELECT id FROM policies) AND policy_id IS NOT NULL`).all();
    console.log(`Found ${orphanTransactions.length} orphaned transactions (missing policies).`);

    if (orphanPolicies.length > 0 || orphanClaims.length > 0 || orphanCommissions.length > 0 || orphanTransactions.length > 0) {
        console.log("\nWARNING: Orphaned records found. You must resolve these before enforcing strict SQLite foreign key constraints (PRAGMA foreign_keys = ON).");
        console.log("You can delete them by running queries like: DELETE FROM policies WHERE client_id NOT IN (SELECT id FROM clients);");
    } else {
        console.log("\nNo orphaned records found. The database is clean and ready for strict foreign keys.");
    }
})();

console.log("Migration script finished successfully.");
db.close();
