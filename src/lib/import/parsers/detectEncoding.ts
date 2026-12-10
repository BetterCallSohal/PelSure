/**
 * Basic encoding detection by reading the first few bytes (BOM) of a file.
 * Returns the detected encoding string for TextDecoder or FileReader.
 */
export async function detectEncoding(file: File): Promise<string> {
  const slice = file.slice(0, 4);
  const buffer = await slice.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return "utf-8";
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return "utf-16be";
  }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return "utf-16le";
  }
  
  // Defaulting to UTF-8, but could fallback to windows-1252 if we do character analysis
  return "utf-8";
}
