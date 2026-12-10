import { pathToFileURL, fileURLToPath } from "url";
import path from "path";
import fs from "fs";

export async function resolve(specifier, context, defaultResolve) {
  let candidate = null;
  if (specifier.startsWith("@/")) {
    const rel = specifier.slice(2);
    candidate = path.resolve(process.cwd(), "src", rel);
  } else if (specifier.startsWith("./") || specifier.startsWith("../")) {
    if (context.parentURL && context.parentURL.startsWith("file://")) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      candidate = path.resolve(parentDir, specifier);
    }
  }

  if (candidate) {
    // Check candidate + ext first (to prioritize queries.ts over queries/ folder)
    for (const ext of [".ts", ".js", ".mjs", ".json"]) {
      if (fs.existsSync(candidate + ext)) {
        return defaultResolve(pathToFileURL(candidate + ext).href, context);
      }
    }
    // If exact candidate file exists and is not a directory
    if (fs.existsSync(candidate) && !fs.statSync(candidate).isDirectory()) {
      return defaultResolve(pathToFileURL(candidate).href, context);
    }
    // If candidate is a directory, check for index files
    if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
      for (const idx of ["index.ts", "index.js", "index.mjs"]) {
        const idxPath = path.join(candidate, idx);
        if (fs.existsSync(idxPath)) {
          return defaultResolve(pathToFileURL(idxPath).href, context);
        }
      }
    }
  }

  return defaultResolve(specifier, context);
}
