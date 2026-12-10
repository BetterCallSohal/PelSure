#![allow(deprecated)]
use aes_gcm::{
    aead::{Aead, KeyInit},
    Aes256Gcm, Nonce,
};
use argon2::PasswordHasher;
use rand_core::RngCore;
use std::path::PathBuf;
use tauri::{AppHandle, Emitter, Manager};
use serde::{Deserialize, Serialize};

#[derive(serde::Serialize)]
struct ParsedPdfResult {
    text: String,
    page_count: usize,
}

#[tauri::command]
async fn open_folder(
    path: String,
    state: tauri::State<'_, std::sync::Arc<tokio::sync::Mutex<auth::AppState>>>
) -> Result<(), String> {
    let _ = auth::require_auth(&state).await?;
    let resolved_path = if path.eq_ignore_ascii_case("downloads") || path.trim().is_empty() {
        #[cfg(target_os = "windows")]
        {
            std::env::var("USERPROFILE").map(|u| std::path::PathBuf::from(u).join("Downloads")).unwrap_or_else(|_| std::path::PathBuf::from(&path))
        }
        #[cfg(not(target_os = "windows"))]
        {
            std::env::var("HOME").map(|h| std::path::PathBuf::from(h).join("Downloads")).unwrap_or_else(|_| std::path::PathBuf::from(&path))
        }
    } else {
        std::path::PathBuf::from(&path)
    };

    let p = resolved_path.as_path();
    if !p.exists() {
        return Err("Target folder does not exist".to_string());
    }
    let canonical = p.canonicalize().map_err(|e| format!("Invalid path: {}", e))?;
    if !canonical.is_dir() {
        return Err("Security Violation: Target path is not a directory".to_string());
    }
    let path_str = canonical.to_string_lossy().trim_start_matches(r"\\?\").to_string();
    if path_str.starts_with(r"\\") {
        return Err("Security Rejection: Network UNC paths are prohibited".to_string());
    }

    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(&path_str)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&path_str)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(&path_str)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
async fn open_external_url(
    app: tauri::AppHandle, 
    url: String,
    auth_state: tauri::State<'_, std::sync::Arc<tokio::sync::Mutex<auth::AppState>>>,
) -> Result<(), String> {
    let _ = auth::require_auth(&auth_state).await?;
    let clean = url.trim().to_string();
    if !clean.starts_with("https://")
        && !clean.starts_with("mailto:")
        && !clean.starts_with("tel:")
        && !clean.starts_with("whatsapp:")
    {
        return Err("Security Rejection: Invalid or disallowed URL protocol. Only HTTPS, mailto, tel, and whatsapp are permitted".to_string());
    }

    // Security Guard: Prohibit control characters, newlines, and null bytes to defeat command break/injection
    if clean.contains(['\r', '\n', '\0', '\t']) {
        return Err("Security Rejection: URL contains prohibited control characters".to_string());
    }

    use tauri_plugin_opener::OpenerExt;
    if app.opener().open_url(&clean, None::<&str>).is_ok() {
        return Ok(());
    }

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;

        let escaped = clean.replace('\'', "''");
        let ps_cmd = format!("Start-Process -FilePath '{}'", escaped);
        std::process::Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", &ps_cmd])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| format!("Failed to launch URL handler via PowerShell: {}", e))?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&clean)
            .spawn()
            .map_err(|e| format!("Failed to launch URL handler: {}", e))?;
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(&clean)
            .spawn()
            .map_err(|e| format!("Failed to launch URL handler: {}", e))?;
    }

    Ok(())
}

#[tauri::command]
async fn set_embedded_whatsapp_bounds(
    app: tauri::AppHandle,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
    visible: bool,
    zoom_level: Option<f64>,
) -> Result<(), String> {
    let clean_w = width.max(1.0);
    let clean_h = height.max(1.0);

    let zoom = if let Some(z) = zoom_level {
        z.clamp(0.5, 1.5)
    } else if clean_w < 350.0 {
        0.75
    } else {
        0.80 // 80% default on desktop for compact efficiency & wider viewport reach
    };

    if let Some(wv) = app.get_webview("whatsapp") {
        if visible {
            let _ = wv.set_position(tauri::LogicalPosition::new(x, y));
            let _ = wv.set_size(tauri::LogicalSize::new(clean_w, clean_h));
            let _ = wv.show();
            let js = format!(
                r#"
                if (document.body) {{ document.body.style.zoom = '{:.2}'; }}
                if (!window.__pelsure_drag_lock_active) {{
                    window.__pelsure_drag_lock_active = true;
                    window.addEventListener('dragstart', function(e) {{
                        e.preventDefault();
                        e.stopPropagation();
                        return false;
                    }}, true);
                }}
                "#,
                zoom
            );
            let _ = wv.eval(&js);
        } else {
            // Restore focus to main window and move child HWND completely off-screen so it never intercepts parent clicks
            if let Some(main) = app.get_webview_window("main") {
                let _ = main.set_focus();
            } else if let Some(main_win) = app.get_window("main") {
                let _ = main_win.set_focus();
            }
            let _ = wv.set_position(tauri::LogicalPosition::new(-10000.0, -10000.0));
            let _ = wv.set_size(tauri::LogicalSize::new(1.0, 1.0));
            let _ = wv.hide();
        }
        return Ok(());
    }

    if !visible {
        return Ok(());
    }

    // Find main window
    let main_win = if let Some(w) = app.get_webview_window("main") {
        w.as_ref().window().clone()
    } else if let Some(w) = app.get_window("main") {
        w
    } else {
        return Err("Main window not found".to_string());
    };

    let url: tauri::Url = "https://web.whatsapp.com"
        .parse()
        .map_err(|e| format!("Failed to parse URL: {}", e))?;

    let ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    let init_script = format!(r#"
      (function() {{
        // Auto-grant Notification permission to WhatsApp Web
        try {{
          if (typeof window !== 'undefined') {{
            if (typeof window.Notification !== 'undefined') {{
              try {{
                Object.defineProperty(window.Notification, 'permission', {{
                  get: function() {{ return 'granted'; }},
                  set: function() {{}},
                  configurable: true
                }});
              }} catch (_) {{}}
              window.Notification.requestPermission = function(cb) {{
                if (typeof cb === 'function') {{
                  try {{ cb('granted'); }} catch (_) {{}}
                }}
                return Promise.resolve('granted');
              }};
            }}

            if (navigator.permissions && typeof navigator.permissions.query === 'function') {{
              const origQuery = navigator.permissions.query.bind(navigator.permissions);
              navigator.permissions.query = function(desc) {{
                if (desc && desc.name === 'notifications') {{
                  return Promise.resolve({{
                    state: 'granted',
                    name: 'notifications',
                    onchange: null,
                    addEventListener: function() {{}},
                    removeEventListener: function() {{}},
                    dispatchEvent: function() {{ return false; }}
                  }});
                }}
                return origQuery(desc);
              }};
            }}

            const playWaChime = function() {{
              try {{
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (!AudioCtx) return;
                const ctx = new AudioCtx();
                const now = ctx.currentTime;
                const osc1 = ctx.createOscillator();
                const osc2 = ctx.createOscillator();
                const gainNode = ctx.createGain();
                osc1.frequency.setValueAtTime(880, now);
                osc2.frequency.setValueAtTime(1318.5, now + 0.08);
                osc1.type = 'sine';
                osc2.type = 'triangle';
                gainNode.gain.setValueAtTime(0, now);
                gainNode.gain.linearRampToValueAtTime(0.2, now + 0.03);
                gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
                osc1.connect(gainNode);
                osc2.connect(gainNode);
                gainNode.connect(ctx.destination);
                osc1.start(now);
                osc2.start(now);
                osc1.stop(now + 0.7);
                osc2.stop(now + 0.7);
              }} catch (_) {{}}
            }};

            const OrigNotif = window.Notification;
            function AutoGrantedNotification(title, options) {{
              playWaChime();
              if (OrigNotif) {{
                try {{
                  return new OrigNotif(title, options);
                }} catch (_) {{}}
              }}
              return {{
                close: function() {{}},
                addEventListener: function() {{}},
                removeEventListener: function() {{}}
              }};
            }}
            AutoGrantedNotification.permission = 'granted';
            try {{
              Object.defineProperty(AutoGrantedNotification, 'permission', {{
                get: function() {{ return 'granted'; }},
                set: function() {{}},
                configurable: true
              }});
            }} catch (_) {{}}
            AutoGrantedNotification.requestPermission = function(cb) {{
              if (typeof cb === 'function') {{
                try {{ cb('granted'); }} catch (_) {{}}
              }}
              return Promise.resolve('granted');
            }};
            window.Notification = AutoGrantedNotification;
          }}
        }} catch (e) {{}}

        // Prevent Windows OLE DoDragDrop COM deadlock across Webview2 boundaries
        window.__pelsure_drag_lock_active = true;
        window.addEventListener('dragstart', function(e) {{
          e.preventDefault();
          e.stopPropagation();
          return false;
        }}, true);

        const injectStyles = () => {{
          if (document.getElementById('pelsure-wa-style')) return;
          const style = document.createElement('style');
          style.id = 'pelsure-wa-style';
          style.textContent = `
            div[data-testid="download-desktop-banner"],
            a[href*="whatsapp.com/download"] {{
              display: none !important;
            }}
            span[data-icon="notification-off"],
            div[data-testid="banner-notification"],
            div[role="alert"]:has(span[data-icon="notification-off"]),
            div:has(> span[data-icon="notification-off"]) {{
              display: none !important;
            }}
            html, body, #app {{
              overflow-x: hidden !important;
            }}
            body {{
              zoom: {:.2} !important;
            }}
          `;
          if (document.head) {{
            document.head.appendChild(style);
          }} else if (document.documentElement) {{
            document.documentElement.appendChild(style);
          }}
        }};

        if (document.readyState === 'loading') {{
          document.addEventListener('DOMContentLoaded', injectStyles);
        }} else {{
          injectStyles();
        }}

        const observer = new MutationObserver(injectStyles);
        observer.observe(document.documentElement, {{ childList: true, subtree: true }});
      }})();
    "#, zoom);

    let builder = tauri::webview::WebviewBuilder::new("whatsapp", tauri::WebviewUrl::External(url))
        .user_agent(ua)
        .initialization_script(&init_script);

    let _wv = match main_win.add_child(
        builder,
        tauri::LogicalPosition::new(x, y),
        tauri::LogicalSize::new(clean_w, clean_h),
    ) {
        Ok(wv) => wv,
        Err(e) => {
            // If already created by a concurrent update, retrieve and update bounds
            if let Some(existing) = app.get_webview("whatsapp") {
                let _ = existing.set_position(tauri::LogicalPosition::new(x, y));
                let _ = existing.set_size(tauri::LogicalSize::new(clean_w, clean_h));
                if visible {
                    let _ = existing.show();
                } else {
                    let _ = existing.set_position(tauri::LogicalPosition::new(-10000.0, -10000.0));
                    let _ = existing.set_size(tauri::LogicalSize::new(1.0, 1.0));
                    let _ = existing.hide();
                }
                return Ok(());
            }
            return Err(format!("Failed to create embedded WhatsApp webview: {}", e));
        }
    };

    Ok(())
}

#[tauri::command]
async fn set_embedded_whatsapp_zoom(app: tauri::AppHandle, zoom: f64) -> Result<(), String> {
    if let Some(wv) = app.get_webview("whatsapp") {
        let clean_zoom = zoom.clamp(0.5, 1.5);
        let js = format!(r#"
            (function() {{
                if (document.body) {{
                    document.body.style.setProperty('zoom', '{:.2}', 'important');
                }}
                const s = document.getElementById('pelsure-wa-style');
                if (s && s.textContent) {{
                    s.textContent = s.textContent.replace(/zoom:[^!]+!important/, 'zoom: {:.2} !important');
                }}
            }})();
        "#, clean_zoom, clean_zoom);
        let _ = wv.eval(&js);
    }
    Ok(())
}

#[tauri::command]
async fn hide_embedded_whatsapp(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(wv) = app.get_webview("whatsapp") {
        // 1. Restore focus to main window first so Win32 focus is never trapped on a hidden child
        if let Some(main) = app.get_webview_window("main") {
            let _ = main.set_focus();
        } else if let Some(main_win) = app.get_window("main") {
            let _ = main_win.set_focus();
        }
        // 2. Move child HWND completely off-screen so it NEVER intercepts mouse clicks or hover
        let _ = wv.set_position(tauri::LogicalPosition::new(-10000.0, -10000.0));
        let _ = wv.set_size(tauri::LogicalSize::new(1.0, 1.0));
        // 3. Hide the webview
        let _ = wv.hide();
    }
    Ok(())
}

#[tauri::command]
async fn focus_embedded_whatsapp(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(wv) = app.get_webview("whatsapp") {
        let _ = wv.set_focus();
    }
    Ok(())
}

#[tauri::command]
async fn navigate_embedded_whatsapp(app: tauri::AppHandle, url: Option<String>) -> Result<(), String> {
    if let Some(wv) = app.get_webview("whatsapp") {
        let target = url.unwrap_or_else(|| "https://web.whatsapp.com".to_string());
        if let Ok(parsed) = target.parse() {
            let _ = wv.navigate(parsed);
        }
        let _ = wv.show();
    }
    Ok(())
}

#[tauri::command]
async fn reload_embedded_whatsapp(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(wv) = app.get_webview("whatsapp") {
        if let Ok(parsed) = "https://web.whatsapp.com".parse() {
            let _ = wv.navigate(parsed);
        }
        let _ = wv.show();
        let _ = wv.set_focus();
    }
    Ok(())
}

#[tauri::command]
async fn eval_embedded_whatsapp(app: tauri::AppHandle, script: String) -> Result<(), String> {
    if let Some(wv) = app.get_webview("whatsapp") {
        let _ = wv.eval(&script);
    }
    Ok(())
}

mod auth;
mod keyring;
mod email_sync;
pub mod db_repair;
pub mod bplugin;

#[tauri::command]
async fn test_imap_connection(
    email: String,
    app_password: String,
    host: Option<String>,
    port: Option<u16>,
    state: tauri::State<'_, std::sync::Arc<tokio::sync::Mutex<auth::AppState>>>
) -> Result<bool, String> {
    let _ = auth::require_auth(&state).await?;
    tokio::task::spawn_blocking(move || {
        email_sync::test_imap_connection_internal(&email, &app_password, host, port)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn sync_inbound_emails(
    email: String,
    app_password: String,
    host: Option<String>,
    port: Option<u16>,
    max_emails: Option<u32>,
    mark_as_read: Option<bool>,
    state: tauri::State<'_, std::sync::Arc<tokio::sync::Mutex<auth::AppState>>>
) -> Result<Vec<email_sync::InboundEmailMessage>, String> {
    let _ = auth::require_auth(&state).await?;
    tokio::task::spawn_blocking(move || {
        email_sync::sync_inbound_emails_internal(&email, &app_password, host, port, max_emails, mark_as_read)
    })
    .await
    .map_err(|e| e.to_string())?
}

fn sanitize_document_filename(file_name: &str) -> String {
    let base = std::path::Path::new(file_name)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("document.pdf");

    let clean: String = base
        .chars()
        .filter(|c| c.is_alphanumeric() || *c == '.' || *c == '_' || *c == '-')
        .collect();

    if clean.is_empty() || clean.starts_with('.') {
        format!("doc_{}.pdf", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_millis())
    } else {
        clean
    }
}

pub(crate) fn get_sandboxed_temp_dir() -> Result<std::path::PathBuf, String> {
    let base = std::env::temp_dir().join("pelsure_sandbox");
    if !base.exists() {
        let _ = std::fs::create_dir_all(&base);
    }
    Ok(base)
}

#[tauri::command]
async fn send_native_notification(
    title: String, 
    body: String,
    state: tauri::State<'_, std::sync::Arc<tokio::sync::Mutex<auth::AppState>>>
) -> Result<(), String> {
    let _ = auth::require_auth(&state).await?;
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        let script = r#"
            $NoticeTitle = $env:PELSURE_NOTICE_TITLE;
            $NoticeBody = $env:PELSURE_NOTICE_BODY;
            Add-Type -AssemblyName System.Windows.Forms;
            $null = [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime];
            Add-Type -TypeDefinition 'using System; using System.Text; using System.Runtime.InteropServices; public class W32 { [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h); [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr h, int c); [DllImport("user32.dll")] public static extern void keybd_event(byte b, byte s, uint f, int e); [DllImport("user32.dll")] public static extern IntPtr FindWindow(string c, string w); [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc f, IntPtr l); [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr h, StringBuilder s, int m); [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h); [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, IntPtr p); [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool f); [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h); [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId(); public delegate bool EnumWindowsProc(IntPtr h, IntPtr l); public static void ForceHwnd(IntPtr target) { if (target == IntPtr.Zero) return; ShowWindowAsync(target, 9); IntPtr fore = GetForegroundWindow(); uint foreT = GetWindowThreadProcessId(fore, IntPtr.Zero); uint curT = GetCurrentThreadId(); if (foreT != 0 && foreT != curT) { AttachThreadInput(curT, foreT, true); BringWindowToTop(target); SetForegroundWindow(target); AttachThreadInput(curT, foreT, false); } else { BringWindowToTop(target); SetForegroundWindow(target); } keybd_event(0,0,0,0); } public static void Act() { IntPtr direct = FindWindow(null, "PelSure Beta - Broker Intelligence"); if (direct == IntPtr.Zero) direct = FindWindow(null, "PelSure"); if (direct == IntPtr.Zero) direct = FindWindow(null, "PelSure"); if (direct != IntPtr.Zero) { ForceHwnd(direct); return; } EnumWindows((h, l) => { if (IsWindowVisible(h)) { StringBuilder sb = new StringBuilder(256); GetWindowText(h, sb, 256); string txt = sb.ToString(); if (txt.IndexOf("PelSure", StringComparison.OrdinalIgnoreCase) >= 0 || txt.IndexOf("PelSure", StringComparison.OrdinalIgnoreCase) >= 0) { ForceHwnd(h); return false; } } return true; }, IntPtr.Zero); } }' -ErrorAction SilentlyContinue;
            $template = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02);
            $textNodes = $template.GetElementsByTagName('text');
            $null = $textNodes.Item(0).AppendChild($template.CreateTextNode($NoticeTitle));
            $null = $textNodes.Item(1).AppendChild($template.CreateTextNode($NoticeBody));
            $toast = [Windows.UI.Notifications.ToastNotification]::new($template);
            $global:finished = $false;
            $action = {
                [W32]::Act();
                (New-Object -ComObject wscript.shell).AppActivate('PelSure') | Out-Null;
                (New-Object -ComObject wscript.shell).AppActivate('PelSure') | Out-Null;
                $global:finished = $true;
            };
            $null = Register-ObjectEvent -InputObject $toast -EventName Activated -Action $action;
            $null = Register-ObjectEvent -InputObject $toast -EventName Dismissed -Action { $global:finished = $true; };
            $null = Register-ObjectEvent -InputObject $toast -EventName Failed -Action { $global:finished = $true; };
            $notifier = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('PelSure');
            $notifier.Show($toast);
            $sw = [System.Diagnostics.Stopwatch]::StartNew();
            while (-not $global:finished -and $sw.ElapsedMilliseconds -lt 25000) {
                [System.Windows.Forms.Application]::DoEvents();
                [System.Threading.Thread]::Sleep(50);
            }
        "#;
        let _ = std::process::Command::new("powershell")
            .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", script])
            .env("PELSURE_NOTICE_TITLE", &title)
            .env("PELSURE_NOTICE_BODY", &body)
            .creation_flags(0x08000000)
            .spawn();
    }
    #[cfg(target_os = "macos")]
    {
        let safe_body = body.replace('\\', "\\\\").replace('"', "\\\"");
        let safe_title = title.replace('\\', "\\\\").replace('"', "\\\"");
        let script = format!("display notification \"{}\" with title \"{}\"", safe_body, safe_title);
        let _ = std::process::Command::new("osascript")
            .args(["-e", &script])
            .spawn();
    }
    #[cfg(target_os = "linux")]
    {
        let _ = std::process::Command::new("notify-send")
            .args([&title, &body])
            .spawn();
    }
    Ok(())
}

#[tauri::command]
fn focus_app_window(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
    Ok(())
}

#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

#[tauri::command]
async fn parse_pdf_backend(
    file_name: String, 
    file_bytes: Vec<u8>,
    state: tauri::State<'_, std::sync::Arc<tokio::sync::Mutex<auth::AppState>>>
) -> Result<ParsedPdfResult, String> {
    auth::require_auth(&state).await?;
    if file_bytes.is_empty() {
        return Err("Empty file bytes provided".to_string());
    }

    let safe_name = sanitize_document_filename(&file_name);
    let temp_dir = get_sandboxed_temp_dir()?;
    let timestamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let temp_path = temp_dir.join(format!("pelsure_pdf_{}_{}", timestamp, safe_name));
    
    if let Err(err) = std::fs::write(&temp_path, &file_bytes) {
        return Err(format!("Failed to write temporary file: {}", err));
    }

    // 2. Extract text from the PDF using pdf-extract
    let result = match pdf_extract::extract_text_by_pages(&temp_path) {
        Ok(pages) => {
            let page_count = pages.len();
            let full_text = pages.join("\n");
            Ok(ParsedPdfResult {
                text: full_text,
                page_count,
            })
        }
        Err(err) => {
            Err(format!(
                "Failed to extract text from PDF '{}': {}",
                file_name, err
            ))
        }
    };

    // 3. Clean up the temporary file
    let _ = std::fs::remove_file(&temp_path);

    result
}

fn validate_ocr_bin_path(env_var: &str, default_name: &str) -> Result<String, String> {
    if let Ok(custom_path) = std::env::var(env_var) {
        let p = std::path::Path::new(&custom_path);
        if !p.exists() || !p.is_file() {
            return Err(format!("Security Rejection: {} points to a non-existent file", env_var));
        }
        let canonical = p.canonicalize().map_err(|e| format!("Invalid path for {}: {}", env_var, e))?;
        #[cfg(target_os = "windows")]
        {
            let ext = canonical.extension().and_then(|s| s.to_str()).unwrap_or("");
            if !ext.eq_ignore_ascii_case("exe") {
                return Err(format!("Security Violation: {} must point strictly to an .exe file", env_var));
            }
        }
        return Ok(canonical.to_string_lossy().to_string());
    }
    // Only allow alphanumeric + underscore + hyphen for default binary names
    if !default_name.chars().all(|c| c.is_alphanumeric() || c == '_' || c == '-') {
        return Err("Security Violation: Invalid binary name".to_string());
    }
    Ok(default_name.to_string())
}

#[cfg(target_os = "windows")]
fn run_windows_native_winrt_ocr(img_path: &std::path::Path) -> Option<String> {
    use std::os::windows::process::CommandExt;
    let script = r#"
        $ErrorActionPreference = 'Stop'
        $imgPath = $env:PELSURE_OCR_IMAGE_PATH
        Add-Type -AssemblyName System.Runtime.WindowsRuntime
        $null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
        $null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
        $null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType = WindowsRuntime]
        $asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
        Function Await($WinRtTask, $ResultType) {
            $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
            $netTask = $asTask.Invoke($null, @($WinRtTask))
            $netTask.Wait(-1) | Out-Null
            $netTask.Result
        }
        $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($imgPath)) ([Windows.Storage.StorageFile])
        $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
        $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
        $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
        $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
        if ($null -eq $engine) {
            $lang = New-Object Windows.Globalization.Language('en-US')
            $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang)
        }
        $result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
        foreach ($line in $result.Lines) { Write-Output $line.Text }
    "#;

    let output = std::process::Command::new("powershell")
        .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", script])
        .env("PELSURE_OCR_IMAGE_PATH", img_path.to_string_lossy().to_string())
        .creation_flags(0x08000000)
        .output()
        .ok()?;

    if output.status.success() {
        let text = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if !text.is_empty() {
            return Some(text);
        }
    }
    None
}

#[tauri::command]
async fn ocr_sharp_tesseract_backend(
    file_name: String, 
    file_bytes: Vec<u8>,
    state: tauri::State<'_, std::sync::Arc<tokio::sync::Mutex<auth::AppState>>>
) -> Result<String, String> {
    auth::require_auth(&state).await?;
    if file_bytes.is_empty() {
        return Err("Empty file bytes provided".to_string());
    }

    // 1. Sanitize file name and use sandboxed temp directory
    let safe_name = sanitize_document_filename(&file_name);
    let temp_dir = get_sandboxed_temp_dir()?;
    let timestamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let safe_prefix = format!("pelsure_ocr_{}_{}", timestamp, safe_name);
    let file_lower = safe_name.to_lowercase();
    let is_pdf = file_lower.ends_with(".pdf");
    let ext = if is_pdf {
        "pdf"
    } else if file_lower.ends_with(".jpg") || file_lower.ends_with(".jpeg") {
        "jpg"
    } else if file_lower.ends_with(".webp") {
        "webp"
    } else {
        "png"
    };
    let original_temp_path = temp_dir.join(format!("{}_input.{}", safe_prefix, ext));
    
    if let Err(err) = std::fs::write(&original_temp_path, &file_bytes) {
        return Err(format!("Failed to write temporary OCR input file: {}", err));
    }

    // Fast-path on Windows for images: use native Windows.Media.Ocr.OcrEngine first (0 external binary dependencies)
    #[cfg(target_os = "windows")]
    if !is_pdf {
        if let Some(winrt_text) = run_windows_native_winrt_ocr(&original_temp_path) {
            if winrt_text.trim().len() >= 10 {
                let _ = std::fs::remove_file(&original_temp_path);
                return Ok(winrt_text);
            }
        }
    }

    let mut image_paths: std::vec::Vec<std::path::PathBuf> = std::vec::Vec::new();

    // Support explicit binary path configuration through validated environment variables
    let pdftoppm_bin = validate_ocr_bin_path("PDFTOPPM_PATH", "pdftoppm")?;
    let tesseract_bin = validate_ocr_bin_path("TESSERACT_PATH", "tesseract")?;

    if is_pdf {
        // 2. PDF to images conversion using pdftoppm (standard CLI tool)
        let output_prefix = temp_dir.join(format!("{}_page", safe_prefix));
        
        let output = std::process::Command::new(&pdftoppm_bin)
            .arg("-png")
            .arg("-r")
            .arg("150") // 150 DPI is standard for OCR
            .arg(&original_temp_path)
            .arg(&output_prefix)
            .output();

        match output {
            Ok(out) if out.status.success() => {
                // Find all matching rendered files in temp directory
                // pdftoppm outputs files like: pelsure_ocr_<timestamp>_page-1.png, etc.
                let pattern = format!("{}_page-", safe_prefix);
                if let Ok(entries) = std::fs::read_dir(&temp_dir) {
                    for entry in entries.flatten() {
                        let path = entry.path();
                        if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
                            if name.starts_with(&pattern) && name.ends_with(".png") {
                                image_paths.push(path);
                            }
                        }
                    }
                }
                // Sort pages alphabetically/numerically
                image_paths.sort();
            }
            Ok(out) => {
                let stderr = String::from_utf8_lossy(&out.stderr);
                let _ = std::fs::remove_file(&original_temp_path);
                return Err(format!("pdftoppm failed with status {}: {}", out.status, stderr));
            }
            Err(err) => {
                let _ = std::fs::remove_file(&original_temp_path);
                return Err(format!(
                    "Missing local dependency: PDF-to-image converter '{}' is not available. \
                    Please ensure it is installed and added to the system PATH, or set the PDFTOPPM_PATH environment variable. \
                    Error: {}", 
                    pdftoppm_bin, err
                ));
            }
        }
    } else {
        // Input is already an image
        image_paths.push(original_temp_path.clone());
    }

    if image_paths.is_empty() {
        let _ = std::fs::remove_file(&original_temp_path);
        return Err("No images extracted/found for OCR processing.".to_string());
    }

    let mut ocr_results: std::vec::Vec<String> = std::vec::Vec::new();
    let mut preprocess_paths: std::vec::Vec<std::path::PathBuf> = std::vec::Vec::new();

    // 3. Preprocess each image using native Rust image operations (grayscale, contrast, binarize/threshold)
    for (idx, img_path) in image_paths.iter().enumerate() {
        match image::open(img_path) {
            Ok(img) => {
                // Preprocessing step 1: Grayscale conversion
                let mut luma_img = img.to_luma8();
                
                // Preprocessing step 2 & 3: Contrast adjustment + Thresholding (binarization)
                for pixel in luma_img.pixels_mut() {
                    let val = pixel.0[0];
                    // Enhance contrast implicitly by mapping pixels to black or white based on threshold
                    pixel.0[0] = if val > 127 { 255 } else { 0 };
                }

                // Save preprocessed image to a temp file
                let preprocessed_path = temp_dir.join(format!("{}_prep_{}.png", safe_prefix, idx));
                if luma_img.save(&preprocessed_path).is_ok() {
                    preprocess_paths.push(preprocessed_path);
                } else {
                    preprocess_paths.push(img_path.clone());
                }
            }
            Err(err) => {
                eprintln!("Image preprocessing failed to open image: {}", err);
                preprocess_paths.push(img_path.clone());
            }
        }
    }

    // 4. Invoke local Tesseract binary using std::process::Command
    let mut execution_error: Option<String> = None;

    for (idx, prep_path) in preprocess_paths.iter().enumerate() {
        // Tesseract output base name
        let output_base = temp_dir.join(format!("{}_out_{}", safe_prefix, idx));
        
        let output = std::process::Command::new(&tesseract_bin)
            .arg(prep_path)
            .arg(&output_base)
            .output();

        match output {
            Ok(out) if out.status.success() => {
                // Tesseract writes to <output_base>.txt
                let txt_path = temp_dir.join(format!("{}_out_{}.txt", safe_prefix, idx));
                if let Ok(text) = std::fs::read_to_string(&txt_path) {
                    ocr_results.push(text);
                    let _ = std::fs::remove_file(&txt_path);
                } else {
                    execution_error = Some(format!("Failed to read OCR output file for page {}", idx + 1));
                    break;
                }
            }
            Ok(out) => {
                #[cfg(target_os = "windows")]
                if let Some(winrt_text) = run_windows_native_winrt_ocr(prep_path) {
                    ocr_results.push(winrt_text);
                    continue;
                }
                let stderr = String::from_utf8_lossy(&out.stderr);
                execution_error = Some(format!("Tesseract failed on page {} with error: {}", idx + 1, stderr));
                break;
            }
            Err(err) => {
                #[cfg(target_os = "windows")]
                if let Some(winrt_text) = run_windows_native_winrt_ocr(prep_path) {
                    ocr_results.push(winrt_text);
                    continue;
                }
                execution_error = Some(format!(
                    "Missing local dependency: Tesseract OCR engine '{}' is not available. \
                    Please ensure it is installed and added to the system PATH, or set the TESSERACT_PATH environment variable. \
                    Error: {}", 
                    tesseract_bin, err
                ));
                break;
            }
        }
    }

    // 5. Cleanup all temporary files on exit
    let _ = std::fs::remove_file(&original_temp_path);
    if is_pdf {
        for path in image_paths {
            let _ = std::fs::remove_file(path);
        }
    }
    for path in preprocess_paths {
        let _ = std::fs::remove_file(path);
    }
    // Delete any output base files if they exist
    for idx in 0..ocr_results.len() {
        let _ = std::fs::remove_file(temp_dir.join(format!("{}_out_{}.txt", safe_prefix, idx)));
    }

    // 6. Return aggregated text or error
    if let Some(err_msg) = execution_error {
        Err(err_msg)
    } else {
        Ok(ocr_results.join("\n\n").trim().to_string())
    }
}

#[tauri::command]
async fn check_ocr_binaries_backend(
    state: tauri::State<'_, std::sync::Arc<tokio::sync::Mutex<auth::AppState>>>
) -> Result<bool, String> {
    auth::require_auth(&state).await?;
    #[cfg(target_os = "windows")]
    {
        return Ok(true);
    }
    #[cfg(not(target_os = "windows"))]
    {
        let pdftoppm_bin = match validate_ocr_bin_path("PDFTOPPM_PATH", "pdftoppm") {
            Ok(b) => b,
            Err(_) => return Ok(false),
        };
        let tesseract_bin = match validate_ocr_bin_path("TESSERACT_PATH", "tesseract") {
            Ok(b) => b,
            Err(_) => return Ok(false),
        };

        let pdf_check = std::process::Command::new(&pdftoppm_bin).arg("-v").output();
        if pdf_check.is_err() {
            return Ok(false);
        }

        let tess_check = std::process::Command::new(&tesseract_bin).arg("--version").output();
        if tess_check.is_err() {
            return Ok(false);
        }

        Ok(true)
    }
}

#[tauri::command]
async fn parse_docling_backend(
    _file_name: String, 
    _file_bytes: Vec<u8>,
    state: tauri::State<'_, std::sync::Arc<tokio::sync::Mutex<auth::AppState>>>
) -> Result<String, String> {
    auth::require_auth(&state).await?;
    Err("Native Docling python execution is retired for security hardening. Document parsing is processed via sandboxed OCR and PelSure Plugin System.".to_string())
}

#[derive(Serialize, Deserialize)]
struct BackupFile {
    filename: String,
    size_bytes: u64,
    created_at: u64,
}

pub(crate) fn get_db_path(app: &AppHandle) -> Result<PathBuf, String> {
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

pub(crate) fn get_backups_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir()
        .map(|dir| dir.join("backups"))
        .map_err(|e| format!("Failed to get app data dir: {}", e))?;
    if !dir.exists() {
        std::fs::create_dir_all(&dir).map_err(|e| format!("Failed to create backups dir: {}", e))?;
    }
    Ok(dir)
}

#[tauri::command]
async fn backup_database(
    app: AppHandle,
    destination_path: Option<String>,
    state: tauri::State<'_, std::sync::Arc<tokio::sync::Mutex<auth::AppState>>>
) -> Result<String, String> {
    let session = auth::require_auth(&state).await?;
    let db_path = get_db_path(&app)?;
    if !db_path.exists() {
        return Err("Database file does not exist".to_string());
    }
    let dest = match destination_path {
        Some(path) => {
            let p = PathBuf::from(&path);
            let file_name = p.file_name()
                .and_then(|n| n.to_str())
                .ok_or_else(|| "Invalid backup destination filename".to_string())?;
            let safe_name = sanitize_document_filename(file_name);
            let parent = p.parent().unwrap_or_else(|| std::path::Path::new("."));
            if !parent.exists() {
                return Err("Backup destination parent folder does not exist".to_string());
            }
            let canonical_parent = parent.canonicalize().map_err(|e| format!("Invalid destination folder: {}", e))?;
            canonical_parent.join(safe_name)
        }
        None => {
            let backups_dir = get_backups_dir(&app)?;
            let now = chrono::Local::now();
            let date_str = now.format("%Y-%m-%d_%H-%M-%S");
            backups_dir.join(format!("pelsure_backup_{}.db", date_str))
        }
    };
    
    // Use the hardware-bound internal rescue key for backup encryption
    let rescue_key_result = keyring::get_internal_rescue_key(&app)?;
    let raw_key = rescue_key_result.rescue_key;
    
    // Generate a fresh salt and derive AES key from the rescue key
    let salt = argon2::password_hash::SaltString::generate(&mut argon2::password_hash::rand_core::OsRng);
    let salt_str = salt.as_str();
    
    let params = argon2::Params::new(65536, 3, 4, None).unwrap();
    let argon2_instance = argon2::Argon2::new(argon2::Algorithm::Argon2id, argon2::Version::V0x13, params);
    let new_hash = argon2_instance.hash_password(raw_key.as_bytes(), &salt).map_err(|e| e.to_string())?;
    let aes_key = new_hash.hash.ok_or("Failed to derive backup encryption key")?;
    
    // Checkpoint SQLite WAL to merge any pending transactions before backup
    if let Ok(conn) = rusqlite::Connection::open(&db_path) {
        let _ = conn.execute_batch("PRAGMA wal_checkpoint(PASSIVE);");
    }

    let mut db_bytes_res = std::fs::read(&db_path);
    if db_bytes_res.is_err() {
        for attempt in 1..=5 {
            tokio::time::sleep(std::time::Duration::from_millis(150 * attempt)).await;
            db_bytes_res = std::fs::read(&db_path);
            if db_bytes_res.is_ok() {
                break;
            }
        }
    }
    let db_bytes = db_bytes_res.map_err(|e| format!("Failed to read database for backup: {}", e))?;
    
    let mut nonce_bytes = [0u8; 12];
    argon2::password_hash::rand_core::OsRng.fill_bytes(&mut nonce_bytes);
    let nonce = Nonce::from_slice(&nonce_bytes);
    
    let cipher = Aes256Gcm::new_from_slice(aes_key.as_bytes()).map_err(|e| e.to_string())?;
    let ciphertext = cipher.encrypt(nonce, db_bytes.as_ref()).map_err(|e| e.to_string())?;
    
    let mut output = Vec::new();
    output.extend_from_slice(b"BOSB"); // 4 bytes magic
    output.push(salt_str.len() as u8); // 1 byte salt len
    output.extend_from_slice(salt_str.as_bytes()); // salt string
    output.extend_from_slice(&nonce_bytes); // 12 bytes nonce
    output.extend_from_slice(&ciphertext); // ciphertext + 16 bytes tag
    
    std::fs::write(&dest, &output).map_err(|e| e.to_string())?;
    
    if let Ok(conn) = rusqlite::Connection::open(&db_path) {
        let _ = auth::log_audit_event(
            &conn, &session.user_id, "DATABASE_BACKUP", "SYSTEM", None, Some(&dest.to_string_lossy())
        );
    }
    Ok(dest.to_string_lossy().to_string())
}

#[tauri::command]
async fn mirror_backup_to_external(
    app: AppHandle,
    external_folder: String,
    state: tauri::State<'_, std::sync::Arc<tokio::sync::Mutex<auth::AppState>>>
) -> Result<String, String> {
    let session = auth::require_auth(&state).await?;
    let target_dir = PathBuf::from(&external_folder);
    if !target_dir.exists() {
        return Err("The selected USB / external folder does not exist or the drive is disconnected.".to_string());
    }
    if !target_dir.is_dir() {
        return Err("The specified destination is not a valid directory.".to_string());
    }

    // Find the latest encrypted backup in local backups dir
    let backups_dir = get_backups_dir(&app)?;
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

    backup_entries.sort_by(|a, b| {
        let ma = std::fs::metadata(a).and_then(|m| m.modified()).ok();
        let mb = std::fs::metadata(b).and_then(|m| m.modified()).ok();
        mb.cmp(&ma)
    });

    let latest_backup = backup_entries.first()
        .ok_or_else(|| "No existing backups found to mirror. Please run an encrypted backup first.".to_string())?;

    let file_name = latest_backup.file_name()
        .ok_or_else(|| "Invalid backup file name".to_string())?;

    let dest_path = target_dir.join(file_name);
    std::fs::copy(latest_backup, &dest_path)
        .map_err(|e| format!("Failed to copy backup to external storage: {}", e))?;

    if let Ok(db_p) = get_db_path(&app) {
        if let Ok(conn) = rusqlite::Connection::open(&db_p) {
            let _ = auth::log_audit_event(
                &conn, &session.user_id, "DATABASE_MIRROR_USB", "SYSTEM", None, Some(&dest_path.to_string_lossy())
            );
        }
    }

    eprintln!("[BACKUP-MIRROR] Successfully mirrored backup to external storage: {:?}", dest_path);
    Ok(dest_path.to_string_lossy().to_string())
}

#[tauri::command]
async fn restore_database(
    app: AppHandle,
    backup_path: String,
    recovery_key: String,
    state: tauri::State<'_, std::sync::Arc<tokio::sync::Mutex<auth::AppState>>>
) -> Result<String, String> {
    let session = auth::require_auth(&state).await?;
    let backup_file = PathBuf::from(&backup_path);
    if !backup_file.exists() { return Err("Backup file does not exist".to_string()); }
    
    let backup_data = std::fs::read(&backup_file).map_err(|e| format!("Failed to read backup: {}", e))?;
    let db_bytes = decrypt_backup_bytes(&backup_data, &recovery_key)?;
    
    // Write decrypted to sandboxed temp directory (NEVER write unverified temp to user's folder)
    let temp_dir = get_sandboxed_temp_dir()?;
    let temp_db = temp_dir.join(format!("restore_verify_{}.tmp", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_millis()));
    std::fs::write(&temp_db, &db_bytes).map_err(|e| e.to_string())?;
    
    // Rigorous Deep Verification of Restored Database against Fake/Trojan DB Attacks
    let validation_result: Result<(), String> = (|| {
        let conn = rusqlite::Connection::open(&temp_db).map_err(|e| format!("Failed to open restored database: {}", e))?;
        
        // 1. SQLite Low-Level Integrity Check
        {
            let mut stmt = conn.prepare("PRAGMA integrity_check").map_err(|e| format!("Integrity check failed: {}", e))?;
            let mut rows = stmt.query([]).map_err(|e| format!("Integrity check query failed: {}", e))?;
            if let Some(row) = rows.next().map_err(|e| format!("Integrity check row fetch failed: {}", e))? {
                let result: String = row.get(0).map_err(|e| format!("Integrity check result parse failed: {}", e))?;
                if result.to_lowercase() != "ok" {
                    return Err(format!("Backup file failed physical integrity check: {}", result));
                }
            }
        }

        // 2. Foreign Key Constraint Check
        {
            let mut stmt = conn.prepare("PRAGMA foreign_key_check").map_err(|e| format!("Foreign key check failed: {}", e))?;
            let mut rows = stmt.query([]).map_err(|e| format!("FK check query failed: {}", e))?;
            if rows.next().map_err(|e| format!("FK check fetch failed: {}", e))?.is_some() {
                return Err("Backup failed foreign key validation: orphaned or invalid relation records detected.".to_string());
            }
        }

        // 3. Core Schema & Required Tables Check (Defeat Fake / Trojan Database Attacks)
        let required_tables = [
            "users", "clients", "policies", "transactions", 
            "claims", "commissions", "settings", "audit_logs"
        ];
        for tbl in &required_tables {
            let mut stmt = conn.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?1")
                .map_err(|e| format!("Schema validation failed: {}", e))?;
            let exists: bool = stmt.exists([tbl]).map_err(|e| format!("Table check error: {}", e))?;
            if !exists {
                return Err(format!("Security Rejection: Backup database is missing mandatory table '{}'. This file is not a valid PelSure database.", tbl));
            }
        }

        // 4. Owner / Admin Account Existence Check
        {
            let mut stmt = conn.prepare("SELECT COUNT(*) FROM users WHERE active = 1 AND password_hash IS NOT NULL AND password_hash != ''")
                .map_err(|e| format!("User validation failed: {}", e))?;
            let count: i64 = stmt.query_row([], |r| r.get(0)).unwrap_or(0);
            if count == 0 {
                return Err("Security Rejection: Restored database contains no active owner/admin accounts. Restoration aborted to prevent account lockout.".to_string());
            }
        }

        Ok(())
    })();

    if let Err(err) = validation_result {
        // Securely zero out and delete the temporary file before exiting
        let zeros = vec![0u8; db_bytes.len()];
        let _ = std::fs::write(&temp_db, &zeros);
        let _ = std::fs::remove_file(&temp_db);
        return Err(err);
    }
    
    // 5. Create a PERMANENT Encrypted Pre-Restore Safety Snapshot of current DB (Never deleted!)
    let db_path = get_db_path(&app)?;
    let backups_dir = get_backups_dir(&app)?;
    let date_str = chrono::Local::now().format("%Y-%m-%d_%H-%M-%S");
    
    if db_path.exists() {
        if let Ok(current_bytes) = std::fs::read(&db_path) {
            let rescue_key_result = keyring::get_internal_rescue_key(&app)?;
            let raw_key = rescue_key_result.rescue_key;
            let salt = argon2::password_hash::SaltString::generate(&mut argon2::password_hash::rand_core::OsRng);
            let params = argon2::Params::new(65536, 3, 4, None).unwrap();
            let argon2_instance = argon2::Argon2::new(argon2::Algorithm::Argon2id, argon2::Version::V0x13, params);
            if let Ok(new_hash) = argon2_instance.hash_password(raw_key.as_bytes(), &salt) {
                if let Some(aes_key) = new_hash.hash {
                    let mut nonce_bytes = [0u8; 12];
                    argon2::password_hash::rand_core::OsRng.fill_bytes(&mut nonce_bytes);
                    let nonce = Nonce::from_slice(&nonce_bytes);
                    if let Ok(cipher) = Aes256Gcm::new_from_slice(aes_key.as_bytes()) {
                        if let Ok(ciphertext) = cipher.encrypt(nonce, current_bytes.as_ref()) {
                            let mut output = Vec::new();
                            output.extend_from_slice(b"BOSB");
                            output.push(salt.as_str().len() as u8);
                            output.extend_from_slice(salt.as_str().as_bytes());
                            output.extend_from_slice(&nonce_bytes);
                            output.extend_from_slice(&ciphertext);
                            let safety_file = backups_dir.join(format!("pelsure_pre_restore_bak_{}.db", date_str));
                            let _ = std::fs::write(&safety_file, &output);
                        }
                    }
                }
            }
        }
    }

    // 6. Atomically replace database and remove any obsolete encrypted or wal/shm files
    let enc_path = db_path.with_extension("db.enc");
    let _ = std::fs::remove_file(&enc_path);
    let _ = std::fs::remove_file(db_path.with_extension("db-wal"));
    let _ = std::fs::remove_file(db_path.with_extension("db-shm"));
    
    std::fs::rename(&temp_db, &db_path).map_err(|e| format!("Failed to replace database: {}", e))?;
    
    if let Ok(conn) = rusqlite::Connection::open(&db_path) {
        let _ = auth::log_audit_event(&conn, &session.user_id, "DATABASE_RESTORED", "SYSTEM", None, Some(&backup_path));
    }
    Ok("Database restored and verified successfully".to_string())
}

pub(crate) fn encrypt_database_at_rest_internal(app: &AppHandle) -> Result<(), String> {
    let db_path = get_db_path(app)?;
    if !db_path.exists() { return Ok(()); }
    
    // 1. Flush and truncate SQLite WAL file with verification to guarantee 0 data loss
    let wal_path = db_path.with_file_name(format!("{}-wal", db_path.file_name().and_then(|n| n.to_str()).unwrap_or("pelsure.db")));
    let shm_path = db_path.with_file_name(format!("{}-shm", db_path.file_name().and_then(|n| n.to_str()).unwrap_or("pelsure.db")));
    if wal_path.exists() {
        for _ in 0..6 {
            if let Ok(conn) = rusqlite::Connection::open(&db_path) {
                let _ = conn.busy_timeout(std::time::Duration::from_millis(5000));
                let _ = conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
                drop(conn);
            }
            if let Ok(meta) = std::fs::metadata(&wal_path) {
                if meta.len() == 0 {
                    let _ = std::fs::remove_file(&wal_path);
                    let _ = std::fs::remove_file(&shm_path);
                    break;
                }
            } else {
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(80));
        }
    }

    // 2. Verify physical integrity before sealing; auto-repair if malformed
    if db_repair::is_db_malformed(&db_path) {
        eprintln!("[ENCRYPTION-GUARD] Database anomaly detected before locking! Initiating automated repair...");
        let _ = db_repair::auto_repair_database(&db_path, app, false);
    }

    // 3. Read the database bytes
    let db_bytes = std::fs::read(&db_path).map_err(|e| e.to_string())?;
    
    // 4. Get hardware key (cached in-memory, 0ms)
    let rescue_key_result = keyring::get_internal_rescue_key(app)?;
    let raw_key = rescue_key_result.rescue_key;
    
    let output = encrypt_db_bytes(&db_bytes, &raw_key)?;
    let enc_path = db_path.with_extension("db.enc");
    std::fs::write(&enc_path, &output).map_err(|e| e.to_string())?;
    
    // 5. Encrypted vault snapshot saved safely to disk without zero-wiping live DB
    // Active SQLite connections on Windows cause file sharing violations if deleted in-process.

    Ok(())
}

pub(crate) fn encrypt_db_bytes(db_bytes: &[u8], raw_key: &str) -> Result<Vec<u8>, String> {
    let mut nonce_bytes = [0u8; 12];
    argon2::password_hash::rand_core::OsRng.fill_bytes(&mut nonce_bytes);
    let nonce = Nonce::from_slice(&nonce_bytes);

    use sha2::{Sha256, Digest};
    let mut hasher = Sha256::new();
    hasher.update(raw_key.as_bytes());
    hasher.update(&nonce_bytes);
    let aes_key: [u8; 32] = hasher.finalize().into();

    let cipher = Aes256Gcm::new_from_slice(&aes_key).map_err(|e| e.to_string())?;
    let ciphertext = cipher.encrypt(nonce, db_bytes).map_err(|e| e.to_string())?;

    let mut output = Vec::with_capacity(4 + 12 + ciphertext.len());
    output.extend_from_slice(b"BOS2");
    output.extend_from_slice(&nonce_bytes);
    output.extend_from_slice(&ciphertext);

    Ok(output)
}

pub(crate) fn decrypt_backup_bytes(backup_data: &[u8], recovery_key: &str) -> Result<Vec<u8>, String> {
    if backup_data.len() < 4 || &backup_data[0..4] != b"BOSB" {
        return Err("Security Violation: Invalid backup format or not an encrypted PelSure backup".to_string());
    }

    let salt_len = backup_data[4] as usize;
    if backup_data.len() < 5 + salt_len + 12 {
        return Err("Backup file is corrupted or truncated".to_string());
    }

    let salt_str = std::str::from_utf8(&backup_data[5..5 + salt_len]).map_err(|e| e.to_string())?;
    let salt = argon2::password_hash::SaltString::new(salt_str).map_err(|e| e.to_string())?;

    let params = argon2::Params::new(65536, 3, 4, None).unwrap();
    let argon2_instance = argon2::Argon2::new(argon2::Algorithm::Argon2id, argon2::Version::V0x13, params);
    let new_hash = argon2_instance.hash_password(recovery_key.as_bytes(), &salt).map_err(|e| e.to_string())?;
    let aes_key = new_hash.hash.ok_or("Failed to hash recovery key")?;

    let nonce_start = 5 + salt_len;
    let nonce_bytes = &backup_data[nonce_start..nonce_start + 12];
    let nonce = Nonce::from_slice(nonce_bytes);

    let cipher = Aes256Gcm::new_from_slice(aes_key.as_bytes()).map_err(|e| e.to_string())?;
    let ciphertext = &backup_data[nonce_start + 12..];

    cipher
        .decrypt(nonce, ciphertext)
        .map_err(|_| "Decryption failed. Incorrect Recovery Key or corrupted backup file.".to_string())
}

#[tauri::command]
async fn encrypt_database_at_rest(
    app: AppHandle,
    state: tauri::State<'_, std::sync::Arc<tokio::sync::Mutex<auth::AppState>>>
) -> Result<(), String> {
    let _session = auth::require_auth(&state).await?;
    encrypt_database_at_rest_internal(&app)
}

pub(crate) fn decrypt_db_bytes(enc_data: &[u8], raw_key: &str) -> Result<Vec<u8>, String> {
    if enc_data.len() < 16 {
        return Err("Invalid encrypted database format: file truncated".to_string());
    }

    if &enc_data[0..4] == b"BOS2" {
        // Fast v2 format (0.5 ms decrypt)
        let nonce_bytes = &enc_data[4..16];
        let nonce = Nonce::from_slice(nonce_bytes);

        use sha2::{Sha256, Digest};
        let mut hasher = Sha256::new();
        hasher.update(raw_key.as_bytes());
        hasher.update(nonce_bytes);
        let aes_key: [u8; 32] = hasher.finalize().into();

        let cipher = Aes256Gcm::new_from_slice(&aes_key).map_err(|e| e.to_string())?;
        let ciphertext = &enc_data[16..];

        cipher.decrypt(nonce, ciphertext).map_err(|_| "Decryption failed".to_string())
    } else if &enc_data[0..4] == b"BOSX" {
        // Legacy fallback format
        let salt_len = enc_data[4] as usize;
        if enc_data.len() < 5 + salt_len + 12 {
            return Err("Legacy encrypted database file truncated".to_string());
        }
        let salt_str = std::str::from_utf8(&enc_data[5..5+salt_len]).map_err(|e| e.to_string())?;
        let salt = argon2::password_hash::SaltString::new(salt_str).map_err(|e| e.to_string())?;

        let params = argon2::Params::new(65536, 3, 4, None).unwrap();
        let argon2_instance = argon2::Argon2::new(argon2::Algorithm::Argon2id, argon2::Version::V0x13, params);
        let new_hash = argon2_instance.hash_password(raw_key.as_bytes(), &salt).map_err(|e| e.to_string())?;
        let aes_key = new_hash.hash.ok_or("Failed to derive key")?;

        let nonce_start = 5 + salt_len;
        let nonce_bytes = &enc_data[nonce_start..nonce_start+12];
        let nonce = Nonce::from_slice(nonce_bytes);

        let cipher = Aes256Gcm::new_from_slice(aes_key.as_bytes()).map_err(|e| e.to_string())?;
        let ciphertext = &enc_data[nonce_start+12..];

        cipher.decrypt(nonce, ciphertext).map_err(|_| "Decryption failed".to_string())
    } else {
        Err("Unrecognized encrypted database format".to_string())
    }
}

#[tauri::command]
async fn decrypt_database_at_rest(
    app: AppHandle,
    state: tauri::State<'_, std::sync::Arc<tokio::sync::Mutex<auth::AppState>>>
) -> Result<(), String> {
    let _session = auth::require_auth(&state).await?;
    let db_path = get_db_path(&app)?;
    let enc_path = db_path.with_extension("db.enc");
    
    if !enc_path.exists() { return Ok(()); }
    
    let enc_data = std::fs::read(&enc_path).map_err(|e| format!("Failed to read encrypted db: {}", e))?;
    let rescue_key_result = keyring::get_internal_rescue_key(&app)?;
    let raw_key = rescue_key_result.rescue_key;

    let db_bytes = decrypt_db_bytes(&enc_data, &raw_key)?;
    
    std::fs::write(&db_path, &db_bytes).map_err(|e| e.to_string())?;
    let _ = std::fs::remove_file(&enc_path);
    
    Ok(())
}

#[tauri::command]
async fn list_backups(
    app: AppHandle,
    state: tauri::State<'_, std::sync::Arc<tokio::sync::Mutex<auth::AppState>>>
) -> Result<Vec<BackupFile>, String> {
    let _session = auth::require_auth(&state).await?;

    let backups_dir = get_backups_dir(&app)?;
    let mut backups = Vec::new();
    
    if let Ok(entries) = std::fs::read_dir(backups_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_file() && path.extension().map_or(false, |ext| ext == "db") {
                if let Ok(metadata) = entry.metadata() {
                    let created_at = metadata.modified()
                        .or_else(|_| metadata.created())
                        .map(|t| t.duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_secs())
                        .unwrap_or(0);
                        
                    backups.push(BackupFile {
                        filename: entry.file_name().to_string_lossy().to_string(),
                        size_bytes: metadata.len(),
                        created_at,
                    });
                }
            }
        }
    }
    
    backups.sort_by(|a, b| b.created_at.cmp(&a.created_at));
    Ok(backups)
}

#[tauri::command]
async fn cleanup_old_backups(
    app: AppHandle,
    keep_count: usize,
    state: tauri::State<'_, std::sync::Arc<tokio::sync::Mutex<auth::AppState>>>
) -> Result<(), String> {
    let _session = auth::require_auth(&state).await?;

    let backups_dir = get_backups_dir(&app)?;
    let mut backups = Vec::new();
    
    if let Ok(entries) = std::fs::read_dir(&backups_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_file() && path.extension().map_or(false, |ext| ext == "db") {
                let filename = entry.file_name().to_string_lossy().to_string();
                if filename.starts_with("pelsure_backup_") || filename.starts_with("pelsure_backup_") {
                    if let Ok(metadata) = entry.metadata() {
                        let created_at = metadata.modified()
                            .or_else(|_| metadata.created())
                            .map(|t| t.duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_secs())
                            .unwrap_or(0);
                        backups.push((path, created_at));
                    }
                }
            }
        }
    }
    
    backups.sort_by(|a, b| b.1.cmp(&a.1));
    
    if backups.len() > keep_count {
        for (path, _) in backups.into_iter().skip(keep_count) {
            let _ = std::fs::remove_file(path);
        }
    }
    Ok(())
}

#[tauri::command]
async fn check_and_heal_database(
    app: AppHandle,
    state: tauri::State<'_, std::sync::Arc<tokio::sync::Mutex<auth::AppState>>>
) -> Result<db_repair::RepairReport, String> {
    let _ = auth::require_auth(&state).await?;
    let db_path = get_db_path(&app)?;
    if !db_repair::is_db_malformed(&db_path) {
        return Ok(db_repair::RepairReport {
            success: true,
            tables_recovered: 0,
            rows_recovered: 0,
            strategy: "healthy_no_repair_needed".to_string(),
            message: "Database physical integrity is 100% verified.".to_string(),
        });
    }
    db_repair::auto_repair_database(&db_path, &app, false)
}

#[tauri::command]
async fn fetch_gov_registry(
    url: String, 
    user_agent: Option<String>,
    auth_state: tauri::State<'_, std::sync::Arc<tokio::sync::Mutex<auth::AppState>>>,
) -> Result<String, String> {
    let _ = auth::require_auth(&auth_state).await?;
    if !url.starts_with("https://") {
        return Err("Only HTTPS registry endpoints are permitted".to_string());
    }

    // Security Guard: Prohibit control characters, spaces, quotes, and newlines in registry URLs
    if url.contains(['\r', '\n', '\0', '\t', ' ', '"', '\'']) {
        return Err("Security Violation: URL contains invalid whitespace or control characters".to_string());
    }

    let host = if let Some(stripped) = url.strip_prefix("https://") {
        stripped.split(&['/', '?', ':', '#'][..]).next().unwrap_or("").to_lowercase()
    } else {
        return Err("Only HTTPS registry endpoints are permitted".to_string());
    };

    let is_allowed = host == "openstreetmap.org"
        || host.ends_with(".openstreetmap.org")
        || host == "open-meteo.com"
        || host.ends_with(".open-meteo.com")
        || host.ends_with(".gov")
        || host.ends_with(".gov.uk")
        || host.ends_with(".gov.my")
        || host.ends_with(".gov.sg")
        || host.ends_with(".onemap.gov.sg");

    if !is_allowed {
        return Err("Security Violation: Domain is not an authorized government or geospatial registry".to_string());
    }

    let raw_ua = user_agent.unwrap_or_else(|| "PelSure/2.4.0 (compliance@pelsure.internal)".to_string());
    let ua = raw_ua.replace(['\r', '\n', '\0', '"', '\''], "");
    let curl_bin = if cfg!(target_os = "windows") { "curl.exe" } else { "curl" };

    let output = std::process::Command::new(curl_bin)
        .arg("-s")
        .arg("-L")
        .arg("--max-time")
        .arg("10")
        .arg("-H")
        .arg(format!("User-Agent: {}", ua))
        .arg(&url)
        .output()
        .map_err(|e| format!("Failed to execute curl: {}", e))?;

    if !output.status.success() {
        return Err(format!("curl error: {}", String::from_utf8_lossy(&output.stderr)));
    }

    String::from_utf8(output.stdout).map_err(|e| format!("Invalid UTF-8: {}", e))
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct DodoVerificationResult {
    pub valid: bool,
    pub license_key: String,
    pub instance_id: String,
    pub provider: String,
    pub expires_at: Option<String>,
}

#[tauri::command]
async fn verify_dodo_license_backend(
    license_key: String,
    hardware_id: String,
) -> Result<DodoVerificationResult, String> {
    let clean_key = license_key.trim();
    if clean_key.len() < 8 {
        return Err("License key must be at least 8 characters.".to_string());
    }

    fn curl_post_json(url: &str, json_body: &str) -> Option<String> {
        use std::io::Write;
        let curl_bin = if cfg!(target_os = "windows") { "curl.exe" } else { "curl" };
        let mut cmd = std::process::Command::new(curl_bin);

        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x08000000;
            cmd.creation_flags(CREATE_NO_WINDOW);
        }

        cmd.arg("-s")
            .arg("-L")
            .arg("--max-time").arg("10")
            .arg("-H").arg("Content-Type: application/json")
            .arg("-H").arg("Accept: application/json")
            .arg("-d").arg("@-")
            .arg(url)
            .stdin(std::process::Stdio::piped())
            .stdout(std::process::Stdio::piped())
            .stderr(std::process::Stdio::piped());

        if let Ok(mut child) = cmd.spawn() {
            if let Some(mut stdin) = child.stdin.take() {
                let _ = stdin.write_all(json_body.as_bytes());
            }
            if let Ok(output) = child.wait_with_output() {
                return Some(String::from_utf8_lossy(&output.stdout).to_string());
            }
        }
        None
    }

    let payload = serde_json::json!({
        "license_key": clean_key,
        "name": hardware_id
    }).to_string();

    let endpoints = [
        ("https://live.dodopayments.com/licenses/activate", "https://live.dodopayments.com/licenses/validate", "dodopayments"),
        ("https://test.dodopayments.com/licenses/activate", "https://test.dodopayments.com/licenses/validate", "dodopayments_sandbox"),
    ];

    for (activate_url, validate_url, provider) in endpoints {
        if let Some(stdout_str) = curl_post_json(activate_url, &payload) {
            if let Ok(val) = serde_json::from_str::<serde_json::Value>(&stdout_str) {
                if val.get("id").is_some() || val.get("status") == Some(&serde_json::json!("active")) {
                    let instance_id = val.get("id").and_then(|v| v.as_str()).unwrap_or(&hardware_id).to_string();
                    let exp = val.get("expires_at").and_then(|v| v.as_str()).map(|s| s.to_string());
                    bplugin::save_hardware_lease(clean_key, &hardware_id);
                    return Ok(DodoVerificationResult {
                        valid: true,
                        license_key: clean_key.to_string(),
                        instance_id,
                        provider: provider.to_string(),
                        expires_at: exp,
                    });
                }
            }
        }

        let val_payload = serde_json::json!({ "license_key": clean_key }).to_string();
        if let Some(v_str) = curl_post_json(validate_url, &val_payload) {
            if let Ok(v_val) = serde_json::from_str::<serde_json::Value>(&v_str) {
                if v_val.get("valid") == Some(&serde_json::json!(true)) {
                    bplugin::save_hardware_lease(clean_key, &hardware_id);
                    return Ok(DodoVerificationResult {
                        valid: true,
                        license_key: clean_key.to_string(),
                        instance_id: hardware_id,
                        provider: provider.to_string(),
                        expires_at: v_val.get("expires_at").and_then(|v| v.as_str()).map(|s| s.to_string()),
                    });
                }
            }
        }
    }

    Err("Activation Failed: Invalid license key, device activation limit reached, or network connection unavailable.".to_string())
}

#[tauri::command]
async fn download_bplugin_file_native(
    url: String,
    auth_state: tauri::State<'_, std::sync::Arc<tokio::sync::Mutex<auth::AppState>>>,
) -> Result<String, String> {
    let _ = auth::require_auth(&auth_state).await?;
    let clean_url = url.trim();
    if !clean_url.starts_with("https://pelsure.peltelldesignco.com/") {
        return Err("Security Rejection: Only official PelSure repository downloads from pelsure.peltelldesignco.com are allowed.".to_string());
    }

    let curl_bin = if cfg!(target_os = "windows") { "curl.exe" } else { "curl" };
    let mut cmd = std::process::Command::new(curl_bin);

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    cmd.arg("-s")
        .arg("-L")
        .arg("-f")
        .arg("--max-time").arg("60")
        .arg(clean_url)
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped());

    let output = cmd.output().map_err(|e| format!("Failed to invoke secure downloader: {}", e))?;
    if !output.status.success() {
        return Err("Failed to download file from PelSure repository.".to_string());
    }

    let payload = String::from_utf8(output.stdout).map_err(|e| format!("Invalid downloaded payload: {}", e))?;
    if payload.trim().is_empty() {
        return Err("Downloaded payload was empty.".to_string());
    }

    Ok(payload)
}

#[tauri::command]
async fn decrypt_and_activate_bplugin(
    raw_file_text: String,
    license_key: Option<String>,
    hardware_id: String,
    state: tauri::State<'_, bplugin::SharedBpluginState>,
    auth_state: tauri::State<'_, std::sync::Arc<tokio::sync::Mutex<auth::AppState>>>,
) -> Result<bplugin::BpluginActivationResult, String> {
    let _ = auth::require_auth(&auth_state).await?;
    bplugin::decrypt_and_verify_bplugin_bytes(&raw_file_text, license_key.as_deref(), &hardware_id, &state)
}

#[tauri::command]
async fn reconstruct_schedule_pro(
    raw_text: String,
    state: tauri::State<'_, bplugin::SharedBpluginState>,
    auth_state: tauri::State<'_, std::sync::Arc<tokio::sync::Mutex<auth::AppState>>>,
) -> Result<String, String> {
    let _ = auth::require_auth(&auth_state).await?;
    bplugin::reconstruct_schedule_native(&raw_text, &state)
}

#[tauri::command]
async fn get_pro_engine_status(
    state: tauri::State<'_, bplugin::SharedBpluginState>,
    auth_state: tauri::State<'_, std::sync::Arc<tokio::sync::Mutex<auth::AppState>>>,
) -> Result<bplugin::BpluginState, String> {
    let _ = auth::require_auth(&auth_state).await?;
    let s = state.lock().map_err(|e| e.to_string())?;
    Ok(s.clone())
}

#[tauri::command]
async fn lock_pro_engine(
    state: tauri::State<'_, bplugin::SharedBpluginState>,
    auth_state: tauri::State<'_, std::sync::Arc<tokio::sync::Mutex<auth::AppState>>>,
) -> Result<(), String> {
    let _ = auth::require_auth(&auth_state).await?;
    let mut s = state.lock().map_err(|e| e.to_string())?;
    s.is_unlocked = false;
    s.edition = None;
    s.addon_id = None;
    Ok(())
}

#[derive(serde::Serialize, serde::Deserialize, Debug)]
pub struct OllamaProxyResponse {
    pub ok: bool,
    pub status: u16,
    pub body: String,
}

fn parse_curl_http_output(raw: &str) -> (u16, String) {
    if let Some(pos) = raw.find("\r\n\r\n") {
        let headers = &raw[..pos];
        let body = &raw[pos + 4..];
        let status = headers
            .lines()
            .next()
            .and_then(|line| {
                let parts: Vec<&str> = line.split_whitespace().collect();
                if parts.len() >= 2 {
                    parts[1].parse::<u16>().ok()
                } else {
                    None
                }
            })
            .unwrap_or(200);
        (status, body.to_string())
    } else if let Some(pos) = raw.find("\n\n") {
        let headers = &raw[..pos];
        let body = &raw[pos + 2..];
        let status = headers
            .lines()
            .next()
            .and_then(|line| {
                let parts: Vec<&str> = line.split_whitespace().collect();
                if parts.len() >= 2 {
                    parts[1].parse::<u16>().ok()
                } else {
                    None
                }
            })
            .unwrap_or(200);
        (status, body.to_string())
    } else {
        (200, raw.to_string())
    }
}

#[tauri::command]
async fn probe_ollama_status() -> Result<String, String> {
    let curl_bin = if cfg!(target_os = "windows") { "curl.exe" } else { "curl" };
    let mut cmd = std::process::Command::new(curl_bin);

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let output = cmd
        .arg("-s")
        .arg("--max-time")
        .arg("3")
        .arg("-H")
        .arg("Origin: http://localhost")
        .arg("http://127.0.0.1:11434/api/tags")
        .output()
        .map_err(|e| format!("Failed to execute curl: {}", e))?;

    if !output.status.success() {
        return Err("Ollama unreachable on port 11434".to_string());
    }

    let text = String::from_utf8_lossy(&output.stdout).to_string();
    if text.trim().is_empty() || text.contains("403 Forbidden") {
        return Err("Ollama returned empty or forbidden response".to_string());
    }

    Ok(text)
}

#[tauri::command]
async fn proxy_ollama_call(
    url: String,
    method: Option<String>,
    body: Option<String>,
) -> Result<OllamaProxyResponse, String> {
    if !url.starts_with("http://127.0.0.1:11434") && !url.starts_with("http://localhost:11434") {
        return Err("Security Rejection: Proxy only routes to local Ollama (11434)".to_string());
    }

    let curl_bin = if cfg!(target_os = "windows") { "curl.exe" } else { "curl" };
    let method_str = method.unwrap_or_else(|| "GET".to_string()).to_uppercase();

    let mut cmd = std::process::Command::new(curl_bin);

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    cmd.arg("-s")
        .arg("-i")
        .arg("--max-time")
        .arg("180")
        .arg("-X")
        .arg(&method_str)
        .arg("-H")
        .arg("Origin: http://localhost")
        .arg("-H")
        .arg("Content-Type: application/json");

    if let Some(ref b) = body {
        use std::io::Write;
        cmd.arg("-d").arg("@-");
        cmd.arg(&url);
        cmd.stdin(std::process::Stdio::piped());
        cmd.stdout(std::process::Stdio::piped());
        cmd.stderr(std::process::Stdio::piped());

        let mut child = cmd.spawn().map_err(|e| format!("Failed to spawn curl: {}", e))?;
        if let Some(mut stdin) = child.stdin.take() {
            let _ = stdin.write_all(b.as_bytes());
        }
        let output = child.wait_with_output().map_err(|e| format!("Curl execution error: {}", e))?;
        let raw_out = String::from_utf8_lossy(&output.stdout).to_string();
        let (status, body_part) = parse_curl_http_output(&raw_out);
        Ok(OllamaProxyResponse {
            ok: status >= 200 && status < 300,
            status,
            body: body_part,
        })
    } else {
        cmd.arg(&url);
        let output = cmd.output().map_err(|e| format!("Failed to execute curl: {}", e))?;
        let raw_out = String::from_utf8_lossy(&output.stdout).to_string();
        let (status, body_part) = parse_curl_http_output(&raw_out);
        Ok(OllamaProxyResponse {
            ok: status >= 200 && status < 300,
            status,
            body: body_part,
        })
    }
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct UpdateCheckInfo {
    pub available: bool,
    pub current_version: String,
    pub latest_version: Option<String>,
    pub release_date: Option<String>,
    pub release_notes: Option<String>,
}

#[tauri::command]
async fn check_for_updates(app: AppHandle) -> Result<UpdateCheckInfo, String> {
    use tauri_plugin_updater::UpdaterExt;
    let current_version = app.package_info().version.to_string();
    
    let updater = match app.updater() {
        Ok(u) => u,
        Err(e) => {
            return Ok(UpdateCheckInfo {
                available: false,
                current_version,
                latest_version: None,
                release_date: None,
                release_notes: Some(format!("Updater offline: {}", e)),
            });
        }
    };

    match updater.check().await {
        Ok(Some(update)) => Ok(UpdateCheckInfo {
            available: true,
            current_version,
            latest_version: Some(update.version.clone()),
            release_date: update.date.map(|d| d.to_string()),
            release_notes: update.body.clone(),
        }),
        Ok(None) => Ok(UpdateCheckInfo {
            available: false,
            current_version,
            latest_version: None,
            release_date: None,
            release_notes: None,
        }),
        Err(e) => Ok(UpdateCheckInfo {
            available: false,
            current_version,
            latest_version: None,
            release_date: None,
            release_notes: Some(format!("Could not reach update server: {}", e)),
        }),
    }
}

#[tauri::command]
async fn install_update_and_restart(app: AppHandle) -> Result<String, String> {
    use tauri_plugin_updater::UpdaterExt;
    let updater = app.updater().map_err(|e| format!("Updater unavailable: {}", e))?;
    let update = match updater.check().await {
        Ok(Some(u)) => u,
        Ok(None) => return Err("No update currently available".to_string()),
        Err(e) => return Err(format!("Failed to retrieve update manifest: {}", e)),
    };

    let app_handle = app.clone();
    let mut downloaded: u64 = 0;

    update.download_and_install(
        move |chunk_len, total_len| {
            downloaded += chunk_len as u64;
            let percent = match total_len {
                Some(total) if total > 0 => ((downloaded as f64 / total as f64) * 100.0) as u32,
                _ => 0,
            };
            let _ = app_handle.emit("pelsure:update_download_progress", serde_json::json!({
                "downloaded": downloaded,
                "total": total_len,
                "percent": percent
            }));
        },
        || {
            // download finished
        }
    ).await.map_err(|e| format!("Download and install failed: {}", e))?;

    app.restart();
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let bplugin_state = bplugin::create_shared_bplugin_state();
    tauri::Builder::default()
        .manage(bplugin_state)
        .manage(std::sync::Arc::new(tokio::sync::Mutex::new(auth::AppState { session: None, failed_attempts: 0, lockout_until: 0 })))
        .setup(|app| {
            // 0. Crash Recovery / Startup Self-Healing: Check if unencrypted DB is lying on disk from an abrupt close/crash
            let app_handle = app.handle().clone();
            if let Ok(db_path) = get_db_path(&app_handle) {
                if db_path.exists() {
                    // CRITICAL: Always clean up stale WAL stubs BEFORE any health check
                    db_repair::cleanup_stale_wal(&db_path);
                    if db_repair::is_db_malformed(&db_path) {
                        eprintln!("[BOOT-HEALING] Detected malformed database on startup! Self-healing...");
                        let _ = db_repair::auto_repair_database(&db_path, &app_handle, false);
                    }
                    let has_owner = if let Ok(conn) = rusqlite::Connection::open(&db_path) {
                        let count: i64 = conn.query_row(
                            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='users'",
                            [],
                            |r| r.get(0),
                        ).unwrap_or(0);
                        if count > 0 {
                            let user_count: i64 = conn.query_row(
                                "SELECT COUNT(*) FROM users WHERE active = 1 AND password_hash IS NOT NULL AND password_hash != ''",
                                [],
                                |r| r.get(0),
                            ).unwrap_or(0);
                            user_count > 0
                        } else {
                            false
                        }
                    } else {
                        false
                    };

                    let _ = has_owner;
                }
            }

            // Docling background Python server disabled in base build (governed by external .bplugin vault)

            // Native unthrottled background heartbeat for email and lead ingestion (90s healthy polling)
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                let mut interval = tokio::time::interval(tokio::time::Duration::from_secs(90));
                loop {
                    interval.tick().await;
                    let _ = handle.emit("pelsure:background_tick", ());
                }
            });

            // Auto-configure Windows User environment variable OLLAMA_ORIGINS to allow tauri.localhost permanently
            #[cfg(target_os = "windows")]
            {
                use std::os::windows::process::CommandExt;
                const CREATE_NO_WINDOW: u32 = 0x08000000;
                let _ = std::process::Command::new("powershell")
                    .args([
                        "-NoProfile",
                        "-NonInteractive",
                        "-WindowStyle",
                        "Hidden",
                        "-Command",
                        "if ([System.Environment]::GetEnvironmentVariable('OLLAMA_ORIGINS', 'User') -ne '*') { [System.Environment]::SetEnvironmentVariable('OLLAMA_ORIGINS', '*', 'User') }"
                    ])
                    .creation_flags(CREATE_NO_WINDOW)
                    .spawn();
            }

            // Guarantee embedded WhatsApp child webview is strictly hidden off-screen on app launch
            if let Some(wv) = app.get_webview("whatsapp") {
                let _ = wv.set_position(tauri::LogicalPosition::new(-10000.0, -10000.0));
                let _ = wv.set_size(tauri::LogicalSize::new(1.0, 1.0));
                let _ = wv.hide();
            }

            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { .. } = event {
                let handle = window.app_handle().clone();
                if let Ok(db_path) = get_db_path(&handle) {
                    if db_path.exists() {
                        if let Ok(conn) = rusqlite::Connection::open(&db_path) {
                            let _ = conn.busy_timeout(std::time::Duration::from_millis(5000));
                            let _ = conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
                            let count: i64 = conn.query_row(
                                "SELECT COUNT(*) FROM users WHERE active = 1 AND password_hash IS NOT NULL AND password_hash != ''",
                                [],
                                |r| r.get(0)
                            ).unwrap_or(0);
                            drop(conn);
                            let wal_path = db_path.with_file_name(format!("{}-wal", db_path.file_name().and_then(|n| n.to_str()).unwrap_or("pelsure.db")));
                            if let Ok(meta) = std::fs::metadata(&wal_path) {
                                if meta.len() == 0 {
                                    let _ = std::fs::remove_file(&wal_path);
                                    let shm_path = db_path.with_file_name(format!("{}-shm", db_path.file_name().and_then(|n| n.to_str()).unwrap_or("pelsure.db")));
                                    let _ = std::fs::remove_file(&shm_path);
                                }
                            }
                            if count > 0 {
                                let _ = encrypt_database_at_rest_internal(&handle);
                            }
                        }
                    }
                }
            }
        })
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.show();
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_sql::Builder::default().build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            greet,
            open_folder,
            parse_pdf_backend,
            ocr_sharp_tesseract_backend,
            check_ocr_binaries_backend,
            parse_docling_backend,
            backup_database,
            mirror_backup_to_external,
            restore_database,
            list_backups,
            cleanup_old_backups,
            encrypt_database_at_rest,
            decrypt_database_at_rest,
            check_and_heal_database,
            auth::check_owner_exists,
            auth::create_owner,
            auth::login,
            auth::login_guest,
            auth::logout,
            auth::touch_session,
            auth::check_session,
            auth::change_password,
            auth::forgot_password,
            auth::reset_auth,
            auth::verify_audit_integrity,
            auth::lock_session,
            keyring::check_hardware_vault_status,
            keyring::seal_or_verify_hardware_vault,
            keyring::export_emergency_rescue_key,
            keyring::vault_store_secret,
            keyring::vault_get_secret,
            keyring::save_hardware_config_vault,
            keyring::load_hardware_config_vault,
            test_imap_connection,
            sync_inbound_emails,
            send_native_notification,
            focus_app_window,
            fetch_gov_registry,
            verify_dodo_license_backend,
            download_bplugin_file_native,
            open_external_url,
            decrypt_and_activate_bplugin,
            reconstruct_schedule_pro,
            get_pro_engine_status,
            lock_pro_engine,
            probe_ollama_status,
            proxy_ollama_call,
            check_for_updates,
            install_update_and_restart,
            set_embedded_whatsapp_bounds,
            set_embedded_whatsapp_zoom,
            hide_embedded_whatsapp,
            focus_embedded_whatsapp,
            navigate_embedded_whatsapp,
            reload_embedded_whatsapp,
            eval_embedded_whatsapp
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}


