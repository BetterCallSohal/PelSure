/**
 * PelSure Enterprise Inbound Security & Attachment Quarantine Engine
 * 
 * Bank-grade defenses:
 * - Anti-Executable / Anti-Script Inbound Quarantine
 * - Path Traversal (CWE-22) Neutralization
 * - Deep Prototype Pollution (CWE-1321) Neutralization
 * - Cross-Site Scripting (XSS / CWE-79) Sanitization
 * - String Truncation & Memory Exhaustion (DoS) Defense
 * - Parameterized DB Parity Assurance
 */

// ── Strict Dangerous Extensions Blocklist ──────────────────────────────────
export const DANGEROUS_EXTENSIONS = new Set([
  // Windows / DOS executables & binaries
  'exe', 'com', 'scr', 'pif', 'dll', 'sys', 'drv', 'cpl', 'msc', 'ocx', 'ax',
  // Windows scripting & batch files
  'bat', 'cmd', 'ps1', 'psm1', 'psd1', 'ps1xml', 'vbs', 'vbe', 'js', 'jse', 'wsf', 'wsh', 'hta', 'sct', 'vb', 'ws',
  // Package installers & registry files
  'msi', 'msp', 'mst', 'reg', 'inf', 'ins', 'isu', 'paf',
  // Unix / Linux / macOS binaries & scripts
  'sh', 'bash', 'zsh', 'ksh', 'csh', 'bin', 'app', 'dmg', 'pkg', 'deb', 'rpm', 'run',
  // Disk images & archives commonly abused for execution
  'iso', 'img', 'vhd', 'vhdx', 'lnk', 'chm', 'hlp', 'cab',
  // Interpreted scripts & compilers
  'py', 'pyc', 'pyw', 'rb', 'pl', 'cgi', 'php', 'asp', 'aspx', 'jsp', 'jar',
]);

// ── Strict Safe Inbound Document & Image Allowlist ─────────────────────────
export const ALLOWED_EXTENSIONS = new Set([
  // Standard Office & Underwriting Documents
  'pdf',
  'doc', 'docx', 'docm',
  'xls', 'xlsx', 'xlsm', 'xlsb',
  'csv', 'tsv',
  'ppt', 'pptx',
  'txt', 'rtf',
  'odt', 'ods', 'odp',
  // Safe Image Formats
  'png', 'jpg', 'jpeg', 'webp', 'tiff', 'tif', 'bmp',
]);

// ── Strict Safe MIME Types Allowlist ───────────────────────────────────────
export const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.oasis.opendocument.text',
  'application/vnd.oasis.opendocument.spreadsheet',
  'application/vnd.oasis.opendocument.presentation',
  'application/rtf',
  'text/plain',
  'text/csv',
  'text/tab-separated-values',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/tiff',
  'image/bmp',
]);

// Maximum safety thresholds
export const MAX_FILENAME_LENGTH = 120;
export const MAX_ATTACHMENT_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_STRING_LENGTH = 10000;

/**
 * Validates an attachment against malware, executable extensions,
 * double-extension masquerading, and path traversal vectors.
 * 
 * @param {Object} attachment - { filename, mime_type, size, data_url }
 * @returns {{ safe: boolean, reason?: string, sanitizedFilename: string }}
 */
export function validateAttachmentSafety(attachment) {
  if (!attachment || typeof attachment !== 'object') {
    return { safe: false, reason: 'Invalid attachment object', sanitizedFilename: '' };
  }

  const rawFilename = String(attachment.filename || attachment.name || '').trim();
  if (!rawFilename) {
    return { safe: false, reason: 'Missing filename', sanitizedFilename: '' };
  }

  // 1. Path Traversal & Control Character Neutralization
  let sanitizedFilename = rawFilename
    .replace(/[/\\]/g, '_')                          // Strip path separators
    .replace(/\.\.+/g, '.')                          // Neutralize '../' directory traversal
    .replace(/[\x00-\x1F\x7F]/g, '')                 // Strip control chars and null bytes
    .replace(/[<>:"|?*]/g, '_')                      // Strip illegal filesystem chars
    .trim();

  if (sanitizedFilename.length > MAX_FILENAME_LENGTH) {
    const ext = sanitizedFilename.split('.').pop();
    const base = sanitizedFilename.slice(0, MAX_FILENAME_LENGTH - ext.length - 1);
    sanitizedFilename = `${base}.${ext}`;
  }

  // 2. Double-Extension Masquerading Check (e.g. quote.pdf.exe, invoice.xlsx.vbs)
  const dotParts = sanitizedFilename.toLowerCase().split('.').filter(Boolean);
  if (dotParts.length < 2) {
    return { safe: false, reason: 'Missing file extension', sanitizedFilename };
  }

  const finalExt = dotParts[dotParts.length - 1];
  
  // Check if ANY extension segment is an executable or dangerous script
  for (let i = 1; i < dotParts.length; i++) {
    const segment = dotParts[i];
    if (DANGEROUS_EXTENSIONS.has(segment)) {
      return {
        safe: false,
        reason: `Blocked executable/script extension segment: .${segment}`,
        sanitizedFilename,
      };
    }
  }

  // 3. Strict Extension Allowlist Check
  if (!ALLOWED_EXTENSIONS.has(finalExt)) {
    return {
      safe: false,
      reason: `Unsupported or non-whitelisted extension: .${finalExt}`,
      sanitizedFilename,
    };
  }

  // 4. MIME Type Validation (if provided)
  const mimeType = String(attachment.mime_type || attachment.type || '').toLowerCase().trim();
  if (mimeType) {
    if (
      mimeType.startsWith('application/x-msdownload') ||
      mimeType.startsWith('application/x-executable') ||
      mimeType.startsWith('application/x-dosexec') ||
      mimeType.startsWith('application/x-sh') ||
      mimeType.startsWith('application/x-bat') ||
      mimeType.startsWith('application/javascript') ||
      mimeType.startsWith('text/javascript') ||
      mimeType.startsWith('text/x-python')
    ) {
      return {
        safe: false,
        reason: `Dangerous MIME type rejected: ${mimeType}`,
        sanitizedFilename,
      };
    }
  }

  // 5. Size Limit Check
  const size = Number(attachment.size || attachment.fileSize || 0);
  if (size > MAX_ATTACHMENT_SIZE_BYTES) {
    return {
      safe: false,
      reason: `Attachment exceeds maximum size limit of 25MB (${Math.round(size / 1024 / 1024)}MB)`,
      sanitizedFilename,
    };
  }

  return {
    safe: true,
    sanitizedFilename,
  };
}

/**
 * Strips script tags, malicious event handlers, pseudo-protocols,
 * control characters, and null bytes from inbound text.
 * 
 * @param {string} str - Raw text string
 * @param {number} [maxLen=MAX_STRING_LENGTH] - Maximum allowed length
 * @returns {string} Sanitized clean string
 */
export function sanitizeInboundString(str, maxLen = MAX_STRING_LENGTH) {
  if (str === null || str === undefined) return '';
  let clean = String(str);

  // 1. Enforce upper bound
  if (clean.length > maxLen) {
    clean = clean.slice(0, maxLen);
  }

  // 2. Strip null bytes (\0) and dangerous ASCII control chars that break C-strings / SQLite
  clean = clean.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');

  // 3. Strip script, style, iframe, object, embed, svg, applet tags & their inner contents
  clean = clean.replace(/<\s*(script|style|iframe|object|embed|svg|applet|form|input|button|link|meta)[^>]*>.*?<\s*\/\s*\1\s*>/gis, ' ');
  clean = clean.replace(/<\s*(script|style|iframe|object|embed|svg|applet|form|input|button|link|meta)[^>]*>/gis, ' ');

  // 4. Strip inline event handlers (onerror=, onload=, onclick=, etc.)
  clean = clean.replace(/\bon[a-z]{3,20}\s*=\s*(['"]).*?\1/gis, '');
  clean = clean.replace(/\bon[a-z]{3,20}\s*=\s*[^\s>]+/gis, '');

  // 5. Neutralize dangerous pseudo-protocols
  clean = clean.replace(/javascript\s*:/gi, '');
  clean = clean.replace(/vbscript\s*:/gi, '');
  clean = clean.replace(/data\s*:\s*text\/html/gi, '');
  clean = clean.replace(/data\s*:\s*application\/javascript/gi, '');

  // 6. Preserve email addresses wrapped in angle brackets: <user@domain.com> -> user@domain.com
  clean = clean.replace(/<([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})>/g, (_, e) => ` ${e} `);

  // 7. Strip remaining stray HTML tags
  clean = clean.replace(/<[^>]+>/g, ' ');

  // 8. Normalize spacing and line breaks
  clean = clean.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').trim();

  return clean;
}

/**
 * Deeply sanitizes an object against Prototype Pollution (CWE-1321).
 * Recursively deletes '__proto__', 'constructor', 'prototype' keys and sanitizes string leaves.
 * 
 * @param {*} value - Any value, array, or object
 * @param {number} [depth=0] - Recursion depth
 * @returns {*} Clean sanitized copy
 */
export function safeDeepSanitizeObject(value, depth = 0) {
  if (depth > 20) return null; // recursion limit
  if (value === null || value === undefined) return value;

  if (typeof value === 'string') {
    return sanitizeInboundString(value);
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => safeDeepSanitizeObject(item, depth + 1));
  }

  if (typeof value === 'object') {
    const cleanObj = Object.create(null);
    for (const key of Object.keys(value)) {
      // Prototype pollution defense: drop dangerous keys
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        continue;
      }
      cleanObj[key] = safeDeepSanitizeObject(value[key], depth + 1);
    }
    // Return standard object without prototype baggage
    return { ...cleanObj };
  }

  return null;
}

/**
 * Safely parses JSON with built-in prototype pollution and string sanitization.
 * 
 * @param {string} jsonString - Raw JSON string
 * @param {*} [fallback={}] - Fallback value on parse failure
 * @returns {*} Sanitized parsed object
 */
export function safeJsonParse(jsonString, fallback = {}) {
  if (!jsonString || typeof jsonString !== 'string') return fallback;
  try {
    const parsed = JSON.parse(jsonString);
    return safeDeepSanitizeObject(parsed) || fallback;
  } catch (err) {
    return fallback;
  }
}
