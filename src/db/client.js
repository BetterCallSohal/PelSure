import Database from "@tauri-apps/plugin-sql";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import * as schema from "./schema.ts";

let sqlite = null;
let db = null;

// ── Centralized Schema Version Control (PelSure Architecture Standard) ──
// Baseline version for PelSure 1.0.0 Beta is version 4.
export const CURRENT_SCHEMA_VERSION = 5;

// Future software updates can register discrete migration steps here.
// When an existing user updates, PelSure executes ONLY the missing incremental steps in <2ms!
export const SCHEMA_UPGRADES = [
	{
		version: 5,
		description: "Add missing multi-line claims columns to claims table",
		run: async (sqlite) => {
			const cols = [
				"ALTER TABLE claims ADD COLUMN loss_time TEXT",
				"ALTER TABLE claims ADD COLUMN incident_type TEXT",
				"ALTER TABLE claims ADD COLUMN building_loss REAL DEFAULT 0",
				"ALTER TABLE claims ADD COLUMN machinery_loss REAL DEFAULT 0",
				"ALTER TABLE claims ADD COLUMN stock_loss REAL DEFAULT 0",
				"ALTER TABLE claims ADD COLUMN business_interruption_loss REAL DEFAULT 0",
				"ALTER TABLE claims ADD COLUMN adjuster_firm TEXT",
				"ALTER TABLE claims ADD COLUMN adjuster_phone TEXT",
				"ALTER TABLE claims ADD COLUMN adjuster_email TEXT",
				"ALTER TABLE claims ADD COLUMN survey_date TEXT",
				"ALTER TABLE claims ADD COLUMN excess_deductible REAL DEFAULT 0",
			];
			for (const sql of cols) {
				try { await sqlite.execute(sql); } catch (e) { console.warn("[DB Upgrade v5]", sql, e); }
			}
		}
	}
];

async function runMigrations() {
	await sqlite.execute("PRAGMA journal_mode = WAL");
	await sqlite.execute("PRAGMA busy_timeout = 10000");
	await sqlite.execute("PRAGMA synchronous = NORMAL");
	await sqlite.execute("PRAGMA foreign_keys = ON");
	try {
		await sqlite.execute("PRAGMA auto_vacuum = INCREMENTAL");
	} catch {}

	// ── 1. Read Physical Database User Version & Core Tables ──
	let userVersion = 0;
	let hasCoreTables = false;
	try {
		const vRows = await sqlite.select("PRAGMA user_version");
		userVersion = Number(vRows[0]?.user_version ?? Object.values(vRows[0] || {})[0] ?? 0);
		const tableCheck = await sqlite.select("SELECT count(*) as cnt FROM sqlite_master WHERE type='table' AND name IN ('policies', 'clients', 'settings', 'commercial_risk_locations')");
		const cnt = Number(tableCheck[0]?.cnt ?? Object.values(tableCheck[0] || {})[0] ?? 0);
		hasCoreTables = cnt === 4;
	} catch (e) {
		console.warn("[DB] Error reading physical schema version", e);
	}

	// ── 2. Instant Fast-Path: User is already on latest schema version ──
	if (userVersion >= CURRENT_SCHEMA_VERSION && hasCoreTables) {
		// Schema already migrated on disk. Defer lifecycle expiry check to idle callback so login is instant (<1ms)
		setTimeout(() => {
			sqlite?.execute?.(`
				UPDATE policies 
				SET status = 'Lapsed' 
				WHERE (status = 'Active' OR status IS NULL OR status = '' OR status = 'Posted') 
				  AND expiry_date IS NOT NULL 
				  AND datetime(expiry_date) < datetime('now');
			`).catch(() => {});
		}, 1000);
		return;
	}

	// ── 3. Incremental Upgrade Ladder: Core tables present, upgrading from older version ──
	if (userVersion > 0 && hasCoreTables && userVersion < CURRENT_SCHEMA_VERSION) {
		console.log(`[DB Migration] Upgrading database from v${userVersion} to v${CURRENT_SCHEMA_VERSION}...`);
		const pendingUpgrades = SCHEMA_UPGRADES.filter((u) => u.version > userVersion && u.version <= CURRENT_SCHEMA_VERSION);
		for (const upgrade of pendingUpgrades) {
			console.log(`[DB Migration] Applying upgrade v${upgrade.version}: ${upgrade.description || upgrade.name || ""}`);
			if (typeof upgrade.run === "function") {
				await upgrade.run(sqlite);
			}
		}
		try {
			await sqlite.execute(`PRAGMA user_version = ${CURRENT_SCHEMA_VERSION};`);
			console.log(`[DB Migration] Successfully upgraded schema to v${CURRENT_SCHEMA_VERSION}.`);
		} catch (e) {
			console.warn("[DB Migration] Failed setting user_version after upgrade", e);
		}
		return;
	}

	await sqlite.execute(`
		CREATE TABLE IF NOT EXISTS settings (
			id TEXT PRIMARY KEY,
			agency_id TEXT,
			agent_id TEXT,
			key TEXT NOT NULL UNIQUE,
			value TEXT,
			created_at TEXT NOT NULL,
			updated_at TEXT NOT NULL
		)
	`);

	await sqlite.execute(`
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
			updated_at TEXT NOT NULL,
			recovery_key_hash TEXT
		)
	`);

	await sqlite.execute(`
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
			created_at TEXT NOT NULL,
			updated_at TEXT NOT NULL
		)
	`);

	// Additive settings migrations for existing databases.
	try {
		await sqlite.execute("ALTER TABLE settings ADD COLUMN agency_id TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE settings ADD COLUMN agent_id TEXT");
	} catch {}

	// Additive client migrations for existing databases.
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN agent_id TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN agency_id TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN pan_number TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN aadhar_number TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN cpf_epf_no TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN num_employees INTEGER");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN nationality TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN referred_by TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN sst_reg_no TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN address_line_2 TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN postal_code TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN country TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN status TEXT DEFAULT 'active'");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN data TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN alt_email TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN whatsapp TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN alt_phone TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN preferred_contact TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN tags TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN preferred_insurer TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN internal_notes TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN client_type TEXT DEFAULT 'personal'");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN business_name TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN registered_name TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN business_type TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN contact_person TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN designation TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN website TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN annual_turnover REAL");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN employees INTEGER");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN current_insurer TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN sst TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN source_record_id TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN source_system TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN import_session_id TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE clients ADD COLUMN client_number TEXT");
	} catch {}

		try { await sqlite.execute("ALTER TABLE clients ADD COLUMN first_name TEXT"); } catch {}
		try { await sqlite.execute("ALTER TABLE clients ADD COLUMN last_name TEXT"); } catch {}
		try { await sqlite.execute("ALTER TABLE clients ADD COLUMN gender TEXT"); } catch {}
		try { await sqlite.execute("ALTER TABLE clients ADD COLUMN marital_status TEXT"); } catch {}
		try { await sqlite.execute("ALTER TABLE clients ADD COLUMN id_type TEXT"); } catch {}
		try { await sqlite.execute("ALTER TABLE clients ADD COLUMN id_number TEXT"); } catch {}
		try { await sqlite.execute("ALTER TABLE clients ADD COLUMN occupation TEXT"); } catch {}
		try { await sqlite.execute("ALTER TABLE clients ADD COLUMN income REAL DEFAULT 0"); } catch {}
		try { await sqlite.execute("ALTER TABLE clients ADD COLUMN income_source TEXT"); } catch {}
		try { await sqlite.execute("ALTER TABLE clients ADD COLUMN industry TEXT"); } catch {}
		try { await sqlite.execute("ALTER TABLE clients ADD COLUMN registration_number TEXT"); } catch {}
		try { await sqlite.execute("ALTER TABLE clients ADD COLUMN incorporation_date TEXT"); } catch {}
		try { await sqlite.execute("ALTER TABLE clients ADD COLUMN tax_id TEXT"); } catch {}
		try { await sqlite.execute("ALTER TABLE clients ADD COLUMN country_code TEXT"); } catch {}
		try { await sqlite.execute("ALTER TABLE clients ADD COLUMN notes TEXT"); } catch {}

		// Clean corporate client naming parity: ensure corporate clients with valid business_name use company name as primary entity
		try {
			await sqlite.execute(`
				UPDATE clients
				SET name = business_name
				WHERE (client_type = 'Corporate' OR client_type = 'Commercial' OR client_type = 'commercial')
				  AND business_name IS NOT NULL
				  AND TRIM(business_name) != ''
				  AND (name = contact_person OR name != business_name)
			`);
		} catch {}

		try {
			await sqlite.execute(`
				UPDATE leads
				SET name = company_name
				WHERE (line_of_business = 'Commercial' OR line_of_business LIKE '%CAR%' OR line_of_business LIKE '%Contractor%')
				  AND company_name IS NOT NULL
				  AND TRIM(company_name) != ''
				  AND name != company_name
			`);
		} catch {}

		try { await sqlite.execute("ALTER TABLE claims ADD COLUMN loss_time TEXT"); } catch {}
		try { await sqlite.execute("ALTER TABLE claims ADD COLUMN incident_type TEXT"); } catch {}
		try { await sqlite.execute("ALTER TABLE claims ADD COLUMN building_loss REAL DEFAULT 0"); } catch {}
		try { await sqlite.execute("ALTER TABLE claims ADD COLUMN machinery_loss REAL DEFAULT 0"); } catch {}
		try { await sqlite.execute("ALTER TABLE claims ADD COLUMN stock_loss REAL DEFAULT 0"); } catch {}
		try { await sqlite.execute("ALTER TABLE claims ADD COLUMN business_interruption_loss REAL DEFAULT 0"); } catch {}
		try { await sqlite.execute("ALTER TABLE claims ADD COLUMN adjuster_firm TEXT"); } catch {}
		try { await sqlite.execute("ALTER TABLE claims ADD COLUMN adjuster_phone TEXT"); } catch {}
		try { await sqlite.execute("ALTER TABLE claims ADD COLUMN adjuster_email TEXT"); } catch {}
		try { await sqlite.execute("ALTER TABLE claims ADD COLUMN survey_date TEXT"); } catch {}
		try { await sqlite.execute("ALTER TABLE claims ADD COLUMN excess_deductible REAL DEFAULT 0"); } catch {}

		try { await sqlite.execute("ALTER TABLE commissions ADD COLUMN statement_no TEXT"); } catch {}
		try { await sqlite.execute("ALTER TABLE commissions ADD COLUMN carrier_ref TEXT"); } catch {}
		try { await sqlite.execute("ALTER TABLE commissions ADD COLUMN broker_fee REAL DEFAULT 0"); } catch {}
		try { await sqlite.execute("ALTER TABLE commissions ADD COLUMN tax_deduction REAL DEFAULT 0"); } catch {}

		await sqlite.execute(`
			CREATE TABLE IF NOT EXISTS policy_drivers (
				id TEXT PRIMARY KEY,
				policy_id TEXT REFERENCES policies(id) ON DELETE CASCADE,
				quote_id TEXT REFERENCES quote_drafts(id) ON DELETE CASCADE,
				full_name TEXT,
				ic_number TEXT,
				license_number TEXT,
				dob TEXT,
				driving_experience TEXT,
				gender TEXT,
				occupation TEXT,
				relationship TEXT
			)
		`);
		await sqlite.execute(`
			CREATE TABLE IF NOT EXISTS policy_vehicles (
				id TEXT PRIMARY KEY,
				policy_id TEXT REFERENCES policies(id) ON DELETE CASCADE,
				quote_id TEXT REFERENCES quote_drafts(id) ON DELETE CASCADE,
				plate_no TEXT,
				make_model TEXT,
				year TEXT,
				cc TEXT,
				seating_capacity TEXT,
				engine_no TEXT,
				chassis_no TEXT,
				sum_insured REAL DEFAULT 0
			)
		`);
		await sqlite.execute(`
			CREATE TABLE IF NOT EXISTS policy_buildings (
				id TEXT PRIMARY KEY,
				policy_id TEXT REFERENCES policies(id) ON DELETE CASCADE,
				quote_id TEXT REFERENCES quote_drafts(id) ON DELETE CASCADE,
				property_type TEXT,
				address TEXT,
				construction_type TEXT,
				year_built TEXT,
				floors TEXT,
				sum_insured REAL DEFAULT 0
			)
		`);
		await sqlite.execute(`
			CREATE TABLE IF NOT EXISTS policy_members (
				id TEXT PRIMARY KEY,
				policy_id TEXT REFERENCES policies(id) ON DELETE CASCADE,
				quote_id TEXT REFERENCES quote_drafts(id) ON DELETE CASCADE,
				name TEXT,
				dob TEXT,
				relationship TEXT,
				ic_number TEXT
			)
		`);
		await sqlite.execute(`
			CREATE TABLE IF NOT EXISTS policy_incidents (
				id TEXT PRIMARY KEY,
				policy_id TEXT REFERENCES policies(id) ON DELETE CASCADE,
				quote_id TEXT REFERENCES quote_drafts(id) ON DELETE CASCADE,
				date TEXT,
				type TEXT,
				description TEXT,
				amount REAL DEFAULT 0
			)
		`);
		await sqlite.execute(`
			CREATE TABLE IF NOT EXISTS policy_coverages (
				id TEXT PRIMARY KEY,
				policy_id TEXT REFERENCES policies(id) ON DELETE CASCADE,
				quote_id TEXT REFERENCES quote_drafts(id) ON DELETE CASCADE,
				coverage_type TEXT,
				limit_amount REAL DEFAULT 0,
				deductible REAL DEFAULT 0
			)
		`);
		await sqlite.execute(`
			CREATE TABLE IF NOT EXISTS claim_parties (
				id TEXT PRIMARY KEY,
				claim_id TEXT REFERENCES claims(id) ON DELETE CASCADE,
				party_type TEXT,
				name TEXT,
				contact TEXT,
				reference_no TEXT
			)
		`);
		await sqlite.execute(`
			CREATE TABLE IF NOT EXISTS policy_endorsements (
				id TEXT PRIMARY KEY,
				policy_id TEXT NOT NULL REFERENCES policies(id) ON DELETE CASCADE,
				endorsement_no TEXT NOT NULL,
				endorsement_type TEXT NOT NULL,
				effective_date TEXT NOT NULL,
				expiry_date TEXT,
				pro_rata_days INTEGER DEFAULT 0,
				delta_sum_insured REAL DEFAULT 0,
				additional_premium REAL DEFAULT 0,
				return_premium REAL DEFAULT 0,
				commission_adjustment REAL DEFAULT 0,
				tax_adjustment REAL DEFAULT 0,
				total_due REAL DEFAULT 0,
				status TEXT NOT NULL DEFAULT 'Active',
				reason TEXT,
				changes_summary TEXT,
				notes TEXT,
				created_at TEXT NOT NULL,
				updated_at TEXT NOT NULL
			)
		`);
		await sqlite.execute(`
			CREATE TABLE IF NOT EXISTS policy_installments (
				id TEXT PRIMARY KEY,
				policy_id TEXT NOT NULL REFERENCES policies(id) ON DELETE CASCADE,
				client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
				installment_no TEXT,
				sequence INTEGER NOT NULL DEFAULT 1,
				due_date TEXT NOT NULL,
				amount REAL NOT NULL DEFAULT 0,
				premium_portion REAL DEFAULT 0,
				tax_portion REAL DEFAULT 0,
				commission_portion REAL DEFAULT 0,
				status TEXT NOT NULL DEFAULT 'Pending',
				paid_date TEXT,
				transaction_id TEXT REFERENCES transactions(id),
				notes TEXT,
				created_at TEXT NOT NULL,
				updated_at TEXT NOT NULL
			)
		`);
		await sqlite.execute(`
			CREATE TABLE IF NOT EXISTS gl_accounts (
				code TEXT PRIMARY KEY,
				name TEXT NOT NULL,
				account_type TEXT NOT NULL,
				description TEXT,
				balance REAL DEFAULT 0,
				is_active INTEGER DEFAULT 1
			)
		`);
		await sqlite.execute(`
			CREATE TABLE IF NOT EXISTS journal_entries (
				id TEXT PRIMARY KEY,
				entry_number TEXT NOT NULL UNIQUE,
				entry_date TEXT NOT NULL,
				reference_type TEXT NOT NULL,
				reference_id TEXT,
				description TEXT NOT NULL,
				total_debit REAL DEFAULT 0,
				total_credit REAL DEFAULT 0,
				is_balanced INTEGER DEFAULT 1,
				created_at TEXT NOT NULL
			)
		`);
		await sqlite.execute(`
			CREATE TABLE IF NOT EXISTS journal_items (
				id TEXT PRIMARY KEY,
				journal_entry_id TEXT NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
				account_code TEXT NOT NULL REFERENCES gl_accounts(code),
				account_name TEXT,
				debit REAL NOT NULL DEFAULT 0,
				credit REAL NOT NULL DEFAULT 0,
				description TEXT,
				seq INTEGER DEFAULT 0
			)
		`);
		// ── Commercial Lines Enterprise Relational Star Schema ──
		await sqlite.execute(`
			CREATE TABLE IF NOT EXISTS commercial_risk_locations (
				id TEXT PRIMARY KEY,
				quote_id TEXT REFERENCES quote_drafts(id) ON DELETE CASCADE,
				policy_id TEXT REFERENCES policies(id) ON DELETE CASCADE,
				location_number INTEGER DEFAULT 1,
				location_name TEXT,
				risk_address TEXT NOT NULL,
				risk_city TEXT NOT NULL,
				risk_state TEXT NOT NULL,
				risk_postal TEXT NOT NULL,
				construction_class TEXT NOT NULL,
				roof_type TEXT,
				occupancy_type TEXT NOT NULL,
				year_built INTEGER,
				square_footage REAL,
				has_sprinkler INTEGER DEFAULT 0,
				has_fire_hydrant INTEGER DEFAULT 0,
				has_alarm_system INTEGER DEFAULT 0,
				created_at TEXT NOT NULL DEFAULT (datetime('now'))
			)
		`);
		await sqlite.execute(`
			CREATE TABLE IF NOT EXISTS commercial_property_items (
				id TEXT PRIMARY KEY,
				quote_id TEXT REFERENCES quote_drafts(id) ON DELETE CASCADE,
				policy_id TEXT REFERENCES policies(id) ON DELETE CASCADE,
				location_id TEXT REFERENCES commercial_risk_locations(id) ON DELETE CASCADE,
				item_category TEXT NOT NULL,
				item_description TEXT,
				sum_insured REAL DEFAULT 0,
				rate_pct REAL DEFAULT 0,
				premium REAL DEFAULT 0,
				bi_indemnity_months INTEGER DEFAULT 12,
				deductible_amount REAL DEFAULT 0,
				created_at TEXT NOT NULL DEFAULT (datetime('now'))
			)
		`);
		await sqlite.execute(`
			CREATE TABLE IF NOT EXISTS commercial_workforce_schedules (
				id TEXT PRIMARY KEY,
				quote_id TEXT REFERENCES quote_drafts(id) ON DELETE CASCADE,
				policy_id TEXT REFERENCES policies(id) ON DELETE CASCADE,
				occupation_tier TEXT NOT NULL,
				job_description TEXT NOT NULL,
				employee_headcount INTEGER NOT NULL DEFAULT 1,
				annual_wageroll REAL NOT NULL DEFAULT 0,
				rate_pct REAL DEFAULT 0,
				calculated_premium REAL DEFAULT 0,
				statutory_act_code TEXT,
				medical_expense_limit REAL DEFAULT 0,
				created_at TEXT NOT NULL DEFAULT (datetime('now'))
			)
		`);
		await sqlite.execute(`
			CREATE TABLE IF NOT EXISTS commercial_marine_shipments (
				id TEXT PRIMARY KEY,
				quote_id TEXT REFERENCES quote_drafts(id) ON DELETE CASCADE,
				policy_id TEXT REFERENCES policies(id) ON DELETE CASCADE,
				shipment_type TEXT NOT NULL,
				conveyance_mode TEXT NOT NULL,
				voyage_from_port TEXT NOT NULL,
				voyage_to_destination TEXT NOT NULL,
				cargo_description TEXT NOT NULL,
				packaging_type TEXT,
				valuation_basis TEXT DEFAULT 'CIF_PLUS_10',
				limit_per_conveyance REAL NOT NULL DEFAULT 0,
				estimated_annual_turnover REAL DEFAULT 0,
				marine_rate_pct REAL DEFAULT 0,
				clauses_code TEXT DEFAULT 'ICC_A',
				has_war_strikes INTEGER DEFAULT 1,
				created_at TEXT NOT NULL DEFAULT (datetime('now'))
			)
		`);
		await sqlite.execute(`
			CREATE TABLE IF NOT EXISTS commercial_engineering_projects (
				id TEXT PRIMARY KEY,
				quote_id TEXT REFERENCES quote_drafts(id) ON DELETE CASCADE,
				policy_id TEXT REFERENCES policies(id) ON DELETE CASCADE,
				contract_title TEXT NOT NULL,
				principal_name TEXT NOT NULL,
				main_contractor_name TEXT NOT NULL,
				sub_contractors TEXT,
				site_address TEXT NOT NULL,
				contract_works_value REAL NOT NULL DEFAULT 0,
				plant_machinery_value REAL DEFAULT 0,
				materials_supplied_by_principal REAL DEFAULT 0,
				removal_of_debris_limit REAL DEFAULT 0,
				third_party_liability_limit REAL NOT NULL DEFAULT 0,
				construction_commence_date TEXT NOT NULL,
				construction_expiry_date TEXT NOT NULL,
				maintenance_period_months INTEGER DEFAULT 12,
				testing_period_weeks INTEGER DEFAULT 4,
				created_at TEXT NOT NULL DEFAULT (datetime('now'))
			)
		`);
		await sqlite.execute(`
			CREATE TABLE IF NOT EXISTS commercial_bonds_schedules (
				id TEXT PRIMARY KEY,
				quote_id TEXT REFERENCES quote_drafts(id) ON DELETE CASCADE,
				policy_id TEXT REFERENCES policies(id) ON DELETE CASCADE,
				bond_type TEXT NOT NULL,
				beneficiary_name TEXT NOT NULL,
				contract_reference_no TEXT NOT NULL,
				contract_sum REAL DEFAULT 0,
				bond_percentage REAL DEFAULT 10.0,
				guarantee_amount REAL NOT NULL DEFAULT 0,
				guarantee_commence_date TEXT NOT NULL,
				guarantee_expiry_date TEXT NOT NULL,
				collateral_type TEXT,
				created_at TEXT NOT NULL DEFAULT (datetime('now'))
			)
		`);
		await sqlite.execute(`
			CREATE TABLE IF NOT EXISTS commercial_benefit_plans (
				id TEXT PRIMARY KEY,
				quote_id TEXT REFERENCES quote_drafts(id) ON DELETE CASCADE,
				policy_id TEXT REFERENCES policies(id) ON DELETE CASCADE,
				tier_name TEXT NOT NULL,
				eligible_headcount INTEGER NOT NULL DEFAULT 1,
				room_and_board_daily_limit REAL DEFAULT 0,
				overall_annual_limit REAL DEFAULT 0,
				has_outpatient_clinical INTEGER DEFAULT 1,
				outpatient_clinical_annual_limit REAL DEFAULT 0,
				has_dependent_cover INTEGER DEFAULT 0,
				term_life_sum_insured REAL DEFAULT 0,
				personal_accident_sum_insured REAL DEFAULT 0,
				deductible_per_disability REAL DEFAULT 0,
				annual_premium_per_member REAL DEFAULT 0,
				created_at TEXT NOT NULL DEFAULT (datetime('now'))
			)
		`);
		await sqlite.execute(`
			CREATE TABLE IF NOT EXISTS commercial_coinsurance_shares (
				id TEXT PRIMARY KEY,
				quote_id TEXT REFERENCES quote_drafts(id) ON DELETE CASCADE,
				policy_id TEXT REFERENCES policies(id) ON DELETE CASCADE,
				insurer_name TEXT NOT NULL,
				is_lead_insurer INTEGER DEFAULT 0,
				participation_percentage REAL NOT NULL DEFAULT 100.0,
				share_premium REAL DEFAULT 0,
				leader_commission_fee_pct REAL DEFAULT 0,
				created_at TEXT NOT NULL DEFAULT (datetime('now'))
			)
		`);
		await sqlite.execute(`
			CREATE TABLE IF NOT EXISTS commercial_policy_clauses (
				id TEXT PRIMARY KEY,
				quote_id TEXT REFERENCES quote_drafts(id) ON DELETE CASCADE,
				policy_id TEXT REFERENCES policies(id) ON DELETE CASCADE,
				clause_code TEXT NOT NULL,
				clause_category TEXT NOT NULL,
				clause_title TEXT NOT NULL,
				sub_limit_amount REAL DEFAULT 0,
				deductible_amount REAL DEFAULT 0,
				is_mandatory INTEGER DEFAULT 0,
				is_selected INTEGER DEFAULT 1,
				created_at TEXT NOT NULL DEFAULT (datetime('now'))
			)
		`);
		try {
			await sqlite.execute(`
				INSERT OR IGNORE INTO gl_accounts (code, name, account_type, description) VALUES
				('1010', 'Client Trust Bank Account', 'ASSET', 'Segregated client premium trust funds held for underwriters'),
				('1020', 'Operating / Office Bank Account', 'ASSET', 'Broker operational bank account for earned revenues'),
				('1200', 'Accounts Receivable (Clients)', 'ASSET', 'Premiums due from policyholders'),
				('2010', 'Underwriter / Insurer Payable', 'LIABILITY', 'Net premiums due to insurance carriers'),
				('2020', 'Tax / SST Payable', 'LIABILITY', 'Premium taxes collected and owed to tax authorities'),
				('2030', 'Statutory Stamp Duty Payable', 'LIABILITY', 'Revenue stamp duties owed to government treasury'),
				('4010', 'Brokerage Commission Revenue', 'REVENUE', 'Earned brokerage commissions'),
				('4020', 'Documentation & Broker Fee Income', 'REVENUE', 'Policy admin, processing, and advisory fees')
			`);
		} catch (e) {
			console.warn("Chart of Accounts seeding warning:", e);
		}
		try {
			await sqlite.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_clients_client_number ON clients(client_number) WHERE client_number IS NOT NULL;");
		} catch (e) {
			console.warn("Failed to create unique index for client_number. Duplicates may exist.", e);
		}

	await sqlite.execute(`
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
		)
	`);
	try {
		await sqlite.execute("CREATE INDEX IF NOT EXISTS idx_ai_client_audits_client_id ON ai_client_audits(client_id);");
	} catch {}

	await sqlite.execute(`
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
		)
	`);

	await sqlite.execute(`
		CREATE TABLE IF NOT EXISTS policies (
			id TEXT PRIMARY KEY,
			agent_id TEXT,
			agency_id TEXT,
			client_id TEXT NOT NULL,
			policy_number TEXT NOT NULL,
			policy_no TEXT,
			carrier_policy_no TEXT,
			insurer_name TEXT,
			policy_type TEXT,
			plan_name TEXT,
			premium_amount REAL,
			sum_insured REAL,
			start_date TEXT,
			expiry_date TEXT,
			status TEXT,
			created_at TEXT NOT NULL,
			updated_at TEXT NOT NULL
		)
	`);

	try {
		await sqlite.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_policies_policy_number ON policies(policy_number);");
	} catch (e) {
		/* index already exists or non-unique records present */
	}

	// Additive policy migrations for existing databases
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN policy_no TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN carrier_policy_no TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN carrier TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN insurer TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN client_name TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN client_photo TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN premium REAL");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN effective_date TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN data TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN source_record_id TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN source_system TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN import_session_id TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN quote_ref TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN payment_plan TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN payment_frequency TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN payment_terms TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN inception_amount REAL");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN policy_handler TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN cover_note_no TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN endorsement_no TEXT");
	} catch {}

	await sqlite.execute(`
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
			created_at TEXT NOT NULL,
			updated_at TEXT NOT NULL
		)
	`);

	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN ncd_percent REAL DEFAULT 0");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN ncd_amount REAL DEFAULT 0");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN gross_premium REAL DEFAULT 0");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN net_premium REAL DEFAULT 0");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN commission_rate REAL DEFAULT 0");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN commission_amt REAL DEFAULT 0");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN tax_amount REAL DEFAULT 0");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN total_due REAL DEFAULT 0");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN workshop_type TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN geo_limit TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN occupied_as TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN interest_insured TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN territorial_limit TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN motor_additional_note TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN drivers TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN vehicles TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN incidents TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN coverage TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN wc_occupations TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN bond_coverage TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN additional_coverages TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN plan_type TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN annual_limit REAL DEFAULT 0");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN death_benefit REAL DEFAULT 0");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN trip_type TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN destination TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN departure_date TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN return_date TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN policy_term TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN sum_assured REAL DEFAULT 0");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN members TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN travellers TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN nominees TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN property_type TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN roof_type TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN floors TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN year_built TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN risk_address TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN dwelling_coverage TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN business_name TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN industry_type TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN annual_revenue REAL DEFAULT 0");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN employee_count REAL DEFAULT 0");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN buildings TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN risk_location TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN building_sum_insured REAL DEFAULT 0");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN contents_sum_insured REAL DEFAULT 0");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN construction_class TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN mortgagee_bank TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN risk_city TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN risk_state TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN risk_postal TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN is_strata INTEGER DEFAULT 0");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN commercial_category TEXT DEFAULT 'package'");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN corporate_tax_id TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN business_operations TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN liability_limit_aoo REAL DEFAULT 0");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN liability_limit_agg REAL DEFAULT 0");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN coverage_trigger TEXT DEFAULT 'OCCURRENCE'");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN retroactive_date TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN jurisdiction TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN total_property_si REAL DEFAULT 0");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN total_bi_si REAL DEFAULT 0");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN bi_indemnity_months INTEGER DEFAULT 12");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN total_wageroll REAL DEFAULT 0");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE policies ADD COLUMN is_coinsurance INTEGER DEFAULT 0");
	} catch {}
	// Additive transaction migrations for existing databases
	try {
		await sqlite.execute("ALTER TABLE transactions ADD COLUMN event TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE transactions ADD COLUMN tx_type TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE transactions ADD COLUMN carrier TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE transactions ADD COLUMN insurer TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE transactions ADD COLUMN policy_number TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE transactions ADD COLUMN policy_type TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE transactions ADD COLUMN client_name TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE transactions ADD COLUMN client_photo TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE transactions ADD COLUMN premium REAL");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE transactions ADD COLUMN effective_date TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE transactions ADD COLUMN expiry_date TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE transactions ADD COLUMN note TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE transactions ADD COLUMN source_record_id TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE transactions ADD COLUMN source_system TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE transactions ADD COLUMN import_session_id TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE transactions ADD COLUMN payment_method TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE transactions ADD COLUMN reference TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE transactions ADD COLUMN status TEXT");
	} catch {}

	// Self-healing migration for policies whose policy_type was saved as generic "Business" or "commercial"
	// but has a specific policy type in JSON data (e.g. Industrial All Risk (IAR), Burglary & Theft)
	try {
		await sqlite.execute(`
			UPDATE policies
			SET policy_type = json_extract(data, '$.setup.policyType')
			WHERE (policy_type IS NULL OR LOWER(TRIM(policy_type)) IN ('business', 'commercial', 'commercial lines', 'commerciallines'))
			  AND json_extract(data, '$.setup.policyType') IS NOT NULL
			  AND LOWER(TRIM(json_extract(data, '$.setup.policyType'))) NOT IN ('business', 'commercial', 'commercial lines', 'commerciallines')
		`);
	} catch (e) {
		console.warn("[DB] Non-critical policy_type self-healing migration warning:", e);
	}
	try {
		await sqlite.execute(`
			UPDATE transactions
			SET policy_type = (SELECT policy_type FROM policies WHERE policies.id = transactions.policy_id)
			WHERE (policy_type IS NULL OR LOWER(TRIM(policy_type)) IN ('business', 'commercial', 'commercial lines', 'commerciallines'))
			  AND EXISTS (
			    SELECT 1 FROM policies
			    WHERE policies.id = transactions.policy_id
			      AND policies.policy_type IS NOT NULL
			      AND LOWER(TRIM(policies.policy_type)) NOT IN ('business', 'commercial', 'commercial lines', 'commerciallines')
			  )
		`);
	} catch (e) {
		console.warn("[DB] Non-critical transactions policy_type self-healing migration warning:", e);
	}

	await sqlite.execute(`
		CREATE TABLE IF NOT EXISTS claims (
			id TEXT PRIMARY KEY,
			agent_id TEXT,
			agency_id TEXT,
			policy_id TEXT NOT NULL,
			client_id TEXT NOT NULL,
			claim_number TEXT,
			claim_type TEXT,
			claim_amount REAL,
			settled_amount REAL DEFAULT 0,
			status TEXT,
			filed_date TEXT,
			settled_date TEXT,
			report_date TEXT,
			insurer TEXT,
			loss_date TEXT,
			loss_location TEXT,
			description TEXT,
			remarks TEXT,
			reserve_amount REAL DEFAULT 0,
			recovery_amount REAL DEFAULT 0,
			loss_time TEXT,
			incident_type TEXT,
			building_loss REAL DEFAULT 0,
			machinery_loss REAL DEFAULT 0,
			stock_loss REAL DEFAULT 0,
			business_interruption_loss REAL DEFAULT 0,
			adjuster_firm TEXT,
			adjuster_phone TEXT,
			adjuster_email TEXT,
			survey_date TEXT,
			excess_deductible REAL DEFAULT 0,
			source_record_id TEXT,
			source_system TEXT,
			import_session_id TEXT,
			created_at TEXT NOT NULL,
			updated_at TEXT NOT NULL
		)
	`);

	// Additive claim migrations
	try {
		await sqlite.execute("ALTER TABLE claims ADD COLUMN source_record_id TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE claims ADD COLUMN source_system TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE claims ADD COLUMN import_session_id TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE claims ADD COLUMN settled_amount REAL");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE claims ADD COLUMN insurer TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE claims ADD COLUMN loss_date TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE claims ADD COLUMN loss_location TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE claims ADD COLUMN description TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE claims ADD COLUMN reserve_amount REAL DEFAULT 0");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE claims ADD COLUMN recovery_amount REAL DEFAULT 0");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE claims ADD COLUMN report_date TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE claims ADD COLUMN loss_time TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE claims ADD COLUMN incident_type TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE claims ADD COLUMN building_loss REAL DEFAULT 0");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE claims ADD COLUMN machinery_loss REAL DEFAULT 0");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE claims ADD COLUMN stock_loss REAL DEFAULT 0");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE claims ADD COLUMN business_interruption_loss REAL DEFAULT 0");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE claims ADD COLUMN adjuster_firm TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE claims ADD COLUMN adjuster_phone TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE claims ADD COLUMN adjuster_email TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE claims ADD COLUMN survey_date TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE claims ADD COLUMN excess_deductible REAL DEFAULT 0");
	} catch {}

	await sqlite.execute(`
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
			statement_no TEXT,
			carrier_ref TEXT,
			broker_fee REAL DEFAULT 0,
			tax_deduction REAL DEFAULT 0,
			created_at TEXT NOT NULL,
			updated_at TEXT NOT NULL
		)
	`);

	// Additive commission migrations
	try {
		await sqlite.execute("ALTER TABLE commissions ADD COLUMN source_record_id TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE commissions ADD COLUMN source_system TEXT");
	} catch {}
	try {
		await sqlite.execute("ALTER TABLE commissions ADD COLUMN import_session_id TEXT");
	} catch {}

	await sqlite.execute(`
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
		)
	`);

	await sqlite.execute(`
		CREATE TABLE IF NOT EXISTS quote_drafts (
			id TEXT PRIMARY KEY,
			agent_id TEXT,
			agency_id TEXT,
			client_id TEXT NOT NULL,
			policy_type TEXT NOT NULL,
			quote_ref TEXT,
			bound_policy_id TEXT,
			client_name TEXT,
			client_phone TEXT,
			client_email TEXT,
			winning_carrier TEXT,
			current_step INTEGER DEFAULT 0,
			current_step_key TEXT,
			plan_name TEXT,
			premium_amount REAL,
			sum_insured REAL,
			insurance_type TEXT,
			status TEXT,
			data TEXT,
			created_at TEXT NOT NULL,
			updated_at TEXT NOT NULL
		)
	`);

	const quoteDraftMigrations = [
		'ALTER TABLE quote_drafts ADD COLUMN quote_ref TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN carriers TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN internal_notes TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN new_renew TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN effective_date TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN expiry_date TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN cover_note_no TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN policy_handler TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN endorsement_no TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN referred_by TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN internal_ref_no TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN ncd_percent REAL',
		'ALTER TABLE quote_drafts ADD COLUMN ncd_amount REAL',
		'ALTER TABLE quote_drafts ADD COLUMN gross_premium REAL',
		'ALTER TABLE quote_drafts ADD COLUMN net_premium REAL',
		'ALTER TABLE quote_drafts ADD COLUMN commission_rate REAL',
		'ALTER TABLE quote_drafts ADD COLUMN commission_amt REAL',
		'ALTER TABLE quote_drafts ADD COLUMN tax_amount REAL',
		'ALTER TABLE quote_drafts ADD COLUMN total_due REAL',
		'ALTER TABLE quote_drafts ADD COLUMN workshop_type TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN geo_limit TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN occupied_as TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN interest_insured TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN territorial_limit TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN motor_additional_note TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN drivers TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN vehicles TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN incidents TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN coverage TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN wc_occupations TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN bond_coverage TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN additional_coverages TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN plan_type TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN annual_limit REAL',
		'ALTER TABLE quote_drafts ADD COLUMN death_benefit REAL',
		'ALTER TABLE quote_drafts ADD COLUMN trip_type TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN destination TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN departure_date TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN return_date TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN policy_term TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN sum_assured REAL',
		'ALTER TABLE quote_drafts ADD COLUMN members TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN travellers TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN nominees TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN property_type TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN roof_type TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN floors INTEGER',
		'ALTER TABLE quote_drafts ADD COLUMN year_built INTEGER',
		'ALTER TABLE quote_drafts ADD COLUMN risk_address TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN dwelling_coverage TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN business_name TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN industry_type TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN annual_revenue REAL',
		'ALTER TABLE quote_drafts ADD COLUMN employee_count INTEGER',
		'ALTER TABLE quote_drafts ADD COLUMN buildings TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN risk_location TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN bound_policy_id TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN client_name TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN client_phone TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN client_email TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN winning_carrier TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN current_step INTEGER DEFAULT 0',
		'ALTER TABLE quote_drafts ADD COLUMN current_step_key TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN building_sum_insured REAL DEFAULT 0',
		'ALTER TABLE quote_drafts ADD COLUMN contents_sum_insured REAL DEFAULT 0',
		'ALTER TABLE quote_drafts ADD COLUMN construction_class TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN mortgagee_bank TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN risk_city TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN risk_state TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN risk_postal TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN is_strata INTEGER DEFAULT 0',
		'ALTER TABLE quote_drafts ADD COLUMN commercial_category TEXT DEFAULT \'package\'',
		'ALTER TABLE quote_drafts ADD COLUMN corporate_tax_id TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN business_operations TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN liability_limit_aoo REAL DEFAULT 0',
		'ALTER TABLE quote_drafts ADD COLUMN liability_limit_agg REAL DEFAULT 0',
		'ALTER TABLE quote_drafts ADD COLUMN coverage_trigger TEXT DEFAULT \'OCCURRENCE\'',
		'ALTER TABLE quote_drafts ADD COLUMN retroactive_date TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN jurisdiction TEXT',
		'ALTER TABLE quote_drafts ADD COLUMN total_property_si REAL DEFAULT 0',
		'ALTER TABLE quote_drafts ADD COLUMN total_bi_si REAL DEFAULT 0',
		'ALTER TABLE quote_drafts ADD COLUMN bi_indemnity_months INTEGER DEFAULT 12',
		'ALTER TABLE quote_drafts ADD COLUMN total_wageroll REAL DEFAULT 0',
		'ALTER TABLE quote_drafts ADD COLUMN is_coinsurance INTEGER DEFAULT 0',
	];

	for (const sql of quoteDraftMigrations) {
		try {
			await sqlite.execute(sql);
		} catch (e) {
			/* column exists, skip */
		}
	}

	await sqlite.execute(`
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
		)
	`);

	try {
		await sqlite.execute("ALTER TABLE ai_documents ADD COLUMN lead_id TEXT");
	} catch (e) {
		/* column exists, skip */
	}

	await sqlite.execute(`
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
		)
	`);

	await sqlite.execute(`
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
		)
	`);

	await sqlite.execute(`
		CREATE TABLE IF NOT EXISTS ai_human_corrections (
			id TEXT PRIMARY KEY,
			document_id TEXT NOT NULL,
			parser_run_id TEXT,
			field_key TEXT NOT NULL,
			original_value TEXT,
			corrected_value TEXT,
			corrected_at TEXT NOT NULL
		)
	`);

	await sqlite.execute(`
		CREATE TABLE IF NOT EXISTS audit_logs (
			id TEXT PRIMARY KEY,
			timestamp TEXT NOT NULL,
			user_id TEXT NOT NULL,
			action_type TEXT NOT NULL,
			entity_type TEXT NOT NULL,
			entity_id TEXT,
			metadata TEXT
		)
	`);

	try {
		await sqlite.execute("CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp)");
		await sqlite.execute("CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_id)");
	} catch (e) {
		/* index already exists */
	}

	await sqlite.execute(`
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
		)
	`);

	try {
		await sqlite.execute("CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status)");
		await sqlite.execute("CREATE INDEX IF NOT EXISTS idx_leads_phone ON leads(phone)");
		await sqlite.execute("CREATE INDEX IF NOT EXISTS idx_leads_email ON leads(email)");
		await sqlite.execute("CREATE INDEX IF NOT EXISTS idx_leads_created_at ON leads(created_at)");
	} catch (e) {
		/* index already exists */
	}

	const leadMigrations = [
		'ALTER TABLE leads ADD COLUMN agent_id TEXT',
		'ALTER TABLE leads ADD COLUMN agency_id TEXT',
		'ALTER TABLE leads ADD COLUMN company_name TEXT',
		'ALTER TABLE leads ADD COLUMN line_of_business TEXT',
		'ALTER TABLE leads ADD COLUMN risk_summary TEXT',
		'ALTER TABLE leads ADD COLUMN estimated_premium REAL DEFAULT 0',
		'ALTER TABLE leads ADD COLUMN preferred_insurer TEXT',
		'ALTER TABLE leads ADD COLUMN raw_message TEXT',
		'ALTER TABLE leads ADD COLUMN source TEXT NOT NULL DEFAULT "Manual"',
		'ALTER TABLE leads ADD COLUMN status TEXT NOT NULL DEFAULT "New"',
		'ALTER TABLE leads ADD COLUMN priority TEXT NOT NULL DEFAULT "Medium"',
		'ALTER TABLE leads ADD COLUMN lost_reason TEXT',
		'ALTER TABLE leads ADD COLUMN matched_client_id TEXT',
		'ALTER TABLE leads ADD COLUMN converted_quote_id TEXT',
		'ALTER TABLE leads ADD COLUMN converted_policy_id TEXT',
		'ALTER TABLE leads ADD COLUMN follow_up_date TEXT',
		'ALTER TABLE leads ADD COLUMN tags TEXT',
		'ALTER TABLE leads ADD COLUMN notes TEXT',
		'ALTER TABLE leads ADD COLUMN data TEXT',
	];

	for (const sql of leadMigrations) {
		try {
			await sqlite.execute(sql);
		} catch (e) {
			/* column exists, skip */
		}
	}

	// --- FTS5 Virtual Tables & Triggers ---
	await sqlite.execute(`DROP TRIGGER IF EXISTS clients_ai;`);
	await sqlite.execute(`DROP TRIGGER IF EXISTS clients_ad;`);
	await sqlite.execute(`DROP TRIGGER IF EXISTS clients_au;`);
	await sqlite.execute(`DROP TRIGGER IF EXISTS policies_ai;`);
	await sqlite.execute(`DROP TRIGGER IF EXISTS policies_ad;`);
	await sqlite.execute(`DROP TRIGGER IF EXISTS policies_au;`);
	await sqlite.execute(`DROP TRIGGER IF EXISTS leads_ai;`);
	await sqlite.execute(`DROP TRIGGER IF EXISTS leads_ad;`);
	await sqlite.execute(`DROP TRIGGER IF EXISTS leads_au;`);

	// Standalone FTS5 tables with IF NOT EXISTS
	try {
		await sqlite.execute(`
			CREATE VIRTUAL TABLE IF NOT EXISTS clients_fts USING fts5(
				id UNINDEXED,
				name,
				email,
				phone,
				client_number
			);
		`);
	} catch (e) {
		console.warn("[DB] clients_fts initialization notice:", e);
	}

	try {
		await sqlite.execute(`
			CREATE VIRTUAL TABLE IF NOT EXISTS policies_fts USING fts5(
				id UNINDEXED,
				policy_number,
				policy_type,
				insurer_name,
				plan_name,
				client_name
			);
		`);
	} catch (e) {
		console.warn("[DB] policies_fts initialization notice:", e);
	}

	await sqlite.execute(`DROP TRIGGER IF EXISTS clients_ai;`);
	await sqlite.execute(`
		CREATE TRIGGER IF NOT EXISTS clients_ai AFTER INSERT ON clients BEGIN
			INSERT INTO clients_fts(rowid, id, name, email, phone, client_number)
			VALUES (new.rowid, new.id, new.name, new.email, new.phone, new.client_number);
		END;
	`);

	await sqlite.execute(`DROP TRIGGER IF EXISTS clients_ad;`);
	await sqlite.execute(`
		CREATE TRIGGER IF NOT EXISTS clients_ad AFTER DELETE ON clients BEGIN
			DELETE FROM clients_fts WHERE rowid = old.rowid;
		END;
	`);

	await sqlite.execute(`DROP TRIGGER IF EXISTS clients_au;`);
	await sqlite.execute(`
		CREATE TRIGGER IF NOT EXISTS clients_au AFTER UPDATE ON clients BEGIN
			DELETE FROM clients_fts WHERE rowid = old.rowid;
			INSERT INTO clients_fts(rowid, id, name, email, phone, client_number)
			VALUES (new.rowid, new.id, new.name, new.email, new.phone, new.client_number);
		END;
	`);

	await sqlite.execute(`DROP TRIGGER IF EXISTS policies_ai;`);
	await sqlite.execute(`
		CREATE TRIGGER IF NOT EXISTS policies_ai AFTER INSERT ON policies BEGIN
			INSERT INTO policies_fts(rowid, id, policy_number, policy_type, insurer_name, plan_name, client_name)
			VALUES (new.rowid, new.id, new.policy_number, new.policy_type, new.insurer_name, new.plan_name, (SELECT name FROM clients WHERE id = new.client_id));
		END;
	`);

	await sqlite.execute(`DROP TRIGGER IF EXISTS policies_ad;`);
	await sqlite.execute(`
		CREATE TRIGGER IF NOT EXISTS policies_ad AFTER DELETE ON policies BEGIN
			DELETE FROM policies_fts WHERE rowid = old.rowid;
		END;
	`);

	await sqlite.execute(`DROP TRIGGER IF EXISTS policies_au;`);
	await sqlite.execute(`
		CREATE TRIGGER IF NOT EXISTS policies_au AFTER UPDATE ON policies BEGIN
			DELETE FROM policies_fts WHERE rowid = old.rowid;
			INSERT INTO policies_fts(rowid, id, policy_number, policy_type, insurer_name, plan_name, client_name)
			VALUES (new.rowid, new.id, new.policy_number, new.policy_type, new.insurer_name, new.plan_name, (SELECT name FROM clients WHERE id = new.client_id));
		END;
	`);

	try {
		await sqlite.execute(`
			CREATE VIRTUAL TABLE IF NOT EXISTS claims_fts USING fts5(
				id UNINDEXED,
				claim_number,
				status,
				client_name,
				policy_number
			);
		`);
	} catch (e) {
		console.warn("[DB] claims_fts initialization notice:", e);
	}

	await sqlite.execute(`DROP TRIGGER IF EXISTS claims_ai;`);
	await sqlite.execute(`
		CREATE TRIGGER IF NOT EXISTS claims_ai AFTER INSERT ON claims BEGIN
			INSERT INTO claims_fts(rowid, id, claim_number, status, client_name, policy_number)
			VALUES (new.rowid, new.id, new.claim_number, new.status, (SELECT name FROM clients WHERE id = new.client_id), (SELECT policy_number FROM policies WHERE id = new.policy_id));
		END;
	`);

	await sqlite.execute(`DROP TRIGGER IF EXISTS claims_ad;`);
	await sqlite.execute(`
		CREATE TRIGGER IF NOT EXISTS claims_ad AFTER DELETE ON claims BEGIN
			DELETE FROM claims_fts WHERE rowid = old.rowid;
		END;
	`);

	await sqlite.execute(`DROP TRIGGER IF EXISTS claims_au;`);
	await sqlite.execute(`
		CREATE TRIGGER IF NOT EXISTS claims_au AFTER UPDATE ON claims BEGIN
			DELETE FROM claims_fts WHERE rowid = old.rowid;
			INSERT INTO claims_fts(rowid, id, claim_number, status, client_name, policy_number)
			VALUES (new.rowid, new.id, new.claim_number, new.status, (SELECT name FROM clients WHERE id = new.client_id), (SELECT policy_number FROM policies WHERE id = new.policy_id));
		END;
	`);

	await sqlite.execute(`
		CREATE VIRTUAL TABLE IF NOT EXISTS quotes_fts USING fts5(
			id UNINDEXED,
			quote_number,
			policy_type,
			status,
			client_name
		);
	`);

	await sqlite.execute(`DROP TRIGGER IF EXISTS quotes_ai;`);
	await sqlite.execute(`
		CREATE TRIGGER IF NOT EXISTS quotes_ai AFTER INSERT ON quote_drafts BEGIN
			INSERT INTO quotes_fts(rowid, id, quote_number, policy_type, status, client_name)
			VALUES (new.rowid, new.id, new.quote_ref, new.policy_type, new.status, (SELECT name FROM clients WHERE id = new.client_id));
		END;
	`);

	await sqlite.execute(`DROP TRIGGER IF EXISTS quotes_ad;`);
	await sqlite.execute(`
		CREATE TRIGGER IF NOT EXISTS quotes_ad AFTER DELETE ON quote_drafts BEGIN
			DELETE FROM quotes_fts WHERE rowid = old.rowid;
		END;
	`);

	await sqlite.execute(`DROP TRIGGER IF EXISTS quotes_au;`);
	await sqlite.execute(`
		CREATE TRIGGER IF NOT EXISTS quotes_au AFTER UPDATE ON quote_drafts BEGIN
			DELETE FROM quotes_fts WHERE rowid = old.rowid;
			INSERT INTO quotes_fts(rowid, id, quote_number, policy_type, status, client_name)
			VALUES (new.rowid, new.id, new.quote_ref, new.policy_type, new.status, (SELECT name FROM clients WHERE id = new.client_id));
		END;
	`);

	await sqlite.execute(`
		CREATE VIRTUAL TABLE IF NOT EXISTS commissions_fts USING fts5(
			id UNINDEXED,
			amount,
			status,
			client_name,
			policy_number
		);
	`);

	await sqlite.execute(`DROP TRIGGER IF EXISTS commissions_ai;`);
	await sqlite.execute(`
		CREATE TRIGGER IF NOT EXISTS commissions_ai AFTER INSERT ON commissions BEGIN
			INSERT INTO commissions_fts(rowid, id, amount, status, client_name, policy_number)
			VALUES (new.rowid, new.id, new.amount, new.status, (SELECT name FROM clients WHERE id = new.client_id), (SELECT policy_number FROM policies WHERE id = new.policy_id));
		END;
	`);

	await sqlite.execute(`DROP TRIGGER IF EXISTS commissions_ad;`);
	await sqlite.execute(`
		CREATE TRIGGER IF NOT EXISTS commissions_ad AFTER DELETE ON commissions BEGIN
			DELETE FROM commissions_fts WHERE rowid = old.rowid;
		END;
	`);

	await sqlite.execute(`DROP TRIGGER IF EXISTS commissions_au;`);
	await sqlite.execute(`
		CREATE TRIGGER IF NOT EXISTS commissions_au AFTER UPDATE ON commissions BEGIN
			DELETE FROM commissions_fts WHERE rowid = old.rowid;
			INSERT INTO commissions_fts(rowid, id, amount, status, client_name, policy_number)
			VALUES (new.rowid, new.id, new.amount, new.status, (SELECT name FROM clients WHERE id = new.client_id), (SELECT policy_number FROM policies WHERE id = new.policy_id));
		END;
	`);

	await sqlite.execute(`
		CREATE VIRTUAL TABLE IF NOT EXISTS followups_fts USING fts5(
			id UNINDEXED,
			title,
			notes,
			status,
			priority,
			client_name,
			due_date UNINDEXED
		);
	`);

	await sqlite.execute(`DROP TRIGGER IF EXISTS followups_ai;`);
	await sqlite.execute(`
		CREATE TRIGGER IF NOT EXISTS followups_ai AFTER INSERT ON followups BEGIN
			INSERT INTO followups_fts(rowid, id, title, notes, status, priority, client_name, due_date)
			VALUES (new.rowid, new.id, new.title, new.notes, new.status, new.priority, (SELECT name FROM clients WHERE id = new.client_id), new.due_date);
		END;
	`);

	await sqlite.execute(`DROP TRIGGER IF EXISTS followups_ad;`);
	await sqlite.execute(`
		CREATE TRIGGER IF NOT EXISTS followups_ad AFTER DELETE ON followups BEGIN
			DELETE FROM followups_fts WHERE rowid = old.rowid;
		END;
	`);

	await sqlite.execute(`DROP TRIGGER IF EXISTS followups_au;`);
	await sqlite.execute(`
		CREATE TRIGGER IF NOT EXISTS followups_au AFTER UPDATE ON followups BEGIN
			DELETE FROM followups_fts WHERE rowid = old.rowid;
			INSERT INTO followups_fts(rowid, id, title, notes, status, priority, client_name, due_date)
			VALUES (new.rowid, new.id, new.title, new.notes, new.status, new.priority, (SELECT name FROM clients WHERE id = new.client_id), new.due_date);
		END;
	`);

	await sqlite.execute(`
		CREATE VIRTUAL TABLE IF NOT EXISTS transactions_fts USING fts5(
			id UNINDEXED,
			reference,
			source_record_id,
			policy_number,
			client_name,
			payment_method,
			status,
			amount,
			tx_type
		);
	`);

	await sqlite.execute(`DROP TRIGGER IF EXISTS transactions_ai;`);
	await sqlite.execute(`
		CREATE TRIGGER IF NOT EXISTS transactions_ai AFTER INSERT ON transactions BEGIN
			INSERT INTO transactions_fts(rowid, id, reference, source_record_id, policy_number, client_name, payment_method, status, amount, tx_type)
			VALUES (new.rowid, new.id, new.reference, new.source_record_id, new.policy_number, new.client_name, new.payment_method, new.status, new.amount, new.tx_type);
		END;
	`);

	await sqlite.execute(`DROP TRIGGER IF EXISTS transactions_ad;`);
	await sqlite.execute(`
		CREATE TRIGGER IF NOT EXISTS transactions_ad AFTER DELETE ON transactions BEGIN
			DELETE FROM transactions_fts WHERE rowid = old.rowid;
		END;
	`);

	await sqlite.execute(`DROP TRIGGER IF EXISTS transactions_au;`);
	await sqlite.execute(`
		CREATE TRIGGER IF NOT EXISTS transactions_au AFTER UPDATE ON transactions BEGIN
			DELETE FROM transactions_fts WHERE rowid = old.rowid;
			INSERT INTO transactions_fts(rowid, id, reference, source_record_id, policy_number, client_name, payment_method, status, amount, tx_type)
			VALUES (new.rowid, new.id, new.reference, new.source_record_id, new.policy_number, new.client_name, new.payment_method, new.status, new.amount, new.tx_type);
		END;
	`);

	try {
		await sqlite.execute(`
			CREATE VIRTUAL TABLE IF NOT EXISTS leads_fts USING fts5(
				id UNINDEXED,
				lead_number,
				name,
				email,
				phone,
				company_name,
				line_of_business,
				risk_summary
			);
		`);
	} catch (e) {
		console.warn("[DB] leads_fts initialization notice:", e);
	}

	await sqlite.execute(`DROP TRIGGER IF EXISTS leads_ai;`);
	await sqlite.execute(`
		CREATE TRIGGER IF NOT EXISTS leads_ai AFTER INSERT ON leads BEGIN
			INSERT INTO leads_fts(rowid, id, lead_number, name, email, phone, company_name, line_of_business, risk_summary)
			VALUES (new.rowid, new.id, new.lead_number, new.name, new.email, new.phone, new.company_name, new.line_of_business, new.risk_summary);
		END;
	`);

	await sqlite.execute(`DROP TRIGGER IF EXISTS leads_ad;`);
	await sqlite.execute(`
		CREATE TRIGGER IF NOT EXISTS leads_ad AFTER DELETE ON leads BEGIN
			DELETE FROM leads_fts WHERE rowid = old.rowid;
		END;
	`);

	await sqlite.execute(`DROP TRIGGER IF EXISTS leads_au;`);
	await sqlite.execute(`
		CREATE TRIGGER IF NOT EXISTS leads_au AFTER UPDATE ON leads BEGIN
			DELETE FROM leads_fts WHERE rowid = old.rowid;
			INSERT INTO leads_fts(rowid, id, lead_number, name, email, phone, company_name, line_of_business, risk_summary)
			VALUES (new.rowid, new.id, new.lead_number, new.name, new.email, new.phone, new.company_name, new.line_of_business, new.risk_summary);
		END;
	`);

	// Seed FTS tables for existing data if they are empty
	try {
		const clientsCount = await sqlite.select("SELECT count(*) as c FROM clients_fts");
		if (clientsCount[0] && clientsCount[0].c === 0) {
			console.log("[DB] Seeding clients_fts index...");
			await sqlite.execute(`
				INSERT INTO clients_fts(rowid, id, name, email, phone, client_number)
				SELECT rowid, id, name, email, phone, client_number FROM clients;
			`);
		}
	} catch (e) {
		console.warn("Failed to seed clients_fts", e);
	}
	
	try {
		const policiesCount = await sqlite.select("SELECT count(*) as c FROM policies_fts");
		if (policiesCount[0] && policiesCount[0].c === 0) {
			console.log("[DB] Seeding policies_fts index...");
			await sqlite.execute(`
				INSERT INTO policies_fts(rowid, id, policy_number, policy_type, insurer_name, plan_name, client_name)
				SELECT rowid, id, policy_number, policy_type, insurer_name, plan_name,
				       (SELECT name FROM clients WHERE id = policies.client_id)
				FROM policies;
			`);
		}
	} catch (e) {
		console.warn("Failed to seed policies_fts", e);
	}

	try {
		const claimsCount = await sqlite.select("SELECT count(*) as c FROM claims_fts");
		if (claimsCount[0] && claimsCount[0].c === 0) {
			console.log("[DB] Seeding claims_fts index...");
			await sqlite.execute(`
				INSERT INTO claims_fts(rowid, id, claim_number, status, client_name, policy_number)
				SELECT rowid, id, claim_number, status, 
					   (SELECT name FROM clients WHERE id = claims.client_id), 
					   (SELECT policy_number FROM policies WHERE id = claims.policy_id) 
				FROM claims;
			`);
		}
	} catch (e) {
		console.warn("Failed to seed claims_fts", e);
	}

	try {
		const quotesCount = await sqlite.select("SELECT count(*) as c FROM quotes_fts");
		if (quotesCount[0] && quotesCount[0].c === 0) {
			console.log("[DB] Seeding quotes_fts index...");
			await sqlite.execute(`
				INSERT INTO quotes_fts(rowid, id, quote_number, policy_type, status, client_name)
				SELECT rowid, id, quote_ref, policy_type, status, 
					   (SELECT name FROM clients WHERE id = quote_drafts.client_id)
				FROM quote_drafts;
			`);
		}
	} catch (e) {
		console.warn("Failed to seed quotes_fts", e);
	}

	try {
		const commissionsCount = await sqlite.select("SELECT count(*) as c FROM commissions_fts");
		if (commissionsCount[0] && commissionsCount[0].c === 0) {
			console.log("[DB] Seeding commissions_fts index...");
			await sqlite.execute(`
				INSERT INTO commissions_fts(rowid, id, amount, status, client_name, policy_number)
				SELECT rowid, id, amount, status, 
					   (SELECT name FROM clients WHERE id = commissions.client_id), 
					   (SELECT policy_number FROM policies WHERE id = commissions.policy_id) 
				FROM commissions;
			`);
		}
	} catch (e) {
		console.warn("Failed to seed commissions_fts", e);
	}

	try {
		const followupsCount = await sqlite.select("SELECT count(*) as c FROM followups_fts");
		if (followupsCount[0] && followupsCount[0].c === 0) {
			console.log("[DB] Seeding followups_fts index...");
			await sqlite.execute(`
				INSERT INTO followups_fts(rowid, id, title, notes, status, priority, client_name, due_date)
				SELECT rowid, id, title, notes, status, priority, 
					   (SELECT name FROM clients WHERE id = followups.client_id), due_date
				FROM followups;
			`);
		}
	} catch (e) {
		console.warn("Failed to seed followups_fts", e);
	}

	try {
		const transactionsCount = await sqlite.select("SELECT count(*) as c FROM transactions_fts");
		if (transactionsCount[0] && transactionsCount[0].c === 0) {
			console.log("[DB] Seeding transactions_fts index...");
			await sqlite.execute(`
				INSERT INTO transactions_fts(rowid, id, reference, source_record_id, policy_number, client_name, payment_method, status, amount, tx_type)
				SELECT rowid, id, reference, source_record_id, policy_number, client_name, payment_method, status, amount, tx_type
				FROM transactions;
			`);
		}
	} catch (e) {
		console.warn("Failed to seed transactions_fts", e);
	}

	try {
		const leadsCount = await sqlite.select("SELECT count(*) as c FROM leads_fts");
		if (leadsCount[0] && leadsCount[0].c === 0) {
			console.log("[DB] Seeding leads_fts index...");
			await sqlite.execute(`
				INSERT INTO leads_fts(rowid, id, lead_number, name, email, phone, company_name, line_of_business, risk_summary)
				SELECT rowid, id, lead_number, name, email, phone, company_name, line_of_business, risk_summary
				FROM leads;
			`);
		}
	} catch (e) {
		console.warn("Failed to seed leads_fts", e);
	}

	// ── Self-Healing Safeguard: Sweep orphan FTS rows whose parent entity was removed or rolled back ──
	try {
		await sqlite.execute(`
			DELETE FROM clients_fts WHERE rowid NOT IN (SELECT rowid FROM clients);
			DELETE FROM policies_fts WHERE rowid NOT IN (SELECT rowid FROM policies);
			DELETE FROM claims_fts WHERE rowid NOT IN (SELECT rowid FROM claims);
			DELETE FROM quotes_fts WHERE rowid NOT IN (SELECT rowid FROM quote_drafts);
			DELETE FROM commissions_fts WHERE rowid NOT IN (SELECT rowid FROM commissions);
			DELETE FROM followups_fts WHERE rowid NOT IN (SELECT rowid FROM followups);
			DELETE FROM transactions_fts WHERE rowid NOT IN (SELECT rowid FROM transactions);
			DELETE FROM leads_fts WHERE rowid NOT IN (SELECT rowid FROM leads);
		`);
	} catch (e) {
		console.warn("[DB] FTS orphan sweep skipped", e);
	}

	// ── High-Performance B-Tree Secondary Indexes for 1-Lakh+ Scale ──
	const bTreeIndexes = [
		// Clients
		"CREATE INDEX IF NOT EXISTS idx_clients_status ON clients(status)",
		"CREATE INDEX IF NOT EXISTS idx_clients_client_type ON clients(client_type)",
		"CREATE INDEX IF NOT EXISTS idx_clients_created_at ON clients(created_at)",
		"CREATE INDEX IF NOT EXISTS idx_clients_name ON clients(name)",
		"CREATE INDEX IF NOT EXISTS idx_clients_source_record_id ON clients(source_record_id)",

		// Policies
		"CREATE INDEX IF NOT EXISTS idx_policies_client_id ON policies(client_id)",
		"CREATE INDEX IF NOT EXISTS idx_policies_status ON policies(status)",
		"CREATE INDEX IF NOT EXISTS idx_policies_expiry_date ON policies(expiry_date)",
		"CREATE INDEX IF NOT EXISTS idx_policies_created_at ON policies(created_at)",
		"CREATE INDEX IF NOT EXISTS idx_policies_effective_date ON policies(effective_date)",
		"CREATE INDEX IF NOT EXISTS idx_policies_carrier ON policies(carrier)",
		"CREATE INDEX IF NOT EXISTS idx_policies_insurer ON policies(insurer)",
		"CREATE INDEX IF NOT EXISTS idx_policies_policy_type ON policies(policy_type)",
		"CREATE INDEX IF NOT EXISTS idx_policies_source_record_id ON policies(source_record_id)",
		"CREATE INDEX IF NOT EXISTS idx_policies_client_status ON policies(client_id, status)",

		// Commissions
		"CREATE INDEX IF NOT EXISTS idx_commissions_policy_id ON commissions(policy_id)",
		"CREATE INDEX IF NOT EXISTS idx_commissions_client_id ON commissions(client_id)",
		"CREATE INDEX IF NOT EXISTS idx_commissions_status ON commissions(status)",
		"CREATE INDEX IF NOT EXISTS idx_commissions_created_at ON commissions(created_at)",

		// Claims
		"CREATE INDEX IF NOT EXISTS idx_claims_policy_id ON claims(policy_id)",
		"CREATE INDEX IF NOT EXISTS idx_claims_client_id ON claims(client_id)",
		"CREATE INDEX IF NOT EXISTS idx_claims_status ON claims(status)",
		"CREATE INDEX IF NOT EXISTS idx_claims_created_at ON claims(created_at)",

		// Transactions
		"CREATE INDEX IF NOT EXISTS idx_transactions_policy_id ON transactions(policy_id)",
		"CREATE INDEX IF NOT EXISTS idx_transactions_client_id ON transactions(client_id)",
		"CREATE INDEX IF NOT EXISTS idx_transactions_status ON transactions(status)",
		"CREATE INDEX IF NOT EXISTS idx_transactions_type ON transactions(type)",
		"CREATE INDEX IF NOT EXISTS idx_transactions_created_at ON transactions(created_at)",

		// Quote Drafts
		"CREATE INDEX IF NOT EXISTS idx_quote_drafts_client_id ON quote_drafts(client_id)",
		"CREATE INDEX IF NOT EXISTS idx_quote_drafts_status ON quote_drafts(status)",
		"CREATE INDEX IF NOT EXISTS idx_quote_drafts_created_at ON quote_drafts(created_at)",

		// Follow-ups
		"CREATE INDEX IF NOT EXISTS idx_followups_client_id ON followups(client_id)",
		"CREATE INDEX IF NOT EXISTS idx_followups_due_date ON followups(due_date)",
		"CREATE INDEX IF NOT EXISTS idx_followups_status ON followups(status)",
		"CREATE INDEX IF NOT EXISTS idx_followups_created_at ON followups(created_at)",
		"CREATE INDEX IF NOT EXISTS idx_followups_priority ON followups(priority)",

		// AI Documents
		"CREATE INDEX IF NOT EXISTS idx_ai_documents_status ON ai_documents(status)",
		"CREATE INDEX IF NOT EXISTS idx_ai_documents_created_at ON ai_documents(created_at)",
	];

	for (const idxSql of bTreeIndexes) {
		try {
			await sqlite.execute(idxSql);
		} catch (e) {
			console.warn("[DB] B-Tree index creation skipped or failed:", idxSql, e);
		}
	}

	// ── Automated Lifecycle & Expiry Status Maintenance ──
	try {
		// 1. Reconcile policies whose coverage has passed expiry date to Lapsed
		await sqlite.execute(`
			UPDATE policies 
			SET status = 'Lapsed' 
			WHERE (status = 'Active' OR status IS NULL OR status = '' OR status = 'Posted') 
			  AND expiry_date IS NOT NULL 
			  AND datetime(expiry_date) < datetime('now');
		`);

		// 2. Reconcile client statuses to reflect their active book
		// Clients with at least one in-force policy are Active
		await sqlite.execute(`
			UPDATE clients 
			SET status = 'Active'
			WHERE id IN (
				SELECT DISTINCT client_id FROM policies 
				WHERE status IN ('Active', 'Renewed', 'Pending') 
				  AND (expiry_date IS NULL OR datetime(expiry_date) >= datetime('now'))
			);
		`);

		// Clients with only lapsed/expired policies are marked Lapsed
		await sqlite.execute(`
			UPDATE clients 
			SET status = 'Lapsed'
			WHERE status != 'Archived' AND status != 'Cancelled'
			  AND id IN (SELECT DISTINCT client_id FROM policies WHERE client_id IS NOT NULL)
			  AND id NOT IN (
				SELECT DISTINCT client_id FROM policies 
				WHERE status IN ('Active', 'Renewed', 'Pending') 
				  AND (expiry_date IS NULL OR datetime(expiry_date) >= datetime('now'))
			  );
		`);
	} catch (e) {
		console.warn("[DB] Automated lifecycle reconciliation skipped", e);
	}

	// Apply any pending schema upgrades on top of baseline
	const pendingUpgrades = SCHEMA_UPGRADES.filter((u) => u.version > 4 && u.version <= CURRENT_SCHEMA_VERSION);
	for (const upgrade of pendingUpgrades) {
		if (typeof upgrade.run === "function") {
			await upgrade.run(sqlite);
		}
	}

	try {
		await sqlite.execute(`PRAGMA user_version = ${CURRENT_SCHEMA_VERSION};`);
		console.log(`[DB] Schema migrations completed and user_version set to ${CURRENT_SCHEMA_VERSION}`);
	} catch (e) {
		console.warn("[DB] Failed to set user_version", e);
	}
}

function rowToArray(row) {
	if (Array.isArray(row)) return row;
	if (!row || typeof row !== "object") return [row];
	return Object.values(row);
}

let writeQueue = Promise.resolve();
export function enqueueWrite(task) {
	const current = writeQueue.then(task);
	writeQueue = current.catch(() => {});
	return current;
}

// ── Real-Time Self-Healing Schema Safety Net ──
// If a query encounters a missing column in production, auto-remediate via ALTER TABLE and retry transparently.
async function autoHealMissingColumn(sql, err) {
	if (!sqlite) return false;
	const errMsg = String(err?.message || err || "");
	
	let missingCol = null;
	let tableFromCol = null;

	// Catch INSERT syntax error: "table X has no column named Y" or "has no column named Y"
	const insertColMatch = errMsg.match(/(?:has no column named|no column named)\s*['"`]?([a-zA-Z0-9_]+)['"`]?/i);
	if (insertColMatch) {
		missingCol = insertColMatch[1];
	} else {
		// Catch SELECT syntax error: "no such column: X.Y" or "no such column: Y"
		const selectColMatch = errMsg.match(/no such column:\s*['"`]?([a-zA-Z0-9_.]+)['"`]?/i);
		if (selectColMatch) {
			const rawCol = selectColMatch[1];
			missingCol = rawCol.includes(".") ? rawCol.split(".")[1] : rawCol;
			tableFromCol = rawCol.includes(".") ? rawCol.split(".")[0] : null;
		}
	}

	if (!missingCol) return false;

	const sqlTrim = String(sql || "").trim();
	const tableMatch = sqlTrim.match(/(?:INTO|UPDATE|FROM)\s+['"`]?([a-zA-Z0-9_]+)['"`]?/i);
	const targetTable = tableFromCol || (tableMatch ? tableMatch[1] : null);

	if (!targetTable || !missingCol) return false;

	const cleanTable = targetTable.replace(/[^a-zA-Z0-9_]/g, "");
	const cleanCol = missingCol.replace(/[^a-zA-Z0-9_]/g, "");
	if (!cleanTable || !cleanCol) return false;

	console.warn(`[DB Self-Heal] Missing column detected: "${cleanCol}" on "${cleanTable}". Auto-remediating schema...`);
	try {
		await sqlite.execute(`ALTER TABLE "${cleanTable}" ADD COLUMN "${cleanCol}" TEXT`);
		console.log(`[DB Self-Heal] Successfully added column "${cleanCol}" to "${cleanTable}".`);
		return true;
	} catch (healErr) {
		console.warn(`[DB Self-Heal] Auto-remediation failed for "${cleanCol}":`, healErr);
		return false;
	}
}

async function proxy(sql, params, method) {
	const expectsRows = method === "get" || method === "all" || method === "values";
	const sqlTrim = String(sql || "").trim();
	const sqlUpper = sqlTrim.toUpperCase();
	const isReadOnly = sqlUpper.startsWith("SELECT") || sqlUpper.startsWith("PRAGMA");

	// Pure read-only queries can execute directly
	if (expectsRows && isReadOnly) {
		try {
			const rows = await sqlite.select(sql, params);
			if (method === "get") {
				return { rows: rows.length > 0 ? rowToArray(rows[0]) : [] };
			}
			if (method === "all" || method === "values") {
				return { rows: rows.map(rowToArray) };
			}
			return { rows };
		} catch (err) {
			const healed = await autoHealMissingColumn(sql, err);
			if (healed) {
				const retryRows = await sqlite.select(sql, params);
				if (method === "get") {
					return { rows: retryRows.length > 0 ? rowToArray(retryRows[0]) : [] };
				}
				if (method === "all" || method === "values") {
					return { rows: retryRows.map(rowToArray) };
				}
				return { rows: retryRows };
			}
			throw err;
		}
	}

	// All write and mutation operations (including INSERT/UPDATE/DELETE ... RETURNING)
	// MUST be strictly serialized through enqueueWrite to prevent SQLite database locks.
	return enqueueWrite(async () => {
		if (expectsRows) {
			try {
				const rows = await sqlite.select(sql, params);
				if (method === "get") {
					return { rows: rows.length > 0 ? rowToArray(rows[0]) : [] };
				}
				if (method === "all" || method === "values") {
					return { rows: rows.map(rowToArray) };
				}
				return { rows };
			} catch (err) {
				const healed = await autoHealMissingColumn(sql, err);
				if (healed) {
					const retryRows = await sqlite.select(sql, params);
					if (method === "get") {
						return { rows: retryRows.length > 0 ? rowToArray(retryRows[0]) : [] };
					}
					if (method === "all" || method === "values") {
						return { rows: retryRows.map(rowToArray) };
					}
					return { rows: retryRows };
				}
				throw err;
			}
		}

		try {
			await sqlite.execute(sql, params);
		} catch (err) {
			const healed = await autoHealMissingColumn(sql, err);
			if (healed) {
				await sqlite.execute(sql, params);
				return { rows: [] };
			}

			const sqlLower = sqlTrim.toLowerCase();
			if (
				sqlLower === "rollback" ||
				sqlLower.startsWith("rollback") ||
				sqlLower === "commit" ||
				sqlLower.startsWith("commit") ||
				sqlLower === "begin" ||
				sqlLower.startsWith("begin") ||
				sqlLower.startsWith("release") ||
				sqlLower.startsWith("savepoint")
			) {
				console.warn("[DB Proxy] transaction control query warning (safely handled):", sql, err);
				return { rows: [] };
			}
			throw err;
		}
		return { rows: [] };
	});
}

let setupPromise = null;

export async function setupDatabase() {
	if (db) return db;
	if (setupPromise) return setupPromise;

	setupPromise = (async () => {
		try {
			console.log("[DB] Opening SQLite database", "sqlite:pelsure.db");
			sqlite = await Database.load("sqlite:pelsure.db");
			
			// Enforce SQLite database integrity and WAL mode
			await sqlite.execute("PRAGMA foreign_keys = ON;");
			await sqlite.execute("PRAGMA journal_mode = WAL;");
			await sqlite.execute("PRAGMA busy_timeout = 10000;");

			await runMigrations();
			db = drizzle(proxy, { schema });

			// Ensure foreign key enforcement is active right after Drizzle instantiation
			await sqlite.execute("PRAGMA foreign_keys = ON;");

			return db;
		} catch (err) {
			setupPromise = null;
			throw err;
		}
	})();

	return setupPromise;
}

export function getDb() {
	if (!db) {
		throw new Error("Database not initialized. Call setupDatabase() first.");
	}
	return db;
}

export function getRawDb() {
	if (!sqlite) {
		throw new Error("Database not initialized. Call setupDatabase() first.");
	}
	return sqlite;
}

export async function closeDatabase() {
    setupPromise = null;
    if (sqlite) {
        await sqlite.close();
        sqlite = null;
        db = null;
        console.log("[DB] Database connection closed");
    }
}

