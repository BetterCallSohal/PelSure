const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dir = path.join(process.env.APPDATA, 'com.peltell.pelsure');
const dbPath = path.join(dir, 'pelsure.db');
const walPath = path.join(dir, 'pelsure.db-wal');
const shmPath = path.join(dir, 'pelsure.db-shm');

const tempDb = path.join(__dirname, 'temp-check.db');
const tempWal = path.join(__dirname, 'temp-check.db-wal');
const tempShm = path.join(__dirname, 'temp-check.db-shm');

try {
  fs.copyFileSync(dbPath, tempDb);
  if (fs.existsSync(walPath)) fs.copyFileSync(walPath, tempWal);
  if (fs.existsSync(shmPath)) fs.copyFileSync(shmPath, tempShm);

  const db = new Database(tempDb, { readonly: true });
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all();
  console.log('Tables and row counts:');
  for (const t of tables) {
    try {
      const count = db.prepare(`SELECT count(*) as c FROM "${t.name}"`).get().c;
      if (count > 0) console.log(`${t.name}: ${count}`);
    } catch (e) {
      console.log(`${t.name}: error ${e.message}`);
    }
  }
  db.close();
} catch (e) {
  console.error('DB Error:', e.message);
} finally {
  if (fs.existsSync(tempDb)) fs.unlinkSync(tempDb);
  if (fs.existsSync(tempWal)) fs.unlinkSync(tempWal);
  if (fs.existsSync(tempShm)) fs.unlinkSync(tempShm);
}
