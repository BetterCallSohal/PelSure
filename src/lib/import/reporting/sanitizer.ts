/**
 * Enterprise Security: CSV Injection Protection
 * 
 * If a cell value starts with =, +, -, or @, it can execute as a formula in Excel.
 * This function prefixes such strings with a single quote to neutralize them.
 */
export function sanitizeCsvField(value: any): string {
  if (value === null || value === undefined) return "";
  
  const str = String(value);
  
  if (/^[=+\-@]/.test(str)) {
    return "'" + str;
  }
  
  return str;
}

/**
 * Sanitizes an entire row object before it is exported to CSV/XLSX
 */
export function sanitizeCsvRow(row: Record<string, any>): Record<string, string> {
  const sanitized: Record<string, string> = {};
  for (const [key, value] of Object.entries(row)) {
    sanitized[key] = sanitizeCsvField(value);
  }
  return sanitized;
}
