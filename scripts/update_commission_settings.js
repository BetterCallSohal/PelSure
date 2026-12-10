import Database from 'better-sqlite3';
import fs from 'fs';
let DB = 'pelsure.db';
if (!fs.existsSync(DB) || fs.statSync(DB).size === 0) {
  // prefer dev DB if present
  const alt = 'pelsure.dev.db';
  if (fs.existsSync(alt)) DB = alt;
}
const db = new Database(DB);

function getSettings() {
  const row = db.prepare("SELECT value FROM settings WHERE key = ? LIMIT 1").get('app_settings');
  if (!row || !row.value) return null;
  try { return JSON.parse(row.value); } catch { return null; }
}

function saveSettings(obj) {
  const value = JSON.stringify(obj);
  const existing = db.prepare('SELECT id FROM settings WHERE key = ? LIMIT 1').get('app_settings');
  const now = new Date().toISOString();
  if (existing && existing.id) {
    db.prepare('UPDATE settings SET value = ?, updated_at = ? WHERE id = ?').run(value, now, existing.id);
    console.log('Updated settings row', existing.id);
  } else {
    const id = crypto ? crypto.randomUUID() : require('uuid').v4();
    db.prepare('INSERT INTO settings (id, key, value, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run(id, 'app_settings', value, now, now);
    console.log('Inserted settings row', id);
  }
}

(async function main(){
  const settings = getSettings() || {};
  console.log('Before:', JSON.stringify(settings.commissionRules || {}, null, 2));

  settings.commissionRules = settings.commissionRules || {};
  settings.commissionRules.defaultRates = settings.commissionRules.defaultRates || {};
  // Change motorVehicle rate to 11%
  settings.commissionRules.defaultRates.motorVehicle = 0.11;
  // Add one insurer override
  settings.commissionRules.insurerOverrides = settings.commissionRules.insurerOverrides || [];
  settings.commissionRules.insurerOverrides.push({ insurer: 'Test Insurer', line: 'motorVehicle', rate: 0.12 });
  // Change tax label and rate
  settings.commissionRules.taxLabel = 'GST';
  settings.commissionRules.taxRate = 0.06;
  // Toggle per-client override OFF
  settings.commissionRules.allowClientOverride = false;

  saveSettings(settings);

  const after = getSettings();
  console.log('After:', JSON.stringify(after.commissionRules || {}, null, 2));
  process.exit(0);
})();
