const Database = require('better-sqlite3');
const path = require('path');
const os = require('os');

const dbPath = path.join(os.homedir(), 'AppData', 'Roaming', 'com.peltell.pelsure', 'pelsure.db');
console.log('Connecting to database:', dbPath);

const db = new Database(dbPath);

// 1. Check clients with missing clientNumber or numeric names
const badClients = db.prepare(`
  SELECT id, name, client_number, source_record_id, data 
  FROM clients 
  WHERE client_number IS NULL OR client_number = '' OR name GLOB '[0-9]*'
`).all();

console.log('Found clients needing repair:', badClients.length);

if (badClients.length === 0) {
  console.log('No clients need repair!');
  process.exit(0);
}

// Get the highest client_number sequence currently existing
const allNums = db.prepare(`SELECT client_number FROM clients WHERE client_number IS NOT NULL AND client_number != ''`).all();
let maxSeq = 0;
for (const row of allNums) {
  const match = String(row.client_number).match(/(\d+)$/);
  if (match) {
    const n = parseInt(match[1], 10);
    if (!isNaN(n) && n > maxSeq) maxSeq = n;
  }
}
console.log('Current max client sequence:', maxSeq);

const year = new Date().getFullYear();
const prefix = `CLI-SG-${year}-`;

const updateClientStmt = db.prepare(`
  UPDATE clients 
  SET name = ?, client_number = ?, client_type = ?, updated_at = ? 
  WHERE id = ?
`);

const updatePolicyClientNameStmt = db.prepare(`
  UPDATE policies 
  SET client_name = ?, updated_at = ? 
  WHERE client_id = ?
`);

const getPolicyForClient = db.prepare(`
  SELECT client_name, data 
  FROM policies 
  WHERE client_id = ? AND data IS NOT NULL 
  LIMIT 1
`);

let repairedCount = 0;
let namesFixed = 0;
let numbersAssigned = 0;

const tx = db.transaction(() => {
  for (const client of badClients) {
    let currentName = client.name || '';
    let isNumericName = /^\d+$/.test(currentName.trim());
    let newName = currentName;

    // Try to find the real company name from the policy raw data
    if (isNumericName || !newName) {
      const pol = getPolicyForClient.get(client.id);
      if (pol && pol.data) {
        try {
          const parsed = JSON.parse(pol.data);
          const raw = parsed._rawExtra || {};
          const candidate = raw['insured_name/billing entity'] || 
                            raw['insured_name'] || 
                            raw['Policy Holder'] || 
                            raw['Client Name'] || 
                            raw['policy holder name'];
          if (candidate && String(candidate).trim() && !/^\d+$/.test(String(candidate).trim())) {
            newName = String(candidate).trim();
            namesFixed++;
          }
        } catch (_) {}
      }
    }

    // Assign client_number if missing
    let clientNum = client.client_number;
    if (!clientNum || clientNum === '-') {
      maxSeq++;
      clientNum = `${prefix}${String(maxSeq).padStart(5, '0')}`;
      numbersAssigned++;
    }

    const isCommercial = /sdn\s*bhd|pte\s*ltd|llc|inc|corp|ltd|enterprise|services|solutions|technologies|engineering|trading|logistics|holdings|group|bhd/i.test(newName);
    const clientType = isCommercial ? 'Commercial' : 'Personal';
    const now = new Date().toISOString();

    updateClientStmt.run(newName, clientNum, clientType, now, client.id);

    if (newName !== currentName) {
      updatePolicyClientNameStmt.run(newName, now, client.id);
    }

    repairedCount++;
  }
});

tx();

console.log(`Successfully repaired ${repairedCount} clients!`);
console.log(`- Names restored from source documents: ${namesFixed}`);
console.log(`- Sequential client numbers assigned: ${numbersAssigned}`);
console.log(`- New max sequence: ${maxSeq}`);

db.close();
