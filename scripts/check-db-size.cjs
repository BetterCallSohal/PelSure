const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(process.env.APPDATA, 'com.peltell.pelsure', 'pelsure.db');
const db = new Database(dbPath, { readonly: true });

console.log('Page count:', db.pragma('page_count', { simple: true }));
console.log('Page size:', db.pragma('page_size', { simple: true }));
console.log('Freelist count:', db.pragma('freelist_count', { simple: true }));

const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
for (const t of tables) {
  try {
    const row = db.prepare(`SELECT count(*) as cnt FROM "${t.name}"`).get();
    if (row.cnt > 0) {
      console.log(`${t.name}: ${row.cnt} rows`);
    }
  } catch (e) {
    console.error(`Error querying ${t.name}:`, e.message);
  }
}
db.close();
