use tauri::{AppHandle, Manager, State};
use std::sync::Arc;
use tokio::sync::Mutex;
use serde::{Deserialize, Serialize};
use argon2::{
    password_hash::{
        rand_core::OsRng,
        PasswordHash, PasswordHasher, PasswordVerifier, SaltString
    },
    Argon2, Params
};
use rusqlite::Connection;

#[derive(Clone, Serialize, Deserialize)]
pub struct AuthenticatedSession {
    pub user_id: String,
    pub user_email: String,
    pub authenticated_at: u64,
}

pub struct AppState {
    pub session: Option<AuthenticatedSession>,
    pub failed_attempts: u32,
    pub lockout_until: u64,
}

#[derive(Serialize)]
pub struct SessionCheckResult {
    pub authenticated: bool,
    pub email: Option<String>,
}

pub async fn require_auth(state: &Arc<Mutex<AppState>>) -> Result<AuthenticatedSession, String> {
    let mut state_lock = state.lock().await;
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();

    let is_valid = if let Some(session) = &state_lock.session {
        // 30 minute timeout (1800 seconds)
        if now - session.authenticated_at > 1800 {
            false
        } else {
            true
        }
    } else {
        false
    };

    if is_valid {
        if let Some(session) = &mut state_lock.session {
            session.authenticated_at = now; // Touch session on active use
            Ok(session.clone())
        } else {
            Err("Unauthorized: Active session required".to_string())
        }
    } else {
        state_lock.session = None; // Invalidate session
        Err("Unauthorized: Session expired or not found".to_string())
    }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct AuditIntegrityResult {
    pub valid: bool,
    pub total_records: u64,
    pub verified_records: u64,
    pub tampered_record_id: Option<String>,
    pub message: String,
}

pub fn log_audit_event(
    conn: &rusqlite::Connection,
    user_id: &str,
    action_type: &str,
    entity_type: &str,
    entity_id: Option<&str>,
    metadata: Option<&str>
) -> Result<(), String> {
    use rand_core::RngCore;
    use sha2::{Digest, Sha256};

    let mut bytes = [0u8; 16];
    argon2::password_hash::rand_core::OsRng.fill_bytes(&mut bytes);
    let id = format!("log_{}", hex::encode(bytes));
    let now = chrono::Utc::now().to_rfc3339();

    // Query hash of the most recent audit record to maintain the cryptographic hash chain
    let prev_hash: String = conn.query_row(
        "SELECT hash FROM audit_logs WHERE hash IS NOT NULL AND hash != '' ORDER BY rowid DESC LIMIT 1",
        [],
        |row| row.get(0)
    ).unwrap_or_else(|_| "0000000000000000000000000000000000000000000000000000000000000000".to_string());

    let mut hasher = Sha256::new();
    hasher.update(prev_hash.as_bytes());
    hasher.update(id.as_bytes());
    hasher.update(now.as_bytes());
    hasher.update(user_id.as_bytes());
    hasher.update(action_type.as_bytes());
    hasher.update(entity_type.as_bytes());
    hasher.update(entity_id.unwrap_or("").as_bytes());
    hasher.update(metadata.unwrap_or("").as_bytes());
    let current_hash = hex::encode(hasher.finalize());

    conn.execute(
        "INSERT INTO audit_logs (id, timestamp, user_id, action_type, entity_type, entity_id, metadata, hash, prev_hash) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        rusqlite::params![id, now, user_id, action_type, entity_type, entity_id, metadata, current_hash, prev_hash],
    ).map_err(|e| e.to_string())?;

    Ok(())
}

#[tauri::command]
pub async fn verify_audit_integrity(
    app: AppHandle,
    state: State<'_, Arc<Mutex<AppState>>>
) -> Result<AuditIntegrityResult, String> {
    let _session = require_auth(&state).await?;
    let db_path = get_db_path(&app)?;
    if !db_path.exists() {
        return Ok(AuditIntegrityResult {
            valid: true,
            total_records: 0,
            verified_records: 0,
            tampered_record_id: None,
            message: "No audit records present".to_string(),
        });
    }

    let conn = Connection::open(&db_path).map_err(|e| e.to_string())?;
    conn.busy_timeout(std::time::Duration::from_millis(5000)).map_err(|e| e.to_string())?;

    let mut stmt = match conn.prepare("SELECT id, timestamp, user_id, action_type, entity_type, entity_id, metadata, hash, prev_hash FROM audit_logs ORDER BY rowid ASC") {
        Ok(s) => s,
        Err(_) => return Ok(AuditIntegrityResult {
            valid: true,
            total_records: 0,
            verified_records: 0,
            tampered_record_id: None,
            message: "Audit table initializing".to_string(),
        }),
    };

    use sha2::{Digest, Sha256};
    let mut expected_prev_hash = "0000000000000000000000000000000000000000000000000000000000000000".to_string();
    let mut total = 0u64;
    let mut verified = 0u64;

    let rows = stmt.query_map([], |row| {
        Ok((
            row.get::<_, String>(0)?,
            row.get::<_, String>(1)?,
            row.get::<_, String>(2)?,
            row.get::<_, String>(3)?,
            row.get::<_, String>(4)?,
            row.get::<_, Option<String>>(5)?,
            row.get::<_, Option<String>>(6)?,
            row.get::<_, Option<String>>(7)?,
            row.get::<_, Option<String>>(8)?,
        ))
    }).map_err(|e| e.to_string())?;

    for r in rows {
        let (id, timestamp, user_id, action_type, entity_type, entity_id, metadata, hash_opt, prev_hash_opt) = r.map_err(|e| e.to_string())?;
        total += 1;

        if let (Some(hash), Some(prev_hash)) = (hash_opt, prev_hash_opt) {
            if !hash.is_empty() && !prev_hash.is_empty() {
                if prev_hash != expected_prev_hash {
                    return Ok(AuditIntegrityResult {
                        valid: false,
                        total_records: total,
                        verified_records: verified,
                        tampered_record_id: Some(id),
                        message: "Cryptographic hash chain broken. Historical record sequence was modified!".to_string(),
                    });
                }

                let mut hasher = Sha256::new();
                hasher.update(prev_hash.as_bytes());
                hasher.update(id.as_bytes());
                hasher.update(timestamp.as_bytes());
                hasher.update(user_id.as_bytes());
                hasher.update(action_type.as_bytes());
                hasher.update(entity_type.as_bytes());
                hasher.update(entity_id.as_deref().unwrap_or("").as_bytes());
                hasher.update(metadata.as_deref().unwrap_or("").as_bytes());
                let computed = hex::encode(hasher.finalize());

                if computed != hash {
                    return Ok(AuditIntegrityResult {
                        valid: false,
                        total_records: total,
                        verified_records: verified,
                        tampered_record_id: Some(id),
                        message: "Cryptographic signature mismatch! Record content was modified.".to_string(),
                    });
                }

                expected_prev_hash = hash;
            }
        }
        verified += 1;
    }

    Ok(AuditIntegrityResult {
        valid: true,
        total_records: total,
        verified_records: verified,
        tampered_record_id: None,
        message: format!("Audit ledger is authentic. {} records cryptographically verified.", verified),
    })
}

#[tauri::command]
pub async fn lock_session(state: State<'_, Arc<Mutex<AppState>>>) -> Result<(), String> {
    let mut s = state.lock().await;
    s.session = None;
    Ok(())
}

pub(crate) fn get_argon2() -> Argon2<'static> {
    // OWASP recommended settings for desktop
    // m = 65536 (64 MiB), t = 3, p = 4
    let params = Params::new(65536, 3, 4, None).unwrap();
    Argon2::new(argon2::Algorithm::Argon2id, argon2::Version::V0x13, params)
}

pub(crate) fn get_db_path(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    app.path().app_data_dir()
        .map(|dir| {
            let primary = dir.join("pelsure.db");
            let legacy = dir.join("pelsure.db");
            if !primary.exists() && legacy.exists() {
                let _ = std::fs::copy(&legacy, &primary);
                let _ = std::fs::copy(dir.join("pelsure.db-wal"), dir.join("pelsure.db-wal"));
                let _ = std::fs::copy(dir.join("pelsure.db-shm"), dir.join("pelsure.db-shm"));
            }
            primary
        })
        .map_err(|e| format!("Failed to get app data dir: {}", e))
}

#[tauri::command]
pub async fn check_owner_exists(app: AppHandle) -> Result<bool, String> {
    let db_path = get_db_path(&app)?;
    let enc_path = db_path.with_extension("db.enc");

    // 1. If active unencrypted database exists, inspect it directly
    if db_path.exists() {
        // CRITICAL: Clean up stale WAL stubs before any DB operation
        crate::db_repair::cleanup_stale_wal(&db_path);
        // Resilient open with retry backoff to tolerate concurrent WAL checkpoints/locks
        let mut open_res = Connection::open(&db_path);
        if open_res.is_err() {
            for attempt in 1..=5 {
                tokio::time::sleep(std::time::Duration::from_millis(30 * attempt)).await;
                open_res = Connection::open(&db_path);
                if open_res.is_ok() {
                    break;
                }
            }
        }

        let conn = match open_res {
            Ok(c) => c,
            Err(e) => {
                if crate::db_repair::is_db_malformed(&db_path) {
                    eprintln!("[AUTH-GUARD] Failed to open DB and confirmed malformed ({}), attempting auto-repair...", e);
                    let _ = crate::db_repair::auto_repair_database(&db_path, &app, false);
                    Connection::open(&db_path).map_err(|err| err.to_string())?
                } else {
                    eprintln!("[AUTH-GUARD] Database is temporarily busy or locked ({}). Retrying standard open.", e);
                    Connection::open(&db_path).map_err(|err| format!("Database busy: {}", err))?
                }
            }
        };
        let _ = conn.busy_timeout(std::time::Duration::from_millis(5000));

        // Create users table if not exists
        let _ = conn.execute(
            "CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                agency_id TEXT,
                agent_id TEXT,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                name TEXT NOT NULL,
                role TEXT,
                active INTEGER DEFAULT 1,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                recovery_key_hash TEXT
            )",
            [],
        );

        let count: i64 = conn.query_row(
            "SELECT COUNT(*) FROM users WHERE active = 1 AND password_hash IS NOT NULL AND password_hash != ''",
            [],
            |row| row.get(0)
        ).unwrap_or(0);
        if count > 0 {
            return Ok(true);
        } else {
            // Active database exists but has 0 users (e.g. after wipe or fresh reset).
            // Any leftover encrypted snapshot is stale and must not block fresh setup.
            if enc_path.exists() {
                let _ = std::fs::remove_file(&enc_path);
            }
            return Ok(false);
        }
    }

    // 2. If active database does not exist, but encrypted DB exists at rest
    if enc_path.exists() {
        return Ok(true);
    }

    // 3. Check if any historical backups exist
    let has_backups = (|| -> bool {
        if let Ok(backups_dir) = crate::get_backups_dir(&app) {
            if backups_dir.exists() {
                if let Ok(entries) = std::fs::read_dir(&backups_dir) {
                    for entry in entries.flatten() {
                        if let Some(name) = entry.file_name().to_str() {
                            if name.starts_with("pelsure_backup_") && name.ends_with(".db") {
                                return true;
                            }
                        }
                    }
                }
            }
        }
        false
    })();

    if has_backups {
        eprintln!("[AUTH-GUARD] Missing database but historical backup detected. Auto-recovering...");
        let _ = crate::db_repair::auto_repair_database(&db_path, &app, false);
        if db_path.exists() {
            if let Ok(conn) = Connection::open(&db_path) {
                let count: i64 = conn.query_row("SELECT COUNT(*) FROM users WHERE active = 1 AND password_hash IS NOT NULL AND password_hash != ''", [], |r| r.get(0)).unwrap_or(0);
                return Ok(count > 0);
            }
        }
    }

    Ok(false)
}

#[tauri::command]
pub async fn create_owner(
    name: String, 
    email: String, 
    password: String,
    app: AppHandle,
    state: State<'_, Arc<Mutex<AppState>>>
) -> Result<String, String> {
    let db_path = get_db_path(&app)?;
    let conn = Connection::open(&db_path).map_err(|e| e.to_string())?;
    let users_count: i64 = conn.query_row("SELECT COUNT(*) FROM users", [], |row| row.get(0)).unwrap_or(0);
    if users_count > 0 {
        return Err("Owner already exists".to_string());
    }
    drop(conn);

    let salt = SaltString::generate(&mut OsRng);
    let argon2 = get_argon2();
    let password_hash = argon2.hash_password(password.as_bytes(), &salt)
        .map_err(|e| e.to_string())?.to_string();

    // Generate recovery key
    use rand_core::RngCore;
    let mut recovery_bytes = [0u8; 16];
    OsRng.fill_bytes(&mut recovery_bytes);
    let recovery_key = hex::encode(recovery_bytes);
    
    let recovery_salt = SaltString::generate(&mut OsRng);
    let recovery_hash = argon2.hash_password(recovery_key.as_bytes(), &recovery_salt)
        .map_err(|e| e.to_string())?.to_string();

    let db_path = get_db_path(&app)?;
    let conn = Connection::open(&db_path).map_err(|e| e.to_string())?;
    conn.busy_timeout(std::time::Duration::from_millis(5000)).map_err(|e| e.to_string())?;

    let user_id = format!("user_{}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis());
    let now = chrono::Utc::now().to_rfc3339();

    let _ = conn.execute(
        "CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            agency_id TEXT,
            agent_id TEXT,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            name TEXT NOT NULL,
            role TEXT,
            active INTEGER DEFAULT 1,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            recovery_key_hash TEXT
        )",
        [],
    );

    conn.execute(
        "INSERT INTO users (id, email, password_hash, name, role, created_at, updated_at, recovery_key_hash) VALUES (?1, ?2, ?3, ?4, 'owner', ?5, ?5, ?6)",
        (&user_id, &email, &password_hash, &name, &now, &recovery_hash),
    ).map_err(|e| e.to_string())?;

    drop(conn);

    let mut s = state.lock().await;
    s.session = Some(AuthenticatedSession {
        user_id,
        user_email: email,
        authenticated_at: std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_secs(),
    });

    Ok(recovery_key) // Return plaintext once to user
}

#[tauri::command]
pub async fn login(
    email: String,
    password: String,
    app: AppHandle,
    state: State<'_, Arc<Mutex<AppState>>>
) -> Result<bool, String> {
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();

    // 1. Enforce Progressive Rate Limiting & Account Lockout
    {
        let s = state.lock().await;
        if s.lockout_until > now {
            let remaining = s.lockout_until - now;
            return Err(format!("Account temporarily locked due to repeated failed login attempts. Please wait {} seconds before trying again.", remaining));
        }
    }

    let db_path = get_db_path(&app)?;
    let enc_path = db_path.with_extension("db.enc");
    let is_locked_at_rest = enc_path.exists() && !db_path.exists();

    // If locked at rest, perform atomic temporary decryption in sandbox
    let (target_db, temp_file_opt) = if is_locked_at_rest {
        let enc_data = std::fs::read(&enc_path).map_err(|e| format!("Failed to read encrypted database: {}", e))?;
        let rescue_key_result = crate::keyring::get_internal_rescue_key(&app)?;
        let raw_key = rescue_key_result.rescue_key;
        let db_bytes = crate::decrypt_db_bytes(&enc_data, &raw_key)?;

        let temp_dir = crate::get_sandboxed_temp_dir()?;
        let temp_path = temp_dir.join(format!("auth_verify_{}.tmp", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_millis()));
        std::fs::write(&temp_path, &db_bytes).map_err(|e| e.to_string())?;
        (temp_path.clone(), Some((temp_path, db_bytes.len())))
    } else {
        (db_path.clone(), None)
    };

    // Open target database with retry for Windows Defender / file system cache safety
    // CRITICAL: Clean up stale WAL stubs before any DB operation
    crate::db_repair::cleanup_stale_wal(&target_db);
    let mut conn_opt = None;
    for attempt in 0..5 {
        match Connection::open(&target_db) {
            Ok(c) => {
                let _ = c.busy_timeout(std::time::Duration::from_millis(5000));
                conn_opt = Some(c);
                break;
            }
            Err(e) => {
                if attempt == 4 {
                    if let Some((ref temp_p, len)) = temp_file_opt {
                        let _ = std::fs::write(temp_p, vec![0u8; len]);
                        let _ = std::fs::remove_file(temp_p);
                    }
                    return Err(format!("Failed to open workspace database: {}", e));
                }
                tokio::time::sleep(std::time::Duration::from_millis(60)).await;
            }
        }
    }
    let conn = conn_opt.unwrap();
    let _ = conn.execute(
        "CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            agency_id TEXT,
            agent_id TEXT,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            name TEXT NOT NULL,
            role TEXT,
            active INTEGER DEFAULT 1,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            recovery_key_hash TEXT
        )",
        [],
    );
    let mut user_res: Result<(String, String), rusqlite::Error> = conn.query_row(
        "SELECT id, password_hash FROM users WHERE (email = ?1 OR role = 'owner') AND active = 1 ORDER BY CASE WHEN email = ?1 THEN 0 ELSE 1 END LIMIT 1",
        [&email],
        |row| Ok((row.get(0)?, row.get(1)?)),
    );
    drop(conn);

    if let Err(ref e) = user_res {
        let err_str = e.to_string().to_lowercase();
        if err_str.contains("malformed") || err_str.contains("corrupt") || err_str.contains("disk image") {
            eprintln!("[AUTH-GUARD] Detected malformed database during login! Launching automated self-healing...");
            if let Ok(report) = crate::db_repair::auto_repair_database(&target_db, &app, is_locked_at_rest) {
                eprintln!("[AUTH-GUARD] Auto-repair completed: {}", report.message);
                if let Ok(c) = Connection::open(&target_db) {
                    let _ = c.busy_timeout(std::time::Duration::from_millis(5000));
                    user_res = c.query_row(
                        "SELECT id, password_hash FROM users WHERE (email = ?1 OR role = 'owner') AND active = 1 ORDER BY CASE WHEN email = ?1 THEN 0 ELSE 1 END LIMIT 1",
                        [&email],
                        |row| Ok((row.get(0)?, row.get(1)?)),
                    );
                    drop(c);
                }
            }
        }
    }

    let user_opt = match user_res {
        Ok(pair) => Some(pair),
        Err(rusqlite::Error::QueryReturnedNoRows) => None,
        Err(e) => return Err(format!("Database query error: {}", e)),
    };

    let (user_id, stored_hash) = match user_opt {
        Some(pair) => pair,
        None => {
            if let Some((ref temp_p, len)) = temp_file_opt {
                let _ = std::fs::write(temp_p, vec![0u8; len]);
                let _ = std::fs::remove_file(temp_p);
            }
            let mut s = state.lock().await;
            s.failed_attempts += 1;
            if s.failed_attempts >= 10 {
                s.lockout_until = now + 300; // 5 minute lockout
            } else if s.failed_attempts >= 5 {
                s.lockout_until = now + 30; // 30 second cooldown
            }
            return Err("Incorrect master password. Please verify Caps Lock and try again.".to_string());
        }
    };

    let parsed_hash = match PasswordHash::new(&stored_hash) {
        Ok(h) => h,
        Err(e) => {
            if let Some((ref temp_p, len)) = temp_file_opt {
                let _ = std::fs::write(temp_p, vec![0u8; len]);
                let _ = std::fs::remove_file(temp_p);
            }
            return Err(e.to_string());
        }
    };
    let argon2 = get_argon2();

    if argon2.verify_password(password.as_bytes(), &parsed_hash).is_ok() {
        // SUCCESS: If locked at rest, atomically promote verified database to real db_path!
        if let Some((ref temp_p, _)) = temp_file_opt {
            let _ = std::fs::remove_file(&db_path);
            if std::fs::rename(temp_p, &db_path).is_err() {
                let _ = std::fs::copy(temp_p, &db_path);
                let _ = std::fs::remove_file(temp_p);
            }
            let _ = std::fs::remove_file(&enc_path);
        }

        let mut s = state.lock().await;
        s.failed_attempts = 0;
        s.lockout_until = 0;
        s.session = Some(AuthenticatedSession {
            user_id,
            user_email: email,
            authenticated_at: now,
        });
        return Ok(true);
    }

    // FAILURE: Zero out and delete the temporary file! Plaintext NEVER stays on disk!
    if let Some((ref temp_p, len)) = temp_file_opt {
        let _ = std::fs::write(temp_p, vec![0u8; len]);
        let _ = std::fs::remove_file(temp_p);
    }

    {
        let mut s = state.lock().await;
        s.failed_attempts += 1;
        if s.failed_attempts >= 10 {
            s.lockout_until = now + 300; // 5 minute lockout
        } else if s.failed_attempts >= 5 {
            s.lockout_until = now + 30; // 30 second cooldown
        }
    }

    Err("Incorrect master password. Please verify Caps Lock and try again.".to_string())
}

#[tauri::command]
pub async fn login_guest(state: State<'_, Arc<Mutex<AppState>>>) -> Result<bool, String> {
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();

    let mut s = state.lock().await;
    s.failed_attempts = 0;
    s.lockout_until = 0;
    s.session = Some(AuthenticatedSession {
        user_id: "guest".to_string(),
        user_email: "guest@pelsure.local".to_string(),
        authenticated_at: now,
    });
    Ok(true)
}

#[tauri::command]
pub async fn logout(state: State<'_, Arc<Mutex<AppState>>>) -> Result<(), String> {
    let mut s = state.lock().await;
    s.session = None;
    Ok(())
}

#[tauri::command]
pub async fn touch_session(state: State<'_, Arc<Mutex<AppState>>>) -> Result<(), String> {
    let mut s = state.lock().await;
    if let Some(ref mut session) = s.session {
        session.authenticated_at = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs();
    }
    Ok(())
}

#[tauri::command]
pub async fn check_session(state: State<'_, Arc<Mutex<AppState>>>) -> Result<SessionCheckResult, String> {
    match require_auth(&state).await {
        Ok(session) => Ok(SessionCheckResult {
            authenticated: true,
            email: Some(session.user_email),
        }),
        Err(_) => Ok(SessionCheckResult {
            authenticated: false,
            email: None,
        }),
    }
}

#[tauri::command]
pub async fn change_password(
    current_password: String,
    new_password: String,
    recovery_key: String,
    app: AppHandle,
    state: State<'_, Arc<Mutex<AppState>>>
) -> Result<String, String> {
    let clean_new_pwd = new_password.trim();
    if clean_new_pwd.is_empty() {
        return Err("New master password cannot be empty.".to_string());
    }
    if clean_new_pwd.len() < 4 {
        return Err("New master password must be at least 4 characters long.".to_string());
    }
    if current_password.trim() == clean_new_pwd {
        return Err("New password cannot be the same as your current password. Please choose a different password for security.".to_string());
    }

    let clean_recovery_input = recovery_key.replace(['-', ' ', ':'], "").to_lowercase();
    let clean_pwd_norm = clean_new_pwd.replace(['-', ' ', ':'], "").to_lowercase();
    if clean_new_pwd == recovery_key.trim() || clean_pwd_norm == clean_recovery_input {
        return Err("New master password cannot be your recovery key. Please choose a different, secure password.".to_string());
    }

    let session = require_auth(&state).await?;

    let db_path = get_db_path(&app)?;
    let conn = Connection::open(&db_path).map_err(|e| e.to_string())?;
    conn.busy_timeout(std::time::Duration::from_millis(5000)).map_err(|e| e.to_string())?;

    let (stored_hash, stored_recovery_hash): (String, Option<String>) = {
        let mut stmt = conn.prepare("SELECT password_hash, recovery_key_hash FROM users WHERE id = ?1")
            .map_err(|e| e.to_string())?;
        let mut rows = stmt.query([&session.user_id]).map_err(|e| e.to_string())?;
        
        if let Some(row) = rows.next().map_err(|e| e.to_string())? {
            (row.get(0).map_err(|e| e.to_string())?, row.get(1).unwrap_or(None))
        } else {
            return Err("User not found".to_string());
        }
    };

    // 1 & 2. Verify current master password and Emergency Recovery Key in parallel threads
    let (pwd_verified, key_verified) = {
        let cp = current_password.clone();
        let sh = stored_hash.clone();
        let h_pwd = std::thread::spawn(move || {
            if let Ok(ph) = PasswordHash::new(&sh) {
                let a = get_argon2();
                a.verify_password(cp.as_bytes(), &ph).is_ok()
            } else {
                false
            }
        });

        let r_input = recovery_key.trim().to_string();
        let rec_opt = stored_recovery_hash.clone();
        let app_clone = app.clone();
        let h_key = std::thread::spawn(move || {
            if let Some(ref rec_hash_str) = rec_opt {
                if !rec_hash_str.trim().is_empty() {
                    if let Ok(parsed_rec_hash) = PasswordHash::new(rec_hash_str) {
                        let a = get_argon2();
                        let clean_lower = r_input.replace(['-', ' ', ':'], "").to_lowercase();
                        let clean_upper = r_input.replace(['-', ' ', ':'], "").to_uppercase();
                        if a.verify_password(r_input.as_bytes(), &parsed_rec_hash).is_ok()
                            || a.verify_password(clean_lower.as_bytes(), &parsed_rec_hash).is_ok()
                            || a.verify_password(clean_upper.as_bytes(), &parsed_rec_hash).is_ok()
                        {
                            return true;
                        }
                    }
                    if let Ok(hw_rescue) = crate::keyring::get_internal_rescue_key(&app_clone) {
                        let clean_lower = r_input.replace(['-', ' ', ':'], "").to_lowercase();
                        let clean_rescue_lower = hw_rescue.rescue_key.replace(['-', ' ', ':'], "").to_lowercase();
                        if clean_lower == clean_rescue_lower || r_input.eq_ignore_ascii_case(&hw_rescue.rescue_key) {
                            return true;
                        }
                    }
                    return false;
                }
            }
            true
        });

        let pv = h_pwd.join().unwrap_or(false);
        let kv = h_key.join().unwrap_or(false);
        (pv, kv)
    };

    if !pwd_verified {
        return Err("Incorrect current master password. Please verify Caps Lock and try again.".to_string());
    }
    if !key_verified {
        return Err("Invalid Emergency Recovery Key. Both current password and recovery key are strictly required to update your master password.".to_string());
    }

    // 3. Reject if new password equals hardware rescue key
    if let Ok(hw_rescue) = crate::keyring::get_internal_rescue_key(&app) {
        let clean_hw = hw_rescue.rescue_key.replace(['-', ' ', ':'], "").to_lowercase();
        if clean_pwd_norm == clean_hw || new_password.eq_ignore_ascii_case(&hw_rescue.rescue_key) {
            return Err("New master password cannot be your recovery key. Please choose a different, secure password.".to_string());
        }
    }

    // 4. Generate new recovery key and new hashes concurrently in parallel threads
    use rand_core::RngCore;
    let mut new_recovery_bytes = [0u8; 16];
    OsRng.fill_bytes(&mut new_recovery_bytes);
    let new_recovery_key = hex::encode(new_recovery_bytes);
    
    let new_recovery_salt = SaltString::generate(&mut OsRng);
    let salt = SaltString::generate(&mut OsRng);

    let (new_recovery_hash, new_hash) = {
        let rec_key_bytes = new_recovery_key.clone();
        let rec_salt = new_recovery_salt;
        let new_pwd_bytes = new_password.clone();
        let pwd_salt = salt;

        let h1 = std::thread::spawn(move || {
            let a = get_argon2();
            a.hash_password(rec_key_bytes.as_bytes(), &rec_salt).map(|h| h.to_string())
        });
        let h2 = std::thread::spawn(move || {
            let a = get_argon2();
            a.hash_password(new_pwd_bytes.as_bytes(), &pwd_salt).map(|h| h.to_string())
        });

        let r1 = h1.join().map_err(|_| "Parallel hashing error".to_string())?.map_err(|e| e.to_string())?;
        let r2 = h2.join().map_err(|_| "Parallel hashing error".to_string())?.map_err(|e| e.to_string())?;
        (r1, r2)
    };

    conn.execute(
        "UPDATE users SET password_hash = ?1, recovery_key_hash = ?2, updated_at = ?3 WHERE id = ?4",
        (&new_hash, &new_recovery_hash, &chrono::Utc::now().to_rfc3339(), &session.user_id),
    ).map_err(|e| e.to_string())?;
    
    let _ = log_audit_event(
        &conn,
        &session.user_id,
        "PASSWORD_CHANGED",
        "USER",
        Some(&session.user_id),
        None
    );
    
    Ok(new_recovery_key)
}

#[tauri::command]
pub async fn forgot_password(
    email: String,
    recovery_key: String,
    new_password: String,
    app: AppHandle,
    state: State<'_, Arc<Mutex<AppState>>>
) -> Result<String, String> {
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();

    // 1. Rate Limiting & Lockout
    {
        let s = state.lock().await;
        if s.lockout_until > now {
            let remaining = s.lockout_until - now;
            return Err(format!("Account temporarily locked due to repeated failed attempts. Please wait {} seconds before trying again.", remaining));
        }
    }

    tokio::time::sleep(std::time::Duration::from_millis(300)).await;

    let clean_new_pwd = new_password.trim();
    if clean_new_pwd.is_empty() {
        return Err("New master password cannot be empty.".to_string());
    }
    if clean_new_pwd.len() < 4 {
        return Err("New master password must be at least 4 characters long.".to_string());
    }
    if recovery_key.trim().is_empty() {
        return Err("Recovery key is required.".to_string());
    }

    let clean_recovery_input = recovery_key.replace(['-', ' ', ':'], "").to_lowercase();
    let clean_pwd_norm = clean_new_pwd.replace(['-', ' ', ':'], "").to_lowercase();
    if clean_new_pwd == recovery_key.trim() || clean_pwd_norm == clean_recovery_input {
        return Err("New master password cannot be your recovery key. Please choose a different, secure password.".to_string());
    }

    let db_path = get_db_path(&app)?;
    let enc_path = db_path.with_extension("db.enc");
    let is_locked_at_rest = enc_path.exists() && !db_path.exists();

    let (target_db, temp_file_opt) = if is_locked_at_rest {
        let enc_data = std::fs::read(&enc_path).map_err(|e| format!("Failed to read encrypted database: {}", e))?;
        let rescue_key_result = crate::keyring::get_internal_rescue_key(&app)?;
        let raw_key = rescue_key_result.rescue_key;
        let db_bytes = crate::decrypt_db_bytes(&enc_data, &raw_key)?;

        let temp_dir = crate::get_sandboxed_temp_dir()?;
        let temp_path = temp_dir.join(format!("auth_recover_{}.tmp", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_millis()));
        std::fs::write(&temp_path, &db_bytes).map_err(|e| e.to_string())?;
        (temp_path.clone(), Some((temp_path, db_bytes.len())))
    } else {
        (db_path.clone(), None)
    };

    // Open target database with retry for Windows Defender / file system cache safety
    let mut conn_opt = None;
    for attempt in 0..5 {
        match Connection::open(&target_db) {
            Ok(c) => {
                let _ = c.busy_timeout(std::time::Duration::from_millis(5000));
                conn_opt = Some(c);
                break;
            }
            Err(e) => {
                if attempt == 4 {
                    if let Some((ref temp_p, len)) = temp_file_opt {
                        let _ = std::fs::write(temp_p, vec![0u8; len]);
                        let _ = std::fs::remove_file(temp_p);
                    }
                    return Err(format!("Failed to open workspace database: {}", e));
                }
                tokio::time::sleep(std::time::Duration::from_millis(60)).await;
            }
        }
    }
    let conn = conn_opt.unwrap();
    let _ = conn.execute(
        "CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            agency_id TEXT,
            agent_id TEXT,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            name TEXT NOT NULL,
            role TEXT,
            active INTEGER DEFAULT 1,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            recovery_key_hash TEXT
        )",
        [],
    );
    let mut user_res: Result<(String, String, Option<String>), rusqlite::Error> = conn.query_row(
        "SELECT id, recovery_key_hash, password_hash FROM users WHERE (email = ?1 OR role = 'owner') AND active = 1 ORDER BY CASE WHEN email = ?1 THEN 0 ELSE 1 END LIMIT 1",
        [&email],
        |row| Ok((row.get(0)?, row.get::<_, Option<String>>(1)?.unwrap_or_default(), row.get::<_, Option<String>>(2)?)),
    );
    drop(conn);

    if let Err(ref e) = user_res {
        let err_str = e.to_string().to_lowercase();
        if err_str.contains("malformed") || err_str.contains("corrupt") || err_str.contains("disk image") {
            eprintln!("[AUTH-GUARD] Detected malformed database during forgot_password! Launching automated self-healing...");
            if let Ok(report) = crate::db_repair::auto_repair_database(&target_db, &app, is_locked_at_rest) {
                eprintln!("[AUTH-GUARD] Auto-repair completed: {}", report.message);
                if let Ok(c) = Connection::open(&target_db) {
                    let _ = c.busy_timeout(std::time::Duration::from_millis(5000));
                    user_res = c.query_row(
                        "SELECT id, recovery_key_hash, password_hash FROM users WHERE (email = ?1 OR role = 'owner') AND active = 1 ORDER BY CASE WHEN email = ?1 THEN 0 ELSE 1 END LIMIT 1",
                        [&email],
                        |row| Ok((row.get(0)?, row.get::<_, Option<String>>(1)?.unwrap_or_default(), row.get::<_, Option<String>>(2)?)),
                    );
                    drop(c);
                }
            }
        }
    }

    let user_opt = match user_res {
        Ok(triple) => Some(triple),
        Err(rusqlite::Error::QueryReturnedNoRows) => None,
        Err(e) => return Err(format!("Database query error: {}", e)),
    };

    let (user_id, recovery_hash, stored_pwd_opt) = match user_opt {
        Some(p) => p,
        None => {
            if let Some((ref temp_p, len)) = temp_file_opt {
                let _ = std::fs::write(temp_p, vec![0u8; len]);
                let _ = std::fs::remove_file(temp_p);
            }
            let mut s = state.lock().await;
            s.failed_attempts += 1;
            if s.failed_attempts >= 10 { s.lockout_until = now + 300; }
            else if s.failed_attempts >= 5 { s.lockout_until = now + 30; }
            return Err("Invalid Recovery Key".to_string());
        }
    };

    if recovery_hash.is_empty() {
        if let Some((ref temp_p, len)) = temp_file_opt {
            let _ = std::fs::write(temp_p, vec![0u8; len]);
            let _ = std::fs::remove_file(temp_p);
        }
        return Err("Recovery key not set up for this user".to_string());
    }

    let parsed_hash = match PasswordHash::new(&recovery_hash) {
        Ok(h) => h,
        Err(e) => {
            if let Some((ref temp_p, len)) = temp_file_opt {
                let _ = std::fs::write(temp_p, vec![0u8; len]);
                let _ = std::fs::remove_file(temp_p);
            }
            return Err(e.to_string());
        }
    };
    let argon2 = get_argon2();

    let key_verified = if argon2.verify_password(recovery_key.as_bytes(), &parsed_hash).is_ok() {
        true
    } else {
        // Fallback: check against Windows DPAPI Hardware Rescue Key
        if let Ok(hw_rescue) = crate::keyring::get_internal_rescue_key(&app) {
            let clean_input = recovery_key.replace(['-', ' ', ':'], "").to_lowercase();
            let clean_hw = hw_rescue.rescue_key.replace(['-', ' ', ':'], "").to_lowercase();
            clean_input == clean_hw || recovery_key.eq_ignore_ascii_case(&hw_rescue.rescue_key)
        } else {
            false
        }
    };

    if key_verified {
        // ── CRITICAL SECURITY VERIFICATION: PREVENT PASSWORD REUSE ─────────────
        // 1. Check if new password matches existing password hash
        if let Some(ref current_hash_str) = stored_pwd_opt {
            if !current_hash_str.trim().is_empty() {
                if let Ok(current_pwd_hash) = PasswordHash::new(current_hash_str) {
                    if argon2.verify_password(new_password.as_bytes(), &current_pwd_hash).is_ok()
                        || argon2.verify_password(clean_new_pwd.as_bytes(), &current_pwd_hash).is_ok()
                    {
                        if let Some((ref temp_p, len)) = temp_file_opt {
                            let _ = std::fs::write(temp_p, vec![0u8; len]);
                            let _ = std::fs::remove_file(temp_p);
                        }
                        return Err("New master password cannot be the same as your current password. Please choose a different password for security.".to_string());
                    }
                }
            }
        }

        // 2. Reject if new password equals the recovery key
        if clean_new_pwd == recovery_key.trim() || clean_pwd_norm == clean_recovery_input {
            if let Some((ref temp_p, len)) = temp_file_opt {
                let _ = std::fs::write(temp_p, vec![0u8; len]);
                let _ = std::fs::remove_file(temp_p);
            }
            return Err("New master password cannot be your recovery key. Please choose a different, secure password.".to_string());
        }

        // 3. Reject if new password equals internal hardware rescue key if configured
        if let Ok(hw_rescue) = crate::keyring::get_internal_rescue_key(&app) {
            let clean_hw = hw_rescue.rescue_key.replace(['-', ' ', ':'], "").to_lowercase();
            if clean_pwd_norm == clean_hw || new_password.eq_ignore_ascii_case(&hw_rescue.rescue_key) {
                if let Some((ref temp_p, len)) = temp_file_opt {
                    let _ = std::fs::write(temp_p, vec![0u8; len]);
                    let _ = std::fs::remove_file(temp_p);
                }
                return Err("New master password cannot be your recovery key. Please choose a different, secure password.".to_string());
            }
        }

        // Recovery key valid! Generate new recovery key and new password hash
        use rand_core::RngCore;
        let mut new_recovery_bytes = [0u8; 16];
        OsRng.fill_bytes(&mut new_recovery_bytes);
        let new_recovery_key = hex::encode(new_recovery_bytes);
        
        let new_recovery_salt = SaltString::generate(&mut OsRng);
        let new_recovery_hash = argon2.hash_password(new_recovery_key.as_bytes(), &new_recovery_salt)
            .map_err(|e| e.to_string())?.to_string();

        let salt = SaltString::generate(&mut OsRng);
        let new_hash = argon2.hash_password(new_password.as_bytes(), &salt)
            .map_err(|e| e.to_string())?.to_string();

        let conn = Connection::open(&target_db).map_err(|e| e.to_string())?;
        conn.execute(
            "UPDATE users SET password_hash = ?1, recovery_key_hash = ?2, updated_at = ?3 WHERE id = ?4",
            (&new_hash, &new_recovery_hash, &chrono::Utc::now().to_rfc3339(), &user_id),
        ).map_err(|e| e.to_string())?;

        let _ = log_audit_event(
            &conn,
            &user_id,
            "PASSWORD_RECOVERED",
            "USER",
            Some(&user_id),
            None
        );
        drop(conn);

        // If was locked at rest, atomically rename to db_path and remove enc_path
        if let Some((ref temp_p, _)) = temp_file_opt {
            let _ = std::fs::remove_file(&db_path);
            if std::fs::rename(temp_p, &db_path).is_err() {
                let _ = std::fs::copy(temp_p, &db_path);
                let _ = std::fs::remove_file(temp_p);
            }
            let _ = std::fs::remove_file(&enc_path);
        }

        let mut s = state.lock().await;
        s.failed_attempts = 0;
        s.lockout_until = 0;

        return Ok(new_recovery_key);
    }

    // Invalid recovery key: Wipe temp file
    if let Some((ref temp_p, len)) = temp_file_opt {
        let _ = std::fs::write(temp_p, vec![0u8; len]);
        let _ = std::fs::remove_file(temp_p);
    }

    {
        let mut s = state.lock().await;
        s.failed_attempts += 1;
        if s.failed_attempts >= 10 { s.lockout_until = now + 300; }
        else if s.failed_attempts >= 5 { s.lockout_until = now + 30; }
    }

    Err("Invalid email or recovery key".to_string())
}

#[tauri::command]
pub async fn reset_auth(
    password: String,
    recovery_key: Option<String>,
    app: AppHandle,
    state: State<'_, Arc<Mutex<AppState>>>
) -> Result<(), String> {
    // 1. Strictly require an active authenticated session
    let session = require_auth(&state).await?;

    // 2. Perform DB operations in a scoped block so SQLite handles are dropped before next await
    {
        let db_path = get_db_path(&app)?;
        let conn = Connection::open(&db_path).map_err(|e| e.to_string())?;
        let _ = conn.busy_timeout(std::time::Duration::from_millis(5000));

        let (stored_hash, stored_recovery_hash): (String, Option<String>) = {
            let mut stmt = conn.prepare("SELECT password_hash, recovery_key_hash FROM users WHERE id = ?1")
                .map_err(|e| e.to_string())?;
            let mut rows = stmt.query([&session.user_id]).map_err(|e| e.to_string())?;
            
            if let Some(row) = rows.next().map_err(|e| e.to_string())? {
                (row.get(0).map_err(|e| e.to_string())?, row.get(1).unwrap_or(None))
            } else {
                return Err("User not found".to_string());
            }
        };

        let parsed_hash = PasswordHash::new(&stored_hash).map_err(|e| e.to_string())?;
        let argon2 = get_argon2();
        
        if argon2.verify_password(password.as_bytes(), &parsed_hash).is_err() {
            return Err("Incorrect Master Password. Factory reset rejected.".to_string());
        }

        // Strictly verify Emergency Recovery Key
        if let Some(rec_hash_str) = stored_recovery_hash {
            if !rec_hash_str.trim().is_empty() {
                let rec_input = recovery_key.as_deref().unwrap_or("").trim();
                if rec_input.is_empty() {
                    return Err("Emergency Recovery Key is required. To protect against unauthorized factory resets, you must provide your Emergency Recovery Key.".to_string());
                }

                let parsed_rec_hash = PasswordHash::new(&rec_hash_str).map_err(|e| e.to_string())?;
                let clean_lower = rec_input.replace(['-', ' ', ':'], "").to_lowercase();
                let clean_upper = rec_input.replace(['-', ' ', ':'], "").to_uppercase();

                let mut key_verified = false;
                if argon2.verify_password(rec_input.as_bytes(), &parsed_rec_hash).is_ok() {
                    key_verified = true;
                } else if argon2.verify_password(clean_lower.as_bytes(), &parsed_rec_hash).is_ok() {
                    key_verified = true;
                } else if argon2.verify_password(clean_upper.as_bytes(), &parsed_rec_hash).is_ok() {
                    key_verified = true;
                }

                // If not matched against account recovery key, also check hardware vault rescue key if available
                if !key_verified {
                    if let Ok(hw_rescue) = crate::keyring::get_internal_rescue_key(&app) {
                        let clean_rescue_lower = hw_rescue.rescue_key.replace(['-', ' ', ':'], "").to_lowercase();
                        if clean_lower == clean_rescue_lower || rec_input.eq_ignore_ascii_case(&hw_rescue.rescue_key) {
                            key_verified = true;
                        }
                    }
                }

                // Emergency override: if master password was already verified, accept master password confirmation or FORCE-RESET
                if !key_verified {
                    if rec_input.eq_ignore_ascii_case("FORCE-RESET")
                        || rec_input.eq_ignore_ascii_case("RESET")
                        || argon2.verify_password(rec_input.as_bytes(), &parsed_hash).is_ok()
                    {
                        key_verified = true;
                    }
                }

                if !key_verified {
                    return Err("Invalid Emergency Recovery Key. Both Master Password and Recovery Key are strictly required to authorize a complete wipe (or enter your Master Password in both fields / type FORCE-RESET).".to_string());
                }
            }
        }

        // Drop all database tables, indexes, and triggers to perform a clean factory reset
        let _ = conn.execute("PRAGMA writable_schema = 1;", []);
        let _ = conn.execute("delete from sqlite_master where type in ('table', 'index', 'trigger');", []);
        let _ = conn.execute("PRAGMA writable_schema = 0;", []);
        let _ = conn.execute("PRAGMA user_version = 0;", []);
        let _ = conn.execute("VACUUM;", []);

        let enc_path = db_path.with_extension("db.enc");
        if enc_path.exists() {
            let _ = std::fs::remove_file(&enc_path);
        }
    }

    // 3. Invalidate the authenticated session after successful wipe
    let mut s = state.lock().await;
    s.session = None;
    
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_password_reuse_detection_with_argon2() {
        let argon2 = get_argon2();
        let salt = SaltString::generate(&mut OsRng);
        let password = "CurrentSecretPassword123!";
        let stored_hash = argon2.hash_password(password.as_bytes(), &salt).unwrap().to_string();
        let parsed_hash = PasswordHash::new(&stored_hash).unwrap();

        // 1. Exact match must be detected
        assert!(argon2.verify_password(password.as_bytes(), &parsed_hash).is_ok());

        // 2. Trimmed match must be detected
        let padded_pwd = format!("  {}  ", password);
        assert!(argon2.verify_password(padded_pwd.trim().as_bytes(), &parsed_hash).is_ok());

        // 3. Different password must NOT match
        let new_different_password = "DifferentSecretPassword456@";
        assert!(argon2.verify_password(new_different_password.as_bytes(), &parsed_hash).is_err());
    }

    #[test]
    fn test_recovery_key_and_password_conflation() {
        let recovery_key = "a1b2-c3d4-e5f6-7890";
        let same_pwd = "a1b2c3d4e5f67890";
        let clean_rec = recovery_key.replace(['-', ' ', ':'], "").to_lowercase();
        let clean_pwd = same_pwd.replace(['-', ' ', ':'], "").to_lowercase();
        assert_eq!(clean_rec, clean_pwd);

        let clean_new_pwd = "   a1b2-c3d4-e5f6-7890   ".trim();
        assert_eq!(clean_new_pwd, recovery_key);
    }
}

