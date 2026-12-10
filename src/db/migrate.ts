import { readdirSync, readFileSync } from "fs";
import { join } from "path";

/**
 * Initialize PelSure database schema with CREATE TABLE IF NOT EXISTS
 * @param db - better-sqlite3 Database instance
 */
export function initializeSchema(db: any): void {
	try {
		try {
			if (typeof db.pragma === "function") {
				db.pragma("journal_mode = WAL");
				db.pragma("synchronous = NORMAL");
				db.pragma("busy_timeout = 10000");
				db.pragma("foreign_keys = ON");
			}
		} catch {}

		// Create tables with IF NOT EXISTS
		db.exec(`
			-- Settings table
			CREATE TABLE IF NOT EXISTS settings (
				id TEXT PRIMARY KEY,
				agency_id TEXT,
				agent_id TEXT,
				key TEXT NOT NULL UNIQUE,
				value TEXT,
				created_at TEXT NOT NULL,
				updated_at TEXT NOT NULL
			);

			-- Users table (for future multi-user support)
			CREATE TABLE IF NOT EXISTS users (
				id TEXT PRIMARY KEY,
				agency_id TEXT,
				agent_id TEXT,
				email TEXT UNIQUE NOT NULL,
				password_hash TEXT NOT NULL,
				name TEXT NOT NULL,
				role TEXT,
				active INTEGER DEFAULT 1,
				created_at TEXT NOT NULL,
				updated_at TEXT NOT NULL
			);

			-- Clients table
			CREATE TABLE IF NOT EXISTS clients (
				id TEXT PRIMARY KEY,
				agent_id TEXT,
				agency_id TEXT,
				name TEXT NOT NULL,
				email TEXT,
				phone TEXT,
				dob TEXT,
				address TEXT,
				city TEXT,
				state TEXT,
				pan_number TEXT,
				aadhar_number TEXT,
				status TEXT,
				data TEXT,
				source_record_id TEXT,
				source_system TEXT,
				import_session_id TEXT,
				created_at TEXT NOT NULL,
				updated_at TEXT NOT NULL
			);

			-- Policies table
			CREATE TABLE IF NOT EXISTS policies (
				id TEXT PRIMARY KEY,
				agent_id TEXT,
				agency_id TEXT,
				client_id TEXT NOT NULL,
				policy_number TEXT NOT NULL UNIQUE,
				carrier_policy_no TEXT,
				insurer_name TEXT,
				policy_type TEXT,
				plan_name TEXT,
				premium_amount REAL,
				sum_insured REAL,
				start_date TEXT,
				expiry_date TEXT,
				status TEXT,
				data TEXT,
				source_record_id TEXT,
				source_system TEXT,
				import_session_id TEXT,
				created_at TEXT NOT NULL,
				updated_at TEXT NOT NULL
			);

			-- Claims table
			CREATE TABLE IF NOT EXISTS claims (
				id TEXT PRIMARY KEY,
				agent_id TEXT,
				agency_id TEXT,
				policy_id TEXT NOT NULL,
				client_id TEXT NOT NULL,
				claim_number TEXT,
				claim_type TEXT,
				claim_amount REAL,
				status TEXT,
				filed_date TEXT,
				settled_date TEXT,
				remarks TEXT,
				source_record_id TEXT,
				source_system TEXT,
				import_session_id TEXT,
				created_at TEXT NOT NULL,
				updated_at TEXT NOT NULL
			);

			-- Commissions table
			CREATE TABLE IF NOT EXISTS commissions (
				id TEXT PRIMARY KEY,
				agent_id TEXT,
				agency_id TEXT,
				policy_id TEXT NOT NULL,
				client_id TEXT NOT NULL,
				amount REAL,
				percentage REAL,
				status TEXT,
				expected_date TEXT,
				received_date TEXT,
				source_record_id TEXT,
				source_system TEXT,
				import_session_id TEXT,
				created_at TEXT NOT NULL,
				updated_at TEXT NOT NULL
			);

			-- Followups table
			CREATE TABLE IF NOT EXISTS followups (
				id TEXT PRIMARY KEY,
				agent_id TEXT,
				agency_id TEXT,
				client_id TEXT NOT NULL,
				policy_id TEXT,
				title TEXT NOT NULL,
				notes TEXT,
				due_date TEXT NOT NULL,
				status TEXT,
				priority TEXT,
				created_at TEXT NOT NULL,
				updated_at TEXT NOT NULL
			);

			-- Transactions table
			CREATE TABLE IF NOT EXISTS transactions (
				id TEXT PRIMARY KEY,
				agent_id TEXT,
				agency_id TEXT,
				policy_id TEXT,
				client_id TEXT,
				type TEXT,
				amount REAL,
				date TEXT,
				description TEXT,
				source_record_id TEXT,
				source_system TEXT,
				import_session_id TEXT,
				created_at TEXT NOT NULL,
				updated_at TEXT NOT NULL
			);

			-- Quote Drafts table (for quote management)
			CREATE TABLE IF NOT EXISTS quote_drafts (
				id TEXT PRIMARY KEY,
				agent_id TEXT,
				agency_id TEXT,
				client_id TEXT NOT NULL,
				policy_type TEXT NOT NULL,
				plan_name TEXT,
				premium_amount REAL,
				sum_insured REAL,
				insurance_type TEXT,
				status TEXT DEFAULT 'draft',
				data TEXT,
				created_at TEXT NOT NULL,
				updated_at TEXT NOT NULL
			);

			-- AI Documents table (for AI-generated documents)
			CREATE TABLE IF NOT EXISTS ai_documents (
				id TEXT PRIMARY KEY,
				agent_id TEXT,
				agency_id TEXT,
				client_id TEXT,
				policy_id TEXT,
				lead_id TEXT,
				document_type TEXT NOT NULL,
				title TEXT NOT NULL,
				content TEXT,
				status TEXT,
				created_at TEXT NOT NULL,
				updated_at TEXT NOT NULL
			);

			-- Leads table (for inbound quote requests & multi-channel intake)
			CREATE TABLE IF NOT EXISTS leads (
				id TEXT PRIMARY KEY,
				agent_id TEXT,
				agency_id TEXT,
				lead_number TEXT UNIQUE,
				name TEXT NOT NULL,
				email TEXT,
				phone TEXT,
				company_name TEXT,
				line_of_business TEXT,
				risk_summary TEXT,
				estimated_premium REAL DEFAULT 0,
				preferred_insurer TEXT,
				raw_message TEXT,
				source TEXT NOT NULL DEFAULT 'Manual',
				status TEXT NOT NULL DEFAULT 'New',
				priority TEXT NOT NULL DEFAULT 'Medium',
				lost_reason TEXT,
				matched_client_id TEXT,
				converted_quote_id TEXT,
				converted_policy_id TEXT,
				follow_up_date TEXT,
				tags TEXT,
				notes TEXT,
				data TEXT,
				created_at TEXT NOT NULL,
				updated_at TEXT NOT NULL
			);

			CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
			CREATE INDEX IF NOT EXISTS idx_leads_phone ON leads(phone);
			CREATE INDEX IF NOT EXISTS idx_leads_email ON leads(email);
			CREATE INDEX IF NOT EXISTS idx_leads_created_at ON leads(created_at);

			-- FTS5 Virtual Tables for Global Search
			CREATE VIRTUAL TABLE IF NOT EXISTS clients_fts USING fts5(
				id UNINDEXED,
				name,
				email,
				phone,
				client_number,
				content='clients',
				content_rowid='rowid'
			);

			CREATE VIRTUAL TABLE IF NOT EXISTS policies_fts USING fts5(
				id UNINDEXED,
				policy_number,
				policy_type,
				insurer_name,
				plan_name,
				client_name
			);

			CREATE VIRTUAL TABLE IF NOT EXISTS claims_fts USING fts5(
				id UNINDEXED,
				claim_number,
				status,
				client_name,
				policy_number
			);

			-- Triggers for clients_fts
			CREATE TRIGGER IF NOT EXISTS clients_ai AFTER INSERT ON clients BEGIN
				INSERT INTO clients_fts(rowid, id, name, email, phone, client_number)
				VALUES (new.rowid, new.id, new.name, new.email, new.phone, new.client_number);
			END;

			CREATE TRIGGER IF NOT EXISTS clients_ad AFTER DELETE ON clients BEGIN
				INSERT INTO clients_fts(clients_fts, rowid, id, name, email, phone, client_number)
				VALUES ('delete', old.rowid, old.id, old.name, old.email, old.phone, old.client_number);
			END;

			CREATE TRIGGER IF NOT EXISTS clients_au AFTER UPDATE ON clients BEGIN
				INSERT INTO clients_fts(clients_fts, rowid, id, name, email, phone, client_number)
				VALUES ('delete', old.rowid, old.id, old.name, old.email, old.phone, old.client_number);
				INSERT INTO clients_fts(rowid, id, name, email, phone, client_number)
				VALUES (new.rowid, new.id, new.name, new.email, new.phone, new.client_number);
			END;

			-- Triggers for policies_fts
			DROP TRIGGER IF EXISTS policies_ai;
			CREATE TRIGGER IF NOT EXISTS policies_ai AFTER INSERT ON policies BEGIN
				INSERT INTO policies_fts(rowid, id, policy_number, policy_type, insurer_name, plan_name, client_name)
				VALUES (new.rowid, new.id, new.policy_number, new.policy_type, new.insurer_name, new.plan_name, (SELECT name FROM clients WHERE id = new.client_id));
			END;

			DROP TRIGGER IF EXISTS policies_ad;
			CREATE TRIGGER IF NOT EXISTS policies_ad AFTER DELETE ON policies BEGIN
				DELETE FROM policies_fts WHERE id = old.id;
			END;

			DROP TRIGGER IF EXISTS policies_au;
			CREATE TRIGGER IF NOT EXISTS policies_au AFTER UPDATE ON policies BEGIN
				DELETE FROM policies_fts WHERE id = old.id;
				INSERT INTO policies_fts(rowid, id, policy_number, policy_type, insurer_name, plan_name, client_name)
				VALUES (new.rowid, new.id, new.policy_number, new.policy_type, new.insurer_name, new.plan_name, (SELECT name FROM clients WHERE id = new.client_id));
			END;

			-- Triggers for claims_fts
			DROP TRIGGER IF EXISTS claims_ai;
			CREATE TRIGGER IF NOT EXISTS claims_ai AFTER INSERT ON claims BEGIN
				INSERT INTO claims_fts(rowid, id, claim_number, status, client_name, policy_number)
				VALUES (new.rowid, new.id, new.claim_number, new.status, (SELECT name FROM clients WHERE id = new.client_id), (SELECT policy_number FROM policies WHERE id = new.policy_id));
			END;

			DROP TRIGGER IF EXISTS claims_ad;
			CREATE TRIGGER IF NOT EXISTS claims_ad AFTER DELETE ON claims BEGIN
				DELETE FROM claims_fts WHERE id = old.id;
			END;

			DROP TRIGGER IF EXISTS claims_au;
			CREATE TRIGGER IF NOT EXISTS claims_au AFTER UPDATE ON claims BEGIN
				DELETE FROM claims_fts WHERE id = old.id;
				INSERT INTO claims_fts(rowid, id, claim_number, status, client_name, policy_number)
				VALUES (new.rowid, new.id, new.claim_number, new.status, (SELECT name FROM clients WHERE id = new.client_id), (SELECT policy_number FROM policies WHERE id = new.policy_id));
			END;
		`);

			try {
				const clientsCount = db.prepare("SELECT count(*) as c FROM clients_fts_docsize").get();
				if (clientsCount && clientsCount.c === 0) {
					db.prepare("INSERT INTO clients_fts(clients_fts) VALUES('rebuild')").run();
				}
			} catch (e) {
				// skip
			}
			
			try {
				const policiesCount = db.prepare("SELECT count(*) as c FROM policies_fts_docsize").get();
				if (policiesCount && policiesCount.c === 0) {
					db.prepare("INSERT INTO policies_fts(policies_fts) VALUES('rebuild')").run();
				}
		} catch (e) {
			console.error("[DB] Failed to seed FTS tables", e);
		}

		try {
			const claimsCount = db.prepare("SELECT count(*) as c FROM claims_fts").get();
			if (claimsCount && claimsCount.c === 0) {
				db.prepare(`
					INSERT INTO claims_fts(rowid, id, claim_number, status, client_name, policy_number)
					SELECT rowid, id, claim_number, status, 
					       (SELECT name FROM clients WHERE id = claims.client_id), 
					       (SELECT policy_number FROM policies WHERE id = claims.policy_id) 
					FROM claims;
				`).run();
			}
		} catch (e) {
			console.error("[DB] Failed to seed claims FTS table", e);
		}

		// Additive migrations for existing databases.
		try {
			db.exec("ALTER TABLE clients ADD COLUMN status TEXT");
		} catch {}
		try {
			db.exec("ALTER TABLE clients ADD COLUMN data TEXT");
		} catch {}

		// Add migration tracking columns to all entities
		const migrationTables = ["clients", "policies", "claims", "commissions", "transactions"];
		for (const tbl of migrationTables) {
			try { db.exec(`ALTER TABLE ${tbl} ADD COLUMN source_record_id TEXT`); } catch {}
			try { db.exec(`ALTER TABLE ${tbl} ADD COLUMN source_system TEXT`); } catch {}
			try { db.exec(`ALTER TABLE ${tbl} ADD COLUMN import_session_id TEXT`); } catch {}
		}
		
		try { db.exec(`ALTER TABLE policies ADD COLUMN data TEXT`); } catch {}
		try { db.exec(`ALTER TABLE policies ADD COLUMN carrier_policy_no TEXT`); } catch {}
		try { db.exec(`ALTER TABLE claims ADD COLUMN settled_amount REAL`); } catch {}
		try { db.exec(`ALTER TABLE claims ADD COLUMN insurer TEXT`); } catch {}
		try { db.exec(`ALTER TABLE claims ADD COLUMN loss_date TEXT`); } catch {}
		try { db.exec(`ALTER TABLE claims ADD COLUMN loss_location TEXT`); } catch {}
		try { db.exec(`ALTER TABLE claims ADD COLUMN description TEXT`); } catch {}

		db.exec(`
			-- AI Parser Runs
			CREATE TABLE IF NOT EXISTS ai_parser_runs (
				id TEXT PRIMARY KEY,
				document_id TEXT NOT NULL,
				parser_name TEXT NOT NULL,
				parser_stage TEXT,
				status TEXT,
				confidence REAL,
				error_message TEXT,
				started_at TEXT NOT NULL,
				completed_at TEXT
			);

			-- AI Extracted Fields
			CREATE TABLE IF NOT EXISTS ai_extracted_fields (
				id TEXT PRIMARY KEY,
				document_id TEXT NOT NULL,
				parser_run_id TEXT NOT NULL,
				field_key TEXT NOT NULL,
				field_value TEXT,
				confidence REAL,
				evidence_text TEXT,
				evidence_page INTEGER,
				evidence_box_json TEXT,
				created_at TEXT NOT NULL,
				updated_at TEXT NOT NULL
			);

			-- AI Human Corrections
			CREATE TABLE IF NOT EXISTS ai_human_corrections (
				id TEXT PRIMARY KEY,
				document_id TEXT NOT NULL,
				parser_run_id TEXT,
				field_key TEXT NOT NULL,
				original_value TEXT,
				corrected_value TEXT,
				corrected_at TEXT NOT NULL
			);

			-- AI Client Audits
			CREATE TABLE IF NOT EXISTS ai_client_audits (
				id TEXT PRIMARY KEY,
				client_id TEXT NOT NULL,
				source_document_id TEXT NOT NULL,
				client_type TEXT,
				original_draft TEXT,
				confidence_by_field TEXT,
				final_form_state TEXT,
				human_edited_fields TEXT,
				created_at TEXT NOT NULL
			);

			-- Audit Logs
			CREATE TABLE IF NOT EXISTS audit_logs (
				id TEXT PRIMARY KEY,
				timestamp TEXT NOT NULL,
				user_id TEXT NOT NULL,
				action_type TEXT NOT NULL,
				entity_type TEXT NOT NULL,
				entity_id TEXT,
				metadata TEXT
			);

			-- Import Staging
			CREATE TABLE IF NOT EXISTS import_staging (
				id TEXT PRIMARY KEY,
				session_id TEXT NOT NULL,
				entity_type TEXT NOT NULL,
				source_row_number INTEGER NOT NULL,
				source_row_hash TEXT NOT NULL,
				raw_source_data TEXT NOT NULL,
				mapped_data TEXT,
				status TEXT NOT NULL,
				errors TEXT,
				warnings TEXT,
				action_taken TEXT,
				final_entity_id TEXT,
				created_at TEXT NOT NULL
			);

			-- Status indexes
			CREATE INDEX IF NOT EXISTS idx_policies_status ON policies(status);
			CREATE INDEX IF NOT EXISTS idx_claims_status ON claims(status);
			CREATE INDEX IF NOT EXISTS idx_commissions_status ON commissions(status);
			CREATE INDEX IF NOT EXISTS idx_followups_status ON followups(status);
			CREATE INDEX IF NOT EXISTS idx_users_active ON users(active);

			-- Agent/Agency indexes
			CREATE INDEX IF NOT EXISTS idx_clients_agent_id ON clients(agent_id);
			CREATE INDEX IF NOT EXISTS idx_policies_agent_id ON policies(agent_id);
			CREATE INDEX IF NOT EXISTS idx_claims_agent_id ON claims(agent_id);
			CREATE INDEX IF NOT EXISTS idx_commissions_agent_id ON commissions(agent_id);
			CREATE INDEX IF NOT EXISTS idx_followups_agent_id ON followups(agent_id);
			CREATE INDEX IF NOT EXISTS idx_transactions_agent_id ON transactions(agent_id);
			CREATE INDEX IF NOT EXISTS idx_quote_drafts_agent_id ON quote_drafts(agent_id);
			CREATE INDEX IF NOT EXISTS idx_ai_documents_agent_id ON ai_documents(agent_id);

			-- AI & Audit Indexes
			CREATE INDEX IF NOT EXISTS idx_ai_parser_runs_doc_id ON ai_parser_runs(document_id);
			CREATE INDEX IF NOT EXISTS idx_ai_extracted_fields_doc_id ON ai_extracted_fields(document_id);
			CREATE INDEX IF NOT EXISTS idx_ai_extracted_fields_run_id ON ai_extracted_fields(parser_run_id);
			CREATE INDEX IF NOT EXISTS idx_ai_human_corrections_doc_id ON ai_human_corrections(document_id);
			CREATE INDEX IF NOT EXISTS idx_ai_client_audits_client_id ON ai_client_audits(client_id);
			CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp);
			CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
			CREATE INDEX IF NOT EXISTS idx_import_staging_session_id ON import_staging(session_id);

			-- Date indexes
			CREATE INDEX IF NOT EXISTS idx_policies_expiry_date ON policies(expiry_date);
			CREATE INDEX IF NOT EXISTS idx_followups_due_date ON followups(due_date);
			CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);

			-- Foreign key reference indexes
			CREATE INDEX IF NOT EXISTS idx_policies_client_id ON policies(client_id);
			CREATE INDEX IF NOT EXISTS idx_claims_policy_id ON claims(policy_id);
			CREATE INDEX IF NOT EXISTS idx_claims_client_id ON claims(client_id);
			CREATE INDEX IF NOT EXISTS idx_commissions_policy_id ON commissions(policy_id);
			CREATE INDEX IF NOT EXISTS idx_commissions_client_id ON commissions(client_id);
			CREATE INDEX IF NOT EXISTS idx_followups_client_id ON followups(client_id);
			CREATE INDEX IF NOT EXISTS idx_followups_policy_id ON followups(policy_id);
			CREATE INDEX IF NOT EXISTS idx_transactions_policy_id ON transactions(policy_id);
			CREATE INDEX IF NOT EXISTS idx_transactions_client_id ON transactions(client_id);
		`);

	} catch (error) {
		console.error("[DB] Schema initialization error:", error);
		throw error;
	}
}

/**
 * Run pending migration files from migrations directory
 * @param db - better-sqlite3 Database instance
 * @param migrationsDir - Directory containing migration SQL files
 */
export async function runMigrations(
	db: any,
	migrationsDir: string
): Promise<void> {
	try {
		// Create migrations tracking table
		db.exec(`
			CREATE TABLE IF NOT EXISTS __drizzle_migrations__ (
				id INTEGER PRIMARY KEY,
				hash TEXT NOT NULL UNIQUE,
				created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
			)
		`);

		// Read migration files
		const files = readdirSync(migrationsDir)
			.filter((f) => f.endsWith(".sql"))
			.sort();

		for (const file of files) {
			const filePath = join(migrationsDir, file);
			const hash = file.replace(".sql", "");

			// Check if already migrated
			const exists = db
				.prepare("SELECT 1 FROM __drizzle_migrations__ WHERE hash = ?")
				.get(hash);

			if (exists) continue;

			// Run migration
			const sql = readFileSync(filePath, "utf-8");
			db.exec(sql);

			// Track migration
			db.prepare("INSERT INTO __drizzle_migrations__ (hash) VALUES (?)").run(
				hash
			);

		}
	} catch (error) {
		console.error("[DB] Migration error:", error);
		throw error;
	}
}
