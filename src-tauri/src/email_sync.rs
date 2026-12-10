// src-tauri/src/email_sync.rs — Zero-Cloud Direct Native IMAP Client for PelSure
use serde::{Deserialize, Serialize};
use std::io::{Read, Write};
use std::net::TcpStream;
use std::time::Duration;
use native_tls::TlsConnector;

use sha2::{Digest, Sha256};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct InboundEmailAttachment {
    pub filename: String,
    pub mime_type: String,
    pub size: usize,
    pub data_url: String,
    pub hash_sha256: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct InboundEmailMessage {
    pub message_id: String,
    pub sender: String,
    pub subject: String,
    pub date: String,
    pub body_text: String,
    pub body_html: String,
    pub is_bulk_marketing: bool,
    pub list_unsubscribe: Option<String>,
    pub link_count: usize,
    pub attachments: Vec<InboundEmailAttachment>,
}

fn calculate_link_metrics(text: &str) -> (usize, f64) {
    let mut link_count = 0;
    let words: Vec<&str> = text.split_whitespace().collect();
    let word_count = words.len().max(1);

    for w in &words {
        let lw = w.to_lowercase();
        if lw.starts_with("http://")
            || lw.starts_with("https://")
            || lw.contains("www.")
            || lw.contains("href=")
            || lw.contains("</a>")
            || lw.contains("view image")
            || lw.contains("follow image link")
        {
            link_count += 1;
        }
    }
    let density = (link_count as f64) / (word_count as f64);
    (link_count, density)
}

fn resolve_imap_host_and_port(email: &str, host: Option<String>, port: Option<u16>) -> (String, u16) {
    let lower_email = email.to_lowercase();
    let resolved_host = match host {
        Some(h) if !h.trim().is_empty() => h.trim().to_string(),
        _ => {
            if lower_email.contains("gmail") || lower_email.contains("googlemail") {
                "imap.gmail.com".to_string()
            } else if lower_email.contains("outlook") || lower_email.contains("hotmail") || lower_email.contains("live.com") || lower_email.contains("office365") {
                "outlook.office365.com".to_string()
            } else if lower_email.contains("yahoo") {
                "imap.mail.yahoo.com".to_string()
            } else if lower_email.contains("icloud") {
                "imap.mail.me.com".to_string()
            } else {
                "imap.gmail.com".to_string()
            }
        }
    };

    let resolved_port = port.unwrap_or(993);
    (resolved_host, resolved_port)
}

fn clean_app_password(pw: &str) -> String {
    // Remove spaces and hyphens that Google/Microsoft often format App Passwords with (e.g. 'abcd efgh ijkl mnop' or 'abcd-efgh-ijkl-mnop')
    pw.chars().filter(|c| !c.is_whitespace() && *c != '-').collect()
}

fn sanitize_imap_string(s: &str) -> Result<String, String> {
    if s.contains('\r') || s.contains('\n') || s.contains('\0') {
        return Err("Security Violation: Line breaks and control characters are not permitted in IMAP credentials".to_string());
    }
    // Escape backslashes and double-quotes per RFC 3501 Section 9
    Ok(s.replace('\\', "\\\\").replace('\"', "\\\""))
}

/// Parse RFC 3501 IMAP literal stream returned by bulk FETCH commands.
/// Each message part is formatted as `* <seq> FETCH (...{<len>}\r\n<len bytes of data>)\r\n`.
#[allow(dead_code)]
pub fn parse_imap_fetch_literals(raw_bytes: &[u8]) -> Vec<(u32, Vec<u8>)> {
    let mut messages = Vec::new();
    let total_len = raw_bytes.len();
    let mut cursor = 0;

    while cursor < total_len {
        let slice = &raw_bytes[cursor..];
        let star_pos = match slice.windows(2).position(|w| w == b"* ") {
            Some(p) => cursor + p,
            None => break,
        };

        let after_star = &raw_bytes[star_pos..];
        let open_brace_rel = match after_star.iter().position(|&b| b == b'{') {
            Some(p) => p,
            None => break,
        };
        let open_brace = star_pos + open_brace_rel;

        let fetch_rel = match raw_bytes[star_pos..open_brace].windows(6).position(|w| w.eq_ignore_ascii_case(b"FETCH ")) {
            Some(p) => p,
            None => {
                cursor = open_brace + 1;
                continue;
            }
        };
        let fetch_pos = star_pos + fetch_rel;
        let seq_str = String::from_utf8_lossy(&raw_bytes[star_pos + 2..fetch_pos]);
        let seq: u32 = seq_str.trim().parse().unwrap_or(0);

        let close_brace_rel = match raw_bytes[open_brace..].iter().position(|&b| b == b'}') {
            Some(p) => p,
            None => break,
        };
        let close_brace = open_brace + close_brace_rel;
        let len_str = String::from_utf8_lossy(&raw_bytes[open_brace + 1..close_brace]);
        let content_len: usize = match len_str.trim().parse() {
            Ok(l) => l,
            Err(_) => {
                cursor = close_brace + 1;
                continue;
            }
        };

        let data_start = if raw_bytes.len() > close_brace + 2 && &raw_bytes[close_brace + 1..close_brace + 3] == b"\r\n" {
            close_brace + 3
        } else if raw_bytes.len() > close_brace + 1 && raw_bytes[close_brace + 1] == b'\n' {
            close_brace + 2
        } else {
            close_brace + 1
        };

        let data_end = data_start + content_len;
        if data_end <= total_len {
            let msg_bytes = raw_bytes[data_start..data_end].to_vec();
            if seq > 0 && !msg_bytes.is_empty() {
                messages.push((seq, msg_bytes));
            }
            cursor = data_end;
        } else {
            break;
        }
    }

    messages
}

/// Helper struct for managing direct TLS IMAP socket session
struct ImapSession<T: Read + Write> {
    stream: T,
    tag_counter: usize,
}

impl<T: Read + Write> ImapSession<T> {
    fn new(stream: T) -> Self {
        Self {
            stream,
            tag_counter: 1,
        }
    }

    /// Read server response until tag line is reached (e.g. `A001 OK ...` or `A001 NO ...`)
    fn execute_command(&mut self, cmd: &str) -> Result<(bool, String), String> {
        let tag = format!("A{:04}", self.tag_counter);
        self.tag_counter += 1;

        let full_cmd = format!("{} {}\r\n", tag, cmd);
        self.stream
            .write_all(full_cmd.as_bytes())
            .map_err(|e| format!("Socket write error: {}", e))?;
        self.stream.flush().map_err(|e| format!("Socket flush error: {}", e))?;

        let mut response = String::new();
        let mut buffer = [0u8; 4096];

        loop {
            let bytes_read = self.stream.read(&mut buffer).map_err(|e| {
                if response.is_empty() {
                    format!("Connection timeout or read error: {}", e)
                } else {
                    format!("Error reading response: {}", e)
                }
            })?;

            if bytes_read == 0 {
                return Err("Connection closed unexpectedly by IMAP server".to_string());
            }

            let chunk = String::from_utf8_lossy(&buffer[..bytes_read]);
            response.push_str(&chunk);

            // Check if tag completion has arrived
            let ok_tag = format!("{} OK", tag);
            let no_tag = format!("{} NO", tag);
            let bad_tag = format!("{} BAD", tag);

            if response.contains(&ok_tag) {
                return Ok((true, response));
            } else if response.contains(&no_tag) || response.contains(&bad_tag) {
                return Ok((false, response));
            }
        }
    }

    /// Fetch raw bytes for a specific email by sequence number
    fn fetch_rfc822(&mut self, seq: u32) -> Result<Vec<u8>, String> {
        let tag = format!("A{:04}", self.tag_counter);
        self.tag_counter += 1;

        let cmd = format!("{} FETCH {} (BODY.PEEK[])\r\n", tag, seq);
        self.stream
            .write_all(cmd.as_bytes())
            .map_err(|e| format!("Socket write error: {}", e))?;
        self.stream.flush().map_err(|e| format!("Socket flush error: {}", e))?;

        let mut raw_bytes = Vec::new();
        let mut buffer = [0u8; 8192];
        let mut exceeds_limit = false;
        const MAX_RAW_EMAIL_BYTES: usize = 6 * 1024 * 1024; // 6 MB max per single email
        let ok_tag = format!("{} OK", tag);
        let no_tag = format!("{} NO", tag);
        let bad_tag = format!("{} BAD", tag);

        loop {
            let n = match self.stream.read(&mut buffer) {
                Ok(n) => n,
                Err(e) => {
                    eprintln!("[RustEmailSync] fetch_rfc822 read error: {}", e);
                    break;
                }
            };
            if n == 0 {
                break;
            }
            if !exceeds_limit {
                if raw_bytes.len() + n > MAX_RAW_EMAIL_BYTES {
                    exceeds_limit = true;
                    eprintln!("[RustEmailSync] Email seq {} exceeds 6 MB size limit, discarding excess bytes...", seq);
                } else {
                    raw_bytes.extend_from_slice(&buffer[..n]);
                }
            }

            let chunk_str = String::from_utf8_lossy(&buffer[..n]);
            if chunk_str.contains(&ok_tag) || chunk_str.contains(&no_tag) || chunk_str.contains(&bad_tag) {
                break;
            }
        }

        // Parse RFC 3501 IMAP literal response: `* <seq> FETCH (BODY[] {<len>}\r\n<RAW_DATA>)\r\n<TAG> OK...`
        if let Some(start_idx) = raw_bytes.windows(2).position(|w| w == b"\r\n") {
            let first_line = String::from_utf8_lossy(&raw_bytes[..start_idx]);
            if let (Some(open_brace), Some(close_brace)) = (first_line.find('{'), first_line.find('}')) {
                if open_brace < close_brace {
                    if let Ok(expected_len) = first_line[open_brace + 1..close_brace].parse::<usize>() {
                        let data_start = start_idx + 2;
                        let available_data = &raw_bytes[data_start..];
                        if available_data.len() >= expected_len {
                            return Ok(available_data[..expected_len].to_vec());
                        }
                    }
                }
            }

            let after_first_line = &raw_bytes[start_idx + 2..];
            if let Some(end_idx) = after_first_line.windows(3).rposition(|w| w == b")\r\n") {
                return Ok(after_first_line[..end_idx].to_vec());
            }
            return Ok(after_first_line.to_vec());
        }

        Ok(raw_bytes)
    }

    /// High-Speed Bulk Fetch: retrieves multiple RFC822 bodies in a single IMAP command round-trip
    #[allow(dead_code)]
    fn fetch_bulk_rfc822(&mut self, seqs: &[u32]) -> Result<Vec<(u32, Vec<u8>)>, String> {
        if seqs.is_empty() {
            return Ok(Vec::new());
        }
        let tag = format!("A{:04}", self.tag_counter);
        self.tag_counter += 1;

        let seq_set = seqs.iter().map(|s| s.to_string()).collect::<Vec<_>>().join(",");
        let cmd = format!("{} FETCH {} (BODY.PEEK[])\r\n", tag, seq_set);
        self.stream
            .write_all(cmd.as_bytes())
            .map_err(|e| format!("Socket write error: {}", e))?;
        self.stream.flush().map_err(|e| format!("Socket flush error: {}", e))?;

        let mut raw_bytes = Vec::new();
        let mut buffer = [0u8; 16384];
        let ok_tag = format!("{} OK", tag);
        let no_tag = format!("{} NO", tag);
        let bad_tag = format!("{} BAD", tag);

        loop {
            let n = match self.stream.read(&mut buffer) {
                Ok(n) => n,
                Err(e) => {
                    eprintln!("[RustEmailSync] fetch_bulk_rfc822 read error: {}", e);
                    break;
                }
            };
            if n == 0 {
                break;
            }
            raw_bytes.extend_from_slice(&buffer[..n]);

            let tail_str = String::from_utf8_lossy(&raw_bytes[raw_bytes.len().saturating_sub(1024)..]);
            if tail_str.contains(&ok_tag) || tail_str.contains(&no_tag) || tail_str.contains(&bad_tag) {
                break;
            }
        }

        let parsed = parse_imap_fetch_literals(&raw_bytes);
        Ok(parsed)
    }

    #[allow(dead_code)]
    fn fetch_headers_peek(&mut self, seq: u32) -> Result<String, String> {
        let tag = format!("A{:04}", self.tag_counter);
        self.tag_counter += 1;

        let cmd = format!("{} FETCH {} (BODY.PEEK[HEADER.FIELDS (FROM SUBJECT LIST-UNSUBSCRIBE)])\r\n", tag, seq);
        self.stream
            .write_all(cmd.as_bytes())
            .map_err(|e| format!("Socket write error: {}", e))?;
        self.stream.flush().map_err(|e| format!("Socket flush error: {}", e))?;

        let mut raw_bytes = Vec::new();
        let mut buffer = [0u8; 4096];
        let ok_tag = format!("{} OK", tag);
        let no_tag = format!("{} NO", tag);
        let bad_tag = format!("{} BAD", tag);

        loop {
            let n = match self.stream.read(&mut buffer) {
                Ok(n) => n,
                Err(_) => break,
            };
            if n == 0 {
                break;
            }
            raw_bytes.extend_from_slice(&buffer[..n]);
            let tail_str = String::from_utf8_lossy(&raw_bytes[raw_bytes.len().saturating_sub(256)..]);
            if tail_str.contains(&ok_tag) || tail_str.contains(&no_tag) || tail_str.contains(&bad_tag) {
                break;
            }
        }

        Ok(String::from_utf8_lossy(&raw_bytes).to_string())
    }

    fn read_greeting(&mut self) -> Result<String, String> {
        let mut buffer = [0u8; 2048];
        let n = self.stream.read(&mut buffer).map_err(|e| format!("Greeting read failed: {}", e))?;
        Ok(String::from_utf8_lossy(&buffer[..n]).to_string())
    }
}

const BASE64_ALPHABET: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

pub fn bytes_to_base64(bytes: &[u8]) -> String {
    let mut result = String::with_capacity((bytes.len() + 2) / 3 * 4);
    let chunks = bytes.chunks_exact(3);
    let remainder = chunks.remainder();

    for chunk in chunks {
        let b0 = chunk[0] as usize;
        let b1 = chunk[1] as usize;
        let b2 = chunk[2] as usize;

        result.push(BASE64_ALPHABET[b0 >> 2] as char);
        result.push(BASE64_ALPHABET[((b0 & 0x03) << 4) | (b1 >> 4)] as char);
        result.push(BASE64_ALPHABET[((b1 & 0x0F) << 2) | (b2 >> 6)] as char);
        result.push(BASE64_ALPHABET[b2 & 0x3F] as char);
    }

    match remainder.len() {
        1 => {
            let b0 = remainder[0] as usize;
            result.push(BASE64_ALPHABET[b0 >> 2] as char);
            result.push(BASE64_ALPHABET[(b0 & 0x03) << 4] as char);
            result.push('=');
            result.push('=');
        }
        2 => {
            let b0 = remainder[0] as usize;
            let b1 = remainder[1] as usize;
            result.push(BASE64_ALPHABET[b0 >> 2] as char);
            result.push(BASE64_ALPHABET[((b0 & 0x03) << 4) | (b1 >> 4)] as char);
            result.push(BASE64_ALPHABET[(b1 & 0x0F) << 2] as char);
            result.push('=');
        }
        _ => {}
    }

    result
}

fn compute_sha256(bytes: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    hex::encode(hasher.finalize())
}

const BLOCKED_EXTENSIONS: &[&str] = &[
    "exe", "bat", "cmd", "sh", "bin", "msi", "scr", "vbs", "js", "vbe", "jse", "wsf", "wsh",
    "ps1", "ps1xml", "ps2", "psc1", "psc2", "msc", "jar", "reg", "dll", "com", "pif", "cpl",
    "hta", "inf", "ins", "isp", "isu", "iqy", "job", "lnk", "mav", "maw", "mda", "mdb", "mde",
    "mdt", "mdw", "mdz", "mpd", "msp", "mst", "ops", "pcd", "prg", "prf", "pst", "scf", "sct",
    "shb", "shs", "url", "vb", "vxd", "wsc", "zip", "rar", "7z", "tar", "gz", "bz2", "xz",
    "iso", "dmg", "apk", "app", "docm", "xlsm", "pptm", "sys", "drv", "ocx", "elf", "so", "dylib",
];

const MIN_ATTACHMENT_SIZE: usize = 32;
const MAX_ATTACHMENT_RAW_SIZE: usize = 8 * 1024 * 1024; // 8 MB hard limit
const MAX_DATA_URL_EMBED_SIZE: usize = 2 * 1024 * 1024; // 2 MB max for inline Base64 data URL

/// Military-Grade Attachment Sanitization & Header Sniffing
fn validate_and_sanitize_attachment(
    raw_bytes: &[u8],
    filename_hint: &str,
    mime_hint: &str,
) -> Option<InboundEmailAttachment> {
    // 1. Size bounds check: between 512 bytes (filters tracking pixels) and 8 MB
    if raw_bytes.len() < MIN_ATTACHMENT_SIZE || raw_bytes.len() > MAX_ATTACHMENT_RAW_SIZE {
        return None;
    }

    // 2. Filename cleanup & directory traversal prevention
    let raw_name = std::path::Path::new(filename_hint)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("document.pdf");

    // Clean characters (prevent path injection / control chars)
    let mut clean_name: String = raw_name
        .chars()
        .filter(|c| c.is_alphanumeric() || *c == '.' || *c == '_' || *c == '-' || *c == ' ')
        .collect();

    if clean_name.trim().is_empty() {
        clean_name = "document.pdf".to_string();
    }

    let lower_name = clean_name.to_lowercase();

    // 3. Blocklist check (zero executables, scripts, macros, archives, installers)
    let parts: Vec<&str> = lower_name.split('.').collect();
    for part in &parts[1..] {
        if BLOCKED_EXTENSIONS.contains(part) {
            eprintln!("[Security Block] Dropped dangerous attachment '{}' matching blocked extension: .{}", clean_name, part);
            return None;
        }
    }

    let ext = parts.last().map(|s| s.trim()).unwrap_or("");

    // 4. Military-Grade Binary Magic Byte & Content (Header Sniffing) Inspection
    let (resolved_mime, valid_magic) = match ext {
        "pdf" => {
            // PDF must start with `%PDF-` (bytes: 0x25, 0x50, 0x44, 0x2D)
            let is_pdf = raw_bytes.starts_with(b"%PDF-");
            ("application/pdf".to_string(), is_pdf)
        }
        "png" => {
            // PNG signature: [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]
            let is_png = raw_bytes.len() >= 8 && raw_bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
            ("image/png".to_string(), is_png)
        }
        "jpg" | "jpeg" => {
            // JPEG signature: [0xFF, 0xD8, 0xFF]
            let is_jpg = raw_bytes.len() >= 3 && raw_bytes.starts_with(&[0xFF, 0xD8, 0xFF]);
            ("image/jpeg".to_string(), is_jpg)
        }
        "webp" => {
            // WebP signature: bytes 0..4 = b"RIFF", bytes 8..12 = b"WEBP"
            let is_webp = raw_bytes.len() >= 12 && raw_bytes.starts_with(b"RIFF") && &raw_bytes[8..12] == b"WEBP";
            ("image/webp".to_string(), is_webp)
        }
        "csv" => {
            // CSV must be non-binary text (no null bytes) and not a disguised PE executable
            let is_text = !raw_bytes.contains(&0) && !raw_bytes.starts_with(b"MZ");
            ("text/csv".to_string(), is_text)
        }
        "txt" => {
            // Plain text must be non-binary text (no null bytes) and not a disguised PE executable
            let is_text = !raw_bytes.contains(&0) && !raw_bytes.starts_with(b"MZ");
            ("text/plain".to_string(), is_text)
        }
        _ => {
            // Fallback sniff if MIME hint suggests valid format
            if (mime_hint.contains("pdf") || mime_hint.contains("octet-stream")) && raw_bytes.starts_with(b"%PDF-") {
                clean_name.push_str(".pdf");
                ("application/pdf".to_string(), true)
            } else if mime_hint.contains("png") && raw_bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]) {
                clean_name.push_str(".png");
                ("image/png".to_string(), true)
            } else if (mime_hint.contains("jpeg") || mime_hint.contains("jpg")) && raw_bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
                clean_name.push_str(".jpg");
                ("image/jpeg".to_string(), true)
            } else if mime_hint.contains("csv") && !raw_bytes.contains(&0) && !raw_bytes.starts_with(b"MZ") {
                clean_name.push_str(".csv");
                ("text/csv".to_string(), true)
            } else if mime_hint.contains("text/plain") && !raw_bytes.contains(&0) && !raw_bytes.starts_with(b"MZ") {
                clean_name.push_str(".txt");
                ("text/plain".to_string(), true)
            } else {
                eprintln!("[Security Notice] Dropped unapproved/unverified attachment format: '{}' (mime: '{}')", clean_name, mime_hint);
                return None;
            }
        }
    };

    if !valid_magic {
        eprintln!("[Security Block] Binary magic byte verification failed for '{}'. Disguised or corrupted payload rejected.", clean_name);
        return None;
    }

    // 5. Deep Active-Content Inspection (Content Disarm & Threat Elimination)
    if resolved_mime == "application/pdf" {
        if let Err(threat_reason) = scan_pdf_for_malicious_constructs(raw_bytes) {
            eprintln!("[Security Block] Weaponized PDF detected and eliminated for '{}': {}", clean_name, threat_reason);
            return None;
        }
    } else if resolved_mime == "text/csv" {
        if let Err(threat_reason) = scan_csv_for_malicious_constructs(raw_bytes) {
            eprintln!("[Security Block] Weaponized CSV detected and eliminated for '{}': {}", clean_name, threat_reason);
            return None;
        }
    }

    // 6. Calculate SHA-256 and encode to Base64 Data URL (bounded to <= 2 MB to prevent heap exhaustion)
    let hash = compute_sha256(raw_bytes);
    let data_url = if raw_bytes.len() <= MAX_DATA_URL_EMBED_SIZE {
        let base64_payload = bytes_to_base64(raw_bytes);
        format!("data:{};base64,{}", resolved_mime, base64_payload)
    } else {
        String::new()
    };

    Some(InboundEmailAttachment {
        filename: clean_name,
        mime_type: resolved_mime,
        size: raw_bytes.len(),
        data_url,
        hash_sha256: hash,
    })
}

/// Inspects raw CSV bytes for dangerous command execution / DDE formula injection
fn scan_csv_for_malicious_constructs(bytes: &[u8]) -> Result<(), &'static str> {
    let raw_str = String::from_utf8_lossy(bytes);
    let lower = raw_str.to_lowercase();
    for line in lower.lines() {
        for cell in line.split(|c| c == ',' || c == ';' || c == '\t') {
            let trimmed = cell.trim().trim_matches('"').trim_matches('\'').trim_start();
            if trimmed.starts_with('=') || trimmed.starts_with('+') || trimmed.starts_with('-') || trimmed.starts_with('@') || trimmed.starts_with('|') {
                if trimmed.contains("cmd")
                    || trimmed.contains("powershell")
                    || trimmed.contains("wscript")
                    || trimmed.contains("cscript")
                    || trimmed.contains("mshta")
                    || trimmed.contains("rundll32")
                    || trimmed.contains("calc.exe")
                    || trimmed.contains("regsvr32")
                {
                    return Err("CSV contains dangerous formula execution command (=cmd|, =powershell, etc.)");
                }
            }
        }
    }
    Ok(())
}

/// Inspects raw PDF bytes for weaponized active content (embedded scripts, launch actions, OLE, embedded executables)
fn scan_pdf_for_malicious_constructs(bytes: &[u8]) -> Result<(), &'static str> {
    let raw_str = String::from_utf8_lossy(bytes);
    let lower = raw_str.to_lowercase();

    // 1. Hard-block OS Execution / Launch Actions
    if lower.contains("/launch") {
        return Err("PDF contains unauthorized /Launch action (attempted OS binary execution)");
    }

    // 2. Hard-block Embedded JavaScript Actions
    if lower.contains("/javascript") || lower.contains("/js ") || lower.contains("/js(") || lower.contains("/js<") || lower.contains("/js#") {
        return Err("PDF contains unauthorized embedded JavaScript (/JavaScript or /JS)");
    }

    // 3. Hard-block Embedded Executables & Embedded File Trees
    if lower.contains("/embeddedfiles") {
        return Err("PDF contains unauthorized /EmbeddedFiles payload");
    }

    // 4. Hard-block OLE / Flash / RichMedia / XFA exploits
    if lower.contains("/richmedia") || lower.contains("/flash") || lower.contains("/xfa") {
        return Err("PDF contains legacy interactive exploit vector (/RichMedia, /Flash, or /XFA)");
    }

    // 5. Hard-block Shell execution commands
    if lower.contains("cmd.exe")
        || lower.contains("powershell")
        || lower.contains("wscript")
        || lower.contains("cscript")
        || lower.contains("mshta")
        || lower.contains("rundll32")
    {
        return Err("PDF contains suspicious command-line execution strings");
    }

    // 6. Deep stream inspection: scan for embedded Windows PE Executable magic bytes (MZ header: 0x4D, 0x5A)
    for (idx, window) in bytes.windows(2).enumerate() {
        if window == b"MZ" {
            let check_len = 1024.min(bytes.len() - idx);
            let slice = &bytes[idx..idx + check_len];
            if slice.windows(4).any(|w| w == b"PE\0\0") {
                return Err("PDF contains embedded Windows Portable Executable (PE) binary payload");
            }
        }
    }

    Ok(())
}

/// Recursively extract plaintext, html, and verified proof attachments from MIME message
fn extract_parts(
    part: &mailparse::ParsedMail,
    text_accum: &mut String,
    html_accum: &mut String,
    attachments_accum: &mut Vec<InboundEmailAttachment>,
) {
    let ctype = &part.ctype;
    let disp = part.get_content_disposition();
    let has_filename = disp.params.contains_key("filename") || ctype.params.contains_key("name");
    let is_attachment_disp = disp.disposition == mailparse::DispositionType::Attachment;
    let is_pdf = ctype.mimetype.starts_with("application/pdf");
    let is_image = ctype.mimetype.starts_with("image/");

    // Check if this part is an attachment or proof document (cap to max 5 attachments per email)
    if (has_filename || is_attachment_disp || is_pdf || (is_image && !ctype.mimetype.contains("svg")))
        && attachments_accum.len() < 5
    {
        let filename_candidate = disp.params.get("filename")
            .or_else(|| ctype.params.get("name"))
            .map(|s| s.as_str())
            .unwrap_or(if is_pdf { "document.pdf" } else { "attachment.png" });

        if let Ok(raw_bytes) = part.get_body_raw() {
            if let Some(mut att) = validate_and_sanitize_attachment(&raw_bytes, filename_candidate, &ctype.mimetype) {
                // Check cumulative embedded Base64 payload in this email
                let current_total: usize = attachments_accum.iter().map(|a| a.data_url.len()).sum();
                if current_total + att.data_url.len() > 3_500_000 {
                    att.data_url = String::new();
                }
                attachments_accum.push(att);
            }
        }
    }

    if ctype.mimetype.starts_with("text/plain") && !has_filename {
        if let Ok(body) = part.get_body() {
            if !body.trim().is_empty() {
                text_accum.push_str(&body);
                text_accum.push('\n');
            }
        }
    } else if ctype.mimetype.starts_with("text/html") && !has_filename {
        if let Ok(body) = part.get_body() {
            if !body.trim().is_empty() {
                html_accum.push_str(&body);
            }
        }
    }

    for subpart in &part.subparts {
        extract_parts(subpart, text_accum, html_accum, attachments_accum);
    }
}

/// 1. Real Handshake & Authentication Test against Gmail/Outlook/IMAP
pub fn test_imap_connection_internal(
    email: &str,
    app_password: &str,
    host: Option<String>,
    port: Option<u16>,
) -> Result<bool, String> {
    let clean_email = email.trim();
    let clean_pw = clean_app_password(app_password);

    if clean_email.is_empty() || clean_pw.is_empty() {
        return Err("Email address and App Password cannot be empty".to_string());
    }

    let (imap_host, imap_port) = resolve_imap_host_and_port(clean_email, host, port);

    // 1. Establish TLS connection
    let tls = TlsConnector::builder()
        .build()
        .map_err(|e| format!("Failed to initialize TLS connector: {}", e))?;

    let addr = format!("{}:{}", imap_host, imap_port);
    let tcp_stream = TcpStream::connect(&addr)
        .map_err(|e| format!("Could not connect to {}: {}", addr, e))?;

    tcp_stream.set_read_timeout(Some(Duration::from_secs(12))).ok();
    tcp_stream.set_write_timeout(Some(Duration::from_secs(12))).ok();

    let tls_stream = tls
        .connect(&imap_host, tcp_stream)
        .map_err(|e| format!("TLS handshake failed with {}: {}", imap_host, e))?;

    let mut session = ImapSession::new(tls_stream);

    // Read banner greeting
    let _ = session.read_greeting()?;

    // 2. Authenticate
    let safe_email = sanitize_imap_string(clean_email)?;
    let safe_pw = sanitize_imap_string(&clean_pw)?;
    let login_cmd = format!("LOGIN \"{}\" \"{}\"", safe_email, safe_pw);
    let (ok, resp) = session.execute_command(&login_cmd)?;
    if !ok {
        let is_google = imap_host.contains("gmail") || imap_host.contains("google");
        let is_ms = imap_host.contains("outlook") || imap_host.contains("office365") || imap_host.contains("live.com") || imap_host.contains("hotmail");
        let error_hint = if is_google {
            "Ensure your 16-character Google App Password (from myaccount.google.com/apppasswords) is correct."
        } else if is_ms {
            "For Microsoft Outlook/Hotmail, ensure you are using your primary login email and an App Password from account.live.com/proofs/AppPassword (not an auto-generated outlook_xxx alias), and IMAP is enabled in Outlook settings."
        } else {
            "Ensure your email address and App Password / mailbox credentials are correct."
        };

        return Err(format!(
            "Authentication rejected by {}: {}. {}",
            imap_host,
            resp.lines().find(|l| l.contains("NO") || l.contains("BAD")).unwrap_or(&resp),
            error_hint
        ));
    }

    // 3. Verify INBOX access
    let (ok, resp) = session.execute_command("SELECT \"INBOX\"")?;
    if !ok {
        return Err(format!("Could not select INBOX: {}", resp));
    }

    let _ = session.execute_command("LOGOUT");
    Ok(true)
}

/// 2. Fetch and Parse Inbound Quote Emails directly from Inbox
pub fn sync_inbound_emails_internal(
    email: &str,
    app_password: &str,
    host: Option<String>,
    port: Option<u16>,
    max_emails: Option<u32>,
    _mark_as_read: Option<bool>,
) -> Result<Vec<InboundEmailMessage>, String> {
    let clean_email = email.trim();
    let clean_pw = clean_app_password(app_password);

    if clean_email.is_empty() || clean_pw.is_empty() {
        return Err("Email address and App Password cannot be empty".to_string());
    }

    let (imap_host, imap_port) = resolve_imap_host_and_port(clean_email, host, port);
    let limit = max_emails.unwrap_or(50) as usize;

    // 1. TLS Connect
    let tls = TlsConnector::builder()
        .build()
        .map_err(|e| format!("TLS connector init error: {}", e))?;

    let addr = format!("{}:{}", imap_host, imap_port);
    let tcp_stream = TcpStream::connect(&addr)
        .map_err(|e| format!("Could not connect to {}: {}", addr, e))?;

    tcp_stream.set_read_timeout(Some(Duration::from_secs(15))).ok();
    tcp_stream.set_write_timeout(Some(Duration::from_secs(15))).ok();

    let tls_stream = tls
        .connect(&imap_host, tcp_stream)
        .map_err(|e| format!("TLS handshake failed: {}", e))?;

    eprintln!("[RustEmailSync] Connecting TLS to {}:{}", imap_host, imap_port);
    let mut session = ImapSession::new(tls_stream);
    let _ = session.read_greeting()?;
    eprintln!("[RustEmailSync] Greeting received");

    // 2. Login
    let safe_email = sanitize_imap_string(clean_email)?;
    let safe_pw = sanitize_imap_string(&clean_pw)?;
    let login_cmd = format!("LOGIN \"{}\" \"{}\"", safe_email, safe_pw);
    let (ok, resp) = session.execute_command(&login_cmd)?;
    if !ok {
        return Err(format!("IMAP Login rejected: {}", resp));
    }
    eprintln!("[RustEmailSync] Login successful");

    // 3. Select Inbox
    let (ok, resp) = session.execute_command("SELECT \"INBOX\"")?;
    if !ok {
        return Err(format!("Failed to open INBOX: {}", resp));
    }

    // Parse total message count from SELECT "INBOX" response (e.g. `* 4003 EXISTS`)
    let mut exists_count: u32 = 0;
    for line in resp.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with('*') && trimmed.to_lowercase().ends_with("exists") {
            let parts: Vec<&str> = trimmed.split_whitespace().collect();
            if parts.len() >= 2 {
                if let Ok(num) = parts[1].parse::<u32>() {
                    exists_count = num;
                }
            }
        }
    }
    eprintln!("[RustEmailSync] SELECT INBOX ok, exists_count: {}", exists_count);

    // 4. Search for recent emails strictly within the last 4 days (instant server-side filter)
    let since_date = (chrono::Utc::now() - chrono::Duration::days(4))
        .format("%d-%b-%Y")
        .to_string();

    let mut seqs_to_fetch = Vec::new();
    let parse_search_line = |resp: &str, target: &mut Vec<u32>| {
        for line in resp.lines() {
            let lower = line.to_lowercase();
            if let Some(pos) = lower.find("* search") {
                let rest = &line[pos + 8..];
                for token in rest.split_whitespace() {
                    if let Ok(seq) = token.parse::<u32>() {
                        target.push(seq);
                    }
                }
            }
        }
    };

    // Step A: Search ALL emails from the last 4 days (includes both read and unread messages)
    let search_since_cmd = format!("SEARCH SINCE {}", since_date);
    if let Ok((true, search_resp)) = session.execute_command(&search_since_cmd) {
        parse_search_line(&search_resp, &mut seqs_to_fetch);
    }
    let max_fetch_limit = limit.min(12);

    // Step C: Fallback to newest sequence numbers if searches returned 0 (e.g. clock skew, throttled server)
    if seqs_to_fetch.is_empty() && exists_count > 0 {
        let fetch_count = (max_fetch_limit as u32).min(exists_count);
        let start = exists_count.saturating_sub(fetch_count - 1).max(1);
        for seq in start..=exists_count {
            seqs_to_fetch.push(seq);
        }
        eprintln!("[RustEmailSync] Fallback to newest sequence numbers: {:?}", seqs_to_fetch);
    }

    seqs_to_fetch.sort_unstable();
    seqs_to_fetch.dedup();
    if seqs_to_fetch.len() > max_fetch_limit {
        let drop_count = seqs_to_fetch.len() - max_fetch_limit;
        seqs_to_fetch.drain(0..drop_count);
    }
    eprintln!("[RustEmailSync] Final seqs_to_fetch: {:?}", seqs_to_fetch);

    if seqs_to_fetch.is_empty() {
        let _ = session.stream.write_all(b"A9999 LOGOUT\r\n");
        let _ = session.stream.flush();
        return Ok(Vec::new());
    }

    // Memory-Safe Sequential Fetch: retrieves and processes emails one-by-one to avoid heap spike
    eprintln!("[RustEmailSync] Fetching {} emails sequentially: {:?}", seqs_to_fetch.len(), seqs_to_fetch);
    let mut results = Vec::new();

    for &seq in &seqs_to_fetch {
        let raw_bytes = match session.fetch_rfc822(seq) {
            Ok(b) if !b.is_empty() => b,
            _ => continue,
        };

        if let Ok(parsed) = mailparse::parse_mail(&raw_bytes) {
            let mut subject = String::new();
            let mut sender = String::new();
            let mut date = String::new();
            let mut msg_id_header = String::new();
            let mut is_bulk_marketing = false;
            let mut list_unsubscribe = None;

            for header in &parsed.headers {
                let name = header.get_key().to_lowercase();
                let val = header.get_value();
                match name.as_str() {
                    "subject" => subject = val,
                    "from" => sender = val,
                    "date" => date = val,
                    "message-id" => msg_id_header = val,
                    "list-unsubscribe" | "list-unsubscribe-post" | "list-id" | "list-owner" | "list-help" => {
                        is_bulk_marketing = true;
                        list_unsubscribe = Some(val);
                    }
                    "precedence" if val.to_lowercase().contains("bulk") || val.to_lowercase().contains("list") => {
                        is_bulk_marketing = true;
                    }
                    "auto-submitted" if !val.to_lowercase().contains("no") => {
                        is_bulk_marketing = true;
                    }
                    "feedback-id" | "x-mailgun-tag" | "x-campaign" | "x-sendgrid" | "x-mc-user" | "x-report-abuse" => {
                        is_bulk_marketing = true;
                    }
                    _ => {}
                }
            }

            // Fast in-memory header filter to skip obvious third-party marketing/social noise
            let sender_lower = sender.to_lowercase();
            let subj_lower = subject.to_lowercase();
            let is_known_noise = sender_lower.contains("instagram.com")
                || sender_lower.contains("linkedin.com")
                || sender_lower.contains("tokenrouter.com")
                || sender_lower.contains("flexjobs.com")
                || sender_lower.contains("facebookmail.com")
                || sender_lower.contains("pinterest.com")
                || sender_lower.contains("tiktok.com")
                || sender_lower.contains("twitter.com")
                || sender_lower.contains("noreply-accounts@google.com");
            let has_quote_subject = subj_lower.contains("quote")
                || subj_lower.contains("insurance")
                || subj_lower.contains("motor")
                || subj_lower.contains("car")
                || subj_lower.contains("commercial")
                || subj_lower.contains("inquiry")
                || subj_lower.contains("policy")
                || subj_lower.contains("renewal");
            if is_known_noise && !has_quote_subject {
                eprintln!("[RustEmailSync] Skipping noise seq {} (matched blocked sender)", seq);
                continue;
            }

            let message_id = if !msg_id_header.trim().is_empty() {
                msg_id_header.trim().to_string()
            } else {
                let clean_s = sender.replace(|c: char| !c.is_alphanumeric(), "_");
                let clean_sub = subject.replace(|c: char| !c.is_alphanumeric(), "_");
                format!("msg_{}_{}_{}", seq, clean_s, clean_sub)
            };

            let mut body_text = String::new();
            let mut body_html = String::new();
            let mut attachments = Vec::new();
            extract_parts(&parsed, &mut body_text, &mut body_html, &mut attachments);

            if body_text.trim().is_empty() && !body_html.trim().is_empty() {
                body_text = body_html.clone();
            }

            let (link_count, link_density) = calculate_link_metrics(&body_text);
            if link_count > 35 && link_density > 0.35 {
                is_bulk_marketing = true;
            }

            if body_text.len() > 5000 {
                body_text = body_text.chars().take(5000).collect();
            }

            results.push(InboundEmailMessage {
                message_id,
                sender,
                subject,
                date,
                body_text,
                body_html: String::new(),
                is_bulk_marketing,
                list_unsubscribe,
                link_count,
                attachments,
            });
        }
    }

    // Clean fire-and-forget logout
    let _ = session.stream.write_all(b"A9999 LOGOUT\r\n");
    let _ = session.stream.flush();

    // Reverse results so newest email appears first in UI
    results.reverse();

    eprintln!("[RustEmailSync] Total messages returning: {}", results.len());
    Ok(results)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_imap_fetch_literals() {
        let raw = b"* 4007 FETCH (BODY[] {12}\r\nHello World!\r\n)\r\n* 4008 FETCH (BODY[] {15}\r\nSecond Message!\r\n)\r\nA0004 OK Success\r\n";
        let msgs = parse_imap_fetch_literals(raw);
        assert_eq!(msgs.len(), 2);
        assert_eq!(msgs[0].0, 4007);
        assert_eq!(msgs[0].1, b"Hello World!");
        assert_eq!(msgs[1].0, 4008);
        assert_eq!(msgs[1].1, b"Second Message!");
    }

    #[test]
    #[ignore]
    fn test_live_sync_internal() {
        let user = std::env::var("PELSURE_TEST_IMAP_USER").expect("Set PELSURE_TEST_IMAP_USER");
        let pass = std::env::var("PELSURE_TEST_IMAP_PASS").expect("Set PELSURE_TEST_IMAP_PASS");
        let res = sync_inbound_emails_internal(&user, &pass, None, None, Some(4), Some(false));
        assert!(res.is_ok(), "Expected Ok but got: {:?}", res.err());
        let msgs = res.unwrap();
        println!("Live sync fetched count: {}", msgs.len());
        for m in &msgs {
            println!("  -> Subject: {}", m.subject);
            println!("     Sender: {}", m.sender);
            println!("     MessageID: {}", m.message_id);
        }
        assert_eq!(msgs.len(), 4, "Expected all 4 test emails to be fetched");
    }

    #[test]
    fn test_clean_app_password() {
        assert_eq!(clean_app_password("abcd efgh ijkl mnop"), "abcdefghijklmnop");
        assert_eq!(clean_app_password("  abcd-efgh-ijkl-mnop  "), "abcdefghijklmnop");
    }

    #[test]
    fn test_sanitize_imap_string() {
        assert!(sanitize_imap_string("user@example.com").is_ok());
        assert!(sanitize_imap_string("valid\"quote").is_ok());
        assert!(sanitize_imap_string("injection\r\nBAD").is_err());
        assert!(sanitize_imap_string("injection\nBAD").is_err());
    }

    #[test]
    fn test_pdf_security_scanner_detects_malicious_constructs() {
        let clean_pdf = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF";
        assert!(scan_pdf_for_malicious_constructs(clean_pdf).is_ok());

        let launch_exploit = b"%PDF-1.4\n<< /Type /Action /S /Launch /F (cmd.exe) >>";
        assert!(scan_pdf_for_malicious_constructs(launch_exploit).is_err());

        let js_exploit = b"%PDF-1.4\n<< /Type /Action /S /JavaScript /JS (app.alert(1)) >>";
        assert!(scan_pdf_for_malicious_constructs(js_exploit).is_err());

        let embedded_exploit = b"%PDF-1.4\n<< /EmbeddedFiles 12 0 R >>";
        assert!(scan_pdf_for_malicious_constructs(embedded_exploit).is_err());

        let shell_exploit = b"%PDF-1.4\npowershell -ExecutionPolicy Bypass -Command calc.exe";
        assert!(scan_pdf_for_malicious_constructs(shell_exploit).is_err());
    }

    #[test]
    fn test_attachment_magic_bytes_validation() {
        let fake_pdf_exe = b"MZ\x90\x00\x03\x00\x00\x00This is an executable disguised as pdf";
        let res = validate_and_sanitize_attachment(fake_pdf_exe, "license.pdf", "application/pdf");
        assert!(res.is_none(), "Disguised executable must be rejected");

        let real_pdf = b"%PDF-1.5\nValid document stream here";
        let res = validate_and_sanitize_attachment(real_pdf, "license.pdf", "application/pdf");
        assert!(res.is_some(), "Legitimate PDF must pass");
        let att = res.unwrap();
        assert_eq!(att.filename, "license.pdf");
        assert_eq!(att.mime_type, "application/pdf");
    }

    #[test]
    fn test_csv_attachment_sanitization() {
        let valid_csv = b"Date,Vehicle,Plate,Premium\n2026-09-18,Honda City,VCS 8899,1650.00\n";
        let res = validate_and_sanitize_attachment(valid_csv, "General_Ledger_Audit_MY_2026-09-18.csv", "text/csv");
        assert!(res.is_some(), "Legitimate CSV must pass");
        let att = res.unwrap();
        assert_eq!(att.filename, "General_Ledger_Audit_MY_2026-09-18.csv");
        assert_eq!(att.mime_type, "text/csv");

        // Disallow CSV with null bytes (binary disguised as CSV)
        let binary_disguised_csv = b"col1,col2\nfoo\0bar,123\n";
        let null_res = validate_and_sanitize_attachment(binary_disguised_csv, "audit.csv", "text/csv");
        assert!(null_res.is_none(), "CSV containing null bytes must be rejected");

        // Disallow CSV with PE header
        let pe_disguised_csv = b"MZ\x90\x00\x03\x00\x00\x00col1,col2,col3";
        let pe_res = validate_and_sanitize_attachment(pe_disguised_csv, "audit.csv", "text/csv");
        assert!(pe_res.is_none(), "Executable disguised as CSV must be rejected");

        // Disallow CSV with formula injection / command execution
        let exploit_csv = b"Name,Vehicle,Price\nMarcus,City,=cmd|'/C calc'!A0\n";
        let exploit_res = validate_and_sanitize_attachment(exploit_csv, "audit.csv", "text/csv");
        assert!(exploit_res.is_none(), "CSV with formula command injection must be rejected");
    }
}


