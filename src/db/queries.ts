import {
	clients,
	policies,
	claims,
	commissions,
	followups,
	transactions,
	quoteDrafts,
	aiDocuments,
	aiParserRuns,
	aiExtractedFields,
	aiHumanCorrections,
	settings,
	aiClientAudits,
	auditLogs,
	leads,
	policyDrivers,
	policyVehicles,
	policyBuildings,
	policyMembers,
	policyIncidents,
	policyCoverages,
	policyEndorsements,
	policyInstallments,
	claimParties,
	glAccounts,
	journalEntries,
	journalItems,
	commercialRiskLocations,
	commercialPropertyItems,
	commercialWorkforceSchedules,
	commercialMarineShipments,
	commercialEngineeringProjects,
	commercialBondsSchedules,
	commercialBenefitPlans,
	commercialCoinsuranceShares,
	commercialPolicyClauses,
} from "./schema";
import { eq, desc, and, gte, lte, like, or, inArray, isNull, sql } from "drizzle-orm";
import { mapDbRow, mapCommissionRow } from "./mapRow";
import type { Client } from "../types/client";
import { nextAvailableForSeries } from "../lib/numbering.js";

// ─── Utility Functions ────────────────────────────────────────────────────────

function newId(): string {
	return crypto.randomUUID();
}

function now(): string {
	return new Date().toISOString();
}

function asText(value: unknown): string {
	if (typeof value === "string") return value.trim();
	if (typeof value === "number") return String(value);
	return "";
}

function asNumber(value: unknown): number | null {
	if (typeof value === "number" && Number.isFinite(value)) return value;
	if (typeof value === "string" && value.trim()) {
		const parsed = Number(value);
		return Number.isFinite(parsed) ? parsed : null;
	}
	return null;
}

function preferredNumber(...values: unknown[]): number | null {
	let fallback: number | null = null;
	for (const value of values) {
		const numeric = asNumber(value);
		if (numeric == null) continue;
		if (numeric > 0) return numeric;
		if (fallback == null) fallback = numeric;
	}
	return fallback;
}

function asJsonText(value: unknown): string | null {
	if (value == null) return null;
	if (typeof value === "string") return value;
	try {
		return JSON.stringify(value);
	} catch {
		return null;
	}
}

function isPanType(idType: unknown): boolean {
	return asText(idType).toLowerCase().includes("pan");
}

function isAadharType(idType: unknown): boolean {
	const normalized = asText(idType).toLowerCase();
	return normalized.includes("aadhar") || normalized.includes("aadhaar");
}

function normalizeClientRecord(data: Partial<Client> & Record<string, any>) {
	const name =
		asText(data.name) ||
		asText(data.displayName) ||
		asText(data.fullName) ||
		asText(data.businessName) ||
		[asText(data.firstName), asText(data.lastName)].filter(Boolean).join(" ") ||
		"Unknown";

	const nameParts = name && name !== "Unknown" ? name.trim().split(/\s+/) : [];
	const combinedFirstLast = [asText(data.firstName), asText(data.lastName)].filter(Boolean).join(" ").trim();
	const firstLastMatchesName = combinedFirstLast && name && combinedFirstLast.toLowerCase() === name.trim().toLowerCase();
	const resolvedFirstName = firstLastMatchesName
		? (asText(data.firstName) || nameParts[0] || null)
		: (nameParts[0] || asText(data.firstName) || null);
	const resolvedLastName = firstLastMatchesName
		? (asText(data.lastName) || nameParts.slice(1).join(" ") || null)
		: (nameParts.length > 1 ? nameParts.slice(1).join(" ") : null);

	const normalizedClientType =
		asText(data.clientType) ||
		asText(data.type) ||
		asText(data.lineOfBusiness) ||
		null;

	const idType = asText(data.idType);
	const idNumber = asText(data.idNumber);

	const rawFullName = asText(data.fullName);
	const resolvedFullName = (rawFullName && rawFullName !== "Unknown" && rawFullName === name)
		? rawFullName
		: (name !== "Unknown" ? name : (rawFullName || null));

	const extraData: Record<string, any> = {
		...data,
		name,
		displayName: asText(data.displayName) || name,
		fullName: resolvedFullName,
		firstName: resolvedFirstName,
		lastName: resolvedLastName,
		clientType: normalizedClientType,
		dob: asText(data.dob) || asText((data as any).dateOfBirth) || null,
		dateOfBirth: asText(data.dob) || asText((data as any).dateOfBirth) || null,
		income: asNumber(data.income) ?? asNumber((data as any).annualIncome),
		incomeSource: asText(data.incomeSource) || asText((data as any).leadSource) || null,
		taxId: asText(data.taxId) || asText((data as any).taxIdNumber) || null,
		turnover: asNumber(data.turnover) ?? asNumber((data as any).annualTurnover),
		annualTurnover: asNumber((data as any).annualTurnover) ?? asNumber(data.turnover),
		employees: asNumber(data.employees) ?? asNumber((data as any).employeeCount),
		numEmployees: asNumber((data as any).numEmployees) ?? asNumber(data.employees),
		addressLine1: asText(data.addressLine1) || asText(data.address) || null,
		address: asText(data.address) || asText(data.addressLine1) || null,
		addressLine2: asText(data.addressLine2) || null,
		city: asText(data.city) || null,
		stateProvince: asText(data.stateProvince) || asText(data.state) || null,
		state: asText(data.stateProvince) || asText(data.state) || null,
		postalCode: asText(data.postalCode) || asText((data as any).postal_code) || null,
		country: asText(data.country) || null,
		altEmail: asText(data.alternateEmail) || asText((data as any).altEmail) || null,
		alternateEmail: asText(data.alternateEmail) || asText((data as any).altEmail) || null,
		whatsapp: asText(data.whatsapp) || null,
		altPhone: asText(data.alternatePhone) || asText((data as any).altPhone) || null,
		alternatePhone: asText(data.alternatePhone) || asText((data as any).altPhone) || null,
		preferredContact: asText(data.preferredContact) || asText((data as any).preferredContactMethod) || null,
		preferredContactMethod: asText(data.preferredContact) || asText((data as any).preferredContactMethod) || null,
		preferredInsurer: asText(data.preferredInsurer) || asText((data as any).preferredCarrier) || asText(data.insurer) || null,
		currentInsurer: asText((data as any).currentInsurer) || asText((data as any).priorInsurer) || null,
		insurer: asText(data.preferredInsurer) || asText((data as any).preferredCarrier) || asText(data.insurer) || null,
		notes: asText(data.notes) || asText((data as any).internalNotes) || null,
		internalNotes: asText(data.notes) || asText((data as any).internalNotes) || null,
		isVip: Boolean(data.isVip ?? (data as any).vip ?? false),
		vip: Boolean(data.isVip ?? (data as any).vip ?? false),
		idType: idType || null,
		idNumber: idNumber || null,
		regulator: asText(data.regulator) || null,
		regulatorId: asText(data.regulatorId) || null,
		status: asText(data.status) || "Active",
		clientNumber: asText(data.clientNumber) || null,
	};

	delete extraData.data;

	return {
		id: asText(data.id) || null,
		agentId: asText(data.agentId) || null,
		agencyId: asText(data.agencyId) || null,
		name,
		email: asText(data.email) || null,
		phone: asText(data.phone) || null,
		clientNumber: asText(data.clientNumber) || null,
		dob: asText(data.dob) || asText((data as any).dateOfBirth) || null,
		city: asText(data.city) || null,
		state: asText(data.stateProvince) || asText(data.state) || null,
		address:
			asText(data.address) ||
			[asText(data.addressLine1), asText(data.addressLine2)].filter(Boolean).join(", ") ||
			null,
		alternateEmail: asText(data.alternateEmail) || asText((data as any).altEmail) || null,
		whatsapp: asText(data.whatsapp) || null,
		alternatePhone: asText(data.alternatePhone) || asText((data as any).altPhone) || null,
		preferredContact: asText(data.preferredContact) || asText((data as any).preferredContactMethod) || null,
		addressLine2: asText(data.addressLine2) || null,
		postalCode: asText(data.postalCode) || asText((data as any).postal_code) || null,
		country: asText(data.country) || null,
		tags: asText(data.tags) || null,
		preferredInsurer: asText(data.preferredInsurer) || asText((data as any).preferredCarrier) || asText(data.insurer) || null,
		currentInsurer: asText((data as any).currentInsurer) || asText((data as any).priorInsurer) || null,
		internalNotes: asText(data.internalNotes) || asText((data as any).notes) || null,
		designation: asText(data.designation) || null,
		website: asText(data.website) || null,
		annualTurnover: asNumber(data.annualTurnover) ?? asNumber(data.turnover),
		numEmployees: asNumber(data.numEmployees) ?? asNumber(data.employees),
		panNumber: asText(data.panNumber) || (isPanType(idType) ? idNumber || null : null),
		aadharNumber:
			asText(data.aadharNumber) ||
			(isAadharType(idType) ? idNumber || null : null),
		cpfEpfNo: asText(data.cpfEpfNo) || null,
		nationality: asText(data.nationality) || null,
		referredBy: asText(data.referredBy) || null,
		sstRegNo: asText(data.sstRegNo) || null,
		clientType: normalizedClientType || null,
		status: asText(data.status) || "Active",
		sourceRecordId: asText(data.sourceRecordId) || null,
		sourceSystem: asText(data.sourceSystem) || asText(data.source) || null,
		importSessionId: asText(data.importSessionId) || null,
		createdAt: asText(data.createdAt) || null,
		firstName: resolvedFirstName,
		lastName: resolvedLastName,
		gender: asText(data.gender) || null,
		maritalStatus: asText(data.maritalStatus) || null,
		idType: idType || null,
		idNumber: idNumber || null,
		occupation: asText(data.occupation) || null,
		income: asNumber(data.income) ?? null,
		incomeSource: asText(data.incomeSource) || null,
		businessName: asText(data.businessName) || null,
		registeredName: asText(data.registeredName) || null,
		businessType: asText(data.businessType) || null,
		industry: asText(data.industry) || null,
		registrationNumber: asText(data.registrationNumber) || null,
		incorporationDate: asText(data.incorporationDate) || null,
		taxId: asText(data.taxId) || null,
		contactPerson: asText(data.contactPerson) || null,
		countryCode: asText(data.countryCode) || null,
		notes: asText(data.notes) || asText((data as any).internalNotes) || null,
		updatedAt: asText(data.updatedAt) || null,
		data: JSON.stringify(extraData),
	};
}


function safeParseJson(input: any): Record<string, any> {
	if (!input) return {};
	if (typeof input === "object") return input;
	try {
		return JSON.parse(String(input));
	} catch {
		console.warn("[hydrateClientRecord] Failed to parse data JSON", input);
		return {};
	}
}

function parseJsonValue(input: any) {
	if (input == null || input === "") return null;
	if (typeof input === "object") return input;
	try {
		return JSON.parse(String(input));
	} catch {
		return null;
	}
}

function asTitleCase(value: unknown) {
	const text = asText(value);
	if (!text) return "";
	return text
		.split(/\s+/)
		.filter(Boolean)
		.map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
		.join(" ");
}

function normalizeQuoteStatus(value: unknown) {
	const raw = asText(value);
	const normalized = raw.toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();

	if (!normalized) return "Draft";
	if (["draft", "saved", "pending", "in progress", "open"].includes(normalized) || normalized.includes("draft")) return "Draft";
	if (["quoted", "quote", "sent", "issued", "submitted"].includes(normalized) || normalized.includes("quoted")) return "Quoted";
	if (["bound", "active", "won", "completed"].includes(normalized) || normalized.includes("bound")) return "Bound";
	if (["lost", "declined", "rejected", "cancelled", "canceled", "expired", "lapsed"].includes(normalized) || normalized.includes("lost")) return "Lost";

	return asTitleCase(raw) || "Draft";
}

function normalizeCarrierLabel(carriers: unknown) {
	const parsed = parseJsonValue(carriers);
	if (Array.isArray(parsed)) {
		const enabled = parsed.filter(Boolean).filter((carrier: any) => carrier?.enabled !== false);
		const primary = enabled[0] || parsed[0];
		if (typeof primary === "string") return asText(primary) || null;
		if (primary && typeof primary === "object") {
			return asText(primary.name || primary.label || primary.id) || null;
		}
	}

	if (parsed && typeof parsed === "object") {
		return asText((parsed as Record<string, any>).name || (parsed as Record<string, any>).label || (parsed as Record<string, any>).id) || null;
	}

	return asText(carriers) || null;
}

function normalizeClientAliases(data: Record<string, any>): Record<string, any> {
	const normalized = { ...data };
	if (normalized.income == null && normalized.annualIncome != null) {
		normalized.income = asNumber(normalized.annualIncome);
	}
	if (normalized.taxId == null && normalized.taxIdNumber != null) {
		normalized.taxId = asText(normalized.taxIdNumber) || null;
	}
	if (normalized.turnover == null && normalized.annualTurnover != null) {
		normalized.turnover = asNumber(normalized.annualTurnover);
	}
	if (normalized.employees == null && normalized.employeeCount != null) {
		normalized.employees = asNumber(normalized.employeeCount);
	}
	if (normalized.incomeSource == null && normalized.leadSource != null) {
		normalized.incomeSource = asText(normalized.leadSource) || null;
	}
	return normalized;
}

// Maps raw DB snake_case rows + data JSON to canonical camelCase Client fields.
function hydrateClientRecord(row: Record<string, any>) {
	if (!row || typeof row !== "object") {
		console.warn("[hydrateClientRecord] Invalid row", row);
		return {
			id: null,
			name: "Unknown",
			status: "Active",
			createdAt: null,
			updatedAt: null,
		};
	}

	row = mapDbRow(row, 'client');
	const normalizedData = normalizeClientAliases(safeParseJson(row.data));

	const name =
		asText(row.name) ||
		asText(normalizedData.name) ||
		asText(normalizedData.displayName) ||
		asText(normalizedData.fullName) ||
		asText(normalizedData.businessName) ||
		"Unknown";

	const hydrated: Record<string, any> = {
		...normalizedData,
		id: row.id,
		agentId: row.agentId,
		agencyId: row.agencyId,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
		name,
		displayName: asText(normalizedData.displayName) || asText(row.name) || asText(normalizedData.fullName) || "Unknown",
		fullName: asText(normalizedData.fullName) || asText(row.name) || null,
		firstName: asText(row.firstName) || asText(normalizedData.firstName) || null,
		lastName: asText(row.lastName) || asText(normalizedData.lastName) || null,
		gender: asText(row.gender) || asText(normalizedData.gender) || null,
		maritalStatus: asText(row.maritalStatus) || asText(normalizedData.maritalStatus) || null,
		idType: asText(row.idType) || asText(normalizedData.idType) || null,
		idNumber: asText(row.idNumber) || asText(normalizedData.idNumber) || null,
		occupation: asText(row.occupation) || asText(normalizedData.occupation) || null,
		income: asNumber(row.income) ?? asNumber(normalizedData.income) ?? null,
		incomeSource: asText(row.incomeSource) || asText(normalizedData.incomeSource) || null,
		businessName: asText(row.businessName) || asText(normalizedData.businessName) || null,
		registeredName: asText(row.registeredName) || asText(normalizedData.registeredName) || null,
		businessType: asText(row.businessType) || asText(normalizedData.businessType) || null,
		industry: asText(row.industry) || asText(normalizedData.industry) || null,
		registrationNumber: asText(row.registrationNumber) || asText(normalizedData.registrationNumber) || null,
		incorporationDate: asText(row.incorporationDate) || asText(normalizedData.incorporationDate) || null,
		taxId: asText(row.taxId) || asText(normalizedData.taxId) || null,
		contactPerson: asText(row.contactPerson) || asText(normalizedData.contactPerson) || null,
		countryCode: asText(row.countryCode) || asText(normalizedData.countryCode) || null,
		notes: asText(row.notes) || asText(normalizedData.notes) || asText(normalizedData.internalNotes) || null,
		clientType:
			asText(normalizedData.clientType) ||
			asText(normalizedData.type) ||
			asText(normalizedData.lineOfBusiness) ||
			asText(row.clientType) ||
			asText((row as any).client_type) ||
			null,
		status: asText(row.status) || asText(normalizedData.status) || "Active",
		isVip: Boolean(normalizedData.isVip ?? normalizedData.vip ?? row.is_vip ?? row.isVip ?? false),

		email: asText(row.email) || asText(normalizedData.email) || null,
		phone: asText(row.phone) || asText(normalizedData.phone) || null,
		clientNumber: asText(row.clientNumber) || asText(normalizedData.clientNumber) || null,

		dob: asText(row.dob) || asText(normalizedData.dob) || null,
		cpfEpfNo: asText(row.cpfEpfNo) || asText(normalizedData.cpfEpfNo) || null,
		nationality: asText(normalizedData.nationality) || null,
		referredBy: asText(row.referredBy) || asText(normalizedData.referredBy) || null,
		sourceSystem: asText(row.sourceSystem) || asText(normalizedData.sourceSystem) || null,
		sourceRecordId: asText(row.sourceRecordId) || asText(normalizedData.sourceRecordId) || null,

		turnover: asNumber(normalizedData.turnover),
		annualTurnover: asNumber(row.annualTurnover) ?? asNumber(normalizedData.annualTurnover) ?? asNumber(normalizedData.turnover),
		employees: asNumber(normalizedData.employees),
		numEmployees: asNumber(row.numEmployees) ?? asNumber(normalizedData.numEmployees) ?? asNumber(normalizedData.employees),
		sstRegNo: asText(row.sstRegNo) || asText(normalizedData.sstRegNo) || null,
		designation: asText(row.designation) || asText(normalizedData.designation) || null,
		website: asText(row.website) || asText(normalizedData.website) || null,
		alternateEmail: asText(row.alternateEmail) || asText(normalizedData.alternateEmail) || asText(normalizedData.altEmail) || null,
		whatsapp: asText(row.whatsapp) || asText(normalizedData.whatsapp) || null,
		alternatePhone: asText(row.alternatePhone) || asText(normalizedData.alternatePhone) || asText(normalizedData.altPhone) || null,
		preferredContact: asText(row.preferredContact) || asText(normalizedData.preferredContact) || asText(normalizedData.preferredContactMethod) || null,

		addressLine1: asText(normalizedData.addressLine1) || asText(row.address) || null,
		addressLine2: asText(row.addressLine2) || asText(normalizedData.addressLine2) || null,
		city: asText(row.city) || asText(normalizedData.city) || null,
		stateProvince: asText(normalizedData.stateProvince) || asText(row.state) || null,
		postalCode: asText(row.postalCode) || asText(normalizedData.postalCode) || null,
		country: asText(row.country) || asText(normalizedData.country) || null,
		tags: asText(row.tags) || asText(normalizedData.tags) || null,
		preferredInsurer: asText(row.preferredInsurer) || asText((row as any).preferred_insurer) || asText(normalizedData.preferredInsurer) || asText(normalizedData.insurer) || null,
		currentInsurer: asText((row as any).currentInsurer) || asText((row as any).current_insurer) || asText(normalizedData.currentInsurer) || asText(normalizedData.priorInsurer) || null,
		insurer: asText(row.insurer) || asText(row.preferredInsurer) || asText((row as any).preferred_insurer) || asText(normalizedData.preferredInsurer) || asText(normalizedData.insurer) || null,
		internalNotes: asText(row.internalNotes) || asText(normalizedData.internalNotes) || asText(normalizedData.notes) || null,

		regulator: asText(normalizedData.regulator) || null,
		regulatorId: asText(normalizedData.regulatorId) || null,
		premium: asNumber(normalizedData.premium),

		panNumber: asText(row.panNumber) || null,
		aadharNumber: asText(row.aadharNumber) || null,
		address: asText(row.address) || null,
		state: asText(row.state) || null,
		relationships: Array.isArray(normalizedData.relationships) ? normalizedData.relationships : (Array.isArray(row.relationships) ? row.relationships : []),
		vehicleData: normalizedData.vehicleData || (row as any).vehicleData || null,
		originLeadId: asText(normalizedData.originLeadId) || asText((row as any).originLeadId) || null,
		originLeadNumber: asText(normalizedData.originLeadNumber) || asText((row as any).originLeadNumber) || null,
		data: normalizedData,
		customFields: {
			...(normalizedData.customFields && typeof normalizedData.customFields === "object" ? normalizedData.customFields : {}),
			...Object.fromEntries(Object.entries(normalizedData).filter(([k]) => k.startsWith("cf_"))),
		},
	};

	if (!asText(hydrated.name) && asText(hydrated.displayName)) hydrated.name = hydrated.displayName;
	if (!asText(hydrated.displayName) && asText(hydrated.name)) hydrated.displayName = hydrated.name;

	return hydrated;
}

function isMissingClientColumnError(error: unknown): boolean {
	const message = String((error as any)?.message || error || "").toLowerCase();
	return message.includes("no such column") || message.includes("has no column named");
}

function toLegacyClientRecord(record: Record<string, any>) {
	const { data, status, ...rest } = record;
	void data;
	void status;
	return rest;
}

let getDbFn: null | (() => any) = null;

async function getQueryDb() {
	if (!getDbFn) {
		const dbModule = await import("./index");
		getDbFn = dbModule.getDb;
	}
	const getter = getDbFn;
	if (!getter) {
		throw new Error("Database getter is not available");
	}
	try {
		return getter();
	} catch (err: any) {
		if (err?.message && String(err.message).includes("Database not initialized")) {
			if (!(globalThis as any).__pelsure_logged_db_wait) {
				(globalThis as any).__pelsure_logged_db_wait = true;
				console.log("[getQueryDb] Database initializing in background, awaiting setupDatabase()...");
			}
			const { setupDatabase } = await import("./index");
			await setupDatabase();
			return getter();
		}
		throw err;
	}
}

let getRawDbFn: null | (() => any) = null;

async function getQueryRawDb() {
	if (!getRawDbFn) {
		const dbModule = await import("./index");
		getRawDbFn = dbModule.getRawDb;
	}
	const getter = getRawDbFn;
	if (!getter) {
		throw new Error("Raw database getter is not available");
	}
	try {
		return getter();
	} catch (err: any) {
		if (err?.message && String(err.message).includes("Database not initialized")) {
			const { setupDatabase } = await import("./index");
			await setupDatabase();
			return getter();
		}
		throw err;
	}
}

// ─── CLIENTS ──────────────────────────────────────────────────────────────────

export async function dbGetClients(agentId?: string, opts?: { limit?: number; offset?: number }) {
	const db = await getQueryDb();
	const filters = agentId ? [or(eq(clients.agentId, agentId), isNull(clients.agentId))] : [];
	let query = db
		.select()
		.from(clients)
		.where(filters.length > 0 ? and(...filters) : undefined)
		.orderBy(desc(clients.createdAt))
		.$dynamic();
		
	if (opts?.limit !== undefined) query = query.limit(opts.limit);
	if (opts?.offset !== undefined) query = query.offset(opts.offset);
	
	const rows = await query;
	if (!rows || rows.length === 0) return [];

	const clientIds = rows.map((r: any) => String(r.id)).filter(Boolean);
	const policyAggByClient: Record<string, { totalPremium: number; policyCount: number; latestInsurer?: string; latestPolicyType?: string; latestStatus?: string }> = {};

	if (clientIds.length > 0) {
		try {
			const polSelect = {
				clientId: policies.clientId,
				premium: sql<number>`COALESCE(${policies.premium}, ${policies.premiumAmount}, 0)`,
				insurer: sql<string>`COALESCE(${policies.insurer}, ${policies.carrier}, '')`,
				policyType: policies.policyType,
				status: policies.status,
				createdAt: policies.createdAt,
			};
			if (opts?.limit !== undefined && clientIds.length <= 500) {
				const polRows = await db.select(polSelect).from(policies).where(inArray(policies.clientId, clientIds));
				for (const p of polRows) {
					const cId = String(p.clientId);
					if (!policyAggByClient[cId]) {
						policyAggByClient[cId] = { totalPremium: 0, policyCount: 0, latestInsurer: p.insurer || undefined, latestPolicyType: p.policyType || undefined, latestStatus: p.status || undefined };
					}
					const isLapsedOrCancelled = ["cancelled", "canceled", "lapsed", "expired", "archived"].includes(String(p.status || "").toLowerCase());
					if (!isLapsedOrCancelled) {
						policyAggByClient[cId].totalPremium += Number(p.premium) || 0;
					}
					policyAggByClient[cId].policyCount += 1;
					if (p.insurer && !policyAggByClient[cId].latestInsurer) {
						policyAggByClient[cId].latestInsurer = p.insurer;
					}
				}
			} else {
				// Fast SQLite native engine aggregation (0.13s instead of transferring all policies over IPC)
				try {
					const dbModule = await import("./index");
					const rawDb = dbModule.getRawDb();
					const aggRows = await rawDb.select(`
						SELECT 
							client_id,
							COUNT(*) as policy_count,
							SUM(CASE 
								WHEN LOWER(COALESCE(status, '')) NOT IN ('cancelled', 'canceled', 'lapsed', 'expired', 'archived') 
								THEN COALESCE(premium, premium_amount, 0) 
								ELSE 0 
							END) as total_premium
						FROM policies
						WHERE client_id IS NOT NULL AND client_id != ''
						GROUP BY client_id
					`);
					for (const agg of (aggRows || [])) {
						const cId = String(agg.client_id || agg.clientId || "");
						if (cId) {
							policyAggByClient[cId] = {
								totalPremium: Number(agg.total_premium || agg.totalPremium || 0),
								policyCount: Number(agg.policy_count || agg.policyCount || 0)
							};
						}
					}
				} catch (sqlErr) {
					console.warn("[dbGetClients] Native aggregation failed, falling back to Drizzle select", sqlErr);
					const polRows = await db.select(polSelect).from(policies);
					for (const p of polRows) {
						const cId = String(p.clientId);
						if (!policyAggByClient[cId]) {
							policyAggByClient[cId] = { totalPremium: 0, policyCount: 0, latestInsurer: p.insurer || undefined, latestPolicyType: p.policyType || undefined, latestStatus: p.status || undefined };
						}
						const isLapsedOrCancelled = ["cancelled", "canceled", "lapsed", "expired", "archived"].includes(String(p.status || "").toLowerCase());
						if (!isLapsedOrCancelled) {
							policyAggByClient[cId].totalPremium += Number(p.premium) || 0;
						}
						policyAggByClient[cId].policyCount += 1;
						if (p.insurer && !policyAggByClient[cId].latestInsurer) {
							policyAggByClient[cId].latestInsurer = p.insurer;
						}
					}
				}
			}
		} catch (err) {
			console.warn("[dbGetClients] Failed to aggregate policy info for clients", err);
		}
	}

	const hydrated = rows.map((row: Record<string, any>) => {
		const h = hydrateClientRecord(row);
		const agg = policyAggByClient[String(row.id)];
		if (agg) {
			h.totalPremium = agg.totalPremium;
			h.premium = agg.totalPremium;
			h.policiesCount = agg.policyCount;
			h.totalPolicies = agg.policyCount;
			if (agg.latestInsurer) {
				h.latestInsurer = agg.latestInsurer;
			}
			if (agg.latestPolicyType) h.latestPolicyType = agg.latestPolicyType;
			if (agg.latestStatus) h.latestPolicyStatus = agg.latestStatus;
		}
		return h;
	});
	return hydrated;
}

export interface GetClientsPagedOptions {
	agentId?: string;
	page?: number;
	pageSize?: number;
	search?: string;
	status?: string;
	clientType?: string;
	year?: string;
	sortBy?: string;
	sortDir?: "asc" | "desc";
}

export interface PagedResult<T> {
	items: T[];
	totalCount: number;
	page: number;
	pageSize: number;
	totalPages: number;
}

export async function dbGetClientsPaged(opts: GetClientsPagedOptions = {}): Promise<PagedResult<any>> {
	const rawDb = await getQueryRawDb();
	const page = Math.max(1, Number(opts.page) || 1);
	const pageSize = Math.max(1, Number(opts.pageSize) || 50);
	const offset = (page - 1) * pageSize;

	const whereClauses: string[] = [];
	const params: any[] = [];

	if (opts.agentId) {
		whereClauses.push("(agent_id = ? OR agent_id IS NULL)");
		params.push(opts.agentId);
	}

	if (opts.year && opts.year !== "All") {
		whereClauses.push("strftime('%Y', created_at) = ?");
		params.push(String(opts.year).trim());
	}

	const status = opts.status ? String(opts.status).trim() : "All";
	if (status && status !== "All") {
		if (status.toUpperCase() === "VIP") {
			whereClauses.push("(status = 'VIP' OR data LIKE '%\"isVip\":true%' OR data LIKE '%\"vip\":true%')");
		} else if (status.toLowerCase() === "active") {
			whereClauses.push(`(
				EXISTS (
					SELECT 1 FROM policies 
					WHERE policies.client_id = clients.id 
					  AND (status NOT IN ('Cancelled', 'cancelled', 'Void', 'void', 'Lapsed', 'lapsed', 'Expired', 'expired') OR status IS NULL) 
					  AND (expiry_date IS NULL OR date(expiry_date) >= date('now'))
				)
				OR (
					(status = 'Active' OR status IS NULL)
					AND NOT EXISTS (SELECT 1 FROM policies WHERE policies.client_id = clients.id)
				)
			)`);
		} else if (status.toLowerCase() === "lapsed") {
			whereClauses.push(`(
				status = 'Lapsed'
				OR (
					NOT EXISTS (
						SELECT 1 FROM policies 
						WHERE policies.client_id = clients.id 
						  AND (status NOT IN ('Cancelled', 'cancelled', 'Void', 'void', 'Lapsed', 'lapsed', 'Expired', 'expired') OR status IS NULL) 
						  AND (expiry_date IS NULL OR date(expiry_date) >= date('now'))
					)
					AND EXISTS (SELECT 1 FROM policies WHERE policies.client_id = clients.id)
				)
			)`);
		} else {
			whereClauses.push("status = ?");
			params.push(status);
		}
	}

	const cType = opts.clientType ? String(opts.clientType).trim() : "All Types";
	if (cType && cType !== "All Types") {
		if (cType === "Commercial Lines" || cType.toLowerCase().includes("commercial")) {
			whereClauses.push(`(
				(LOWER(COALESCE(client_type, '')) NOT IN ('personal', 'individual') AND LOWER(COALESCE(data, '')) NOT LIKE '%"clienttype":"personal%')
				AND (
					LOWER(COALESCE(client_type, '')) IN ('commercial', 'corporate', 'business')
					OR LOWER(COALESCE(data, '')) LIKE '%"clienttype":"commercial%'
					OR LOWER(COALESCE(data, '')) LIKE '%"client_type":"commercial%'
					OR LOWER(COALESCE(data, '')) LIKE '%"type":"commercial%'
					OR LOWER(COALESCE(data, '')) LIKE '%"clienttype":"corporate%'
					OR (business_name IS NOT NULL AND business_name != '')
					OR annual_turnover > 0
					OR num_employees > 0
					OR sst_reg_no IS NOT NULL
					OR (data LIKE '%"businessName":"%' AND data NOT LIKE '%"businessName":""%' AND data NOT LIKE '%"businessName":null%')
				)
			)`);
		} else if (cType === "Personal Lines" || cType.toLowerCase().includes("personal")) {
			whereClauses.push(`(
				LOWER(COALESCE(client_type, '')) IN ('personal', 'individual')
				OR LOWER(COALESCE(data, '')) LIKE '%"clienttype":"personal%'
				OR NOT (
					LOWER(COALESCE(client_type, '')) IN ('commercial', 'corporate', 'business')
					OR LOWER(COALESCE(data, '')) LIKE '%"clienttype":"commercial%'
					OR LOWER(COALESCE(data, '')) LIKE '%"client_type":"commercial%'
					OR LOWER(COALESCE(data, '')) LIKE '%"type":"commercial%'
					OR LOWER(COALESCE(data, '')) LIKE '%"clienttype":"corporate%'
					OR (business_name IS NOT NULL AND business_name != '')
					OR annual_turnover > 0
					OR num_employees > 0
					OR sst_reg_no IS NOT NULL
					OR (data LIKE '%"businessName":"%' AND data NOT LIKE '%"businessName":""%' AND data NOT LIKE '%"businessName":null%')
				)
			)`);
		}
	}

	const search = opts.search ? String(opts.search).trim() : "";
	if (search) {
		const cleaned = search.replace(/[^\w\s@-]/gi, '').trim();
		const term = `%${search.toLowerCase()}%`;
		if (cleaned) {
			const tokens = cleaned.match(/[\w@.-]+/g);
			const ftsQuery = tokens && tokens.length > 0 ? tokens.map((p) => `"${p.replace(/"/g, '')}"*`).join(" AND ") : "";
			if (ftsQuery) {
				whereClauses.push(`(
					id IN (
						SELECT id FROM clients_fts WHERE clients_fts MATCH ?
						UNION
						SELECT id FROM clients WHERE client_number = ?
					)
				)`);
				params.push(ftsQuery, search);
			} else {
				whereClauses.push(`(
					LOWER(COALESCE(name, '')) LIKE ?
					OR LOWER(COALESCE(first_name || ' ' || last_name, '')) LIKE ?
					OR LOWER(COALESCE(business_name, '')) LIKE ?
					OR LOWER(COALESCE(phone, '')) LIKE ?
					OR LOWER(COALESCE(email, '')) LIKE ?
					OR LOWER(COALESCE(client_number, '')) LIKE ?
					OR LOWER(COALESCE(city, '')) LIKE ?
				)`);
				params.push(term, term, term, term, term, term, term);
			}
		} else {
			whereClauses.push(`(
				LOWER(COALESCE(name, '')) LIKE ?
				OR LOWER(COALESCE(first_name || ' ' || last_name, '')) LIKE ?
				OR LOWER(COALESCE(business_name, '')) LIKE ?
				OR LOWER(COALESCE(phone, '')) LIKE ?
				OR LOWER(COALESCE(email, '')) LIKE ?
				OR LOWER(COALESCE(client_number, '')) LIKE ?
				OR LOWER(COALESCE(city, '')) LIKE ?
			)`);
			params.push(term, term, term, term, term, term, term);
		}
	}

	const whereSql = whereClauses.length > 0 ? "WHERE " + whereClauses.join(" AND ") : "";

	// 1. Total Count Query
	const countSql = `SELECT COUNT(*) as total FROM clients ${whereSql}`;
	const countRes = await rawDb.select(countSql, params);
	const totalCount = Number(countRes?.[0]?.total || countRes?.[0]?.['COUNT(*)'] || countRes?.[0]?.['count(*)'] || Object.values(countRes?.[0] || {})[0]) || 0;

	// 2. Order By Mapping
	let orderBySql = "ORDER BY created_at DESC";
	const sortBy = opts.sortBy || "Newest First";
	if (sortBy === "Oldest First") {
		orderBySql = "ORDER BY created_at ASC";
	} else if (sortBy === "Name A-Z") {
		orderBySql = "ORDER BY LOWER(COALESCE(name, business_name, '')) ASC";
	} else if (sortBy === "Name Z-A") {
		orderBySql = "ORDER BY LOWER(COALESCE(name, business_name, '')) DESC";
	} else if (sortBy === "Client No. (Ascending)" || sortBy === "Client No: Ascending" || sortBy === "Client No A-Z") {
		orderBySql = "ORDER BY CASE WHEN client_number IS NULL OR client_number = '' THEN 1 ELSE 0 END, LENGTH(COALESCE(client_number, '')) ASC, client_number ASC";
	} else if (sortBy === "Client No. (Descending)" || sortBy === "Client No: Descending" || sortBy === "Client No Z-A") {
		orderBySql = "ORDER BY CASE WHEN client_number IS NULL OR client_number = '' THEN 1 ELSE 0 END, LENGTH(COALESCE(client_number, '')) DESC, client_number DESC";
	} else if (sortBy === "Premium (High to Low)" || sortBy === "Premium: High to Low" || sortBy === "Premium High-Low" || sortBy === "Premium: Descending") {
		orderBySql = `ORDER BY (
			COALESCE((
				SELECT SUM(CAST(COALESCE(premium, premium_amount, 0) AS REAL))
				FROM policies
				WHERE policies.client_id = clients.id
			), 0) +
			CAST(COALESCE(json_extract(clients.data, '$.totalPremium'), json_extract(clients.data, '$.premium'), 0) AS REAL)
		) DESC, clients.created_at DESC`;
	} else if (sortBy === "Premium (Low to High)" || sortBy === "Premium: Low to High" || sortBy === "Premium Low-High" || sortBy === "Premium: Ascending") {
		orderBySql = `ORDER BY (
			COALESCE((
				SELECT SUM(CAST(COALESCE(premium, premium_amount, 0) AS REAL))
				FROM policies
				WHERE policies.client_id = clients.id
			), 0) +
			CAST(COALESCE(json_extract(clients.data, '$.totalPremium'), json_extract(clients.data, '$.premium'), 0) AS REAL)
		) ASC, clients.created_at ASC`;
	}

	// 3. Paginated Rows Query
	const querySql = `SELECT * FROM clients ${whereSql} ${orderBySql} LIMIT ? OFFSET ?`;
	const queryParams = [...params, pageSize, offset];
	const rawRows = (await rawDb.select(querySql, queryParams)) || [];

	// 4. Policy Aggregates for the 50 clients on this page
	const clientIds = rawRows.map((r: any) => String(r.id || "")).filter(Boolean);
	const policyAggByClient: Record<string, any> = {};
	if (clientIds.length > 0) {
		try {
			const placeholders = clientIds.map(() => "?").join(",");
			const polSql = `
				SELECT client_id, COUNT(*) as pol_count,
					   SUM(CAST(COALESCE(premium, premium_amount, 0) AS REAL)) as total_prem,
					   SUM(CASE WHEN (status NOT IN ('Cancelled', 'cancelled', 'Void', 'void', 'Lapsed', 'lapsed', 'Expired', 'expired') OR status IS NULL) AND (expiry_date IS NULL OR date(expiry_date) >= date('now')) THEN 1 ELSE 0 END) as active_pol_count,
					   MAX(COALESCE(insurer_name, carrier, '')) as latest_insurer,
					   MAX(COALESCE(policy_type, '')) as latest_type,
					   MAX(COALESCE(status, '')) as latest_status
				FROM policies
				WHERE client_id IN (${placeholders})
				GROUP BY client_id
			`;
			const polRows = (await rawDb.select(polSql, clientIds)) || [];
			for (const p of polRows) {
				const cid = String(p.client_id);
				policyAggByClient[cid] = {
					totalPremium: Number(p.total_prem) || 0,
					policyCount: Number(p.pol_count) || 0,
					activePolicyCount: Number(p.active_pol_count) || 0,
					latestInsurer: p.latest_insurer || undefined,
					latestPolicyType: p.latest_type || undefined,
					latestStatus: p.latest_status || undefined,
				};
			}
		} catch (aggErr) {
			console.warn("[dbGetClientsPaged] policy aggregation warning:", aggErr);
		}
	}

	const hydrated = rawRows.map((row: Record<string, any>) => {
		const h = hydrateClientRecord(row);
		const agg = policyAggByClient[String(row.id)];
		if (agg) {
			h.totalPremium = agg.totalPremium;
			h.premium = agg.totalPremium;
			h.policiesCount = agg.policyCount;
			h.totalPolicies = agg.policyCount;
			if (agg.latestInsurer) h.latestInsurer = agg.latestInsurer;
			if (agg.latestPolicyType) h.latestPolicyType = agg.latestPolicyType;
			if (agg.latestStatus) h.latestPolicyStatus = agg.latestStatus;

			// Accurately reflect client operational status:
			// If not explicitly Archived or Cancelled, resolve according to policy portfolio
			if (h.status !== "Archived" && h.status !== "Cancelled" && h.status !== "VIP") {
				if (agg.activePolicyCount > 0) {
					h.status = "Active";
				} else if (agg.policyCount > 0) {
					h.status = "Lapsed";
				}
			}
		} else {
			h.totalPremium = Number(h.totalPremium ?? h.premium ?? 0);
			h.premium = h.totalPremium;
		}
		return h;
	});

	const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
	return {
		items: hydrated,
		totalCount,
		page,
		pageSize,
		totalPages,
	};
}

export async function dbGetClientById(id: string) {
	if (!id) return null;
	const db = await getQueryDb();
	const cleanId = String(id).trim();
	const rows = await db
		.select()
		.from(clients)
		.where(
			or(
				eq(clients.id, cleanId),
				eq(clients.clientNumber, cleanId),
				eq(clients.sourceRecordId, cleanId)
			)
		)
		.limit(1);

	const row = rows[0] as Record<string, any> | undefined;
	if (!row) return null;

	const h = hydrateClientRecord(row);

	try {
		const polRows = await db
			.select({
				clientId: policies.clientId,
				premium: sql<number>`COALESCE(${policies.premium}, ${policies.premiumAmount}, 0)`,
				insurer: sql<string>`COALESCE(${policies.insurer}, ${policies.carrier}, '')`,
				policyType: policies.policyType,
				status: policies.status,
				createdAt: policies.createdAt,
			})
			.from(policies)
			.where(eq(policies.clientId, String(row.id)));

		let totalPremium = 0;
		let policyCount = 0;
		let latestInsurer = "";
		let latestPolicyType = "";
		let latestStatus = "";

		for (const p of polRows) {
			const isLapsedOrCancelled = ["cancelled", "canceled", "lapsed", "expired", "archived"].includes(String(p.status || "").toLowerCase());
			if (!isLapsedOrCancelled) {
				totalPremium += Number(p.premium) || 0;
			}
			policyCount += 1;
			if (p.insurer && !latestInsurer) latestInsurer = p.insurer;
			if (p.policyType && !latestPolicyType) latestPolicyType = p.policyType;
			if (p.status && !latestStatus) latestStatus = p.status;
		}

		h.totalPremium = totalPremium;
		h.premium = totalPremium;
		h.policiesCount = policyCount;
		h.totalPolicies = policyCount;
		if (latestInsurer) {
			h.latestInsurer = latestInsurer;
		}
		if (latestPolicyType) h.latestPolicyType = latestPolicyType;
		if (latestStatus) h.latestPolicyStatus = latestStatus;
	} catch (err) {
		console.warn("[dbGetClientById] Failed to aggregate policy info for client", err);
	}

	return h;
}

export async function dbInsertClient(
	data: Partial<Client>
) {
    const db = await getQueryDb();
	const { _aiAudit, ...clientData } = data as any;
	const normalized = normalizeClientRecord(clientData as Record<string, any>);
	const dbRecord = {
		...normalized,
		id: normalized.id || newId(),
		createdAt: normalized.createdAt || (clientData as any).createdAt || now(),
		updatedAt: now(),
	};
	const result = await db.insert(clients).values(dbRecord).returning();
    const row = result?.[0] as Record<string, any> | undefined;
    
    if (_aiAudit) {
		try {
			await db.insert(aiClientAudits).values({
				clientId: dbRecord.id,
				sourceDocumentId: _aiAudit.sourceDocumentId || "unknown",
				clientType: _aiAudit.clientType,
				originalDraft: JSON.stringify(_aiAudit.originalDraft),
				confidenceByField: JSON.stringify(_aiAudit.confidenceByField),
				finalFormState: JSON.stringify(_aiAudit.finalFormState),
				humanEditedFields: JSON.stringify(_aiAudit.humanEditedFields),
			});
		} catch (err) {
			console.error("Failed to insert AI audit log", err);
		}
	}

    if (row) {
		return hydrateClientRecord(row);
	}
    const fallback = await db
        .select()
        .from(clients)
		.where(eq(clients.id, dbRecord.id));
	return hydrateClientRecord((fallback[0] as Record<string, any>) || dbRecord);
}

export async function dbUpdateClient(
    id: string,
	data: Partial<Client>
) {
    const db = await getQueryDb();
	const existingRows = await db
		.select()
		.from(clients)
		.where(eq(clients.id, id));
	const existingRow = existingRows[0] as Record<string, any> | undefined;
	if (!existingRow) {
		throw new Error(`Client not found: ${id}`);
	}

	const existing = hydrateClientRecord(existingRow);
	const { _aiAudit, ...updateData } = data as any;
	const syncedUpdateData = { ...updateData };
	if (syncedUpdateData.dateOfBirth !== undefined) syncedUpdateData.dob = syncedUpdateData.dateOfBirth;
	if (syncedUpdateData.dob !== undefined) syncedUpdateData.dateOfBirth = syncedUpdateData.dob;
	if (syncedUpdateData.altEmail !== undefined) syncedUpdateData.alternateEmail = syncedUpdateData.altEmail;
	if (syncedUpdateData.alternateEmail !== undefined) syncedUpdateData.altEmail = syncedUpdateData.alternateEmail;
	if (syncedUpdateData.altPhone !== undefined) syncedUpdateData.alternatePhone = syncedUpdateData.altPhone;
	if (syncedUpdateData.alternatePhone !== undefined) syncedUpdateData.altPhone = syncedUpdateData.alternatePhone;
	if (syncedUpdateData.turnover !== undefined) syncedUpdateData.annualTurnover = syncedUpdateData.turnover;
	if (syncedUpdateData.annualTurnover !== undefined) syncedUpdateData.turnover = syncedUpdateData.annualTurnover;
	if (syncedUpdateData.employees !== undefined) {
		syncedUpdateData.numEmployees = syncedUpdateData.employees;
		syncedUpdateData.employeeCount = syncedUpdateData.employees;
	}
	if (syncedUpdateData.numEmployees !== undefined) {
		syncedUpdateData.employees = syncedUpdateData.numEmployees;
		syncedUpdateData.employeeCount = syncedUpdateData.numEmployees;
	}
	if (syncedUpdateData.income !== undefined) syncedUpdateData.annualIncome = syncedUpdateData.income;
	if (syncedUpdateData.incomeSource !== undefined) syncedUpdateData.leadSource = syncedUpdateData.incomeSource;
	if (syncedUpdateData.taxId !== undefined) syncedUpdateData.taxIdNumber = syncedUpdateData.taxId;
	if (syncedUpdateData.stateProvince !== undefined) syncedUpdateData.state = syncedUpdateData.stateProvince;
	if (syncedUpdateData.state !== undefined) syncedUpdateData.stateProvince = syncedUpdateData.state;
	if (syncedUpdateData.addressLine1 !== undefined) syncedUpdateData.address = syncedUpdateData.addressLine1;
	if (syncedUpdateData.address !== undefined) syncedUpdateData.addressLine1 = syncedUpdateData.address;
	if (syncedUpdateData.preferredContact !== undefined) syncedUpdateData.preferredContactMethod = syncedUpdateData.preferredContact;
	if (syncedUpdateData.preferredContactMethod !== undefined) syncedUpdateData.preferredContact = syncedUpdateData.preferredContactMethod;
	if (syncedUpdateData.preferredInsurer !== undefined) {
		syncedUpdateData.insurer = syncedUpdateData.preferredInsurer;
		syncedUpdateData.preferredCarrier = syncedUpdateData.preferredInsurer;
	}
	if (syncedUpdateData.currentInsurer !== undefined) {
		syncedUpdateData.priorInsurer = syncedUpdateData.currentInsurer;
	}
	if (syncedUpdateData.notes !== undefined) {
		syncedUpdateData.internalNotes = syncedUpdateData.notes;
		syncedUpdateData.underwritingNotes = syncedUpdateData.notes;
	}
	if (syncedUpdateData.internalNotes !== undefined) {
		syncedUpdateData.notes = syncedUpdateData.internalNotes;
		syncedUpdateData.underwritingNotes = syncedUpdateData.internalNotes;
	}
	if (syncedUpdateData.name !== undefined && syncedUpdateData.fullName === undefined) syncedUpdateData.fullName = syncedUpdateData.name;
	if (syncedUpdateData.fullName !== undefined && syncedUpdateData.name === undefined) syncedUpdateData.name = syncedUpdateData.fullName;
	if (syncedUpdateData.name !== undefined && syncedUpdateData.displayName === undefined) syncedUpdateData.displayName = syncedUpdateData.name;
	if (syncedUpdateData.name !== undefined) {
		const effectiveType = String(syncedUpdateData.clientType || existing.clientType || "").toLowerCase();
		if ((effectiveType.includes("comm") || effectiveType.includes("corp") || effectiveType.includes("sme") || effectiveType.includes("fleet") || effectiveType.includes("bus")) && updateData.businessName === undefined) {
			syncedUpdateData.businessName = syncedUpdateData.name;
			syncedUpdateData.registeredName = syncedUpdateData.name;
		}
	}
	if (syncedUpdateData.name !== undefined || syncedUpdateData.fullName !== undefined) {
		const updatedNameStr = String(syncedUpdateData.name || syncedUpdateData.fullName || "").trim();
		const updatedParts = updatedNameStr ? updatedNameStr.split(/\s+/) : [];
		const passedFirstLast = [asText(updateData.firstName), asText(updateData.lastName)].filter(Boolean).join(" ").trim();
		if (!passedFirstLast || passedFirstLast.toLowerCase() !== updatedNameStr.toLowerCase()) {
			syncedUpdateData.firstName = updatedParts[0] || "";
			syncedUpdateData.lastName = updatedParts.length > 1 ? updatedParts.slice(1).join(" ") : "";
		}
	}

	const normalized = normalizeClientRecord({
		...existing,
		...syncedUpdateData,
		id,
		createdAt: existing.createdAt || updateData.createdAt || updateData.created_at || null,
		updatedAt: now(),
	} as Record<string, any>);
	const updateRecord = {
		...normalized,
		updatedAt: now(),
	};
	delete (updateRecord as any).id;
	delete (updateRecord as any).createdAt;
    const result = await db
        .update(clients)
		.set(updateRecord)
        .where(eq(clients.id, id))
        .returning();
    const row = result?.[0] as Record<string, any> | undefined;
    const hydratedUpdated = row
		? hydrateClientRecord(row)
		: hydrateClientRecord(((await db.select().from(clients).where(eq(clients.id, id)))[0] as Record<string, any>) || ({ ...updateRecord, id } as Record<string, any>));

	// Propagate updated client identity details to any active non-submitted quote_drafts for this client
	try {
		const draftRows = await db
			.select()
			.from(quoteDrafts)
			.where(eq(quoteDrafts.clientId, id));

		for (const dRow of draftRows || []) {
			const statusStr = String((dRow as any).status || "Draft").toLowerCase();
			if (statusStr === "bound" || statusStr === "submitted") continue;
			const qData = safeParseJson((dRow as any).quoteData || (dRow as any).data);
			if (qData && typeof qData === "object") {
				const updatedName = hydratedUpdated.displayName || hydratedUpdated.name || "";
				if (qData.policy && typeof qData.policy === "object") {
					if (updatedName) qData.policy.insured_name = updatedName;
					if (hydratedUpdated.phone !== undefined) qData.policy.insured_phone = hydratedUpdated.phone || "";
					if (hydratedUpdated.email !== undefined) qData.policy.insured_email = hydratedUpdated.email || "";
					if (hydratedUpdated.idNumber !== undefined) qData.policy.insured_ic = hydratedUpdated.idNumber || "";
				}
				if (qData.business && typeof qData.business === "object") {
					if (hydratedUpdated.businessName || updatedName) qData.business.businessName = hydratedUpdated.businessName || updatedName;
					if (hydratedUpdated.registrationNumber || hydratedUpdated.idNumber) {
						qData.business.businessRegistration = hydratedUpdated.registrationNumber || hydratedUpdated.idNumber || "";
					}
					if (hydratedUpdated.taxId) qData.business.taxId = hydratedUpdated.taxId;
					if (hydratedUpdated.address) qData.business.riskAddress = hydratedUpdated.address;
					if (hydratedUpdated.city) qData.business.riskCity = hydratedUpdated.city;
					if (hydratedUpdated.state) qData.business.riskState = hydratedUpdated.state;
					if (hydratedUpdated.postalCode) qData.business.riskPostal = hydratedUpdated.postalCode;
				}
				const drvList = Array.isArray(qData.drivers?.drivers)
					? qData.drivers.drivers
					: (Array.isArray(qData.drivers) ? qData.drivers : null);
				if (drvList && drvList.length > 0 && drvList[0]) {
					drvList[0] = {
						...drvList[0],
						firstName: hydratedUpdated.firstName || drvList[0].firstName || "",
						lastName: hydratedUpdated.lastName !== null && hydratedUpdated.lastName !== undefined ? hydratedUpdated.lastName : (drvList[0].lastName || ""),
						dob: hydratedUpdated.dob || drvList[0].dob || "",
						gender: hydratedUpdated.gender || drvList[0].gender || "Male",
						icNumber: hydratedUpdated.idNumber || drvList[0].icNumber || "",
						driverIcNo: hydratedUpdated.idNumber || drvList[0].driverIcNo || "",
					};
				}
				await db
					.update(quoteDrafts)
					.set({
						clientName: updatedName || (dRow as any).clientName,
						quoteData: JSON.stringify(qData),
						updatedAt: now(),
					} as any)
					.where(eq(quoteDrafts.id, (dRow as any).id));
			}
		}
	} catch (syncErr) {
		console.warn("[dbUpdateClient] Quote draft identity sync warning:", syncErr);
	}

	return hydratedUpdated;
}

// Client pipeline summary:
// - normalizeClientRecord maps canonical Client -> snake_case DB fields plus JSON `data` extras.
// - dbInsertClient/dbUpdateClient convert snake_case -> Drizzle model keys before write.
// - dbGetClients hydrates real DB rows into canonical Client shape with alias normalization.

export async function dbDeleteClient(id: string) {
	const db = await getQueryDb();
	const activePolicies = await db.select().from(policies).where(eq(policies.clientId, id)).limit(1);
	if (activePolicies.length > 0) {
		throw new Error("Cannot delete client because they have active policies. Please delete or reassign their policies first.");
	}

	// We safely cascade other metadata, but we rely on the above check to prevent deleting clients with policies.
	await db.delete(aiDocuments).where(eq(aiDocuments.clientId, id));
	await db.delete(quoteDrafts).where(eq(quoteDrafts.clientId, id));
	await db.delete(followups).where(eq(followups.clientId, id));
	await db.delete(commissions).where(eq(commissions.clientId, id));
	await db.delete(transactions).where(eq(transactions.clientId, id));

	return db
		.delete(clients)
		.where(eq(clients.id, id));
}

export async function dbInspectClientDependencies(clientId: string) {
	const db = await getQueryDb();
	const id = String(clientId || "").trim();
	if (!id) return { canDelete: false, policiesCount: 0, activePoliciesCount: 0, claimsCount: 0, commissionsCount: 0, transactionsCount: 0, policies: [], claims: [] };

	const clientPolicies = await db.select().from(policies).where(eq(policies.clientId, id));
	const clientClaims = await db.select().from(claims).where(eq(claims.clientId, id));
	const clientCommissions = await db.select().from(commissions).where(eq(commissions.clientId, id));
	const clientTransactions = await db.select().from(transactions).where(eq(transactions.clientId, id));

	const activePolicies = clientPolicies.filter((p) => {
		const st = String(p.status || "").toLowerCase();
		return st === "active" || st === "expiring" || st === "pending" || st === "renewed";
	});

	const canDelete = clientPolicies.length === 0 && clientClaims.length === 0 && clientCommissions.length === 0;

	return {
		canDelete,
		policiesCount: clientPolicies.length,
		activePoliciesCount: activePolicies.length,
		claimsCount: clientClaims.length,
		commissionsCount: clientCommissions.length,
		transactionsCount: clientTransactions.length,
		policies: clientPolicies.map((p) => hydratePolicyRecord(p as any)),
		claims: clientClaims.map((c) => hydrateClaimRecord(c as any)),
	};
}

export async function dbInspectClientsBulk(clientIds: string[]) {
	const rawDb = await getQueryRawDb();
	const validIds = Array.isArray(clientIds) ? clientIds.map(id => String(id || "").trim()).filter(Boolean) : [];
	if (validIds.length === 0) {
		return { policiesCount: 0, activePoliciesCount: 0, claimsCount: 0 };
	}

	let totalPolicies = 0;
	let activePolicies = 0;
	let totalClaims = 0;

	const chunkSize = 500;
	for (let i = 0; i < validIds.length; i += chunkSize) {
		const chunk = validIds.slice(i, i + chunkSize);
		const placeholders = chunk.map(() => "?").join(",");

		try {
			const polRes = await rawDb.select(
				`SELECT COUNT(*) as pol_count,
				        SUM(CASE WHEN LOWER(COALESCE(status, '')) IN ('active', 'bound', 'in force', 'in-force', 'expiring', 'renewed', 'pending') THEN 1 ELSE 0 END) as active_count
				 FROM policies WHERE client_id IN (${placeholders})`,
				chunk
			);
			if (polRes?.[0]) {
				totalPolicies += Number(polRes[0].pol_count) || 0;
				activePolicies += Number(polRes[0].active_count) || 0;
			}
		} catch (e) {
			console.warn("[dbInspectClientsBulk] policies inspection chunk warning:", e);
		}

		try {
			const claimRes = await rawDb.select(
				`SELECT COUNT(*) as claim_count FROM claims WHERE client_id IN (${placeholders})`,
				chunk
			);
			if (claimRes?.[0]) {
				totalClaims += Number(claimRes[0].claim_count) || 0;
			}
		} catch (e) {
			console.warn("[dbInspectClientsBulk] claims inspection chunk warning:", e);
		}
	}

	return {
		policiesCount: totalPolicies,
		activePoliciesCount: activePolicies,
		claimsCount: totalClaims,
	};
}

export async function dbForcePurgeClients(ids: string[]) {
	const db = await getQueryDb();
	const validIds = Array.isArray(ids) ? ids.map(id => String(id || "").trim()).filter(Boolean) : [];
	if (validIds.length === 0) return { deletedCount: 0 };

	try {
		// 1. Gather all policy IDs and quote IDs linked to these clients
		let policyIds: string[] = [];
		try {
			const clientPolicies = await db.select({ id: policies.id }).from(policies).where(inArray(policies.clientId, validIds));
			policyIds = clientPolicies.map((p: any) => p.id).filter(Boolean);
		} catch (_) {}

		let quoteIds: string[] = [];
		try {
			const clientQuotes = await db.select({ id: quoteDrafts.id }).from(quoteDrafts).where(inArray(quoteDrafts.clientId, validIds));
			quoteIds = clientQuotes.map((q: any) => q.id).filter(Boolean);
		} catch (_) {}

		// 2. Gather all claim IDs linked to these clients or policies
		let claimIds: string[] = [];
		try {
			const conditions = [inArray(claims.clientId, validIds)];
			if (policyIds.length > 0) conditions.push(inArray(claims.policyId, policyIds));
			const clientClaims = await db.select({ id: claims.id }).from(claims).where(or(...conditions));
			claimIds = clientClaims.map((c: any) => c.id).filter(Boolean);
		} catch (_) {}

		// 3. AI documents & AI audits
		try {
			const docConditions = [inArray(aiDocuments.clientId, validIds)];
			if (policyIds.length > 0) docConditions.push(inArray(aiDocuments.policyId, policyIds));
			const clientDocs = await db.select({ id: aiDocuments.id }).from(aiDocuments).where(or(...docConditions));
			const docIds = clientDocs.map((d: any) => d.id).filter(Boolean);
			if (docIds.length > 0) {
				try { await db.delete(aiHumanCorrections).where(inArray(aiHumanCorrections.documentId, docIds)); } catch (_) {}
				try { await db.delete(aiExtractedFields).where(inArray(aiExtractedFields.documentId, docIds)); } catch (_) {}
				try { await db.delete(aiParserRuns).where(inArray(aiParserRuns.documentId, docIds)); } catch (_) {}
				await db.delete(aiDocuments).where(inArray(aiDocuments.id, docIds));
			}
		} catch (_) {}

		try { await db.delete(aiClientAudits).where(inArray(aiClientAudits.clientId, validIds)); } catch (_) {}

		// 4. Delete claim child records and claims
		if (claimIds.length > 0) {
			try { await db.delete(claimParties).where(inArray(claimParties.claimId, claimIds)); } catch (_) {}
			try { await db.delete(claims).where(inArray(claims.id, claimIds)); } catch (_) {}
		}
		try { await db.delete(claims).where(inArray(claims.clientId, validIds)); } catch (_) {}

		// 5. Delete policy & quote child entities (drivers, vehicles, buildings, members, incidents, coverages, endorsements, installments)
		if (policyIds.length > 0) {
			try { await db.delete(policyDrivers).where(inArray(policyDrivers.policyId, policyIds)); } catch (_) {}
			try { await db.delete(policyVehicles).where(inArray(policyVehicles.policyId, policyIds)); } catch (_) {}
			try { await db.delete(policyBuildings).where(inArray(policyBuildings.policyId, policyIds)); } catch (_) {}
			try { await db.delete(policyMembers).where(inArray(policyMembers.policyId, policyIds)); } catch (_) {}
			try { await db.delete(policyIncidents).where(inArray(policyIncidents.policyId, policyIds)); } catch (_) {}
			try { await db.delete(policyCoverages).where(inArray(policyCoverages.policyId, policyIds)); } catch (_) {}
			try { await db.delete(policyEndorsements).where(inArray(policyEndorsements.policyId, policyIds)); } catch (_) {}
			try { await db.delete(policyInstallments).where(inArray(policyInstallments.policyId, policyIds)); } catch (_) {}
		}

		if (quoteIds.length > 0) {
			try { await db.delete(policyDrivers).where(inArray(policyDrivers.quoteId, quoteIds)); } catch (_) {}
			try { await db.delete(policyVehicles).where(inArray(policyVehicles.quoteId, quoteIds)); } catch (_) {}
			try { await db.delete(policyBuildings).where(inArray(policyBuildings.quoteId, quoteIds)); } catch (_) {}
			try { await db.delete(policyMembers).where(inArray(policyMembers.quoteId, quoteIds)); } catch (_) {}
			try { await db.delete(policyIncidents).where(inArray(policyIncidents.quoteId, quoteIds)); } catch (_) {}
			try { await db.delete(policyCoverages).where(inArray(policyCoverages.quoteId, quoteIds)); } catch (_) {}
		}

		// Direct client installments
		try { await db.delete(policyInstallments).where(inArray(policyInstallments.clientId, validIds)); } catch (_) {}

		// 6. Delete financial transactions, commissions, followups
		try {
			const commConds = [inArray(commissions.clientId, validIds)];
			if (policyIds.length > 0) commConds.push(inArray(commissions.policyId, policyIds));
			await db.delete(commissions).where(or(...commConds));
		} catch (_) {}

		try {
			const txConds = [inArray(transactions.clientId, validIds)];
			if (policyIds.length > 0) txConds.push(inArray(transactions.policyId, policyIds));
			await db.delete(transactions).where(or(...txConds));
		} catch (_) {}

		try {
			const foConds = [inArray(followups.clientId, validIds)];
			if (policyIds.length > 0) foConds.push(inArray(followups.policyId, policyIds));
			await db.delete(followups).where(or(...foConds));
		} catch (_) {}

		// 7. Sever lead relationships and delete quotes
		try {
			await db.update(leads).set({ matchedClientId: null }).where(inArray(leads.matchedClientId, validIds));
		} catch (_) {}

		try {
			await db.delete(quoteDrafts).where(inArray(quoteDrafts.clientId, validIds));
		} catch (_) {}

		// 8. Delete policies
		if (policyIds.length > 0) {
			try { await db.delete(policies).where(inArray(policies.id, policyIds)); } catch (_) {}
		}
		try { await db.delete(policies).where(inArray(policies.clientId, validIds)); } catch (_) {}

		// 9. Delete clients
		const deleteRes = await db.delete(clients).where(inArray(clients.id, validIds));

		try {
			void dbInsertAuditLog({
				actionType: validIds.length === 1 ? "CLIENT_PURGED" : "CLIENTS_BATCH_PURGED",
				entityType: "CLIENT",
				entityId: validIds[0],
				metadata: { count: validIds.length, ids: validIds },
			});
		} catch (_) {}

		return deleteRes;
	} catch (error) {
		console.error(`[dbForcePurgeClients] Failed batch purge of ${validIds.length} clients:`, error);
		throw error;
	}
}

export async function dbForcePurgeClient(id: string) {
	const clientId = String(id || "").trim();
	if (!clientId) return;
	return await dbForcePurgeClients([clientId]);
}

export async function dbArchiveClient(clientId: string, reason?: string) {
	const db = await getQueryDb();
	const id = String(clientId || "").trim();
	if (!id) throw new Error("Client ID required for archiving");

	await db.update(clients).set({ status: "Archived", updatedAt: now() }).where(eq(clients.id, id));
	void dbInsertAuditLog({
		actionType: "CLIENT_ARCHIVED",
		entityType: "CLIENT",
		entityId: id,
		metadata: { reason: reason || "Client moved to inactive archive" },
	});
	return await dbGetClientById(id);
}

export async function dbArchiveClients(clientIds: string[], reason?: string) {
	const rawDb = await getQueryRawDb();
	const validIds = Array.isArray(clientIds) ? clientIds.map(id => String(id || "").trim()).filter(Boolean) : [];
	if (validIds.length === 0) return { archivedCount: 0 };

	const nowIso = now();
	let archivedCount = 0;
	const chunkSize = 500;

	for (let i = 0; i < validIds.length; i += chunkSize) {
		const chunk = validIds.slice(i, i + chunkSize);
		const placeholders = chunk.map(() => "?").join(",");
		await rawDb.execute(
			`UPDATE clients SET status = 'Archived', updated_at = ? WHERE id IN (${placeholders})`,
			[nowIso, ...chunk]
		);
		archivedCount += chunk.length;
	}

	void dbInsertAuditLog({
		actionType: "CLIENTS_BULK_ARCHIVED",
		entityType: "CLIENT",
		entityId: `bulk_${archivedCount}`,
		metadata: { count: archivedCount, reason: reason || "Clients moved to inactive archive in bulk" },
	});

	return { archivedCount };
}

export async function dbReactivateClient(clientId: string) {
	const db = await getQueryDb();
	const id = String(clientId || "").trim();
	if (!id) throw new Error("Client ID required for reactivating");

	await db.update(clients).set({ status: "Active", updatedAt: now() }).where(eq(clients.id, id));
	void dbInsertAuditLog({
		actionType: "CLIENT_REACTIVATED",
		entityType: "CLIENT",
		entityId: id,
		metadata: { note: "Client account reactivated to active book" },
	});
	return await dbGetClientById(id);
}

export async function dbGetClientActivity(clientId: string) {
	try {
		const db = await getQueryDb();
		const id = String(clientId || "").trim();
		if (!id) return [];

		const clientRow = await db.select().from(clients).where(eq(clients.id, id)).limit(1);
		const client = clientRow[0] || null;
		const clientPolicies = await db.select().from(policies).where(eq(policies.clientId, id)).catch(() => []);
		const clientClaims = await db.select().from(claims).where(eq(claims.clientId, id)).catch(() => []);
		const clientTransactions = await db.select().from(transactions).where(eq(transactions.clientId, id)).catch(() => []);
		const clientQuotes = await db.select().from(quoteDrafts).where(eq(quoteDrafts.clientId, id)).catch(() => []);

		const policyIds = (clientPolicies || []).map((p: any) => String(p.id || "")).filter(Boolean);
		const claimIds = (clientClaims || []).map((c: any) => String(c.id || "")).filter(Boolean);
		const quoteIds = (clientQuotes || []).map((q: any) => String(q.id || "")).filter(Boolean);

		let clientCommissions: any[] = [];
		try {
			if (policyIds.length > 0) {
				clientCommissions = await db.select().from(commissions).where(or(
					eq(commissions.clientId, id),
					inArray(commissions.policyId, policyIds)
				));
			} else {
				clientCommissions = await db.select().from(commissions).where(eq(commissions.clientId, id));
			}
		} catch {
			clientCommissions = [];
		}

		const clientFollowups = await db.select().from(followups).where(eq(followups.clientId, id)).catch(() => []);

		let clientDocs: any[] = [];
		try {
			if (policyIds.length > 0) {
				clientDocs = await db.select().from(aiDocuments).where(or(
					eq(aiDocuments.clientId, id),
					inArray(aiDocuments.policyId, policyIds)
				));
			} else {
				clientDocs = await db.select().from(aiDocuments).where(eq(aiDocuments.clientId, id));
			}
		} catch {
			clientDocs = [];
		}

		const transactionIds = (clientTransactions || []).map((t: any) => String(t.id || "")).filter(Boolean);
		const commissionIds = (clientCommissions || []).map((cm: any) => String(cm.id || "")).filter(Boolean);
		const followupIds = (clientFollowups || []).map((f: any) => String(f.id || "")).filter(Boolean);
		const docIds = (clientDocs || []).map((d: any) => String(d.id || "")).filter(Boolean);
		const allTargetIds = Array.from(new Set([id, ...policyIds, ...claimIds, ...quoteIds, ...commissionIds, ...followupIds, ...docIds, ...transactionIds]));

		let clientAuditLogs: any[] = [];
		try {
			if (allTargetIds.length > 0) {
				const orConditions: any[] = [
					inArray(auditLogs.entityId, allTargetIds),
					like(auditLogs.metadata, `%"clientId":"${id}"%`),
				];
				for (const pId of policyIds) {
					orConditions.push(like(auditLogs.metadata, `%"policyId":"${pId}"%`));
				}
				clientAuditLogs = await db
					.select()
					.from(auditLogs)
					.where(or(...orConditions));
			} else {
				clientAuditLogs = await db
					.select()
					.from(auditLogs)
					.where(eq(auditLogs.entityId, id));
			}
		} catch {
			clientAuditLogs = [];
		}

		const activityItems: Array<{
			id: string;
			type: string;
			event: string;
			title: string;
			policyNumber?: string;
			insurer?: string;
			note?: string;
			amount?: number;
			timestamp: string;
			iconType: string;
			badgeColor: string;
			changes?: any[];
			details?: any;
		}> = [];

		// 1. Client Created (if not already logged in auditLogs)
		const hasClientCreatedAudit = (clientAuditLogs || []).some((l: any) => l.actionType === "CLIENT_CREATED" || l.actionType === "ACCOUNT_REGISTERED");
		if (client?.createdAt && !hasClientCreatedAudit) {
			activityItems.push({
				id: `client-created-${client.id}`,
				type: "ACCOUNT",
				event: "Account Registered",
				title: "Client Registered",
				note: `Client profile created in system${client.sourceSystem ? ` via ${client.sourceSystem}` : ""}`,
				timestamp: client.createdAt,
				iconType: "user",
				badgeColor: "blue",
			});
		}

		// 2. Comprehensive Audit Logs Mapping & Sanitization
		for (const log of (clientAuditLogs || [])) {
			let meta: any = {};
			try {
				meta = typeof log.metadata === "string" ? JSON.parse(log.metadata) : (log.metadata || {});
			} catch {
				meta = {};
			}

			if (log.actionType === "CLIENT_ARCHIVED") {
				activityItems.push({
					id: log.id,
					type: "GOVERNANCE",
					event: "Account Archived",
					title: "Client Moved to Archive",
					note: `Reason: ${meta.reason || "Account closed / inactive"}`,
					timestamp: log.timestamp,
					iconType: "archive",
					badgeColor: "amber",
				});
			} else if (log.actionType === "CLIENT_REACTIVATED") {
				activityItems.push({
					id: log.id,
					type: "GOVERNANCE",
					event: "Account Reactivated",
					title: "Client Reactivated",
					note: meta.note || "Restored to active book",
					timestamp: log.timestamp,
					iconType: "check",
					badgeColor: "green",
				});
			} else if (log.actionType === "CLIENT_UPDATED") {
				const rawChanges: any[] = Array.isArray(meta.changes) ? meta.changes : [];
				// Strictly filter out phantom changes where from === to or both empty dashes
				const sanitizedChanges: any[] = [];
				const seenFields = new Set<string>();
				for (const ch of rawChanges) {
					const fromStr = String(ch?.from ?? "—").trim();
					const toStr = String(ch?.to ?? "—").trim();
					if (fromStr === toStr || (fromStr === "—" && toStr === "—") || (!fromStr && !toStr)) continue;
					const normLabel = String(ch?.label || ch?.field || "").toLowerCase();
					if (seenFields.has(normLabel)) continue;
					seenFields.add(normLabel);
					sanitizedChanges.push(ch);
				}

				let noteText = meta.summary || "Client profile details updated";
				if (sanitizedChanges.length > 0) {
					noteText = `Updated ${sanitizedChanges.map((c: any) => c.label || c.field).slice(0, 3).join(", ")}${sanitizedChanges.length > 3 ? ` +${sanitizedChanges.length - 3} more` : ""}`;
				} else {
					noteText = "Profile details verified";
				}

				activityItems.push({
					id: log.id,
					type: "AUDIT",
					event: "Profile Updated",
					title: "Client Profile Modified",
					note: noteText,
					timestamp: log.timestamp,
					iconType: "edit",
					badgeColor: "blue",
					changes: sanitizedChanges,
					details: meta,
				});
			} else if (log.actionType === "CLIENT_CREATED") {
				activityItems.push({
					id: log.id,
					type: "ACCOUNT",
					event: "Account Registered",
					title: "Client Registered",
					note: meta.name ? `Account created for ${meta.name}` : "Client registered in CRM",
					timestamp: log.timestamp,
					iconType: "user",
					badgeColor: "blue",
				});
			} else if (log.actionType === "POLICY_CREATED" || log.actionType === "POLICY_BOUND") {
				activityItems.push({
					id: log.id,
					type: "POLICY",
					event: "Policy Bound",
					title: `Policy Schedule (${meta.policyNumber || "Issued"})`,
					policyNumber: meta.policyNumber,
					insurer: meta.carrier || meta.insurer,
					amount: meta.premium ? Number(meta.premium) : undefined,
					note: `Policy bound for ${meta.policyType || "General Insurance"}${meta.carrier ? ` with ${meta.carrier}` : ""}`,
					timestamp: log.timestamp,
					iconType: "file",
					badgeColor: "green",
					details: meta,
				});
			} else if (log.actionType === "POLICY_ENDORSED") {
				activityItems.push({
					id: log.id,
					type: "POLICY",
					event: "Endorsement (MTA)",
					title: `Endorsement Schedule — ${meta.endorsementNo || "MTA"}`,
					policyNumber: meta.policyNumber,
					insurer: meta.carrier || meta.insurer,
					amount: meta.netDelta !== undefined && meta.netDelta !== null ? Number(meta.netDelta) : undefined,
					note: `${meta.endorsementType || "Alteration"}${meta.reason ? `: ${meta.reason}` : ""}`,
					timestamp: log.timestamp,
					iconType: "edit",
					badgeColor: "purple",
					changes: Array.isArray(meta.changes) ? meta.changes : [],
					details: meta,
				});
			} else if (log.actionType === "POLICY_CANCELLED") {
				activityItems.push({
					id: log.id,
					type: "POLICY",
					event: "Policy Cancelled",
					title: `Policy Surrendered / Cancelled (${meta.policyNumber || "Policy"})`,
					policyNumber: meta.policyNumber,
					amount: meta.refundAmount ? -Math.abs(Number(meta.refundAmount)) : undefined,
					note: `Reason: ${meta.reason || "Policyholder request"}${meta.effectiveDate ? ` (Effective: ${meta.effectiveDate})` : ""}`,
					timestamp: log.timestamp,
					iconType: "cancel",
					badgeColor: "red",
					details: meta,
				});
			} else if (log.actionType === "POLICY_UPDATED") {
				activityItems.push({
					id: log.id,
					type: "POLICY",
					event: "Policy Updated",
					title: `Policy Terms Modified (${meta.policyNumber || "Policy"})`,
					policyNumber: meta.policyNumber,
					insurer: meta.carrier || meta.insurer,
					note: meta.note || "Policy particulars updated",
					timestamp: log.timestamp,
					iconType: "edit",
					badgeColor: "blue",
					changes: Array.isArray(meta.changes) ? meta.changes : [],
					details: meta,
				});
			} else if (log.actionType === "POLICY_DELETED") {
				activityItems.push({
					id: log.id,
					type: "POLICY",
					event: "Policy Deleted",
					title: "Policy Removed",
					note: meta.policy?.policyNumber ? `Policy ${meta.policy.policyNumber} deleted` : "Policy record purged",
					timestamp: log.timestamp,
					iconType: "cancel",
					badgeColor: "red",
				});
			} else if (log.actionType === "CLAIM_FILED") {
				activityItems.push({
					id: log.id,
					type: "CLAIM",
					event: "Claim Logged (FNOL)",
					title: `Claim #${meta.claimNumber || "FNOL"}`,
					amount: meta.amount ? Number(meta.amount) : undefined,
					note: `First Notice of Loss recorded${meta.amount ? ` · Reserve: ${meta.amount}` : ""}`,
					timestamp: log.timestamp,
					iconType: "warning",
					badgeColor: "amber",
					details: meta,
				});
			} else if (log.actionType === "CLAIM_UPDATED") {
				activityItems.push({
					id: log.id,
					type: "CLAIM",
					event: "Claim Updated",
					title: `Claim #${meta.claimNumber || "Record"} Modified`,
					note: `Status: ${meta.status || "Updated"}${Array.isArray(meta.updatedKeys) ? ` (${meta.updatedKeys.join(", ")})` : ""}`,
					timestamp: log.timestamp,
					iconType: "warning",
					badgeColor: "amber",
					details: meta,
				});
			} else if (log.actionType === "CLAIM_DELETED") {
				activityItems.push({
					id: log.id,
					type: "CLAIM",
					event: "Claim Deleted",
					title: `Claim #${meta.claimNumber || "Record"} Deleted`,
					note: "Claim file purged from registry",
					timestamp: log.timestamp,
					iconType: "cancel",
					badgeColor: "red",
				});
			} else if (log.actionType === "QUOTE_DRAFT_CREATED") {
				activityItems.push({
					id: log.id,
					type: "QUOTE",
					event: "Quotation Prepared",
					title: `Quote Draft (${meta.quoteRef || meta.policyType || "Draft"})`,
					note: `Comparative quote draft configured for ${meta.clientName || client?.name || "Client"} (${meta.policyType || "General Insurance"})`,
					timestamp: log.timestamp,
					iconType: "file",
					badgeColor: "blue",
					details: meta,
				});
			} else if (log.actionType === "QUOTE_DRAFT_UPDATED") {
				activityItems.push({
					id: log.id,
					type: "QUOTE",
					event: "Quotation Updated",
					title: `Quote Draft (${meta.quoteRef || meta.policyType || "Draft"}) Modified`,
					note: `Quote updated for ${meta.clientName || client?.name || "Client"}${meta.status ? ` (Status: ${meta.status})` : ""}`,
					timestamp: log.timestamp,
					iconType: "edit",
					badgeColor: "blue",
					details: meta,
				});
			} else if (log.actionType === "QUOTE_DRAFT_DELETED") {
				activityItems.push({
					id: log.id,
					type: "QUOTE",
					event: "Quotation Discarded",
					title: `Quote Draft (${meta.quoteRef || "Draft"}) Deleted`,
					note: `Quotation draft removed from book`,
					timestamp: log.timestamp,
					iconType: "cancel",
					badgeColor: "red",
					details: meta,
				});
			} else if (log.actionType === "INSTALLMENT_PAID") {
				activityItems.push({
					id: log.id,
					type: "TRANSACTION",
					event: "Installment Paid",
					title: `Payment Collection (${meta.installmentNo || "Installment"})`,
					amount: meta.amount ? Number(meta.amount) : undefined,
					note: `Installment ${meta.installmentNo} marked as Paid via ${meta.paymentMethod || "Bank Wire"}`,
					timestamp: log.timestamp,
					iconType: "dollar",
					badgeColor: "green",
					details: meta,
				});
			} else if (log.actionType === "INSTALLMENT_SCHEDULE_CREATED") {
				activityItems.push({
					id: log.id,
					type: "FINANCIAL",
					event: "Installment Schedule Set",
					title: `Installment Schedule Generated (${meta.planType || "Financed"})`,
					amount: meta.totalAmount ? Number(meta.totalAmount) : undefined,
					note: `${meta.installmentsCount || "Multiple"} payment tranches scheduled`,
					timestamp: log.timestamp,
					iconType: "calendar",
					badgeColor: "purple",
					details: meta,
				});
			} else if (log.actionType === "COMMISSION_CREATED" || log.actionType === "COMMISSION_UPDATED" || log.actionType === "COMMISSION_DELETED") {
				activityItems.push({
					id: log.id,
					type: "COMMISSION",
					event: log.actionType === "COMMISSION_CREATED" ? "Commission Logged" : log.actionType === "COMMISSION_DELETED" ? "Commission Removed" : "Commission Updated",
					title: `Brokerage Commission (${meta.status || "Receivable"})`,
					amount: meta.amount ? Number(meta.amount) : undefined,
					note: `Commission ${log.actionType === "COMMISSION_DELETED" ? "record deleted" : `status: ${meta.status || "Pending"}`}`,
					timestamp: log.timestamp,
					iconType: "dollar",
					badgeColor: "green",
					details: meta,
				});
			} else if (log.actionType === "FOLLOWUP_CREATED" || log.actionType === "FOLLOWUP_UPDATED" || log.actionType === "FOLLOWUP_DELETED") {
				activityItems.push({
					id: log.id,
					type: "TASK",
					event: log.actionType === "FOLLOWUP_CREATED" ? "Task Scheduled" : log.actionType === "FOLLOWUP_DELETED" ? "Task Deleted" : "Task Updated",
					title: `Follow-up Task (${meta.title || "Reminder"})`,
					note: `${meta.title || "Task"}: ${meta.status || "Pending"}${meta.dueDate ? ` · Due: ${meta.dueDate}` : ""}`,
					timestamp: log.timestamp,
					iconType: "clock",
					badgeColor: "amber",
					details: meta,
				});
			} else if (log.actionType === "TRANSACTION_CREATED" || log.actionType === "TRANSACTION_UPDATED" || log.actionType === "TRANSACTION_DELETED") {
				const isUpdated = log.actionType === "TRANSACTION_UPDATED";
				const isDeleted = log.actionType === "TRANSACTION_DELETED";
				activityItems.push({
					id: log.id,
					type: "TRANSACTION",
					event: isUpdated ? "Payment Updated" : isDeleted ? "Transaction Deleted" : "Transaction Logged",
					title: isUpdated ? "Payment Terms Modified" : `Ledger Entry (${meta.type || "Financial"})`,
					amount: meta.amount ? Number(meta.amount) : undefined,
					note: isUpdated
						? `Payment settlement updated${meta.date ? ` (Date: ${meta.date})` : ""}${meta.reference ? ` · Ref: ${meta.reference}` : ""}`
						: `${meta.type || "Transaction"} ${isDeleted ? "purged" : "recorded"}${meta.reference ? ` · Ref: ${meta.reference}` : ""}`,
					timestamp: log.timestamp,
					iconType: "dollar",
					badgeColor: isUpdated ? "amber" : "blue",
					details: meta,
				});
			} else if (log.actionType === "AI_DOCUMENT_CREATED" || log.actionType === "AI_DOCUMENT_UPDATED" || log.actionType === "AI_DOCUMENT_DELETED") {
				activityItems.push({
					id: log.id,
					type: "DOCUMENT",
					event: log.actionType === "AI_DOCUMENT_CREATED" ? "Document Ingested" : log.actionType === "AI_DOCUMENT_DELETED" ? "Document Deleted" : "Document Updated",
					title: `Document (${meta.title || "File"})`,
					note: `${meta.title || "Document"} ${log.actionType === "AI_DOCUMENT_DELETED" ? "deleted" : "processed"} (${meta.documentType || "General"})`,
					timestamp: log.timestamp,
					iconType: "file",
					badgeColor: "blue",
					details: meta,
				});
			} else {
				let noteText = meta.note || meta.reason || meta.description || "";
				if (!noteText && typeof meta === "object") {
					if (meta.policyNumber) noteText = `Policy ${meta.policyNumber} (${meta.carrier || ""})`;
					else if (meta.name) noteText = `Client: ${meta.name}`;
					else noteText = "System audit verification recorded";
				}
				activityItems.push({
					id: log.id,
					type: "AUDIT",
					event: log.actionType.replace(/_/g, " "),
					title: log.actionType.replace(/_/g, " "),
					note: noteText || "Audit event recorded",
					timestamp: log.timestamp,
					iconType: "info",
					badgeColor: "muted",
				});
			}
		}

		// 3. Transactions (deduplicated against existing audit logs)
		for (const tx of (clientTransactions || [])) {
			const txTime = new Date(tx.createdAt || tx.date || 0).getTime();
			const isDuplicate = activityItems.some((a) => {
				if (a.id === tx.id) return true;
				if (a.policyNumber && tx.policyNumber && a.policyNumber === tx.policyNumber) {
					const aTime = new Date(a.timestamp).getTime();
					if (Math.abs(aTime - txTime) < 5000) return true;
				}
				return false;
			});
			if (isDuplicate) continue;

			activityItems.push({
				id: tx.id,
				type: "TRANSACTION",
				event: tx.txType || tx.event || "Transaction",
				title: `${tx.txType || "Transaction"}: ${tx.policyNumber || "Policy"}`,
				policyNumber: tx.policyNumber || undefined,
				insurer: tx.insurer || tx.carrier || undefined,
				amount: (tx.amount ?? tx.premium) ? Number(tx.amount ?? tx.premium) : undefined,
				note: tx.note || tx.description || "",
				timestamp: tx.createdAt || tx.date || new Date().toISOString(),
				iconType: tx.txType === "Cancellation" ? "cancel" : "dollar",
				badgeColor: tx.txType === "Cancellation" ? "red" : "green",
			});
		}

		// 4. Policies (if not already recorded via audit log or transaction)
		for (const p of (clientPolicies || [])) {
			const isDuplicate = activityItems.some((a) => {
				if (a.id === `pol-${p.id}`) return true;
				if (a.policyNumber && p.policyNumber && a.policyNumber === p.policyNumber) return true;
				return false;
			});
			if (isDuplicate) continue;

			activityItems.push({
				id: `pol-${p.id}`,
				type: "POLICY",
				event: p.status === "Cancelled" ? "Policy Cancelled" : "Policy Bound",
				title: `${p.policyType || "Insurance"} Schedule (#${p.policyNumber || "Pending"})`,
				policyNumber: p.policyNumber || undefined,
				insurer: p.insurer || p.carrier || undefined,
				amount: p.premium ? Number(p.premium) : undefined,
				note: `Policy Status: ${p.status || "Active"}${p.notes ? ` — ${p.notes}` : ""}`,
				timestamp: p.createdAt || p.effectiveDate || new Date().toISOString(),
				iconType: p.status === "Cancelled" ? "cancel" : "file",
				badgeColor: p.status === "Cancelled" ? "red" : "blue",
			});
		}

		// 5. Claims (if not already recorded via audit log)
		for (const c of (clientClaims || [])) {
			const isDuplicate = activityItems.some((a) => {
				if (a.id === `claim-${c.id}`) return true;
				if (c.claimNumber && a.title?.includes(c.claimNumber)) return true;
				return false;
			});
			if (isDuplicate) continue;

			activityItems.push({
				id: `claim-${c.id}`,
				type: "CLAIM",
				event: "Claim Logged",
				title: `Claim #${c.claimNumber || "FNOL"}`,
				amount: c.amount ? Number(c.amount) : undefined,
				note: `Claim Status: ${c.status || "Reported"}`,
				timestamp: c.createdAt || new Date().toISOString(),
				iconType: "warning",
				badgeColor: "amber",
			});
		}

		// 6. Commissions (if not already recorded via audit log)
		for (const cm of (clientCommissions || [])) {
			const isDuplicate = activityItems.some((a) => {
				if (a.id === `comm-${cm.id}` || a.id === cm.id) return true;
				if (a.type === "COMMISSION" && (a.details?.commissionId === cm.id || a.details?.id === cm.id)) return true;
				return false;
			});
			if (isDuplicate) continue;

			const commAmt = Number(cm.amount || cm.commissionAmount || 0);
			const commStatus = String(cm.status || "Pending").trim();
			const polMatch = (clientPolicies || []).find((p: any) => p.id === cm.policyId);
			const isSettled = commStatus.toLowerCase() === "received" || commStatus.toLowerCase() === "paid";

			activityItems.push({
				id: `comm-${cm.id}`,
				type: "COMMISSION",
				event: isSettled ? "Commission Received" : "Commission Logged",
				title: `Brokerage Commission (${isSettled ? "Received" : "Pending"})`,
				policyNumber: polMatch?.policyNumber || undefined,
				insurer: polMatch?.insurer || polMatch?.carrier || undefined,
				amount: commAmt > 0 ? commAmt : undefined,
				note: `Brokerage commission ${isSettled ? "collected" : "receivable pending"}${cm.statementNo ? ` · Stmt: ${cm.statementNo}` : ""}${cm.receivedDate ? ` (Date: ${cm.receivedDate.split("T")[0]})` : ""}`,
				timestamp: cm.receivedDate || cm.createdAt || cm.updatedAt || new Date().toISOString(),
				iconType: "dollar",
				badgeColor: isSettled ? "green" : "blue",
				details: cm,
			});
		}

		// 7. Follow-ups (if not already recorded via audit log)
		for (const f of (clientFollowups || [])) {
			const isDuplicate = activityItems.some((a) => {
				if (a.id === `followup-${f.id}` || a.id === f.id) return true;
				return false;
			});
			if (isDuplicate) continue;

			const isDone = f.status === "Done" || f.status === "Completed";
			activityItems.push({
				id: `followup-${f.id}`,
				type: "TASK",
				event: isDone ? "Task Completed" : "Task Scheduled",
				title: `Follow-up Task (${f.title || "Reminder"})`,
				note: `${f.title || "Task"}: ${f.status || "Pending"}${f.dueDate ? ` · Due: ${f.dueDate}` : ""}`,
				timestamp: f.updatedAt || f.createdAt || new Date().toISOString(),
				iconType: "clock",
				badgeColor: isDone ? "green" : "amber",
				details: f,
			});
		}

		// 8. Documents (if not already recorded via audit log)
		for (const doc of (clientDocs || [])) {
			const isDuplicate = activityItems.some((a) => {
				if (a.id === `doc-${doc.id}` || a.id === doc.id) return true;
				return false;
			});
			if (isDuplicate) continue;

			activityItems.push({
				id: `doc-${doc.id}`,
				type: "DOCUMENT",
				event: "Document Archived",
				title: `Document (${doc.docType || "Attachment"})`,
				note: `${doc.fileName || "File"}${doc.status ? ` · ${doc.status}` : ""}`,
				timestamp: doc.createdAt || doc.updatedAt || new Date().toISOString(),
				iconType: "file",
				badgeColor: "purple",
				details: doc,
			});
		}

		// Sort newest first
		return activityItems.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
	} catch {
		return [];
	}
}

// ─── POLICIES ─────────────────────────────────────────────────────────────────

function normalizePolicyRecord(data: Record<string, any>): Record<string, any> {
	const POLICY_TYPE_MAP: Record<string, string> = {
		commercial: "Business",
		commerciallines: "Business",
		"commercial lines": "Business",
		business: "Business",
		commercialauto: "Commercial Auto",
		"commercial auto": "Commercial Auto",
		auto: "Auto Insurance",
		personalauto: "Auto Insurance",
		"personal auto": "Auto Insurance",
		dwelling: "Dwelling Insurance",
		home: "Home Insurance",
		homeowners: "Home Insurance",
		health: "Health Insurance",
		life: "Life Insurance",
		travel: "Travel Insurance",
	};

	// Extract nested objects that should go into the data JSON field
	const parsedExistingData = typeof data.data === "string" ? safeParseJson(data.data) : (data.data || {});
	const extraData: Record<string, any> = {
		...parsedExistingData,
		...data,
		setup: data.setup ?? parsedExistingData.setup ?? null,
		quoteData: data.quoteData ?? parsedExistingData.quoteData ?? null,
		policyData: data.policyData ?? parsedExistingData.policyData ?? null,
		customFields: data.customFields ?? parsedExistingData.customFields ?? (typeof data.data === "string" ? safeParseJson(data.data)?.customFields : data.data?.customFields) ?? null,
		transactions: data.transactions ?? parsedExistingData.transactions ?? null,
        // vehicles are managed strictly via relational tables
		// Arrays are now stripped from JSON and managed strictly via relational tables
		business: data.business ?? parsedExistingData.business ?? null,
		assets: data.assets ?? parsedExistingData.assets ?? null,
		liability: data.liability ?? parsedExistingData.liability ?? null,
		travellers: data.travellers ?? data.quoteData?.travellers ?? parsedExistingData.travellers ?? null,
		nominees: data.nominees ?? data.quoteData?.nominees ?? parsedExistingData.nominees ?? null,
		nominee: data.nominee ?? data.quoteData?.nominee ?? parsedExistingData.nominee ?? null,
		annualPremium: asNumber(data.annualPremium ?? parsedExistingData.annualPremium) ?? null,
		commissionRate: asNumber(data.commissionRate ?? parsedExistingData.commissionRate) ?? null,
		commissionAmount: asNumber(data.commissionAmount ?? parsedExistingData.commissionAmount) ?? null,
		commissionReceived: data.commissionReceived ?? parsedExistingData.commissionReceived ?? null,
		commissionReceivedOn: asText(data.commissionReceivedOn ?? parsedExistingData.commissionReceivedOn) || null,
		notes: asText(data.notes ?? parsedExistingData.notes) || null,
		source: asText(data.source ?? parsedExistingData.source) || null,
		carrierPolicyNo: asText(data.carrierPolicyNo ?? data.carrier_policy_no ?? parsedExistingData.carrierPolicyNo ?? parsedExistingData.legacyPolicyNumber) || null,
		coverNoteNo: asText(data.coverNoteNo ?? data.cover_note_no ?? parsedExistingData.coverNoteNo ?? parsedExistingData.policyData?.coverNoteNo ?? parsedExistingData.setup?.coverNoteNo) || null,
		policyHandler: asText(data.policyHandler ?? data.policy_handler ?? parsedExistingData.policyHandler ?? parsedExistingData.policyData?.policyHandler ?? parsedExistingData.setup?.policyHandler) || null,
		endorsementNo: asText(data.endorsementNo ?? data.endorsement_no ?? parsedExistingData.endorsementNo ?? parsedExistingData.policyData?.endorsementNo) || null,
		quoteRef: asText(data.quoteRef ?? data.quote_ref ?? data.refNum ?? parsedExistingData.quoteRef ?? parsedExistingData.refNum) || null,
		premium: preferredNumber(data.premium, data.premiumAmount, data.annualPremium, parsedExistingData.premium) ?? null,
		paymentPlan: asText(data.paymentPlan ?? data.payment_plan ?? parsedExistingData.paymentPlan ?? parsedExistingData.payment_plan) || null,
		paymentFrequency: asText(data.paymentFrequency ?? data.payment_frequency ?? data.quoteData?.paymentFrequency ?? parsedExistingData.paymentFrequency ?? parsedExistingData.payment_frequency) || null,
		paymentTerms: asText(data.paymentTerms ?? data.payment_terms ?? parsedExistingData.paymentTerms ?? parsedExistingData.payment_terms) || null,
		inceptionAmount: asNumber(data.inceptionAmount ?? data.inception_amount ?? data.initialInstallmentAmount ?? parsedExistingData.inceptionAmount ?? parsedExistingData.inception_amount) ?? null,
		paymentMethod: asText(data.paymentMethod ?? data.payment_method ?? parsedExistingData.paymentMethod ?? parsedExistingData.payment_method) || null,
		paymentStatus: asText(data.paymentStatus ?? data.payment_status ?? parsedExistingData.paymentStatus ?? parsedExistingData.payment_status) || null,
		paymentDate: asText(data.paymentDate ?? data.payment_date ?? parsedExistingData.paymentDate ?? parsedExistingData.payment_date) || null,
		paymentReference: asText(data.paymentReference ?? data.payment_reference ?? parsedExistingData.paymentReference ?? parsedExistingData.payment_reference) || null,
	};

	// Resolve specific commercial policy type if generic "commercial" or "business" was passed
	const candidateType = asText(data.policyType) || asText(extraData.policyType) || null;
	const candidateLower = candidateType ? candidateType.toLowerCase().replace(/\s+/g, " ").trim() : "";
	const isGenericCommercial = !candidateLower || ["commercial", "commercial lines", "commerciallines", "business"].includes(candidateLower);

	const nestedSpecific = asText(
		extraData.setup?.policyType ||
		extraData.policyData?.policyType ||
		extraData.quoteData?.setup?.policyType ||
		extraData.quoteData?.policy?.policyType ||
		data.setup?.policyType ||
		data.policyData?.policyType
	);

	let resolvedPolicyType = candidateType;
	if (isGenericCommercial && nestedSpecific && !["commercial", "commercial lines", "commerciallines", "business"].includes(nestedSpecific.toLowerCase().trim())) {
		resolvedPolicyType = nestedSpecific;
	}

	const record = {
		id: asText(data.id) || null,
		agentId: asText(data.agentId) || null,
		agencyId: asText(data.agencyId) || null,
		clientId: asText(data.clientId) || null,
		policyNumber: asText(data.policyNumber) || null,
		policyNo: asText(data.policyNo) || null,
		quoteRef: asText(data.quoteRef ?? data.quote_ref ?? data.refNum ?? extraData.quoteRef) || null,
		carrierPolicyNo: asText(data.carrierPolicyNo ?? data.carrier_policy_no ?? extraData.carrierPolicyNo) || null,
		coverNoteNo: asText(data.coverNoteNo ?? data.cover_note_no ?? extraData.coverNoteNo) || null,
		policyHandler: asText(data.policyHandler ?? data.policy_handler ?? extraData.policyHandler) || null,
		endorsementNo: asText(data.endorsementNo ?? data.endorsement_no ?? extraData.endorsementNo) || null,
		paymentPlan: asText(data.paymentPlan ?? data.payment_plan ?? extraData.paymentPlan) || null,
		paymentFrequency: asText(data.paymentFrequency ?? data.payment_frequency ?? extraData.paymentFrequency) || null,
		paymentTerms: asText(data.paymentTerms ?? data.payment_terms ?? extraData.paymentTerms) || null,
		inceptionAmount: asNumber(data.inceptionAmount ?? data.inception_amount ?? extraData.inceptionAmount) ?? null,
		carrier: asText(data.carrier) || null,
		insurer: asText(data.insurer) || null,
		insurerName: asText(data.insurerName) || null,
		policyType: resolvedPolicyType || null,
		planName: asText(data.planName) || null,
		clientName: asText(data.clientName) || null,
		clientPhoto: asText(data.clientPhoto) || null,
		premium: asNumber(data.premium ?? data.premiumAmount) ?? null,
		premiumAmount: asNumber(data.premiumAmount ?? data.premium) ?? null,
		sumInsured: asNumber(data.sumInsured) ?? null,
		effectiveDate: asText(data.effectiveDate) || null,
		expiryDate: asText(data.expiryDate) || null,
		startDate: asText(data.startDate) || null,
		status: (() => {
			const status = asText(data.status);
			if (!status) return "Active";
			return status.toLowerCase() === "submitted" ? "Active" : status;
		})(),
		sourceRecordId: asText(data.sourceRecordId) || null,
		sourceSystem: asText(data.sourceSystem) || null,
		importSessionId: asText(data.importSessionId) || null,
		ncdPercent: asNumber(data.ncdPercent ?? data.ncd ?? extraData.ncdPercent ?? extraData.policyData?.ncdPercent ?? extraData.quoteData?.policy?.ncdPercent) ?? 0,
		ncdAmount: asNumber(data.ncdAmount ?? extraData.ncdAmount ?? extraData.policyData?.ncdAmount ?? extraData.quoteData?.policy?.ncdAmount) ?? 0,
		grossPremium: asNumber(data.grossPremium ?? data.annualPremium ?? extraData.grossPremium ?? extraData.annualPremium ?? data.premium ?? data.premiumAmount) ?? 0,
		netPremium: asNumber(data.netPremium ?? extraData.netPremium ?? data.premium ?? data.premiumAmount) ?? 0,
		commissionRate: asNumber(data.commissionRate ?? extraData.commissionRate) ?? 0,
		commissionAmt: asNumber(data.commissionAmt ?? data.commissionAmount ?? extraData.commissionAmount) ?? 0,
		taxAmount: asNumber(data.taxAmount ?? extraData.taxAmount) ?? 0,
		totalDue: asNumber(data.totalDue ?? data.totalPayable ?? extraData.totalDue ?? extraData.totalPayable) ?? 0,
		workshopType: asText(data.workshopType ?? extraData.workshopType ?? extraData.coverage?.workshopType) || null,
		geoLimit: asText(data.geoLimit ?? extraData.geoLimit ?? extraData.coverage?.geoLimit ?? extraData.policyData?.geoLimit) || null,
		occupiedAs: asText(data.occupiedAs ?? extraData.occupiedAs ?? extraData.policyData?.occupiedAs) || null,
		interestInsured: asText(data.interestInsured ?? extraData.interestInsured ?? extraData.policyData?.interestInsured) || null,
		territorialLimit: asText(data.territorialLimit ?? extraData.territorialLimit ?? extraData.policyData?.territorialLimit) || null,
		motorAdditionalNote: asText(data.motorAdditionalNote ?? extraData.motorAdditionalNote) || null,
		drivers: asJsonText(data.drivers ?? extraData.drivers ?? extraData.quoteData?.drivers),
		vehicles: asJsonText(data.vehicles ?? extraData.vehicles ?? extraData.drivers?.vehicles ?? extraData.quoteData?.drivers?.vehicles ?? extraData.quoteData?.vehicles),
		incidents: asJsonText(data.incidents ?? extraData.incidents ?? extraData.quoteData?.incidents),
		coverage: asJsonText(data.coverage ?? extraData.coverage ?? extraData.quoteData?.coverage),
		wcOccupations: asJsonText(data.wcOccupations ?? extraData.wcOccupations ?? extraData.quoteData?.wcOccupations),
		bondCoverage: asJsonText(data.bondCoverage ?? extraData.bondCoverage ?? extraData.quoteData?.bondCoverage),
		additionalCoverages: asJsonText(data.additionalCoverages ?? extraData.additionalCoverages ?? extraData.quoteData?.additionalCoverages),
		planType: asText(data.planType ?? extraData.planType ?? extraData.quoteData?.planType) || null,
		annualLimit: asNumber(data.annualLimit ?? extraData.annualLimit ?? extraData.quoteData?.annualLimit) ?? 0,
		deathBenefit: asNumber(data.deathBenefit ?? extraData.deathBenefit ?? extraData.quoteData?.deathBenefit) ?? 0,
		tripType: asText(data.tripType ?? extraData.tripType ?? extraData.quoteData?.tripType) || null,
		destination: asText(data.destination ?? extraData.destination ?? extraData.quoteData?.destination) || null,
		departureDate: asText(data.departureDate ?? extraData.departureDate ?? extraData.quoteData?.departureDate) || null,
		returnDate: asText(data.returnDate ?? extraData.returnDate ?? extraData.quoteData?.returnDate) || null,
		policyTerm: asText(data.policyTerm ?? extraData.policyTerm ?? extraData.quoteData?.policyTerm) || null,
		sumAssured: asNumber(data.sumAssured ?? extraData.sumAssured ?? extraData.quoteData?.sumAssured) ?? 0,
		members: asJsonText(data.members ?? extraData.members ?? extraData.quoteData?.members),
		travellers: asJsonText(data.travellers ?? extraData.travellers ?? extraData.quoteData?.travellers),
		nominees: asJsonText(data.nominees ?? extraData.nominees ?? extraData.quoteData?.nominees),
		propertyType: asText(data.propertyType ?? extraData.propertyType ?? extraData.policyData?.propertyType ?? extraData.quoteData?.policy?.propertyType) || null,
		roofType: asText(data.roofType ?? extraData.roofType ?? extraData.policyData?.roofType ?? extraData.quoteData?.policy?.roofType) || null,
		floors: asText(data.floors ?? extraData.floors ?? extraData.policyData?.floors) || null,
		yearBuilt: asText(data.yearBuilt ?? extraData.yearBuilt ?? extraData.policyData?.yearBuilt) || null,
		riskAddress: asText(data.riskAddress ?? extraData.riskAddress ?? extraData.business?.riskAddress ?? extraData.policyData?.riskAddress ?? extraData.quoteData?.policy?.riskAddress) || null,
		dwellingCoverage: asJsonText(data.dwellingCoverage ?? extraData.dwellingCoverage ?? extraData.quoteData?.dwellingCoverage),
		buildingSumInsured: asNumber(data.buildingSumInsured ?? extraData.buildingSumInsured ?? extraData.policyData?.buildingSumInsured ?? extraData.quoteData?.policy?.buildingSumInsured) ?? 0,
		contentsSumInsured: asNumber(data.contentsSumInsured ?? extraData.contentsSumInsured ?? extraData.policyData?.contentsSumInsured ?? extraData.quoteData?.policy?.contentsSumInsured) ?? 0,
		constructionClass: asText(data.constructionClass ?? extraData.constructionClass ?? extraData.policyData?.constructionClass ?? extraData.quoteData?.policy?.constructionClass) || null,
		mortgageeBank: asText(data.mortgageeBank ?? extraData.mortgageeBank ?? extraData.policyData?.mortgageeBank ?? extraData.quoteData?.policy?.mortgageeBank) || null,
		riskCity: asText(data.riskCity ?? extraData.riskCity ?? extraData.policyData?.riskCity ?? extraData.quoteData?.policy?.riskCity) || null,
		riskState: asText(data.riskState ?? extraData.riskState ?? extraData.policyData?.riskState ?? extraData.quoteData?.policy?.riskState) || null,
		riskPostal: asText(data.riskPostal ?? extraData.riskPostal ?? extraData.postalCode ?? extraData.policyData?.riskPostal ?? extraData.quoteData?.policy?.riskPostal ?? extraData.quoteData?.policy?.postalCode) || null,
		isStrata: (data.isStrata || extraData.isStrata || extraData.policyData?.isStrata || extraData.quoteData?.policy?.isStrata) ? 1 : 0,
		businessName: asText(data.businessName ?? extraData.businessName ?? extraData.business?.name ?? extraData.business?.companyName) || null,
		industryType: asText(data.industryType ?? extraData.industryType ?? extraData.business?.industry) || null,
		annualRevenue: asNumber(data.annualRevenue ?? extraData.annualRevenue ?? extraData.business?.annualRevenue) ?? 0,
		employeeCount: asNumber(data.employeeCount ?? extraData.employeeCount ?? extraData.business?.employeeCount) ?? 0,
		buildings: asJsonText(data.buildings ?? extraData.buildings ?? extraData.assets?.buildings ?? extraData.quoteData?.assets?.buildings),
		riskLocation: asText(data.riskLocation ?? extraData.riskLocation ?? extraData.business?.riskLocation) || null,
		commercialCategory: asText(data.commercialCategory ?? extraData.commercialCategory ?? extraData.setup?.commercialCategory) || "package",
		corporateTaxId: asText(data.corporateTaxId ?? extraData.corporateTaxId ?? extraData.business?.taxId ?? extraData.business?.corporateTaxId) || null,
		businessOperations: asText(data.businessOperations ?? extraData.businessOperations ?? extraData.business?.operations ?? extraData.business?.businessDescription) || null,
		liabilityLimitAoo: asNumber(data.liabilityLimitAoo ?? extraData.liabilityLimitAoo ?? extraData.liability?.occurrenceLimit ?? extraData.liability?.glOccurrenceLimit) ?? 0,
		liabilityLimitAgg: asNumber(data.liabilityLimitAgg ?? extraData.liabilityLimitAgg ?? extraData.liability?.aggregateLimit ?? extraData.liability?.umbrellaLimit) ?? 0,
		coverageTrigger: asText(data.coverageTrigger ?? extraData.coverageTrigger ?? extraData.liability?.coverageTrigger) || "OCCURRENCE",
		retroactiveDate: asText(data.retroactiveDate ?? extraData.retroactiveDate ?? extraData.liability?.retroactiveDate) || null,
		jurisdiction: asText(data.jurisdiction ?? extraData.jurisdiction ?? extraData.liability?.jurisdiction) || null,
		totalPropertySi: asNumber(data.totalPropertySi ?? extraData.totalPropertySi ?? extraData.assets?.totalPropertySi) ?? 0,
		totalBiSi: asNumber(data.totalBiSi ?? extraData.totalBiSi ?? extraData.coverage?.biSumInsured ?? extraData.assets?.biSumInsured) ?? 0,
		biIndemnityMonths: asNumber(data.biIndemnityMonths ?? extraData.biIndemnityMonths ?? extraData.coverage?.biIndemnityMonths) ?? 12,
		totalWageroll: asNumber(data.totalWageroll ?? extraData.totalWageroll ?? extraData.liability?.totalWageroll ?? extraData.liability?.annualPayroll) ?? 0,
		isCoinsurance: (data.isCoinsurance || extraData.isCoinsurance || extraData.setup?.isCoinsurance) ? 1 : 0,
		data: JSON.stringify(extraData),
		createdAt: asText(data.createdAt) || null,
		updatedAt: asText(data.updatedAt) || null,
	};

	if (record.policyType) {
		const key = record.policyType
			.toLowerCase()
			.replace(/\s+/g, " ")
			.trim();
		record.policyType = POLICY_TYPE_MAP[key] ?? record.policyType;
	}

	return record;
}

function normalizeQuoteDraftRecord(data: Record<string, any>): Record<string, any> {
	const rawData = data.data;
	const parsedData = typeof rawData === "string"
		? safeParseJson(rawData)
		: rawData != null && typeof rawData === "object"
			? rawData
			: {};
	const quoteData = data.quoteData ?? parsedData.quoteData ?? (
		parsedData && typeof parsedData === "object" && (
			parsedData.setup ||
			parsedData.policy ||
			parsedData.drivers ||
			parsedData.incidents ||
			parsedData.coverage ||
			parsedData.business ||
			parsedData.assets ||
			parsedData.liability ||
			parsedData.pricing ||
			parsedData.medical ||
			parsedData.travel ||
			parsedData.lifeTerm ||
			parsedData.personalAccident
		)
			? parsedData
			: null
	);

	const qd: Record<string, any> = (quoteData && typeof quoteData === "object") ? quoteData : {};
	const setup: Record<string, any> = (qd.setup && typeof qd.setup === "object") ? qd.setup : {};
	const policy: Record<string, any> = (qd.policy && typeof qd.policy === "object") ? qd.policy : {};
	const business: Record<string, any> = (qd.business && typeof qd.business === "object") ? qd.business : {};
	const assets: Record<string, any> = (qd.assets && typeof qd.assets === "object") ? qd.assets : {};
	const liability: Record<string, any> = (qd.liability && typeof qd.liability === "object") ? qd.liability : {};
	const coverage: Record<string, any> = (qd.coverage && typeof qd.coverage === "object") ? qd.coverage : {};
	const pricing: Record<string, any> = (qd.pricing && typeof qd.pricing === "object") ? qd.pricing : {};
	const medical: Record<string, any> = (qd.medical && typeof qd.medical === "object") ? qd.medical : {};
	const travel: Record<string, any> = (qd.travel && typeof qd.travel === "object") ? qd.travel : {};
	const lifeTerm: Record<string, any> = (qd.lifeTerm && typeof qd.lifeTerm === "object") ? qd.lifeTerm : {};
	const personalAccident: Record<string, any> = (qd.personalAccident && typeof qd.personalAccident === "object") ? qd.personalAccident : {};

	// Clean drivers array
	let rawDriversList = null;
	const qdDrivers = (qd.drivers && typeof qd.drivers === "object" && !Array.isArray(qd.drivers) && Array.isArray(qd.drivers.drivers))
		? qd.drivers.drivers
		: (Array.isArray(qd.drivers) ? qd.drivers : null);
	if (qdDrivers && qdDrivers.some((d: any) => Boolean(d.firstName || d.fullName || d.name || d.licenseNumber || d.icNumber))) {
		rawDriversList = qdDrivers;
	} else if (data.drivers) {
		rawDriversList = data.drivers;
	} else if (qdDrivers) {
		rawDriversList = qdDrivers;
	}

	if (rawDriversList && typeof rawDriversList === "object" && !Array.isArray(rawDriversList) && Array.isArray(rawDriversList.drivers)) {
		rawDriversList = rawDriversList.drivers;
	} else if (typeof rawDriversList === "string") {
		const parsedDrivers = safeParseJson(rawDriversList);
		if (Array.isArray(parsedDrivers)) rawDriversList = parsedDrivers;
		else if (parsedDrivers && typeof parsedDrivers === "object" && Array.isArray(parsedDrivers.drivers)) rawDriversList = parsedDrivers.drivers;
	}
	const driversArray = Array.isArray(rawDriversList) ? rawDriversList : null;

	// Clean vehicles array - prioritize qd vehicles with rich details
	let rawVehiclesList = null;
	const qdVehicles = (Array.isArray(qd.drivers?.vehicles) && qd.drivers.vehicles.length > 0)
		? qd.drivers.vehicles
		: (Array.isArray(qd.vehicles) && qd.vehicles.length > 0)
			? qd.vehicles
			: null;
	if (qdVehicles && qdVehicles.some((v: any) => Boolean(v.vehicleRegNo || v.plateNo || v.make || v.model))) {
		rawVehiclesList = qdVehicles;
	} else if (data.vehicles) {
		rawVehiclesList = data.vehicles;
	} else if (qdVehicles) {
		rawVehiclesList = qdVehicles;
	} else if (assets && Array.isArray(assets.vehicles)) {
		rawVehiclesList = assets.vehicles;
	} else if (qd.vehicle || data.vehicle) {
		rawVehiclesList = [qd.vehicle || data.vehicle];
	}
	if (typeof rawVehiclesList === "string") {
		rawVehiclesList = safeParseJson(rawVehiclesList);
	}
	const vehiclesArray = Array.isArray(rawVehiclesList)
		? rawVehiclesList.map((v: any) => ({
				...v,
				vehicleRegNo: v.vehicleRegNo || v.plateNo || v.plateNumber || "",
				plateNo: v.plateNo || v.vehicleRegNo || v.plateNumber || "",
				marketValue: v.marketValue || v.sumInsured || "",
				sumInsured: v.sumInsured || v.marketValue || 0,
				cubicCapacity: v.cubicCapacity || v.cc || v.engineCapacity || "",
		  }))
		: null;

	// Clean buildings array
	let rawBuildingsList = data.buildings ?? qd.buildings ?? assets.buildings ?? null;
	if (typeof rawBuildingsList === "string") {
		rawBuildingsList = safeParseJson(rawBuildingsList);
	}
	const buildingsArray = Array.isArray(rawBuildingsList) ? rawBuildingsList : null;

	// Clean members array
	let rawMembersList = data.members ?? qd.members ?? medical.members ?? null;
	if (typeof rawMembersList === "string") {
		rawMembersList = safeParseJson(rawMembersList);
	}
	const membersArray = Array.isArray(rawMembersList) ? rawMembersList : null;

	// Clean incidents array - preserve object shape with noIncidents flag
	let rawIncidentsList = null;
	const qdIncidents = qd.incidents;
	if (qdIncidents && typeof qdIncidents === "object") {
		rawIncidentsList = Array.isArray(qdIncidents.incidents) ? qdIncidents.incidents : (Array.isArray(qdIncidents) ? qdIncidents : null);
	}
	if (!rawIncidentsList && data.incidents) {
		rawIncidentsList = Array.isArray(data.incidents.incidents) ? data.incidents.incidents : (Array.isArray(data.incidents) ? data.incidents : null);
	}
	if (typeof rawIncidentsList === "string") {
		const parsedInc = safeParseJson(rawIncidentsList);
		if (Array.isArray(parsedInc)) rawIncidentsList = parsedInc;
		else if (parsedInc && typeof parsedInc === "object" && Array.isArray(parsedInc.incidents)) rawIncidentsList = parsedInc.incidents;
	}
	const incidentsArray = Array.isArray(rawIncidentsList) ? rawIncidentsList : null;

	// Clean travellers & nominees
	let rawTravellers = data.travellers ?? qd.travellers ?? travel.travellers ?? null;
	if (typeof rawTravellers === "string") rawTravellers = safeParseJson(rawTravellers);
	const travellersArray = Array.isArray(rawTravellers) ? rawTravellers : null;

	let rawNominees = data.nominees ?? qd.nominees ?? lifeTerm.nominees ?? null;
	if (typeof rawNominees === "string") rawNominees = safeParseJson(rawNominees);
	const nomineesArray = Array.isArray(rawNominees) ? rawNominees : null;

	const extraData: Record<string, any> = {
		quoteData: {
			...qd,
			setup,
			policy,
			business,
			assets,
			liability,
			coverage,
			pricing,
			drivers: qd.drivers || (driversArray ? { drivers: driversArray, vehicles: vehiclesArray || [] } : undefined),
			vehicles: vehiclesArray || qd.vehicles || undefined,
			incidents: qd.incidents || (incidentsArray ? { incidents: incidentsArray, noIncidents: incidentsArray.length === 0 } : undefined),
		},
		currentStep: typeof data.currentStep === "number" ? data.currentStep : (typeof parsedData.currentStep === "number" ? parsedData.currentStep : 0),
		currentStepKey: data.currentStepKey ?? parsedData.currentStepKey ?? null,
		restoredAt: data.restoredAt ?? parsedData.restoredAt ?? null,
	};
	const normalizedData = JSON.stringify(extraData);

	const quoteRef = asText(
		data.quoteRef || data.quote_ref || data.refNum ||
		qd.quoteRef || qd.refNum ||
		setup.refNum || setup.quoteRef ||
		policy.quoteRef || policy.policyNumber ||
		parsedData.quoteRef || parsedData.refNum
	) || null;

	const clientName = asText(
		data.clientName || data.client_name ||
		qd.clientName || policy.insured_name || policy.clientName ||
		setup.clientName || business.businessName || data.businessName
	) || null;

	const clientPhone = asText(
		data.clientPhone || data.client_phone ||
		qd.clientPhone || policy.insured_phone || policy.clientPhone || policy.phone
	) || null;

	const clientEmail = asText(
		data.clientEmail || data.client_email ||
		qd.clientEmail || policy.insured_email || policy.clientEmail || policy.email
	) || null;

	const winningCarrier = asText(
		data.winningCarrier || data.winning_carrier ||
		qd.winningCarrier || qd.selectedCarrier?.name || qd.winningQuote?.name ||
		data.carrier || null
	) || null;

	const currentStep = typeof data.currentStep === "number"
		? data.currentStep
		: typeof parsedData.currentStep === "number"
			? parsedData.currentStep
			: 0;

	const currentStepKey = asText(data.currentStepKey || parsedData.currentStepKey) || null;

	const grossPremium = asNumber(
		data.grossPremium ?? data.gross_premium ??
		qd.grossPremium ?? qd.premiumAmount ?? qd.premium ?? qd.annualPremium ??
		pricing.grossPremium ?? pricing.annual ?? pricing.premium ??
		policy.annualPremium ?? policy.premium ?? policy.grossPremium ??
		qd.selectedCarrier?.annual ?? qd.winningQuote?.annual ??
		(Array.isArray(qd.results) && qd.results[0]?.annual ? qd.results[0].annual : null)
	) ?? 0;

	const netPremium = asNumber(
		data.netPremium ?? data.net_premium ??
		qd.netPremium ?? pricing.netPremium ?? policy.netPremium ??
		qd.selectedCarrier?.net ?? qd.winningQuote?.net
	) ?? 0;

	const commissionRate = asNumber(
		data.commissionRate ?? data.commission_rate ??
		qd.commissionRate ?? pricing.commissionRate ?? policy.commissionRate
	) ?? 0;

	const commissionAmt = asNumber(
		data.commissionAmt ?? data.commission_amt ?? data.commissionAmount ??
		qd.commissionAmt ?? qd.commissionAmount ?? pricing.commissionAmt ?? pricing.commissionAmount ?? policy.commissionAmt
	) ?? 0;

	const taxAmount = asNumber(
		data.taxAmount ?? data.tax_amount ??
		qd.taxAmount ?? pricing.taxAmount ?? pricing.tax ?? policy.taxAmount
	) ?? 0;

	const totalDue = asNumber(
		data.totalDue ?? data.total_due ?? data.totalPremium ??
		qd.totalDue ?? qd.totalPremium ?? pricing.totalDue ?? pricing.totalPremium ?? pricing.total ?? policy.totalDue
	) ?? 0;

	const ncdPercent = asNumber(
		data.ncdPercent ?? data.ncd_percent ??
		qd.ncdPercent ?? coverage.ncdPercent ?? policy.ncdPercent
	) ?? 0;

	const ncdAmount = asNumber(
		data.ncdAmount ?? data.ncd_amount ??
		qd.ncdAmount ?? coverage.ncdAmount ?? pricing.ncdAmount ?? policy.ncdAmount
	) ?? 0;

	const sumInsured = asNumber(
		data.sumInsured ?? data.sum_insured ??
		qd.sumInsured ?? assets.sumInsured ?? policy.sumInsured ??
		(vehiclesArray?.[0]?.sumInsured ?? buildingsArray?.[0]?.sumInsured ?? null)
	) ?? 0;

	const effectiveDate = asText(
		data.effectiveDate || data.effective_date ||
		qd.effectiveDate || setup.effectiveDate || setup.inceptionDate || setup.startDate ||
		policy.effectiveDate || business.effectiveDate
	) || null;

	const expiryDate = asText(
		data.expiryDate || data.expiry_date ||
		qd.expiryDate || setup.expiryDate || setup.endDate ||
		policy.expiryDate || business.expiryDate
	) || null;

	const newRenew = asText(
		data.newRenew || data.new_renew ||
		qd.newRenew || setup.newOrRenewal || setup.newRenew || policy.newRenew
	) || null;

	const coverNoteNo = asText(
		data.coverNoteNo || data.cover_note_no ||
		qd.coverNoteNo || setup.coverNoteNo || policy.coverNoteNo
	) || null;

	const policyHandler = asText(
		data.policyHandler || data.policy_handler ||
		qd.policyHandler || setup.policyHandler || policy.policyHandler
	) || null;

	const endorsementNo = asText(
		data.endorsementNo || data.endorsement_no ||
		qd.endorsementNo || setup.endorsementNo || policy.endorsementNo
	) || null;

	const referredBy = asText(
		data.referredBy || data.referred_by ||
		qd.referredBy || setup.referredBy || policy.referredBy
	) || null;

	const internalRefNo = asText(
		data.internalRefNo || data.internal_ref_no ||
		qd.internalRefNo || setup.internalRefNo || policy.internalRefNo
	) || null;

	const internalNotes = asText(
		data.internalNotes || data.internal_notes ||
		qd.internalNotes || setup.notes || setup.internalNotes || qd.notes
	) || null;

	const businessName = asText(
		data.businessName || data.business_name ||
		qd.businessName || business.businessName || setup.businessName
	) || null;

	const industryType = asText(
		data.industryType || data.industry_type ||
		qd.industryType || business.industry || business.industryType
	) || null;

	const annualRevenue = asNumber(
		data.annualRevenue ?? data.annual_revenue ??
		qd.annualRevenue ?? business.annualRevenue ?? business.annualTurnover
	) ?? 0;

	const employeeCount = asNumber(
		data.employeeCount ?? data.employee_count ??
		qd.employeeCount ?? business.employeeCount ?? business.numEmployees
	) ?? 0;

	const riskAddress = asText(
		data.riskAddress || data.risk_address ||
		qd.riskAddress || business.riskAddress || business.address || assets.riskAddress ||
		(buildingsArray?.[0]?.address ?? null)
	) || null;

	const riskLocation = asText(
		data.riskLocation || data.risk_location ||
		qd.riskLocation || business.riskLocation || business.riskCity
	) || null;

	const propertyType = asText(
		data.propertyType || data.property_type ||
		qd.propertyType || assets.propertyType || (buildingsArray?.[0]?.propertyType ?? null)
	) || null;

	const roofType = asText(
		data.roofType || data.roof_type ||
		qd.roofType || assets.roofType
	) || null;

	const floors = asNumber(
		data.floors ?? qd.floors ?? assets.floors ?? (buildingsArray?.[0]?.floors ?? null)
	) ?? null;

	const yearBuilt = asNumber(
		data.yearBuilt ?? data.year_built ??
		qd.yearBuilt ?? assets.yearBuilt ?? (buildingsArray?.[0]?.yearBuilt ?? null)
	) ?? null;

	const workshopType = asText(
		data.workshopType || data.workshop_type ||
		qd.workshopType || coverage.workshopType || coverage.quoteWorkshop
	) || null;

	const geoLimit = asText(
		data.geoLimit || data.geo_limit ||
		qd.geoLimit || coverage.geoLimit
	) || null;

	const occupiedAs = asText(
		data.occupiedAs || data.occupied_as ||
		qd.occupiedAs || coverage.occupiedAs || policy.occupiedAs
	) || null;

	const interestInsured = asText(
		data.interestInsured || data.interest_insured ||
		qd.interestInsured || coverage.interestInsured || policy.interestInsured
	) || null;

	const territorialLimit = asText(
		data.territorialLimit || data.territorial_limit ||
		qd.territorialLimit || coverage.territorialLimit
	) || null;

	const motorAdditionalNote = asText(
		data.motorAdditionalNote || data.motor_additional_note ||
		qd.motorAdditionalNote || coverage.motorAdditionalNote || coverage.additionalNote
	) || null;

	const planType = asText(
		data.planType || data.plan_type ||
		qd.planType || medical.planType || personalAccident.planType
	) || null;

	const annualLimit = asNumber(
		data.annualLimit ?? data.annual_limit ??
		qd.annualLimit ?? medical.annualLimit
	) ?? 0;

	const deathBenefit = asNumber(
		data.deathBenefit ?? data.death_benefit ??
		qd.deathBenefit ?? personalAccident.deathBenefit ?? lifeTerm.deathBenefit
	) ?? 0;

	const tripType = asText(
		data.tripType || data.trip_type ||
		qd.tripType || travel.tripType
	) || null;

	const destination = asText(
		data.destination || qd.destination || travel.destination
	) || null;

	const departureDate = asText(
		data.departureDate || data.departure_date ||
		qd.departureDate || travel.departureDate
	) || null;

	const returnDate = asText(
		data.returnDate || data.return_date ||
		qd.returnDate || travel.returnDate
	) || null;

	const policyTerm = asText(
		data.policyTerm || data.policy_term ||
		qd.policyTerm || lifeTerm.policyTerm
	) || null;

	const sumAssured = asNumber(
		data.sumAssured ?? data.sum_assured ??
		qd.sumAssured ?? lifeTerm.sumAssured ?? personalAccident.sumAssured
	) ?? 0;

	const planName = asText(
		data.planName || data.plan_name ||
		qd.planName || qd.plan || setup.planName
	) || null;

	const insuranceType = asText(
		data.insuranceType || data.insurance_type ||
		qd.insuranceType || setup.insuranceType
	) || null;

	const status = asText(
		data.status || qd.status || "draft"
	);

	const policyType = asText(
		data.policyType || data.policy_type ||
		qd.policyType || setup.policyType || policy.policyType || "auto"
	);

	const record: Record<string, any> = {
		id: data.id || qd.id || null,
		agentId: asText(data.agentId || data.agent_id || qd.agentId) || null,
		agencyId: asText(data.agencyId || data.agency_id || qd.agencyId) || null,
		clientId: asText(data.clientId || data.client_id || qd.clientId || setup.clientId) || null,
		policyType,
		quoteRef,
		boundPolicyId: asText(data.boundPolicyId || data.bound_policy_id || qd.boundPolicyId) || null,
		clientName,
		clientPhone,
		clientEmail,
		winningCarrier,
		currentStep,
		currentStepKey,
		planName,
		premiumAmount: grossPremium,
		sumInsured,
		insuranceType,
		carriers: asJsonText(data.carriers ?? qd.carriers ?? setup.carriers),
		internalNotes,
		newRenew,
		effectiveDate,
		expiryDate,
		coverNoteNo,
		policyHandler,
		endorsementNo,
		referredBy,
		internalRefNo,
		ncdPercent,
		ncdAmount,
		grossPremium,
		netPremium,
		commissionRate,
		commissionAmt,
		taxAmount,
		totalDue,
		workshopType,
		geoLimit,
		occupiedAs,
		interestInsured,
		territorialLimit,
		motorAdditionalNote,
		drivers: driversArray ? JSON.stringify(driversArray) : asJsonText(data.drivers ?? qd.drivers),
		vehicles: vehiclesArray ? JSON.stringify(vehiclesArray) : asJsonText(data.vehicles ?? qd.vehicles),
		incidents: incidentsArray ? JSON.stringify(incidentsArray) : asJsonText(data.incidents ?? qd.incidents),
		coverage: asJsonText(data.coverage ?? qd.coverage),
		wcOccupations: asJsonText(data.wcOccupations ?? qd.wcOccupations),
		bondCoverage: asJsonText(data.bondCoverage ?? qd.bondCoverage),
		additionalCoverages: asJsonText(data.additionalCoverages ?? qd.additionalCoverages),
		planType,
		annualLimit,
		deathBenefit,
		tripType,
		destination,
		departureDate,
		returnDate,
		policyTerm,
		sumAssured,
		members: membersArray ? JSON.stringify(membersArray) : asJsonText(data.members ?? qd.members),
		travellers: travellersArray ? JSON.stringify(travellersArray) : asJsonText(data.travellers ?? qd.travellers),
		nominees: nomineesArray ? JSON.stringify(nomineesArray) : asJsonText(data.nominees ?? qd.nominees),
		propertyType,
		roofType,
		floors,
		yearBuilt,
		riskAddress,
		dwellingCoverage: asJsonText(data.dwellingCoverage ?? qd.dwellingCoverage ?? data.coverage ?? qd.coverage),
		buildingSumInsured: asNumber(data.buildingSumInsured ?? data.building_sum_insured ?? qd.buildingSumInsured ?? policy.buildingSumInsured) ?? 0,
		contentsSumInsured: asNumber(data.contentsSumInsured ?? data.contents_sum_insured ?? qd.contentsSumInsured ?? policy.contentsSumInsured) ?? 0,
		constructionClass: asText(data.constructionClass ?? data.construction_class ?? qd.constructionClass ?? policy.constructionClass) || null,
		mortgageeBank: asText(data.mortgageeBank ?? data.mortgagee_bank ?? qd.mortgageeBank ?? policy.mortgageeBank ?? policy.interestInsured) || null,
		riskCity: asText(data.riskCity ?? data.risk_city ?? qd.riskCity ?? policy.riskCity) || null,
		riskState: asText(data.riskState ?? data.risk_state ?? qd.riskState ?? policy.riskState) || null,
		riskPostal: asText(data.riskPostal ?? data.risk_postal ?? qd.riskPostal ?? data.postalCode ?? policy.riskPostal ?? policy.postalCode) || null,
		isStrata: (data.isStrata || qd.isStrata || policy.isStrata) ? 1 : 0,
		businessName,
		industryType,
		annualRevenue,
		employeeCount,
		buildings: buildingsArray ? JSON.stringify(buildingsArray) : asJsonText(data.buildings ?? qd.buildings),
		riskLocation,
		commercialCategory: asText(data.commercialCategory ?? qd.setup?.commercialCategory ?? extraData.quoteData?.setup?.commercialCategory) || "package",
		corporateTaxId: asText(data.corporateTaxId ?? qd.business?.taxId ?? qd.business?.corporateTaxId) || null,
		businessOperations: asText(data.businessOperations ?? qd.business?.operations ?? qd.business?.businessDescription) || null,
		liabilityLimitAoo: asNumber(data.liabilityLimitAoo ?? qd.liability?.occurrenceLimit ?? qd.liability?.glOccurrenceLimit) ?? 0,
		liabilityLimitAgg: asNumber(data.liabilityLimitAgg ?? qd.liability?.aggregateLimit ?? qd.liability?.umbrellaLimit) ?? 0,
		coverageTrigger: asText(data.coverageTrigger ?? qd.liability?.coverageTrigger) || "OCCURRENCE",
		retroactiveDate: asText(data.retroactiveDate ?? qd.liability?.retroactiveDate) || null,
		jurisdiction: asText(data.jurisdiction ?? qd.liability?.jurisdiction) || null,
		totalPropertySi: asNumber(data.totalPropertySi ?? qd.assets?.totalPropertySi) ?? 0,
		totalBiSi: asNumber(data.totalBiSi ?? qd.coverage?.biSumInsured ?? qd.assets?.biSumInsured) ?? 0,
		biIndemnityMonths: asNumber(data.biIndemnityMonths ?? qd.coverage?.biIndemnityMonths) ?? 12,
		totalWageroll: asNumber(data.totalWageroll ?? qd.liability?.totalWageroll ?? qd.liability?.annualPayroll) ?? 0,
		isCoinsurance: (data.isCoinsurance || qd.setup?.isCoinsurance) ? 1 : 0,
		status,
		data: normalizedData,
		createdAt: data.createdAt || data.created_at || now(),
		updatedAt: now(),
	};

	return record;
}

function hydrateQuoteDraftRecord(row: Record<string, any>) {
	if (!row || typeof row !== "object") {
		return null;
	}

	const mapped = mapDbRow(row, 'quote_draft');
	const extraData = safeParseJson(mapped.data) || safeParseJson(mapped.source) || {};

	let quoteData =
		(mapped.quoteData && typeof mapped.quoteData === "object" ? mapped.quoteData : null) ||
		(extraData.quoteData && typeof extraData.quoteData === "object" ? extraData.quoteData : null) ||
		(extraData.source && typeof extraData.source === "object" ? extraData.source : null) ||
		(extraData && typeof extraData === "object" && (extraData.setup || extraData.vehicle || extraData.drivers || extraData.coverage || extraData.business || extraData.policy || extraData.pricing || extraData.results) ? extraData : null) ||
		(extraData && typeof extraData === "object" && Object.keys(extraData).length > 0 ? extraData : null);

	if (!quoteData || typeof quoteData !== "object") {
		quoteData = {};
	}

	const jsonFields = [
		'carriers', 'drivers', 'vehicles', 'incidents', 'coverage',
		'dwellingCoverage', 'buildings', 'wcOccupations', 'bondCoverage',
		'additionalCoverages', 'members', 'travellers', 'nominees'
	];

	for (const field of jsonFields) {
		if (mapped[field] !== undefined && mapped[field] !== null) {
			mapped[field] = parseJsonValue(mapped[field]);
		}
	}

	// Bidirectional SQL -> frontend fallback hydration
	if (!quoteData.setup) quoteData.setup = {};
	if (!quoteData.setup.refNum && mapped.quoteRef) quoteData.setup.refNum = mapped.quoteRef;
	if (!quoteData.setup.effectiveDate && mapped.effectiveDate) quoteData.setup.effectiveDate = mapped.effectiveDate;
	if (!quoteData.setup.expiryDate && mapped.expiryDate) quoteData.setup.expiryDate = mapped.expiryDate;
	if (!quoteData.setup.newOrRenewal && mapped.newRenew) quoteData.setup.newOrRenewal = mapped.newRenew;
	if (!quoteData.setup.coverNoteNo && mapped.coverNoteNo) quoteData.setup.coverNoteNo = mapped.coverNoteNo;
	if (!quoteData.setup.policyHandler && mapped.policyHandler) quoteData.setup.policyHandler = mapped.policyHandler;
	if (!quoteData.setup.endorsementNo && mapped.endorsementNo) quoteData.setup.endorsementNo = mapped.endorsementNo;
	if (!quoteData.setup.referredBy && mapped.referredBy) quoteData.setup.referredBy = mapped.referredBy;
	if (!quoteData.setup.internalRefNo && mapped.internalRefNo) quoteData.setup.internalRefNo = mapped.internalRefNo;
	if (!quoteData.setup.notes && mapped.internalNotes) quoteData.setup.notes = mapped.internalNotes;
	if (!quoteData.setup.carriers && mapped.carriers) quoteData.setup.carriers = mapped.carriers;

	if (!quoteData.pricing) quoteData.pricing = {};
	if (quoteData.pricing.grossPremium == null && mapped.grossPremium != null) quoteData.pricing.grossPremium = mapped.grossPremium;
	if (quoteData.pricing.netPremium == null && mapped.netPremium != null) quoteData.pricing.netPremium = mapped.netPremium;
	if (quoteData.pricing.taxAmount == null && mapped.taxAmount != null) quoteData.pricing.taxAmount = mapped.taxAmount;
	if (quoteData.pricing.totalDue == null && mapped.totalDue != null) quoteData.pricing.totalDue = mapped.totalDue;
	if (quoteData.pricing.commissionRate == null && mapped.commissionRate != null) quoteData.pricing.commissionRate = mapped.commissionRate;
	if (quoteData.pricing.commissionAmt == null && mapped.commissionAmt != null) quoteData.pricing.commissionAmt = mapped.commissionAmt;

	if (!quoteData.business) quoteData.business = {};
	if (!quoteData.business.businessName && mapped.businessName) quoteData.business.businessName = mapped.businessName;
	if (!quoteData.business.industry && mapped.industryType) quoteData.business.industry = mapped.industryType;
	if (!quoteData.business.annualRevenue && mapped.annualRevenue != null) quoteData.business.annualRevenue = mapped.annualRevenue;
	if (!quoteData.business.employeeCount && mapped.employeeCount != null) quoteData.business.employeeCount = mapped.employeeCount;
	if (!quoteData.business.riskAddress && mapped.riskAddress) quoteData.business.riskAddress = mapped.riskAddress;
	if (!quoteData.business.riskLocation && mapped.riskLocation) quoteData.business.riskLocation = mapped.riskLocation;

	if (!quoteData.assets) quoteData.assets = {};
	if (!quoteData.assets.buildings && mapped.buildings) quoteData.assets.buildings = mapped.buildings;
	if (!quoteData.assets.propertyType && mapped.propertyType) quoteData.assets.propertyType = mapped.propertyType;
	if (!quoteData.assets.roofType && mapped.roofType) quoteData.assets.roofType = mapped.roofType;
	if (quoteData.assets.floors == null && mapped.floors != null) quoteData.assets.floors = mapped.floors;
	if (quoteData.assets.yearBuilt == null && mapped.yearBuilt != null) quoteData.assets.yearBuilt = mapped.yearBuilt;

	if (!quoteData.coverage) quoteData.coverage = {};
	if (!quoteData.coverage.workshopType && mapped.workshopType) quoteData.coverage.workshopType = mapped.workshopType;
	if (!quoteData.coverage.geoLimit && mapped.geoLimit) quoteData.coverage.geoLimit = mapped.geoLimit;
	if (quoteData.coverage.ncdPercent == null && mapped.ncdPercent != null) quoteData.coverage.ncdPercent = mapped.ncdPercent;
	if (quoteData.coverage.ncdAmount == null && mapped.ncdAmount != null) quoteData.coverage.ncdAmount = mapped.ncdAmount;

	if (!quoteData.policy) quoteData.policy = {};
	if (!quoteData.policy.insured_name && mapped.clientName) quoteData.policy.insured_name = mapped.clientName;
	if (!quoteData.policy.insured_phone && mapped.clientPhone) quoteData.policy.insured_phone = mapped.clientPhone;
	if (!quoteData.policy.insured_email && mapped.clientEmail) quoteData.policy.insured_email = mapped.clientEmail;
	if (!quoteData.policy.propertyType && mapped.propertyType) quoteData.policy.propertyType = mapped.propertyType;
	if (!quoteData.policy.roofType && mapped.roofType) quoteData.policy.roofType = mapped.roofType;
	if (quoteData.policy.floors == null && mapped.floors != null) quoteData.policy.floors = mapped.floors;
	if (quoteData.policy.yearBuilt == null && mapped.yearBuilt != null) quoteData.policy.yearBuilt = mapped.yearBuilt;
	if (!quoteData.policy.riskAddress && mapped.riskAddress) quoteData.policy.riskAddress = mapped.riskAddress;
	if (!quoteData.policy.riskCity && mapped.riskCity) quoteData.policy.riskCity = mapped.riskCity;
	if (!quoteData.policy.riskState && mapped.riskState) quoteData.policy.riskState = mapped.riskState;
	if (!quoteData.policy.riskPostal && mapped.riskPostal) quoteData.policy.riskPostal = mapped.riskPostal;
	if (!quoteData.policy.postalCode && (mapped.riskPostal || mapped.postalCode)) quoteData.policy.postalCode = mapped.riskPostal || mapped.postalCode;
	if (quoteData.policy.buildingSumInsured == null && mapped.buildingSumInsured != null) quoteData.policy.buildingSumInsured = mapped.buildingSumInsured;
	if (quoteData.policy.contentsSumInsured == null && mapped.contentsSumInsured != null) quoteData.policy.contentsSumInsured = mapped.contentsSumInsured;
	if (!quoteData.policy.constructionClass && mapped.constructionClass) quoteData.policy.constructionClass = mapped.constructionClass;
	if (!quoteData.policy.mortgageeBank && mapped.mortgageeBank) quoteData.policy.mortgageeBank = mapped.mortgageeBank;
	if (quoteData.policy.isStrata == null && mapped.isStrata != null) quoteData.policy.isStrata = Boolean(mapped.isStrata);

	if (!quoteData.commercial) quoteData.commercial = {};
	if (quoteData.commercial.commercialCategory == null && mapped.commercialCategory != null) quoteData.commercial.commercialCategory = mapped.commercialCategory;
	if (!quoteData.commercial.corporateTaxId && mapped.corporateTaxId) quoteData.commercial.corporateTaxId = mapped.corporateTaxId;
	if (!quoteData.commercial.businessOperations && mapped.businessOperations) quoteData.commercial.businessOperations = mapped.businessOperations;
	if (quoteData.commercial.liabilityLimitAoo == null && mapped.liabilityLimitAoo != null) quoteData.commercial.liabilityLimitAoo = mapped.liabilityLimitAoo;
	if (quoteData.commercial.liabilityLimitAgg == null && mapped.liabilityLimitAgg != null) quoteData.commercial.liabilityLimitAgg = mapped.liabilityLimitAgg;
	if (!quoteData.commercial.coverageTrigger && mapped.coverageTrigger) quoteData.commercial.coverageTrigger = mapped.coverageTrigger;
	if (!quoteData.commercial.retroactiveDate && mapped.retroactiveDate) quoteData.commercial.retroactiveDate = mapped.retroactiveDate;
	if (!quoteData.commercial.jurisdiction && mapped.jurisdiction) quoteData.commercial.jurisdiction = mapped.jurisdiction;
	if (quoteData.commercial.totalPropertySi == null && mapped.totalPropertySi != null) quoteData.commercial.totalPropertySi = mapped.totalPropertySi;
	if (quoteData.commercial.totalBiSi == null && mapped.totalBiSi != null) quoteData.commercial.totalBiSi = mapped.totalBiSi;
	if (quoteData.commercial.biIndemnityMonths == null && mapped.biIndemnityMonths != null) quoteData.commercial.biIndemnityMonths = mapped.biIndemnityMonths;
	if (quoteData.commercial.totalWageroll == null && mapped.totalWageroll != null) quoteData.commercial.totalWageroll = mapped.totalWageroll;
	if (quoteData.commercial.isCoinsurance == null && mapped.isCoinsurance != null) quoteData.commercial.isCoinsurance = Boolean(mapped.isCoinsurance);

	// Extract vehicles from quoteData if present
	const quoteDataVehicles = Array.isArray(quoteData.drivers?.vehicles) && quoteData.drivers.vehicles.length > 0
		? quoteData.drivers.vehicles
		: Array.isArray(quoteData.vehicles) && quoteData.vehicles.length > 0
		? quoteData.vehicles
		: [];
	const hasValidQuoteDataVehicles = quoteDataVehicles.some((v: any) => Boolean(v.vehicleRegNo || v.plateNo || v.make || v.model));

	const resolvedVehicles = Array.isArray(mapped.vehicles)
		? mapped.vehicles.map((v: any) => ({
				...v,
				vehicleRegNo: v.vehicleRegNo || v.plateNo || v.plateNumber || "",
				plateNo: v.plateNo || v.vehicleRegNo || v.plateNumber || "",
				marketValue: v.marketValue || v.sumInsured || "",
				sumInsured: v.sumInsured || v.marketValue || 0,
				cubicCapacity: v.cubicCapacity || v.cc || v.engineCapacity || "",
		  }))
		: (mapped.vehicles ? [mapped.vehicles] : []);
	const hasValidMappedVehicles = resolvedVehicles.some((v: any) => Boolean(v.vehicleRegNo || v.plateNo || v.make || v.model));

	const effectiveVehicles = hasValidQuoteDataVehicles
		? quoteDataVehicles
		: hasValidMappedVehicles
		? resolvedVehicles
		: quoteDataVehicles;

	// Extract drivers from quoteData if present
	const quoteDataDrivers = (quoteData.drivers && typeof quoteData.drivers === "object" && !Array.isArray(quoteData.drivers) && Array.isArray(quoteData.drivers.drivers))
		? quoteData.drivers.drivers
		: Array.isArray(quoteData.drivers)
		? quoteData.drivers
		: [];
	const hasValidQuoteDataDrivers = quoteDataDrivers.some((d: any) => Boolean(d.firstName || d.fullName || d.name || d.licenseNumber || d.icNumber));

	const mappedDriversList = Array.isArray(mapped.drivers)
		? mapped.drivers
		: (mapped.drivers && typeof mapped.drivers === "object" && Array.isArray(mapped.drivers.drivers))
		? mapped.drivers.drivers
		: [];
	const hasValidMappedDrivers = mappedDriversList.some((d: any) => Boolean(d.firstName || d.fullName || d.name || d.licenseNumber || d.icNumber));

	const effectiveDriversList = hasValidQuoteDataDrivers
		? quoteDataDrivers
		: hasValidMappedDrivers
		? mappedDriversList
		: quoteDataDrivers;

	quoteData.drivers = {
		drivers: effectiveDriversList,
		vehicles: effectiveVehicles,
	};
	quoteData.vehicles = effectiveVehicles;
	mapped.vehicles = effectiveVehicles;
	mapped.drivers = effectiveDriversList;

	// Incidents hydration guard
	const hasValidQuoteDataIncidents = Boolean(
		quoteData.incidents &&
		(quoteData.incidents.noIncidents !== undefined ||
			(Array.isArray(quoteData.incidents.incidents) && quoteData.incidents.incidents.length > 0) ||
			(Array.isArray(quoteData.incidents) && quoteData.incidents.length > 0))
	);
	if (!hasValidQuoteDataIncidents && mapped.incidents) {
		if (Array.isArray(mapped.incidents)) {
			quoteData.incidents = { incidents: mapped.incidents, noIncidents: mapped.incidents.length === 0 };
		} else if (typeof mapped.incidents === "object" && Object.keys(mapped.incidents).length > 0) {
			quoteData.incidents = mapped.incidents;
		}
	} else if (!quoteData.incidents) {
		quoteData.incidents = { incidents: [], noIncidents: true };
	}
	if (mapped.members) {
		quoteData.members = mapped.members;
	}

	mapped.quoteData = quoteData;
	mapped.boundPolicyId = mapped.boundPolicyId ?? row.bound_policy_id ?? extraData.boundPolicyId ?? null;
	mapped.clientName = mapped.clientName ?? row.client_name ?? quoteData.policy?.insured_name ?? null;
	mapped.clientPhone = mapped.clientPhone ?? row.client_phone ?? quoteData.policy?.insured_phone ?? null;
	mapped.clientEmail = mapped.clientEmail ?? row.client_email ?? quoteData.policy?.insured_email ?? null;
	mapped.winningCarrier = mapped.winningCarrier ?? row.winning_carrier ?? null;
	mapped.currentStep = mapped.currentStep ?? row.current_step ?? extraData.currentStep ?? 0;
	mapped.currentStepKey = mapped.currentStepKey ?? row.current_step_key ?? extraData.currentStepKey ?? null;
	mapped.restoredAt = extraData.restoredAt ?? null;

	return mapped;
}

function hydratePolicyRecord(row: Record<string, any>) {
	if (!row || typeof row !== "object") {
		console.warn("[hydratePolicyRecord] Invalid row:", row);
		return null;
	}

	row = mapDbRow(row, 'policy');
	const isObjectRecord = (value: unknown): value is Record<string, any> =>
		value !== null && typeof value === "object" && !Array.isArray(value);

	let extraData: Record<string, any> = {};
	try {
		const parsed = safeParseJson(row.data);
		extraData = isObjectRecord(parsed) ? parsed : {};
	} catch {
		console.warn("[hydratePolicyRecord] Failed to parse policy data JSON", row.data);
		extraData = {};
	}

	const quoteData = isObjectRecord(extraData.quoteData) ? extraData.quoteData : {};
	const policyData = isObjectRecord(extraData.policyData) ? extraData.policyData : {};
	const business = isObjectRecord(extraData.business) ? extraData.business : {};
	const setup = isObjectRecord(extraData.setup) ? extraData.setup : {};
	const nestedTransactions = Array.isArray(extraData.transactions)
		? extraData.transactions
		: Array.isArray(policyData.transactions)
			? policyData.transactions
			: [];

	const mergedPolicyFromNested = {
		...policyData,
		...(isObjectRecord(quoteData.policy) ? quoteData.policy : {}),
	};

	const mergedQuoteData = {
		...quoteData,
		setup: quoteData.setup ?? extraData.setup ?? null,
		policy: quoteData.policy ?? extraData.policyData ?? null,
		drivers: quoteData.drivers ?? extraData.drivers ?? null,
		vehicles: quoteData.vehicles ?? extraData.vehicles ?? null,
		incidents: quoteData.incidents ?? extraData.incidents ?? null,
		coverage: quoteData.coverage ?? extraData.coverage ?? null,
		business: quoteData.business ?? extraData.business ?? null,
		assets: quoteData.assets ?? extraData.assets ?? null,
		liability: quoteData.liability ?? extraData.liability ?? null,
	};

	const hydrated = {
		id: row.id,
		agentId: row.agentId,
		agencyId: row.agencyId,
		clientId: row.clientId,
		policyNumber: row.policyNumber,
		policyNo: row.policyNo ?? row.policyNumber ?? mergedPolicyFromNested.policyNo ?? null,
		carrier: row.carrier ?? mergedPolicyFromNested.carrier ?? setup.carrier ?? null,
		insurer: row.insurer ?? mergedPolicyFromNested.insurer ?? business.priorInsurer ?? null,
		insurerName: row.insurerName,
		policyType: (() => {
			const raw = row.policyType;
			const specific =
				setup.policyType ||
				extraData.setup?.policyType ||
				extraData.policyType ||
				mergedPolicyFromNested.policyType ||
				quoteData.setup?.policyType;
			if ((!raw || ["business", "commercial", "commercial lines", "commerciallines"].includes(String(raw).toLowerCase().trim())) && specific && !["business", "commercial", "commercial lines", "commerciallines"].includes(String(specific).toLowerCase().trim())) {
				return specific;
			}
			return raw ?? specific ?? null;
		})(),
		planName: row.planName,
		clientName: row.clientName ?? row.client_name ?? null,
		clientPhone: row.clientPhone ?? row.client_phone ?? null,
		clientEmail: row.clientEmail ?? row.client_email ?? null,
		clientIc: row.clientIc ?? row.client_ic ?? null,
		clientType: row.clientType ?? row.client_type ?? null,
		clientPhoto: row.clientPhoto ?? row.client_photo ?? null,
		premium: preferredNumber(
			row.premium,
			row.premiumAmount,
			mergedPolicyFromNested.premium,
			mergedPolicyFromNested.premiumAmount,
			extraData.annualPremium
		) ?? null,
		premiumAmount: preferredNumber(
			row.premiumAmount,
			mergedPolicyFromNested.premiumAmount,
			mergedPolicyFromNested.premium,
			extraData.annualPremium
		) ?? null,
		sumInsured: row.sumInsured,
		effectiveDate:
			row.effectiveDate ??
			mergedPolicyFromNested.effectiveDate ??
			business.effectiveDate ??
			null,
		expiryDate:
			row.expiryDate ??
			mergedPolicyFromNested.expiryDate ??
			business.expiryDate ??
			null,
		startDate: row.startDate,
		status: (() => {
			const status = asText(row.status);
			const expStr = asText(row.expiryDate) || extraData.expiryDate || policyData.expiryDate;
			const isPastExpiry = expStr && !isNaN(new Date(expStr).getTime()) && new Date(expStr).getTime() < Date.now();
			if (!status) return isPastExpiry ? "Lapsed" : "Active";
			const stLower = status.toLowerCase();
			if (["submitted", "active", "in force", "in-force", "posted"].includes(stLower) && isPastExpiry) {
				return "Lapsed";
			}
			return stLower === "submitted" ? "Active" : status;
		})(),
		annualPremium: extraData.annualPremium ?? null,
		commissionRate: preferredNumber(extraData.commissionRate, row.commissionRate) ?? null,
		commissionAmount: preferredNumber(extraData.commissionAmount, row.commissionAmt) ?? null,
		commissionReceived: extraData.commissionReceived ?? null,
		commissionReceivedOn: extraData.commissionReceivedOn ?? null,
		notes: extraData.notes ?? null,
		source: extraData.source ?? null,
		carrierPolicyNo: row.carrierPolicyNo ?? row.carrier_policy_no ?? extraData.carrierPolicyNo ?? extraData.legacyPolicyNumber ?? row.sourceRecordId ?? null,
		legacyPolicyNumber: extraData.legacyPolicyNumber ?? extraData.originalPolicyNumber ?? row.sourceRecordId ?? null,
		sourceRecordId: row.sourceRecordId ?? extraData.sourceRecordId ?? null,
		sourceSystem: row.sourceSystem ?? extraData.sourceSystem ?? null,
		importSessionId: row.importSessionId ?? extraData.importSessionId ?? null,
		quoteRef: row.quoteRef ?? row.quote_ref ?? extraData.quoteRef ?? extraData.refNum ?? extraData.quote_ref ?? setup.refNum ?? setup.quoteRef ?? quoteData.quoteRef ?? quoteData.setup?.refNum ?? null,
		coverNoteNo: row.coverNoteNo ?? row.cover_note_no ?? extraData.coverNoteNo ?? extraData.policyData?.coverNoteNo ?? setup.coverNoteNo ?? null,
		policyHandler: row.policyHandler ?? row.policy_handler ?? extraData.policyHandler ?? extraData.policyData?.policyHandler ?? setup.policyHandler ?? null,
		endorsementNo: row.endorsementNo ?? row.endorsement_no ?? extraData.endorsementNo ?? extraData.policyData?.endorsementNo ?? null,
		data: extraData,
		
		// Nested policy data from JSON
		setup: extraData.setup ?? null,
		quoteData: Object.keys(mergedQuoteData).length > 0 ? mergedQuoteData : null,
		policyData: Object.keys(mergedPolicyFromNested).length > 0 ? mergedPolicyFromNested : (extraData.policyData ?? null),
		customFields: extraData.customFields ?? null,
		transactions: nestedTransactions.length > 0 ? nestedTransactions : null,
		ncdPercent: row.ncdPercent ?? extraData.ncdPercent ?? extraData.policyData?.ncdPercent ?? null,
		ncdAmount: row.ncdAmount ?? extraData.ncdAmount ?? extraData.policyData?.ncdAmount ?? null,
		grossPremium: preferredNumber(row.grossPremium, extraData.grossPremium, row.premium) ?? null,
		netPremium: preferredNumber(row.netPremium, extraData.netPremium, row.premium) ?? null,
		commissionAmt: preferredNumber(row.commissionAmt, extraData.commissionAmount) ?? null,
		taxAmount: preferredNumber(row.taxAmount, extraData.taxAmount) ?? null,
		totalDue: preferredNumber(row.totalDue, extraData.totalDue) ?? null,
		workshopType: row.workshopType ?? extraData.workshopType ?? null,
		geoLimit: row.geoLimit ?? extraData.geoLimit ?? null,
		occupiedAs: row.occupiedAs ?? extraData.occupiedAs ?? null,
		interestInsured: row.interestInsured ?? extraData.interestInsured ?? null,
		territorialLimit: row.territorialLimit ?? extraData.territorialLimit ?? null,
		motorAdditionalNote: row.motorAdditionalNote ?? extraData.motorAdditionalNote ?? null,
		drivers: (typeof row.drivers === "string" ? safeParseJson(row.drivers) : row.drivers) ?? extraData.drivers ?? null,
		vehicles: (typeof row.vehicles === "string" ? safeParseJson(row.vehicles) : row.vehicles) ?? extraData.vehicles ?? extraData.drivers?.vehicles ?? null,
		incidents: (typeof row.incidents === "string" ? safeParseJson(row.incidents) : row.incidents) ?? extraData.incidents ?? null,
		coverage: (typeof row.coverage === "string" ? safeParseJson(row.coverage) : row.coverage) ?? extraData.coverage ?? null,
		wcOccupations: (typeof row.wcOccupations === "string" ? safeParseJson(row.wcOccupations) : row.wcOccupations) ?? extraData.wcOccupations ?? null,
		bondCoverage: (typeof row.bondCoverage === "string" ? safeParseJson(row.bondCoverage) : row.bondCoverage) ?? extraData.bondCoverage ?? null,
		additionalCoverages: (typeof row.additionalCoverages === "string" ? safeParseJson(row.additionalCoverages) : row.additionalCoverages) ?? extraData.additionalCoverages ?? null,
		planType: row.planType ?? extraData.planType ?? null,
		annualLimit: row.annualLimit ?? extraData.annualLimit ?? null,
		deathBenefit: row.deathBenefit ?? extraData.deathBenefit ?? null,
		tripType: row.tripType ?? extraData.tripType ?? null,
		destination: row.destination ?? extraData.destination ?? null,
		departureDate: row.departureDate ?? extraData.departureDate ?? null,
		returnDate: row.returnDate ?? extraData.returnDate ?? null,
		policyTerm: row.policyTerm ?? extraData.policyTerm ?? null,
		sumAssured: row.sumAssured ?? extraData.sumAssured ?? null,
		members: (typeof row.members === "string" ? safeParseJson(row.members) : row.members) ?? extraData.members ?? extraData.quoteData?.members ?? null,
		propertyType: row.propertyType ?? extraData.propertyType ?? null,
		roofType: row.roofType ?? extraData.roofType ?? null,
		floors: row.floors ?? extraData.floors ?? null,
		yearBuilt: row.yearBuilt ?? extraData.yearBuilt ?? null,
		riskAddress: row.riskAddress ?? extraData.riskAddress ?? null,
		dwellingCoverage: (typeof row.dwellingCoverage === "string" ? safeParseJson(row.dwellingCoverage) : row.dwellingCoverage) ?? extraData.dwellingCoverage ?? null,
		buildingSumInsured: row.buildingSumInsured ?? extraData.buildingSumInsured ?? null,
		contentsSumInsured: row.contentsSumInsured ?? extraData.contentsSumInsured ?? null,
		constructionClass: row.constructionClass ?? extraData.constructionClass ?? null,
		mortgageeBank: row.mortgageeBank ?? extraData.mortgageeBank ?? null,
		riskCity: row.riskCity ?? extraData.riskCity ?? null,
		riskState: row.riskState ?? extraData.riskState ?? null,
		riskPostal: row.riskPostal ?? extraData.riskPostal ?? null,
		isStrata: row.isStrata ?? extraData.isStrata ?? null,
		businessName: row.businessName ?? extraData.businessName ?? null,
		industryType: row.industryType ?? extraData.industryType ?? null,
		annualRevenue: row.annualRevenue ?? extraData.annualRevenue ?? null,
		employeeCount: row.employeeCount ?? extraData.employeeCount ?? null,
		buildings: (typeof row.buildings === "string" ? safeParseJson(row.buildings) : row.buildings) ?? extraData.buildings ?? extraData.assets?.buildings ?? null,
		riskLocation: row.riskLocation ?? extraData.riskLocation ?? null,
		business: extraData.business ?? null,
		assets: extraData.assets ?? null,
		liability: extraData.liability ?? null,
		travellers: (typeof row.travellers === "string" ? safeParseJson(row.travellers) : row.travellers) ?? extraData.travellers ?? extraData.quoteData?.travellers ?? null,
		nominees: (typeof row.nominees === "string" ? safeParseJson(row.nominees) : row.nominees) ?? extraData.nominees ?? extraData.quoteData?.nominees ?? null,
		nominee: extraData.nominee ?? extraData.quoteData?.nominee ?? null,
		paymentPlan: row.paymentPlan ?? row.payment_plan ?? extraData.paymentPlan ?? extraData.payment_plan ?? null,
		paymentFrequency: row.paymentFrequency ?? row.payment_frequency ?? extraData.paymentFrequency ?? extraData.payment_frequency ?? extraData.paymentPlan ?? null,
		paymentTerms: row.paymentTerms ?? row.payment_terms ?? extraData.paymentTerms ?? extraData.payment_terms ?? null,
		inceptionAmount: preferredNumber(row.inceptionAmount, row.inception_amount, extraData.inceptionAmount, extraData.inception_amount, extraData.initialInstallmentAmount) ?? null,
		paymentMethod: extraData.paymentMethod ?? extraData.payment_method ?? null,
		paymentStatus: extraData.paymentStatus ?? extraData.payment_status ?? null,
		paymentDate: extraData.paymentDate ?? extraData.payment_date ?? null,
		paymentReference: extraData.paymentReference ?? extraData.payment_reference ?? null,
		
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
	};

	return hydrated;
}

export async function dbGetPolicies(agentId?: string, opts?: { limit?: number; offset?: number }) {
	const db = await getQueryDb();
	const isDev = Boolean((import.meta as any).env?.DEV);
	const filters = agentId ? [eq(policies.agentId, agentId)] : [];
	let query = db
		.select()
		.from(policies)
		.where(filters.length > 0 ? and(...filters) : undefined)
		.orderBy(desc(policies.createdAt))
		.$dynamic();

	if (opts?.limit !== undefined) query = query.limit(opts.limit);
	if (opts?.offset !== undefined) query = query.offset(opts.offset);

	try {
		const rows = await query;
		const hydrated = rows
			.map((row: Record<string, any>) => hydratePolicyRecord(row))
			.filter((p: any) => p !== null);

		return hydrated;
	} catch (err) {
		console.warn("[dbGetPolicies] Drizzle query failed, falling back to raw select", err);
		try {
			const dbModule = await import("./index");
			const rawDb = dbModule.getRawDb();
			let sql = "SELECT * FROM policies";
			const params: any[] = [];
			if (agentId) {
				sql += " WHERE agent_id = ?";
				params.push(agentId);
			}
			sql += " ORDER BY created_at DESC";
			if (opts?.limit !== undefined) {
				sql += " LIMIT ?";
				params.push(Number(opts.limit));
			}
			if (opts?.offset !== undefined) {
				sql += " OFFSET ?";
				params.push(Number(opts.offset));
			}
			const rawRows = await rawDb.select(sql, params);
			return (rawRows || [])
				.map((row: Record<string, any>) => hydratePolicyRecord(row))
				.filter((p: any) => p !== null);
		} catch (rawErr) {
			console.error("[dbGetPolicies] raw fallback also failed", rawErr);
			return [];
		}
	}
}

export interface GetPoliciesPagedOptions {
	agentId?: string;
	page?: number;
	pageSize?: number;
	search?: string;
	status?: string;
	policyType?: string;
	carrier?: string;
	year?: string;
	sortBy?: string;
	sortDir?: "asc" | "desc";
}

export async function dbGetPoliciesPaged(opts: GetPoliciesPagedOptions = {}): Promise<PagedResult<any>> {
	const rawDb = await getQueryRawDb();
	const page = Math.max(1, Number(opts.page) || 1);
	const pageSize = Math.max(1, Number(opts.pageSize) || 50);
	const offset = (page - 1) * pageSize;

	const whereClauses: string[] = [];
	const params: any[] = [];

	if (opts.agentId) {
		whereClauses.push("(policies.agent_id = ? OR policies.agent_id IS NULL)");
		params.push(opts.agentId);
	}

	if (opts.year && opts.year !== "All") {
		whereClauses.push("strftime('%Y', COALESCE(policies.created_at, policies.effective_date)) = ?");
		params.push(String(opts.year).trim());
	}

	const status = opts.status ? String(opts.status).trim() : "All";
	if (status && status !== "All") {
		const st = status.toLowerCase();
		if (st === "active") {
			whereClauses.push("((policies.status IN ('Active', 'active', 'bound', 'issued', 'in force', 'in-force') OR policies.status IS NULL) AND (policies.expiry_date IS NULL OR policies.expiry_date >= date('now')))");
		} else if (st === "expiring") {
			whereClauses.push("((policies.status IN ('Active', 'active', 'bound', 'issued', 'in force', 'in-force') OR policies.status IS NULL) AND policies.expiry_date IS NOT NULL AND policies.expiry_date BETWEEN date('now') AND date('now', '+30 days'))");
		} else if (st === "lapsed" || st === "expired") {
			whereClauses.push("(policies.status IN ('Lapsed', 'lapsed', 'Expired', 'expired') OR (policies.status IN ('Active', 'active', 'posted', '') AND policies.expiry_date IS NOT NULL AND policies.expiry_date < date('now')))");
		} else {
			whereClauses.push("policies.status = ?");
			params.push(status);
		}
	}

	const pType = opts.policyType ? String(opts.policyType).trim() : "All Types";
	if (pType && pType !== "All Types") {
		whereClauses.push("LOWER(COALESCE(policies.policy_type, '')) LIKE ?");
		params.push(`%${pType.toLowerCase()}%`);
	}

	const carrier = opts.carrier ? String(opts.carrier).trim() : "All";
	if (carrier && carrier !== "All") {
		whereClauses.push("(LOWER(COALESCE(policies.insurer_name, policies.carrier, '')) LIKE ?)");
		params.push(`%${carrier.toLowerCase()}%`);
	}

	const search = opts.search ? String(opts.search).trim() : "";
	if (search) {
		const cleaned = search.replace(/[^\w\s@-]/gi, '').trim();
		const term = `%${search.toLowerCase()}%`;
		if (cleaned) {
			const tokens = cleaned.match(/[\w@.-]+/g);
			const ftsQuery = tokens && tokens.length > 0 ? tokens.map((p) => `"${p.replace(/"/g, '')}"*`).join(" AND ") : "";
			if (ftsQuery) {
				whereClauses.push(`(
					policies.id IN (
						SELECT id FROM policies_fts WHERE policies_fts MATCH ?
						UNION
						SELECT id FROM policies WHERE policy_number = ? OR carrier_policy_no = ?
					)
					OR LOWER(COALESCE(clients.name, policies.client_name, '')) LIKE ?
					OR LOWER(COALESCE(clients.phone, '')) LIKE ?
				)`);
				params.push(ftsQuery, search, search, term, term);
			} else {
				whereClauses.push(`(
					LOWER(COALESCE(policies.policy_number, policies.policy_no, '')) LIKE ?
					OR LOWER(COALESCE(clients.name, policies.client_name, '')) LIKE ?
					OR LOWER(COALESCE(policies.carrier_policy_no, '')) LIKE ?
					OR LOWER(COALESCE(policies.insurer_name, policies.carrier, '')) LIKE ?
					OR LOWER(COALESCE(clients.phone, '')) LIKE ?
				)`);
				params.push(term, term, term, term, term);
			}
		} else {
			whereClauses.push(`(
				LOWER(COALESCE(policies.policy_number, policies.policy_no, '')) LIKE ?
				OR LOWER(COALESCE(clients.name, policies.client_name, '')) LIKE ?
				OR LOWER(COALESCE(policies.carrier_policy_no, '')) LIKE ?
				OR LOWER(COALESCE(policies.insurer_name, policies.carrier, '')) LIKE ?
				OR LOWER(COALESCE(clients.phone, '')) LIKE ?
			)`);
			params.push(term, term, term, term, term);
		}
	}

	const whereSql = whereClauses.length > 0 ? "WHERE " + whereClauses.join(" AND ") : "";

	// 1. Total Count Query (Omit expensive LEFT JOIN clients unless search criteria explicitly filters client fields)
	const requiresClientJoin = whereSql.includes("clients.");
	const countJoinSql = requiresClientJoin ? "LEFT JOIN clients ON policies.client_id = clients.id" : "";
	const countSql = `
		SELECT COUNT(*) as total 
		FROM policies 
		${countJoinSql}
		${whereSql}
	`;
	const countRes = await rawDb.select(countSql, params);
	const totalCount = Number(countRes?.[0]?.total || countRes?.[0]?.['COUNT(*)'] || countRes?.[0]?.['count(*)'] || Object.values(countRes?.[0] || {})[0]) || 0;

	// 2. Order By
	let orderBySql = "ORDER BY policies.created_at DESC";
	const sortBy = opts.sortBy || "Newest First";
	if (sortBy === "Oldest First") {
		orderBySql = "ORDER BY policies.created_at ASC";
	} else if (sortBy === "Expiry: Soonest First" || sortBy === "Expiry Date Soonest" || sortBy === "Expiry Date" || sortBy === "Expiry: Ascending") {
		orderBySql = "ORDER BY date(COALESCE(policies.expiry_date, '9999-12-31')) ASC";
	} else if (sortBy === "Expiry: Furthest First" || sortBy === "Expiry Date Latest" || sortBy === "Expiry: Descending") {
		orderBySql = "ORDER BY date(COALESCE(policies.expiry_date, '1970-01-01')) DESC";
	} else if (sortBy === "Premium: High to Low" || sortBy === "Premium High-Low" || sortBy === "Premium: Descending" || sortBy === "Premium (High to Low)") {
		orderBySql = "ORDER BY CAST(COALESCE(policies.gross_premium, policies.premium, policies.premium_amount, 0) AS REAL) DESC";
	} else if (sortBy === "Premium: Low to High" || sortBy === "Premium Low-High" || sortBy === "Premium: Ascending" || sortBy === "Premium (Low to High)") {
		orderBySql = "ORDER BY CAST(COALESCE(policies.gross_premium, policies.premium, policies.premium_amount, 0) AS REAL) ASC";
	} else if (sortBy === "Policy No: Ascending" || sortBy === "Policy No A-Z" || sortBy === "Policy No: A to Z" || sortBy === "Policy No: A-Z") {
		orderBySql = "ORDER BY LOWER(COALESCE(policies.policy_number, policies.policy_no, '')) ASC";
	} else if (sortBy === "Policy No: Descending" || sortBy === "Policy No Z-A" || sortBy === "Policy No: Z to A" || sortBy === "Policy No: Z-A") {
		orderBySql = "ORDER BY LOWER(COALESCE(policies.policy_number, policies.policy_no, '')) DESC";
	} else if (sortBy === "Client: Ascending" || sortBy === "Client: A to Z" || sortBy === "Client Name: A-Z") {
		orderBySql = "ORDER BY LOWER(COALESCE(clients.name, policies.client_name, '')) ASC";
	} else if (sortBy === "Client: Descending" || sortBy === "Client: Z to A" || sortBy === "Client Name: Z-A") {
		orderBySql = "ORDER BY LOWER(COALESCE(clients.name, policies.client_name, '')) DESC";
	}

	// 3. Paginated Rows Query (with pre-joined client details for instant 0-lag rendering & PDF schedules)
	const querySql = `
		SELECT policies.*,
			   clients.name AS client_name,
			   clients.phone AS client_phone,
			   clients.email AS client_email,
			   clients.id_number AS client_ic,
			   clients.client_type AS client_type,
			   NULL AS client_photo
		FROM policies
		LEFT JOIN clients ON policies.client_id = clients.id
		${whereSql}
		${orderBySql}
		LIMIT ? OFFSET ?
	`;
	const queryParams = [...params, pageSize, offset];
	const rawRows = (await rawDb.select(querySql, queryParams)) || [];

	const hydrated = rawRows
		.map((row: Record<string, any>) => hydratePolicyRecord(row))
		.filter((p: any) => p !== null);

	const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
	return {
		items: hydrated,
		totalCount,
		page,
		pageSize,
		totalPages,
	};
}

export interface GetRenewalsPagedOptions {
	agentId?: string;
	page?: number;
	pageSize?: number;
	subPage?: string;
	search?: string;
	sortBy?: string;
}

/**
 * High-performance indexed SQLite renewals pagination query.
 * Replaces client-side 10,815 policy loops with instant <5ms database retrieval.
 */
export async function dbGetRenewalsPaged(opts: GetRenewalsPagedOptions = {}): Promise<PagedResult<any>> {
	const rawDb = await getQueryRawDb();
	const page = Math.max(1, Number(opts.page) || 1);
	const pageSize = Math.max(1, Number(opts.pageSize) || 50);
	const offset = (page - 1) * pageSize;

	const whereClauses: string[] = [];
	const params: any[] = [];

	if (opts.agentId) {
		whereClauses.push("(policies.agent_id = ? OR policies.agent_id IS NULL)");
		params.push(opts.agentId);
	}

	// Exclude cancelled/void policies from renewals radar
	whereClauses.push("(policies.status NOT IN ('Cancelled', 'cancelled', 'Void', 'void') OR policies.status IS NULL)");

	const subPage = String(opts.subPage || "").trim();
	if (subPage === "Due This Month") {
		whereClauses.push("date(policies.expiry_date) BETWEEN date('now') AND date('now', 'start of month', '+1 month', '-1 day')");
	} else if (subPage === "Due Next Month") {
		whereClauses.push("date(policies.expiry_date) BETWEEN date('now', 'start of month', '+1 month') AND date('now', 'start of month', '+2 month', '-1 day')");
	} else if (subPage === "Overdue") {
		whereClauses.push("date(policies.expiry_date) < date('now')");
	}

	const search = opts.search ? String(opts.search).trim() : "";
	if (search) {
		const term = `%${search.toLowerCase()}%`;
		whereClauses.push(`(
			LOWER(COALESCE(policies.policy_number, policies.policy_no, '')) LIKE ?
			OR LOWER(COALESCE(clients.name, policies.client_name, '')) LIKE ?
			OR LOWER(COALESCE(clients.phone, '')) LIKE ?
			OR LOWER(COALESCE(clients.email, '')) LIKE ?
			OR LOWER(COALESCE(policies.carrier, policies.insurer, policies.insurer_name, '')) LIKE ?
			OR LOWER(COALESCE(policies.policy_type, '')) LIKE ?
		)`);
		params.push(term, term, term, term, term, term);
	}

	const whereSql = whereClauses.length > 0 ? "WHERE " + whereClauses.join(" AND ") : "";

	const requiresClientJoin = whereSql.includes("clients.");
	const countJoinSql = requiresClientJoin ? "LEFT JOIN clients ON policies.client_id = clients.id" : "";
	const countSql = `
		SELECT COUNT(*) as total,
		       SUM(CAST(COALESCE(policies.premium, policies.premium_amount, 0) AS REAL)) as total_premium
		FROM policies 
		${countJoinSql}
		${whereSql}
	`;
	const countRes = await rawDb.select(countSql, params);
	const totalCount = Number(countRes?.[0]?.total || countRes?.[0]?.['COUNT(*)'] || countRes?.[0]?.['count(*)'] || Object.values(countRes?.[0] || {})[0]) || 0;
	const totalPremium = Number(countRes?.[0]?.total_premium || 0);

	// Instant 1ms SQLite tab counts aggregation across all 4 renewal buckets
	const summarySql = `
		SELECT 
			COUNT(*) AS totalAll,
			SUM(CASE WHEN date(policies.expiry_date) BETWEEN date('now') AND date('now', 'start of month', '+1 month', '-1 day') THEN 1 ELSE 0 END) AS dueThisMonth,
			SUM(CASE WHEN date(policies.expiry_date) BETWEEN date('now', 'start of month', '+1 month') AND date('now', 'start of month', '+2 month', '-1 day') THEN 1 ELSE 0 END) AS dueNextMonth,
			SUM(CASE WHEN date(policies.expiry_date) < date('now') THEN 1 ELSE 0 END) AS overdue
		FROM policies
		WHERE (policies.status NOT IN ('Cancelled', 'cancelled', 'Void', 'void') OR policies.status IS NULL)
		${opts.agentId ? "AND (policies.agent_id = ? OR policies.agent_id IS NULL)" : ""}
	`;
	const summaryParams = opts.agentId ? [opts.agentId] : [];
	const summaryRes = await rawDb.select(summarySql, summaryParams);
	const summaryRow = summaryRes?.[0] || {};
	const tabCounts = {
		All: Number(summaryRow.totalAll || 0),
		"Due This Month": Number(summaryRow.dueThisMonth || 0),
		"Due Next Month": Number(summaryRow.dueNextMonth || 0),
		"Overdue": Number(summaryRow.overdue || 0),
	};

	let orderBySql = "ORDER BY date(COALESCE(policies.expiry_date, '9999-12-31')) ASC";
	const sortBy = opts.sortBy || "Expiry Date Soonest";
	if (sortBy === "Expiry Date Latest" || sortBy === "Expiry: Furthest First" || sortBy === "Expiry: Descending") {
		orderBySql = "ORDER BY date(COALESCE(policies.expiry_date, '1970-01-01')) DESC";
	} else if (sortBy === "Expiry Date Soonest" || sortBy === "Expiry: Soonest First" || sortBy === "Expiry Date" || sortBy === "Expiry: Ascending") {
		orderBySql = "ORDER BY date(COALESCE(policies.expiry_date, '9999-12-31')) ASC";
	} else if (sortBy === "Premium High-Low" || sortBy === "Premium: High to Low" || sortBy === "Premium (High to Low)" || sortBy === "Premium: Descending") {
		orderBySql = "ORDER BY CAST(COALESCE(policies.gross_premium, policies.premium, policies.premium_amount, 0) AS REAL) DESC";
	} else if (sortBy === "Premium Low-High" || sortBy === "Premium: Low to High" || sortBy === "Premium (Low to High)" || sortBy === "Premium: Ascending") {
		orderBySql = "ORDER BY CAST(COALESCE(policies.gross_premium, policies.premium, policies.premium_amount, 0) AS REAL) ASC";
	} else if (sortBy === "Client Name A-Z" || sortBy === "Client: Ascending") {
		orderBySql = "ORDER BY LOWER(COALESCE(clients.name, policies.client_name, '')) ASC";
	} else if (sortBy === "Policy No A-Z" || sortBy === "Policy No: Ascending") {
		orderBySql = "ORDER BY LOWER(COALESCE(policies.policy_number, policies.policy_no, '')) ASC";
	}

	const querySql = `
		SELECT policies.*,
			   clients.name AS client_name,
			   clients.phone AS client_phone,
			   clients.email AS client_email,
			   NULL AS client_photo,
			   clients.client_type AS client_type
		FROM policies
		LEFT JOIN clients ON policies.client_id = clients.id
		${whereSql}
		${orderBySql}
		LIMIT ? OFFSET ?
	`;
	const queryParams = [...params, pageSize, offset];
	const rawRows = (await rawDb.select(querySql, queryParams)) || [];

	const hydrated = rawRows
		.map((row: Record<string, any>) => hydratePolicyRecord(row))
		.filter((p: any) => p !== null);

	const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
	return {
		items: hydrated,
		totalCount,
		totalPremium,
		tabCounts,
		page,
		pageSize,
		totalPages,
	};
}

/**
 * Instant SQL aggregation for Executive Underwriter Placement Mix (Top 5 Underwriters).
 * Runs in under 2ms in SQLite instead of blocking the JavaScript main thread.
 */
export async function dbGetCarrierPlacementMix(agentId?: string): Promise<Array<{
	name: string;
	count: number;
	totalPremium: number;
	pct: number;
	colorClass: string;
	textClass: string;
}>> {
	const rawDb = await getQueryRawDb();
	const params: any[] = [];
	let whereSql = "WHERE (status NOT IN ('Cancelled', 'cancelled', 'Void', 'void') OR status IS NULL)";
	if (agentId) {
		whereSql += " AND (agent_id = ? OR agent_id IS NULL)";
		params.push(agentId);
	}

	const sql = `
		SELECT 
			COALESCE(NULLIF(TRIM(insurer), ''), NULLIF(TRIM(carrier), ''), NULLIF(TRIM(insurer_name), ''), 'Unassigned') as name,
			COUNT(*) as count,
			ROUND(SUM(COALESCE(premium, premium_amount, 0)), 2) as totalPremium
		FROM policies
		${whereSql}
		GROUP BY name
		ORDER BY totalPremium DESC, count DESC
		LIMIT 5
	`;

	const totalSql = `
		SELECT 
			COUNT(*) as totalCount,
			ROUND(SUM(COALESCE(premium, premium_amount, 0)), 2) as totalBookPremium
		FROM policies
		${whereSql}
	`;

	try {
		const [rows, totalRes] = await Promise.all([
			rawDb.select(sql, params),
			rawDb.select(totalSql, params),
		]);

		const totalBookPremium = Number(totalRes?.[0]?.totalBookPremium || 0);
		const totalPoliciesCount = Number(totalRes?.[0]?.totalCount || 0);

		const palette = [
			{ bar: "bg-primary", text: "text-primary" },
			{ bar: "bg-indigo-500", text: "text-indigo-400" },
			{ bar: "bg-emerald-500", text: "text-emerald-400" },
			{ bar: "bg-amber-500", text: "text-amber-400" },
			{ bar: "bg-cyan-500", text: "text-cyan-400" },
		];

		return (rows || []).map((item: any, idx: number) => {
			const prem = Number(item.totalPremium) || 0;
			const cnt = Number(item.count) || 0;
			const pct = totalBookPremium > 0
				? Math.round((prem / totalBookPremium) * 100)
				: totalPoliciesCount > 0
				? Math.round((cnt / totalPoliciesCount) * 100)
				: 0;

			const color = palette[idx % palette.length];
			return {
				name: String(item.name || "Unassigned"),
				count: cnt,
				totalPremium: prem,
				pct,
				colorClass: color.bar,
				textClass: color.text,
			};
		});
	} catch (err) {
		console.warn("[dbGetCarrierPlacementMix] error:", err);
		return [];
	}
}

/**
 * Instant SQL aggregation for Executive Priority Radar (urgent 14D expirations, overdue policies, claims).
 * Runs in under 2ms in SQLite instead of blocking the JavaScript main thread.
 */
export async function dbGetPriorityRadarKPIs(agentId?: string): Promise<{
	expiring14Count: number;
	expiring14Volume: number;
	overdueCount: number;
	overdueVolume: number;
	openClaimsCount: number;
	openClaimsExposure: number;
	followupsCount: number;
}> {
	const rawDb = await getQueryRawDb();
	const policyParams: any[] = [];
	let policyWhere = "";
	if (agentId) {
		policyWhere = " AND (agent_id = ? OR agent_id IS NULL)";
		policyParams.push(agentId);
	}

	const policyRadarSql = `
		SELECT
			SUM(CASE WHEN date(expiry_date) BETWEEN date('now') AND date('now', '+14 days') AND (status IN ('Active', 'active', 'bound', 'issued', 'in force', 'in-force') OR status IS NULL) THEN 1 ELSE 0 END) as expiring14Count,
			ROUND(SUM(CASE WHEN date(expiry_date) BETWEEN date('now') AND date('now', '+14 days') AND (status IN ('Active', 'active', 'bound', 'issued', 'in force', 'in-force') OR status IS NULL) THEN COALESCE(premium, premium_amount, 0) ELSE 0 END), 2) as expiring14Volume,
			SUM(CASE WHEN date(expiry_date) < date('now') AND (status IN ('Active', 'active', 'posted', 'Lapsed', 'lapsed', '') OR status IS NULL) THEN 1 ELSE 0 END) as overdueCount,
			ROUND(SUM(CASE WHEN date(expiry_date) < date('now') AND (status IN ('Active', 'active', 'posted', 'Lapsed', 'lapsed', '') OR status IS NULL) THEN COALESCE(premium, premium_amount, 0) ELSE 0 END), 2) as overdueVolume
		FROM policies
		WHERE 1=1 ${policyWhere}
	`;

	const claimsSql = `
		SELECT 
			COUNT(*) as openClaimsCount,
			ROUND(SUM(COALESCE(claim_amount, settled_amount, 0)), 2) as openClaimsExposure
		FROM claims
		WHERE LOWER(COALESCE(status, '')) NOT IN ('approved', 'settled', 'closed', 'rejected', 'cancelled')
	`;

	const followupsSql = `
		SELECT COUNT(*) as followupsCount
		FROM followups
		WHERE LOWER(COALESCE(status, '')) NOT IN ('completed', 'done', 'cancelled')
	`;

	try {
		const [pRes, cRes, fRes] = await Promise.all([
			rawDb.select(policyRadarSql, policyParams).catch(() => [{}]),
			rawDb.select(claimsSql, []).catch(() => [{}]),
			rawDb.select(followupsSql, []).catch(() => [{}]),
		]);

		const p = pRes?.[0] || {};
		const c = cRes?.[0] || {};
		const f = fRes?.[0] || {};

		return {
			expiring14Count: Number(p.expiring14Count) || 0,
			expiring14Volume: Number(p.expiring14Volume) || 0,
			overdueCount: Number(p.overdueCount) || 0,
			overdueVolume: Number(p.overdueVolume) || 0,
			openClaimsCount: Number(c.openClaimsCount) || 0,
			openClaimsExposure: Number(c.openClaimsExposure) || 0,
			followupsCount: Number(f.followupsCount) || 0,
		};
	} catch (err) {
		console.warn("[dbGetPriorityRadarKPIs] error:", err);
		return {
			expiring14Count: 0,
			expiring14Volume: 0,
			overdueCount: 0,
			overdueVolume: 0,
			openClaimsCount: 0,
			openClaimsExposure: 0,
			followupsCount: 0,
		};
	}
}

/**
 * Instant SQL retrieval of recent 5 clients and recent 5 urgent expirations for Dashboard.
 */
export async function dbGetRecentDashboardRadar(agentId?: string): Promise<{
	recentClients: Array<any>;
	expiringRenewals: Array<any>;
}> {
	const rawDb = await getQueryRawDb();
	const clientParams: any[] = [];
	let clientWhere = "";
	if (agentId) {
		clientWhere = " WHERE (agent_id = ? OR agent_id IS NULL)";
		clientParams.push(agentId);
	}
	const clientsSql = `SELECT * FROM clients ${clientWhere} ORDER BY created_at DESC LIMIT 5`;

	const policyParams: any[] = [];
	let policyWhere = "";
	if (agentId) {
		policyWhere = " AND (policies.agent_id = ? OR policies.agent_id IS NULL)";
		policyParams.push(agentId);
	}

	const renewalsSql = `
		SELECT policies.*,
			   clients.name AS client_name,
			   clients.phone AS client_phone,
			   clients.email AS client_email,
			   NULL AS client_photo
		FROM policies
		LEFT JOIN clients ON policies.client_id = clients.id
		WHERE (
			(date(policies.expiry_date) BETWEEN date('now') AND date('now', '+60 days') AND (policies.status IN ('Active', 'active', 'bound', 'issued') OR policies.status IS NULL))
			OR (date(policies.expiry_date) < date('now') AND policies.status NOT IN ('Lapsed', 'lapsed', 'Cancelled', 'cancelled'))
		)
		${policyWhere}
		ORDER BY date(policies.expiry_date) ASC
		LIMIT 5
	`;

	try {
		const [clientRows, policyRows] = await Promise.all([
			rawDb.select(clientsSql, clientParams).catch(() => []),
			rawDb.select(renewalsSql, policyParams).catch(() => []),
		]);

		const recentClients = (clientRows || []).map((r: any) => mapDbRow(r, 'client'));
		const expiringRenewals = (policyRows || []).map((r: any) => hydratePolicyRecord(r)).filter(Boolean);

		return {
			recentClients,
			expiringRenewals,
		};
	} catch (err) {
		console.warn("[dbGetRecentDashboardRadar] error:", err);
		return { recentClients: [], expiringRenewals: [] };
	}
}

/**
 * Instant lightweight retrieval of policies for Dashboard PremiumBookChart.
 * Selects only date, premium, and commission fields, omitting heavy JSON data blobs.
 */
export async function dbGetChartPolicies(agentId?: string): Promise<Array<any>> {
	const rawDb = await getQueryRawDb();
	const params: any[] = [];
	let whereSql = "WHERE (status NOT IN ('Cancelled', 'cancelled', 'Void', 'void') OR status IS NULL)";
	if (agentId) {
		whereSql += " AND (agent_id = ? OR agent_id IS NULL)";
		params.push(agentId);
	}
	const sql = `
		SELECT id, created_at, effective_date, start_date, expiry_date, 
		       COALESCE(premium, premium_amount, 0) as premium, 
		       COALESCE(commission_rate, 15) as commission_rate,
		       status
		FROM policies
		${whereSql}
		ORDER BY created_at DESC
		LIMIT 2000
	`;
	try {
		const rows = await rawDb.select(sql, params);
		return (rows || []).map((r: any) => ({
			id: r.id,
			createdAt: r.created_at,
			effectiveDate: r.effective_date,
			startDate: r.start_date,
			expiryDate: r.expiry_date,
			premium: Number(r.premium) || 0,
			commissionRate: Number(r.commission_rate) || 15,
			status: r.status,
		}));
	} catch (err) {
		console.warn("[dbGetChartPolicies] error:", err);
		return [];
	}
}

async function sanitizeForeignKeyClientId(db: any, clientId: string | null | undefined, clientName?: string | null): Promise<string | null> {
	if (!clientId && !clientName) return null;
	try {
		if (clientId) {
			const rows = await db.select({ id: clients.id }).from(clients).where(eq(clients.id, clientId)).limit(1);
			if (rows && rows.length > 0) return rows[0].id;
		}
		if (clientName) {
			const rows = await db.select({ id: clients.id }).from(clients).where(eq(clients.name, clientName)).limit(1);
			if (rows && rows.length > 0) return rows[0].id;
		}
	} catch (err) {
		console.warn("[sanitizeForeignKeyClientId] verification error:", err);
	}
	return null;
}

async function sanitizeForeignKeyPolicyId(db: any, policyId: string | null | undefined): Promise<string | null> {
	if (!policyId) return null;
	try {
		const rows = await db.select({ id: policies.id }).from(policies).where(eq(policies.id, policyId)).limit(1);
		if (rows && rows.length > 0) return rows[0].id;
	} catch (err) {
		console.warn("[sanitizeForeignKeyPolicyId] verification error:", err);
	}
	return null;
}

async function syncPolicyChildren(db: any, policyId: string | null, quoteId: string | null, data: any) {
	const cleanPolicyId = (policyId && String(policyId).trim()) ? String(policyId).trim() : null;
	const cleanQuoteId = (quoteId && String(quoteId).trim()) ? String(quoteId).trim() : null;
	if (!cleanPolicyId && !cleanQuoteId) return;

	try {
		let validPolicyId: string | null = cleanPolicyId;
		let validQuoteId: string | null = cleanQuoteId;
		if (cleanPolicyId) {
			const pRow = await db.select({ id: policies.id }).from(policies).where(eq(policies.id, cleanPolicyId)).limit(1);
			if (!pRow || pRow.length === 0) validPolicyId = null;
		}
		if (cleanQuoteId) {
			const qRow = await db.select({ id: quoteDrafts.id }).from(quoteDrafts).where(eq(quoteDrafts.id, cleanQuoteId)).limit(1);
			if (!qRow || qRow.length === 0) validQuoteId = null;
		}

		const quoteData = (data.quoteData && typeof data.quoteData === "object") ? data.quoteData : {};
		const extraData = typeof data.data === "string" ? (safeParseJson(data.data) || {}) : (data.data && typeof data.data === "object" ? data.data : {});
		const combined = { ...extraData, ...quoteData, ...data };

		// 1. Drivers
		let driversList = combined.drivers;
		if (driversList && typeof driversList === "object" && !Array.isArray(driversList) && Array.isArray(driversList.drivers)) {
			driversList = driversList.drivers;
		} else if (typeof driversList === "string") {
			const parsed = safeParseJson(driversList);
			if (Array.isArray(parsed)) driversList = parsed;
			else if (parsed && typeof parsed === "object" && Array.isArray(parsed.drivers)) driversList = parsed.drivers;
		}

		if (Array.isArray(driversList) && driversList.length > 0) {
			if (validPolicyId) await db.delete(policyDrivers).where(eq(policyDrivers.policyId, validPolicyId));
			if (validQuoteId) await db.delete(policyDrivers).where(eq(policyDrivers.quoteId, validQuoteId));
			for (const d of driversList) {
				if (!d || typeof d !== "object") continue;
				await db.insert(policyDrivers).values({
					id: newId(),
					policyId: validPolicyId,
					quoteId: validQuoteId,
					fullName: asText(d.fullName || d.name || d.full_name || [d.firstName, d.lastName].filter(Boolean).join(" ")) || null,
					icNumber: asText(d.icNumber || d.icNo || d.ic_number || d.nric || d.driverIcNo) || null,
					licenseNumber: asText(d.licenseNumber || d.license_number || d.licenseNo || d.licenseNum) || null,
					dob: asText(d.dob || d.birthDate) || null,
					drivingExperience: asText(d.drivingExperience || d.experience || d.driving_experience || d.yearsLicensed) || null,
					gender: asText(d.gender) || null,
					occupation: asText(d.occupation) || null,
					relationship: asText(d.relationship) || null,
				});
			}
		} else if (validPolicyId && (validQuoteId || data.quoteDraftId || data.quoteId)) {
			const rawSrcQuoteId = validQuoteId || data.quoteDraftId || data.quoteId;
			const srcQuoteId = (rawSrcQuoteId && String(rawSrcQuoteId).trim()) ? String(rawSrcQuoteId).trim() : null;
			if (srcQuoteId) {
				const existing = await db.select().from(policyDrivers).where(eq(policyDrivers.quoteId, srcQuoteId));
				if (existing.length > 0) {
					await db.delete(policyDrivers).where(eq(policyDrivers.policyId, validPolicyId));
					for (const ed of existing) {
						await db.insert(policyDrivers).values({ ...ed, id: newId(), policyId: validPolicyId, quoteId: null });
					}
				}
			}
		}

		// 2. Vehicles
		let vehiclesList = combined.vehicles;
		if (!vehiclesList && combined.drivers && typeof combined.drivers === "object" && Array.isArray(combined.drivers.vehicles)) {
			vehiclesList = combined.drivers.vehicles;
		}
		if (!vehiclesList && combined.assets && Array.isArray(combined.assets.vehicles)) {
			vehiclesList = combined.assets.vehicles;
		}
		if (!vehiclesList && (combined.vehicle || data.vehicle)) {
			vehiclesList = [combined.vehicle || data.vehicle];
		}
		if (typeof vehiclesList === "string") {
			vehiclesList = safeParseJson(vehiclesList);
		}

		if (Array.isArray(vehiclesList) && vehiclesList.length > 0) {
			if (validPolicyId) await db.delete(policyVehicles).where(eq(policyVehicles.policyId, validPolicyId));
			if (validQuoteId) await db.delete(policyVehicles).where(eq(policyVehicles.quoteId, validQuoteId));
			for (const v of vehiclesList) {
				if (!v || typeof v !== "object") continue;
				await db.insert(policyVehicles).values({
					id: newId(),
					policyId: validPolicyId,
					quoteId: validQuoteId,
					plateNo: asText(v.plateNo || v.plateNumber || v.plate_no || v.vehRegNo || v.registrationNumber || v.vehicleRegNo) || null,
					makeModel: asText(v.makeModel || v.make_model || [v.make, v.model].filter(Boolean).join(" ")) || null,
					year: asText(v.year || v.manufacturingYear) || null,
					cc: asText(v.cc || v.engineCapacity || v.cubicCapacity) || null,
					seatingCapacity: asText(v.seatingCapacity || v.seats || v.seating_capacity) || null,
					engineNo: asText(v.engineNo || v.engine_no || v.engineNumber) || null,
					chassisNo: asText(v.chassisNo || v.chassis_no || v.chassisNumber || v.vin) || null,
					sumInsured: asNumber(v.sumInsured || v.sum_insured || v.marketValue) ?? 0,
				});
			}
		} else if (validPolicyId && (validQuoteId || data.quoteDraftId || data.quoteId)) {
			const rawSrcQuoteId = validQuoteId || data.quoteDraftId || data.quoteId;
			const srcQuoteId = (rawSrcQuoteId && String(rawSrcQuoteId).trim()) ? String(rawSrcQuoteId).trim() : null;
			if (srcQuoteId) {
				const existing = await db.select().from(policyVehicles).where(eq(policyVehicles.quoteId, srcQuoteId));
				if (existing.length > 0) {
					await db.delete(policyVehicles).where(eq(policyVehicles.policyId, validPolicyId));
					for (const ev of existing) {
						await db.insert(policyVehicles).values({ ...ev, id: newId(), policyId: validPolicyId, quoteId: null });
					}
				}
			}
		}

		// 3. Buildings
		let buildingsList = combined.buildings ?? combined.assets?.buildings;
		if (typeof buildingsList === "string") {
			buildingsList = safeParseJson(buildingsList);
		}

		if (Array.isArray(buildingsList) && buildingsList.length > 0) {
			if (validPolicyId) await db.delete(policyBuildings).where(eq(policyBuildings.policyId, validPolicyId));
			if (validQuoteId) await db.delete(policyBuildings).where(eq(policyBuildings.quoteId, validQuoteId));
			for (const b of buildingsList) {
				if (!b || typeof b !== "object") continue;
				await db.insert(policyBuildings).values({
					id: newId(),
					policyId: validPolicyId,
					quoteId: validQuoteId,
					propertyType: asText(b.propertyType || b.type || b.property_type) || null,
					address: asText(b.address || b.riskAddress || b.location) || null,
					constructionType: asText(b.constructionType || b.construction || b.construction_type) || null,
					yearBuilt: asText(b.yearBuilt || b.year_built) || null,
					floors: asText(b.floors || b.noOfFloors) || null,
					sumInsured: asNumber(b.sumInsured || b.sum_insured) ?? 0,
				});
			}
		} else if (validPolicyId && (validQuoteId || data.quoteDraftId || data.quoteId)) {
			const rawSrcQuoteId = validQuoteId || data.quoteDraftId || data.quoteId;
			const srcQuoteId = (rawSrcQuoteId && String(rawSrcQuoteId).trim()) ? String(rawSrcQuoteId).trim() : null;
			if (srcQuoteId) {
				const existing = await db.select().from(policyBuildings).where(eq(policyBuildings.quoteId, srcQuoteId));
				if (existing.length > 0) {
					await db.delete(policyBuildings).where(eq(policyBuildings.policyId, validPolicyId));
					for (const eb of existing) {
						await db.insert(policyBuildings).values({ ...eb, id: newId(), policyId: validPolicyId, quoteId: null });
					}
				}
			}
		}

		// 4. Members
		let membersList = combined.members ?? combined.medical?.members;
		if (typeof membersList === "string") {
			membersList = safeParseJson(membersList);
		}

		if (Array.isArray(membersList) && membersList.length > 0) {
			if (validPolicyId) await db.delete(policyMembers).where(eq(policyMembers.policyId, validPolicyId));
			if (validQuoteId) await db.delete(policyMembers).where(eq(policyMembers.quoteId, validQuoteId));
			for (const m of membersList) {
				if (!m || typeof m !== "object") continue;
				await db.insert(policyMembers).values({
					id: newId(),
					policyId: validPolicyId,
					quoteId: validQuoteId,
					name: asText(m.name || m.fullName || m.memberName) || null,
					dob: asText(m.dob || m.birthDate) || null,
					relationship: asText(m.relationship || m.rel) || null,
					icNumber: asText(m.icNumber || m.ic_number || m.nric) || null,
				});
			}
		} else if (validPolicyId && (validQuoteId || data.quoteDraftId || data.quoteId)) {
			const rawSrcQuoteId = validQuoteId || data.quoteDraftId || data.quoteId;
			const srcQuoteId = (rawSrcQuoteId && String(rawSrcQuoteId).trim()) ? String(rawSrcQuoteId).trim() : null;
			if (srcQuoteId) {
				const existing = await db.select().from(policyMembers).where(eq(policyMembers.quoteId, srcQuoteId));
				if (existing.length > 0) {
					await db.delete(policyMembers).where(eq(policyMembers.policyId, validPolicyId));
					for (const em of existing) {
						await db.insert(policyMembers).values({ ...em, id: newId(), policyId: validPolicyId, quoteId: null });
					}
				}
			}
		}

		// 5. Incidents
		let incidentsList = combined.incidents;
		if (incidentsList && typeof incidentsList === "object" && !Array.isArray(incidentsList) && Array.isArray(incidentsList.incidents)) {
			incidentsList = incidentsList.incidents;
		} else if (typeof incidentsList === "string") {
			const parsed = safeParseJson(incidentsList);
			if (Array.isArray(parsed)) incidentsList = parsed;
			else if (parsed && typeof parsed === "object" && Array.isArray(parsed.incidents)) incidentsList = parsed.incidents;
		}

		if (Array.isArray(incidentsList) && incidentsList.length > 0) {
			if (validPolicyId) await db.delete(policyIncidents).where(eq(policyIncidents.policyId, validPolicyId));
			if (validQuoteId) await db.delete(policyIncidents).where(eq(policyIncidents.quoteId, validQuoteId));
			for (const inc of incidentsList) {
				if (!inc || typeof inc !== "object") continue;
				await db.insert(policyIncidents).values({
					id: newId(),
					policyId: validPolicyId,
					quoteId: validQuoteId,
					date: asText(inc.date || inc.incidentDate) || null,
					type: asText(inc.type || inc.incidentType) || null,
					description: asText(inc.description || inc.details || inc.desc) || null,
					amount: asNumber(inc.amount || inc.cost || inc.claimAmount) ?? 0,
				});
			}
		} else if (Array.isArray(incidentsList) && incidentsList.length === 0) {
			if (validPolicyId) await db.delete(policyIncidents).where(eq(policyIncidents.policyId, validPolicyId));
			if (validQuoteId) await db.delete(policyIncidents).where(eq(policyIncidents.quoteId, validQuoteId));
		} else if (validPolicyId && (validQuoteId || data.quoteDraftId || data.quoteId)) {
			const rawSrcQuoteId = validQuoteId || data.quoteDraftId || data.quoteId;
			const srcQuoteId = (rawSrcQuoteId && String(rawSrcQuoteId).trim()) ? String(rawSrcQuoteId).trim() : null;
			if (srcQuoteId) {
				const existing = await db.select().from(policyIncidents).where(eq(policyIncidents.quoteId, srcQuoteId));
				if (existing.length > 0) {
					await db.delete(policyIncidents).where(eq(policyIncidents.policyId, validPolicyId));
					for (const ei of existing) {
						await db.insert(policyIncidents).values({ ...ei, id: newId(), policyId: validPolicyId, quoteId: null });
					}
				}
			}
		}

		// 6. Coverages - Prefer structured array if available
		let coveragesSource = (Array.isArray(combined.coverages) && combined.coverages.length > 0)
			? combined.coverages
			: (Array.isArray(combined.policyCoverages) && combined.policyCoverages.length > 0)
				? combined.policyCoverages
				: (combined.coverage ?? combined.coverages ?? combined.policyCoverages);

		if (typeof coveragesSource === "string") {
			coveragesSource = safeParseJson(coveragesSource);
		}

		if (coveragesSource && typeof coveragesSource === "object") {
			if (validPolicyId) await db.delete(policyCoverages).where(eq(policyCoverages.policyId, validPolicyId));
			if (validQuoteId) await db.delete(policyCoverages).where(eq(policyCoverages.quoteId, validQuoteId));

			if (Array.isArray(coveragesSource)) {
				for (const c of coveragesSource) {
					if (!c || typeof c !== "object") continue;
					await db.insert(policyCoverages).values({
						id: newId(),
						policyId: validPolicyId,
						quoteId: validQuoteId,
						coverageType: asText(c.coverageType || c.type || c.name) || null,
						limitAmount: asNumber(c.limitAmount || c.limit || c.amount) ?? 0,
						deductible: asNumber(c.deductible || c.excess) ?? 0,
					});
				}
			} else {
				for (const [key, val] of Object.entries(coveragesSource)) {
					if (val == null || val === "" || key === "ncdPercent" || key === "ncdAmount" || key === "quoteWorkshop" || key === "geoLimit") continue;
					await db.insert(policyCoverages).values({
						id: newId(),
						policyId: validPolicyId,
						quoteId: validQuoteId,
						coverageType: asText(key) || null,
						limitAmount: asNumber(val) ?? 0,
						deductible: 0,
					});
				}
			}
		} else if (validPolicyId && (validQuoteId || data.quoteDraftId || data.quoteId)) {
			const rawSrcQuoteId = validQuoteId || data.quoteDraftId || data.quoteId;
			const srcQuoteId = (rawSrcQuoteId && String(rawSrcQuoteId).trim()) ? String(rawSrcQuoteId).trim() : null;
			if (srcQuoteId) {
				const existing = await db.select().from(policyCoverages).where(eq(policyCoverages.quoteId, srcQuoteId));
				if (existing.length > 0) {
					await db.delete(policyCoverages).where(eq(policyCoverages.policyId, validPolicyId));
					for (const ec of existing) {
						await db.insert(policyCoverages).values({ ...ec, id: newId(), policyId: validPolicyId, quoteId: null });
					}
				}
			}
		}

		await syncCommercialChildren(db, validPolicyId, validQuoteId, combined);
	} catch (err) {
		console.warn("[syncPolicyChildren] error syncing children tables:", err);
	}
}

async function syncCommercialChildren(db: any, validPolicyId: string | null, validQuoteId: string | null, combined: any) {
	const cleanPolicyId = (validPolicyId && String(validPolicyId).trim()) ? String(validPolicyId).trim() : null;
	const cleanQuoteId = (validQuoteId && String(validQuoteId).trim()) ? String(validQuoteId).trim() : null;
	if (!cleanPolicyId && !cleanQuoteId) return;

	// 1. Commercial Risk Locations
	let locationsList = combined.commercialRiskLocations ?? combined.riskLocations ?? combined.locations ?? combined.commercialLocations;
	if (typeof locationsList === "string") locationsList = safeParseJson(locationsList);
	const knownLocationIds = new Set<string>();

	if (Array.isArray(locationsList) && locationsList.length > 0) {
		if (cleanPolicyId) await db.delete(commercialRiskLocations).where(eq(commercialRiskLocations.policyId, cleanPolicyId));
		if (cleanQuoteId) await db.delete(commercialRiskLocations).where(eq(commercialRiskLocations.quoteId, cleanQuoteId));
		for (let idx = 0; idx < locationsList.length; idx++) {
			const loc = locationsList[idx];
			if (!loc || typeof loc !== "object") continue;
			const locId = loc.id || newId();
			knownLocationIds.add(locId);
			await db.insert(commercialRiskLocations).values({
				id: locId,
				policyId: cleanPolicyId,
				quoteId: cleanQuoteId,
				locationNumber: asNumber(loc.locationNumber ?? loc.location_number ?? idx + 1) || (idx + 1),
				locationName: asText(loc.locationName ?? loc.location_name) || `Location ${idx + 1}`,
				riskAddress: asText(loc.riskAddress ?? loc.risk_address ?? loc.address) || "N/A",
				riskCity: asText(loc.riskCity ?? loc.risk_city ?? loc.city) || "N/A",
				riskState: asText(loc.riskState ?? loc.risk_state ?? loc.state) || "N/A",
				riskPostal: asText(loc.riskPostal ?? loc.risk_postal ?? loc.postalCode ?? loc.postal_code) || "N/A",
				constructionClass: asText(loc.constructionClass ?? loc.construction_class) || "Class 1 (Concrete / Brick)",
				roofType: asText(loc.roofType ?? loc.roof_type) || null,
				occupancyType: asText(loc.occupancyType ?? loc.occupancy_type) || "Commercial / Office",
				yearBuilt: asNumber(loc.yearBuilt ?? loc.year_built) || null,
				squareFootage: asNumber(loc.squareFootage ?? loc.square_footage) || null,
				hasSprinkler: loc.hasSprinkler ? 1 : 0,
				hasFireHydrant: loc.hasFireHydrant ? 1 : 0,
				hasAlarmSystem: loc.hasAlarmSystem ? 1 : 0,
			});
		}
	} else if (Array.isArray(locationsList) && locationsList.length === 0) {
		if (cleanPolicyId) await db.delete(commercialRiskLocations).where(eq(commercialRiskLocations.policyId, cleanPolicyId));
		if (cleanQuoteId) await db.delete(commercialRiskLocations).where(eq(commercialRiskLocations.quoteId, cleanQuoteId));
	} else if (cleanPolicyId && (cleanQuoteId || combined.quoteDraftId || combined.quoteId)) {
		const rawSrcQuoteId = cleanQuoteId || combined.quoteDraftId || combined.quoteId;
		const srcQuoteId = (rawSrcQuoteId && String(rawSrcQuoteId).trim()) ? String(rawSrcQuoteId).trim() : null;
		if (srcQuoteId) {
			const existing = await db.select().from(commercialRiskLocations).where(eq(commercialRiskLocations.quoteId, srcQuoteId));
			if (existing.length > 0) {
				await db.delete(commercialRiskLocations).where(eq(commercialRiskLocations.policyId, cleanPolicyId));
				for (const el of existing) {
					const clonedId = newId();
					knownLocationIds.add(clonedId);
					await db.insert(commercialRiskLocations).values({ ...el, id: clonedId, policyId: cleanPolicyId, quoteId: null });
				}
			}
		}
	}

	// 2. Commercial Property Items
	let propItems = combined.commercialPropertyItems ?? combined.propertyItems;
	if (typeof propItems === "string") propItems = safeParseJson(propItems);
	if (Array.isArray(propItems) && propItems.length > 0) {
		if (cleanPolicyId) await db.delete(commercialPropertyItems).where(eq(commercialPropertyItems.policyId, cleanPolicyId));
		if (cleanQuoteId) await db.delete(commercialPropertyItems).where(eq(commercialPropertyItems.quoteId, cleanQuoteId));
		for (const item of propItems) {
			if (!item || typeof item !== "object") continue;
			const rawLocId = asText(item.locationId ?? item.location_id) || null;
			let resolvedLocId: string | null = null;
			if (rawLocId) {
				if (knownLocationIds.has(rawLocId)) {
					resolvedLocId = rawLocId;
				} else {
					try {
						const locExists = await db.select({ id: commercialRiskLocations.id }).from(commercialRiskLocations).where(eq(commercialRiskLocations.id, rawLocId)).limit(1);
						if (locExists && locExists.length > 0) {
							resolvedLocId = rawLocId;
							knownLocationIds.add(rawLocId);
						}
					} catch {
						resolvedLocId = null;
					}
				}
			}

			try {
				await db.insert(commercialPropertyItems).values({
					id: item.id || newId(),
					policyId: cleanPolicyId,
					quoteId: cleanQuoteId,
					locationId: resolvedLocId,
					itemCategory: asText(item.itemCategory ?? item.item_category ?? item.category) || "building",
					itemDescription: asText(item.itemDescription ?? item.item_description ?? item.description) || null,
					sumInsured: asNumber(item.sumInsured ?? item.sum_insured) ?? 0,
					ratePct: asNumber(item.ratePct ?? item.rate_pct) ?? 0,
					premium: asNumber(item.premium) ?? 0,
					biIndemnityMonths: asNumber(item.biIndemnityMonths ?? item.bi_indemnity_months) ?? 12,
					deductibleAmount: asNumber(item.deductibleAmount ?? item.deductible_amount ?? item.deductible) ?? 0,
				});
			} catch (itemErr) {
				console.warn("[syncCommercialChildren] Property item insert fallback notice:", itemErr);
			}
		}
	} else if (Array.isArray(propItems) && propItems.length === 0) {
		if (cleanPolicyId) await db.delete(commercialPropertyItems).where(eq(commercialPropertyItems.policyId, cleanPolicyId));
		if (cleanQuoteId) await db.delete(commercialPropertyItems).where(eq(commercialPropertyItems.quoteId, cleanQuoteId));
	} else if (validPolicyId && (validQuoteId || combined.quoteDraftId || combined.quoteId)) {
		const rawSrcQuoteId = validQuoteId || combined.quoteDraftId || combined.quoteId;
		const srcQuoteId = (rawSrcQuoteId && String(rawSrcQuoteId).trim()) ? String(rawSrcQuoteId).trim() : null;
		if (srcQuoteId) {
			const existing = await db.select().from(commercialPropertyItems).where(eq(commercialPropertyItems.quoteId, srcQuoteId));
			if (existing.length > 0) {
				await db.delete(commercialPropertyItems).where(eq(commercialPropertyItems.policyId, validPolicyId));
				for (const ei of existing) {
					await db.insert(commercialPropertyItems).values({ ...ei, id: newId(), policyId: validPolicyId, quoteId: null });
				}
			}
		}
	}

	// 3. Commercial Workforce Schedules
	let workforceList = combined.commercialWorkforceSchedules ?? combined.workforceSchedules ?? combined.wcOccupations;
	if (typeof workforceList === "string") workforceList = safeParseJson(workforceList);
	if (Array.isArray(workforceList) && workforceList.length > 0) {
		if (validPolicyId) await db.delete(commercialWorkforceSchedules).where(eq(commercialWorkforceSchedules.policyId, validPolicyId));
		if (validQuoteId) await db.delete(commercialWorkforceSchedules).where(eq(commercialWorkforceSchedules.quoteId, validQuoteId));
		for (const w of workforceList) {
			if (!w || typeof w !== "object") continue;
			await db.insert(commercialWorkforceSchedules).values({
				id: w.id || newId(),
				policyId: validPolicyId,
				quoteId: validQuoteId,
				occupationTier: asText(w.occupationTier ?? w.occupation_tier ?? w.tier ?? w.category) || "class_1_clerical",
				jobDescription: asText(w.jobDescription ?? w.job_description ?? w.occupation ?? w.role) || "General Employee",
				employeeHeadcount: asNumber(w.employeeHeadcount ?? w.employee_headcount ?? w.headcount ?? w.count) ?? 1,
				annualWageroll: asNumber(w.annualWageroll ?? w.annual_wageroll ?? w.wageroll ?? w.salary) ?? 0,
				ratePct: asNumber(w.ratePct ?? w.rate_pct) ?? 0,
				calculatedPremium: asNumber(w.calculatedPremium ?? w.calculated_premium ?? w.premium) ?? 0,
				statutoryActCode: asText(w.statutoryActCode ?? w.statutory_act_code) || null,
				medicalExpenseLimit: asNumber(w.medicalExpenseLimit ?? w.medical_expense_limit) ?? 0,
			});
		}
	} else if (Array.isArray(workforceList) && workforceList.length === 0) {
		if (validPolicyId) await db.delete(commercialWorkforceSchedules).where(eq(commercialWorkforceSchedules.policyId, validPolicyId));
		if (validQuoteId) await db.delete(commercialWorkforceSchedules).where(eq(commercialWorkforceSchedules.quoteId, validQuoteId));
	} else if (validPolicyId && (validQuoteId || combined.quoteDraftId || combined.quoteId)) {
		const rawSrcQuoteId = validQuoteId || combined.quoteDraftId || combined.quoteId;
		const srcQuoteId = (rawSrcQuoteId && String(rawSrcQuoteId).trim()) ? String(rawSrcQuoteId).trim() : null;
		if (srcQuoteId) {
			const existing = await db.select().from(commercialWorkforceSchedules).where(eq(commercialWorkforceSchedules.quoteId, srcQuoteId));
			if (existing.length > 0) {
				await db.delete(commercialWorkforceSchedules).where(eq(commercialWorkforceSchedules.policyId, validPolicyId));
				for (const ew of existing) {
					await db.insert(commercialWorkforceSchedules).values({ ...ew, id: newId(), policyId: validPolicyId, quoteId: null });
				}
			}
		}
	}

	// 4. Commercial Marine Shipments
	let marineList = combined.commercialMarineShipments ?? combined.marineShipments;
	if (typeof marineList === "string") marineList = safeParseJson(marineList);
	if (Array.isArray(marineList) && marineList.length > 0) {
		if (validPolicyId) await db.delete(commercialMarineShipments).where(eq(commercialMarineShipments.policyId, validPolicyId));
		if (validQuoteId) await db.delete(commercialMarineShipments).where(eq(commercialMarineShipments.quoteId, validQuoteId));
		for (const m of marineList) {
			if (!m || typeof m !== "object") continue;
			await db.insert(commercialMarineShipments).values({
				id: m.id || newId(),
				policyId: validPolicyId,
				quoteId: validQuoteId,
				shipmentType: asText(m.shipmentType ?? m.shipment_type) || "annual_open_cover",
				conveyanceMode: asText(m.conveyanceMode ?? m.conveyance_mode) || "ocean_vessel",
				voyageFromPort: asText(m.voyageFromPort ?? m.voyage_from_port) || "Origin Port",
				voyageToDestination: asText(m.voyageToDestination ?? m.voyage_to_destination) || "Destination Port",
				cargoDescription: asText(m.cargoDescription ?? m.cargo_description) || "General Cargo",
				packagingType: asText(m.packagingType ?? m.packaging_type) || null,
				valuationBasis: asText(m.valuationBasis ?? m.valuation_basis) || "CIF_PLUS_10",
				limitPerConveyance: asNumber(m.limitPerConveyance ?? m.limit_per_conveyance) ?? 0,
				estimatedAnnualTurnover: asNumber(m.estimatedAnnualTurnover ?? m.estimated_annual_turnover) ?? 0,
				marineRatePct: asNumber(m.marineRatePct ?? m.marine_rate_pct) ?? 0,
				clausesCode: asText(m.clausesCode ?? m.clauses_code) || "ICC_A",
				hasWarStrikes: m.hasWarStrikes ? 1 : 0,
			});
		}
	} else if (Array.isArray(marineList) && marineList.length === 0) {
		if (validPolicyId) await db.delete(commercialMarineShipments).where(eq(commercialMarineShipments.policyId, validPolicyId));
		if (validQuoteId) await db.delete(commercialMarineShipments).where(eq(commercialMarineShipments.quoteId, validQuoteId));
	} else if (validPolicyId && (validQuoteId || combined.quoteDraftId || combined.quoteId)) {
		const rawSrcQuoteId = validQuoteId || combined.quoteDraftId || combined.quoteId;
		const srcQuoteId = (rawSrcQuoteId && String(rawSrcQuoteId).trim()) ? String(rawSrcQuoteId).trim() : null;
		if (srcQuoteId) {
			const existing = await db.select().from(commercialMarineShipments).where(eq(commercialMarineShipments.quoteId, srcQuoteId));
			if (existing.length > 0) {
				await db.delete(commercialMarineShipments).where(eq(commercialMarineShipments.policyId, validPolicyId));
				for (const em of existing) {
					await db.insert(commercialMarineShipments).values({ ...em, id: newId(), policyId: validPolicyId, quoteId: null });
				}
			}
		}
	}

	// 5. Commercial Engineering Projects
	let engList = combined.commercialEngineeringProjects ?? combined.engineeringProjects;
	if (typeof engList === "string") engList = safeParseJson(engList);
	if (Array.isArray(engList) && engList.length > 0) {
		if (validPolicyId) await db.delete(commercialEngineeringProjects).where(eq(commercialEngineeringProjects.policyId, validPolicyId));
		if (validQuoteId) await db.delete(commercialEngineeringProjects).where(eq(commercialEngineeringProjects.quoteId, validQuoteId));
		for (const e of engList) {
			if (!e || typeof e !== "object") continue;
			await db.insert(commercialEngineeringProjects).values({
				id: e.id || newId(),
				policyId: validPolicyId,
				quoteId: validQuoteId,
				contractTitle: asText(e.contractTitle ?? e.contract_title) || "Project Works",
				principalName: asText(e.principalName ?? e.principal_name) || "Principal Owner",
				mainContractorName: asText(e.mainContractorName ?? e.main_contractor_name) || "Main Contractor",
				subContractors: asText(e.subContractors ?? e.sub_contractors) || null,
				siteAddress: asText(e.siteAddress ?? e.site_address) || "Site Location",
				contractWorksValue: asNumber(e.contractWorksValue ?? e.contract_works_value) ?? 0,
				plantMachineryValue: asNumber(e.plantMachineryValue ?? e.plant_machinery_value) ?? 0,
				materialsSuppliedByPrincipal: asNumber(e.materialsSuppliedByPrincipal ?? e.materials_supplied_by_principal) ?? 0,
				removalOfDebrisLimit: asNumber(e.removalOfDebrisLimit ?? e.removal_of_debris_limit) ?? 0,
				thirdPartyLiabilityLimit: asNumber(e.thirdPartyLiabilityLimit ?? e.third_party_liability_limit) ?? 0,
				constructionCommenceDate: asText(e.constructionCommenceDate ?? e.construction_commence_date) || new Date().toISOString().slice(0, 10),
				constructionExpiryDate: asText(e.constructionExpiryDate ?? e.construction_expiry_date) || new Date().toISOString().slice(0, 10),
				maintenancePeriodMonths: asNumber(e.maintenancePeriodMonths ?? e.maintenance_period_months) ?? 12,
				testingPeriodWeeks: asNumber(e.testingPeriodWeeks ?? e.testing_period_weeks) ?? 4,
			});
		}
	} else if (Array.isArray(engList) && engList.length === 0) {
		if (validPolicyId) await db.delete(commercialEngineeringProjects).where(eq(commercialEngineeringProjects.policyId, validPolicyId));
		if (validQuoteId) await db.delete(commercialEngineeringProjects).where(eq(commercialEngineeringProjects.quoteId, validQuoteId));
	} else if (validPolicyId && (validQuoteId || combined.quoteDraftId || combined.quoteId)) {
		const rawSrcQuoteId = validQuoteId || combined.quoteDraftId || combined.quoteId;
		const srcQuoteId = (rawSrcQuoteId && String(rawSrcQuoteId).trim()) ? String(rawSrcQuoteId).trim() : null;
		if (srcQuoteId) {
			const existing = await db.select().from(commercialEngineeringProjects).where(eq(commercialEngineeringProjects.quoteId, srcQuoteId));
			if (existing.length > 0) {
				await db.delete(commercialEngineeringProjects).where(eq(commercialEngineeringProjects.policyId, validPolicyId));
				for (const ee of existing) {
					await db.insert(commercialEngineeringProjects).values({ ...ee, id: newId(), policyId: validPolicyId, quoteId: null });
				}
			}
		}
	}

	// 6. Commercial Bonds Schedules
	let bondsList = combined.commercialBondsSchedules ?? combined.bondsSchedules;
	if (typeof bondsList === "string") bondsList = safeParseJson(bondsList);
	if (Array.isArray(bondsList) && bondsList.length > 0) {
		if (validPolicyId) await db.delete(commercialBondsSchedules).where(eq(commercialBondsSchedules.policyId, validPolicyId));
		if (validQuoteId) await db.delete(commercialBondsSchedules).where(eq(commercialBondsSchedules.quoteId, validQuoteId));
		for (const b of bondsList) {
			if (!b || typeof b !== "object") continue;
			await db.insert(commercialBondsSchedules).values({
				id: b.id || newId(),
				policyId: validPolicyId,
				quoteId: validQuoteId,
				bondType: asText(b.bondType ?? b.bond_type) || "performance_bond",
				beneficiaryName: asText(b.beneficiaryName ?? b.beneficiary_name) || "Beneficiary",
				contractReferenceNo: asText(b.contractReferenceNo ?? b.contract_reference_no) || "REF-BOND-001",
				contractSum: asNumber(b.contractSum ?? b.contract_sum) ?? 0,
				bondPercentage: asNumber(b.bondPercentage ?? b.bond_percentage) ?? 10.0,
				guaranteeAmount: asNumber(b.guaranteeAmount ?? b.guarantee_amount) ?? 0,
				guaranteeCommenceDate: asText(b.guaranteeCommenceDate ?? b.guarantee_commence_date) || new Date().toISOString().slice(0, 10),
				guaranteeExpiryDate: asText(b.guaranteeExpiryDate ?? b.guarantee_expiry_date) || new Date().toISOString().slice(0, 10),
				collateralType: asText(b.collateralType ?? b.collateral_type) || null,
			});
		}
	} else if (Array.isArray(bondsList) && bondsList.length === 0) {
		if (validPolicyId) await db.delete(commercialBondsSchedules).where(eq(commercialBondsSchedules.policyId, validPolicyId));
		if (validQuoteId) await db.delete(commercialBondsSchedules).where(eq(commercialBondsSchedules.quoteId, validQuoteId));
	} else if (validPolicyId && (validQuoteId || combined.quoteDraftId || combined.quoteId)) {
		const rawSrcQuoteId = validQuoteId || combined.quoteDraftId || combined.quoteId;
		const srcQuoteId = (rawSrcQuoteId && String(rawSrcQuoteId).trim()) ? String(rawSrcQuoteId).trim() : null;
		if (srcQuoteId) {
			const existing = await db.select().from(commercialBondsSchedules).where(eq(commercialBondsSchedules.quoteId, srcQuoteId));
			if (existing.length > 0) {
				await db.delete(commercialBondsSchedules).where(eq(commercialBondsSchedules.policyId, validPolicyId));
				for (const eb of existing) {
					await db.insert(commercialBondsSchedules).values({ ...eb, id: newId(), policyId: validPolicyId, quoteId: null });
				}
			}
		}
	}

	// 7. Commercial Benefit Plans
	let benefitList = combined.commercialBenefitPlans ?? combined.benefitPlans;
	if (typeof benefitList === "string") benefitList = safeParseJson(benefitList);
	if (Array.isArray(benefitList) && benefitList.length > 0) {
		if (validPolicyId) await db.delete(commercialBenefitPlans).where(eq(commercialBenefitPlans.policyId, validPolicyId));
		if (validQuoteId) await db.delete(commercialBenefitPlans).where(eq(commercialBenefitPlans.quoteId, validQuoteId));
		for (const bp of benefitList) {
			if (!bp || typeof bp !== "object") continue;
			await db.insert(commercialBenefitPlans).values({
				id: bp.id || newId(),
				policyId: validPolicyId,
				quoteId: validQuoteId,
				tierName: asText(bp.tierName ?? bp.tier_name) || "Tier 1 - General Staff",
				eligibleHeadcount: asNumber(bp.eligibleHeadcount ?? bp.eligible_headcount) ?? 1,
				roomAndBoardDailyLimit: asNumber(bp.roomAndBoardDailyLimit ?? bp.room_and_board_daily_limit) ?? 0,
				overallAnnualLimit: asNumber(bp.overallAnnualLimit ?? bp.overall_annual_limit) ?? 0,
				hasOutpatientClinical: bp.hasOutpatientClinical ? 1 : 0,
				outpatientClinicalAnnualLimit: asNumber(bp.outpatientClinicalAnnualLimit ?? bp.outpatient_clinical_annual_limit) ?? 0,
				hasDependentCover: bp.hasDependentCover ? 1 : 0,
				termLifeSumInsured: asNumber(bp.termLifeSumInsured ?? bp.term_life_sum_insured) ?? 0,
				personalAccidentSumInsured: asNumber(bp.personalAccidentSumInsured ?? bp.personal_accident_sum_insured) ?? 0,
				deductiblePerDisability: asNumber(bp.deductiblePerDisability ?? bp.deductible_per_disability) ?? 0,
				annualPremiumPerMember: asNumber(bp.annualPremiumPerMember ?? bp.annual_premium_per_member) ?? 0,
			});
		}
	} else if (Array.isArray(benefitList) && benefitList.length === 0) {
		if (validPolicyId) await db.delete(commercialBenefitPlans).where(eq(commercialBenefitPlans.policyId, validPolicyId));
		if (validQuoteId) await db.delete(commercialBenefitPlans).where(eq(commercialBenefitPlans.quoteId, validQuoteId));
	} else if (validPolicyId && (validQuoteId || combined.quoteDraftId || combined.quoteId)) {
		const rawSrcQuoteId = validQuoteId || combined.quoteDraftId || combined.quoteId;
		const srcQuoteId = (rawSrcQuoteId && String(rawSrcQuoteId).trim()) ? String(rawSrcQuoteId).trim() : null;
		if (srcQuoteId) {
			const existing = await db.select().from(commercialBenefitPlans).where(eq(commercialBenefitPlans.quoteId, srcQuoteId));
			if (existing.length > 0) {
				await db.delete(commercialBenefitPlans).where(eq(commercialBenefitPlans.policyId, validPolicyId));
				for (const ebp of existing) {
					await db.insert(commercialBenefitPlans).values({ ...ebp, id: newId(), policyId: validPolicyId, quoteId: null });
				}
			}
		}
	}

	// 8. Commercial Co-Insurance Shares
	let coinList = combined.commercialCoinsuranceShares ?? combined.coinsuranceShares;
	if (typeof coinList === "string") coinList = safeParseJson(coinList);
	if (Array.isArray(coinList) && coinList.length > 0) {
		if (validPolicyId) await db.delete(commercialCoinsuranceShares).where(eq(commercialCoinsuranceShares.policyId, validPolicyId));
		if (validQuoteId) await db.delete(commercialCoinsuranceShares).where(eq(commercialCoinsuranceShares.quoteId, validQuoteId));
		for (const cs of coinList) {
			if (!cs || typeof cs !== "object") continue;
			await db.insert(commercialCoinsuranceShares).values({
				id: cs.id || newId(),
				policyId: validPolicyId,
				quoteId: validQuoteId,
				insurerName: asText(cs.insurerName ?? cs.insurer_name) || "Co-Insurer",
				isLeadInsurer: cs.isLeadInsurer ? 1 : 0,
				participationPercentage: asNumber(cs.participationPercentage ?? cs.participation_percentage) ?? 100.0,
				sharePremium: asNumber(cs.sharePremium ?? cs.share_premium) ?? 0,
				leaderCommissionFeePct: asNumber(cs.leaderCommissionFeePct ?? cs.leader_commission_fee_pct) ?? 0,
			});
		}
	} else if (Array.isArray(coinList) && coinList.length === 0) {
		if (validPolicyId) await db.delete(commercialCoinsuranceShares).where(eq(commercialCoinsuranceShares.policyId, validPolicyId));
		if (validQuoteId) await db.delete(commercialCoinsuranceShares).where(eq(commercialCoinsuranceShares.quoteId, validQuoteId));
	} else if (validPolicyId && (validQuoteId || combined.quoteDraftId || combined.quoteId)) {
		const rawSrcQuoteId = validQuoteId || combined.quoteDraftId || combined.quoteId;
		const srcQuoteId = (rawSrcQuoteId && String(rawSrcQuoteId).trim()) ? String(rawSrcQuoteId).trim() : null;
		if (srcQuoteId) {
			const existing = await db.select().from(commercialCoinsuranceShares).where(eq(commercialCoinsuranceShares.quoteId, srcQuoteId));
			if (existing.length > 0) {
				await db.delete(commercialCoinsuranceShares).where(eq(commercialCoinsuranceShares.policyId, validPolicyId));
				for (const ecs of existing) {
					await db.insert(commercialCoinsuranceShares).values({ ...ecs, id: newId(), policyId: validPolicyId, quoteId: null });
				}
			}
		}
	}

	// 9. Commercial Policy Clauses
	let clauseList = combined.commercialPolicyClauses ?? combined.policyClauses;
	if (typeof clauseList === "string") clauseList = safeParseJson(clauseList);
	if (Array.isArray(clauseList) && clauseList.length > 0) {
		if (validPolicyId) await db.delete(commercialPolicyClauses).where(eq(commercialPolicyClauses.policyId, validPolicyId));
		if (validQuoteId) await db.delete(commercialPolicyClauses).where(eq(commercialPolicyClauses.quoteId, validQuoteId));
		for (const cl of clauseList) {
			if (!cl || typeof cl !== "object") continue;
			await db.insert(commercialPolicyClauses).values({
				id: cl.id || newId(),
				policyId: validPolicyId,
				quoteId: validQuoteId,
				clauseCode: asText(cl.clauseCode ?? cl.clause_code) || "CLS-001",
				clauseCategory: asText(cl.clauseCategory ?? cl.clause_category) || "condition",
				clauseTitle: asText(cl.clauseTitle ?? cl.clause_title) || "Standard Clause",
				subLimitAmount: asNumber(cl.subLimitAmount ?? cl.sub_limit_amount) ?? 0,
				deductibleAmount: asNumber(cl.deductibleAmount ?? cl.deductible_amount) ?? 0,
				isMandatory: cl.isMandatory ? 1 : 0,
				isSelected: cl.isSelected !== false ? 1 : 0,
			});
		}
	} else if (Array.isArray(clauseList) && clauseList.length === 0) {
		if (validPolicyId) await db.delete(commercialPolicyClauses).where(eq(commercialPolicyClauses.policyId, validPolicyId));
		if (validQuoteId) await db.delete(commercialPolicyClauses).where(eq(commercialPolicyClauses.quoteId, validQuoteId));
	} else if (validPolicyId && (validQuoteId || combined.quoteDraftId || combined.quoteId)) {
		const rawSrcQuoteId = validQuoteId || combined.quoteDraftId || combined.quoteId;
		const srcQuoteId = (rawSrcQuoteId && String(rawSrcQuoteId).trim()) ? String(rawSrcQuoteId).trim() : null;
		if (srcQuoteId) {
			const existing = await db.select().from(commercialPolicyClauses).where(eq(commercialPolicyClauses.quoteId, srcQuoteId));
			if (existing.length > 0) {
				await db.delete(commercialPolicyClauses).where(eq(commercialPolicyClauses.policyId, validPolicyId));
				for (const ecl of existing) {
					await db.insert(commercialPolicyClauses).values({ ...ecl, id: newId(), policyId: validPolicyId, quoteId: null });
				}
			}
		}
	}
}

async function attachPolicyChildren(db: any, policy: any) {
	if (!policy || !policy.id) return policy;
	try {
		const drivers = await db.select().from(policyDrivers).where(eq(policyDrivers.policyId, policy.id));
		if (drivers.length > 0) policy.drivers = drivers.map((d: any) => mapDbRow(d, 'policy_driver' as any));

		const vehicles = await db.select().from(policyVehicles).where(eq(policyVehicles.policyId, policy.id));
		if (vehicles.length > 0) policy.vehicles = vehicles.map((v: any) => mapDbRow(v, 'policy_vehicle' as any));

		const buildings = await db.select().from(policyBuildings).where(eq(policyBuildings.policyId, policy.id));
		if (buildings.length > 0) policy.buildings = buildings.map((b: any) => mapDbRow(b, 'policy_building' as any));

		const members = await db.select().from(policyMembers).where(eq(policyMembers.policyId, policy.id));
		if (members.length > 0) policy.members = members.map((m: any) => mapDbRow(m, 'policy_member' as any));

		const incidents = await db.select().from(policyIncidents).where(eq(policyIncidents.policyId, policy.id));
		if (incidents.length > 0) policy.incidents = incidents.map((i: any) => mapDbRow(i, 'policy_incident' as any));

		const coverages = await db.select().from(policyCoverages).where(eq(policyCoverages.policyId, policy.id));
		if (coverages.length > 0) policy.coverages = coverages.map((c: any) => mapDbRow(c, 'policy_coverage' as any));

		// Commercial Children
		const commLocs = await db.select().from(commercialRiskLocations).where(eq(commercialRiskLocations.policyId, policy.id));
		if (commLocs.length > 0) policy.commercialRiskLocations = commLocs.map((r: any) => mapDbRow(r, 'commercial_risk_location' as any));

		const commProps = await db.select().from(commercialPropertyItems).where(eq(commercialPropertyItems.policyId, policy.id));
		if (commProps.length > 0) policy.commercialPropertyItems = commProps.map((r: any) => mapDbRow(r, 'commercial_property_item' as any));

		const commWf = await db.select().from(commercialWorkforceSchedules).where(eq(commercialWorkforceSchedules.policyId, policy.id));
		if (commWf.length > 0) policy.commercialWorkforceSchedules = commWf.map((r: any) => mapDbRow(r, 'commercial_workforce_schedule' as any));

		const commMarine = await db.select().from(commercialMarineShipments).where(eq(commercialMarineShipments.policyId, policy.id));
		if (commMarine.length > 0) policy.commercialMarineShipments = commMarine.map((r: any) => mapDbRow(r, 'commercial_marine_shipment' as any));

		const commEng = await db.select().from(commercialEngineeringProjects).where(eq(commercialEngineeringProjects.policyId, policy.id));
		if (commEng.length > 0) policy.commercialEngineeringProjects = commEng.map((r: any) => mapDbRow(r, 'commercial_engineering_project' as any));

		const commBonds = await db.select().from(commercialBondsSchedules).where(eq(commercialBondsSchedules.policyId, policy.id));
		if (commBonds.length > 0) policy.commercialBondsSchedules = commBonds.map((r: any) => mapDbRow(r, 'commercial_bonds_schedule' as any));

		const commBenefits = await db.select().from(commercialBenefitPlans).where(eq(commercialBenefitPlans.policyId, policy.id));
		if (commBenefits.length > 0) policy.commercialBenefitPlans = commBenefits.map((r: any) => mapDbRow(r, 'commercial_benefit_plan' as any));

		const commCoins = await db.select().from(commercialCoinsuranceShares).where(eq(commercialCoinsuranceShares.policyId, policy.id));
		if (commCoins.length > 0) policy.commercialCoinsuranceShares = commCoins.map((r: any) => mapDbRow(r, 'commercial_coinsurance_share' as any));

		const commClauses = await db.select().from(commercialPolicyClauses).where(eq(commercialPolicyClauses.policyId, policy.id));
		if (commClauses.length > 0) policy.commercialPolicyClauses = commClauses.map((r: any) => mapDbRow(r, 'commercial_policy_clause' as any));
	} catch (err) {
		console.warn("[attachPolicyChildren] error attaching children:", err);
	}
	return policy;
}

async function attachQuoteChildren(db: any, draft: any) {
	if (!draft || !draft.id) return draft;
	try {
		const drivers = await db.select().from(policyDrivers).where(eq(policyDrivers.quoteId, draft.id));
		if (drivers.length > 0) {
			const mappedDrivers = drivers.map((d: any) => mapDbRow(d, 'policy_driver' as any));
			const hasValidDrivers = mappedDrivers.some((d: any) => Boolean(d.fullName || d.name || d.firstName || d.icNumber || d.licenseNumber));
			if (hasValidDrivers) {
				draft.driversList = mappedDrivers;
				if (!draft.drivers || (Array.isArray(draft.drivers) && draft.drivers.length === 0)) {
					draft.drivers = mappedDrivers;
				}
			}
		}

		const vehicles = await db.select().from(policyVehicles).where(eq(policyVehicles.quoteId, draft.id));
		if (vehicles.length > 0) {
			const mappedVehicles = vehicles.map((v: any) => {
				const row = mapDbRow(v, 'policy_vehicle' as any);
				return {
					...row,
					vehicleRegNo: row.vehicleRegNo || row.plateNo || "",
					plateNo: row.plateNo || row.vehicleRegNo || "",
					marketValue: row.marketValue || row.sumInsured || "",
					cubicCapacity: row.cubicCapacity || row.cc || "",
				};
			});
			const hasValidVehicles = mappedVehicles.some((v: any) => Boolean(v.vehicleRegNo || v.plateNo || v.makeModel || v.make || v.model));
			if (hasValidVehicles) {
				draft.vehiclesList = mappedVehicles;
				if (!draft.vehicles || (Array.isArray(draft.vehicles) && draft.vehicles.length === 0)) {
					draft.vehicles = mappedVehicles;
				}
				if (draft.quoteData && typeof draft.quoteData === "object") {
					const curQdVehicles = Array.isArray(draft.quoteData.drivers?.vehicles) ? draft.quoteData.drivers.vehicles : [];
					const hasQdVehicles = curQdVehicles.some((v: any) => Boolean(v.vehicleRegNo || v.make || v.model));
					if (!hasQdVehicles) {
						if (draft.quoteData.drivers && typeof draft.quoteData.drivers === "object" && !Array.isArray(draft.quoteData.drivers)) {
							draft.quoteData.drivers.vehicles = mappedVehicles;
						}
						draft.quoteData.vehicles = mappedVehicles;
					}
				}
			}
		}

		const buildings = await db.select().from(policyBuildings).where(eq(policyBuildings.quoteId, draft.id));
		if (buildings.length > 0) {
			const mappedBuildings = buildings.map((b: any) => mapDbRow(b, 'policy_building' as any));
			draft.buildings = mappedBuildings;
			draft.buildingsList = mappedBuildings;
		}

		const members = await db.select().from(policyMembers).where(eq(policyMembers.quoteId, draft.id));
		if (members.length > 0) {
			const mappedMembers = members.map((m: any) => mapDbRow(m, 'policy_member' as any));
			draft.members = mappedMembers;
			draft.membersList = mappedMembers;
		}

		const incidents = await db.select().from(policyIncidents).where(eq(policyIncidents.quoteId, draft.id));
		if (incidents.length > 0) {
			const mappedIncidents = incidents.map((i: any) => mapDbRow(i, 'policy_incident' as any));
			draft.incidentsList = mappedIncidents;
			const hasValidInc = mappedIncidents.some((i: any) => Boolean(i.type || i.date || i.driverName || i.description));
			if (hasValidInc) {
				if (!draft.incidents || (Array.isArray(draft.incidents) && draft.incidents.length === 0) || (typeof draft.incidents === "object" && Object.keys(draft.incidents).length === 0)) {
					draft.incidents = { incidents: mappedIncidents, noIncidents: false };
				}
				if (draft.quoteData && typeof draft.quoteData === "object") {
					const curQdInc = Array.isArray(draft.quoteData.incidents?.incidents)
						? draft.quoteData.incidents.incidents
						: (Array.isArray(draft.quoteData.incidents) ? draft.quoteData.incidents : []);
					if (curQdInc.length === 0) {
						draft.quoteData.incidents = { incidents: mappedIncidents, noIncidents: false };
					}
				}
			}
		}

		const coverages = await db.select().from(policyCoverages).where(eq(policyCoverages.quoteId, draft.id));
		if (coverages.length > 0) {
			const mappedCoverages = coverages.map((c: any) => mapDbRow(c, 'policy_coverage' as any));
			draft.coverages = mappedCoverages;
			draft.coveragesList = mappedCoverages;
		}

		// Commercial Children
		const commLocs = await db.select().from(commercialRiskLocations).where(eq(commercialRiskLocations.quoteId, draft.id));
		if (commLocs.length > 0) {
			const mapped = commLocs.map((r: any) => mapDbRow(r, 'commercial_risk_location' as any));
			draft.commercialRiskLocations = mapped;
			if (draft.quoteData) draft.quoteData.commercialRiskLocations = mapped;
		}

		const commProps = await db.select().from(commercialPropertyItems).where(eq(commercialPropertyItems.quoteId, draft.id));
		if (commProps.length > 0) {
			const mapped = commProps.map((r: any) => mapDbRow(r, 'commercial_property_item' as any));
			draft.commercialPropertyItems = mapped;
			if (draft.quoteData) draft.quoteData.commercialPropertyItems = mapped;
		}

		const commWf = await db.select().from(commercialWorkforceSchedules).where(eq(commercialWorkforceSchedules.quoteId, draft.id));
		if (commWf.length > 0) {
			const mapped = commWf.map((r: any) => mapDbRow(r, 'commercial_workforce_schedule' as any));
			draft.commercialWorkforceSchedules = mapped;
			if (draft.quoteData) draft.quoteData.commercialWorkforceSchedules = mapped;
		}

		const commMarine = await db.select().from(commercialMarineShipments).where(eq(commercialMarineShipments.quoteId, draft.id));
		if (commMarine.length > 0) {
			const mapped = commMarine.map((r: any) => mapDbRow(r, 'commercial_marine_shipment' as any));
			draft.commercialMarineShipments = mapped;
			if (draft.quoteData) draft.quoteData.commercialMarineShipments = mapped;
		}

		const commEng = await db.select().from(commercialEngineeringProjects).where(eq(commercialEngineeringProjects.quoteId, draft.id));
		if (commEng.length > 0) {
			const mapped = commEng.map((r: any) => mapDbRow(r, 'commercial_engineering_project' as any));
			draft.commercialEngineeringProjects = mapped;
			if (draft.quoteData) draft.quoteData.commercialEngineeringProjects = mapped;
		}

		const commBonds = await db.select().from(commercialBondsSchedules).where(eq(commercialBondsSchedules.quoteId, draft.id));
		if (commBonds.length > 0) {
			const mapped = commBonds.map((r: any) => mapDbRow(r, 'commercial_bonds_schedule' as any));
			draft.commercialBondsSchedules = mapped;
			if (draft.quoteData) draft.quoteData.commercialBondsSchedules = mapped;
		}

		const commBenefits = await db.select().from(commercialBenefitPlans).where(eq(commercialBenefitPlans.quoteId, draft.id));
		if (commBenefits.length > 0) {
			const mapped = commBenefits.map((r: any) => mapDbRow(r, 'commercial_benefit_plan' as any));
			draft.commercialBenefitPlans = mapped;
			if (draft.quoteData) draft.quoteData.commercialBenefitPlans = mapped;
		}

		const commCoins = await db.select().from(commercialCoinsuranceShares).where(eq(commercialCoinsuranceShares.quoteId, draft.id));
		if (commCoins.length > 0) {
			const mapped = commCoins.map((r: any) => mapDbRow(r, 'commercial_coinsurance_share' as any));
			draft.commercialCoinsuranceShares = mapped;
			if (draft.quoteData) draft.quoteData.commercialCoinsuranceShares = mapped;
		}

		const commClauses = await db.select().from(commercialPolicyClauses).where(eq(commercialPolicyClauses.quoteId, draft.id));
		if (commClauses.length > 0) {
			const mapped = commClauses.map((r: any) => mapDbRow(r, 'commercial_policy_clause' as any));
			draft.commercialPolicyClauses = mapped;
			if (draft.quoteData) draft.quoteData.commercialPolicyClauses = mapped;
		}
	} catch (err) {
		console.warn("[attachQuoteChildren] error attaching quote children:", err);
	}
	return draft;
}

export async function dbInsertPolicy(
	data: Partial<typeof policies.$inferInsert>,
	dbOverride?: any
) {
	const db = dbOverride || await getQueryDb();
	const normalized = normalizePolicyRecord(data);
	const validClientId = await sanitizeForeignKeyClientId(db, normalized.clientId, normalized.clientName);
	const record = {
		...normalized,
		clientId: validClientId,
		id: normalized.id || newId(),
		createdAt: normalized.createdAt || now(),
		updatedAt: now(),
	};
	console.log("[dbInsertPolicy] Inserting normalized policy:", record.id, "with nested data fields");
	const result = await db.insert(policies).values(record as any).returning();
	await syncPolicyChildren(db, record.id, null, data);
	try {
		await dbAutoPostPolicyBindJournal(record, db);
	} catch (jErr) {
		console.warn("[dbInsertPolicy] journal auto-post non-fatal warning:", jErr);
	}
	const row = (result?.[0] as Record<string, any> | undefined) || (record as Record<string, any>);
	return hydratePolicyRecord(row);
}

export async function dbUpdatePolicy(
	id: string,
	data: Partial<typeof policies.$inferInsert>,
	dbOverride?: any
) {
	const db = dbOverride || await getQueryDb();
	const existingRows = await db
		.select()
		.from(policies)
		.where(eq(policies.id, id));
	const existingRow = existingRows[0] as Record<string, any> | undefined;
	const existing = existingRow ? (hydratePolicyRecord(existingRow) || {}) : {};

	const { _event, _note, _commissionDraft, ...updateData } = data as any;
	const normalized = normalizePolicyRecord({
		...existing,
		...updateData,
		id,
		createdAt: existing.createdAt || updateData.createdAt || null,
		updatedAt: now(),
	} as Record<string, any>);

	const validClientId = await sanitizeForeignKeyClientId(db, normalized.clientId, normalized.clientName);
	const record = {
		...normalized,
		clientId: validClientId,
		updatedAt: now(),
	};
	// Remove immutable/system-managed fields from update object
	delete (record as any).id;
	delete (record as any).createdAt;
	console.log("[dbUpdatePolicy] Updating policy:", id, "with nested data fields");
	const result = await db
		.update(policies)
		.set(record as any)
		.where(eq(policies.id, id))
		.returning();
	await syncPolicyChildren(db, id, null, data);
	const row = result?.[0] as Record<string, any> | undefined;
	if (row) return hydratePolicyRecord(row);
	const fallback = await db
		.select()
		.from(policies)
		.where(eq(policies.id, id));
	return hydratePolicyRecord((fallback[0] as Record<string, any>) || ({ ...record, id } as Record<string, any>));
}

export async function dbDeletePolicy(id: string) {
	const db = await getQueryDb();
	const policyId = String(id || "").trim();
	if (!policyId) return;

	// 1. Delete NOT NULL and linked children (claims, commissions, transactions, followups, ai_documents)
	try {
		await db.delete(claims).where(eq(claims.policyId, policyId));
	} catch (e) {
		console.warn("[dbDeletePolicy] clean claims error:", e);
	}

	try {
		await db.delete(commissions).where(eq(commissions.policyId, policyId));
	} catch (e) {
		console.warn("[dbDeletePolicy] clean commissions error:", e);
	}

	try {
		await db.delete(transactions).where(eq(transactions.policyId, policyId));
	} catch (e) {
		console.warn("[dbDeletePolicy] clean transactions error:", e);
	}

	try {
		await db.delete(followups).where(eq(followups.policyId, policyId));
	} catch (e) {
		console.warn("[dbDeletePolicy] clean followups error:", e);
	}

	try {
		await db.delete(aiDocuments).where(eq(aiDocuments.policyId, policyId));
	} catch (e) {
		console.warn("[dbDeletePolicy] clean aiDocuments error:", e);
	}

	console.log("[dbDeletePolicy] deleting policy row id:", policyId);
	return await db.delete(policies).where(eq(policies.id, policyId));
}

export async function dbInspectPolicyDependencies(policyId: string) {
	const db = await getQueryDb();
	const id = String(policyId || "").trim();
	if (!id) return { canDelete: true, isBound: false, claimsCount: 0, commissionsCount: 0, transactionsCount: 0, followupsCount: 0, claims: [], commissions: [], transactions: [] };

	const policyRows = await db.select().from(policies).where(eq(policies.id, id));
	const rawPolicy = policyRows?.[0] || null;
	const policy = rawPolicy ? (hydratePolicyRecord(rawPolicy) || rawPolicy) : null;
	const pNum = policy?.policyNumber || policy?.policyNo || "";
	const cId = policy?.clientId || "";

	// 1. Claims
	const allClaims = await db.select().from(claims);
	const policyClaims = allClaims.filter((c: any) => c.policyId === id || (pNum && (c.claimNumber === pNum || c.claimNo === pNum || c.sourceRecordId === pNum)));

	// 2. Commissions
	const allComms = await db.select().from(commissions);
	const policyCommissions = allComms.filter((comm: any) => {
		if (comm.policyId === id) return true;
		if (pNum && (comm.sourceRecordId === pNum || comm.sourceSystem === pNum)) return true;
		if (comm.agencyId && typeof comm.agencyId === "string" && pNum && comm.agencyId.includes(pNum)) return true;
		if (cId && comm.clientId === cId && (pNum ? (comm.sourceRecordId === pNum || comm.sourceSystem === pNum) : true)) return true;
		return false;
	});

	// 3. Transactions
	const allTxs = await db.select().from(transactions);
	const policyTransactions = allTxs.filter((tx: any) => tx.policyId === id || (pNum && (tx.policyNumber === pNum || tx.policyNo === pNum)));

	// 4. Followups
	const policyFollowups = await db.select().from(followups).where(eq(followups.policyId, id));

	// Client Name Lookup
	let resolvedClientName = policy?.clientName || "";
	if ((!resolvedClientName || resolvedClientName === "—" || resolvedClientName === "Unknown" || resolvedClientName === "Unknown Client") && cId) {
		const clientRows = await db.select().from(clients).where(eq(clients.id, cId)).limit(1);
		if (clientRows?.[0]) {
			resolvedClientName = clientRows[0].displayName || clientRows[0].name || clientRows[0].businessName || "Unknown Client";
		}
	}

	const st = String(policy?.status || "").toLowerCase();
	const isBound = st === "active" || st === "expiring" || st === "pending" || st === "renewed" || policyTransactions.length > 0 || policyCommissions.length > 0;
	const hasDependencies = policyClaims.length > 0 || policyCommissions.length > 0 || policyTransactions.length > 0 || isBound;
	const canDelete = !isBound && !hasDependencies;

	return {
		canDelete,
		isBound,
		status: policy?.status || "Unknown",
		policyNumber: pNum || "—",
		insurer: policy?.insurer || policy?.carrier || policy?.insurerName || "—",
		clientName: resolvedClientName || "Unknown Client",
		claimsCount: policyClaims.length,
		commissionsCount: policyCommissions.length,
		transactionsCount: policyTransactions.length,
		followupsCount: policyFollowups.length,
		claims: policyClaims.map((c) => hydrateClaimRecord(c as any)),
		commissions: policyCommissions.map((comm) => (comm as any)),
		transactions: policyTransactions.map((tx) => hydrateTransactionRecord(tx as any)),
	};
}

export async function dbCancelPolicy(
	policyId: string,
	options?: { cancellationDate?: string; reason?: string; refundAmount?: number; notes?: string }
) {
	const db = await getQueryDb();
	const id = String(policyId || "").trim();
	if (!id) throw new Error("Policy ID required for cancellation");

	const policyRows = await db.select().from(policies).where(eq(policies.id, id));
	if (!policyRows || !policyRows[0]) throw new Error("Policy not found");
	const p = policyRows[0];

	const timestamp = now();
	const cancelDate = options?.cancellationDate || timestamp.split("T")[0];
	const cancelReason = options?.reason || "Client Request";
	const refund = Number(options?.refundAmount || 0);

	// 1. Update Policy Status to Cancelled
	await db
		.update(policies)
		.set({
			status: "Cancelled",
			updatedAt: timestamp,
		})
		.where(eq(policies.id, id));

	// 2. Insert Cancellation Transaction to maintain legal audit trail
	const cancellationTx = {
		id: newId(),
		policyId: id,
		clientId: p.clientId,
		txType: "Cancellation",
		type: "Cancellation",
		event: "Cancellation",
		carrier: p.carrier || p.insurer || p.insurerName || null,
		insurer: p.insurer || p.carrier || p.insurerName || null,
		policyNumber: p.policyNumber || p.policyNo || null,
		policyType: p.policyType || null,
		clientName: p.clientName || null,
		premium: p.premium ?? p.premiumAmount ?? null,
		amount: refund > 0 ? -refund : (p.premium ?? p.premiumAmount ?? 0),
		effectiveDate: cancelDate,
		date: cancelDate,
		note: `Policy Cancelled. Reason: ${cancelReason}${options?.notes ? ` — ${options.notes}` : ""}`,
		description: `Cancellation: ${cancelReason}`,
		createdAt: timestamp,
		updatedAt: timestamp,
	};

	try {
		await db.insert(transactions).values(cancellationTx as any);
	} catch (txErr) {
		console.warn("[dbCancelPolicy] cancellation transaction insert notice:", txErr);
	}

	// 3. Record Audit Log
	void dbInsertAuditLog({
		actionType: "POLICY_CANCELLED",
		entityType: "POLICY",
		entityId: id,
		metadata: {
			clientId: p.clientId,
			policyNumber: p.policyNumber,
			reason: cancelReason,
			effectiveDate: cancelDate,
			refundAmount: refund,
			notes: options?.notes || "",
		},
	});

	return await dbGetPolicyById(id);
}

export async function dbGetPolicyById(id: string) {
	const db = await getQueryDb();
	const policyId = String(id || "").trim();
	if (!policyId) return null;
	const rows = await db.select().from(policies).where(eq(policies.id, policyId)).limit(1);
	const pol = rows[0] ? hydratePolicyRecord(rows[0] as Record<string, any>) : null;
    return await attachPolicyChildren(db, pol);
}

// ─── TRANSACTIONS ─────────────────────────────────────────────────────────────

function hydrateTransactionRecord(row: Record<string, any>) {
	if (!row || typeof row !== "object") {
		console.warn("[hydrateTransactionRecord] Invalid row:", row);
		return null;
	}

	row = mapDbRow(row, 'transaction');
	const noteStr = String(row.note || row.description || "");
	const parsedMode = noteStr.includes("Mode:") ? noteStr.split("|")[0].replace("Mode:", "").trim() : null;
	const parsedRef = noteStr.includes("Ref:") ? noteStr.split("Ref:")[1]?.trim() : null;

	const hydrated = {
		id: row.id,
		agentId: row.agentId,
		agencyId: row.agencyId,
		policyId: row.policyId,
		clientId: row.clientId,
		event: row.event ?? row.txType ?? row.type,
		txType: row.txType ?? row.event ?? row.type,
		type: row.type ?? row.txType ?? row.event,
		carrier: row.carrier,
		insurer: row.insurer,
		policyNumber: row.policyNumber,
		policyType: row.policyType,
		clientName: row.clientName,
		clientPhoto: row.clientPhoto,
		premium: row.premium ?? row.amount,
		amount: row.amount ?? row.premium,
		effectiveDate: row.effectiveDate,
		expiryDate: row.expiryDate,
		date: row.date,
		note: row.note ?? row.description,
		description: row.description ?? row.note,
		reference: row.reference ?? parsedRef ?? row.sourceRecordId ?? null,
		status: row.status ?? "Settled",
		sourceRecordId: row.sourceRecordId ?? row.reference ?? null,
		paymentMethod: row.paymentMethod ?? parsedMode ?? null,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
	};

	return hydrated;
}

export async function dbGetTransactions(agentId?: string, opts?: { limit?: number; offset?: number }) {
	const db = await getQueryDb();
	const filters = agentId ? [eq(transactions.agentId, agentId)] : [];
	let query = db
		.select()
		.from(transactions)
		.where(filters.length > 0 ? and(...filters) : undefined)
		.orderBy(desc(transactions.createdAt))
		.$dynamic();
		
	if (opts?.limit !== undefined) query = query.limit(opts.limit);
	if (opts?.offset !== undefined) query = query.offset(opts.offset);

	const rows = await query;
	const hydrated = rows.map((row: Record<string, any>) => hydrateTransactionRecord(row)).filter((t: any) => t !== null);
	return hydrated;
}

function normalizeTransactionRecord(data: Record<string, any>): Record<string, any> {
	return {
		id: asText(data.id) || newId(),
		agentId: asText(data.agentId) || null,
		agencyId: asText(data.agencyId) || null,
		policyId: asText(data.policyId) || null,
		clientId: asText(data.clientId) || null,
		event: asText(data.event ?? data.txType ?? data.type) || "Policy Updated",
		txType: asText(data.txType ?? data.event ?? data.type) || "Policy Updated",
		type: asText(data.type ?? data.txType ?? data.event) || "Policy Updated",
		carrier: asText(data.carrier ?? data.insurer) || null,
		insurer: asText(data.insurer ?? data.carrier) || null,
		policyNumber: asText(data.policyNumber ?? data.policyNo) || null,
		policyType: asText(data.policyType) || null,
		clientName: asText(data.clientName) || null,
		clientPhoto: asText(data.clientPhoto ?? data.photo) || null,
		premium: asNumber(data.premium ?? data.amount) ?? 0,
		amount: asNumber(data.amount ?? data.premium) ?? 0,
		effectiveDate: asText(data.effectiveDate) || null,
		expiryDate: asText(data.expiryDate) || null,
		date: asText(data.date) || now(),
		note: asText(data.note ?? data.description) || null,
		description: asText(data.description ?? data.note) || null,
		reference: asText(data.reference) || null,
		status: asText(data.status) || "Settled",
		paymentMethod: asText(data.paymentMethod ?? data.paymentMode ?? data.method) || null,
		sourceRecordId: asText(data.sourceRecordId) || null,
		sourceSystem: asText(data.sourceSystem) || null,
		importSessionId: asText(data.importSessionId) || null,
		createdAt: asText(data.createdAt) || now(),
		updatedAt: asText(data.updatedAt) || now(),
	};
}

export async function dbInsertTransaction(
	data: Partial<typeof transactions.$inferInsert>,
	dbOverride?: any
) {
	const db = dbOverride || await getQueryDb();
	const normalized = normalizeTransactionRecord(data as Record<string, any>);
	const validClientId = await sanitizeForeignKeyClientId(db, normalized.clientId, normalized.clientName);
	const validPolicyId = await sanitizeForeignKeyPolicyId(db, normalized.policyId);
	const record = {
		...normalized,
		clientId: validClientId,
		policyId: validPolicyId,
	};
	const result = await db.insert(transactions).values(record as any).returning();
	const row = result?.[0] as Record<string, any> | undefined;
	const hydrated = hydrateTransactionRecord(row || record);

	void dbInsertAuditLog({
		actionType: "TRANSACTION_CREATED",
		entityType: "TRANSACTION",
		entityId: hydrated.id,
		metadata: {
			clientId: hydrated.clientId,
			policyId: hydrated.policyId,
			amount: hydrated.amount,
			type: hydrated.type || hydrated.txType,
			reference: hydrated.reference,
		},
	});

	if (row) return hydrated;
	return hydrated;
}

export async function dbUpdateTransaction(
	id: string,
	data: Partial<typeof transactions.$inferInsert>,
	dbOverride?: any
) {
	const db = dbOverride || await getQueryDb();
	const record = {
		...data,
		updatedAt: now(),
	};
	const result = await db
		.update(transactions)
		.set(record)
		.where(eq(transactions.id, id))
		.returning();

	const resRow = result[0];
	void dbInsertAuditLog({
		actionType: "TRANSACTION_UPDATED",
		entityType: "TRANSACTION",
		entityId: id,
		metadata: {
			updatedFields: Object.keys(data),
			amount: (data as any).amount,
			status: (data as any).status,
			clientId: (data as any).clientId || resRow?.clientId,
			policyId: (data as any).policyId || resRow?.policyId,
			date: (data as any).date || (data as any).effectiveDate || resRow?.date,
			reference: (data as any).reference || resRow?.reference,
			paymentMethod: (data as any).paymentMethod || resRow?.paymentMethod,
		},
	});

	return result[0];
}

export async function dbDeleteTransaction(id: string) {
	const db = await getQueryDb();
	const cleanId = String(id || "").trim();
	if (!cleanId) return null;

	const existing = await db.select().from(transactions).where(eq(transactions.id, cleanId)).limit(1).catch(() => []);
	const target = existing?.[0];

	// Hard delete
	const res = await db.delete(transactions).where(eq(transactions.id, cleanId));

	void dbInsertAuditLog({
		actionType: "TRANSACTION_DELETED",
		entityType: "TRANSACTION",
		entityId: cleanId,
		metadata: {
			clientId: target?.clientId,
			policyId: target?.policyId,
			amount: target?.amount,
			reference: target?.reference,
		},
	});

	return res;
}

export async function dbInsertHumanCorrections(corrections: any[]) {
	if (!corrections || corrections.length === 0) return;
	
	const db = await getQueryDb();
	const mapped = corrections.map(c => ({
		id: newId(),
		documentId: String(c.documentId || "unknown"),
		parserRunId: c.parserRunId || null,
		fieldKey: String(c.fieldKey || ""),
		originalValue: c.originalValue != null ? String(c.originalValue) : null,
		correctedValue: c.correctedValue != null ? String(c.correctedValue) : null,
		correctedAt: now()
	}));

	await db.insert(aiHumanCorrections).values(mapped);

	void dbInsertAuditLog({
		actionType: "HUMAN_CORRECTION_SUBMITTED",
		entityType: "AI_DOCUMENT",
		entityId: mapped[0]?.documentId || null,
		metadata: {
			correctionsCount: mapped.length,
			documentId: mapped[0]?.documentId,
			fields: mapped.map(m => m.fieldKey),
		},
	});
}

// ─── Settings ───────────────────────────────────────────────────────────────────

function normalizeClaimRecord(data: Record<string, any>) {
	const claimNumber = asText(data.claimNumber || data.claimNo || data.claim_number) || null;
	const extraMeta: Record<string, any> = {
		lossTime: data.lossTime || "",
		incidentType: data.incidentType || "",
		premiseAddress: data.premiseAddress || "",
		buildingLoss: asNumber(data.buildingLoss) ?? 0,
		machineryLoss: asNumber(data.machineryLoss) ?? 0,
		stockLoss: asNumber(data.stockLoss) ?? 0,
		businessInterruptionLoss: asNumber(data.businessInterruptionLoss) ?? 0,
		fireBombaNo: data.fireBombaNo || "",
		fireStation: data.fireStation || "",
		claimantName: data.claimantName || "",
		claimantContact: data.claimantContact || "",
		claimantSolicitor: data.claimantSolicitor || "",
		demandDate: data.demandDate || "",
		demandAmount: asNumber(data.demandAmount) ?? 0,
		allegationSummary: data.allegationSummary || "",
		defenseCounsel: data.defenseCounsel || "",
		vehicleRegNo: data.vehicleRegNo || "",
		policeReport: data.policeReport || null,
		thirdParty: data.thirdParty || null,
		driver: data.driver || null,
		patientName: data.patientName || "",
		hospital: data.hospital || null,
		workshop: data.workshop || null,
		adjusterFirm: data.adjusterFirm || "",
		adjusterPhone: data.adjusterPhone || "",
		adjusterEmail: data.adjusterEmail || "",
		surveyDate: data.surveyDate || "",
		excessDeductible: data.excessDeductible != null ? asNumber(data.excessDeductible) : null,
		adjusterRecommended: data.adjusterRecommended != null ? asNumber(data.adjusterRecommended) : null,
		settlementBank: data.settlementBank || null,
		settledAmount: data.settledAmount != null ? asNumber(data.settledAmount) : 0,
		checklist: data.checklist || null,
		attachments: Array.isArray(data.attachments) ? data.attachments : [],
	};

	let remarksStr = asText(data.remarks);
	if (!remarksStr || remarksStr === "{}" || !remarksStr.startsWith("{")) {
		remarksStr = JSON.stringify(extraMeta);
	}

	return {
		...data,
		claimNumber,
		claimNo: claimNumber,
		policyId: asText(data.policyId) || "UNLINKED",
		clientId: asText(data.clientId) || null,
		policyNo: asText(data.policyNo) || null,
		claimType: asText(data.claimType) || null,
		claimAmount: asNumber(data.claimAmount ?? data.amount) ?? 0,
		settledAmount: asNumber(data.settledAmount ?? extraMeta.settledAmount) ?? 0,
		reserveAmount: asNumber(data.reserveAmount ?? data.reserve ?? data.reserveAmt) ?? 0,
		recoveryAmount: asNumber(data.recoveryAmount ?? data.recovery ?? data.recoveryAmt) ?? 0,
		status: asText(data.status) || "Submitted",
		lossTime: asText(data.lossTime || extraMeta.lossTime) || null,
		incidentType: asText(data.incidentType || extraMeta.incidentType) || null,
		buildingLoss: asNumber(data.buildingLoss ?? extraMeta.buildingLoss) ?? 0,
		machineryLoss: asNumber(data.machineryLoss ?? extraMeta.machineryLoss) ?? 0,
		stockLoss: asNumber(data.stockLoss ?? extraMeta.stockLoss) ?? 0,
		businessInterruptionLoss: asNumber(data.businessInterruptionLoss ?? extraMeta.businessInterruptionLoss) ?? 0,
		adjusterFirm: asText(data.adjusterFirm || extraMeta.adjusterFirm) || null,
		adjusterPhone: asText(data.adjusterPhone || extraMeta.adjusterPhone) || null,
		adjusterEmail: asText(data.adjusterEmail || extraMeta.adjusterEmail) || null,
		surveyDate: asText(data.surveyDate || extraMeta.surveyDate) || null,
		excessDeductible: asNumber(data.excessDeductible ?? extraMeta.excessDeductible) ?? 0,
		filedDate: asText(data.filedDate || data.claimDate || data.lossDate) || null,
		claimDate: asText(data.claimDate || data.filedDate || data.lossDate) || null,
		lossDate: asText(data.lossDate || data.claimDate) || null,
		reportDate: asText(data.reportDate) || null,
		settledDate: asText(data.settledDate) || null,
		lossLocation: asText(data.lossLocation || data.premiseAddress) || null,
		description: asText(data.description) || null,
		insurer: asText(data.insurer || data.carrier) || null,
		adjusterName: asText(data.adjusterName) || null,
		carrierClaimRef: asText(data.carrierClaimRef) || null,
		brokerNotes: asText(data.brokerNotes) || null,
		nextAction: asText(data.nextAction) || null,
		followUpDate: asText(data.followUpDate) || null,
		sourceRecordId: asText(data.sourceRecordId) || null,
		sourceSystem: asText(data.sourceSystem) || null,
		importSessionId: asText(data.importSessionId) || null,
		remarks: remarksStr,
		...extraMeta,
	};
}

function hydrateClaimRecord(row: Record<string, any>) {
	if (!row || typeof row !== "object") return null;
	row = mapDbRow(row, 'claim');
	const claimNumber = asText(row.claimNumber ?? row.claimNo) || null;

	let extra: Record<string, any> = {};
	if (row.remarks && typeof row.remarks === "string" && row.remarks.trim().startsWith("{")) {
		try {
			extra = JSON.parse(row.remarks);
		} catch {
			extra = {};
		}
	}

	const claimAmt = asNumber(row.claimAmount ?? row.amount ?? extra.claimAmount) ?? 0;
	const settledAmt = asNumber(row.settledAmount ?? extra.settledAmount) ?? 0;

	return {
		id: row.id,
		agentId: row.agentId,
		agencyId: row.agencyId,
		policyId: row.policyId === "UNLINKED" ? "" : row.policyId,
		clientId: row.clientId,
		claimNumber,
		claimNo: claimNumber,
		policyNo: row.policyNo,
		claimType: row.claimType,
		claimAmount: claimAmt,
		amount: claimAmt,
		settledAmount: settledAmt,
		reserveAmount: asNumber(row.reserveAmount ?? row.reserve_amount ?? extra.reserveAmount) ?? 0,
		recoveryAmount: asNumber(row.recoveryAmount ?? row.recovery_amount ?? extra.recoveryAmount) ?? 0,
		status: row.status || "Submitted",
		claimDate: asText(row.filedDate ?? row.claimDate ?? row.lossDate),
		filedDate: asText(row.filedDate ?? row.claimDate),
		lossDate: asText(row.lossDate ?? row.filedDate ?? row.claimDate),
		reportDate: asText(row.reportDate),
		settledDate: asText(row.settledDate),
		lossLocation: row.lossLocation ?? extra.premiseAddress,
		description: row.description,
		insurer: row.insurer ?? row.carrier,
		adjusterName: row.adjusterName,
		carrierClaimRef: row.carrierClaimRef,
		brokerNotes: row.brokerNotes,
		nextAction: row.nextAction,
		followUpDate: row.followUpDate,
		remarks: row.remarks,
		lossTime: row.lossTime ?? extra.lossTime ?? "",
		incidentType: row.incidentType ?? extra.incidentType ?? "",
		premiseAddress: row.premiseAddress ?? extra.premiseAddress ?? "",
		buildingLoss: row.buildingLoss ?? extra.buildingLoss ?? 0,
		machineryLoss: row.machineryLoss ?? extra.machineryLoss ?? 0,
		stockLoss: row.stockLoss ?? extra.stockLoss ?? 0,
		businessInterruptionLoss: row.businessInterruptionLoss ?? extra.businessInterruptionLoss ?? 0,
		fireBombaNo: row.fireBombaNo ?? extra.fireBombaNo ?? "",
		fireStation: row.fireStation ?? extra.fireStation ?? "",
		claimantName: row.claimantName ?? extra.claimantName ?? "",
		claimantContact: row.claimantContact ?? extra.claimantContact ?? "",
		claimantSolicitor: row.claimantSolicitor ?? extra.claimantSolicitor ?? "",
		demandDate: row.demandDate ?? extra.demandDate ?? "",
		demandAmount: row.demandAmount ?? extra.demandAmount ?? 0,
		allegationSummary: row.allegationSummary ?? extra.allegationSummary ?? "",
		defenseCounsel: row.defenseCounsel ?? extra.defenseCounsel ?? "",
		vehicleRegNo: row.vehicleRegNo ?? extra.vehicleRegNo ?? "",
		policeReport: row.policeReport ?? extra.policeReport ?? null,
		thirdParty: row.thirdParty ?? extra.thirdParty ?? null,
		driver: row.driver ?? extra.driver ?? null,
		patientName: row.patientName ?? extra.patientName ?? "",
		hospital: row.hospital ?? extra.hospital ?? null,
		workshop: row.workshop ?? extra.workshop ?? null,
		adjusterFirm: row.adjusterFirm ?? extra.adjusterFirm ?? "",
		adjusterPhone: row.adjusterPhone ?? extra.adjusterPhone ?? "",
		adjusterEmail: row.adjusterEmail ?? extra.adjusterEmail ?? "",
		surveyDate: row.surveyDate ?? extra.surveyDate ?? "",
		excessDeductible: row.excessDeductible ?? extra.excessDeductible ?? null,
		adjusterRecommended: row.adjusterRecommended ?? extra.adjusterRecommended ?? null,
		settlementBank: row.settlementBank ?? extra.settlementBank ?? null,
		checklist: row.checklist ?? extra.checklist ?? null,
		attachments: row.attachments ?? extra.attachments ?? [],
		sourceRecordId: asText(row.sourceRecordId ?? row.source_record_id) || null,
		sourceSystem: asText(row.sourceSystem ?? row.source_system) || null,
		importSessionId: asText(row.importSessionId ?? row.import_session_id) || null,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
	};
}

export async function dbGetClaims(agentId?: string, opts?: { limit?: number; offset?: number }) {
	const db = await getQueryDb();
	const filters = agentId ? [eq(claims.agentId, agentId)] : [];
	let query = db
		.select()
		.from(claims)
		.where(filters.length > 0 ? and(...filters) : undefined)
		.orderBy(desc(claims.createdAt))
		.$dynamic();

	if (opts?.limit !== undefined) query = query.limit(opts.limit);
	if (opts?.offset !== undefined) query = query.offset(opts.offset);

	const rows = await query;
	return rows.map((row: Record<string, any>) => hydrateClaimRecord(row)).filter((claim: any) => claim !== null);
}

export interface GetClaimsPagedOptions {
	agentId?: string;
	page?: number;
	pageSize?: number;
	search?: string;
	status?: string;
	sortBy?: string;
	sortDir?: "asc" | "desc";
}

export async function dbGetClaimsPaged(opts: GetClaimsPagedOptions = {}): Promise<PagedResult<any>> {
	const rawDb = await getQueryRawDb();
	const page = Math.max(1, Number(opts.page) || 1);
	const pageSize = Math.max(1, Number(opts.pageSize) || 50);
	const offset = (page - 1) * pageSize;

	const whereClauses: string[] = [];
	const params: any[] = [];

	if (opts.agentId) {
		whereClauses.push("(agent_id = ? OR agent_id IS NULL)");
		params.push(opts.agentId);
	}

	const status = opts.status ? String(opts.status).trim() : "All";
	if (status && status !== "All") {
		const st = status.toLowerCase();
		if (st === "under review") {
			whereClauses.push("LOWER(COALESCE(status, '')) IN ('under review', 'awaiting adjuster', 'in review', 'pending')");
		} else if (st === "submitted") {
			whereClauses.push("LOWER(COALESCE(status, '')) IN ('submitted', 'reported', 'open', 'new')");
		} else if (st === "settled") {
			whereClauses.push("LOWER(COALESCE(status, '')) IN ('settled', 'paid')");
		} else if (st === "closed") {
			whereClauses.push("LOWER(COALESCE(status, '')) IN ('closed', 'completed')");
		} else {
			whereClauses.push("LOWER(COALESCE(status, '')) = ?");
			params.push(st);
		}
	}

	const search = opts.search ? String(opts.search).trim() : "";
	if (search) {
		const cleaned = search.replace(/[^\w\s@-]/gi, '').trim();
		const term = `%${search.toLowerCase()}%`;
		if (cleaned) {
			const tokens = cleaned.match(/[\w@.-]+/g);
			const ftsQuery = tokens && tokens.length > 0 ? tokens.map((p) => `"${p.replace(/"/g, '')}"*`).join(" AND ") : "";
			if (ftsQuery) {
				whereClauses.push(`(
					id IN (
						SELECT id FROM claims_fts WHERE claims_fts MATCH ?
						UNION
						SELECT id FROM claims WHERE LOWER(COALESCE(claim_number, '')) LIKE ? OR LOWER(COALESCE(description, '')) LIKE ?
					)
				)`);
				params.push(ftsQuery, term, term);
			} else {
				whereClauses.push(`(
					LOWER(COALESCE(claim_number, '')) LIKE ?
					OR LOWER(COALESCE(claim_type, '')) LIKE ?
					OR LOWER(COALESCE(description, '')) LIKE ?
					OR LOWER(COALESCE(insurer, '')) LIKE ?
				)`);
				params.push(term, term, term, term);
			}
		} else {
			whereClauses.push(`(
				LOWER(COALESCE(claim_number, '')) LIKE ?
				OR LOWER(COALESCE(claim_type, '')) LIKE ?
				OR LOWER(COALESCE(description, '')) LIKE ?
				OR LOWER(COALESCE(insurer, '')) LIKE ?
			)`);
			params.push(term, term, term, term);
		}
	}

	const whereSql = whereClauses.length > 0 ? "WHERE " + whereClauses.join(" AND ") : "";

	const countSql = `SELECT COUNT(*) as total FROM claims ${whereSql}`;
	const countRes = await rawDb.select(countSql, params);
	const totalCount = Number(countRes?.[0]?.total || countRes?.[0]?.['COUNT(*)']) || 0;

	let orderBySql = "ORDER BY created_at DESC";
	const sortBy = opts.sortBy || "Newest First";
	if (sortBy === "Oldest First") {
		orderBySql = "ORDER BY created_at ASC";
	} else if (sortBy === "Amount High-Low" || sortBy === "Amount: High to Low") {
		orderBySql = "ORDER BY CAST(COALESCE(claim_amount, 0) AS REAL) DESC";
	} else if (sortBy === "Amount Low-High" || sortBy === "Amount: Low to High") {
		orderBySql = "ORDER BY CAST(COALESCE(claim_amount, 0) AS REAL) ASC";
	} else if (sortBy === "Settled High-Low") {
		orderBySql = "ORDER BY CAST(COALESCE(settled_amount, 0) AS REAL) DESC";
	} else if (sortBy === "Settled Low-High") {
		orderBySql = "ORDER BY CAST(COALESCE(settled_amount, 0) AS REAL) ASC";
	} else if (sortBy === "Claim No (A-Z)" || sortBy === "Claim No A-Z") {
		orderBySql = "ORDER BY LOWER(COALESCE(claim_number, '')) ASC";
	} else if (sortBy === "Claim No (Z-A)" || sortBy === "Claim No Z-A") {
		orderBySql = "ORDER BY LOWER(COALESCE(claim_number, '')) DESC";
	} else if (sortBy === "Client (A-Z)" || sortBy === "Client A-Z") {
		orderBySql = "ORDER BY LOWER(COALESCE((SELECT name FROM clients WHERE clients.id = claims.client_id), '')) ASC";
	} else if (sortBy === "Client (Z-A)" || sortBy === "Client Z-A") {
		orderBySql = "ORDER BY LOWER(COALESCE((SELECT name FROM clients WHERE clients.id = claims.client_id), '')) DESC";
	} else if (sortBy === "Status") {
		orderBySql = "ORDER BY LOWER(COALESCE(status, '')) ASC";
	}

	const querySql = `SELECT * FROM claims ${whereSql} ${orderBySql} LIMIT ? OFFSET ?`;
	const queryParams = [...params, pageSize, offset];
	const rawRows = (await rawDb.select(querySql, queryParams)) || [];

	const hydrated = rawRows
		.map((row: Record<string, any>) => hydrateClaimRecord(row))
		.filter((c: any) => c !== null);

	const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
	return {
		items: hydrated,
		totalCount,
		page,
		pageSize,
		totalPages,
	};
}

export async function dbInsertClaim(data: Partial<typeof claims.$inferInsert>) {
	const db = await getQueryDb();
	const normalized = normalizeClaimRecord(data as Record<string, any>);
	const record = {
		id: newId(),
		createdAt: now(),
		updatedAt: now(),
		...normalized,
	};
	const result = await db.insert(claims).values(record).returning();
	return hydrateClaimRecord((result?.[0] as Record<string, any> | undefined) || record);
}

export async function dbUpdateClaim(
	id: string,
	data: Partial<typeof claims.$inferInsert>
) {
	const db = await getQueryDb();
	const normalized = normalizeClaimRecord(data as Record<string, any>);
	const record = {
		...normalized,
		updatedAt: now(),
	};
	const result = await db
		.update(claims)
		.set(record)
		.where(eq(claims.id, id))
		.returning();
	return hydrateClaimRecord((result?.[0] as Record<string, any> | undefined) || { ...record, id });
}

export async function dbDeleteClaim(id: string) {
	const db = await getQueryDb();
	// Hard delete
	return db.delete(claims).where(eq(claims.id, id));
}

// ─── COMMISSIONS ──────────────────────────────────────────────────────────────

export async function dbGetCommissions(agentId?: string, opts?: { limit?: number; offset?: number }) {
	const db = await getQueryDb();
	const filters = agentId ? [eq(commissions.agentId, agentId)] : [];
	let query = db
		.select()
		.from(commissions)
		.where(filters.length > 0 ? and(...filters) : undefined)
		.orderBy(desc(commissions.createdAt))
		.$dynamic();
		
	if (opts?.limit !== undefined) query = query.limit(opts.limit);
	if (opts?.offset !== undefined) query = query.offset(opts.offset);

	return query;
}

export interface GetCommissionsPagedOptions {
	agentId?: string;
	page?: number;
	pageSize?: number;
	search?: string;
	status?: string;
	carrier?: string;
	year?: string;
	sortBy?: string;
	sortDir?: "asc" | "desc";
}

export async function dbGetCommissionsPaged(opts: GetCommissionsPagedOptions = {}): Promise<PagedResult<any>> {
	const rawDb = await getQueryRawDb();
	const page = Math.max(1, Number(opts.page) || 1);
	const pageSize = Math.max(1, Number(opts.pageSize) || 50);
	const offset = (page - 1) * pageSize;

	const whereClauses: string[] = [];
	const params: any[] = [];

	if (opts.agentId) {
		whereClauses.push("(c.agent_id = ? OR c.agent_id IS NULL)");
		params.push(opts.agentId);
	}

	if (opts.year && opts.year !== "All") {
		whereClauses.push("strftime('%Y', COALESCE(c.created_at, c.received_date, p.created_at)) = ?");
		params.push(String(opts.year).trim());
	}

	const status = opts.status ? String(opts.status).trim() : "All";
	if (status && status !== "All") {
		const st = status.toLowerCase();
		if (["received", "settled", "paid"].includes(st)) {
			whereClauses.push("LOWER(COALESCE(c.status, '')) IN ('received', 'settled', 'paid')");
		} else {
			whereClauses.push("LOWER(COALESCE(c.status, 'pending')) NOT IN ('received', 'settled', 'paid')");
		}
	}

	const carrier = opts.carrier ? String(opts.carrier).trim() : "All";
	if (carrier && carrier !== "All") {
		whereClauses.push("(LOWER(COALESCE(p.insurer_name, p.carrier, '')) LIKE ?)");
		params.push(`%${carrier.toLowerCase()}%`);
	}

	const search = opts.search ? String(opts.search).trim() : "";
	if (search) {
		const cleaned = search.replace(/[^\w\s@-]/gi, '').trim();
		const term = `%${search.toLowerCase()}%`;
		if (cleaned) {
			const tokens = cleaned.match(/[\w@.-]+/g);
			const ftsQuery = tokens && tokens.length > 0 ? tokens.map((p) => `"${p.replace(/"/g, '')}"*`).join(" AND ") : "";
			if (ftsQuery) {
				whereClauses.push(`(
					c.id IN (
						SELECT id FROM commissions_fts WHERE commissions_fts MATCH ?
						UNION
						SELECT id FROM commissions WHERE statement_no = ? OR carrier_ref = ? OR source_record_id = ?
					)
				)`);
				params.push(ftsQuery, search, search, search);
			} else {
				whereClauses.push(`(
					LOWER(COALESCE(p.policy_number, p.policy_no, '')) LIKE ?
					OR LOWER(COALESCE(p.carrier_policy_no, '')) LIKE ?
					OR LOWER(COALESCE(p.client_name, '')) LIKE ?
					OR LOWER(COALESCE(p.insurer_name, p.carrier, '')) LIKE ?
					OR LOWER(COALESCE(c.carrier_ref, '')) LIKE ?
					OR LOWER(COALESCE(c.statement_no, '')) LIKE ?
					OR LOWER(COALESCE(c.source_record_id, '')) LIKE ?
				)`);
				params.push(term, term, term, term, term, term, term);
			}
		} else {
			whereClauses.push(`(
				LOWER(COALESCE(p.policy_number, p.policy_no, '')) LIKE ?
				OR LOWER(COALESCE(p.carrier_policy_no, '')) LIKE ?
				OR LOWER(COALESCE(p.client_name, '')) LIKE ?
				OR LOWER(COALESCE(p.insurer_name, p.carrier, '')) LIKE ?
				OR LOWER(COALESCE(c.carrier_ref, '')) LIKE ?
				OR LOWER(COALESCE(c.statement_no, '')) LIKE ?
				OR LOWER(COALESCE(c.source_record_id, '')) LIKE ?
			)`);
			params.push(term, term, term, term, term, term, term);
		}
	}

	const whereSql = whereClauses.length > 0 ? "WHERE " + whereClauses.join(" AND ") : "";

	// 1. Total Count Query (Omit expensive LEFT JOIN policies unless search criteria explicitly filters policy fields)
	const requiresPolicyJoin = whereSql.includes("p.");
	const countJoinSql = requiresPolicyJoin ? "LEFT JOIN policies p ON c.policy_id = p.id" : "";
	const countSql = `
		SELECT COUNT(*) as total 
		FROM commissions c 
		${countJoinSql}
		${whereSql}
	`;
	const countRes = await rawDb.select(countSql, params);
	const totalCount = Number(countRes?.[0]?.total || countRes?.[0]?.['COUNT(*)'] || countRes?.[0]?.['count(*)'] || Object.values(countRes?.[0] || {})[0]) || 0;

	// 2. Order By
	let orderBySql = "ORDER BY c.created_at DESC";
	const sortBy = opts.sortBy || "Newest First";
	if (sortBy === "Oldest First") {
		orderBySql = "ORDER BY c.created_at ASC";
	} else if (sortBy === "Commission High-Low" || sortBy === "Commission: High to Low" || sortBy === "Commission: Descending") {
		orderBySql = "ORDER BY CAST(COALESCE(c.amount, 0) AS REAL) DESC";
	} else if (sortBy === "Commission Low-High" || sortBy === "Commission: Low to High" || sortBy === "Commission: Ascending") {
		orderBySql = "ORDER BY CAST(COALESCE(c.amount, 0) AS REAL) ASC";
	} else if (sortBy === "Policy Ref A-Z") {
		orderBySql = "ORDER BY LOWER(COALESCE(p.policy_number, p.policy_no, '')) ASC";
	}

	// 3. Paginated Rows Query
	const querySql = `
		SELECT c.*, 
			   p.policy_number, p.carrier_policy_no, p.client_name, p.policy_type,
			   COALESCE(p.insurer_name, p.carrier, '') as carrier_name,
			   COALESCE(p.premium, p.premium_amount, 0) as gross_premium
		FROM commissions c
		LEFT JOIN policies p ON c.policy_id = p.id
		${whereSql}
		${orderBySql}
		LIMIT ? OFFSET ?
	`;
	const queryParams = [...params, pageSize, offset];
	const rawRows = (await rawDb.select(querySql, queryParams)) || [];

	const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
	return {
		items: rawRows.map((r: any) => mapCommissionRow(r)),
		totalCount,
		page,
		pageSize,
		totalPages,
	};
}

export async function dbInsertCommission(
	data: Partial<typeof commissions.$inferInsert>,
	dbOverride?: any
) {
	const db = dbOverride || await getQueryDb();
	const validClientId = await sanitizeForeignKeyClientId(db, data.clientId);
	const record = {
		id: newId(),
		createdAt: now(),
		updatedAt: now(),
		...data,
		clientId: validClientId,
	};
	const result = await db.insert(commissions).values(record).returning();
	return result[0] || record;
}

export async function dbUpdateCommission(
	id: string,
	data: Partial<typeof commissions.$inferInsert> & Record<string, any>
) {
	const db = await getQueryDb();
	const cleanData: Record<string, any> = {
		updatedAt: now(),
	};
	if (data.agentId !== undefined) cleanData.agentId = data.agentId;
	if (data.agencyId !== undefined) cleanData.agencyId = data.agencyId;
	if (data.policyId !== undefined) cleanData.policyId = data.policyId;
	if (data.clientId !== undefined) cleanData.clientId = data.clientId;
	if (data.amount !== undefined) cleanData.amount = Number(data.amount) || 0;
	if (data.percentage !== undefined) cleanData.percentage = Number(data.percentage) || 0;
	if (data.status !== undefined) cleanData.status = data.status;
	if (data.expectedDate !== undefined) cleanData.expectedDate = data.expectedDate;
	if (data.receivedDate !== undefined) cleanData.receivedDate = data.receivedDate;
	if (data.sourceRecordId !== undefined) cleanData.sourceRecordId = data.sourceRecordId;
	if (data.source_record_id !== undefined) cleanData.sourceRecordId = data.source_record_id;
	if (data.sourceSystem !== undefined) cleanData.sourceSystem = data.sourceSystem;
	if (data.source_system !== undefined) cleanData.sourceSystem = data.source_system;
	if (data.importSessionId !== undefined) cleanData.importSessionId = data.importSessionId;

	const result = await db
		.update(commissions)
		.set(cleanData)
		.where(eq(commissions.id, id))
		.returning();
	return result[0];
}

export async function dbDeleteCommission(id: string) {
	const db = await getQueryDb();
	// Hard delete
	return db.delete(commissions).where(eq(commissions.id, id));
}

// ─── FOLLOWUPS ────────────────────────────────────────────────────────────────

export async function dbGetFollowups(agentId?: string, opts?: { limit?: number; offset?: number }) {
	const db = await getQueryDb();
	const filters = agentId ? [eq(followups.agentId, agentId)] : [];
	let query = db
		.select()
		.from(followups)
		.where(filters.length > 0 ? and(...filters) : undefined)
		.orderBy(desc(followups.createdAt))
		.$dynamic();

	if (opts?.limit !== undefined) query = query.limit(opts.limit);
	if (opts?.offset !== undefined) query = query.offset(opts.offset);

	return query;
}

export interface GetFollowupsPagedOptions {
	agentId?: string;
	page?: number;
	pageSize?: number;
	search?: string;
	status?: string;
	sortBy?: string;
	sortDir?: "asc" | "desc";
}

export async function dbGetFollowupsPaged(opts: GetFollowupsPagedOptions = {}): Promise<PagedResult<any>> {
	const rawDb = await getQueryRawDb();
	const page = Math.max(1, Number(opts.page) || 1);
	const pageSize = Math.max(1, Number(opts.pageSize) || 50);
	const offset = (page - 1) * pageSize;

	const whereClauses: string[] = [];
	const params: any[] = [];

	if (opts.agentId) {
		whereClauses.push("(f.agent_id = ? OR f.agent_id IS NULL)");
		params.push(opts.agentId);
	}

	const status = opts.status ? String(opts.status).trim() : "All";
	if (status && status !== "All") {
		const st = status.toLowerCase();
		if (st === "done" || st === "completed") {
			whereClauses.push("(LOWER(COALESCE(f.status, '')) IN ('done', 'completed'))");
		} else if (st === "today") {
			whereClauses.push("(date(f.due_date) = date('now', 'localtime') AND LOWER(COALESCE(f.status, 'pending')) NOT IN ('done', 'completed'))");
		} else if (st === "overdue") {
			whereClauses.push("(date(f.due_date) < date('now', 'localtime') AND LOWER(COALESCE(f.status, 'pending')) NOT IN ('done', 'completed'))");
		} else if (st === "pending") {
			whereClauses.push("(date(f.due_date) >= date('now', 'localtime') AND LOWER(COALESCE(f.status, 'pending')) NOT IN ('done', 'completed'))");
		}
	}

	const search = opts.search ? String(opts.search).trim() : "";
	if (search) {
		const cleaned = search.replace(/[^\w\s@-]/gi, '').trim();
		const term = `%${search.toLowerCase()}%`;
		if (cleaned) {
			const tokens = cleaned.match(/[\w@.-]+/g);
			const ftsQuery = tokens && tokens.length > 0 ? tokens.map((p) => `"${p.replace(/"/g, '')}"*`).join(" AND ") : "";
			if (ftsQuery) {
				whereClauses.push(`(
					f.id IN (
						SELECT id FROM followups_fts WHERE followups_fts MATCH ?
					)
				)`);
				params.push(ftsQuery);
			} else {
				whereClauses.push(`(
					LOWER(COALESCE(f.title, '')) LIKE ?
					OR LOWER(COALESCE(f.notes, '')) LIKE ?
					OR LOWER(COALESCE(c.name, '')) LIKE ?
					OR LOWER(COALESCE(c.phone, '')) LIKE ?
					OR LOWER(COALESCE(c.client_number, '')) LIKE ?
				)`);
				params.push(term, term, term, term, term);
			}
		} else {
			whereClauses.push(`(
				LOWER(COALESCE(f.title, '')) LIKE ?
				OR LOWER(COALESCE(f.notes, '')) LIKE ?
				OR LOWER(COALESCE(c.name, '')) LIKE ?
				OR LOWER(COALESCE(c.phone, '')) LIKE ?
				OR LOWER(COALESCE(c.client_number, '')) LIKE ?
			)`);
			params.push(term, term, term, term, term);
		}
	}

	const whereSql = whereClauses.length > 0 ? "WHERE " + whereClauses.join(" AND ") : "";

	const countSql = `
		SELECT COUNT(*) as total 
		FROM followups f 
		LEFT JOIN clients c ON f.client_id = c.id 
		${whereSql}
	`;
	const countRes = await rawDb.select(countSql, params);
	const totalCount = Number(countRes?.[0]?.total || countRes?.[0]?.['COUNT(*)']) || 0;

	let orderBySql = "ORDER BY f.created_at DESC";
	const sortBy = opts.sortBy || "Earliest Due";
	if (sortBy === "Earliest Due" || sortBy === "Due Date (Earliest)" || sortBy === "Due Date Soonest") {
		orderBySql = "ORDER BY CASE WHEN LOWER(COALESCE(f.status, '')) IN ('done', 'completed') THEN 1 ELSE 0 END ASC, date(COALESCE(f.due_date, '9999-12-31')) ASC";
	} else if (sortBy === "Latest Due" || sortBy === "Due Date (Latest)") {
		orderBySql = "ORDER BY CASE WHEN LOWER(COALESCE(f.status, '')) IN ('done', 'completed') THEN 1 ELSE 0 END ASC, date(COALESCE(f.due_date, '1970-01-01')) DESC";
	} else if (sortBy === "Client Name (A-Z)") {
		orderBySql = "ORDER BY LOWER(COALESCE(c.name, '')) ASC";
	} else if (sortBy === "Priority (High-Low)") {
		orderBySql = "ORDER BY CASE WHEN f.priority = 'High' THEN 1 WHEN f.priority = 'Medium' THEN 2 WHEN f.priority = 'Low' THEN 3 ELSE 4 END ASC";
	} else if (sortBy === "Oldest First") {
		orderBySql = "ORDER BY f.created_at ASC";
	} else if (sortBy === "Newest First") {
		orderBySql = "ORDER BY f.created_at DESC";
	}

	const querySql = `
		SELECT f.*, c.name as client_name, c.client_number, c.phone as client_phone
		FROM followups f
		LEFT JOIN clients c ON f.client_id = c.id
		${whereSql}
		${orderBySql}
		LIMIT ? OFFSET ?
	`;
	const rawRows = (await rawDb.select(querySql, [...params, pageSize, offset])) || [];

	const hydrated = rawRows.map((r: any) => {
		const mapped = mapDbRow(r, 'followup');
		const statusStr = String(r.status || "").trim().toLowerCase();
		return {
			...mapped,
			clientId: r.clientId ?? r.client_id,
			policyId: r.policyId ?? r.policy_id ?? null,
			dueDate: r.dueDate ?? r.due_date,
			type: r.type || r.title || "Other",
			note: r.note || r.notes || "",
			notes: r.notes || r.note || "",
			priority: r.priority || "Medium",
			done: Boolean(r.done || statusStr === "done" || statusStr === "completed"),
			clientName: r.client_name || r.clientName,
			clientNumber: r.client_number || r.clientNumber,
			clientPhone: r.client_phone || r.clientPhone,
		};
	});

	const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
	return {
		items: hydrated,
		totalCount,
		page,
		pageSize,
		totalPages,
	};
}

export async function dbInsertFollowup(
	data: Partial<typeof followups.$inferInsert>
) {
	const db = await getQueryDb();
	const record = {
		id: newId(),
		createdAt: now(),
		updatedAt: now(),
		...data,
		clientId: asText(data.clientId ?? (data as any).client_id) || "",
		policyId: asText(data.policyId ?? (data as any).policy_id) || null,
	};
	const result = await db.insert(followups).values(record as any).returning();

	void dbInsertAuditLog({
		actionType: "FOLLOWUP_CREATED",
		entityType: "FOLLOWUP",
		entityId: record.id,
		metadata: {
			clientId: record.clientId,
			title: record.title,
			dueDate: (record as any).dueDate || (record as any).due_date,
			status: record.status,
			priority: (record as any).priority,
		},
	});

	return result[0];
}

export async function dbUpdateFollowup(
	id: string,
	data: Partial<typeof followups.$inferInsert>
) {
	const db = await getQueryDb();
	const record = {
		...data,
		updatedAt: now(),
	};
	const result = await db
		.update(followups)
		.set(record)
		.where(eq(followups.id, id))
		.returning();

	void dbInsertAuditLog({
		actionType: "FOLLOWUP_UPDATED",
		entityType: "FOLLOWUP",
		entityId: id,
		metadata: {
			status: record.status,
			title: record.title,
			dueDate: (record as any).dueDate || (record as any).due_date,
			updatedFields: Object.keys(data),
		},
	});

	return result[0];
}

export async function dbDeleteFollowup(id: string) {
	const db = await getQueryDb();
	const cleanId = String(id || "").trim();
	if (!cleanId) return null;

	const existing = await db.select().from(followups).where(eq(followups.id, cleanId)).limit(1).catch(() => []);
	const target = existing?.[0];

	// Hard delete
	const res = await db.delete(followups).where(eq(followups.id, cleanId));

	void dbInsertAuditLog({
		actionType: "FOLLOWUP_DELETED",
		entityType: "FOLLOWUP",
		entityId: cleanId,
		metadata: {
			clientId: target?.clientId,
			title: target?.title,
			status: target?.status,
		},
	});

	return res;
}

// ─── QUOTE DRAFTS ─────────────────────────────────────────────────────────────

export async function dbGetQuoteDrafts(agentId?: string, opts?: { limit?: number; offset?: number }) {
	const db = await getQueryDb();
	const filters = agentId ? [eq(quoteDrafts.agentId, agentId)] : [];
	let query = db
		.select()
		.from(quoteDrafts)
		.where(filters.length > 0 ? and(...filters) : undefined)
		.orderBy(desc(quoteDrafts.createdAt))
		.$dynamic();
		
	if (opts?.limit !== undefined) query = query.limit(opts.limit);
	if (opts?.offset !== undefined) query = query.offset(opts.offset);

	const rows = await query;

	const hydrated = await Promise.all(
		rows.map(async (row: Record<string, any>) => {
			const draft = hydrateQuoteDraftRecord(row);
			if (!draft) return null;
			return await attachQuoteChildren(db, draft);
		})
	);

	return hydrated.filter((row: any) => row !== null);
}

export async function dbGetQuoteDraftById(idOrRef: string) {
	if (!idOrRef || typeof idOrRef !== "string") return null;
	const clean = idOrRef.trim();
	if (!clean) return null;
	const db = await getQueryDb();
	const rows = await db
		.select()
		.from(quoteDrafts)
		.where(or(eq(quoteDrafts.id, clean), eq(quoteDrafts.quoteRef, clean)))
		.limit(1);
	if (!rows || rows.length === 0) return null;
	const hydrated = hydrateQuoteDraftRecord(rows[0]);
	if (!hydrated) return null;
	return await attachQuoteChildren(db, hydrated);
}

export interface GetQuotesPagedOptions {
	agentId?: string;
	page?: number;
	pageSize?: number;
	search?: string;
	status?: string;
	sortBy?: string;
	sortDir?: "asc" | "desc";
}

export async function dbGetQuoteDraftsPaged(opts: GetQuotesPagedOptions = {}): Promise<PagedResult<any>> {
	const rawDb = await getQueryRawDb();
	const page = Math.max(1, Number(opts.page) || 1);
	const pageSize = Math.max(1, Number(opts.pageSize) || 50);
	const offset = (page - 1) * pageSize;

	const whereClauses: string[] = [];
	const params: any[] = [];

	if (opts.agentId) {
		whereClauses.push("(agent_id = ? OR agent_id IS NULL)");
		params.push(opts.agentId);
	}

	const status = opts.status ? String(opts.status).trim() : "All";
	if (status && status !== "All") {
		whereClauses.push("LOWER(COALESCE(status, '')) = ?");
		params.push(status.toLowerCase());
	}

	const search = opts.search ? String(opts.search).trim() : "";
	if (search) {
		const cleaned = search.replace(/[^\w\s@-]/gi, '').trim();
		const term = `%${search.toLowerCase()}%`;
		if (cleaned) {
			const tokens = cleaned.match(/[\w@.-]+/g);
			const ftsQuery = tokens && tokens.length > 0 ? tokens.map((p) => `"${p.replace(/"/g, '')}"*`).join(" AND ") : "";
			if (ftsQuery) {
				whereClauses.push(`(
					id IN (
						SELECT id FROM quotes_fts WHERE quotes_fts MATCH ?
						UNION
						SELECT id FROM quote_drafts WHERE quote_ref = ?
					)
				)`);
				params.push(ftsQuery, search);
			} else {
				whereClauses.push(`(
					LOWER(COALESCE(quote_ref, '')) LIKE ?
					OR LOWER(COALESCE(client_name, '')) LIKE ?
					OR LOWER(COALESCE(policy_type, '')) LIKE ?
				)`);
				params.push(term, term, term);
			}
		} else {
			whereClauses.push(`(
				LOWER(COALESCE(quote_ref, '')) LIKE ?
				OR LOWER(COALESCE(client_name, '')) LIKE ?
				OR LOWER(COALESCE(policy_type, '')) LIKE ?
			)`);
			params.push(term, term, term);
		}
	}

	const whereSql = whereClauses.length > 0 ? "WHERE " + whereClauses.join(" AND ") : "";

	const countSql = `SELECT COUNT(*) as total FROM quote_drafts ${whereSql}`;
	const countRes = await rawDb.select(countSql, params);
	const totalCount = Number(countRes?.[0]?.total || countRes?.[0]?.['COUNT(*)']) || 0;

	let orderBySql = "ORDER BY created_at DESC";
	const sortBy = opts.sortBy || "Newest First";
	if (sortBy === "Oldest First") {
		orderBySql = "ORDER BY created_at ASC";
	} else if (sortBy === "Premium: High to Low" || sortBy === "Premium High-Low" || sortBy === "Premium (High to Low)" || sortBy === "Premium: Descending") {
		orderBySql = "ORDER BY CAST(COALESCE(premium, 0) AS REAL) DESC";
	} else if (sortBy === "Premium: Low to High" || sortBy === "Premium Low-High" || sortBy === "Premium (Low to High)" || sortBy === "Premium: Ascending") {
		orderBySql = "ORDER BY CAST(COALESCE(premium, 0) AS REAL) ASC";
	} else if (sortBy === "Client Name A-Z" || sortBy === "Client: Ascending") {
		orderBySql = "ORDER BY LOWER(COALESCE(client_name, '')) ASC";
	} else if (sortBy === "Quote Ref A-Z") {
		orderBySql = "ORDER BY LOWER(COALESCE(quote_ref, '')) ASC";
	}

	const querySql = `SELECT * FROM quote_drafts ${whereSql} ${orderBySql} LIMIT ? OFFSET ?`;
	const rawRows = (await rawDb.select(querySql, [...params, pageSize, offset])) || [];

	const hydrated = rawRows
		.map((row: Record<string, any>) => hydrateQuoteDraftRecord(row))
		.filter((q: any) => q !== null);

	const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
	return {
		items: hydrated.filter(Boolean),
		totalCount,
		page,
		pageSize,
		totalPages,
	};
}

export async function dbGetSavedQuotes(agentId?: string, opts?: { limit?: number; offset?: number }) {
	const [draftRows, clientRows] = await Promise.all([
		dbGetQuoteDrafts(agentId, opts),
		dbGetClients(agentId), // Clients intentionally not paginated here since we need full lookup map
	]);
	const clientsById = new Map(
		(clientRows ?? [])
			.filter((client: any) => client && client.id != null)
			.map((client: any) => [String(client.id), client])
	);

	return (draftRows ?? []).map((row: Record<string, any>) => {
		const client: any = row.clientId != null ? clientsById.get(String(row.clientId)) : null;
		const quoteData = row.quoteData && typeof row.quoteData === "object" ? row.quoteData : null;
		const setup = quoteData && typeof quoteData === "object" ? quoteData.setup ?? null : null;
		const policySection = quoteData?.policy && typeof quoteData.policy === "object" ? quoteData.policy : null;
		const selectedCarrierLabel = normalizeCarrierLabel(row.carriers) || normalizeCarrierLabel(setup?.carriers) || null;
		const quoteRef =
			asText(row.quoteRef || row.quote_ref) ||
			asText(row.refNum || row.ref_num) ||
			asText(setup?.refNum) ||
			asText(row.quoteData?.quoteRef) ||
			asText(row.quoteData?.refNum) ||
			asText(row.quoteData?.setup?.refNum) ||
			asText(quoteData?.quoteRef) ||
			null;
		const clientName =
			asText(row.clientName) ||
			asText(policySection?.clientName) ||
			asText(client?.displayName) ||
			asText(client?.name) ||
			asText(client?.fullName) ||
			null;
		const clientPhone =
			asText(row.clientPhone) ||
			asText(row.client_phone) ||
			asText(setup?.clientPhone) ||
			asText(setup?.phone) ||
			asText(quoteData?.clientPhone) ||
			asText(policySection?.clientPhone) ||
			asText(client?.phone) ||
			asText(client?.alternatePhone) ||
			asText(client?.whatsapp) ||
			null;
		const boundPolicyId = row.boundPolicyId || row.bound_policy_id || quoteData?.boundPolicyId || null;
		const status = normalizeQuoteStatus(row.status || quoteData?.status, boundPolicyId);
		const isBound = status === "Bound";
		const explicitCarrier =
			asText(quoteData?.selectedCarrier?.name) ||
			asText(quoteData?.selectedCarrier?.carrier) ||
			asText(quoteData?.winningQuote?.name) ||
			asText(quoteData?.winningQuote?.carrier) ||
			asText(row.carrier) ||
			asText(row.carriers && typeof row.carriers === "string" && !row.carriers.startsWith("[") && !row.carriers.startsWith("{") ? row.carriers : null) ||
			null;

		const setupCarriersCount = Array.isArray(setup?.carriers)
			? setup.carriers.filter((c: any) => c && c.enabled !== false).length
			: Array.isArray(row.carriers)
				? (parseJsonValue(row.carriers) as any[])?.filter?.((c: any) => c && c.enabled !== false)?.length || 0
				: 0;

		const insurer =
			(isBound ? (explicitCarrier || selectedCarrierLabel || asText(row.insurer) || asText(row.carrier) || asText(policySection?.insurer)) : null) ||
			explicitCarrier ||
			(setupCarriersCount > 1 ? `${setupCarriersCount} Carriers Quoting` : (setupCarriersCount === 1 ? selectedCarrierLabel : null)) ||
			null;

		const premium =
			asNumber(row.grossPremium) ??
			asNumber(row.netPremium) ??
			asNumber(row.premiumAmount) ??
			asNumber(row.totalDue) ??
			asNumber(row.premium) ??
			asNumber(row.annualPremium) ??
			asNumber(quoteData?.annualPremium) ??
			asNumber(quoteData?.grossPremium) ??
			asNumber(quoteData?.netPremium) ??
			asNumber(quoteData?.totalDue) ??
			asNumber(quoteData?.pricing?.annual) ??
			asNumber(quoteData?.pricing?.grossPremium) ??
			asNumber(quoteData?.pricing?.premium) ??
			asNumber(quoteData?.policy?.annualPremium) ??
			asNumber(quoteData?.policy?.premium) ??
			asNumber(quoteData?.selectedCarrier?.annual) ??
			asNumber(quoteData?.winningQuote?.annual) ??
			(Array.isArray(quoteData?.results) && quoteData.results[0] ? asNumber(quoteData.results[0].annual ?? (quoteData.results[0].monthly ? Number(quoteData.results[0].monthly) * 12 : null)) : null) ??
			null;

		return {
			...row,
			quoteRef,
			boundPolicyId,
			clientName,
			clientPhone,
			insurer,
			premium,
			status,
			lineType: row.policyType || quoteData?.policyType || setup?.policyType || policySection?.policyType || null,
			policyType: row.policyType || quoteData?.policyType || setup?.policyType || policySection?.policyType || null,
			quoteData: quoteData || row.quoteData || null,
			createdAt: row.createdAt ?? row.created_at,
			updatedAt: row.updatedAt ?? row.updated_at,
		};
	});
}

function extractPersistedQuoteRef(row: Record<string, any>) {
	return (
		asText(row.quoteRef || row.quote_ref) ||
		asText(row.refNum || row.ref_num) ||
		asText(row.quoteData?.quoteRef) ||
		asText(row.quoteData?.refNum) ||
		asText(row.quoteData?.setup?.refNum) ||
		asText(row.quoteData?.setup?.quoteRef) ||
		asText(row.data?.quoteRef) ||
		asText(row.data?.refNum) ||
		asText(row.data?.setup?.refNum) ||
		asText(row.data?.setup?.quoteRef) ||
		asText(row.data?.quoteData?.quoteRef) ||
		asText(row.data?.quoteData?.setup?.refNum) ||
		null
	);
}

export async function dbGetPersistedQuoteRefs(agentId?: string) {
	const rawDb = await getQueryRawDb();
	const refs = new Set<string>();

	try {
		// 1. Fetch quote refs from quote_drafts (only the ref columns, fast and indexed)
		const draftQuery = agentId
			? "SELECT quote_ref FROM quote_drafts WHERE (agent_id = ? OR agent_id IS NULL) ORDER BY rowid DESC LIMIT 200"
			: "SELECT quote_ref FROM quote_drafts WHERE quote_ref IS NOT NULL AND quote_ref != '' ORDER BY rowid DESC LIMIT 200";
		const draftRows = (await rawDb.select(draftQuery, agentId ? [agentId] : [])) || [];
		for (const row of draftRows) {
			const qRef = asText(row.quote_ref || row.quoteRef);
			if (qRef) refs.add(qRef);
		}

		// 2. Fetch quote refs from policies (only policies that actually have a quote_ref or QUO- reference)
		const policyQuery = `
			SELECT quote_ref, data FROM policies 
			WHERE (quote_ref IS NOT NULL AND quote_ref != '') 
			   OR (data LIKE '%QUO-%')
			ORDER BY rowid DESC LIMIT 100
		`;
		const policyRows = (await rawDb.select(policyQuery)) || [];
		for (const row of policyRows) {
			const qRef = asText(row.quote_ref || row.quoteRef);
			if (qRef) refs.add(qRef);
			if (row.data) {
				const parsed = safeParseJson(row.data);
				if (parsed && typeof parsed === "object") {
					const polRef = extractPersistedQuoteRef(parsed);
					if (polRef) refs.add(polRef);
					const notes = asText(parsed.notes);
					const noteMatch = notes.match(/Ref:\s*([A-Za-z0-9_-]+)/i);
					if (noteMatch?.[1]) {
						const baseRef = noteMatch[1].replace(/-[A-Za-z]+$/, "");
						if (baseRef) refs.add(baseRef);
						refs.add(noteMatch[1]);
					}
					const txnId = asText(parsed.carrierTxnId);
					if (txnId.startsWith("QUO-")) {
						const baseRef = txnId.replace(/-[A-Za-z]+$/, "");
						if (baseRef) refs.add(baseRef);
						refs.add(txnId);
					}
				}
			}
		}
	} catch (err) {
		console.warn("[dbGetPersistedQuoteRefs] Fast SQLite query notice:", err);
	}

	return Array.from(refs);
}

export async function dbGetNextQuoteReference(series = {}, regionCode = "", agentId?: string) {
	const usedRefs = await dbGetPersistedQuoteRefs(agentId);
	return nextAvailableForSeries(series, regionCode, usedRefs);
}

export async function dbInsertQuoteDraft(
	data: Partial<typeof quoteDrafts.$inferInsert>
) {
	const db = await getQueryDb();
	const normalized = normalizeQuoteDraftRecord(data as Record<string, any>);
	const recordId = data.id || normalized.id || newId();
	const record = {
		...normalized,
		id: recordId,
		createdAt: normalized.createdAt || now(),
		updatedAt: now(),
	};
	record.id = recordId;

	try {
		const result = await db
			.insert(quoteDrafts)
			.values(record)
			.onConflictDoUpdate({
				target: quoteDrafts.id,
				set: {
					...record,
					updatedAt: now(),
				},
			})
			.returning();
		await syncPolicyChildren(db, null, recordId, { ...data, ...record });
		const row = result?.[0] as Record<string, any> | undefined;
		if (row) {
			const hydrated = hydrateQuoteDraftRecord(row);
			return await attachQuoteChildren(db, hydrated);
		}
	} catch (insertErr) {
		console.warn("[dbInsertQuoteDraft] insert/upsert warning, falling back to update", insertErr);
		try {
			return await dbUpdateQuoteDraft(recordId, record);
		} catch (updateErr) {
			console.error("[dbInsertQuoteDraft] fallback update also failed", updateErr);
		}
	}

	const fallback = await db
		.select()
		.from(quoteDrafts)
		.where(eq(quoteDrafts.id, record.id));
	const savedRow = fallback[0] as Record<string, any> | undefined;
	if (!savedRow) {
		const hydrated = hydrateQuoteDraftRecord(record);
		return await attachQuoteChildren(db, hydrated);
	}
	const hydrated = hydrateQuoteDraftRecord(savedRow);
	return await attachQuoteChildren(db, hydrated);
}

export async function dbUpdateQuoteDraft(
	id: string,
	data: Partial<Record<string, any>>
) {
	const db = await getQueryDb();
	const existingRows = await db
		.select()
		.from(quoteDrafts)
		.where(eq(quoteDrafts.id, id))
		.limit(1);

	const existing = existingRows?.[0] as Record<string, any> | undefined;
	if (!existing) {
		console.warn(`[dbUpdateQuoteDraft] Draft ${id} not found in SQLite, skipping update.`);
		return null;
	}

	const mergedInput = {
		...existing,
		...data,
		id,
		updatedAt: now(),
	};

	const normalized = normalizeQuoteDraftRecord(mergedInput);
	const record = {
		...normalized,
		updatedAt: now(),
	};
	delete record.id;

	await db
		.update(quoteDrafts)
		.set(record)
		.where(eq(quoteDrafts.id, id));

	await syncPolicyChildren(db, null, id, { ...existing, ...data, ...normalized });

	const fallback = await db
		.select()
		.from(quoteDrafts)
		.where(eq(quoteDrafts.id, id));
	const savedRow = fallback[0] as Record<string, any> | undefined;
	if (!savedRow) {
		throw new Error("Failed to persist quote draft update");
	}
	const hydrated = hydrateQuoteDraftRecord(savedRow);
	return await attachQuoteChildren(db, hydrated);
}

export async function dbDeleteQuoteDraft(id: string) {
	const db = await getQueryDb();
	// Audit Compliance Guard: Bound quotes are legal policy inception records and cannot be deleted
	const existing = await db
		.select()
		.from(quoteDrafts)
		.where(eq(quoteDrafts.id, id))
		.limit(1);

	if (existing.length > 0) {
		const row = existing[0];
		const status = String(row.status || "").toLowerCase().trim();
		if (status === "bound") {
			console.warn(`[Audit Guard] Blocked deletion of bound quote draft ${id}`);
			return null;
		}
		try {
			const parsed = typeof row.data === "string" ? JSON.parse(row.data) : row.data;
			if (String(parsed?.status || "").toLowerCase().trim() === "bound" || parsed?.boundPolicyId) {
				console.warn(`[Audit Guard] Blocked deletion of bound quote draft ${id}`);
				return null;
			}
		} catch {}
	}

	// Clean up child tables
	try {
		await db.delete(policyDrivers).where(eq(policyDrivers.quoteId, id));
		await db.delete(policyVehicles).where(eq(policyVehicles.quoteId, id));
		await db.delete(policyBuildings).where(eq(policyBuildings.quoteId, id));
		await db.delete(policyMembers).where(eq(policyMembers.quoteId, id));
		await db.delete(policyIncidents).where(eq(policyIncidents.quoteId, id));
		await db.delete(policyCoverages).where(eq(policyCoverages.quoteId, id));
	} catch (cleanupErr) {
		console.warn("[dbDeleteQuoteDraft] non-fatal child cleanup warning:", cleanupErr);
	}

	// Hard delete permitted for un-bound drafts only
	const res = await db.delete(quoteDrafts).where(eq(quoteDrafts.id, id));

	void dbInsertAuditLog({
		actionType: "QUOTE_DRAFT_DELETED",
		entityType: "QUOTE",
		entityId: id,
		metadata: {
			clientId: existing?.[0]?.clientId,
			quoteRef: existing?.[0]?.quoteRef,
			policyType: existing?.[0]?.policyType,
		},
	});

	return res;
}

// ─── AI DOCUMENTS ─────────────────────────────────────────────────────────────

export async function dbGetAiDocuments(agentId?: string) {
	const db = await getQueryDb();
	const filters = agentId ? [eq(aiDocuments.agentId, agentId)] : [];
	return db
		.select()
		.from(aiDocuments)
		.where(filters.length > 0 ? and(...filters) : undefined)
		.orderBy(desc(aiDocuments.createdAt));
}

export async function dbInsertAiDocument(
	data: Partial<typeof aiDocuments.$inferInsert>
) {
	const db = await getQueryDb();
	const ts = now();
	const record = {
		id: data.id || newId(),
		agentId: data.agentId ?? null,
		agencyId: data.agencyId ?? null,
		clientId: data.clientId ?? null,
		policyId: data.policyId ?? null,
		leadId: data.leadId ?? null,
		documentType: data.documentType || (data as any).fileType || "POLICY_DOCUMENT",
		title: data.title || (data as any).filename || "Untitled Document",
		content: data.content || "{}",
		status: data.status || "Completed",
		createdAt: data.createdAt || ts,
		updatedAt: ts,
	};
	const result = await db
		.insert(aiDocuments)
		.values(record)
		.onConflictDoUpdate({
			target: aiDocuments.id,
			set: {
				documentType: record.documentType,
				title: record.title,
				content: record.content,
				status: record.status,
				leadId: record.leadId,
				clientId: record.clientId,
				policyId: record.policyId,
				updatedAt: ts,
			},
		})
		.returning();

	void dbInsertAuditLog({
		actionType: "AI_DOCUMENT_CREATED",
		entityType: "AI_DOCUMENT",
		entityId: record.id,
		metadata: {
			title: record.title,
			documentType: record.documentType,
			status: record.status,
			clientId: record.clientId,
			policyId: record.policyId,
		},
	});

	return result[0];
}

export const dbCreateAiDocument = dbInsertAiDocument;

export async function dbUpdateAiDocument(
	id: string,
	data: Partial<typeof aiDocuments.$inferInsert>
) {
	const db = await getQueryDb();
	const record = {
		...data,
		updatedAt: now(),
	};
	const result = await db
		.update(aiDocuments)
		.set(record)
		.where(eq(aiDocuments.id, id))
		.returning();

	void dbInsertAuditLog({
		actionType: "AI_DOCUMENT_UPDATED",
		entityType: "AI_DOCUMENT",
		entityId: id,
		metadata: {
			title: (data as any).title,
			status: (data as any).status,
			updatedFields: Object.keys(data),
		},
	});

	return result[0];
}

export async function dbDeleteAiDocument(id: string) {
	const db = await getQueryDb();
	const cleanId = String(id || "").trim();
	if (!cleanId) return null;

	const existing = await db.select().from(aiDocuments).where(eq(aiDocuments.id, cleanId)).limit(1).catch(() => []);
	const target = existing?.[0];

	// Hard delete
	const res = await db.delete(aiDocuments).where(eq(aiDocuments.id, cleanId));

	void dbInsertAuditLog({
		actionType: "AI_DOCUMENT_DELETED",
		entityType: "AI_DOCUMENT",
		entityId: cleanId,
		metadata: {
			title: target?.title,
			documentType: target?.documentType,
			clientId: target?.clientId,
		},
	});

	return res;
}

export async function dbInsertParserRun(
	data: Partial<typeof aiParserRuns.$inferInsert>
) {
	const db = await getQueryDb();
	const record = {
		id: newId(),
		startedAt: now(),
		...data,
	};
	const result = await db.insert(aiParserRuns).values(record).returning();
	return result[0];
}

export async function dbInsertExtractedFields(
	fields: Partial<typeof aiExtractedFields.$inferInsert>[]
) {
	if (!fields.length) return [];
	const db = await getQueryDb();
	const records = fields.map(f => ({
		id: newId(),
		createdAt: now(),
		updatedAt: now(),
		...f,
	}));
	const result = await db.insert(aiExtractedFields).values(records).returning();
	return result;
}

export async function dbGetSettings(key = "app_settings") {
	const db = await getQueryDb();
	const rows = await db
		.select()
		.from(settings)
		.where(eq(settings.key, key))
		.limit(1);
	const record = rows[0] as any;
	if (!record?.value) return null;
	try {
		return JSON.parse(record.value);
	} catch {
		return null;
	}
}

export async function dbSaveSettings(data: Record<string, any>, key = "app_settings") {
	const db = await getQueryDb();
	const rows = await db
		.select()
		.from(settings)
		.where(eq(settings.key, key))
		.limit(1);
	const existing = rows[0] as any;
	const value = JSON.stringify(data ?? {});
	const timestamp = now();

	if (existing) {
		await db
			.update(settings)
			.set({ value, updatedAt: timestamp } as any)
			.where(eq(settings.id, existing.id));

		void dbInsertAuditLog({
			actionType: "SETTINGS_UPDATED",
			entityType: "SETTINGS",
			entityId: key,
			metadata: {
				settingsKey: key,
				updatedAt: timestamp,
				keys: Object.keys(data || {}),
			},
		});

		return { ...existing, value, updatedAt: timestamp };
	}

	const record = {
		id: newId(),
		key,
		value,
		createdAt: timestamp,
		updatedAt: timestamp,
	};
	try {
		await db.insert(settings).values(record as any);
	} catch {
		await db
			.update(settings)
			.set({ value, updatedAt: timestamp } as any)
			.where(eq(settings.key, key));
	}

	void dbInsertAuditLog({
		actionType: "SETTINGS_UPDATED",
		entityType: "SETTINGS",
		entityId: key,
		metadata: {
			settingsKey: key,
			updatedAt: timestamp,
			keys: Object.keys(data || {}),
		},
	});

	return record;
}

export async function dbClearAllData(
  options: { includeSettings?: boolean } = {}
) {
  const db = await getQueryDb(); // or getDb(), use the same as other db* functions
  const includeSettings = Boolean(options.includeSettings);

  void dbInsertAuditLog({
    actionType: "DATABASE_PURGED",
    entityType: "SYSTEM",
    entityId: "workspace_reset",
    metadata: {
      includeSettings,
      timestamp: new Date().toISOString(),
      note: "Full database clear requested",
    },
  });

  async function safeDelete(table: any) {
    try {
      await db.delete(table);
    } catch (error: any) {
      const msg = String(error?.message || error).toLowerCase();
      if (msg.includes("no such table")) {
        // ignore and continue
        return;
      }
      throw error;
    }
  }

  await safeDelete(aiExtractedFields);
  await safeDelete(aiHumanCorrections);
  await safeDelete(aiParserRuns);
  await safeDelete(aiClientAudits);
  await safeDelete(aiDocuments);
  await safeDelete(quoteDrafts);
  await safeDelete(transactions);
  await safeDelete(journalItems);
  await safeDelete(journalEntries);
  await safeDelete(glAccounts);
  await safeDelete(claimParties);
  await safeDelete(policyCoverages);
  await safeDelete(policyIncidents);
  await safeDelete(policyMembers);
  await safeDelete(policyBuildings);
  await safeDelete(policyVehicles);
  await safeDelete(policyDrivers);
  await safeDelete(policyEndorsements);
  await safeDelete(policyInstallments);
  await safeDelete(followups);
  await safeDelete(commissions);
  await safeDelete(claims);
  await safeDelete(policies);
  await safeDelete(leads);
  await safeDelete(clients);

  if (includeSettings) {
    await safeDelete(settings);
    await safeDelete(auditLogs);
    try {
      const clientMod = await import("./client");
      const rawDb = await clientMod.getSqlite();
      await rawDb.execute("DELETE FROM users");
    } catch (error) {
      console.error("Failed to delete users", error);
    }
  }
}

// ─── HELPER FUNCTIONS ─────────────────────────────────────────────────────────

/**
 * Global search across clients and policies using FTS5
 */
export async function dbSearchGlobal(searchTerm: string) {
	const dbModule = await import("./index");
	const db = dbModule.getRawDb();

	// Sanitize and format into FTS5 prefix query
	const cleaned = searchTerm.replace(/[^\w\s@-]/gi, '').trim();
	if (!cleaned) return [];
	
	// e.g. "ro me" -> '"ro"* AND "me"*'
	const ftsQuery = cleaned.split(/\s+/).map(p => `"${p}"*`).join(" AND ");
	const exactTerm = cleaned; // For exact match boosting

	try {
		const query = `
			SELECT * FROM (
				SELECT 
					'Client' as type, 
					id, 
					name as label, 
					COALESCE(email, '') || ' • ' || COALESCE(phone, '') as sub,
					(CASE WHEN client_number = $2 OR phone = $2 OR email = $2 THEN -100 ELSE rank END) as final_rank,
					1 as priority,
					null as expiry_date
				FROM clients_fts 
				WHERE clients_fts MATCH $1
				
				UNION ALL
				
				SELECT 
					'Policy' as type, 
					id, 
					policy_number as label, 
					COALESCE(client_name, '') || ' • ' || COALESCE(insurer_name, '') || ' • ' || COALESCE(policy_type, '') as sub,
					(CASE WHEN policy_number = $2 THEN -100 ELSE rank END) as final_rank,
					1 as priority,
					null as expiry_date
				FROM policies_fts 
				WHERE policies_fts MATCH $1

				UNION ALL

				SELECT 
					'Claim' as type, 
					id, 
					claim_number as label, 
					COALESCE(client_name, '') || ' • ' || COALESCE(claim_number, '') || ' • ' || COALESCE(status, '') as sub,
					(CASE WHEN claim_number = $2 OR policy_number = $2 THEN -100 ELSE rank END) as final_rank,
					2 as priority,
					null as expiry_date
				FROM claims_fts 
				WHERE claims_fts MATCH $1

				UNION ALL

				SELECT 
					'Quote' as type, 
					id, 
					quote_number as label, 
					COALESCE(client_name, '') || ' • ' || COALESCE(policy_type, '') || ' • ' || COALESCE(status, '') as sub,
					(CASE WHEN quote_number = $2 THEN -100 ELSE rank END) as final_rank,
					2 as priority,
					null as expiry_date
				FROM quotes_fts 
				WHERE quotes_fts MATCH $1

				UNION ALL

				SELECT 
					'Renewal' as type, 
					pf.id, 
					pf.policy_number as label, 
					COALESCE(pf.client_name, '') || ' • Exp: ' || COALESCE(p.expiry_date, '') || ' • ' || 
                    (CASE WHEN p.expiry_date < date('now') THEN 'Overdue'
                          WHEN p.expiry_date <= date('now', 'start of month', '+1 month', '-1 day') THEN 'Due This Month'
                          ELSE 'Due Next Month' END) as sub,
					(CASE WHEN pf.policy_number = $2 THEN -100 ELSE pf.rank END) as final_rank,
					1 as priority,
					p.expiry_date as expiry_date
				FROM policies_fts pf
				JOIN policies p ON p.id = pf.id
				WHERE pf.policies_fts MATCH $1
				AND p.expiry_date IS NOT NULL
				AND date(p.expiry_date) <= date('now', 'start of month', '+2 months', '-1 day')

				UNION ALL

				SELECT 
					'Commission' as type, 
					id, 
					policy_number as label, 
					COALESCE(client_name, '') || ' • Amount: ' || COALESCE(amount, '0') || ' • ' || COALESCE(status, '') as sub,
					(CASE WHEN policy_number = $2 THEN -100 ELSE rank END) as final_rank,
					1 as priority,
					null as expiry_date
				FROM commissions_fts 
				WHERE commissions_fts MATCH $1

				UNION ALL

				SELECT 
					'Follow-up' as type, 
					id, 
					title as label, 
					COALESCE(client_name, 'Unknown Client') || ' • Due: ' || COALESCE(due_date, '') || ' • ' || COALESCE(status, '') || ' • ' || COALESCE(priority, '') as sub,
					(CASE WHEN title = $2 THEN -100 ELSE rank END) as final_rank,
					3 as priority,
					null as expiry_date
				FROM followups_fts
				WHERE followups_fts MATCH $1

				UNION ALL

				SELECT 
					'Transaction' as type, 
					id, 
					COALESCE(reference, source_record_id, policy_number, 'Transaction') as label, 
					COALESCE(client_name, '') || ' • ' || COALESCE(policy_number, '') || ' • ' || COALESCE(payment_method, '') || ' • ' || COALESCE(status, '') as sub,
					(CASE WHEN reference = $2 OR source_record_id = $2 OR policy_number = $2 THEN -100 ELSE rank END) as final_rank,
					1 as priority,
					null as expiry_date
				FROM transactions_fts 
				WHERE transactions_fts MATCH $1
			)
			ORDER BY (CASE WHEN final_rank <= -100 THEN 0 ELSE 1 END) ASC, priority ASC, final_rank ASC
			LIMIT 25;
		`;
		
		const results = await db.select(query, [ftsQuery, exactTerm]);
		
		// Enrich with Connected Household & Family Relationships
		const clientIds = (results || []).filter((r: any) => r.type === "Client").map((r: any) => r.id);
		const householdResults: any[] = [];
		const seenIds = new Set((results || []).map((r: any) => `${r.type}_${r.id}`));

		if (clientIds.length > 0) {
			try {
				const placeholders = clientIds.map((_, i) => `$${i + 1}`).join(",");
				const clientRows = await db.select(`SELECT id, name, data FROM clients WHERE id IN (${placeholders})`, clientIds);
				
				for (const cRow of clientRows) {
					const cData = safeParseJson(cRow.data);
					const rels = Array.isArray(cData?.relationships) ? cData.relationships : [];
					for (const rel of rels) {
						const relTargetId = rel?.relatedClientId || rel?.clientId;
						if (relTargetId && !seenIds.has(`Household_${relTargetId}`) && !seenIds.has(`Client_${relTargetId}`)) {
							const targetRows = await db.select(`SELECT id, name, phone, email, client_number FROM clients WHERE id = $1`, [relTargetId]);
							if (targetRows && targetRows.length > 0) {
								const tc = targetRows[0];
								const relLabel = rel.relationshipType || "Connected Contact";
								const notePart = rel.notes ? ` ("${rel.notes}")` : "";
								householdResults.push({
									type: "Linked",
									id: tc.id,
									label: tc.name || "Linked Member",
									sub: `${relLabel}${notePart} of ${cRow.name} • ${tc.phone || tc.email || tc.client_number || ""}`,
									final_rank: -85,
									priority: 1,
									expiry_date: null,
								});
								seenIds.add(`Linked_${tc.id}`);
							}
						}
					}
				}
			} catch (e) {
				console.warn("[dbSearchGlobal] Error resolving linked household accounts:", e);
			}
		}

		// Also search for relationship notes/types matching the query (e.g. searching "son", "spouse", "director")
		if (cleaned.length >= 3) {
			try {
				const matchingRelRows = await db.select(
					`SELECT id, name, data FROM clients WHERE data LIKE $1 LIMIT 5`,
					[`%${cleaned}%`]
				);
				for (const rRow of matchingRelRows) {
					const rData = safeParseJson(rRow.data);
					const rels = Array.isArray(rData?.relationships) ? rData.relationships : [];
					for (const rel of rels) {
						const relTargetId = rel?.relatedClientId || rel?.clientId;
						const matchFound = 
							(rel.relationshipType && rel.relationshipType.toLowerCase().includes(cleaned.toLowerCase())) ||
							(rel.notes && rel.notes.toLowerCase().includes(cleaned.toLowerCase()));
						
						if (matchFound && relTargetId && !seenIds.has(`Linked_${relTargetId}`) && !seenIds.has(`Client_${relTargetId}`)) {
							const targetRows = await db.select(`SELECT id, name, phone, email, client_number FROM clients WHERE id = $1`, [relTargetId]);
							if (targetRows && targetRows.length > 0) {
								const tc = targetRows[0];
								householdResults.push({
									type: "Linked",
									id: tc.id,
									label: tc.name || "Linked Member",
									sub: `${rel.relationshipType || 'Connected'} of ${rRow.name} • ${tc.phone || tc.email || ''}`,
									final_rank: -85,
									priority: 1,
									expiry_date: null,
								});
								seenIds.add(`Linked_${tc.id}`);
							}
						}
					}
				}
			} catch (e) {
				console.warn("[dbSearchGlobal] Error scanning relationship tags:", e);
			}
		}

		return [...results, ...householdResults];
	} catch (err) {
		console.error("[dbSearchGlobal] Error executing global search query:", err);
		return [{ type: 'Error', id: 'error', label: 'Search Error', sub: String(err), final_rank: -999, priority: 0 }];
	}
}


/**
 * Search clients (Legacy LIKE)
 */
export async function dbSearchClients(
	searchTerm: string,
	agentId?: string
) {
	const db = await getQueryDb();
	const filters = [
		or(
			like(clients.name, `%${searchTerm}%`),
			like(clients.email, `%${searchTerm}%`),
			like(clients.phone, `%${searchTerm}%`)
		),
	];
	if (agentId) filters.push(eq(clients.agentId, agentId));

	const rows = await db
		.select()
		.from(clients)
		.where(and(...filters))
		.orderBy(desc(clients.createdAt));
	return rows.map((row: Record<string, any>) => hydrateClientRecord(row));
}

/**
 * Get policies expiring within date range
 */
export async function dbGetExpiringPolicies(
	startDate: string,
	endDate: string,
	agentId?: string
) {
	const db = await getQueryDb();
	const filters = [
		gte(policies.expiryDate, startDate),
		lte(policies.expiryDate, endDate),
	];
	if (agentId) filters.push(eq(policies.agentId, agentId));
	return db
		.select()
		.from(policies)
		.where(and(...filters))
		.orderBy(policies.expiryDate);
}

/**
 * Get pending followups
 */
export async function dbGetPendingFollowups(agentId?: string) {
	const db = await getQueryDb();
	const filters = [
		or(
			eq(followups.status, "pending"),
			eq(followups.status, "open"),
			isNull(followups.status)
		),
	];
	if (agentId) filters.push(eq(followups.agentId, agentId));

	return db
		.select()
		.from(followups)
		.where(and(...filters))
		.orderBy(followups.dueDate);
}

export async function dbGetPolicyKPIs(agentId?: string) {
	const db = await getQueryDb();
	const baseFilter = agentId ? [eq(policies.agentId, agentId)] : [];
	const whereClause = baseFilter.length > 0 ? and(...baseFilter) : undefined;

	const res = await db
		.select({
			total: sql<number>`count(*)`,
			active: sql<number>`sum(case when lower(coalesce(${policies.status}, 'active')) in ('active', 'bound', 'issued', 'in force', 'in-force') and (${policies.expiryDate} is null or date(${policies.expiryDate}) >= date('now')) then 1 else 0 end)`,
			expiring: sql<number>`sum(case when lower(coalesce(${policies.status}, 'active')) in ('active', 'bound', 'issued', 'in force', 'in-force') and ${policies.expiryDate} is not null and date(${policies.expiryDate}) between date('now') and date('now', '+30 days') then 1 else 0 end)`,
			lapsed: sql<number>`sum(case when lower(coalesce(${policies.status}, '')) in ('lapsed', 'lapse') or (lower(coalesce(${policies.status}, 'active')) in ('active', 'posted', '') and ${policies.expiryDate} is not null and date(${policies.expiryDate}) < date('now')) then 1 else 0 end)`,
			expired: sql<number>`sum(case when lower(coalesce(${policies.status}, '')) = 'expired' then 1 else 0 end)`,
			pending: sql<number>`sum(case when lower(coalesce(${policies.status}, '')) in ('pending', 'submitted', 'in process', 'quote', 'draft') then 1 else 0 end)`,
			renewed: sql<number>`sum(case when lower(coalesce(${policies.status}, '')) in ('renewed', 'renewal', 'renew') then 1 else 0 end)`,
			cancelled: sql<number>`sum(case when lower(coalesce(${policies.status}, '')) in ('cancelled', 'canceled') then 1 else 0 end)`,
			totalPremium: sql<number>`sum(case when lower(coalesce(${policies.status}, 'active')) not in ('cancelled', 'canceled', 'lapsed', 'expired', 'archived') and (${policies.expiryDate} is null or date(${policies.expiryDate}) >= date('now')) then coalesce(${policies.premium}, ${policies.premiumAmount}, 0) else 0 end)`,
			totalBookPremium: sql<number>`sum(coalesce(${policies.premium}, ${policies.premiumAmount}, 0))`,
			lapsedPremium: sql<number>`sum(case when lower(coalesce(${policies.status}, '')) in ('lapsed', 'lapse', 'expired') or (lower(coalesce(${policies.status}, 'active')) in ('active', 'posted', '') and ${policies.expiryDate} is not null and date(${policies.expiryDate}) < date('now')) then coalesce(${policies.premium}, ${policies.premiumAmount}, 0) else 0 end)`,
		})
		.from(policies)
		.where(whereClause);

	const row = (res && res[0]) || ({} as any);
	const total = Number(row.total) || 0;
	const active = Number(row.active) || 0;
	const expiring = Number(row.expiring) || 0;
	const lapsed = Number(row.lapsed) || 0;
	const expired = Number(row.expired) || 0;
	const pending = Number(row.pending) || 0;
	const renewed = Number(row.renewed) || 0;
	const cancelled = Number(row.cancelled) || 0;
	const totalPremium = Number(row.totalPremium) || 0;
	const totalBookPremium = Number(row.totalBookPremium) || 0;
	const lapsedPremium = Number(row.lapsedPremium) || 0;

	let highestPolicy: any = null;
	let topClient: any = null;
	try {
		const rawDb = await getQueryRawDb();
		const topPolSql = `
			SELECT policy_no as policyNo, client_name as clientName, insurer, policy_type as policyType, status, CAST(COALESCE(premium, premium_amount, 0) AS REAL) as premium
			FROM policies
			${agentId ? "WHERE agent_id = ?" : ""}
			ORDER BY premium DESC
			LIMIT 1
		`;
		const topCliSql = `
			SELECT client_name as name, SUM(CAST(COALESCE(premium, premium_amount, 0) AS REAL)) as totalAnnualPremium, COUNT(*) as policyCount
			FROM policies
			WHERE client_name IS NOT NULL
			${agentId ? "AND agent_id = ?" : ""}
			GROUP BY client_name
			ORDER BY totalAnnualPremium DESC
			LIMIT 1
		`;
		const [polRows, cliRows] = await Promise.all([
			rawDb.select(topPolSql, agentId ? [agentId] : []),
			rawDb.select(topCliSql, agentId ? [agentId] : []),
		]);
		if (polRows && polRows[0]) highestPolicy = polRows[0];
		if (cliRows && cliRows[0]) topClient = cliRows[0];
	} catch (e) {
		console.warn("[dbGetPolicyKPIs] Failed to query top policy/client", e);
	}

	return {
		total,
		active,
		expiring,
		lapsed,
		expired,
		pending,
		renewed,
		cancelled,
		totalPremium,
		totalBookPremium,
		lapsedPremium,
		highestPolicy: highestPolicy || null,
		topClient: topClient || null,
		tabCounts: {
			All: total,
			Active: active,
			Expiring: expiring,
			Lapsed: lapsed,
			Expired: expired,
			Pending: pending,
			Renewed: renewed,
			Cancelled: cancelled,
		},
		tabPremiums: {
			All: totalBookPremium,
			Active: totalPremium,
			Expiring: totalPremium,
			Lapsed: lapsedPremium,
			Expired: lapsedPremium,
		},
	};
}

export async function dbGetClientKPIs(agentId?: string) {
	const rawDb = await getQueryRawDb();
	const clientAgentClause = agentId ? "WHERE agent_id = ?" : "";
	const clientAgentParams = agentId ? [agentId] : [];

	const clientKpiSql = `
		SELECT 
			COUNT(*) as total,
			SUM(CASE WHEN datetime(created_at) <= datetime('now', '-30 days') THEN 1 ELSE 0 END) as prevTotal,
			SUM(CASE WHEN LOWER(COALESCE(status, '')) = 'vip' OR data LIKE '%"isVip":true%' OR data LIKE '%"vip":true%' THEN 1 ELSE 0 END) as vip,
			SUM(CASE WHEN LOWER(COALESCE(status, '')) IN ('pending', 'in process') THEN 1 ELSE 0 END) as pending,
			SUM(CASE WHEN LOWER(COALESCE(status, '')) IN ('cancelled', 'canceled') THEN 1 ELSE 0 END) as cancelled,
			SUM(CASE WHEN LOWER(COALESCE(status, '')) = 'archived' THEN 1 ELSE 0 END) as archived,
			SUM(CASE 
				WHEN (LOWER(COALESCE(client_type, '')) IN ('personal', 'individual') OR LOWER(COALESCE(data, '')) LIKE '%"clienttype":"personal%') THEN 0 
				WHEN (LOWER(COALESCE(client_type, '')) IN ('commercial', 'corporate', 'business') 
					OR LOWER(COALESCE(data, '')) LIKE '%"clienttype":"commercial%' 
					OR LOWER(COALESCE(data, '')) LIKE '%"client_type":"commercial%' 
					OR LOWER(COALESCE(data, '')) LIKE '%"type":"commercial%' 
					OR LOWER(COALESCE(data, '')) LIKE '%"clienttype":"corporate%' 
					OR annual_turnover > 0 
					OR num_employees > 0 
					OR sst_reg_no IS NOT NULL 
					OR (data LIKE '%"businessName":"%' AND data NOT LIKE '%"businessName":""%' AND data NOT LIKE '%"businessName":null%')) THEN 1 
				ELSE 0 
			END) as commercial,
			SUM(CASE 
				WHEN datetime(created_at) <= datetime('now', '-30 days') 
					AND (CASE 
						WHEN (LOWER(COALESCE(client_type, '')) IN ('personal', 'individual') OR LOWER(COALESCE(data, '')) LIKE '%"clienttype":"personal%') THEN 0 
						WHEN (LOWER(COALESCE(client_type, '')) IN ('commercial', 'corporate', 'business') 
							OR LOWER(COALESCE(data, '')) LIKE '%"clienttype":"commercial%' 
							OR LOWER(COALESCE(data, '')) LIKE '%"client_type":"commercial%' 
							OR LOWER(COALESCE(data, '')) LIKE '%"type":"commercial%' 
							OR LOWER(COALESCE(data, '')) LIKE '%"clienttype":"corporate%' 
							OR annual_turnover > 0 
							OR num_employees > 0 
							OR sst_reg_no IS NOT NULL 
							OR (data LIKE '%"businessName":"%' AND data NOT LIKE '%"businessName":""%' AND data NOT LIKE '%"businessName":null%')) THEN 1 
						ELSE 0 
					END = 1) THEN 1 
				ELSE 0 
			END) as prevCommercial
		FROM clients
		${clientAgentClause}
	`;

	const activePolicyClientsSql = `
		SELECT COUNT(DISTINCT client_id) as count
		FROM policies
		WHERE client_id IS NOT NULL 
		  AND (status NOT IN ('Cancelled', 'cancelled', 'Void', 'void', 'Lapsed', 'lapsed', 'Expired', 'expired') OR status IS NULL) 
		  AND (expiry_date IS NULL OR date(expiry_date) >= date('now'))
		  ${agentId ? "AND agent_id = ?" : ""}
	`;

	const zeroPolicyActiveSql = `
		SELECT COUNT(*) as count
		FROM clients c
		WHERE (c.status = 'Active' OR c.status IS NULL)
		  AND NOT EXISTS (SELECT 1 FROM policies p WHERE p.client_id = c.id)
		  ${agentId ? "AND c.agent_id = ?" : ""}
	`;

	const activePremSql = `
		SELECT 
			SUM(CASE WHEN (status NOT IN ('Cancelled', 'cancelled', 'Void', 'void', 'Lapsed', 'lapsed', 'Expired', 'expired') OR status IS NULL) 
			  AND (expiry_date IS NULL OR date(expiry_date) >= date('now')) THEN CAST(COALESCE(premium, premium_amount, 0) AS REAL) ELSE 0 END) as totalPrem,
			SUM(CAST(COALESCE(premium, premium_amount, 0) AS REAL)) as totalBookPrem,
			SUM(CASE WHEN lower(coalesce(status, '')) in ('lapsed', 'lapse', 'expired') or (lower(coalesce(status, 'active')) in ('active', 'posted', '') and expiry_date is not null and date(expiry_date) < date('now')) THEN CAST(COALESCE(premium, premium_amount, 0) AS REAL) ELSE 0 END) as lapsedPrem,
			SUM(CASE WHEN datetime(created_at) <= datetime('now', '-30 days') THEN CAST(COALESCE(premium, premium_amount, 0) AS REAL) ELSE 0 END) as prevPrem
		FROM policies
		${clientAgentClause}
	`;

	const [clientRes, activePolicyRes, zeroPolicyRes, premRes] = await Promise.all([
		rawDb.select(clientKpiSql, clientAgentParams),
		rawDb.select(activePolicyClientsSql, clientAgentParams),
		rawDb.select(zeroPolicyActiveSql, clientAgentParams),
		rawDb.select(activePremSql, clientAgentParams),
	]);

	const row = (clientRes && clientRes[0]) || ({} as any);
	const total = Number(row.total) || 0;
	const prevTotal = Number(row.prevTotal) || 0;
	const activePolicyClients = Number(activePolicyRes?.[0]?.count) || 0;
	const zeroPolicyActive = Number(zeroPolicyRes?.[0]?.count) || 0;
	const active = activePolicyClients + zeroPolicyActive;
	const vip = Number(row.vip) || 0;
	const pending = Number(row.pending) || 0;
	const cancelled = Number(row.cancelled) || 0;
	const archived = Number(row.archived) || 0;
	const lapsed = Math.max(0, total - active - pending - cancelled - archived);
	const commercial = Number(row.commercial) || 0;
	const prevCommercial = Number(row.prevCommercial) || 0;
	const personal = Math.max(0, total - commercial);
	const prevPersonal = Math.max(0, prevTotal - prevCommercial);
	const totalPremium = Number(premRes?.[0]?.totalPrem) || 0;
	const totalBookPremium = Number(premRes?.[0]?.totalBookPrem) || 0;
	const lapsedPremium = Number(premRes?.[0]?.lapsedPrem) || 0;
	const prevPremium = Number(premRes?.[0]?.prevPrem) || 0;

	const calcTrend = (cur: number, prev: number) => {
		if (prev === 0) {
			if (cur === 0) return { label: "0%", tone: "neutral" };
			return { label: "+100%", tone: "positive" };
		}
		const chg = ((cur - prev) / prev) * 100;
		return {
			label: `${chg >= 0 ? "+" : ""}${Math.abs(chg).toFixed(Math.abs(chg) >= 10 ? 0 : 1)}%`,
			tone: chg >= 0 ? "positive" : "negative",
		};
	};

	return {
		total,
		active,
		vip,
		pending,
		lapsed,
		cancelled,
		archived,
		personal,
		commercial,
		totalPremium,
		totalBookPremium,
		lapsedPremium,
		trends: {
			total: calcTrend(total, prevTotal),
			personal: calcTrend(personal, prevPersonal),
			commercial: calcTrend(commercial, prevCommercial),
			premium: calcTrend(totalPremium, prevPremium),
		},
		tabCounts: {
			All: total,
			Active: active,
			VIP: vip,
			Pending: pending,
			Lapsed: lapsed,
			Cancelled: cancelled,
			Archived: archived,
		},
	};
}

export async function dbGetClaimKPIs(agentId?: string) {
	const db = await getQueryDb();
	const baseFilter = agentId ? [eq(claims.agentId, agentId)] : [];
	const whereClause = baseFilter.length > 0 ? and(...baseFilter) : undefined;

	const res = await db
		.select({
			total: sql<number>`count(*)`,
			submitted: sql<number>`sum(case when lower(coalesce(${claims.status}, '')) in ('submitted', 'reported', 'open', 'new', 'filed', 'intimated', 'lodged') then 1 else 0 end)`,
			underReview: sql<number>`sum(case when lower(coalesce(${claims.status}, '')) in ('under review', 'under-review', 'in review', 'in process', 'awaiting adjuster', 'adjuster review', 'assessing', 'pending') then 1 else 0 end)`,
			approved: sql<number>`sum(case when lower(coalesce(${claims.status}, '')) in ('approved', 'authorized', 'accepted') then 1 else 0 end)`,
			rejected: sql<number>`sum(case when lower(coalesce(${claims.status}, '')) in ('rejected', 'denied', 'declined', 'repudiated') then 1 else 0 end)`,
			settled: sql<number>`sum(case when lower(coalesce(${claims.status}, '')) in ('settled', 'paid', 'disbursed') then 1 else 0 end)`,
			closed: sql<number>`sum(case when lower(coalesce(${claims.status}, '')) in ('closed', 'completed', 'withdrawn', 'archived') then 1 else 0 end)`,
			totalClaimed: sql<number>`sum(coalesce(${claims.claimAmount}, 0))`,
			totalSettled: sql<number>`sum(coalesce(${claims.settledAmount}, 0))`,
		})
		.from(claims)
		.where(whereClause);

	const row = (res && res[0]) || ({} as any);
	const total = Number(row.total) || 0;
	const submitted = Number(row.submitted) || 0;
	const underReview = Number(row.underReview) || 0;
	const approved = Number(row.approved) || 0;
	const rejected = Number(row.rejected) || 0;
	const settled = Number(row.settled) || 0;
	const closed = Number(row.closed) || 0;
	const totalClaimed = Number(row.totalClaimed) || 0;
	const totalSettled = Number(row.totalSettled) || 0;

	const pending = submitted + underReview;
	const ratio = totalClaimed > 0 ? Math.round((totalSettled / totalClaimed) * 100) : (total > 0 ? Math.round(((settled + closed) / total) * 100) : 0);

	return {
		total,
		pending,
		settled,
		totalClaimed,
		totalSettled,
		ratio,
		tabCounts: {
			All: total,
			Submitted: submitted,
			"Under Review": underReview,
			Approved: approved,
			Rejected: rejected,
			Settled: settled,
			Closed: closed,
		},
	};
}

export async function dbGetCommissionKPIs(agentId?: string) {
	const db = await getQueryDb();
	const baseFilter = agentId ? [eq(commissions.agentId, agentId)] : [];
	const whereClause = baseFilter.length > 0 ? and(...baseFilter) : undefined;

	const res = await db
		.select({
			total: sql<number>`count(*)`,
			received: sql<number>`sum(case when lower(coalesce(${commissions.status}, '')) in ('received', 'paid', 'remitted', 'reconciled', 'settled', 'cleared') then coalesce(${commissions.amount}, 0) else 0 end)`,
			receivedCount: sql<number>`sum(case when lower(coalesce(${commissions.status}, '')) in ('received', 'paid', 'remitted', 'reconciled', 'settled', 'cleared') then 1 else 0 end)`,
			pending: sql<number>`sum(case when lower(coalesce(${commissions.status}, '')) in ('pending', 'due', 'unpaid', 'submitted', 'pending discrepancy', 'disputed', 'variance') or lower(coalesce(${commissions.status}, '')) not in ('received', 'paid', 'remitted', 'reconciled', 'settled', 'cleared') then coalesce(${commissions.amount}, 0) else 0 end)`,
			pendingCount: sql<number>`sum(case when lower(coalesce(${commissions.status}, '')) in ('pending', 'due', 'unpaid', 'submitted', 'pending discrepancy', 'disputed', 'variance') or lower(coalesce(${commissions.status}, '')) not in ('received', 'paid', 'remitted', 'reconciled', 'settled', 'cleared') then 1 else 0 end)`,
		})
		.from(commissions)
		.where(whereClause);

	const row = (res && res[0]) || ({} as any);
	const total = Number(row.total) || 0;
	const received = Number(row.received) || 0;
	const receivedCount = Number(row.receivedCount) || 0;
	const pending = Number(row.pending) || 0;
	const pendingCount = Number(row.pendingCount) || 0;

	const totalEarned = received + pending;
	const collectionRate = totalEarned > 0 ? Math.round((received / totalEarned) * 100) : 0;

	return {
		total,
		received,
		pending,
		totalEarned,
		collectionRate,
		tabCounts: {
			Overview: total,
			Received: receivedCount,
			Pending: pendingCount,
			"Trust & Remittance": total,
		},
	};
}

export async function dbGetQuoteKPIs(agentId?: string) {
	const db = await getQueryDb();
	const baseFilter = agentId ? [eq(quoteDrafts.agentId, agentId)] : [];
	const whereClause = baseFilter.length > 0 ? and(...baseFilter) : undefined;

	const res = await db
		.select({
			total: sql<number>`count(*)`,
			bound: sql<number>`sum(case when lower(coalesce(${quoteDrafts.status}, '')) in ('bound', 'accepted', 'won', 'converted') then 1 else 0 end)`,
			draft: sql<number>`sum(case when lower(coalesce(${quoteDrafts.status}, 'draft')) in ('draft', 'quote sent', 'under review', 'in review', 'pending') then 1 else 0 end)`,
		})
		.from(quoteDrafts)
		.where(whereClause);

	const row = (res && res[0]) || ({} as any);
	const total = Number(row.total) || 0;
	const bound = Number(row.bound) || 0;
	const draft = Number(row.draft) || 0;

	return {
		total,
		draft,
		bound,
		tabCounts: {
			All: total,
			Draft: draft,
			Bound: bound,
		},
	};
}

export async function dbGetFollowupKPIs(agentId?: string) {
	const db = await getQueryDb();
	const baseFilter = agentId ? [eq(followups.agentId, agentId)] : [];
	const whereClause = baseFilter.length > 0 ? and(...baseFilter) : undefined;

	const res = await db
		.select({
			total: sql<number>`count(*)`,
			today: sql<number>`sum(case when date(${followups.dueDate}) = date('now', 'localtime') and lower(coalesce(${followups.status}, 'pending')) not in ('done', 'completed') then 1 else 0 end)`,
			overdue: sql<number>`sum(case when date(${followups.dueDate}) < date('now', 'localtime') and lower(coalesce(${followups.status}, 'pending')) not in ('done', 'completed') then 1 else 0 end)`,
			done: sql<number>`sum(case when lower(coalesce(${followups.status}, '')) in ('done', 'completed') then 1 else 0 end)`,
			pending: sql<number>`sum(case when date(${followups.dueDate}) >= date('now', 'localtime') and lower(coalesce(${followups.status}, 'pending')) not in ('done', 'completed') then 1 else 0 end)`,
		})
		.from(followups)
		.where(whereClause);

	const row = (res && res[0]) || ({} as any);
	const total = Number(row.total) || 0;
	const today = Number(row.today) || 0;
	const overdue = Number(row.overdue) || 0;
	const done = Number(row.done) || 0;
	const pending = Number(row.pending) || 0;

	return {
		total,
		today,
		overdue,
		done,
		pending,
		tabCounts: {
			All: total,
			Today: today,
			Pending: pending,
			Overdue: overdue,
			Done: done,
		},
	};
}

// ─── Universal Tamper-Evident Audit Logging ─────────────────────────────────

export async function dbInsertAuditLog(logData: {
	userId?: string;
	actionType: string;
	entityType: string;
	entityId?: string | null;
	metadata?: any;
}) {
	try {
		const db = await getQueryDb();
		const nowIso = new Date().toISOString();
		const record = {
			id: newId(),
			timestamp: nowIso,
			userId: logData.userId || "admin",
			actionType: logData.actionType,
			entityType: logData.entityType,
			entityId: logData.entityId || null,
			metadata: logData.metadata
				? typeof logData.metadata === "string"
					? logData.metadata
					: JSON.stringify(logData.metadata)
				: null,
		};
		await db.insert(auditLogs).values(record);
		return record;
	} catch (err) {
		console.warn("[dbInsertAuditLog] failed to insert audit log:", err);
		return null;
	}
}

export async function dbGetAuditLogs(opts?: {
	limit?: number;
	offset?: number;
	entityType?: string;
	entityId?: string;
}) {
	const db = await getQueryDb();
	const filters = [];
	if (opts?.entityType) filters.push(eq(auditLogs.entityType, opts.entityType));
	if (opts?.entityId) filters.push(eq(auditLogs.entityId, opts.entityId));
	let query = db
		.select()
		.from(auditLogs)
		.where(filters.length > 0 ? and(...filters) : undefined)
		.orderBy(desc(auditLogs.timestamp))
		.$dynamic();

	if (opts?.limit !== undefined) query = query.limit(opts.limit);
	if (opts?.offset !== undefined) query = query.offset(opts.offset);

	return await query;
}

// ─── Leads Management Queries ──────────────────────────────────────────────────

export async function dbGetLeads() {
	const db = await getQueryDb();
	try {
		return await db.select().from(leads).orderBy(desc(leads.createdAt));
	} catch (err) {
		console.warn("[dbGetLeads] failed to get leads:", err);
		return [];
	}
}

export interface GetLeadsPagedOptions {
	page?: number;
	pageSize?: number;
	search?: string;
	status?: string;
	sortBy?: string;
	sortDir?: "asc" | "desc";
}

export async function dbGetLeadsPaged(opts: GetLeadsPagedOptions = {}): Promise<PagedResult<any>> {
	const rawDb = await getQueryRawDb();
	const page = Math.max(1, Number(opts.page) || 1);
	const pageSize = Math.max(1, Number(opts.pageSize) || 50);
	const offset = (page - 1) * pageSize;

	const whereClauses: string[] = [];
	const params: any[] = [];

	const status = opts.status ? String(opts.status).trim() : "All";
	if (status && status !== "All") {
		whereClauses.push("LOWER(COALESCE(status, '')) = ?");
		params.push(status.toLowerCase());
	}

	const search = opts.search ? String(opts.search).trim() : "";
	if (search) {
		const cleaned = search.replace(/[^\w\s@-]/gi, '').trim();
		const term = `%${search.toLowerCase()}%`;
		if (cleaned) {
			const tokens = cleaned.match(/[\w@.-]+/g);
			const ftsQuery = tokens && tokens.length > 0 ? tokens.map((p) => `"${p.replace(/"/g, '')}"*`).join(" AND ") : "";
			if (ftsQuery) {
				whereClauses.push(`(
					id IN (
						SELECT id FROM leads_fts WHERE leads_fts MATCH ?
						UNION
						SELECT id FROM leads WHERE lead_number = ?
					)
				)`);
				params.push(ftsQuery, search);
			} else {
				whereClauses.push(`(
					LOWER(COALESCE(name, '')) LIKE ?
					OR LOWER(COALESCE(email, '')) LIKE ?
					OR LOWER(COALESCE(phone, '')) LIKE ?
					OR LOWER(COALESCE(source, '')) LIKE ?
				)`);
				params.push(term, term, term, term);
			}
		} else {
			whereClauses.push(`(
				LOWER(COALESCE(name, '')) LIKE ?
				OR LOWER(COALESCE(email, '')) LIKE ?
				OR LOWER(COALESCE(phone, '')) LIKE ?
				OR LOWER(COALESCE(source, '')) LIKE ?
			)`);
			params.push(term, term, term, term);
		}
	}

	const whereSql = whereClauses.length > 0 ? "WHERE " + whereClauses.join(" AND ") : "";

	const countSql = `SELECT COUNT(*) as total FROM leads ${whereSql}`;
	const countRes = await rawDb.select(countSql, params);
	const totalCount = Number(countRes?.[0]?.total || countRes?.[0]?.['COUNT(*)']) || 0;

	let orderBySql = "ORDER BY created_at DESC";
	const sortBy = opts.sortBy || "Newest First";
	if (sortBy === "Oldest First") {
		orderBySql = "ORDER BY created_at ASC";
	} else if (sortBy === "Name A-Z") {
		orderBySql = "ORDER BY LOWER(COALESCE(name, '')) ASC";
	} else if (sortBy === "Name Z-A") {
		orderBySql = "ORDER BY LOWER(COALESCE(name, '')) DESC";
	} else if (sortBy === "Sum Insured High-Low" || sortBy === "Sum Insured: High to Low") {
		orderBySql = "ORDER BY CAST(COALESCE(json_extract(data, '$.sumInsured'), 0) AS REAL) DESC";
	} else if (sortBy === "Sum Insured Low-High" || sortBy === "Sum Insured: Low to High") {
		orderBySql = "ORDER BY CAST(COALESCE(json_extract(data, '$.sumInsured'), 0) AS REAL) ASC";
	} else if (sortBy === "Est. Premium High-Low" || sortBy === "Est. Premium: High to Low") {
		orderBySql = "ORDER BY CAST(COALESCE(estimated_premium, 0) AS REAL) DESC";
	} else if (sortBy === "Est. Premium Low-High" || sortBy === "Est. Premium: Low to High") {
		orderBySql = "ORDER BY CAST(COALESCE(estimated_premium, 0) AS REAL) ASC";
	}

	const querySql = `SELECT * FROM leads ${whereSql} ${orderBySql} LIMIT ? OFFSET ?`;
	const rawRows = (await rawDb.select(querySql, [...params, pageSize, offset])) || [];

	const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
	return {
		items: rawRows.map((r: any) => mapDbRow(r, 'lead')),
		totalCount,
		page,
		pageSize,
		totalPages,
	};
}

export async function dbGetLeadById(id: string) {
	const db = await getQueryDb();
	const cleanId = String(id || "").trim();
	if (!cleanId) return null;
	try {
		const rows = await db.select().from(leads).where(eq(leads.id, cleanId)).limit(1);
		return rows[0] || null;
	} catch (err) {
		console.warn("[dbGetLeadById] failed:", err);
		return null;
	}
}

export async function dbGetPersistedLeadRefs(agentId?: string) {
	const rawDb = await getQueryRawDb();
	try {
		const leadRows = (await rawDb.select(
			"SELECT lead_number FROM leads WHERE lead_number IS NOT NULL AND lead_number != '' ORDER BY rowid DESC LIMIT 200"
		)) || [];
		const auditRows = (await rawDb.select(
			"SELECT metadata FROM audit_logs WHERE entity_type = 'LEAD' ORDER BY rowid DESC LIMIT 50"
		)) || [];
		const auditRefs = (auditRows ?? [])
			.map((l: any) => {
				const m = typeof l.metadata === "string" ? safeParseJson(l.metadata) : l.metadata;
				return m?.leadNumber ? String(m.leadNumber).trim() : null;
			})
			.filter(Boolean);

		const activeRefs = (leadRows ?? [])
			.map((r: any) => String(r.lead_number || r.leadNumber || "").trim())
			.filter(Boolean);

		return Array.from(new Set([...activeRefs, ...auditRefs]));
	} catch {
		return [];
	}
}

export async function dbGetNextLeadNumber(series = {}, regionCode = "", agentId?: string) {
	const usedRefs = await dbGetPersistedLeadRefs(agentId);
	const defaultSeries = {
		prefix: "LD",
		includeRegionCode: true,
		includeYear: true,
		paddingLength: 4,
		startingNumber: 1,
		...series,
	};
	return nextAvailableForSeries(defaultSeries, regionCode || "MY", usedRefs);
}

export async function dbInsertLead(leadData: Record<string, any>) {
	const db = await getQueryDb();
	const nowIso = new Date().toISOString();
	const year = new Date().getFullYear();

	let leadNum = leadData.leadNumber;
	if (!leadNum) {
		try {
			const settings = (await dbGetSettings()) || {};
			const region = settings?.regionCode || settings?.countryCode || settings?.agencyRegion || "MY";
			const leadSeries = settings?.documentNumbering?.lead || settings?.numberingSeries?.lead || {};
			leadNum = await dbGetNextLeadNumber(leadSeries, region, leadData.agentId);
		} catch {
			leadNum = `LD-${year}-${Date.now().toString().slice(-4)}`;
		}
	}

	const record = {
		id: leadData.id || newId(),
		agentId: leadData.agentId || null,
		agencyId: leadData.agencyId || null,
		leadNumber: leadNum,
		name: String(leadData.name || "Inbound Prospect").trim(),
		email: leadData.email ? String(leadData.email).trim().toLowerCase() : null,
		phone: leadData.phone ? String(leadData.phone).trim() : null,
		companyName: leadData.companyName ? String(leadData.companyName).trim() : null,
		lineOfBusiness: leadData.lineOfBusiness || "Auto",
		riskSummary: leadData.riskSummary || null,
		estimatedPremium: Number(leadData.estimatedPremium) || 0,
		preferredInsurer: leadData.preferredInsurer || null,
		rawMessage: leadData.rawMessage || null,
		source: leadData.source || "Manual",
		status: leadData.status || "New",
		priority: leadData.priority || "Medium",
		lostReason: leadData.lostReason || null,
		matchedClientId: leadData.matchedClientId || null,
		convertedQuoteId: leadData.convertedQuoteId || null,
		convertedPolicyId: leadData.convertedPolicyId || null,
		followUpDate: leadData.followUpDate || null,
		tags: leadData.tags || null,
		notes: leadData.notes || null,
		data: leadData.data ? (typeof leadData.data === "string" ? leadData.data : JSON.stringify(leadData.data)) : null,
		createdAt: leadData.createdAt || nowIso,
		updatedAt: nowIso,
	};

	await db.insert(leads).values(record);

	void dbInsertAuditLog({
		actionType: "LEAD_CREATED",
		entityType: "LEAD",
		entityId: record.id,
		metadata: { leadNumber: record.leadNumber, source: record.source, lineOfBusiness: record.lineOfBusiness },
	});

	return record;
}

export async function dbUpdateLead(id: string, updates: Record<string, any>) {
	const db = await getQueryDb();
	const cleanId = String(id || "").trim();
	if (!cleanId) return null;

	const nowIso = new Date().toISOString();
	const patch: Record<string, any> = {
		updatedAt: nowIso,
	};

	const allowedFields = [
		"name", "email", "phone", "companyName", "lineOfBusiness", "riskSummary",
		"estimatedPremium", "preferredInsurer", "rawMessage", "source", "status",
		"priority", "lostReason", "matchedClientId", "convertedQuoteId",
		"convertedPolicyId", "followUpDate", "tags", "notes", "data"
	];

	for (const key of allowedFields) {
		if (updates[key] !== undefined) {
			if (key === "data" && typeof updates[key] === "object") {
				patch[key] = JSON.stringify(updates[key]);
			} else {
				patch[key] = updates[key];
			}
		}
	}

	await db.update(leads).set(patch).where(eq(leads.id, cleanId));

	void dbInsertAuditLog({
		actionType: "LEAD_UPDATED",
		entityType: "LEAD",
		entityId: cleanId,
		metadata: { updatedFields: Object.keys(updates) },
	});

	return await dbGetLeadById(cleanId);
}

export async function dbDeleteLead(id: string, metadata: Record<string, any> = {}) {
	const db = await getQueryDb();
	const cleanId = String(id || "").trim();
	if (!cleanId) return false;

	const existing = await dbGetLeadById(cleanId);

	await db.delete(leads).where(eq(leads.id, cleanId));

	void dbInsertAuditLog({
		actionType: "LEAD_DELETED",
		entityType: "LEAD",
		entityId: cleanId,
		metadata: {
			leadNumber: existing?.leadNumber,
			name: existing?.name,
			status: existing?.status,
			lineOfBusiness: existing?.lineOfBusiness,
			convertedQuoteId: existing?.convertedQuoteId,
			convertedQuoteNumber: existing?.convertedQuoteNumber,
			...metadata,
		},
	});

	return true;
}

// ─── ENDORSEMENTS (Mid-Term Alterations / MTA) ───────────────────────────────

export async function dbInsertEndorsement(data: Partial<typeof policyEndorsements.$inferInsert> & Record<string, any>) {
	const db = await getQueryDb();
	const policyId = asText(data.policyId || data.policy_id);
	if (!policyId) throw new Error("[dbInsertEndorsement] Missing policyId");

	const endorsementId = newId();
	const effectiveDate = asText(data.effectiveDate || data.effective_date) || now();
	const endorsementNo = asText(data.endorsementNo || data.endorsement_no) || `END-${Date.now().toString().slice(-6)}`;
	const endorsementType = asText(data.endorsementType || data.endorsement_type) || "GENERAL";
	
	const record = {
		id: endorsementId,
		policyId,
		endorsementNo,
		endorsementType,
		effectiveDate,
		expiryDate: asText(data.expiryDate || data.expiry_date) || null,
		proRataDays: asNumber(data.proRataDays || data.pro_rata_days) ?? 0,
		deltaSumInsured: asNumber(data.deltaSumInsured || data.delta_sum_insured) ?? 0,
		additionalPremium: asNumber(data.additionalPremium || data.additional_premium) ?? 0,
		returnPremium: asNumber(data.returnPremium || data.return_premium) ?? 0,
		commissionAdjustment: asNumber(data.commissionAdjustment || data.commission_adjustment) ?? 0,
		taxAdjustment: asNumber(data.taxAdjustment || data.tax_adjustment) ?? 0,
		totalDue: asNumber(data.totalDue || data.total_due) ?? 0,
		status: asText(data.status) || "Active",
		reason: asText(data.reason) || null,
		changesSummary: asText(data.changesSummary || data.changes_summary) || null,
		notes: asText(data.notes) || null,
		createdAt: now(),
		updatedAt: now(),
	};

	await db.insert(policyEndorsements).values(record);

	// Always record the endorsement alteration in the transactions lifecycle log
	const netDelta = (record.additionalPremium || 0) - (record.returnPremium || 0);
	const policyRows = await db.select().from(policies).where(eq(policies.id, policyId)).limit(1);
	const pol = policyRows[0];

	await db.insert(transactions).values({
		id: newId(),
		policyId,
		clientId: pol?.clientId || "",
		event: "Endorsement",
		txType: "Endorsement",
		type: "Endorsement",
		carrier: pol?.carrier || pol?.insurer || "",
		insurer: pol?.insurer || pol?.carrier || "",
		policyNumber: pol?.policyNumber || pol?.policyNo || "",
		policyType: pol?.policyType || "",
		clientName: pol?.clientName || "",
		premium: Math.abs(netDelta),
		amount: Math.abs(netDelta),
		effectiveDate,
		date: effectiveDate,
		reference: endorsementNo,
		sourceRecordId: endorsementNo,
		status: "Completed",
		note: `${netDelta > 0 ? "Debit Note" : netDelta < 0 ? "Credit Note" : "Endorsement"} - Endorsement ${endorsementNo} (${endorsementType}): ${record.reason || record.changesSummary || 'Mid-term adjustment'}`,
		createdAt: now(),
		updatedAt: now(),
	});

	// If there is a financial impact, post to Double-Entry General Ledger
	if (Math.abs(netDelta) > 0) {
		void dbAutoPostEndorsementJournal({
			endorsementId,
			endorsementNo,
			policyId,
			netDelta,
			commissionAdjustment: record.commissionAdjustment || 0,
			effectiveDate,
			description: `Endorsement ${endorsementNo} - ${endorsementType}`
		});
	}

	// Update policy in-force state based on endorsement type
	const policyUpdates: Record<string, any> = { updatedAt: now() };
	if (endorsementType === "CANCELLATION") {
		policyUpdates.status = "Cancelled";
	} else if (endorsementType === "SUM_INSURED_CHANGE" && record.deltaSumInsured) {
		policyUpdates.sumInsured = (pol?.sumInsured || 0) + record.deltaSumInsured;
	}
	if (Object.keys(policyUpdates).length > 0) {
		await db.update(policies).set(policyUpdates).where(eq(policies.id, policyId));
	}

	void dbInsertAuditLog({
		actionType: "POLICY_ENDORSED",
		entityType: "POLICY",
		entityId: policyId,
		metadata: {
			clientId: pol?.clientId,
			policyNumber: pol?.policyNumber || pol?.policyNo,
			endorsementNo,
			endorsementType,
			netDelta,
			reason: record.reason || record.changesSummary,
		}
	});

	return mapDbRow(record, 'policy_endorsement' as any);
}

export async function dbGetEndorsementsByPolicyId(policyId: string) {
	const db = await getQueryDb();
	const cleanId = String(policyId || "").trim();
	if (!cleanId) return [];
	const rows = await db.select().from(policyEndorsements)
		.where(eq(policyEndorsements.policyId, cleanId))
		.orderBy(desc(policyEndorsements.createdAt));
	return rows.map(r => mapDbRow(r as Record<string, any>, 'policy_endorsement' as any));
}

export async function dbGetEndorsements() {
	const db = await getQueryDb();
	const rows = await db.select().from(policyEndorsements)
		.orderBy(desc(policyEndorsements.createdAt))
		.limit(200);
	return rows.map(r => mapDbRow(r as Record<string, any>, 'policy_endorsement' as any));
}

// ─── INSTALLMENTS (Premium Financing & Payment Schedules) ────────────────────

export async function dbGenerateInstallments(params: {
	policyId: string;
	policyNumber?: string;
	clientId: string;
	planType: "LUMP_SUM" | "QUARTERLY" | "SEMI_ANNUAL" | "MONTHLY_10" | "MONTHLY_12";
	totalAmount: number;
	startDate: string;
	commissionRate?: number;
	taxRate?: number;
	initialPaymentStatus?: "Paid" | "Pending";
	initialPaidDate?: string;
	initialTransactionId?: string;
}) {
	const db = await getQueryDb();
	const { policyId, policyNumber, clientId, planType, totalAmount, startDate, commissionRate = 0, taxRate = 0 } = params;
	if (!policyId || !clientId || !totalAmount) return [];

	// Clear existing pending installments for this policy before re-generating
	await db.delete(policyInstallments).where(and(
		eq(policyInstallments.policyId, policyId),
		eq(policyInstallments.status, "Pending")
	));

	let count = 1;
	let intervalMonths = 12;

	switch (planType) {
		case "QUARTERLY":
			count = 4;
			intervalMonths = 3;
			break;
		case "SEMI_ANNUAL":
			count = 2;
			intervalMonths = 6;
			break;
		case "MONTHLY_10":
			count = 10;
			intervalMonths = 1;
			break;
		case "MONTHLY_12":
			count = 12;
			intervalMonths = 1;
			break;
		case "LUMP_SUM":
		default:
			count = 1;
			intervalMonths = 0;
			break;
	}

	const baseDate = startDate ? new Date(startDate) : new Date();
	const perInstallmentAmount = Math.round((totalAmount / count) * 100) / 100;
	const records = [];

	// Resolve clean policy reference prefix (e.g. POL-MY-2026-0001 -> POL-MY-2026-0001-INS-01)
	let prefix = String(policyNumber || "").trim();
	if (!prefix) {
		try {
			const foundPol = await db.select({ policyNumber: policies.policyNumber, policyNo: policies.policyNo })
				.from(policies)
				.where(eq(policies.id, policyId))
				.limit(1);
			if (foundPol?.[0]) {
				prefix = String(foundPol[0].policyNumber || foundPol[0].policyNo || "").trim();
			}
		} catch {}
	}
	if (!prefix) {
		prefix = policyId.length > 8 ? `POL-${policyId.slice(-6).toUpperCase()}` : policyId;
	}

	for (let i = 1; i <= count; i++) {
		const dueDate = new Date(baseDate);
		if (count > 1) {
			dueDate.setMonth(dueDate.getMonth() + (i - 1) * intervalMonths);
		}
		const amt = i === count ? Math.round((totalAmount - perInstallmentAmount * (count - 1)) * 100) / 100 : perInstallmentAmount;
		const commPortion = Math.round((amt * (commissionRate / 100)) * 100) / 100;
		const taxPortion = Math.round((amt * (taxRate / 100)) * 100) / 100;
		const seqPad = String(i).padStart(2, "0");
		const installmentNo = `${prefix}-INS-${seqPad}`;

		const isFirstPaid = i === 1 && params.initialPaymentStatus === "Paid";
		const instRecord = {
			id: newId(),
			policyId,
			clientId,
			installmentNo,
			sequence: i,
			dueDate: dueDate.toISOString().split("T")[0],
			amount: amt,
			premiumPortion: amt - taxPortion,
			taxPortion,
			commissionPortion: commPortion,
			status: isFirstPaid ? "Paid" : "Pending",
			paidDate: isFirstPaid ? (params.initialPaidDate || now().split("T")[0]) : null,
			transactionId: isFirstPaid ? (params.initialTransactionId || null) : null,
			notes: count === 1 ? "Full Annual Upfront Payment (100% Lump Sum)" : `${planType.replace("_", " ")} installment ${i} of ${count}${isFirstPaid ? " (Settled at Inception)" : ""}`,
			createdAt: now(),
			updatedAt: now(),
		};
		records.push(instRecord);
	}

	if (records.length > 0) {
		try {
			await db.insert(policyInstallments).values(records);
		} catch (batchErr) {
			console.warn("[dbGenerateInstallments] Batch insert warning, falling back to sequential:", batchErr);
			for (const rec of records) {
				await db.insert(policyInstallments).values(rec).catch((err: any) => {
					console.error("[dbGenerateInstallments] single installment insert failed:", rec.installmentNo, err);
				});
			}
		}

		void dbInsertAuditLog({
			actionType: "INSTALLMENT_SCHEDULE_CREATED",
			entityType: "POLICY",
			entityId: policyId,
			metadata: {
				clientId,
				planType,
				totalAmount,
				installmentsCount: records.length,
			},
		});
	}

	return records.map(r => mapDbRow(r, 'policy_installment' as any));
}

export async function dbGetInstallmentsByPolicyId(policyId: string) {
	const db = await getQueryDb();
	const cleanId = String(policyId || "").trim();
	if (!cleanId) return [];
	const rows = await db.select().from(policyInstallments)
		.where(eq(policyInstallments.policyId, cleanId))
		.orderBy(policyInstallments.sequence);
	return rows.map(r => mapDbRow(r as Record<string, any>, 'policy_installment' as any));
}

export async function dbGetAllInstallments() {
	const db = await getQueryDb();
	const rows = await db.select().from(policyInstallments)
		.orderBy(policyInstallments.dueDate);
	return rows.map(r => mapDbRow(r as Record<string, any>, 'policy_installment' as any));
}

export async function dbUpdateInstallmentStatus(
	installmentId: string,
	status: "Pending" | "Paid" | "Overdue" | "Cancelled",
	transactionId?: string,
	paymentDetails?: {
		paidDate?: string;
		paymentMethod?: string;
		bankReference?: string;
		amount?: number;
		notes?: string;
	}
) {
	const db = await getQueryDb();
	const cleanId = String(installmentId || "").trim();
	if (!cleanId) return null;

	const existing = await db.select().from(policyInstallments).where(eq(policyInstallments.id, cleanId)).limit(1);
	const inst = existing?.[0];
	if (!inst) return null;

	// Concurrency guard: If already Paid, do not duplicate payment or transaction log
	if (status === "Paid" && inst.status === "Paid") {
		console.warn("[dbUpdateInstallmentStatus] Installment is already marked as Paid, skipping duplicate processing:", cleanId);
		return true;
	}

	let finalTxId = transactionId;
	const updates: Record<string, any> = {
		status,
		updatedAt: now(),
	};
	if (status === "Paid") {
		const effectivePaidDate = paymentDetails?.paidDate || now().split("T")[0];
		updates.paidDate = effectivePaidDate;
		if (paymentDetails?.amount) {
			updates.amount = Number(paymentDetails.amount);
		}

		// If transitioning to Paid and no transactionId supplied, create a settled payment transaction log
		if (!finalTxId && (!inst.status || inst.status !== "Paid")) {
			try {
				let polNumber = "";
				let clientName = "";
				let insurerName = "";
				let policyType = "General Insurance";
				try {
					const polRow = await db.select().from(policies).where(eq(policies.id, inst.policyId)).limit(1);
					if (polRow?.[0]) {
						polNumber = polRow[0].policyNumber || polRow[0].policyNo || "";
						clientName = polRow[0].clientName || "";
						insurerName = polRow[0].carrier || polRow[0].insurer || "";
						policyType = polRow[0].policyType || "General Insurance";
					}
				} catch {}

				const newTxId = newId();
				finalTxId = newTxId;
				const txTimestamp = effectivePaidDate ? `${effectivePaidDate}T12:00:00.000Z` : now();
				const paidAmount = Number(paymentDetails?.amount ?? inst.amount ?? 0);
				const method = paymentDetails?.paymentMethod || "Bank Wire / Transfer";
				const refNo = paymentDetails?.bankReference?.trim() || inst.installmentNo;
				const noteText = paymentDetails?.notes?.trim() || `Installment Payment (${inst.installmentNo})`;

				const txRecord = {
					id: newTxId,
					policyId: inst.policyId,
					clientId: inst.clientId,
					policyNumber: polNumber,
					clientName: clientName,
					carrier: insurerName,
					insurer: insurerName,
					policyType: policyType,
					type: "Payment",
					txType: "Payment",
					event: "Payment",
					amount: paidAmount,
					premium: Number(inst.premiumPortion || paidAmount),
					date: txTimestamp,
					effectiveDate: effectivePaidDate,
					paymentMethod: method,
					reference: refNo,
					status: "Settled",
					note: noteText,
					description: noteText,
					sourceRecordId: inst.installmentNo,
					sourceSystem: "PelSure Installment Schedule",
					createdAt: txTimestamp,
					updatedAt: txTimestamp,
				};
				await db.insert(transactions).values(txRecord as any);
			} catch (txErr) {
				console.warn("[dbUpdateInstallmentStatus] Transaction log creation warning:", txErr);
			}
		}

		if (finalTxId) updates.transactionId = finalTxId;
	}

	await db.update(policyInstallments).set(updates).where(eq(policyInstallments.id, cleanId));

	// If transitioning to Paid, auto-post double-entry payment journal
	if (status === "Paid" && (!inst.status || inst.status !== "Paid")) {
		try {
			const paidAmount = Number(paymentDetails?.amount ?? inst.amount ?? 0);
			const method = paymentDetails?.paymentMethod || "Bank Wire / Transfer";
			const refNo = paymentDetails?.bankReference?.trim() || inst.installmentNo;
			await dbAutoPostPaymentJournal({
				clientId: inst.clientId,
				policyId: inst.policyId,
				amount: paidAmount,
				paymentMethod: method,
				description: `Installment Payment (${inst.installmentNo}${refNo !== inst.installmentNo ? ` · Ref: ${refNo}` : ''})`,
			});
		} catch (jErr) {
			console.warn("[dbUpdateInstallmentStatus] Auto-journal post warning:", jErr);
		}

		void dbInsertAuditLog({
			actionType: "INSTALLMENT_PAID",
			entityType: "POLICY",
			entityId: inst.policyId,
			metadata: {
				clientId: inst.clientId,
				installmentNo: inst.installmentNo,
				amount: Number(paymentDetails?.amount ?? inst.amount ?? 0),
				paymentMethod: paymentDetails?.paymentMethod || "Bank Wire / Transfer",
				reference: paymentDetails?.bankReference || inst.installmentNo,
			},
		});
	}

	return true;
}

export async function dbGetUpcomingInstallments(daysAhead = 30) {
	const db = await getQueryDb();
	const nowStr = new Date().toISOString().split("T")[0];
	const futureDate = new Date();
	futureDate.setDate(futureDate.getDate() + daysAhead);
	const futureStr = futureDate.toISOString().split("T")[0];

	const rows = await db.select().from(policyInstallments)
		.where(and(
			eq(policyInstallments.status, "Pending"),
			lte(policyInstallments.dueDate, futureStr)
		))
		.orderBy(policyInstallments.dueDate);
	return rows.map(r => mapDbRow(r as Record<string, any>, 'policy_installment' as any));
}

// ─── GENERAL LEDGER & DOUBLE-ENTRY TRUST ACCOUNTING ──────────────────────────

export async function dbGetGlAccounts() {
	const db = await getQueryDb();
	const rows = await db.select().from(glAccounts).orderBy(glAccounts.code);
	return rows.map(r => mapDbRow(r as Record<string, any>, 'gl_account' as any));
}

export async function dbPostJournalEntry(params: {
	entryNumber?: string;
	entryDate?: string;
	referenceType: "POLICY_BIND" | "CLIENT_PAYMENT" | "COMMISSION_RECEIPT" | "ENDORSEMENT" | "MANUAL";
	referenceId?: string;
	description: string;
	items: Array<{
		accountCode: string;
		accountName?: string;
		debit: number;
		credit: number;
		description?: string;
	}>;
}, dbOverride?: any) {
	const db = dbOverride || await getQueryDb();
	const { referenceType, referenceId, description, items } = params;
	if (!items || items.length === 0) throw new Error("[dbPostJournalEntry] Cannot post empty journal entry");

	let totalDebit = 0;
	let totalCredit = 0;
	for (const it of items) {
		totalDebit += Number(it.debit || 0);
		totalCredit += Number(it.credit || 0);
	}

	totalDebit = Math.round(totalDebit * 100) / 100;
	totalCredit = Math.round(totalCredit * 100) / 100;
	const isBalanced = Math.abs(totalDebit - totalCredit) < 0.01 ? 1 : 0;

	const entryId = newId();
	let entryNumber = params.entryNumber;
	let numberingMeta: any = null;
	if (!entryNumber) {
		try {
			const { allocateDocumentNumber } = await import("./useAppStore.db");
			const numResult = await allocateDocumentNumber("journal");
			if (numResult?.generated) {
				entryNumber = numResult.generated;
				numberingMeta = numResult;
			}
		} catch (e) {
			console.warn("[dbPostJournalEntry] numbering failed, using fallback:", e);
		}
	}
	if (!entryNumber) {
		entryNumber = `JRN-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`;
	}
	const entryDate = params.entryDate || now().split("T")[0];

	const entryRecord = {
		id: entryId,
		entryNumber,
		entryDate,
		referenceType,
		referenceId: referenceId || null,
		description,
		totalDebit,
		totalCredit,
		isBalanced,
		createdAt: now(),
	};

	try {
		await db.insert(journalEntries).values(entryRecord);

		if (numberingMeta) {
			try {
				const { persistDocumentNumberAdvance } = await import("./useAppStore.db");
				await persistDocumentNumberAdvance(numberingMeta, "journal");
			} catch (e) {}
		}

		let seq = 0;
		for (const it of items) {
			seq++;
			await db.insert(journalItems).values({
				id: newId(),
				journalEntryId: entryId,
				accountCode: it.accountCode,
				accountName: it.accountName || null,
				debit: Math.round(Number(it.debit || 0) * 100) / 100,
				credit: Math.round(Number(it.credit || 0) * 100) / 100,
				description: it.description || description,
				seq,
			});

			const netChange = (it.debit || 0) - (it.credit || 0);
			if (Math.abs(netChange) > 0) {
				try {
					await db.update(glAccounts)
						.set({ balance: sql`${glAccounts.balance} + ${netChange}` })
						.where(eq(glAccounts.code, it.accountCode));
				} catch (balErr) {
					console.warn("[dbPostJournalEntry] gl_accounts balance update warning:", balErr);
				}
			}
		}
	} catch (postErr) {
		try {
			await db.delete(journalItems).where(eq(journalItems.journalEntryId, entryId));
			await db.delete(journalEntries).where(eq(journalEntries.id, entryId));
		} catch (cleanupErr) {
			console.warn("[dbPostJournalEntry] cleanup warning:", cleanupErr);
		}
	}

	void dbInsertAuditLog({
		actionType: "JOURNAL_POSTED",
		entityType: "JOURNAL",
		entityId: entryId,
		metadata: {
			entryNumber,
			referenceType,
			referenceId,
			description,
			totalDebit,
			totalCredit,
			itemsCount: items.length,
		},
	});

	return { id: entryId, entryNumber, totalDebit, totalCredit, isBalanced };
}

export async function dbRepairCorruptedJournals(dbOverride?: any) {
	const db = dbOverride || await getQueryDb();
	try {
		const entries = await db.select().from(journalEntries);
		let repairedCount = 0;

		for (const entry of entries) {
			const items = await db.select().from(journalItems).where(eq(journalItems.journalEntryId, entry.id));
			let sumDr = 0;
			let sumCr = 0;
			for (const it of items) {
				sumDr += Number(it.debit || 0);
				sumCr += Number(it.credit || 0);
			}
			sumDr = Math.round(sumDr * 100) / 100;
			sumCr = Math.round(sumCr * 100) / 100;

			const isImbalanced = Math.abs(sumDr - sumCr) > 0.005 || items.length === 0;
			if (!isImbalanced) continue;

			if (entry.referenceType === "POLICY_BIND") {
				let pol: any = null;
				if (entry.referenceId) {
					const rows = await db.select().from(policies).where(eq(policies.id, entry.referenceId)).limit(1);
					pol = rows[0];
				}
				if (!pol && entry.description) {
					const polMatch = entry.description.match(/POL-[A-Z0-9-]+/i);
					if (polMatch) {
						const rows = await db.select().from(policies).where(eq(policies.policyNumber, polMatch[0])).limit(1);
						pol = rows[0];
					}
				}
				if (pol) {
					const gross = Math.round(Number(pol.grossPremium || pol.premium || 0) * 100) / 100;
					const comm = Math.round(Number(pol.commissionAmt || pol.commissionAmount || 0) * 100) / 100;
					const netUw = Math.round((gross - comm) * 100) / 100;

					await db.delete(journalItems).where(eq(journalItems.journalEntryId, entry.id));
					await db.insert(journalItems).values({
						id: newId(),
						journalEntryId: entry.id,
						accountCode: "1200",
						accountName: "Accounts Receivable (Clients)",
						debit: gross,
						credit: 0,
						description: entry.description,
						seq: 1,
					});
					await db.insert(journalItems).values({
						id: newId(),
						journalEntryId: entry.id,
						accountCode: "2010",
						accountName: "Underwriter / Insurer Payable",
						debit: 0,
						credit: netUw,
						description: entry.description,
						seq: 2,
					});
					await db.insert(journalItems).values({
						id: newId(),
						journalEntryId: entry.id,
						accountCode: "4010",
						accountName: "Brokerage Commission Revenue",
						debit: 0,
						credit: comm,
						description: entry.description,
						seq: 3,
					});
					await db.update(journalEntries).set({
						totalDebit: gross,
						totalCredit: gross,
						isBalanced: 1,
					}).where(eq(journalEntries.id, entry.id));
					repairedCount++;
				}
			} else if (entry.referenceType === "CLIENT_PAYMENT") {
				const item1010 = items.find((i: any) => i.accountCode === "1010");
				const targetAmt = Number(item1010?.debit || entry.totalDebit || 0);
				if (targetAmt > 0) {
					await db.delete(journalItems).where(eq(journalItems.journalEntryId, entry.id));
					await db.insert(journalItems).values({
						id: newId(),
						journalEntryId: entry.id,
						accountCode: "1010",
						accountName: "Client Trust Bank Account",
						debit: targetAmt,
						credit: 0,
						description: entry.description,
						seq: 1,
					});
					await db.insert(journalItems).values({
						id: newId(),
						journalEntryId: entry.id,
						accountCode: "1200",
						accountName: "Accounts Receivable (Clients)",
						debit: 0,
						credit: targetAmt,
						description: entry.description,
						seq: 2,
					});
					await db.update(journalEntries).set({
						totalDebit: targetAmt,
						totalCredit: targetAmt,
						isBalanced: 1,
					}).where(eq(journalEntries.id, entry.id));
					repairedCount++;
				}
			}
		}

		// Recalculate GL accounts balance parity
		const allAccounts = await db.select().from(glAccounts);
		for (const acc of allAccounts) {
			const items = await db.select({
				totalDr: sql<number>`SUM(${journalItems.debit})`,
				totalCr: sql<number>`SUM(${journalItems.credit})`,
			}).from(journalItems).where(eq(journalItems.accountCode, acc.code));
			const dr = Number(items[0]?.totalDr || 0);
			const cr = Number(items[0]?.totalCr || 0);
			const net = Math.round((dr - cr) * 100) / 100;
			await db.update(glAccounts).set({ balance: net }).where(eq(glAccounts.code, acc.code));
		}

		return { repairedCount };
	} catch (err) {
		console.warn("[dbRepairCorruptedJournals] warning during repair:", err);
		return { repairedCount: 0 };
	}
}

export async function dbGetJournalEntries(limit = 100, offset = 0) {
	const db = await getQueryDb();
	const entries = await db.select().from(journalEntries)
		.orderBy(desc(journalEntries.createdAt))
		.limit(limit)
		.offset(offset);

	const results = [];
	for (const entry of entries) {
		const items = await db.select().from(journalItems)
			.where(eq(journalItems.journalEntryId, entry.id))
			.orderBy(journalItems.seq);

		results.push({
			...mapDbRow(entry as Record<string, any>, 'journal_entry' as any),
			items: items.map(it => mapDbRow(it as Record<string, any>, 'journal_item' as any)),
		});
	}
	return results;
}

export async function dbGetTrialBalance() {
	const db = await getQueryDb();
	const accounts = await db.select().from(glAccounts).orderBy(glAccounts.code);
	
	let totalDebits = 0;
	let totalCredits = 0;

	let accountBalances = [];
	for (const acc of accounts) {
		const items = await db.select({
			totalDr: sql<number>`SUM(${journalItems.debit})`,
			totalCr: sql<number>`SUM(${journalItems.credit})`,
		}).from(journalItems).where(eq(journalItems.accountCode, acc.code));

		const dr = Number(items[0]?.totalDr || 0);
		const cr = Number(items[0]?.totalCr || 0);
		totalDebits += dr;
		totalCredits += cr;

		accountBalances.push({
			code: acc.code,
			name: acc.name,
			type: acc.accountType,
			debit: dr,
			credit: cr,
			netBalance: dr - cr,
		});
	}

	let isBalanced = Math.abs(totalDebits - totalCredits) < 0.01;
	if (!isBalanced) {
		try {
			await dbRepairCorruptedJournals(db);
			totalDebits = 0;
			totalCredits = 0;
			accountBalances = [];
			for (const acc of accounts) {
				const items = await db.select({
					totalDr: sql<number>`SUM(${journalItems.debit})`,
					totalCr: sql<number>`SUM(${journalItems.credit})`,
				}).from(journalItems).where(eq(journalItems.accountCode, acc.code));
				const dr = Number(items[0]?.totalDr || 0);
				const cr = Number(items[0]?.totalCr || 0);
				totalDebits += dr;
				totalCredits += cr;
				accountBalances.push({
					code: acc.code,
					name: acc.name,
					type: acc.accountType,
					debit: dr,
					credit: cr,
					netBalance: dr - cr,
				});
			}
			isBalanced = Math.abs(totalDebits - totalCredits) < 0.01;
		} catch (rErr) {
			console.warn("[dbGetTrialBalance] self-healing repair warning:", rErr);
		}
	}

	return {
		accounts: accountBalances,
		totalDebits: Math.round(totalDebits * 100) / 100,
		totalCredits: Math.round(totalCredits * 100) / 100,
		isBalanced,
	};
}

export async function dbExportGeneralLedgerCsv() {
	const entries = await dbGetJournalEntries(1000, 0);
	const rows = [
		["Date", "Journal No", "Reference", "Account Code", "Account Name", "Debit", "Credit", "Description"].join(",")
	];

	for (const entry of entries) {
		for (const item of (entry.items || [])) {
			rows.push([
				`"${entry.entryDate || ''}"`,
				`"${entry.entryNumber || ''}"`,
				`"${entry.referenceType || ''} ${entry.referenceId || ''}"`,
				`"${item.accountCode || ''}"`,
				`"${item.accountName || ''}"`,
				(item.debit || 0).toFixed(2),
				(item.credit || 0).toFixed(2),
				`"${(item.description || entry.description || '').replace(/"/g, '""')}"`
			].join(","));
		}
	}

	return rows.join("\n");
}

export async function dbAutoPostPolicyBindJournal(policy: Record<string, any>, dbOverride?: any) {
	try {
		const baseGross = Number(policy.grossPremium || policy.premium || 0);
		const commission = Number(policy.commissionAmount || policy.commissionAmt || 0);
		const netUnderwriter = Math.round((baseGross - commission) * 100) / 100;

		if (baseGross <= 0) return;

		let tax = Number(policy.taxAmount ?? policy.tax_amount ?? 0);
		let stampDuty = Number(policy.stampDuty ?? policy.stamp_duty ?? 0);
		let totalDue = Number(policy.totalDue ?? policy.totalPayable ?? 0);

		if (totalDue > baseGross) {
			const diff = Math.round((totalDue - baseGross) * 100) / 100;
			if (tax <= 0 && stampDuty <= 0) {
				const expectedTax = Math.round(baseGross * 0.08 * 100) / 100;
				if (Math.abs(diff - (expectedTax + 10)) < 0.05) {
					tax = expectedTax;
					stampDuty = 10;
				} else {
					tax = diff;
					stampDuty = 0;
				}
			} else if (tax <= 0) {
				tax = Math.max(0, Math.round((diff - stampDuty) * 100) / 100);
			} else if (stampDuty <= 0) {
				stampDuty = Math.max(0, Math.round((diff - tax) * 100) / 100);
			}
		} else if (totalDue <= 0) {
			if (tax <= 0) tax = Math.round(baseGross * 0.08 * 100) / 100;
			if (stampDuty <= 0) stampDuty = 10;
			totalDue = Math.round((baseGross + tax + stampDuty) * 100) / 100;
		}

		const fullInvoicedAmount = totalDue > 0 ? totalDue : Math.round((baseGross + tax + stampDuty) * 100) / 100;

		const journalItemsList: Array<{ accountCode: string; accountName: string; debit: number; credit: number }> = [
			{ accountCode: "1200", accountName: "Accounts Receivable (Clients)", debit: fullInvoicedAmount, credit: 0 },
			{ accountCode: "2010", accountName: "Underwriter / Insurer Payable", debit: 0, credit: netUnderwriter },
			{ accountCode: "4010", accountName: "Brokerage Commission Revenue", debit: 0, credit: commission },
		];

		if (tax > 0) {
			journalItemsList.push({
				accountCode: "2020",
				accountName: "Tax / SST Payable",
				debit: 0,
				credit: tax,
			});
		}

		if (stampDuty > 0) {
			journalItemsList.push({
				accountCode: "2030",
				accountName: "Statutory Stamp Duty Payable",
				debit: 0,
				credit: stampDuty,
			});
		}

		const totalDr = Math.round(journalItemsList.reduce((sum, it) => sum + (it.debit || 0), 0) * 100) / 100;
		const totalCr = Math.round(journalItemsList.reduce((sum, it) => sum + (it.credit || 0), 0) * 100) / 100;
		const balanceDiff = Math.round((totalDr - totalCr) * 100) / 100;

		if (Math.abs(balanceDiff) > 0.001) {
			const taxItem = journalItemsList.find((i) => i.accountCode === "2020");
			if (taxItem) {
				taxItem.credit = Math.round((taxItem.credit + balanceDiff) * 100) / 100;
			}
		}

		await dbPostJournalEntry({
			referenceType: "POLICY_BIND",
			referenceId: policy.id,
			description: `Policy Bound: ${policy.policyNumber || policy.policyNo} (${policy.clientName || 'Client'})`,
			items: journalItemsList,
		}, dbOverride);
	} catch (e) {
		console.warn("[dbAutoPostPolicyBindJournal] Error posting journal:", e);
	}
}

export async function dbAutoPostPaymentJournal(payment: {
	clientId: string;
	policyId: string;
	amount: number;
	paymentMethod?: string;
	description?: string;
}, dbOverride?: any) {
	try {
		const amt = Number(payment.amount || 0);
		if (amt <= 0) return;

		await dbPostJournalEntry({
			referenceType: "CLIENT_PAYMENT",
			referenceId: payment.policyId,
			description: payment.description || `Premium Collection (${payment.paymentMethod || 'Bank Wire'})`,
			items: [
				{ accountCode: "1010", accountName: "Client Trust Bank Account", debit: amt, credit: 0 },
				{ accountCode: "1200", accountName: "Accounts Receivable (Clients)", debit: 0, credit: amt },
			]
		}, dbOverride);
	} catch (e) {
		console.warn("[dbAutoPostPaymentJournal] Error posting journal:", e);
	}
}

export async function dbAutoPostCommissionJournal(commission: {
	commissionId: string;
	amount: number;
	carrierRef?: string;
	statementNo?: string;
	policyId?: string;
	policyNo?: string;
	insurerName?: string;
	description?: string;
	entryDate?: string;
}, dbOverride?: any) {
	try {
		const amt = Math.round(Number(commission.amount || 0) * 100) / 100;
		if (amt <= 0) return null;

		const db = dbOverride || await getQueryDb();

		// Check idempotency: avoid duplicate posting for the exact same commission record
		const existing = await db.select().from(journalEntries).where(
			and(
				eq(journalEntries.referenceType, "COMMISSION_RECEIPT"),
				eq(journalEntries.referenceId, commission.commissionId)
			)
		);
		if (existing && existing.length > 0) {
			console.log("[dbAutoPostCommissionJournal] Journal entry already exists for commission:", commission.commissionId);
			return existing[0];
		}

		// Resolve policy / carrier details if not explicitly passed
		let policyNo = commission.policyNo || "";
		let insurerName = commission.insurerName || "";

		if (!policyNo || !insurerName) {
			try {
				const commList = await db.select().from(commissions).where(eq(commissions.id, commission.commissionId)).limit(1);
				if (commList && commList.length > 0) {
					const cRow = commList[0];
					const pId = commission.policyId || cRow.policyId;
					if (pId) {
						const polList = await db.select().from(policies).where(eq(policies.id, pId)).limit(1);
						if (polList && polList.length > 0) {
							policyNo = policyNo || polList[0].policyNumber || polList[0].id;
							insurerName = insurerName || polList[0].carrier || polList[0].insurer || "";
						}
					}
					if (!commission.carrierRef && cRow.carrierRef) {
						commission.carrierRef = cRow.carrierRef;
					}
					if (!commission.statementNo && cRow.statementNo) {
						commission.statementNo = cRow.statementNo;
					}
				}
			} catch (lookupErr) {
				console.warn("[dbAutoPostCommissionJournal] Policy lookup warning:", lookupErr);
			}
		}

		const refTag = commission.statementNo || commission.carrierRef || "Direct";
		const narrative = commission.description || `Commission Payout Transfer: ${policyNo ? policyNo + " " : ""}${insurerName ? `(${insurerName}) ` : ""}- Stmt ${refTag}`.trim();

		return await dbPostJournalEntry({
			referenceType: "COMMISSION_RECEIPT",
			referenceId: commission.commissionId,
			entryDate: commission.entryDate || now().split("T")[0],
			description: narrative,
			items: [
				{
					accountCode: "1020",
					accountName: "Operating / Office Bank Account",
					debit: amt,
					credit: 0,
					description: `Earned Commission Payout ${policyNo ? `- ${policyNo}` : ""}`.trim(),
				},
				{
					accountCode: "1010",
					accountName: "Client Trust Bank Account",
					debit: 0,
					credit: amt,
					description: `Fiduciary Trust Sweep to Operating ${policyNo ? `- ${policyNo}` : ""}`.trim(),
				},
			],
		}, db);
	} catch (e) {
		console.warn("[dbAutoPostCommissionJournal] Error posting journal:", e);
		return null;
	}
}

export async function dbAutoRevertCommissionJournal(commissionId: string, dbOverride?: any) {
	try {
		if (!commissionId) return { success: false };
		const db = dbOverride || await getQueryDb();

		const entries = await db.select().from(journalEntries).where(
			and(
				eq(journalEntries.referenceType, "COMMISSION_RECEIPT"),
				eq(journalEntries.referenceId, commissionId)
			)
		);

		for (const entry of entries) {
			const items = await db.select().from(journalItems).where(eq(journalItems.journalEntryId, entry.id));
			// Revert gl_accounts balance changes
			for (const item of items) {
				const netReversal = (item.credit || 0) - (item.debit || 0);
				if (Math.abs(netReversal) > 0) {
					try {
						await db.update(glAccounts)
							.set({ balance: sql`${glAccounts.balance} + ${netReversal}` })
							.where(eq(glAccounts.code, item.accountCode));
					} catch (balErr) {
						console.warn("[dbAutoRevertCommissionJournal] Reversal balance update warning:", balErr);
					}
				}
			}

			// Delete journal items & entry
			await db.delete(journalItems).where(eq(journalItems.journalEntryId, entry.id));
			await db.delete(journalEntries).where(eq(journalEntries.id, entry.id));
		}
		return { success: true, count: entries.length };
	} catch (e) {
		console.warn("[dbAutoRevertCommissionJournal] Error reverting journal:", e);
		return { success: false, error: e };
	}
}

export async function dbSyncMissingCommissionJournals(dbOverride?: any) {
	try {
		const db = dbOverride || await getQueryDb();
		const receivedCommissions = await db.select().from(commissions).where(
			eq(commissions.status, "Received")
		);

		if (!receivedCommissions || receivedCommissions.length === 0) {
			return { synced: 0 };
		}

		// Batch fetch all existing COMMISSION_RECEIPT journal reference IDs in 1 fast query
		const existingEntries = await db.select({ referenceId: journalEntries.referenceId })
			.from(journalEntries)
			.where(eq(journalEntries.referenceType, "COMMISSION_RECEIPT"));
		const existingSet = new Set(
			(existingEntries || []).map((e: any) => String(e.referenceId || "")).filter(Boolean)
		);

		let synced = 0;
		for (const comm of receivedCommissions) {
			const amt = Number(comm.amount || 0);
			if (amt <= 0) continue;

			if (!existingSet.has(String(comm.id))) {
				await dbAutoPostCommissionJournal({
					commissionId: comm.id,
					amount: amt,
					policyId: comm.policyId || undefined,
					carrierRef: comm.carrierRef || comm.sourceRecordId || undefined,
					statementNo: comm.statementNo || undefined,
					entryDate: comm.receivedDate ? String(comm.receivedDate).split("T")[0] : undefined,
				}, db);
				existingSet.add(String(comm.id));
				synced++;
			}
		}
		return { synced };
	} catch (e) {
		console.warn("[dbSyncMissingCommissionJournals] Warning:", e);
		return { synced: 0 };
	}
}

export async function dbAutoPostEndorsementJournal(endorsement: {
	endorsementId: string;
	endorsementNo: string;
	policyId: string;
	netDelta: number;
	commissionAdjustment: number;
	effectiveDate: string;
	description: string;
}, dbOverride?: any) {
	try {
		const delta = Number(endorsement.netDelta || 0);
		if (Math.abs(delta) <= 0) return;

		const commAdj = Number(endorsement.commissionAdjustment || 0);
		const netUnderwriter = delta - commAdj;

		if (delta > 0) {
			await dbPostJournalEntry({
				referenceType: "ENDORSEMENT",
				referenceId: endorsement.endorsementId,
				description: endorsement.description,
				items: [
					{ accountCode: "1200", accountName: "Accounts Receivable (Clients)", debit: delta, credit: 0 },
					{ accountCode: "2010", accountName: "Underwriter / Insurer Payable", debit: 0, credit: netUnderwriter },
					{ accountCode: "4010", accountName: "Brokerage Commission Revenue", debit: 0, credit: commAdj },
				]
			}, dbOverride);
		} else {
			const absDelta = Math.abs(delta);
			const absComm = Math.abs(commAdj);
			const absUw = Math.abs(netUnderwriter);
			await dbPostJournalEntry({
				referenceType: "ENDORSEMENT",
				referenceId: endorsement.endorsementId,
				description: endorsement.description,
				items: [
					{ accountCode: "2010", accountName: "Underwriter / Insurer Payable", debit: absUw, credit: 0 },
					{ accountCode: "4010", accountName: "Brokerage Commission Revenue", debit: absComm, credit: 0 },
					{ accountCode: "1200", accountName: "Accounts Receivable (Clients)", debit: 0, credit: absDelta },
				]
			}, dbOverride);
		}
	} catch (e) {
		console.warn("[dbAutoPostEndorsementJournal] Error posting journal:", e);
	}
}

/**
 * ── Bank Statement Batch Reconciliation (Pure SQLite) ──
 * Atomically marks installments Paid, adds transaction receipts,
 * and posts balanced double-entry journals.
 */
export async function dbReconcileBankStatementBatch(reconciliations: Array<{
	installmentId?: string;
	policyId?: string;
	clientId?: string;
	amount: number;
	date: string;
	paymentMethod?: string;
	reference: string;
	description?: string;
	clientName?: string;
	policyNo?: string;
}>) {
	const db = await getQueryDb();
	let clearedCount = 0;
	let totalClearedAmount = 0;

	for (const item of reconciliations) {
		const amt = Number(item.amount || 0);
		if (amt <= 0) continue;

		// 1. If installment ID provided, update installment to Paid
		if (item.installmentId) {
			await db.update(policyInstallments)
				.set({
					status: "Paid",
					paidDate: item.date,
					notes: sql`COALESCE(${policyInstallments.notes}, '') || ' | Reconciled via Bank Statement (Ref: ' || ${item.reference} || ')'`,
					updatedAt: now(),
				})
				.where(eq(policyInstallments.id, item.installmentId));
		}

		// 2. If policy ID provided, ensure policy status is active
		if (item.policyId) {
			await db.update(policies)
				.set({
					status: "Active",
					updatedAt: now(),
				})
				.where(eq(policies.id, item.policyId));
		}

		// 3. Record transaction in transactions table
		const txId = newId();
		await db.insert(transactions).values({
			id: txId,
			policyId: item.policyId || null,
			clientId: item.clientId || null,
			type: "Payment",
			txType: "Payment",
			amount: amt,
			premium: amt,
			date: item.date,
			effectiveDate: item.date,
			paymentMethod: item.paymentMethod || "Direct Bank Deposit",
			reference: item.reference,
			status: "Settled",
			description: item.description || `Bank Statement Reconciled Payment: ${item.reference}`,
			note: `Bank Statement Match: ${item.reference}`,
			policyNumber: item.policyNo || null,
			clientName: item.clientName || null,
			sourceRecordId: item.reference,
			sourceSystem: "Bank Statement Reconciler",
			createdAt: now(),
			updatedAt: now(),
		});

		// 4. Post Double-Entry Journal Entry (Dr 1010 Trust Bank, Cr 1200 A/R)
		await dbPostJournalEntry({
			referenceType: "CLIENT_PAYMENT",
			referenceId: item.policyId || item.reference,
			description: item.description || `Bank Statement Reconciled Payment (${item.reference})`,
			items: [
				{ accountCode: "1010", accountName: "Client Trust Bank Account", debit: amt, credit: 0 },
				{ accountCode: "1200", accountName: "Accounts Receivable (Clients)", debit: 0, credit: amt },
			],
		});

		clearedCount++;
		totalClearedAmount += amt;
	}

	void dbInsertAuditLog({
		actionType: "BANK_RECONCILIATION_POSTED",
		entityType: "TRANSACTION",
		entityId: `batch_${clearedCount}`,
		metadata: {
			clearedCount,
			totalClearedAmount: Math.round(totalClearedAmount * 100) / 100,
		},
	});

	return { clearedCount, totalClearedAmount: Math.round(totalClearedAmount * 100) / 100 };
}

/**
 * ── Fiduciary-to-Operating Commission Sweep Engine (Pure SQLite) ──
 * Calculates unlocked brokerage commissions from Client Trust (1010)
 * and generates balanced inter-bank sweep vouchers into Operating Bank (1020).
 */
export async function dbExecuteCommissionSweep(options?: {
	sweepAmount?: number;
	note?: string;
}) {
	const db = await getQueryDb();

	// 1. Calculate total earned commission across all active policies
	const pols = await db.select({
		id: policies.id,
		grossPremium: policies.grossPremium,
		commissionAmt: policies.commissionAmt,
		commissionRate: policies.commissionRate,
	}).from(policies);

	let totalEarnedCommission = 0;
	for (const p of pols) {
		const cAmt = Number(p.commissionAmt || 0);
		const gPrem = Number(p.grossPremium || 0);
		const cRate = Number(p.commissionRate || 12.5);
		const earned = cAmt > 0 ? cAmt : (gPrem * (cRate > 1 ? cRate / 100 : cRate));
		totalEarnedCommission += earned;
	}

	// 2. Calculate already swept commissions from journal_items
	const sweptRecords = await db.select({
		totalSwept: sql<number>`SUM(${journalItems.debit})`,
	}).from(journalItems)
		.innerJoin(journalEntries, eq(journalItems.journalEntryId, journalEntries.id))
		.where(
			and(
				eq(journalItems.accountCode, "1020"),
				eq(journalEntries.referenceType, "COMMISSION_RECEIPT")
			)
		);

	const alreadySwept = Number(sweptRecords[0]?.totalSwept || 0);
	const pendingToSweep = Math.max(0, Math.round((totalEarnedCommission - alreadySwept) * 100) / 100);

	const amountToSweep = options?.sweepAmount ? Math.min(options.sweepAmount, pendingToSweep) : pendingToSweep;

	if (amountToSweep <= 0) {
		return {
			success: false,
			message: "No pending commission available to sweep. Operating bank is fully synchronized.",
			sweptAmount: 0,
			alreadySwept,
			pendingToSweep: 0,
		};
	}

	// 3. Post Fiduciary Commission Transfer Journal
	const jEntry = await dbPostJournalEntry({
		referenceType: "COMMISSION_RECEIPT",
		referenceId: `SWEEP-${Date.now().toString(36).toUpperCase()}`,
		description: options?.note || `Fiduciary Commission Transfer from Client Trust to Operating Capital`,
		items: [
			{ accountCode: "1020", accountName: "Operating Bank Account", debit: amountToSweep, credit: 0 },
			{ accountCode: "1010", accountName: "Client Trust Bank Account", debit: 0, credit: amountToSweep },
		],
	});

	void dbInsertAuditLog({
		actionType: "COMMISSION_SWEEP_EXECUTED",
		entityType: "COMMISSION",
		entityId: jEntry?.id || null,
		metadata: {
			amount: amountToSweep,
			journalEntryId: jEntry?.id,
			note: options?.note,
		},
	});

	return {
		success: true,
		sweptAmount: amountToSweep,
		journalEntryId: jEntry.id,
		alreadySwept: alreadySwept + amountToSweep,
		pendingToSweep: Math.round((pendingToSweep - amountToSweep) * 100) / 100,
	};
}
