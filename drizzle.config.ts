import type { Config } from "drizzle-kit";
import { join } from "path";
import { homedir } from "os";
import { dirname } from "path";
import { mkdirSync } from "fs";

const isProd = process.env.NODE_ENV === "production";

const dbPath = isProd
	? join(
			process.env.APPDATA || join(homedir(), "AppData", "Roaming"),
			"PelSure",
			"pelsure.db"
	  )
	: join(process.cwd(), "pelsure.dev.db");

// Ensure parent directory exists when using app-data path.
mkdirSync(dirname(dbPath), { recursive: true });

export default {
	schema: "./src/db/schema.ts",
	out: "./src/db/migrations",
	dialect: "sqlite",
	dbCredentials: {
		url: `file:${dbPath}`,
	},
} satisfies Config;
