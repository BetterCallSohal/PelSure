use rusqlite::Connection;
use std::path::{Path, PathBuf};
use tauri::AppHandle;
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct RepairReport {
    pub success: bool,
    pub tables_recovered: usize,
    pub rows_recovered: usize,
    pub strategy: String,
    pub message: String,
}

/// Safely cleans up stale/empty WAL and SHM files that can cause false SQLITE_CORRUPT errors.
/// This MUST be called before any database open operation.
/// A WAL file < 32 bytes is invalid (valid WAL header is 32 bytes).
/// On Windows, an empty/truncated WAL left by an abrupt app close causes SQLite to return
/// SQLITE_CORRUPT even though the main .db file is perfectly healthy.
pub fn cleanup_stale_wal<P: AsRef<Path>>(db_path: P) {
    let p = db_path.as_ref();
    if !p.exists() {
        return;
    }
    let db_name = p.file_name().and_then(|n| n.to_str()).unwrap_or("pelsure.db");
    let wal_path = p.with_file_name(format!("{}-wal", db_name));
    let shm_path = p.with_file_name(format!("{}-shm", db_name));

    if wal_path.exists() {
        if let Ok(wal_meta) = std::fs::metadata(&wal_path) {
            if wal_meta.len() < 32 {
                eprintln!(
                    "[WAL-CLEANUP] Found empty/truncated WAL stub ({:?}, {} bytes). Safely removing...",
                    wal_path, wal_meta.len()
                );
                let _ = std::fs::remove_file(&wal_path);
                let _ = std::fs::remove_file(&shm_path);
            }
        }
    }
}

/// Checks if a database at the given path is genuinely corrupt, missing, or malformed.
/// Strictly distinguishes between actual physical corruption vs temporary lock/busy states.
/// Temporary WAL contention, busy locks, or query timeouts will NEVER return true.
pub fn is_db_malformed<P: AsRef<Path>>(path: P) -> bool {
    let p = path.as_ref();
    if !p.exists() {
        return true;
    }

    // 1. Check file metadata: 0-byte file is uninitialized/missing
    if let Ok(meta) = std::fs::metadata(p) {
        if meta.len() == 0 {
            return true;
        }
    }

    // 2. Validate SQLite magic header: first 16 bytes MUST be "SQLite format 3\0"
    if let Ok(mut f) = std::fs::File::open(p) {
        use std::io::Read;
        let mut header = [0u8; 16];
        if f.read_exact(&mut header).is_ok() {
            if &header != b"SQLite format 3\0" {
                eprintln!("[DB-CHECK] Invalid SQLite magic header at {:?}", p);
                return true;
            }
        }
    }

    // 3. Clean up stale WAL/SHM BEFORE attempting to open
    cleanup_stale_wal(p);

    // 4. Attempt to open and query sqlite_master
    let flags = rusqlite::OpenFlags::SQLITE_OPEN_READ_WRITE | rusqlite::OpenFlags::SQLITE_OPEN_NO_MUTEX;
    let open_res = Connection::open_with_flags(p, flags).or_else(|_| Connection::open(p));
    match open_res {
        Ok(conn) => {
            let _ = conn.busy_timeout(std::time::Duration::from_millis(5000));
            match conn.query_row("SELECT count(*) FROM sqlite_master WHERE type='table';", [], |r| r.get::<_, i64>(0)) {
                Ok(_) => {
                    false
                }
                Err(rusqlite::Error::SqliteFailure(err, Some(ref msg))) => {
                    let msg_lower = msg.to_lowercase();
                    let primary_code = err.extended_code & 0xFF;
                    if primary_code == 5 || primary_code == 6 || msg_lower.contains("busy") || msg_lower.contains("locked") {
                        eprintln!("[DB-CHECK] Database is busy/locked at {:?}; assuming healthy.", p);
                        false
                    } else if primary_code == 11 || primary_code == 26 || msg_lower.contains("corrupt") || msg_lower.contains("malformed") {
                        eprintln!("[DB-CHECK] Confirmed physical corruption at {:?}: {} (code {})", p, msg, primary_code);
                        true
                    } else {
                        eprintln!("[DB-CHECK] Non-critical SQLite error at {:?}: {} (code {}); not declaring corrupt.", p, msg, primary_code);
                        false
                    }
                }
                Err(rusqlite::Error::SqliteFailure(err, None)) => {
                    let primary_code = err.extended_code & 0xFF;
                    if primary_code == 5 || primary_code == 6 {
                        false
                    } else if primary_code == 11 || primary_code == 26 {
                        true
                    } else {
                        false
                    }
                }
                Err(e) => {
                    eprintln!("[DB-CHECK] Non-sqlite query error at {:?}: {:?}; not declaring corrupt.", p, e);
                    false
                }
            }
        }
        Err(rusqlite::Error::SqliteFailure(err, Some(ref msg))) => {
            let msg_lower = msg.to_lowercase();
            let primary_code = err.extended_code & 0xFF;
            if primary_code == 5 || primary_code == 6 || msg_lower.contains("busy") || msg_lower.contains("locked") {
                eprintln!("[DB-CHECK] Database file is locked at {:?}; assuming healthy.", p);
                false
            } else if primary_code == 11 || primary_code == 26 || msg_lower.contains("corrupt") || msg_lower.contains("malformed") {
                eprintln!("[DB-CHECK] Physical file corrupt at {:?}: {}", p, msg);
                true
            } else {
                false
            }
        }
        Err(_) => false, // Default: DO NOT destroy user data on unknown errors
    }
}

/// Deep salvage routine: extracts all schemas and rows from a damaged SQLite DB into a pristine destination
pub fn salvage_database<P: AsRef<Path>, Q: AsRef<Path>>(
    corrupted_path: P,
    clean_path: Q,
) -> Result<(usize, usize), String> {
    let src_p = corrupted_path.as_ref();
    let dst_p = clean_path.as_ref();

    // IMPORTANT: Clean up stale WAL before attempting to salvage
    cleanup_stale_wal(src_p);

    let src_conn = Connection::open_with_flags(
        src_p,
        rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY | rusqlite::OpenFlags::SQLITE_OPEN_NO_MUTEX,
    )
    .or_else(|_| Connection::open(src_p))
    .map_err(|e| format!("Cannot open corrupted source database: {}", e))?;

    let _ = src_conn.busy_timeout(std::time::Duration::from_millis(5000));
    let _ = src_conn.execute_batch("PRAGMA writable_schema = 1; PRAGMA ignore_check_constraints = 1;");

    // Remove any previous clean file at dst_p
    let _ = std::fs::remove_file(dst_p);

    let dst_conn = Connection::open(dst_p)
        .map_err(|e| format!("Cannot create clean recovery database: {}", e))?;

    let _ = dst_conn.busy_timeout(std::time::Duration::from_millis(5000));
    let _ = dst_conn.execute_batch("PRAGMA foreign_keys = OFF; PRAGMA journal_mode = MEMORY;");

    let mut tables_recovered = 0;
    let mut rows_recovered = 0;

    // 1. Recover table schemas and data
    let mut table_stmt = src_conn
        .prepare(
            "SELECT name, sql FROM sqlite_master WHERE type='table' AND sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '%_fts_%'"
        )
        .map_err(|e| format!("Failed to read table schema list: {}", e))?;

    let mut table_rows = table_stmt
        .query([])
        .map_err(|e| format!("Failed to query tables: {}", e))?;

    let mut tables_to_copy = Vec::new();
    while let Ok(Some(row)) = table_rows.next() {
        let name: String = match row.get(0) {
            Ok(n) => n,
            Err(_) => continue,
        };
        let sql: String = match row.get(1) {
            Ok(s) => s,
            Err(_) => continue,
        };
        tables_to_copy.push((name, sql));
    }
    drop(table_rows);
    drop(table_stmt);

    for (name, sql) in tables_to_copy {
        // Create table in clean database
        if dst_conn.execute(&sql, []).is_err() {
            continue;
        }

        // Extract rows from damaged table
        let query_sql = format!("SELECT * FROM \"{}\"", name);
        if let Ok(mut select_stmt) = src_conn.prepare(&query_sql) {
            let col_count = select_stmt.column_count();
            if col_count == 0 {
                tables_recovered += 1;
                continue;
            }

            let placeholders: Vec<&str> = vec!["?"; col_count];
            let insert_sql = format!(
                "INSERT OR REPLACE INTO \"{}\" VALUES ({})",
                name,
                placeholders.join(",")
            );

            if let Ok(mut insert_stmt) = dst_conn.prepare(&insert_sql) {
                if let Ok(mut rows) = select_stmt.query([]) {
                    while let Ok(Some(row)) = rows.next() {
                        let mut values: Vec<rusqlite::types::Value> = Vec::with_capacity(col_count);
                        let mut valid = true;
                        for i in 0..col_count {
                            match row.get(i) {
                                Ok(val) => values.push(val),
                                Err(_) => {
                                    valid = false;
                                    break;
                                }
                            }
                        }
                        if valid {
                            if insert_stmt.execute(rusqlite::params_from_iter(values)).is_ok() {
                                rows_recovered += 1;
                            }
                        }
                    }
                }
            }
        }
        tables_recovered += 1;
    }

    // 2. Rebuild clean B-Tree indexes
    if let Ok(mut idx_stmt) = src_conn.prepare(
        "SELECT sql FROM sqlite_master WHERE type='index' AND sql IS NOT NULL AND name NOT LIKE 'sqlite_%'"
    ) {
        if let Ok(mut idx_rows) = idx_stmt.query([]) {
            while let Ok(Some(r)) = idx_rows.next() {
                if let Ok(idx_sql) = r.get::<_, String>(0) {
                    let _ = dst_conn.execute(&idx_sql, []);
                }
            }
        }
    }

    // 3. Verify physical integrity of clean database
    let integrity: Result<String, _> = dst_conn.query_row("PRAGMA integrity_check(1);", [], |r| r.get(0));
    match integrity {
        Ok(status) if status.to_lowercase() == "ok" => {
            drop(src_conn);
            drop(dst_conn);
            Ok((tables_recovered, rows_recovered))
        }
        Ok(status) => Err(format!("Reconstructed database failed integrity: {}", status)),
        Err(e) => Err(format!("Reconstructed database query error: {}", e)),
    }
}

/// Automated Master Self-Healing & Disaster Recovery Pipeline
/// Triggered only when a confirmed malformed SQLite disk image or physical corruption is detected.
pub fn auto_repair_database(
    target_db: &Path,
    app: &AppHandle,
    is_locked_at_rest: bool,
) -> Result<RepairReport, String> {
    eprintln!("[SELF-HEALING] Starting automated database recovery check for: {:?}", target_db);

    // 0. ALWAYS clean up stale WAL first - this resolves the #1 cause of false positives
    cleanup_stale_wal(target_db);

    // 1. Safety Guard: Re-check after WAL cleanup. If healthy now, abort repair.
    if !is_db_malformed(target_db) {
        eprintln!("[SELF-HEALING] Database is healthy (possibly after WAL cleanup). No repair needed.");
        return Ok(RepairReport {
            success: true,
            tables_recovered: 0,
            rows_recovered: 0,
            strategy: "wal_cleanup_resolved".to_string(),
            message: "Database integrity verified after cleaning up stale WAL files.".to_string(),
        });
    }

    let backups_dir = crate::get_backups_dir(app)?;
    let timestamp = chrono::Utc::now().format("%Y%m%d_%H%M%S").to_string();

    // 1. Forensic Quarantine: Create a copy of the corrupted file before touching it
    if target_db.exists() {
        let quarantine_path = backups_dir.join(format!("quarantine_corrupt_{}.bak", timestamp));
        let _ = std::fs::copy(target_db, &quarantine_path);
        eprintln!("[SELF-HEALING] Forensic backup saved to: {:?}", quarantine_path);
    }

    // 2. Primary Strategy: Live B-Tree Salvage & Index Rebuilding
    let temp_dir = crate::get_sandboxed_temp_dir()?;
    let clean_temp = temp_dir.join(format!("healed_clean_{}.tmp", timestamp));

    let salvage_result = salvage_database(target_db, &clean_temp);
    if let Ok((tables_cnt, rows_cnt)) = salvage_result {
        // Verify database contains valid business data or settings
        let has_valid_content = (|| -> bool {
            if let Ok(conn) = Connection::open(&clean_temp) {
                let user_count: usize = conn
                    .query_row("SELECT COUNT(*) FROM users WHERE active = 1", [], |r| r.get(0))
                    .unwrap_or(0);
                if user_count > 0 {
                    return true;
                }
                let client_count: usize = conn
                    .query_row("SELECT COUNT(*) FROM clients", [], |r| r.get(0))
                    .unwrap_or(0);
                if client_count > 0 {
                    return true;
                }
                let policy_count: usize = conn
                    .query_row("SELECT COUNT(*) FROM policies", [], |r| r.get(0))
                    .unwrap_or(0);
                if policy_count > 0 {
                    return true;
                }
                let quote_count: usize = conn
                    .query_row("SELECT COUNT(*) FROM quote_drafts", [], |r| r.get(0))
                    .unwrap_or(0);
                if quote_count > 0 {
                    return true;
                }
                let settings_count: usize = conn
                    .query_row("SELECT COUNT(*) FROM settings", [], |r| r.get(0))
                    .unwrap_or(0);
                if settings_count > 0 {
                    return true;
                }
                tables_cnt > 0
            } else {
                false
            }
        })();

        if has_valid_content {
            // Swap clean temp over target_db
            std::fs::copy(&clean_temp, target_db).map_err(|e| format!("Failed to apply healed database: {}", e))?;
            let _ = std::fs::remove_file(&clean_temp);

            // If encrypted at rest, update the pelsure.db.enc file as well
            if is_locked_at_rest {
                if let Ok(db_bytes) = std::fs::read(target_db) {
                    if let Ok(rescue_key_result) = crate::keyring::get_internal_rescue_key(app) {
                        if let Ok(enc_output) = crate::encrypt_db_bytes(&db_bytes, &rescue_key_result.rescue_key) {
                            if let Ok(db_p) = crate::get_db_path(app) {
                                let enc_path = db_p.with_extension("db.enc");
                                let _ = std::fs::write(&enc_path, &enc_output);
                                eprintln!("[SELF-HEALING] Re-encrypted healed database vault to disk: {:?}", enc_path);
                            }
                        }
                    }
                }
            }

            eprintln!("[SELF-HEALING] Live salvage succeeded! Tables: {}, Rows: {}", tables_cnt, rows_cnt);
            return Ok(RepairReport {
                success: true,
                tables_recovered: tables_cnt,
                rows_recovered: rows_cnt,
                strategy: "live_btree_salvage".to_string(),
                message: format!("Integrity self-healed: {} tables and {} records preserved.", tables_cnt, rows_cnt),
            });
        }
    }

    // 3. Disaster Recovery from Automated Rolling Backup
    // STRICT ENTERPRISE RULE: NEVER overwrite an existing database with historical snapshots
    // UNLESS the physical database on disk is completely lost/destroyed (0 bytes, missing, or corrupt non-SQLite file)
    // AND live salvage was unable to recover any tables.
    let is_total_loss = if !target_db.exists() {
        true
    } else if let Ok(meta) = std::fs::metadata(target_db) {
        if meta.len() == 0 {
            true
        } else if let Ok(mut f) = std::fs::File::open(target_db) {
            use std::io::Read;
            let mut header = [0u8; 16];
            if f.read_exact(&mut header).is_ok() {
                &header != b"SQLite format 3\0"
            } else {
                true
            }
        } else {
            false
        }
    } else {
        false
    };

    if !is_total_loss {
        eprintln!("[SELF-HEALING] Database file exists on disk with recognizable SQLite data. Strictly refusing destructive overwrite from older backup snapshots.");
        return Err("Live database contains data but could not be salvaged in place. Refusing automated overwrite to preserve your latest quotes and policies. Please restart or check file lock.".to_string());
    }

    eprintln!("[SELF-HEALING] Verified total database loss (0 bytes or non-SQLite). Attempting restore from latest rolling backup snapshot...");
    let mut backup_entries: Vec<PathBuf> = Vec::new();
    if let Ok(entries) = std::fs::read_dir(&backups_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
                if (name.starts_with("pelsure_backup_") || name.starts_with("pelsure_backup_")) && name.ends_with(".db") {
                    backup_entries.push(path);
                }
            }
        }
    }

    // Sort newest first
    backup_entries.sort_by(|a, b| {
        let ma = std::fs::metadata(a).and_then(|m| m.modified()).ok();
        let mb = std::fs::metadata(b).and_then(|m| m.modified()).ok();
        mb.cmp(&ma)
    });

    if let Ok(rescue_key_result) = crate::keyring::get_internal_rescue_key(app) {
        let raw_key = rescue_key_result.rescue_key;
        for backup_path in backup_entries {
            if let Ok(backup_bytes) = std::fs::read(&backup_path) {
                if let Ok(decrypted_db) = crate::decrypt_backup_bytes(&backup_bytes, &raw_key) {
                    let test_path = temp_dir.join(format!("test_snapshot_{}.tmp", timestamp));
                    if std::fs::write(&test_path, &decrypted_db).is_ok() {
                        if !is_db_malformed(&test_path) {
                            // Check that user exists
                            let valid_user = (|| -> bool {
                                if let Ok(conn) = Connection::open(&test_path) {
                                    let c: usize = conn
                                        .query_row("SELECT COUNT(*) FROM users WHERE active = 1", [], |r| r.get(0))
                                        .unwrap_or(0);
                                    c > 0
                                } else {
                                    false
                                }
                            })();

                            if valid_user {
                                std::fs::copy(&test_path, target_db)
                                    .map_err(|e| format!("Failed to apply snapshot: {}", e))?;
                                let _ = std::fs::remove_file(&test_path);

                                if is_locked_at_rest {
                                    if let Ok(enc_output) = crate::encrypt_db_bytes(&decrypted_db, &raw_key) {
                                        if let Ok(db_p) = crate::get_db_path(app) {
                                            let enc_path = db_p.with_extension("db.enc");
                                            let _ = std::fs::write(&enc_path, &enc_output);
                                        }
                                    }
                                }

                                eprintln!("[SELF-HEALING] Successfully restored from snapshot: {:?}", backup_path);
                                return Ok(RepairReport {
                                    success: true,
                                    tables_recovered: 0,
                                    rows_recovered: 0,
                                    strategy: "snapshot_restoration".to_string(),
                                    message: "Workspace recovered successfully from latest secure snapshot.".to_string(),
                                });
                            }
                        }
                        let _ = std::fs::remove_file(&test_path);
                    }
                }
            }
        }
    }

    Err("Workspace integrity error: automated repair and snapshot recovery could not restore database. Please use manual recovery phrase.".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_salvage_and_integrity() {
        let temp_dir = std::env::temp_dir().join(format!("pelsure_test_{}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis()));
        std::fs::create_dir_all(&temp_dir).unwrap();
        let src_db = temp_dir.join("corrupt_sim.db");
        let clean_db = temp_dir.join("clean_sim.db");

        {
            let conn = Connection::open(&src_db).unwrap();
            conn.execute("CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT UNIQUE, name TEXT, active INTEGER);", []).unwrap();
            conn.execute("INSERT INTO users VALUES ('u1', 'admin@pelsure.local', 'Admin', 1);", []).unwrap();
            conn.execute("CREATE TABLE clients (id TEXT PRIMARY KEY, full_name TEXT);", []).unwrap();
            conn.execute("INSERT INTO clients VALUES ('c100', 'Enterprise Client LLC');", []).unwrap();
            conn.execute("CREATE INDEX idx_client_name ON clients(full_name);", []).unwrap();
        }

        assert!(!is_db_malformed(&src_db));

        let (tables_cnt, rows_cnt) = salvage_database(&src_db, &clean_db).unwrap();
        assert_eq!(tables_cnt, 2);
        assert_eq!(rows_cnt, 2);
        assert!(!is_db_malformed(&clean_db));

        let _ = std::fs::remove_dir_all(&temp_dir);
    }
}
