/**
 * Detects the most likely delimiter (comma, semicolon, or tab)
 * from a raw chunk of CSV text.
 */
export function detectDelimiter(text: string): string {
  const firstLines = text.split(/\r?\n/).slice(0, 5);
  
  const counts = {
    ",": 0,
    ";": 0,
    "\t": 0,
  };

  for (const line of firstLines) {
    if (!line.trim()) continue;
    counts[","] += (line.match(/,/g) || []).length;
    counts[";"] += (line.match(/;/g) || []).length;
    counts["\t"] += (line.match(/\t/g) || []).length;
  }

  let bestDelimiter = ",";
  let maxCount = counts[","];

  if (counts[";"] > maxCount) {
    bestDelimiter = ";";
    maxCount = counts[";"];
  }
  if (counts["\t"] > maxCount) {
    bestDelimiter = "\t";
  }

  return bestDelimiter;
}
