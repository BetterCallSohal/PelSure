import useAuthStore from "../store/useAuthStore";
import type { Client } from "../types/client";

// Global registered store bridge to guarantee 0 circular import deadlock
declare global {
	var __pelsure_registered_store__: any;
	var __pelsure_store__: any;
}

export function registerAppStore(store: any) {
	if (typeof globalThis !== "undefined") {
		globalThis.__pelsure_registered_store__ = store;
		globalThis.__pelsure_store__ = store;
	}
}

export function getAppStore(): any {
	if (typeof globalThis !== "undefined") {
		if (globalThis.__pelsure_registered_store__ && typeof globalThis.__pelsure_registered_store__.setState === "function") {
			return globalThis.__pelsure_registered_store__;
		}
		if (globalThis.__pelsure_store__ && typeof globalThis.__pelsure_store__.setState === "function") {
			return globalThis.__pelsure_store__;
		}
	}
	return undefined;
}

function uuidv4(): string {
	if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
		return crypto.randomUUID();
	}
	return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
		const r = (Math.random() * 16) | 0;
		const v = c === "x" ? r : (r & 0x3) | 0x8;
		return v.toString(16);
	});
}

const useAppStore: any = new Proxy({}, {
	get(_target, prop) {
		const store = getAppStore();
		if (!store) return undefined;
		const val = store[prop];
		if (typeof val === "function") {
			return val.bind(store);
		}
		return val;
	},
	apply(_target, _thisArg, args) {
		const store = getAppStore();
		if (typeof store === "function") {
			return store(...args);
		}
		return undefined;
	}
});
import {
	dbDeleteClaim,
	dbDeleteClient,
	dbReactivateClient,
	dbForcePurgeClient,
	dbForcePurgeClients,
	dbDeleteCommission,
	dbDeleteFollowup,
	dbDeletePolicy,
	dbDeleteQuoteDraft,
	dbGetClaims,
	dbGetClaimsPaged,
	dbGetClaimKPIs,
	dbGetClientKPIs,
	dbGetClients,
	dbGetClientsPaged,
	dbGetClientById,
	dbGetCommissions,
	dbGetCommissionsPaged,
	dbGetCommissionKPIs,
	dbGetFollowups,
	dbGetFollowupsPaged,
	dbGetFollowupKPIs,
	dbGetPolicies,
	dbGetPoliciesPaged,
	dbGetRenewalsPaged,
	dbGetCarrierPlacementMix,
	dbGetPriorityRadarKPIs,
	dbGetRecentDashboardRadar,
	dbGetPolicyKPIs,
	dbGetSavedQuotes,
	dbGetQuoteDrafts,
	dbGetQuoteDraftsPaged,
	dbGetQuoteKPIs,
	dbGetPersistedQuoteRefs,
	dbGetTransactions,
	dbGetAuditLogs,
	dbInsertAuditLog,
	dbInsertClaim,
	dbInsertClient,
	dbInsertCommission,
	dbInsertFollowup,
	dbInsertPolicy,
	dbInsertQuoteDraft,
	dbInsertTransaction,
	dbUpdateClaim,
	dbUpdateClient,
	dbUpdateCommission,
	dbUpdateFollowup,
	dbUpdatePolicy,
	dbUpdateQuoteDraft,
	dbInspectPolicyDependencies,
	dbInspectClientDependencies,
	dbInspectClientsBulk,
	dbCancelPolicy,
	dbArchiveClient,
	dbArchiveClients,
	dbGetClientActivity,
	dbGetSettings,
	dbSaveSettings,
	dbGetLeads,
	dbGetLeadsPaged,
	dbInsertLead,
	dbUpdateLead,
	dbDeleteLead,
	dbGetLeadById,
	dbInsertEndorsement,
	dbGetEndorsementsByPolicyId,
	dbGetEndorsements,
	dbGenerateInstallments,
	dbGetInstallmentsByPolicyId,
	dbGetAllInstallments,
	dbUpdateInstallmentStatus,
	dbGetUpcomingInstallments,
	dbPostJournalEntry,
	dbGetJournalEntries,
	dbGetGlAccounts,
	dbGetTrialBalance,
	dbExportGeneralLedgerCsv,
} from "./queries";
import { getDb } from "./index";
import { getDefaultCertificatePrefix, isDefaultCertificatePrefix, generateForSeries, nextAvailableForSeries, previewForSeries } from "../lib/numbering";

type Row = Record<string, any>;

export function stableStringify(obj: any): string {
	if (obj === null || obj === undefined) return "null";
	if (typeof obj !== "object") return JSON.stringify(obj);
	if (Array.isArray(obj)) return "[" + obj.map(stableStringify).join(",") + "]";
	const keys = Object.keys(obj).sort();
	const parts = keys.map(k => {
		if (k === 'updatedAt' || k === 'savedAt' || k === 'createdAt' || k === 'data' || k === '__numberingMeta') return ''; // Ignore timestamps and internal meta
		const val = obj[k];
		if (val === undefined) return '';
		return `"${k}":${stableStringify(val)}`;
	}).filter(Boolean);
	return "{" + parts.join(",") + "}";
}

type ClientPayload = Partial<Client> & Row;
type NumberingMeta = {
	key: NumberingSeriesKey;
	generated: string;
	oldNextNumber: number | null;
	nextNumber: number;
	nextMeta: Record<string, any>;
};

const nowIso = () => new Date().toISOString();

let dbWriteQueue: Promise<void> = Promise.resolve();

async function runQueuedDbWrite<T>(task: () => Promise<T>): Promise<T> {
	const run = dbWriteQueue.then(task, task);
	dbWriteQueue = run.then(
		() => undefined,
		() => undefined,
	);
	return run;
}

async function reloadDbSlices() {
	const [policiesData, transactionsData, commissionsData] = await Promise.all([
		dbGetPolicies(),
		dbGetTransactions(),
		dbGetCommissions(),
	]);

	const cleanPolicies = (policiesData ?? []).filter((p: any) => p && typeof p === "object" && p.id);
	const cleanTransactions = (transactionsData ?? []).filter((t: any) => t && typeof t === "object" && t.id);
	const cleanCommissions = (commissionsData ?? []).filter((c: any) => c && typeof c === "object" && c.id);

	useAppStore.setState({
		policies: cleanPolicies,
		transactions: cleanTransactions,
		commissions: cleanCommissions,
	});

	return {
		policies: cleanPolicies,
		transactions: cleanTransactions,
		commissions: cleanCommissions,
	};
}

async function recoverCommittedBind(policyId: string, expectCommission: boolean) {
	if (!policyId) return null;

	try {
		const [policiesData] = await Promise.all([
			dbGetPolicies(),
		]);

		const policy = (policiesData ?? []).find((row: Row) => String(row?.id) === String(policyId)) || null;
		if (!policy) return null;

		const refreshed = await reloadDbSlices();

		return {
			policy,
			policies: refreshed.policies,
			transactions: refreshed.transactions,
			commissions: refreshed.commissions,
		};
	} catch (err) {
		console.warn("[recoverCommittedBind] recovery check failed", err);
		return null;
	}
}

function normalizeTransactionType(value: unknown) {
	const raw = String(value ?? "").trim();
	const key = raw.toLowerCase().replace(/\s+/g, " ");

	if (!key) return "New Business";
	if (key === "new business") return "New Business";
	if (key === "endorsement") return "Endorsement";
	if (key === "requote" || key === "requoted") return "Requote";
	if (key === "rebound" || key === "reinstatement") return "Rebound";
	if (key === "renewal") return "Renewal";
	if (key === "correction" || key === "edited") return "Correction";
	if (key === "cancellation") return "Cancellation";
	if (key === "carrier change") return "Carrier Change";

	return raw || "New Business";
}

function resolveCommissionAction(draft: Row, policy: Row) {
	const transactionType = normalizeTransactionType(draft.transactionType ?? draft.bindEvent ?? draft.event ?? draft._event ?? policy.transactionType);
	const previousPremium = Number(draft.previousPremium ?? policy.previousPremium ?? policy.premium ?? policy.annualPremium ?? 0) || 0;
	const grossPremium = Number(draft.grossPremium ?? policy.premium ?? policy.annualPremium ?? 0) || 0;

	if (transactionType === "Endorsement") {
		return grossPremium === previousPremium ? "skip" : "delta";
	}
	if (transactionType === "Cancellation") return "reversal";
	if (transactionType === "New Business" || transactionType === "Renewal" || transactionType === "Carrier Change") return "full";
	return "skip";
}

function shouldCreateCommissionRow(draft: Row | null | undefined, policy: Row | null | undefined) {
	if (draft) {
		return resolveCommissionAction(draft, policy || {}) !== "skip";
	}
	if (policy) {
		const prem = Number(policy.grossPremium ?? policy.premium ?? policy.annualPremium ?? 0);
		const commAmt = Number(policy.commissionAmt ?? policy.commissionAmount ?? 0);
		const commRate = Number(policy.commissionRate ?? policy.commissionPercentage ?? 0);
		return commAmt > 0 || (prem > 0 && commRate > 0);
	}
	return false;
}

function buildCommissionRow(draft: Row | null | undefined, policy: Row) {
	const safeDraft = draft || {};
	const toFiniteNumber = (value: unknown, fallback = 0) => {
		const numeric = Number(value);
		return Number.isFinite(numeric) ? numeric : fallback;
	};
	const transactionType = normalizeTransactionType(safeDraft.transactionType ?? safeDraft.bindEvent ?? safeDraft.event ?? safeDraft._event ?? policy.transactionType ?? "New Business");
	const commissionAction = safeDraft.commissionAction ?? (draft ? resolveCommissionAction(safeDraft, policy) : "full");
	const grossPremium = toFiniteNumber(safeDraft.grossPremium ?? policy.grossPremium ?? policy.premium ?? policy.annualPremium, 0);
	const previousPremium = toFiniteNumber(safeDraft.previousPremium ?? policy.previousPremium ?? policy.premium ?? policy.annualPremium, 0);
	const previousCommissionAmount = toFiniteNumber(safeDraft.previousCommissionAmount ?? policy.previousCommissionAmount ?? policy.commissionAmount ?? policy.commissionAmt, 0);
	const premiumDelta = toFiniteNumber(safeDraft.premiumDelta ?? (grossPremium - previousPremium), 0);

	const commissionRate = toFiniteNumber(safeDraft.commissionRate ?? policy.commissionRate ?? policy.commissionPercentage, 0);
	const defaultAmt = grossPremium > 0 && commissionRate > 0 ? (grossPremium * commissionRate) / 100 : 0;
	const commissionAmount = toFiniteNumber(safeDraft.commissionAmount ?? policy.commissionAmount ?? policy.commissionAmt, defaultAmt);

	const metadata = {
		carrier: safeDraft.carrier ?? policy.carrier ?? policy.insurer ?? policy.insurerName ?? null,
		insurer: safeDraft.insurer ?? policy.insurer ?? policy.carrier ?? policy.insurerName ?? null,
		policyType: safeDraft.policyType ?? policy.policyType ?? null,
		transactionType,
		commissionAction,
		lineType: safeDraft.lineType ?? null,
		grossPremium,
		previousPremium,
		previousCommissionAmount,
		premiumDelta,
		taxLabel: safeDraft.taxLabel ?? null,
		taxRate: safeDraft.taxRate ?? null,
		taxAmount: safeDraft.taxAmount ?? null,
		totalPayable: safeDraft.totalPayable ?? null,
		commissionRate,
		commissionAmount,
		overrideNote: safeDraft.overrideNote ?? null,
		quoteRef: safeDraft.quoteRef ?? policy.quoteRef ?? null,
		bindDate: safeDraft.bindDate ?? policy.effectiveDate ?? policy.startDate ?? null,
		carrierPolicyNo: policy.carrierPolicyNo ?? policy.carrier_policy_no ?? null,
		carrierRef: policy.carrierPolicyNo ?? policy.carrier_policy_no ?? null,
		statementRef: policy.carrierPolicyNo ?? policy.policyNumber ?? null,
		previewSource: safeDraft.previewSource ?? null,
	};

	return {
		agentId: safeDraft.agentId ?? policy.agentId ?? null,
		agencyId: JSON.stringify(metadata),
		policyId: safeDraft.policyId ?? policy.id,
		clientId: safeDraft.clientId ?? policy.clientId,
		amount: commissionAction === "reversal" ? -Math.abs(toFiniteNumber(commissionAmount, previousCommissionAmount || 0)) : toFiniteNumber(commissionAmount, 0),
		percentage: toFiniteNumber(commissionRate, 0),
		status: safeDraft.status ?? (commissionAction === "reversal" ? "reversal" : commissionAction === "delta" ? "adjustment" : commissionAction === "skip" ? "skipped" : "pending"),
		expectedDate: safeDraft.expectedReceiveDate ?? policy.effectiveDate ?? policy.startDate ?? null,
		receivedDate: safeDraft.receivedDate ?? null,
		carrierRef: policy.carrierPolicyNo ?? policy.carrier_policy_no ?? null,
		statementNo: policy.carrierPolicyNo ?? policy.policyNumber ?? null,
		createdAt: safeDraft.createdAt ?? nowIso(),
		updatedAt: nowIso(),
	};
}

function friendlyDbWriteMessage(step: string, scope: string) {
	if (step === "policy insert failed") {
		return scope === "updatePolicy" ? "policy record could not be updated" : "policy record could not be saved";
	}
	if (step === "transaction insert failed") {
		return "transaction record could not be saved";
	}
	if (step === "commission insert failed") {
		return "commission record could not be created";
	}
	return scope === "updatePolicy" ? "policy record could not be updated" : "policy record could not be saved";
}

function wrapDbStepError(scope: string, step: string, error: unknown) {
	const reason = error instanceof Error ? error.message : String(error);
	console.error(`[${scope}] ${step}`, { error });
	const wrapped = new Error(`${step}: ${reason}`);
	(wrapped as any).cause = error;
	return wrapped;
}

function normalizePolicyType(value: unknown, fallback?: unknown) {
	const raw = String(value ?? "").trim();
	const fb = String(fallback ?? "").trim();
	const key = raw.toLowerCase().replace(/\s+/g, " ").trim();
	if (key === "commercial" || key === "commercial lines" || key === "commerciallines" || key === "business") {
		if (fb && !["commercial", "commercial lines", "commerciallines", "business"].includes(fb.toLowerCase().trim())) {
			return fb;
		}
		return "Business";
	}
	if (!raw) return fb || null;
	return raw;
}

function isUuidLike(value: unknown) {
	const text = String(value ?? "").trim();
	return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(text);
}

function makeTransactionLog(policy: Row, event: string, note: string) {
	const gross = Number(policy.grossPremium ?? policy.annualPremium ?? policy.premium ?? 0);
	const tax = Number(policy.taxAmount ?? (gross > 0 ? gross * 0.08 : 0));
	const stamp = Number(policy.stampDuty ?? 10);
	const totalPayable = Number(
		policy.totalPayable ??
		policy.totalDue ??
		policy.totalAmount ??
		(gross + tax + stamp)
	);

	const plan = String(policy.paymentPlan || policy.payment_plan || (policy.data && typeof policy.data === "object" ? policy.data.paymentPlan : null) || policy.planType || "LUMP_SUM").toUpperCase();
	const isMultiPay = plan !== "LUMP_SUM" && plan !== "ANNUAL" && plan !== "FULL UPFRONT" && !plan.includes("LUMP");
	let inceptionAmt = Number(policy.inceptionAmount || policy.inception_amount || policy.initialInstallmentAmount || (policy.data && typeof policy.data === "object" ? policy.data.inceptionAmount : 0) || 0);
	if (isMultiPay && (!inceptionAmt || inceptionAmt <= 0)) {
		const count = plan.includes("12") ? 12 : plan.includes("10") ? 10 : plan.includes("QUARTER") ? 4 : plan.includes("SEMI") ? 2 : 1;
		if (count > 1) {
			const baseTotal = totalPayable > 0 ? totalPayable : gross;
			inceptionAmt = Math.round((baseTotal / count) * 100) / 100;
		}
	}
	const txAmount = (isMultiPay && inceptionAmt > 0)
		? inceptionAmt
		: (totalPayable > 0 ? totalPayable : gross);

	const defaultRef = isMultiPay
		? (policy.policyNumber ? `${policy.policyNumber}-INS-01` : (policy.quoteRef ? `${policy.quoteRef}-INS-01` : null))
		: (policy.carrierTxnId ?? policy.reference ?? (policy.quoteRef ? `${policy.quoteRef}` : null));
	const paymentRef = policy.paymentReference || defaultRef;

	return {
		id: uuidv4(),
		policyId: policy.id,
		clientId: policy.clientId ?? null,
		event: event,
		txType: event,
		type: event,
		carrier: policy.carrier ?? policy.insurer ?? null,
		insurer: policy.carrier ?? policy.insurer ?? null,
		policyNumber: policy.policyNumber ?? policy.policyNo ?? null,
		policyType: normalizePolicyType(
			policy.policyType,
			policy.setup?.policyType || (policy.data && typeof policy.data === "object" ? policy.data.setup?.policyType || policy.data.policyType : null)
		),
		clientName: policy.clientName ?? null,
		clientPhoto: policy.clientPhoto ?? policy.photo ?? null,
		premium: isMultiPay && inceptionAmt > 0 ? inceptionAmt : gross,
		grossPremium: gross,
		taxAmount: tax,
		stampDuty: stamp,
		totalPayable: totalPayable,
		amount: txAmount,
		effectiveDate: policy.paymentDate ?? policy.effectiveDate ?? null,
		expiryDate: policy.expiryDate ?? null,
		date: policy.paymentDate ? `${policy.paymentDate}T12:00:00.000Z` : nowIso(),
		reference: paymentRef,
		paymentMethod: policy.paymentMethod ?? (String(policy.settlementChannel || "").includes("Portal") ? "Direct Insurer Portal / Link" : "Bank Wire / Transfer"),
		status: policy.paymentStatus ?? "Settled",
		sourceRecordId: paymentRef,
		sourceSystem: "PelSure Policy Inception",
		note: note,
		description: note,
		createdAt: nowIso(),
		updatedAt: nowIso(),
	};
}

export type NumberingSeriesKey = "policy" | "quote" | "proforma" | "claim" | "invoice" | "receipt" | "client" | "certificate" | "closingStatement" | "journal";

function getDocumentNumberFields(key: NumberingSeriesKey) {
	switch (key) {
		case "claim":
			return { collection: "claims", fields: ["claimNumber", "claimNo", "claim_number"] };
		case "client":
			return { collection: "clients", fields: ["clientNumber", "clientNo", "client_number"] };
		case "lead":
			return { collection: "leads", fields: ["leadNumber", "lead_number"] };
		case "proforma":
			return { collection: "quoteDrafts", fields: ["proformaRef", "quoteRef", "refNum"] };
		case "quote":
			return { collection: "quoteDrafts", fields: ["quoteRef", "refNum", "quote_ref"] };
		case "certificate":
			return { collection: "policies", fields: ["certificateNumber", "certNo", "certificate_number"] };
		case "closingStatement":
			return { collection: "policies", fields: ["closingStatementRef", "csRef", "statementNo", "closing_statement_ref"] };
		case "journal":
			return { collection: "journalEntries", fields: ["entryNumber", "entry_number"] };
		case "policy":
		default:
			return { collection: "policies", fields: ["policyNumber", "policyNo", "policy_number"] };
	}
}

function readNumberingValue(row: Row, fields: string[]) {
	for (const field of fields) {
		const value = row?.[field];
		if (value != null && String(value).trim()) return String(value).trim();
	}
	return null;
}

function extractTrailingNumber(reference: string) {
	const match = String(reference ?? "").match(/(\d+)(?!.*\d)/);
	return match ? Number(match[1]) : null;
}

export async function allocateDocumentNumber(key: NumberingSeriesKey) {
	const storedSettings = (await dbGetSettings()) || {};
	const documentNumbering = storedSettings.documentNumbering || {};
	const regionCode = String(storedSettings.regionCode || storedSettings.countryCode || "").toUpperCase();
	const defaultCertPrefix = getDefaultCertificatePrefix(regionCode);
	const DEFAULT_SERIES: Record<string, any> = {
		lead: { prefix: "LD", suffix: "", startingNumber: 1, paddingLength: 4, includeYear: true, includeMonth: false, includeRegionCode: true },
		policy: { prefix: "POL", suffix: "", startingNumber: 1, paddingLength: 4, includeYear: true, includeMonth: false, includeRegionCode: true },
		quote: { prefix: "QUO", suffix: "", startingNumber: 1, paddingLength: 4, includeYear: true, includeMonth: false, includeRegionCode: true },
		proforma: { prefix: "EST", suffix: "", startingNumber: 1, paddingLength: 4, includeYear: true, includeMonth: false, includeRegionCode: true },
		certificate: { prefix: defaultCertPrefix, suffix: "", startingNumber: 1, paddingLength: 4, includeYear: true, includeMonth: false, includeRegionCode: true },
		claim: { prefix: "CLM", suffix: "", startingNumber: 1, paddingLength: 4, includeYear: true, includeMonth: false, includeRegionCode: true },
		invoice: { prefix: "INV", suffix: "", startingNumber: 1, paddingLength: 4, includeYear: true, includeMonth: false, includeRegionCode: true },
		closingStatement: { prefix: "CS", suffix: "", startingNumber: 1, paddingLength: 4, includeYear: true, includeMonth: false, includeRegionCode: true },
		receipt: { prefix: "RCT", suffix: "", startingNumber: 1, paddingLength: 4, includeYear: true, includeMonth: false, includeRegionCode: true },
		client: { prefix: "CLI", suffix: "", startingNumber: 1, paddingLength: 4, includeYear: true, includeMonth: false, includeRegionCode: true },
		journal: { prefix: "JRN", suffix: "", startingNumber: 1, paddingLength: 4, includeYear: true, includeMonth: false, includeRegionCode: false },
	};
	const rawSeries = documentNumbering[key] || {};
	let effectivePrefix = rawSeries.prefix;
	if (key === "certificate" && (!effectivePrefix || isDefaultCertificatePrefix(effectivePrefix))) {
		effectivePrefix = defaultCertPrefix;
	}
	const series = { ...DEFAULT_SERIES[key], ...rawSeries, ...(effectivePrefix ? { prefix: effectivePrefix } : {}) };
	const { collection, fields } = getDocumentNumberFields(key);

	// Find the highest sequence number ever observed across active items, audit transactions, and settings
	const currentState = useAppStore.getState() as Row;
	const existingRows = Array.isArray(currentState[collection]) ? currentState[collection] : [];
	const transactionRows = Array.isArray(currentState.transactions) ? currentState.transactions : [];

	let maxObservedSeq = 0;
	const scanForMaxSeq = (rowList: Row[], fieldNames: string[]) => {
		for (const r of rowList) {
			for (const f of fieldNames) {
				const val = String(r?.[f] || "").trim();
				if (val) {
					const match = val.match(/(\d+)(?!.*\d)/);
					if (match) {
						const num = parseInt(match[1], 10);
						// Sequence counters are realistic (1 to 49999); larger values are timestamps or random hashes
						if (Number.isFinite(num) && num < 50000 && num > maxObservedSeq) {
							maxObservedSeq = num;
						}
					}
				}
			}
		}
	};

	scanForMaxSeq(existingRows, fields);
	if (key === "policy") {
		scanForMaxSeq(transactionRows, ["policyNo", "policyNumber", "policy_number"]);
	}
	if (maxObservedSeq === 0) {
		try {
			const { getRawDb } = await import("./index");
			const rawDb = getRawDb();
			if (rawDb && typeof rawDb.select === "function") {
				const queryMap: Record<string, string> = {
					clients: "SELECT client_number FROM clients WHERE client_number IS NOT NULL AND client_number != '' ORDER BY rowid DESC LIMIT 200",
					policies: "SELECT policy_number FROM policies WHERE policy_number IS NOT NULL AND policy_number != '' ORDER BY rowid DESC LIMIT 200",
					claims: "SELECT claim_number FROM claims WHERE claim_number IS NOT NULL AND claim_number != '' ORDER BY rowid DESC LIMIT 200",
					leads: "SELECT lead_number FROM leads WHERE lead_number IS NOT NULL AND lead_number != '' ORDER BY rowid DESC LIMIT 200",
					quoteDrafts: "SELECT quote_ref FROM quote_drafts WHERE quote_ref IS NOT NULL AND quote_ref != '' ORDER BY rowid DESC LIMIT 200",
					journalEntries: "SELECT entry_number FROM journal_entries WHERE entry_number IS NOT NULL AND entry_number != '' ORDER BY rowid DESC LIMIT 200",
				};
				const sql = queryMap[collection];
				if (sql) {
					const rows = await rawDb.select(sql);
					scanForMaxSeq(rows || [], fields);
				}
			}
		} catch (e) {
			console.warn("[allocateDocumentNumber] fast SQLite query notice:", e);
		}
	}

	const configuredNext = Number(series.nextNumber);
	const safeConfigured = Number.isFinite(configuredNext) && configuredNext < 50000 ? configuredNext : null;
	const safeStartingNext = Math.max(
		Number(series.startingNumber || 1),
		safeConfigured ?? 1,
		maxObservedSeq > 0 ? maxObservedSeq + 1 : 1
	);
	series.nextNumber = safeStartingNext;
	const initialNextNumber = safeStartingNext;

	let attempt = 0;
	let generated = "";
	let updatedNext = 0;
	let nextMeta: Record<string, any> = {};

	if (key === "quote") {
		const persistedRefs = await dbGetPersistedQuoteRefs();
		const liveRefs = Array.isArray((useAppStore.getState() as Row).quoteDrafts)
			? (useAppStore.getState() as Row).quoteDrafts
				.map((row: Row) => readNumberingValue(row, ["quoteRef", "refNum"]))
				.filter(Boolean)
			: [];
		const generated = nextAvailableForSeries(
			series,
			regionCode,
			Array.from(new Set([...(persistedRefs || []), ...(liveRefs || [])]))
		);
		const nextNumber = extractTrailingNumber(generated);
		const resolvedNextNumber = Math.max(
			safeStartingNext + 1,
			nextNumber != null ? nextNumber + 1 : Number(series.startingNumber || 1)
		);
		return {
			key,
			generated,
			oldNextNumber: initialNextNumber,
			nextNumber: resolvedNextNumber,
			nextMeta: {},
		};
	}

	while (attempt < 1000) {
		const out = generateForSeries(
			series,
			regionCode,
			new Date(),
			{ year: series.lastResetYear, month: series.lastResetMonth },
		);
		generated = out.generated;
		updatedNext = out.updatedNext;
		nextMeta = out.nextMeta || {};

		const hasActiveConflict = generated
			? existingRows.some((row: Row) => readNumberingValue(row, fields) === generated)
			: false;
		const hasTxConflict = (key === "policy" && generated)
			? transactionRows.some((row: Row) => readNumberingValue(row, ["policyNo", "policyNumber"]) === generated)
			: false;

		if (!hasActiveConflict && !hasTxConflict) break;

		series.nextNumber = updatedNext;
		attempt += 1;
	}

	return {
		key,
		generated,
		oldNextNumber: initialNextNumber,
		nextNumber: updatedNext,
		nextMeta,
	};
}

export async function persistDocumentNumberAdvance(meta: NumberingMeta, logLabel: string) {
	const saved = (await dbGetSettings()) || {};
	saved.documentNumbering = saved.documentNumbering || {};
	saved.documentNumbering[meta.key] = saved.documentNumbering[meta.key] || {};
	const series = saved.documentNumbering[meta.key];
	const oldNextNumber = Number.isFinite(Number(series.nextNumber))
		? Number(series.nextNumber)
		: Number(series.startingNumber || 1);
	const targetNext = Math.max(oldNextNumber, Number(meta.nextNumber) || 0);
	series.nextNumber = targetNext;
	if (meta.nextMeta && meta.nextMeta.lastResetYear) {
		series.lastResetYear = meta.nextMeta.lastResetYear;
		series.lastResetMonth = meta.nextMeta.lastResetMonth;
	}
	await dbSaveSettings(saved);
	const syncSettings = typeof window !== "undefined" ? ((window as any).__PELSURE_SYNC_SETTINGS__ || (window as any).__PELSURE_SYNC_SETTINGS__) : null;
	if (typeof syncSettings === "function") {
		try { syncSettings(saved); } catch (e) { /* ignore */ }
	} else {
		const setSettings = typeof window !== "undefined" ? ((window as any).__PELSURE_SET_SETTINGS__ || (window as any).__PELSURE_SET_SETTINGS__) : null;
		if (typeof setSettings === "function") {
			try { setSettings(saved); } catch (e) { /* ignore */ }
		}
	}
	return saved;
}

let initStorePromise: Promise<boolean> | null = null;

export async function initDbStore(force = false): Promise<boolean> {
	if (initStorePromise && !force) {
		return initStorePromise;
	}

	initStorePromise = (async () => {
		try {
			const { setupDatabase } = await import("./index");
			await setupDatabase();

		const state = useAppStore.getState() as Row;
		const hasAllCollections = 
			Array.isArray(state.policies) && state.policies.length > 0 &&
			Array.isArray(state.clients) && state.clients.length > 0 &&
			Array.isArray(state.claims) &&
			Array.isArray(state.commissions) &&
			Array.isArray(state.transactions) &&
			Boolean(state.policyKPIs);

		if (!force && hasAllCollections) {
			console.log("[DB Bridge] Store already populated with active workspace data. Skipping redundant full hydration.");
			return true;
		}

		// Fetch KPIs first (fast native SQL COUNT / SUM aggregates in < 3ms)
		const [
			policyKPIs,
			clientKPIs,
			claimKPIs,
			commissionKPIs,
			quoteKPIs,
			followupKPIs,
		] = await Promise.all([
			dbGetPolicyKPIs(),
			dbGetClientKPIs(),
			dbGetClaimKPIs(),
			dbGetCommissionKPIs(),
			dbGetQuoteKPIs(),
			dbGetFollowupKPIs(),
		]);

		const isLargePolicyBook = (policyKPIs?.total ?? 0) > 500;

		// Load collections with intelligent scale limit (top 250 items cached for in-memory fallbacks)
		const [
			policiesData,
			transactionsData,
			claimsData,
			commissionsData,
			followupsData,
			quoteDraftsData,
			leadsData
		] = await Promise.all([
			dbGetPolicies(undefined, isLargePolicyBook ? { limit: 250 } : undefined),
			dbGetTransactions(),
			dbGetClaims(),
			dbGetCommissions(),
			dbGetFollowups(),
			dbGetSavedQuotes(),
			dbGetLeads(),
		]);

		// Filter out any null/undefined entries
		const cleanPolicies = (policiesData ?? []).filter((p: any) => p && typeof p === "object" && p.id);
		const cleanTransactions = (transactionsData ?? []).filter((t: any) => t && typeof t === "object" && t.id);
		const cleanClaims = (claimsData ?? []).filter((c: any) => c && typeof c === "object" && c.id);
		const cleanCommissions = (commissionsData ?? []).filter((c: any) => c && typeof c === "object" && c.id);
		const cleanFollowups = (followupsData ?? []).filter((f: any) => f && typeof f === "object" && f.id).map((f: any) => ({
			...f,
			type: f.title || "Other",
			note: f.notes || "",
			done: f.status === "Done"
		}));
		const cleanQuoteDrafts = (quoteDraftsData ?? []).filter((q: any) => q && typeof q === "object" && q.id);
		const cleanLeads = (leadsData ?? []).filter((l: any) => l && typeof l === "object" && l.id);

		// Set all at once
		useAppStore.setState({
			policies: cleanPolicies,
			transactions: cleanTransactions,
			claims: cleanClaims,
			commissions: cleanCommissions,
			followups: cleanFollowups,
			quoteDrafts: cleanQuoteDrafts,
			policyKPIs,
			clientKPIs,
			claimKPIs,
			commissionKPIs,
			quoteKPIs,
			followupKPIs,
			leads: cleanLeads,
		});

		// Load commission rules from persisted settings if present
		try {
			const storedSettings = await dbGetSettings();
			if (storedSettings && storedSettings.commissionRules) {
				useAppStore.setState({ commissionRules: storedSettings.commissionRules });
			}
		} catch (err) {
			// ignore — non-fatal
		}

		// Also load clients via the DB-backed hydration path
		await loadClientsDbAction(undefined, force);

		// Pre-populate page 1 of paged collections so tables are immediately hydrated on visit
		try {
			await Promise.allSettled([
				loadClientsPagedDbAction({ page: 1, pageSize: 50, status: "All", clientType: "All Types" }),
				loadPoliciesPagedDbAction({ page: 1, pageSize: 50, status: "All", policyType: "All Types" }),
				loadCommissionsPagedDbAction({ page: 1, pageSize: 50, status: "All" }),
				loadClaimsPagedDbAction({ page: 1, pageSize: 50, status: "All" }),
			]);
		} catch (pagedErr) {
			console.warn("[DB Bridge] Initial paged hydration warning:", pagedErr);
		}

			return true;
		} catch (error) {
			console.error("[DB Bridge] initDbStore failed, using in-memory Zustand:", error);
			return false;
		} finally {
			initStorePromise = null;
		}
	})();

	return initStorePromise;
}

export async function refreshPolicyKPIsDbAction(agentId?: string) {
	try {
		const kpis = await dbGetPolicyKPIs(agentId);
		useAppStore.setState({ policyKPIs: kpis });
		return kpis;
	} catch (err) {
		console.error("Failed to refresh Policy KPIs", err);
		return (useAppStore.getState() as Row).policyKPIs || null;
	}
}

export async function refreshClientKPIsDbAction(agentId?: string) {
	try {
		const kpis = await dbGetClientKPIs(agentId);
		useAppStore.setState({ clientKPIs: kpis });
		return kpis;
	} catch (err) {
		console.error("Failed to refresh Client KPIs", err);
		return (useAppStore.getState() as Row).clientKPIs || null;
	}
}

export async function refreshClaimKPIsDbAction(agentId?: string) {
	try {
		const kpis = await dbGetClaimKPIs(agentId);
		useAppStore.setState({ claimKPIs: kpis });
		return kpis;
	} catch (err) {
		console.error("Failed to refresh Claim KPIs", err);
		return (useAppStore.getState() as Row).claimKPIs || null;
	}
}

export async function refreshCommissionKPIsDbAction(agentId?: string) {
	try {
		const kpis = await dbGetCommissionKPIs(agentId);
		useAppStore.setState({ commissionKPIs: kpis });
		return kpis;
	} catch (err) {
		console.error("Failed to refresh Commission KPIs", err);
		return (useAppStore.getState() as Row).commissionKPIs || null;
	}
}

export async function refreshQuoteKPIsDbAction(agentId?: string) {
	try {
		const kpis = await dbGetQuoteKPIs(agentId);
		useAppStore.setState({ quoteKPIs: kpis });
		return kpis;
	} catch (err) {
		console.error("Failed to refresh Quote KPIs", err);
		return (useAppStore.getState() as Row).quoteKPIs || null;
	}
}

export async function refreshFollowupKPIsDbAction(agentId?: string) {
	try {
		const kpis = await dbGetFollowupKPIs(agentId);
		useAppStore.setState({ followupKPIs: kpis });
		return kpis;
	} catch (err) {
		console.error("Failed to refresh Followup KPIs", err);
		return (useAppStore.getState() as Row).followupKPIs || null;
	}
}

export async function refreshAllKPIsDbAction(agentId?: string) {
	return Promise.all([
		refreshPolicyKPIsDbAction(agentId),
		refreshClientKPIsDbAction(agentId),
		refreshClaimKPIsDbAction(agentId),
		refreshCommissionKPIsDbAction(agentId),
		refreshQuoteKPIsDbAction(agentId),
		refreshFollowupKPIsDbAction(agentId),
	]);
}

export async function loadClientsDbAction(agentId?: string, force = false, limit?: number) {
	try {
		const state = useAppStore.getState() as Row;
		if (!force && !agentId && Array.isArray(state.clients) && state.clients.length > 0) {
			return state.clients;
		}
		const effectiveLimit = limit !== undefined ? limit : 250;
		const rows = await dbGetClients(agentId, effectiveLimit ? { limit: effectiveLimit } : undefined);
		const clients = Array.isArray(rows) ? rows : [];
		useAppStore.setState({ clients, hasMoreClients: false });
		return clients;
	} catch (error) {
		console.error("[DB Bridge] loadClientsDbAction failed", error);
		const fallback = useAppStore.getState() as Row;
		return Array.isArray(fallback.clients) ? fallback.clients : [];
	}
}

export async function loadClientsPagedDbAction(opts?: any) {
	try {
		const res = await dbGetClientsPaged(opts);
		if (!opts?.skipStateUpdate) {
			useAppStore.setState({ pagedClients: res });
		}
		return res;
	} catch (error) {
		console.error("[DB Bridge] loadClientsPagedDbAction failed", error);
		return { items: [], totalCount: 0, page: 1, pageSize: 50, totalPages: 1 };
	}
}

export async function loadPoliciesPagedDbAction(opts?: any) {
	try {
		const res = await dbGetPoliciesPaged(opts);
		if (!opts?.skipStateUpdate) {
			useAppStore.setState({ pagedPolicies: res });
		}
		return res;
	} catch (error) {
		console.error("[DB Bridge] loadPoliciesPagedDbAction failed", error);
		return { items: [], totalCount: 0, page: 1, pageSize: 50, totalPages: 1 };
	}
}

export async function loadRenewalsPagedDbAction(opts?: any) {
	try {
		const res = await dbGetRenewalsPaged(opts);
		if (!opts?.skipStateUpdate) {
			useAppStore.setState({ pagedRenewals: res });
		}
		return res;
	} catch (error) {
		console.error("[DB Bridge] loadRenewalsPagedDbAction failed", error);
		return { items: [], totalCount: 0, page: 1, pageSize: 50, totalPages: 1 };
	}
}

export async function loadCommissionsPagedDbAction(opts?: any) {
	try {
		const res = await dbGetCommissionsPaged(opts);
		if (!opts?.skipStateUpdate) {
			useAppStore.setState({ pagedCommissions: res });
		}
		return res;
	} catch (error) {
		console.error("[DB Bridge] loadCommissionsPagedDbAction failed", error);
		return { items: [], totalCount: 0, page: 1, pageSize: 50, totalPages: 1 };
	}
}

export async function loadClaimsPagedDbAction(opts?: any) {
	try {
		const res = await dbGetClaimsPaged(opts);
		if (!opts?.skipStateUpdate) {
			useAppStore.setState({ pagedClaims: res });
		}
		return res;
	} catch (error) {
		console.error("[DB Bridge] loadClaimsPagedDbAction failed", error);
		return { items: [], totalCount: 0, page: 1, pageSize: 50, totalPages: 1 };
	}
}

export async function loadQuoteDraftsPagedDbAction(opts?: any) {
	try {
		const res = await dbGetQuoteDraftsPaged(opts);
		if (!opts?.skipStateUpdate) {
			useAppStore.setState({ pagedQuotes: res });
		}
		return res;
	} catch (error) {
		console.error("[DB Bridge] loadQuoteDraftsPagedDbAction failed", error);
		return { items: [], totalCount: 0, page: 1, pageSize: 50, totalPages: 1 };
	}
}

export async function loadFollowupsPagedDbAction(opts?: any) {
	try {
		const res = await dbGetFollowupsPaged(opts);
		if (!opts?.skipStateUpdate) {
			useAppStore.setState({ pagedFollowups: res });
		}
		return res;
	} catch (error) {
		console.error("[DB Bridge] loadFollowupsPagedDbAction failed", error);
		return { items: [], totalCount: 0, page: 1, pageSize: 50, totalPages: 1 };
	}
}

export async function loadLeadsPagedDbAction(opts?: any) {
	try {
		const res = await dbGetLeadsPaged(opts);
		if (!opts?.skipStateUpdate) {
			useAppStore.setState({ pagedLeads: res });
		}
		return res;
	} catch (error) {
		console.error("[DB Bridge] loadLeadsPagedDbAction failed", error);
		return { items: [], totalCount: 0, page: 1, pageSize: 50, totalPages: 1 };
	}
}

// ── Paged Collection Live State Management Helpers ──
export function evictFromPagedCollection(
	paged: { items: any[]; totalCount: number; page: number; pageSize: number; totalPages: number } | null | undefined,
	idOrIds: string | string[],
	idField = "id"
) {
	if (!paged || typeof paged !== "object") return paged;
	const idSet = new Set(Array.isArray(idOrIds) ? idOrIds.map(String) : [String(idOrIds)]);
	const currentItems = Array.isArray(paged.items) ? paged.items : [];
	const removedCount = currentItems.filter((item: any) => item && idSet.has(String(item[idField]))).length;
	const newItems = currentItems.filter((item: any) => !item || !idSet.has(String(item[idField])));
	const effectiveRemoved = Math.max(removedCount, Array.isArray(idOrIds) ? idOrIds.length : 1);
	const newTotal = Math.max(0, (Number(paged.totalCount) || 0) - effectiveRemoved);
	const pageSize = Number(paged.pageSize) || 50;
	const newTotalPages = Math.max(1, Math.ceil(newTotal / pageSize));
	return {
		...paged,
		items: newItems,
		totalCount: newTotal,
		totalPages: newTotalPages,
	};
}

export function updateStatusInPagedCollection(
	paged: { items: any[]; totalCount: number; page: number; pageSize: number; totalPages: number } | null | undefined,
	idOrIds: string | string[],
	newStatus: string,
	extraFields?: Record<string, any>,
	idField = "id"
) {
	if (!paged || typeof paged !== "object") return paged;
	const idSet = new Set(Array.isArray(idOrIds) ? idOrIds.map(String) : [String(idOrIds)]);
	const currentItems = Array.isArray(paged.items) ? paged.items : [];
	const newItems = currentItems.map((item: any) =>
		item && idSet.has(String(item[idField])) ? { ...item, status: newStatus, ...(extraFields || {}) } : item
	);
	return {
		...paged,
		items: newItems,
	};
}

export function insertIntoPagedCollection(
	paged: { items: any[]; totalCount: number; page: number; pageSize: number; totalPages: number } | null | undefined,
	item: any
) {
	if (!paged || typeof paged !== "object") return paged;
	const currentItems = Array.isArray(paged.items) ? paged.items : [];
	const pageSize = Number(paged.pageSize) || 50;
	const newTotal = (Number(paged.totalCount) || 0) + 1;
	const newTotalPages = Math.max(1, Math.ceil(newTotal / pageSize));
	const isPageOne = (Number(paged.page) || 1) === 1;
	const newItems = isPageOne
		? [item, ...currentItems.filter((existing: any) => existing && existing.id !== item.id)].slice(0, pageSize)
		: currentItems;

	return {
		...paged,
		items: newItems,
		totalCount: newTotal,
		totalPages: newTotalPages,
	};
}

export function optimisticallyAdjustClientKPIs(
	kpis: any,
	delta: number,
	statusOrStatuses?: string | string[]
) {
	if (!kpis || typeof kpis !== "object") return kpis;
	const currentTotal = Number(kpis.total) || 0;
	const newTotal = Math.max(0, currentTotal + delta);
	const currentTabCounts = { ...(kpis.tabCounts || {}) };
	currentTabCounts.All = Math.max(0, (Number(currentTabCounts.All) || currentTotal) + delta);

	if (statusOrStatuses) {
		const statuses = Array.isArray(statusOrStatuses) ? statusOrStatuses : [statusOrStatuses];
		for (const rawStatus of statuses) {
			const s = String(rawStatus || "").trim().toLowerCase();
			if (s === "active") {
				if (kpis.active !== undefined) kpis.active = Math.max(0, (Number(kpis.active) || 0) + delta);
				if (currentTabCounts.Active !== undefined) currentTabCounts.Active = Math.max(0, (Number(currentTabCounts.Active) || 0) + delta);
			} else if (s === "vip") {
				if (kpis.vip !== undefined) kpis.vip = Math.max(0, (Number(kpis.vip) || 0) + delta);
				if (currentTabCounts.VIP !== undefined) currentTabCounts.VIP = Math.max(0, (Number(currentTabCounts.VIP) || 0) + delta);
			} else if (s === "archived") {
				if (kpis.archived !== undefined) kpis.archived = Math.max(0, (Number(kpis.archived) || 0) + delta);
				if (currentTabCounts.Archived !== undefined) currentTabCounts.Archived = Math.max(0, (Number(currentTabCounts.Archived) || 0) + delta);
			} else if (s === "pending" || s === "in process") {
				if (kpis.pending !== undefined) kpis.pending = Math.max(0, (Number(kpis.pending) || 0) + delta);
				if (currentTabCounts.Pending !== undefined) currentTabCounts.Pending = Math.max(0, (Number(currentTabCounts.Pending) || 0) + delta);
			} else if (s === "cancelled" || s === "canceled") {
				if (kpis.cancelled !== undefined) kpis.cancelled = Math.max(0, (Number(kpis.cancelled) || 0) + delta);
				if (currentTabCounts.Cancelled !== undefined) currentTabCounts.Cancelled = Math.max(0, (Number(currentTabCounts.Cancelled) || 0) + delta);
			} else if (s === "lapsed") {
				if (kpis.lapsed !== undefined) kpis.lapsed = Math.max(0, (Number(kpis.lapsed) || 0) + delta);
				if (currentTabCounts.Lapsed !== undefined) currentTabCounts.Lapsed = Math.max(0, (Number(currentTabCounts.Lapsed) || 0) + delta);
			}
		}
	}

	return {
		...kpis,
		total: newTotal,
		tabCounts: currentTabCounts,
	};
}

export function optimisticallyAdjustPolicyKPIs(
	kpis: any,
	delta: number,
	statusOrStatuses?: string | string[]
) {
	if (!kpis || typeof kpis !== "object") return kpis;
	const currentTotal = Number(kpis.total) || 0;
	const newTotal = Math.max(0, currentTotal + delta);
	const currentTabCounts = { ...(kpis.tabCounts || {}) };
	currentTabCounts.All = Math.max(0, (Number(currentTabCounts.All) || currentTotal) + delta);

	if (statusOrStatuses) {
		const statuses = Array.isArray(statusOrStatuses) ? statusOrStatuses : [statusOrStatuses];
		for (const rawStatus of statuses) {
			const s = String(rawStatus || "").trim().toLowerCase();
			if (s === "active") {
				if (kpis.active !== undefined) kpis.active = Math.max(0, (Number(kpis.active) || 0) + delta);
				if (currentTabCounts.Active !== undefined) currentTabCounts.Active = Math.max(0, (Number(currentTabCounts.Active) || 0) + delta);
			} else if (s === "cancelled" || s === "canceled") {
				if (kpis.cancelled !== undefined) kpis.cancelled = Math.max(0, (Number(kpis.cancelled) || 0) + delta);
				if (currentTabCounts.Cancelled !== undefined) currentTabCounts.Cancelled = Math.max(0, (Number(currentTabCounts.Cancelled) || 0) + delta);
			} else if (s === "expiring") {
				if (kpis.expiring !== undefined) kpis.expiring = Math.max(0, (Number(kpis.expiring) || 0) + delta);
				if (currentTabCounts.Expiring !== undefined) currentTabCounts.Expiring = Math.max(0, (Number(currentTabCounts.Expiring) || 0) + delta);
			} else if (s === "lapsed") {
				if (kpis.lapsed !== undefined) kpis.lapsed = Math.max(0, (Number(kpis.lapsed) || 0) + delta);
				if (currentTabCounts.Lapsed !== undefined) currentTabCounts.Lapsed = Math.max(0, (Number(currentTabCounts.Lapsed) || 0) + delta);
			}
		}
	}

	return {
		...kpis,
		total: newTotal,
		tabCounts: currentTabCounts,
	};
}

export async function getClientByIdDbAction(id: string) {
	try {
		return await dbGetClientById(id);
	} catch (error) {
		console.error("[DB Bridge] getClientByIdDbAction failed", error);
		return null;
	}
}

export async function loadPoliciesDbAction(agentId?: string, force = false, limit?: number) {
	try {
		const state = useAppStore.getState() as Row;
		if (!force && !agentId && Array.isArray(state.policies) && state.policies.length > 0) {
			return state.policies;
		}
		const effectiveLimit = limit !== undefined ? limit : 250;
		const rows = await dbGetPolicies(agentId, effectiveLimit ? { limit: effectiveLimit } : undefined);
		const clean = (rows ?? []).filter((p: any) => p && typeof p === "object" && p.id);
		useAppStore.setState({ policies: clean, hasMorePolicies: false });
		return clean;
	} catch (error) {
		console.error("[DB Bridge] loadPoliciesDbAction failed", error);
		const fallback = useAppStore.getState() as Row;
		return Array.isArray(fallback.policies) ? fallback.policies : [];
	}
}

export async function loadClaimsDbAction(agentId?: string, force = false) {
	try {
		const state = useAppStore.getState() as Row;
		if (!force && !agentId && Array.isArray(state.claims) && state.claims.length > 0) {
			return state.claims;
		}
		const rows = await dbGetClaims(agentId);
		const clean = (rows ?? []).filter((c: any) => c && typeof c === "object" && c.id);
		useAppStore.setState({ claims: clean, hasMoreClaims: false });
		return clean;
	} catch (error) {
		console.error("[DB Bridge] loadClaimsDbAction failed", error);
		const fallback = useAppStore.getState() as Row;
		return Array.isArray(fallback.claims) ? fallback.claims : [];
	}
}

export async function loadCommissionsDbAction(agentId?: string, force = false) {
	try {
		const state = useAppStore.getState() as Row;
		if (!force && !agentId && Array.isArray(state.commissions) && state.commissions.length > 0) {
			return state.commissions;
		}
		const rows = await dbGetCommissions(agentId);
		const clean = (rows ?? []).filter((c: any) => c && typeof c === "object" && c.id);
		useAppStore.setState({ commissions: clean, hasMoreCommissions: false });
		return clean;
	} catch (error) {
		console.error("[DB Bridge] loadCommissionsDbAction failed", error);
		const fallback = useAppStore.getState() as Row;
		return Array.isArray(fallback.commissions) ? fallback.commissions : [];
	}
}

export async function loadFollowupsDbAction(agentId?: string, force = false) {
	try {
		const state = useAppStore.getState() as Row;
		if (!force && !agentId && Array.isArray(state.followups) && state.followups.length > 0) {
			return state.followups;
		}
		const rows = await dbGetFollowups(agentId);
		const clean = (rows ?? []).filter((f: any) => f && typeof f === "object" && f.id).map((f: any) => ({
			...f,
			type: f.title || "Other",
			note: f.notes || "",
			done: f.status === "Done"
		}));
		useAppStore.setState({ followups: clean, hasMoreFollowups: false });
		return clean;
	} catch (error) {
		console.error("[DB Bridge] loadFollowupsDbAction failed", error);
		const fallback = useAppStore.getState() as Row;
		return Array.isArray(fallback.followups) ? fallback.followups : [];
	}
}

export async function loadTransactionsDbAction(agentId?: string, force = false) {
	try {
		const state = useAppStore.getState() as Row;
		if (!force && !agentId && Array.isArray(state.transactions) && state.transactions.length > 0) {
			return state.transactions;
		}
		const rows = await dbGetTransactions(agentId);
		const clean = (rows ?? []).filter((t: any) => t && typeof t === "object" && t.id);
		useAppStore.setState({ transactions: clean, hasMoreTransactions: false });
		return clean;
	} catch (error) {
		console.error("[DB Bridge] loadTransactionsDbAction failed", error);
		const fallback = useAppStore.getState() as Row;
		return Array.isArray(fallback.transactions) ? fallback.transactions : [];
	}
}

export async function loadQuoteDraftsDbAction(agentId?: string, force = false) {
	try {
		const state = useAppStore.getState() as Row;
		if (!force && !agentId && Array.isArray(state.quoteDrafts) && state.quoteDrafts.length > 0) {
			return state.quoteDrafts;
		}
		const rows = await dbGetSavedQuotes(agentId);
		const clean = (rows ?? []).filter((q: any) => q && typeof q === "object" && q.id);
		useAppStore.setState({ quoteDrafts: clean, hasMoreQuoteDrafts: false });
		return clean;
	} catch (error) {
		console.error("[DB Bridge] loadQuoteDraftsDbAction failed", error);
		const fallback = useAppStore.getState() as Row;
		return Array.isArray(fallback.quoteDrafts) ? fallback.quoteDrafts : [];
	}
}

export async function addClientDbAction(data: Row) {
	try {
		let optimistic = { ...data };
		try {
			if (!optimistic.clientNumber) {
				const numbering = await allocateDocumentNumber("client");
				if (numbering.generated) {
					optimistic = { ...optimistic, clientNumber: numbering.generated };
					optimistic.__numberingMeta = numbering;
				}
			}
		} catch (err) {
			console.warn("[addClient] numbering generation failed", err);
		}

		const inserted = await dbInsertClient(optimistic as ClientPayload);
		
		if (optimistic.__numberingMeta) {
			try {
				await persistDocumentNumberAdvance(optimistic.__numberingMeta, "addClient");
			} catch (err) {
				console.warn("[addClient] failed to persist numbering nextNumber", err);
			}
		}
		const effectiveClientNo = optimistic.clientNumber || inserted?.clientNumber;
		if (effectiveClientNo) {
			const trailing = extractTrailingNumber(String(effectiveClientNo));
			if (trailing != null && Number.isFinite(trailing) && trailing < 50000) {
				try {
					await persistDocumentNumberAdvance({ key: "client", nextNumber: trailing + 1 }, "addClient");
				} catch (err) {
					console.warn("[addClient] failed to persist numbering nextNumber", err);
				}
			}
		}

		useAppStore.setState((s: Row) => ({
			clients: [
				inserted,
				...(Array.isArray(s.clients)
					? s.clients.filter((c: Row) => c && c.id !== inserted.id)
					: []),
			],
			pagedClients: insertIntoPagedCollection(s.pagedClients, inserted),
		}));
		void refreshClientKPIsDbAction();
		try {
			if (typeof window !== "undefined") {
				window.dispatchEvent(new CustomEvent("pelsure:client_mutated", { detail: { action: "create", id: inserted.id } }));
				window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", { detail: { entity: "client", action: "create", id: inserted.id } }));
			}
		} catch (_) {}
		void dbInsertAuditLog({
			actionType: "CLIENT_CREATED",
			entityType: "CLIENT",
			entityId: inserted.id,
			metadata: { name: inserted.name, email: inserted.email, phone: inserted.phone },
		});
		return inserted;
	} catch (error) {
		console.error("[DB Bridge] addClientDbAction failed", error);
		throw error;
	}
}

export async function updateClientDbAction(idOrPayload: string | Row, maybeData?: Row) {
	const payload = idOrPayload && typeof idOrPayload === "object"
		? { ...(idOrPayload as Row) }
		: { ...(maybeData || {}), id: idOrPayload };
	const id = String(payload.id || "").trim();
	if (!id) {
		throw new Error("updateClientDbAction requires a client id");
	}

	const currentClients = (useAppStore.getState() as Row).clients || [];
	const existing = currentClients.find((c: Row) => String(c.id) === id) || {};

	// Compute real before/after canonical field changes
	const IGNORED_DIFF_KEYS = new Set([
		"id", "createdAt", "updatedAt", "__numberingMeta", "agentId", "agencyId",
		"sourceSystem", "sourceRecordId", "data", "documents", "profilePhoto",
		"taxLabel", "taxRate", "phoneCode", "dateFormat"
	]);

	interface ClientAuditFieldDef {
		key: string;
		label: string;
		aliases: string[];
		type?: "string" | "boolean" | "number";
		formatter?: (val: any) => string;
	}

	const CLIENT_CANONICAL_FIELDS: ClientAuditFieldDef[] = [
		{ key: "name", label: "Legal / Insured Name", aliases: ["name", "fullName", "displayName"] },
		{ key: "clientType", label: "Entity Classification", aliases: ["clientType"] },
		{ key: "businessName", label: "Company / Business Name", aliases: ["businessName", "companyName", "registeredName"] },
		{ key: "industry", label: "Industry / Sector", aliases: ["industry"] },
		{ key: "businessType", label: "Entity Structure", aliases: ["businessType"] },
		{ key: "contactPerson", label: "Key Contact Person", aliases: ["contactPerson"] },
		{ key: "registrationNumber", label: "Company Reg No (SSM/ACRA/EIN)", aliases: ["registrationNumber"] },
		{ key: "taxId", label: "Tax ID / TIN / SST", aliases: ["taxId", "taxIdNumber", "tin", "sstRegNo"] },
		{ key: "idType", label: "ID Document Type", aliases: ["idType"] },
		{ key: "idNumber", label: "Personal ID (MyKad/Passport)", aliases: ["idNumber", "icNumber", "driverIcNo"] },
		{ key: "dateOfBirth", label: "Date of Birth", aliases: ["dateOfBirth", "dob"] },
		{ key: "incorporationDate", label: "Date of Incorporation", aliases: ["incorporationDate"] },
		{ key: "gender", label: "Gender", aliases: ["gender"] },
		{ key: "maritalStatus", label: "Marital Status", aliases: ["maritalStatus"] },
		{ key: "occupation", label: "Occupation / Designation", aliases: ["occupation", "designation"] },
		{ key: "annualTurnover", label: "Annual Turnover", aliases: ["annualTurnover", "turnover"] },
		{ key: "numEmployees", label: "Number of Employees", aliases: ["numEmployees", "employees", "employeeCount"] },
		{ key: "annualIncome", label: "Annual Income", aliases: ["annualIncome", "income"] },
		{ key: "leadSource", label: "Client Source", aliases: ["leadSource", "incomeSource", "source"] },
		{ key: "email", label: "Email Address", aliases: ["email", "primaryEmail"] },
		{ key: "phone", label: "Phone Number", aliases: ["phone", "mobile", "contactNumber"] },
		{ key: "altEmail", label: "Alternate Email", aliases: ["altEmail", "alternateEmail"] },
		{ key: "altPhone", label: "Alternate Phone", aliases: ["altPhone", "alternatePhone"] },
		{ key: "whatsapp", label: "WhatsApp Number", aliases: ["whatsapp"] },
		{ key: "website", label: "Website", aliases: ["website"] },
		{ key: "address", label: "Street Address", aliases: ["address", "addressLine1"] },
		{ key: "addressLine2", label: "Address Line 2", aliases: ["addressLine2"] },
		{ key: "city", label: "City", aliases: ["city"] },
		{ key: "state", label: "State / Province", aliases: ["state", "stateProvince"] },
		{ key: "postalCode", label: "Postal Code", aliases: ["postalCode", "zip"] },
		{ key: "country", label: "Country / Jurisdiction", aliases: ["country", "countryCode"] },
		{ key: "preferredCarrier", label: "Preferred Carrier", aliases: ["preferredCarrier", "preferredInsurer", "insurer"] },
		{ key: "currentInsurer", label: "Prior / Current Insurer", aliases: ["currentInsurer", "priorInsurer"] },
		{ key: "isVip", label: "VIP Priority Status", aliases: ["isVip", "vip"], type: "boolean", formatter: (v: any) => v ? "VIP Enabled" : "Standard" },
		{ key: "status", label: "Account Status", aliases: ["status"] },
		{ key: "notes", label: "Underwriting / Broker Notes", aliases: ["notes", "internalNotes", "underwritingNotes"] },
	];

	const fieldChanges: Array<{ field: string; label: string; from: any; to: any }> = [];
	const evaluatedCanonicalKeys = new Set<string>();

	for (const def of CLIENT_CANONICAL_FIELDS) {
		const payloadKey = def.aliases.find((k) => Object.prototype.hasOwnProperty.call(payload, k) && payload[k] !== undefined);
		if (!payloadKey) continue;

		evaluatedCanonicalKeys.add(def.key);
		def.aliases.forEach((a) => evaluatedCanonicalKeys.add(a));

		let rawOld: any = undefined;
		for (const a of def.aliases) {
			if (existing[a] !== undefined && existing[a] !== null) {
				rawOld = existing[a];
				break;
			}
		}
		const rawNew = payload[payloadKey];

		// For Individual clients, skip duplicate companyName/businessName mirroring legal name
		if (def.key === "businessName") {
			const effectiveType = String(payload.clientType || existing.clientType || "").toLowerCase();
			const isIndividual = !effectiveType.includes("comm") && !effectiveType.includes("corp") && !effectiveType.includes("sme") && !effectiveType.includes("fleet") && !effectiveType.includes("bus");
			if (isIndividual) {
				const currentName = String(payload.name || payload.fullName || existing.name || "").trim().toLowerCase();
				const strNew = String(rawNew || "").trim().toLowerCase();
				if (strNew === currentName) continue;
			}
		}

		if (def.type === "boolean") {
			const bOld = Boolean(rawOld);
			const bNew = Boolean(rawNew);
			if (bOld !== bNew) {
				fieldChanges.push({
					field: def.key,
					label: def.label,
					from: def.formatter ? def.formatter(bOld) : (bOld ? "Yes" : "No"),
					to: def.formatter ? def.formatter(bNew) : (bNew ? "Yes" : "No"),
				});
			}
			continue;
		}

		const strOld = (rawOld === null || rawOld === undefined) ? "" : String(rawOld).trim();
		const strNew = (rawNew === null || rawNew === undefined) ? "" : String(rawNew).trim();

		// Both blank/falsy -> no change
		if (!strOld && !strNew) continue;
		// Identical strings -> no change
		if (strOld === strNew) continue;

		// Numeric equivalence check
		if (strOld && strNew && !isNaN(Number(strOld)) && !isNaN(Number(strNew))) {
			if (Number(strOld) === Number(strNew)) continue;
		}

		const dispFrom = def.formatter ? def.formatter(rawOld) : (strOld || "—");
		const dispTo = def.formatter ? def.formatter(rawNew) : (strNew || "—");

		if (dispFrom === dispTo) continue;

		fieldChanges.push({
			field: def.key,
			label: def.label,
			from: dispFrom,
			to: dispTo,
		});
	}

	// Also catch any custom attributes or extra keys in payload not covered by canonical list
	for (const key of Object.keys(payload)) {
		if (IGNORED_DIFF_KEYS.has(key) || evaluatedCanonicalKeys.has(key)) continue;
		const rawOld = existing[key];
		const rawNew = payload[key];
		const strOld = (rawOld === null || rawOld === undefined) ? "" : String(rawOld).trim();
		const strNew = (rawNew === null || rawNew === undefined) ? "" : String(rawNew).trim();
		if (!strOld && !strNew) continue;
		if (strOld === strNew) continue;
		const dispFrom = strOld || "—";
		const dispTo = strNew || "—";
		if (dispFrom === dispTo) continue;

		fieldChanges.push({
			field: key,
			label: key.replace(/([A-Z])/g, " $1").replace(/^./, (s) => s.toUpperCase()),
			from: dispFrom,
			to: dispTo,
		});
	}

	try {
		const updated = await dbUpdateClient(id, payload as ClientPayload);
		useAppStore.setState((s: Row) => {
			const currentDraft = s.policyDraft as Row | undefined;
			const shouldSyncDraft = currentDraft && String(currentDraft.clientId || "") === String(id);
			const syncedPolicyDraft = shouldSyncDraft
				? {
						...currentDraft,
						clientName: updated.displayName || updated.name || currentDraft.clientName,
						clientPhone: updated.phone ?? currentDraft.clientPhone,
						clientEmail: updated.email ?? currentDraft.clientEmail,
						clientIdNo: updated.idNumber || updated.registrationNumber || currentDraft.clientIdNo,
						clientIdType: updated.idType || currentDraft.clientIdType,
						clientUpdatedAt: updated.updatedAt,
				  }
				: currentDraft;

			const nextPagedClients = s.pagedClients
				? {
						...s.pagedClients,
						items: (Array.isArray(s.pagedClients.items) ? s.pagedClients.items : []).map((c: Row) =>
							String(c.id) === String(id) ? { ...c, ...updated } : c
						),
				  }
				: s.pagedClients;

			return {
				clients: (Array.isArray(s.clients) ? s.clients : []).map((c: Row) =>
					String(c.id) === String(id) ? updated : c
				),
				pagedClients: nextPagedClients,
				editingClient: s.editingClient && String((s.editingClient as Row).id) === String(id) ? updated : s.editingClient,
				selectedClient: s.selectedClient && String((s.selectedClient as Row).id) === String(id) ? updated : s.selectedClient,
				...(shouldSyncDraft ? { policyDraft: syncedPolicyDraft, draftContext: syncedPolicyDraft } : {}),
			};
		});

		void refreshClientKPIsDbAction();
		try {
			if (typeof window !== "undefined") {
				window.dispatchEvent(new CustomEvent("pelsure:client_mutated", { detail: { action: "update", id } }));
				window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", { detail: { entity: "client", action: "update", id } }));
			}
		} catch (_) {}

		// Only record audit log if actual, bona fide fields were modified
		if (fieldChanges.length > 0) {
			void dbInsertAuditLog({
				actionType: "CLIENT_UPDATED",
				entityType: "CLIENT",
				entityId: id,
				metadata: {
					name: updated.name || updated.displayName,
					changesCount: fieldChanges.length,
					changes: fieldChanges,
					summary: `Updated ${fieldChanges.map((c) => c.label).slice(0, 3).join(", ")}${fieldChanges.length > 3 ? ` +${fieldChanges.length - 3} more` : ""}`,
				},
			});
		}
		return updated;
	} catch (error) {
		console.error("[DB Bridge] updateClientDbAction failed", error);
		throw error;
	}
}

export async function deleteClientDbAction(id: string) {
	const clientId = String(id || "").trim();
	if (!clientId) {
		throw new Error("deleteClientDbAction requires a client id");
	}

	return runQueuedDbWrite(async () => {
		try {
			const currentClients = useAppStore.getState().clients || [];
			const currentPaged = useAppStore.getState().pagedClients;
			const clientObj = currentClients.find((c: Row) => String(c.id) === clientId) ||
				(Array.isArray(currentPaged?.items) ? currentPaged.items.find((c: Row) => String(c.id) === clientId) : null);
			const clientName = clientObj?.displayName || clientObj?.name || clientObj?.fullName || null;
			const clientNumber = clientObj?.clientNumber || clientObj?.sourceRecordId || null;
			const clientStatus = clientObj?.status || "Active";

			// 1. Optimistic eviction from all in-memory and virtual paged stores (0ms UI reactivity)
			useAppStore.setState((s: Row) => {
				const nextPagedClients = evictFromPagedCollection(s.pagedClients, clientId);
				const nextPagedPolicies = evictFromPagedCollection(s.pagedPolicies, clientId, "clientId");
				const nextPagedClaims = evictFromPagedCollection(s.pagedClaims, clientId, "clientId");
				const nextPagedCommissions = evictFromPagedCollection(s.pagedCommissions, clientId, "clientId");
				const nextClientKPIs = optimisticallyAdjustClientKPIs(s.clientKPIs, -1, clientStatus);

				return {
					clients: (Array.isArray(s.clients) ? s.clients : []).filter((c: Row) => String(c.id) !== clientId),
					pagedClients: nextPagedClients,
					policies: (Array.isArray(s.policies) ? s.policies : []).filter((p: Row) => String(p.clientId) !== clientId),
					pagedPolicies: nextPagedPolicies,
					transactions: (Array.isArray(s.transactions) ? s.transactions : []).filter(
						(t: Row) => String(t.clientId) !== clientId
					),
					claims: (Array.isArray(s.claims) ? s.claims : []).filter((c: Row) => String(c.clientId) !== clientId),
					pagedClaims: nextPagedClaims,
					commissions: (Array.isArray(s.commissions) ? s.commissions : []).filter(
						(c: Row) => String(c.clientId) !== clientId
					),
					pagedCommissions: nextPagedCommissions,
					followups: (Array.isArray(s.followups) ? s.followups : []).filter((f: Row) => String(f.clientId) !== clientId),
					quoteDrafts: (Array.isArray(s.quoteDrafts) ? s.quoteDrafts : []).filter((draft: Row) => String(draft.clientId) !== clientId),
					clientKPIs: nextClientKPIs,
					editingClient: s.editingClient && String((s.editingClient as Row).id) === clientId ? null : s.editingClient,
					activeClientId: String(s.activeClientId || "") === clientId ? null : s.activeClientId,
				};
			});

			await dbDeleteClient(clientId);

			// 2. Background physical SQLite ground-truth reconciliation
			void refreshClientKPIsDbAction();
			void refreshPolicyKPIsDbAction();

			// 3. System-wide live event broadcast
			try {
				if (typeof window !== "undefined") {
					window.dispatchEvent(new CustomEvent("pelsure:client_mutated", { detail: { action: "delete", id: clientId } }));
					window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", { detail: { entity: "client", action: "delete", id: clientId } }));
				}
			} catch (_) {}

			void dbInsertAuditLog({
				actionType: "CLIENT_DELETED",
				entityType: "CLIENT",
				entityId: clientId,
				metadata: {
					name: clientName,
					clientName,
					clientNumber,
					email: clientObj?.email || null,
					phone: clientObj?.phone || null,
					deletedAt: new Date().toISOString(),
				},
			});
			return true;
		} catch (error) {
			console.error("[DB Bridge] deleteClientDbAction failed", error);
			throw error;
		}
	});
}

export async function archiveClientDbAction(id: string, reason?: string) {
	const clientId = String(id || "").trim();
	if (!clientId) throw new Error("archiveClientDbAction requires a client id");

	return runQueuedDbWrite(async () => {
		try {
			const currentClients = useAppStore.getState().clients || [];
			const currentPaged = useAppStore.getState().pagedClients;
			const clientObj = currentClients.find((c: Row) => String(c.id) === clientId) ||
				(Array.isArray(currentPaged?.items) ? currentPaged.items.find((c: Row) => String(c.id) === clientId) : null);
			const prevStatus = clientObj?.status || "Active";

			useAppStore.setState((s: Row) => {
				const nextPagedClients = updateStatusInPagedCollection(s.pagedClients, clientId, "Archived");
				let nextClientKPIs = s.clientKPIs;
				if (nextClientKPIs) {
					nextClientKPIs = optimisticallyAdjustClientKPIs(nextClientKPIs, -1, prevStatus);
					nextClientKPIs = {
						...nextClientKPIs,
						archived: (Number(nextClientKPIs.archived) || 0) + 1,
						tabCounts: {
							...(nextClientKPIs.tabCounts || {}),
							Archived: (Number(nextClientKPIs.tabCounts?.Archived) || 0) + 1,
						},
					};
				}

				return {
					clients: (Array.isArray(s.clients) ? s.clients : []).map((c: Row) =>
						String(c.id) === clientId ? { ...c, status: "Archived" } : c
					),
					pagedClients: nextPagedClients,
					clientKPIs: nextClientKPIs,
				};
			});

			const updated = await dbArchiveClient(clientId, reason);
			void refreshClientKPIsDbAction();

			try {
				if (typeof window !== "undefined") {
					window.dispatchEvent(new CustomEvent("pelsure:client_mutated", { detail: { action: "archive", id: clientId } }));
					window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", { detail: { entity: "client", action: "archive", id: clientId } }));
				}
			} catch (_) {}

			return updated;
		} catch (error) {
			console.error("[DB Bridge] archiveClientDbAction failed", error);
			throw error;
		}
	});
}

export async function archiveClientsDbAction(ids: string[], reason?: string) {
	const validIds = Array.isArray(ids) ? ids.map(id => String(id || "").trim()).filter(Boolean) : [];
	if (validIds.length === 0) return { archivedCount: 0 };
	const idSet = new Set(validIds);

	return runQueuedDbWrite(async () => {
		try {
			useAppStore.setState((s: Row) => ({
				clients: (Array.isArray(s.clients) ? s.clients : []).map((c: Row) =>
					idSet.has(String(c.id)) ? { ...c, status: "Archived" } : c
				),
				pagedClients: updateStatusInPagedCollection(s.pagedClients, validIds, "Archived"),
			}));

			const res = await dbArchiveClients(validIds, reason);
			void refreshClientKPIsDbAction();

			try {
				if (typeof window !== "undefined") {
					window.dispatchEvent(new CustomEvent("pelsure:client_mutated", { detail: { action: "bulk_archive", ids: validIds } }));
					window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", { detail: { entity: "client", action: "bulk_archive", ids: validIds } }));
				}
			} catch (_) {}

			return res;
		} catch (error) {
			console.error("[DB Bridge] archiveClientsDbAction failed", error);
			throw error;
		}
	});
}

export async function forcePurgeClientDbAction(id: string) {
	const clientId = String(id || "").trim();
	if (!clientId) throw new Error("forcePurgeClientDbAction requires a client id");

	return runQueuedDbWrite(async () => {
		try {
			const currentClients = useAppStore.getState().clients || [];
			const currentPaged = useAppStore.getState().pagedClients;
			const clientObj = currentClients.find((c: Row) => String(c.id) === clientId) ||
				(Array.isArray(currentPaged?.items) ? currentPaged.items.find((c: Row) => String(c.id) === clientId) : null);
			const clientStatus = clientObj?.status || "Active";

			// 1. Optimistic eviction from all in-memory and virtual paged stores (0ms UI reactivity)
			useAppStore.setState((s: Row) => {
				const nextPagedClients = evictFromPagedCollection(s.pagedClients, clientId);
				const nextPagedPolicies = evictFromPagedCollection(s.pagedPolicies, clientId, "clientId");
				const nextPagedClaims = evictFromPagedCollection(s.pagedClaims, clientId, "clientId");
				const nextPagedCommissions = evictFromPagedCollection(s.pagedCommissions, clientId, "clientId");
				const nextClientKPIs = optimisticallyAdjustClientKPIs(s.clientKPIs, -1, clientStatus);

				return {
					clients: (Array.isArray(s.clients) ? s.clients : []).filter((c: Row) => String(c.id) !== clientId),
					pagedClients: nextPagedClients,
					policies: (Array.isArray(s.policies) ? s.policies : []).filter((p: Row) => String(p.clientId) !== clientId),
					pagedPolicies: nextPagedPolicies,
					transactions: (Array.isArray(s.transactions) ? s.transactions : []).filter((t: Row) => String(t.clientId) !== clientId),
					claims: (Array.isArray(s.claims) ? s.claims : []).filter((c: Row) => String(c.clientId) !== clientId),
					pagedClaims: nextPagedClaims,
					commissions: (Array.isArray(s.commissions) ? s.commissions : []).filter((c: Row) => String(c.clientId) !== clientId),
					pagedCommissions: nextPagedCommissions,
					followups: (Array.isArray(s.followups) ? s.followups : []).filter((f: Row) => String(f.clientId) !== clientId),
					quoteDrafts: (Array.isArray(s.quoteDrafts) ? s.quoteDrafts : []).filter((draft: Row) => String(draft.clientId) !== clientId),
					clientKPIs: nextClientKPIs,
					editingClient: s.editingClient && String((s.editingClient as Row).id) === clientId ? null : s.editingClient,
					activeClientId: String(s.activeClientId || "") === clientId ? null : s.activeClientId,
				};
			});

			await dbForcePurgeClient(clientId);

			// 2. Background physical SQLite ground-truth reconciliation
			void refreshClientKPIsDbAction();
			void refreshPolicyKPIsDbAction();

			// 3. System-wide live event broadcast
			try {
				if (typeof window !== "undefined") {
					window.dispatchEvent(new CustomEvent("pelsure:client_mutated", { detail: { action: "purge", id: clientId } }));
					window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", { detail: { entity: "client", action: "purge", id: clientId } }));
				}
			} catch (_) {}

			void dbInsertAuditLog({
				actionType: "CLIENT_FORCE_PURGED",
				entityType: "CLIENT",
				entityId: clientId,
			});
			return true;
		} catch (error) {
			console.error("[DB Bridge] forcePurgeClientDbAction failed", error);
			throw error;
		}
	});
}

export async function forcePurgeClientsDbAction(ids: string[]) {
	const validIds = Array.isArray(ids) ? ids.map((id) => String(id || "").trim()).filter(Boolean) : [];
	if (validIds.length === 0) return true;

	const idSet = new Set(validIds);

	return runQueuedDbWrite(async () => {
		try {
			useAppStore.setState((s: Row) => {
				const nextPagedClients = evictFromPagedCollection(s.pagedClients, validIds);
				const nextPagedPolicies = evictFromPagedCollection(s.pagedPolicies, validIds, "clientId");
				const nextPagedClaims = evictFromPagedCollection(s.pagedClaims, validIds, "clientId");
				const nextPagedCommissions = evictFromPagedCollection(s.pagedCommissions, validIds, "clientId");
				const nextClientKPIs = optimisticallyAdjustClientKPIs(s.clientKPIs, -validIds.length);

				return {
					clients: (Array.isArray(s.clients) ? s.clients : []).filter((c: Row) => !idSet.has(String(c.id))),
					pagedClients: nextPagedClients,
					policies: (Array.isArray(s.policies) ? s.policies : []).filter((p: Row) => !idSet.has(String(p.clientId))),
					pagedPolicies: nextPagedPolicies,
					transactions: (Array.isArray(s.transactions) ? s.transactions : []).filter((t: Row) => !idSet.has(String(t.clientId))),
					claims: (Array.isArray(s.claims) ? s.claims : []).filter((c: Row) => !idSet.has(String(c.clientId))),
					pagedClaims: nextPagedClaims,
					commissions: (Array.isArray(s.commissions) ? s.commissions : []).filter((c: Row) => !idSet.has(String(c.clientId))),
					pagedCommissions: nextPagedCommissions,
					followups: (Array.isArray(s.followups) ? s.followups : []).filter((f: Row) => !idSet.has(String(f.clientId))),
					quoteDrafts: (Array.isArray(s.quoteDrafts) ? s.quoteDrafts : []).filter((draft: Row) => !idSet.has(String(draft.clientId))),
					clientKPIs: nextClientKPIs,
					editingClient: s.editingClient && idSet.has(String((s.editingClient as Row).id)) ? null : s.editingClient,
					activeClientId: idSet.has(String(s.activeClientId || "")) ? null : s.activeClientId,
				};
			});

			await dbForcePurgeClients(validIds);

			void refreshClientKPIsDbAction();
			void refreshPolicyKPIsDbAction();

			try {
				if (typeof window !== "undefined") {
					window.dispatchEvent(new CustomEvent("pelsure:client_mutated", { detail: { action: "bulk_purge", ids: validIds } }));
					window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", { detail: { entity: "client", action: "bulk_purge", ids: validIds } }));
				}
			} catch (_) {}

			try {
				void dbInsertAuditLog({
					actionType: "CLIENTS_BATCH_PURGED",
					entityType: "CLIENT",
					metadata: { count: validIds.length },
				});
			} catch (_) {}
			return true;
		} catch (error) {
			console.error("[DB Bridge] forcePurgeClientsDbAction failed", error);
			throw error;
		}
	});
}

export async function reactivateClientDbAction(id: string) {
	const clientId = String(id || "").trim();
	if (!clientId) throw new Error("reactivateClientDbAction requires a client id");

	return runQueuedDbWrite(async () => {
		try {
			useAppStore.setState((s: Row) => ({
				clients: (Array.isArray(s.clients) ? s.clients : []).map((c: Row) =>
					String(c.id) === clientId ? { ...c, status: "Active" } : c
				),
				pagedClients: updateStatusInPagedCollection(s.pagedClients, clientId, "Active"),
			}));

			const updated = await dbReactivateClient(clientId);
			void refreshClientKPIsDbAction();

			try {
				if (typeof window !== "undefined") {
					window.dispatchEvent(new CustomEvent("pelsure:client_mutated", { detail: { action: "reactivate", id: clientId } }));
					window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", { detail: { entity: "client", action: "reactivate", id: clientId } }));
				}
			} catch (_) {}

			return updated;
		} catch (error) {
			console.error("[DB Bridge] reactivateClientDbAction failed", error);
			throw error;
		}
	});
}

export async function inspectClientDependenciesDbAction(id: string) {
	return dbInspectClientDependencies(id);
}

export async function inspectClientsBulkDbAction(ids: string[]) {
	return dbInspectClientsBulk(ids);
}

export async function getClientActivityDbAction(id: string) {
	return dbGetClientActivity(id);
}

export async function getAuditLogsDbAction(opts?: {
	limit?: number;
	offset?: number;
	entityType?: string;
	entityId?: string;
}) {
	return dbGetAuditLogs(opts);
}

export const dbActions = {
	getAuditLogs: getAuditLogsDbAction,
	dbGetClientKPIs,
	dbGetPolicyKPIs,
	dbGetRenewalsPaged,
	dbGetCarrierPlacementMix,
	dbGetPriorityRadarKPIs,
	dbGetRecentDashboardRadar,
	dbGetClaimKPIs,
	dbGetCommissionKPIs,
	dbGetQuoteKPIs,
	dbGetFollowupKPIs,
	refreshClientKPIs: refreshClientKPIsDbAction,
	refreshPolicyKPIs: refreshPolicyKPIsDbAction,
	refreshClaimKPIs: refreshClaimKPIsDbAction,
	refreshCommissionKPIs: refreshCommissionKPIsDbAction,
	refreshQuoteKPIs: refreshQuoteKPIsDbAction,
	refreshFollowupKPIs: refreshFollowupKPIsDbAction,
	refreshAllKPIs: refreshAllKPIsDbAction,
	loadClients: loadClientsDbAction,
	loadClientsPaged: loadClientsPagedDbAction,
	loadPolicies: loadPoliciesDbAction,
	loadPoliciesPaged: loadPoliciesPagedDbAction,
	loadRenewalsPaged: loadRenewalsPagedDbAction,
	loadClaims: loadClaimsDbAction,
	loadClaimsPaged: loadClaimsPagedDbAction,
	loadCommissions: loadCommissionsDbAction,
	loadCommissionsPaged: loadCommissionsPagedDbAction,
	loadFollowups: loadFollowupsDbAction,
	loadFollowupsPaged: loadFollowupsPagedDbAction,
	loadTransactions: loadTransactionsDbAction,
	loadQuoteDrafts: loadQuoteDraftsDbAction,
	loadQuoteDraftsPaged: loadQuoteDraftsPagedDbAction,
	loadLeadsPaged: loadLeadsPagedDbAction,
	addClient: addClientDbAction,
	updateClient: updateClientDbAction,
	deleteClient: deleteClientDbAction,
	archiveClient: archiveClientDbAction,
	archiveClients: archiveClientsDbAction,
	reactivateClient: reactivateClientDbAction,
	forcePurgeClient: forcePurgeClientDbAction,
	forcePurgeClients: forcePurgeClientsDbAction,
	inspectClientDependencies: inspectClientDependenciesDbAction,
	inspectClientsBulk: inspectClientsBulkDbAction,
	getClientActivity: getClientActivityDbAction,
	dbInsertEndorsement,
	dbGetEndorsementsByPolicyId,
	dbGetEndorsements,
	dbGenerateInstallments,
	dbGetInstallmentsByPolicyId,
	dbGetAllInstallments,
	dbUpdateInstallmentStatus,
	dbGetUpcomingInstallments,
	dbPostJournalEntry,
	dbGetJournalEntries,
	dbGetGlAccounts,
	dbGetTrialBalance,
	dbExportGeneralLedgerCsv,

	async generateAndSaveClientNumber(clientId: string) {
		const client = (useAppStore.getState() as Row).clients?.find((c: Row) => c.id === clientId);
		if (!client || client.clientNumber) return client;

		try {
			const numbering = await allocateDocumentNumber("client");
			if (numbering.generated) {
				const updated = await updateClientDbAction(clientId, { clientNumber: numbering.generated });
				await persistDocumentNumberAdvance(numbering, "generateAndSaveClientNumber");
				return updated;
			}
		} catch (err) {
			console.error("[generateAndSaveClientNumber] failed", err);
			throw err;
		}
		return client;
	},

	async addPolicy(data: Row) {
		return runQueuedDbWrite(async () => {
		const current = useAppStore.getState() as Row;
		// Ensure a human-readable policy number is generated if blank
		let optimistic = { ...data };
		optimistic.carrierPolicyNo = optimistic.carrierPolicyNo || optimistic.carrier_policy_no || (optimistic.data && typeof optimistic.data === "object" ? optimistic.data.carrierPolicyNo : null) || null;
		const commissionDraft = data._commissionDraft || null;
		try {
			if (!optimistic.policyNumber && !optimistic.policyNo) {
				const numbering = await allocateDocumentNumber("policy");
				if (numbering.generated) {
					optimistic = { ...optimistic, policyNumber: numbering.generated, policyNo: numbering.generated };
					optimistic.__numberingMeta = numbering;
				}
			}
		} catch (err) {
			console.warn("[addPolicy] numbering generation failed, continuing without generated number", err);
		}

		optimistic = {
			...data,
			...optimistic,
			id: optimistic.id ?? uuidv4(),
			createdAt: data.createdAt ?? nowIso(),
			updatedAt: nowIso(),
		};
		const txEvent = data._event ?? "New Business";
		const txNote = data._note ?? "Policy created";
		useAppStore.setState({
			policies: [optimistic, ...current.policies],
		});
		const db = getDb();
		if (!db) {
			throw new Error("Database is not ready");
		}
		let bindStepError: Error | null = null;
		try {
			let inserted: Row | null = null;
			let txRow: Row | null = null;
			let txInserted: Row | null = null;
			let insertedCommission: Row | null = null;

			// Direct sequential writes executed via enqueueWrite (avoids connection pool deadlocks in Tauri SQLite)
			try {
				inserted = await dbInsertPolicy(optimistic);
			} catch (error) {
				bindStepError = new Error(friendlyDbWriteMessage("policy insert failed", "addPolicy"));
				console.error("[addPolicy] policy insert payload", { policy: optimistic, error });
				throw wrapDbStepError("addPolicy", "policy insert failed", error);
			}

			txRow = makeTransactionLog({ ...optimistic, ...(inserted || {}) }, txEvent, txNote);
			try {
				txInserted = await dbInsertTransaction(txRow);
				txRow = txInserted || txRow;
			} catch (error) {
				console.warn("[addPolicy] transaction insert non-critical warning:", error);
			}

			if (shouldCreateCommissionRow(commissionDraft, inserted || optimistic)) {
				const commissionRecord = buildCommissionRow(
					{
						...commissionDraft,
						clientId: commissionDraft.clientId ?? (inserted || optimistic).clientId,
						policyId: commissionDraft.policyId ?? (inserted || optimistic).id,
					},
					inserted || optimistic
				);
				try {
					insertedCommission = await dbInsertCommission(commissionRecord);
				} catch (error) {
					console.warn("[addPolicy] commission insert non-critical warning:", error);
				}
			}
			// If numbering meta attached, persist updated counter into settings only after the transaction succeeds
			if (optimistic.__numberingMeta) {
				try {
					await persistDocumentNumberAdvance(optimistic.__numberingMeta, "addPolicy");
				} catch (err) {
					console.warn("[addPolicy] failed to persist numbering nextNumber", err);
				}
			}
			const effectivePolNo = optimistic.policyNumber || optimistic.policyNo || (inserted as any)?.policyNumber || (inserted as any)?.policyNo;
			if (effectivePolNo) {
				const trailing = extractTrailingNumber(String(effectivePolNo));
				if (trailing != null && Number.isFinite(trailing) && trailing < 50000) {
					try {
						await persistDocumentNumberAdvance({ key: "policy", nextNumber: trailing + 1 }, "addPolicy");
					} catch (err) {
						console.warn("[addPolicy] failed to persist numbering nextNumber", err);
					}
				}
			}
			const finalPol = { ...optimistic, ...(inserted || {}) };
			useAppStore.setState((s: Row) => ({
				policies: s.policies.map((p: Row) => (p.id === optimistic.id ? finalPol : p)),
				pagedPolicies: insertIntoPagedCollection(s.pagedPolicies, finalPol),
				transactions: txRow ? [txRow, ...(Array.isArray(s.transactions) ? s.transactions : [])] : s.transactions,
				commissions: insertedCommission ? [insertedCommission, ...(Array.isArray(s.commissions) ? s.commissions : [])] : s.commissions,
			}));
			void refreshPolicyKPIsDbAction();
			void refreshClientKPIsDbAction();
			try {
				if (typeof window !== "undefined") {
					window.dispatchEvent(new CustomEvent("pelsure:policy_mutated", { detail: { action: "create", id: finalPol.id } }));
					window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", { detail: { entity: "policy", action: "create", id: finalPol.id } }));
				}
			} catch (_) {}

			// Auto-generate installments if paymentPlan is set on the policy
			const boundPol = finalPol;
			const planType = (boundPol.paymentPlan || boundPol.payment_plan || "LUMP_SUM") as any;
			const isSettled = (boundPol.paymentStatus || "Settled") === "Settled";
			if (planType && planType !== "LUMP_SUM") {
				try {
					await dbGenerateInstallments({
						policyId: boundPol.id,
						clientId: boundPol.clientId,
						planType,
						totalAmount: Number(boundPol.totalPremium || boundPol.totalDue || boundPol.grossPremium || boundPol.premium || 0),
						startDate: boundPol.effectiveDate || boundPol.inceptionDate || boundPol.startDate || nowIso(),
						commissionRate: Number(boundPol.commissionRate || 0),
						taxRate: Number(boundPol.taxRate || 0),
						initialPaymentStatus: isSettled ? "Paid" : "Pending",
						initialPaidDate: boundPol.paymentDate || nowIso(),
						initialTransactionId: txRow?.id,
					});
				} catch (instErr) {
					console.warn("[addPolicy] Failed to auto-generate installments:", instErr);
				}
			}

			// If payment is settled at inception, post double-entry Trust Bank receipt journal
			if (isSettled && txRow) {
				try {
					const { dbAutoPostPaymentJournal } = await import("./queries");
					await dbAutoPostPaymentJournal({
						clientId: boundPol.clientId,
						policyId: boundPol.id,
						amount: Number(txRow.amount || 0),
						paymentMethod: txRow.paymentMethod || "Bank Wire / Transfer",
						description: `Inception Collection (${txRow.paymentMethod || 'Wire'}): ${boundPol.policyNumber || boundPol.policyNo || ''}`,
					});
				} catch (jErr) {
					console.warn("[addPolicy] Failed to post payment journal:", jErr);
				}
			}

			// If this policy was created from a quote draft, mark matching quote draft as Bound
			const quoteRef = boundPol.quoteRef || boundPol.refNum;
			const quoteDraftId = boundPol.quoteDraftId || boundPol.quoteId;
			const boundClientId = boundPol.clientId;
			const boundPolicyType = boundPol.policyType;

			useAppStore.setState((s: Row) => {
				const updatedDrafts = (Array.isArray(s.quoteDrafts) ? s.quoteDrafts : []).map((qd: Row) => {
					const isMatch = Boolean(
						(quoteDraftId && String(qd.id) === String(quoteDraftId)) ||
						(quoteRef && (qd.quoteRef === quoteRef || qd.refNum === quoteRef || qd.quoteData?.quoteRef === quoteRef)) ||
						(boundClientId && String(qd.clientId) === String(boundClientId) && qd.policyType === boundPolicyType && qd.status !== "Bound")
					);
					if (isMatch) {
						const updated = { ...qd, status: "Bound", boundPolicyId: boundPol.id };
						void dbUpdateQuoteDraft(qd.id, { status: "Bound" }).catch(() => {});
						return updated;
					}
					return qd;
				});
				return { quoteDrafts: updatedDrafts };
			});

			void dbInsertAuditLog({
				actionType: "POLICY_CREATED",
				entityType: "POLICY",
				entityId: (inserted || optimistic).id,
				metadata: {
					clientId: (inserted || optimistic).clientId,
					policyNumber: (inserted || optimistic).policyNumber || (inserted || optimistic).policyNo,
					carrier: (inserted || optimistic).carrier || (inserted || optimistic).insurer,
					premium: (inserted || optimistic).premium,
					policyType: (inserted || optimistic).policyType,
				},
			});
			return inserted;
		} catch (error) {
			const recovered = await recoverCommittedBind(String(optimistic.id || ""), shouldCreateCommissionRow(commissionDraft, optimistic));
			if (recovered) {
				return recovered.policy;
			}
			const finalError = bindStepError || error;
			console.error("[addPolicy] transaction rollback", { error: finalError, rollbackError: error, policyId: optimistic.id });
			useAppStore.setState({
				policies: current.policies,
				commissions: current.commissions,
			});
			throw finalError instanceof Error ? finalError : new Error("policy record could not be saved");
		}
		});
	},

	async updatePolicy(id: string, data: Row) {
		return runQueuedDbWrite(async () => {
		const current = useAppStore.getState() as Row;
		const existing = current.policies.find((p: Row) => p.id === id) ?? { id };
		const merged = { ...existing, ...data, updatedAt: nowIso() };
		const skipTx = Boolean(data._skipTransaction || data._administrative || data._isAdministrativeCorrection || data._event === null);
		const txEvent = data._event ?? "Endorsement";
		const txNote = data._note ?? "Policy updated";
		const commissionDraft = data._commissionDraft || null;
		useAppStore.setState({
			policies: current.policies.map((p: Row) => (p.id === id ? merged : p)),
		});
		const db = getDb();
		if (!db) {
			throw new Error("Database is not ready");
		}
		let bindStepError: Error | null = null;
		try {
			let txRow: Row | null = null;
			let insertedCommission: Row | null = null;
			try {
				await dbUpdatePolicy(id, data);
			} catch (error) {
				bindStepError = new Error(friendlyDbWriteMessage("policy update failed", "updatePolicy"));
				console.error("[updatePolicy] policy update payload", { policyId: id, policy: data, error });
				throw wrapDbStepError("updatePolicy", "policy update failed", error);
			}
			if (!skipTx) {
				txRow = makeTransactionLog(merged, txEvent, txNote);
				try {
					const insertedTx = await dbInsertTransaction(txRow);
					txRow = insertedTx || txRow;
				} catch (error) {
					console.warn("[updatePolicy] transaction insert skipped / non-critical", error);
				}
				if (shouldCreateCommissionRow(commissionDraft, merged)) {
					const commissionRecord = buildCommissionRow(
						{
							...commissionDraft,
							clientId: commissionDraft.clientId ?? merged.clientId,
							policyId: commissionDraft.policyId ?? merged.id,
						},
						merged
					);
					try {
						insertedCommission = await dbInsertCommission(commissionRecord);
					} catch (error) {
						console.warn("[updatePolicy] commission insert non-critical warning:", error);
					}
				}
			}
			useAppStore.setState((s: Row) => ({
				policies: s.policies.map((p: Row) => (p.id === id ? merged : p)),
				pagedPolicies: s.pagedPolicies
					? {
							...s.pagedPolicies,
							items: (Array.isArray(s.pagedPolicies.items) ? s.pagedPolicies.items : []).map((p: Row) =>
								p.id === id ? { ...p, ...merged } : p
							),
					  }
					: s.pagedPolicies,
				transactions: txRow ? [txRow, ...(Array.isArray(s.transactions) ? s.transactions : [])] : s.transactions,
				commissions: insertedCommission ? [insertedCommission, ...(Array.isArray(s.commissions) ? s.commissions : [])] : s.commissions,
			}));
			void refreshPolicyKPIsDbAction();
			void refreshClientKPIsDbAction();
			try {
				if (typeof window !== "undefined") {
					window.dispatchEvent(new CustomEvent("pelsure:policy_mutated", { detail: { action: "update", id } }));
					window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", { detail: { entity: "policy", action: "update", id } }));
				}
			} catch (_) {}

			// If endorsement or policy update has financial impact, post double-entry General Ledger journal
			if (!skipTx && txEvent === "Endorsement") {
				try {
					const { dbAutoPostEndorsementJournal } = await import("./queries");
					const netDelta = Number(merged.grossPremium || merged.premium || 0) - Number(existing.grossPremium || existing.premium || 0);
					const commAdj = Number(merged.commissionAmount || 0) - Number(existing.commissionAmount || 0);
					await dbAutoPostEndorsementJournal({
						endorsementId: txRow?.id || id,
						endorsementNo: txRow?.reference || `END-${merged.policyNumber || id}`,
						policyId: id,
						netDelta: netDelta !== 0 ? netDelta : Number(merged.grossPremium || 0),
						commissionAdjustment: commAdj !== 0 ? commAdj : Number(merged.commissionAmount || 0),
						effectiveDate: merged.effectiveDate || nowIso(),
						description: `Endorsement ${txRow?.reference || ''}: ${merged.policyNumber || id} - ${txNote}`,
					});
				} catch (e) {
					console.warn("[updatePolicy] Error posting endorsement journal:", e);
				}
			}

			// If payment is settled on update/endorsement, post double-entry Trust Bank receipt journal
			const isUpdateSettled = (merged.paymentStatus || "Settled") === "Settled";
			if (isUpdateSettled && txRow) {
				try {
					const { dbAutoPostPaymentJournal } = await import("./queries");
					await dbAutoPostPaymentJournal({
						clientId: merged.clientId,
						policyId: merged.id,
						amount: Number(txRow.amount || 0),
						paymentMethod: txRow.paymentMethod || "Bank Wire / Transfer",
						description: `Endorsement Collection (${txRow.paymentMethod || 'Wire'}): ${merged.policyNumber || merged.policyNo || ''}`,
					});
				} catch (jErr) {
					console.warn("[updatePolicy] Failed to post payment journal:", jErr);
				}
			}

			const policyDiffs: Array<{ field: string; label: string; from: any; to: any }> = [];
			const POLICY_DIFF_MAP: Array<{ key: string; label: string }> = [
				{ key: "status", label: "Policy Status" },
				{ key: "premium", label: "Gross Premium" },
				{ key: "sumInsured", label: "Sum Insured" },
				{ key: "effectiveDate", label: "Inception Date" },
				{ key: "expiryDate", label: "Expiry Date" },
				{ key: "carrier", label: "Underwriting Carrier" },
				{ key: "notes", label: "Underwriting Notes" },
			];
			for (const { key: k, label: l } of POLICY_DIFF_MAP) {
				const oldV = existing[k];
				const newV = merged[k];
				if (oldV !== undefined && newV !== undefined) {
					const sOld = String(oldV ?? "").trim();
					const sNew = String(newV ?? "").trim();
					if (sOld && sNew && sOld !== sNew) {
						policyDiffs.push({ field: k, label: l, from: sOld, to: sNew });
					}
				}
			}

			void dbInsertAuditLog({
				actionType: txEvent === "Endorsement" ? "POLICY_ENDORSED" : "POLICY_UPDATED",
				entityType: "POLICY",
				entityId: id,
				metadata: {
					clientId: merged.clientId,
					event: txEvent,
					note: txNote,
					policyNumber: merged.policyNumber || merged.policyNo,
					carrier: merged.carrier || merged.insurer,
					changes: policyDiffs,
					changesCount: policyDiffs.length,
				},
			});
			return merged;
		} catch (error) {
			const recovered = await recoverCommittedBind(String(id || ""), shouldCreateCommissionRow(commissionDraft, merged));
			if (recovered) {
				return recovered.policy;
			}
			const finalError = bindStepError || error;
			console.error("[updatePolicy] transaction rollback", { error: finalError, rollbackError: error, policyId: id });
			useAppStore.setState({
				policies: current.policies,
				transactions: current.transactions,
				commissions: current.commissions,
			});
			throw finalError instanceof Error ? finalError : new Error("policy record could not be updated");
		}
		});
	},

	async deletePolicy(id: string) {
		const policyId = String(id || "").trim();
		if (!policyId) {
			throw new Error("deletePolicy requires a policy id");
		}

		return runQueuedDbWrite(async () => {
			const current = useAppStore.getState() as Row;
			const target = (current.policies || []).find((p: Row) => String(p.id) === policyId) ||
				(Array.isArray(current.pagedPolicies?.items) ? current.pagedPolicies.items.find((p: Row) => String(p.id) === policyId) : null) || { id: policyId };
			const targetStatus = target.status || "Active";
			
			// Optimistically update memory and virtual paged stores (0ms live response)
			useAppStore.setState((s: Row) => {
				const nextPagedPolicies = evictFromPagedCollection(s.pagedPolicies, policyId);
				const nextPagedClaims = evictFromPagedCollection(s.pagedClaims, policyId, "policyId");
				const nextPagedCommissions = evictFromPagedCollection(s.pagedCommissions, policyId, "policyId");
				const nextPolicyKPIs = optimisticallyAdjustPolicyKPIs(s.policyKPIs, -1, targetStatus);

				return {
					policies: (Array.isArray(s.policies) ? s.policies : []).filter((p: Row) => String(p.id) !== policyId),
					pagedPolicies: nextPagedPolicies,
					claims: (Array.isArray(s.claims) ? s.claims : []).filter((c: Row) => String(c.policyId) !== policyId),
					pagedClaims: nextPagedClaims,
					commissions: (Array.isArray(s.commissions) ? s.commissions : []).filter((c: Row) => String(c.policyId) !== policyId),
					pagedCommissions: nextPagedCommissions,
					transactions: (Array.isArray(s.transactions) ? s.transactions : []).filter((t: Row) => String(t.policyId) !== policyId),
					followups: (Array.isArray(s.followups) ? s.followups : []).filter((f: Row) => String(f.policyId) !== policyId),
					policyKPIs: nextPolicyKPIs,
				};
			});

			try {
				await dbDeletePolicy(policyId);
				void refreshPolicyKPIsDbAction();
				void refreshClientKPIsDbAction();

				try {
					if (typeof window !== "undefined") {
						window.dispatchEvent(new CustomEvent("pelsure:policy_mutated", { detail: { action: "delete", id: policyId } }));
						window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", { detail: { entity: "policy", action: "delete", id: policyId } }));
					}
				} catch (_) {}

				void dbInsertAuditLog({
					actionType: "POLICY_DELETED",
					entityType: "POLICY",
					entityId: policyId,
					metadata: { policy: target, clientId: target.clientId },
				});
				return true;
			} catch (error) {
				console.error("[DB Bridge] deletePolicy failed, rolling back", error);
				useAppStore.setState({
					policies: current.policies,
					pagedPolicies: current.pagedPolicies,
					claims: current.claims,
					pagedClaims: current.pagedClaims,
					commissions: current.commissions,
					pagedCommissions: current.pagedCommissions,
					transactions: current.transactions,
					followups: current.followups,
					policyKPIs: current.policyKPIs,
				});
				throw error;
			}
		});
	},

	async cancelPolicy(
		id: string,
		options?: { cancellationDate?: string; reason?: string; refundAmount?: number; notes?: string }
	) {
		const policyId = String(id || "").trim();
		if (!policyId) throw new Error("cancelPolicy requires a policy id");

		return runQueuedDbWrite(async () => {
			try {
				const updatedPolicy = await dbCancelPolicy(policyId, options);
				const transactions = await dbGetTransactions();
				useAppStore.setState((s: Row) => {
					const nextPagedPolicies = updateStatusInPagedCollection(s.pagedPolicies, policyId, "Cancelled", updatedPolicy);
					return {
						policies: (Array.isArray(s.policies) ? s.policies : []).map((p: Row) =>
							String(p.id) === policyId ? { ...p, ...updatedPolicy, status: "Cancelled" } : p
						),
						pagedPolicies: nextPagedPolicies,
						transactions: Array.isArray(transactions) ? transactions : s.transactions,
					};
				});

				void refreshPolicyKPIsDbAction();
				void refreshClientKPIsDbAction();

				try {
					if (typeof window !== "undefined") {
						window.dispatchEvent(new CustomEvent("pelsure:policy_mutated", { detail: { action: "cancel", id: policyId } }));
						window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", { detail: { entity: "policy", action: "cancel", id: policyId } }));
					}
				} catch (_) {}

				return updatedPolicy;
			} catch (error) {
				console.error("[DB Bridge] cancelPolicy failed", error);
				throw error;
			}
		});
	},

	async inspectPolicyDependencies(id: string) {
		return dbInspectPolicyDependencies(id);
	},

	async addClaim(data: Row) {
		const current = useAppStore.getState() as Row;
		let optimistic = { ...data };
		try {
			if (!optimistic.claimNumber && !optimistic.claimNo) {
				const numbering = await allocateDocumentNumber("claim");
				if (numbering.generated) {
					optimistic = { ...optimistic, claimNumber: numbering.generated, claimNo: numbering.generated };
					optimistic.__numberingMeta = numbering;
				}
			}
		} catch (err) {
			console.warn("[addClaim] numbering generation failed, continuing", err);
		}
		optimistic = {
			...optimistic,
			id: optimistic.id ?? uuidv4(),
			createdAt: data.createdAt ?? nowIso(),
			updatedAt: nowIso(),
		};
		useAppStore.setState({ claims: [optimistic, ...current.claims] });
		try {
			const inserted = await dbInsertClaim(optimistic);
			// persist numbering nextNumber if present
			if (optimistic.__numberingMeta) {
				try {
					await persistDocumentNumberAdvance(optimistic.__numberingMeta, "addClaim");
				} catch (err) {
					console.warn("[addClaim] failed to persist numbering nextNumber", err);
				}
			}
			const effectiveClaimNo = optimistic.claimNumber || optimistic.claimNo || (inserted as any)?.claimNumber;
			if (effectiveClaimNo) {
				const trailing = extractTrailingNumber(String(effectiveClaimNo));
				if (trailing != null && Number.isFinite(trailing) && trailing < 50000) {
					try {
						await persistDocumentNumberAdvance({ key: "claim", nextNumber: trailing + 1 }, "addClaim");
					} catch (err) {
						console.warn("[addClaim] failed to persist numbering nextNumber", err);
					}
				}
			}
			useAppStore.setState((s: Row) => ({
				claims: s.claims.map((c: Row) => (c.id === optimistic.id ? inserted : c)),
				pagedClaims: insertIntoPagedCollection(s.pagedClaims, inserted),
			}));
			void refreshClaimKPIsDbAction();
			try {
				if (typeof window !== "undefined") {
					window.dispatchEvent(new CustomEvent("pelsure:claim_mutated", { detail: { action: "create", id: (inserted || optimistic).id } }));
					window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", { detail: { entity: "claim", action: "create", id: (inserted || optimistic).id } }));
				}
			} catch (_) {}
			void dbInsertAuditLog({
				actionType: "CLAIM_FILED",
				entityType: "CLAIM",
				entityId: (inserted || optimistic).id,
				metadata: {
					clientId: (inserted || optimistic).clientId,
					claimNumber: (inserted || optimistic).claimNumber,
					policyId: (inserted || optimistic).policyId,
					amount: (inserted || optimistic).claimAmount,
				},
			});
			return inserted;
		} catch (error) {
			useAppStore.setState({ claims: current.claims });
			throw error;
		}
	},

	async updateClaim(idOrData: string | Row, maybeData?: Row) {
		const id = typeof idOrData === "object" && idOrData !== null ? (idOrData as any).id : idOrData;
		const data = typeof idOrData === "object" && idOrData !== null ? idOrData : (maybeData || {});
		const current = useAppStore.getState() as Row;
		useAppStore.setState((s: Row) => ({
			claims: (Array.isArray(s.claims) ? s.claims : []).map((c: Row) =>
				c.id === id ? { ...c, ...data, updatedAt: nowIso() } : c
			),
			pagedClaims: s.pagedClaims
				? {
						...s.pagedClaims,
						items: (Array.isArray(s.pagedClaims.items) ? s.pagedClaims.items : []).map((c: Row) =>
							c.id === id ? { ...c, ...data, updatedAt: nowIso() } : c
						),
				  }
				: s.pagedClaims,
		}));
		try {
			const updated = await dbUpdateClaim(id, data);
			void refreshClaimKPIsDbAction();
			try {
				if (typeof window !== "undefined") {
					window.dispatchEvent(new CustomEvent("pelsure:claim_mutated", { detail: { action: "update", id } }));
					window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", { detail: { entity: "claim", action: "update", id } }));
				}
			} catch (_) {}

			void dbInsertAuditLog({
				actionType: "CLAIM_UPDATED",
				entityType: "CLAIM",
				entityId: id,
				metadata: {
					clientId: updated?.clientId || (current.claims.find((c: Row) => c.id === id) as any)?.clientId,
					claimNumber: updated?.claimNumber || (current.claims.find((c: Row) => c.id === id) as any)?.claimNumber,
					status: data.status,
					updatedKeys: Object.keys(data),
				},
			});
			return updated;
		} catch (error) {
			useAppStore.setState({ claims: current.claims, pagedClaims: current.pagedClaims });
			throw error;
		}
	},

	async deleteClaim(id: string) {
		const current = useAppStore.getState() as Row;
		const targetClaim = (current.claims || []).find((c: Row) => c.id === id) ||
			(Array.isArray(current.pagedClaims?.items) ? current.pagedClaims.items.find((c: Row) => c.id === id) : null) as any;
		useAppStore.setState((s: Row) => ({
			claims: (Array.isArray(s.claims) ? s.claims : []).filter((c: Row) => c.id !== id),
			pagedClaims: evictFromPagedCollection(s.pagedClaims, id),
		}));
		try {
			await dbDeleteClaim(id);
			void refreshClaimKPIsDbAction();

			try {
				if (typeof window !== "undefined") {
					window.dispatchEvent(new CustomEvent("pelsure:claim_mutated", { detail: { action: "delete", id } }));
					window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", { detail: { entity: "claim", action: "delete", id } }));
				}
			} catch (_) {}

			void dbInsertAuditLog({
				actionType: "CLAIM_DELETED",
				entityType: "CLAIM",
				entityId: id,
				metadata: {
					clientId: targetClaim?.clientId,
					claimNumber: targetClaim?.claimNumber,
				},
			});
		} catch (error) {
			useAppStore.setState({ claims: current.claims, pagedClaims: current.pagedClaims });
			throw error;
		}
	},

	async addCommission(data: Row) {
		const current = useAppStore.getState() as Row;
		const optimistic = {
			...data,
			id: data.id ?? uuidv4(),
			createdAt: data.createdAt ?? nowIso(),
			updatedAt: nowIso(),
		};
		useAppStore.setState({ commissions: [optimistic, ...current.commissions] });
		try {
			const inserted = await dbInsertCommission(optimistic);
			useAppStore.setState((s: Row) => ({
				commissions: s.commissions.map((c: Row) =>
					c.id === optimistic.id ? inserted : c
				),
				pagedCommissions: insertIntoPagedCollection(s.pagedCommissions, inserted),
			}));
			void refreshCommissionKPIsDbAction();
			try {
				if (typeof window !== "undefined") {
					window.dispatchEvent(new CustomEvent("pelsure:commission_mutated", { detail: { action: "create", id: inserted.id || optimistic.id } }));
					window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", { detail: { entity: "commission", action: "create", id: inserted.id || optimistic.id } }));
				}
			} catch (_) {}

			void dbInsertAuditLog({
				actionType: "COMMISSION_CREATED",
				entityType: "COMMISSION",
				entityId: inserted.id || optimistic.id,
				metadata: {
					policyId: inserted.policyId || optimistic.policyId,
					clientId: inserted.clientId || optimistic.clientId,
					amount: inserted.amount || optimistic.amount,
					status: inserted.status || optimistic.status,
				},
			});

			// If created already marked as Received, auto-post commission journal into GL
			if (inserted.status === "Received" || inserted.status === "paid") {
				try {
					const { dbAutoPostCommissionJournal } = await import("./queries");
					await dbAutoPostCommissionJournal({
						commissionId: inserted.id,
						amount: Number(inserted.amount || 0),
						policyId: inserted.policyId,
						carrierRef: inserted.carrierRef || inserted.sourceRecordId,
						statementNo: inserted.statementNo,
						receivedDate: inserted.receivedDate,
					});
				} catch (jErr) {
					console.warn("[addCommission] Auto-post commission journal warning:", jErr);
				}
			}

			return inserted;
		} catch (error) {
			useAppStore.setState({ commissions: current.commissions });
			throw error;
		}
	},

	async updateCommission(id: string, data: Row) {
		const current = useAppStore.getState() as Row;
		useAppStore.setState((s: Row) => ({
			commissions: (Array.isArray(s.commissions) ? s.commissions : []).map((c: Row) =>
				c.id === id ? { ...c, ...data, updatedAt: nowIso() } : c
			),
			pagedCommissions: s.pagedCommissions
				? {
						...s.pagedCommissions,
						items: (Array.isArray(s.pagedCommissions.items) ? s.pagedCommissions.items : []).map((c: Row) =>
							c.id === id ? { ...c, ...data, updatedAt: nowIso() } : c
						),
				  }
				: s.pagedCommissions,
		}));
		try {
			const updated = await dbUpdateCommission(id, data);

			// If commission was marked Received, auto-post inter-bank transfer into General Ledger (Dr 1020 / Cr 1010)
			if (data.status === "Received" || data.status === "paid") {
				try {
					const commRow = current.commissions?.find((c: Row) => c.id === id) || updated || data;
					const amount = Number(data.amount || commRow?.amount || 0);
					if (amount > 0) {
						const { dbAutoPostCommissionJournal } = await import("./queries");
						await dbAutoPostCommissionJournal({
							commissionId: id,
							amount,
							policyId: data.policyId || commRow?.policyId,
							carrierRef: data.carrierRef || data.carrier_ref || commRow?.carrierRef || commRow?.carrier_ref || commRow?.sourceRecordId || commRow?.source_record_id,
							statementNo: data.statementNo || data.statement_no || commRow?.statementNo || commRow?.statement_no,
							receivedDate: data.receivedDate || commRow?.receivedDate,
						});
					}
				} catch (jErr) {
					console.warn("[updateCommission] Auto-post commission journal warning:", jErr);
				}
			} else if (data.status === "pending" || data.status === "disputed") {
				// If status reverted from Received to pending, safely revert the GL journal voucher
				try {
					const { dbAutoRevertCommissionJournal } = await import("./queries");
					await dbAutoRevertCommissionJournal(id);
				} catch (rErr) {
					console.warn("[updateCommission] Auto-revert commission journal warning:", rErr);
				}
			}

			const commRow = current.commissions?.find((c: Row) => c.id === id) || updated || data;
			const resolvedClientId = data.clientId || commRow?.clientId || commRow?.client_id;
			const resolvedPolicyId = data.policyId || commRow?.policyId || commRow?.policy_id;

			void refreshCommissionKPIsDbAction();
			try {
				if (typeof window !== "undefined") {
					window.dispatchEvent(new CustomEvent("pelsure:commission_mutated", { detail: { action: "update", id } }));
					window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", { detail: { entity: "commission", action: "update", id } }));
				}
			} catch (_) {}

			void dbInsertAuditLog({
				actionType: "COMMISSION_UPDATED",
				entityType: "COMMISSION",
				entityId: id,
				metadata: {
					clientId: resolvedClientId,
					policyId: resolvedPolicyId,
					updatedFields: Object.keys(data),
					status: data.status,
					amount: data.amount,
				},
			});

			return updated;
		} catch (error) {
			useAppStore.setState({ commissions: current.commissions, pagedCommissions: current.pagedCommissions });
			throw error;
		}
	},

	async deleteCommission(id: string) {
		const current = useAppStore.getState() as Row;
		useAppStore.setState((s: Row) => ({
			commissions: (Array.isArray(s.commissions) ? s.commissions : []).filter((c: Row) => c.id !== id),
			pagedCommissions: evictFromPagedCollection(s.pagedCommissions, id),
		}));
		try {
			// If commission had a posted journal voucher, revert it before deleting
			try {
				const { dbAutoRevertCommissionJournal } = await import("./queries");
				await dbAutoRevertCommissionJournal(id);
			} catch (rErr) {
				console.warn("[deleteCommission] Auto-revert commission journal warning:", rErr);
			}

			await dbDeleteCommission(id);
			void refreshCommissionKPIsDbAction();

			try {
				if (typeof window !== "undefined") {
					window.dispatchEvent(new CustomEvent("pelsure:commission_mutated", { detail: { action: "delete", id } }));
					window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", { detail: { entity: "commission", action: "delete", id } }));
				}
			} catch (_) {}

			void dbInsertAuditLog({
				actionType: "COMMISSION_DELETED",
				entityType: "COMMISSION",
				entityId: id,
				metadata: {
					policyId: (current.commissions?.find((c: Row) => c.id === id) as any)?.policyId,
					clientId: (current.commissions?.find((c: Row) => c.id === id) as any)?.clientId,
					amount: (current.commissions?.find((c: Row) => c.id === id) as any)?.amount,
				},
			});
		} catch (error) {
			useAppStore.setState({ commissions: current.commissions, pagedCommissions: current.pagedCommissions });
			throw error;
		}
	},

	async addFollowup(data: Row) {
		const current = useAppStore.getState() as Row;
		const isDone = Boolean(data.done || String(data.status || "").toLowerCase() === "done");
		const optimistic = {
			...data,
			id: data.id ?? uuidv4(),
			createdAt: data.createdAt ?? nowIso(),
			updatedAt: nowIso(),
			type: data.type || data.title || "Other",
			title: data.type || data.title || "Other",
			note: data.note || data.notes || "",
			notes: data.note || data.notes || "",
			status: isDone ? "Done" : "Pending",
			done: isDone,
		};
		useAppStore.setState((s: Row) => {
			const prevItems = Array.isArray(s.pagedFollowups?.items) ? s.pagedFollowups.items : [];
			return {
				followups: [optimistic, ...(Array.isArray(s.followups) ? s.followups : [])],
				pagedFollowups: s.pagedFollowups
					? {
							...s.pagedFollowups,
							items: [optimistic, ...prevItems],
							totalCount: (Number(s.pagedFollowups.totalCount) || 0) + 1,
					  }
					: undefined,
			};
		});
		try {
			const inserted = await dbInsertFollowup(optimistic);
			const hydrated = {
				...optimistic,
				...(inserted || {}),
				type: inserted?.title || optimistic.type || "Other",
				title: inserted?.title || optimistic.title || "Other",
				note: inserted?.notes ?? optimistic.note ?? "",
				notes: inserted?.notes ?? optimistic.notes ?? "",
				done: Boolean(optimistic.done || String(inserted?.status || optimistic.status || "").toLowerCase() === "done"),
			};
			useAppStore.setState((s: Row) => ({
				followups: (Array.isArray(s.followups) ? s.followups : []).map((f: Row) =>
					f.id === optimistic.id ? hydrated : f
				),
				pagedFollowups: s.pagedFollowups
					? {
							...s.pagedFollowups,
							items: (Array.isArray(s.pagedFollowups.items) ? s.pagedFollowups.items : []).map((f: Row) =>
								f.id === optimistic.id ? hydrated : f
							),
					  }
					: s.pagedFollowups,
			}));
			return hydrated;
		} catch (error) {
			useAppStore.setState({ followups: current.followups, pagedFollowups: current.pagedFollowups });
			throw error;
		}
	},

	async updateFollowup(payload: Row) {
		const id = payload?.id;
		if (!id) {
			throw new Error("updateFollowup requires payload.id");
		}
		const current = useAppStore.getState() as Row;
		const isDone =
			payload.done !== undefined
				? Boolean(payload.done)
				: String(payload.status || "").toLowerCase() === "done";
		
		const mappedPayload = {
			...payload,
			type: payload.type || payload.title || "Other",
			title: payload.type || payload.title || "Other",
			note: payload.note ?? payload.notes ?? "",
			notes: payload.note ?? payload.notes ?? "",
			status: isDone ? "Done" : "Pending",
			done: isDone,
		};

		useAppStore.setState((s: Row) => ({
			followups: (Array.isArray(s.followups) ? s.followups : []).map((f: Row) =>
				f.id === id ? { ...f, ...mappedPayload, updatedAt: nowIso() } : f
			),
			pagedFollowups: s.pagedFollowups
				? {
						...s.pagedFollowups,
						items: (Array.isArray(s.pagedFollowups.items) ? s.pagedFollowups.items : []).map((f: Row) =>
							f.id === id ? { ...f, ...mappedPayload, updatedAt: nowIso() } : f
						),
				  }
				: s.pagedFollowups,
		}));
		try {
			await dbUpdateFollowup(id, mappedPayload);
			void refreshFollowupKPIsDbAction();
			try {
				if (typeof window !== "undefined") {
					window.dispatchEvent(new CustomEvent("pelsure:followup_mutated", { detail: { action: "update", id } }));
					window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", { detail: { entity: "followup", action: "update", id } }));
				}
			} catch (_) {}
		} catch (error) {
			useAppStore.setState({ followups: current.followups, pagedFollowups: current.pagedFollowups });
			throw error;
		}
	},

	async deleteFollowup(id: string) {
		const current = useAppStore.getState() as Row;
		useAppStore.setState((s: Row) => ({
			followups: (Array.isArray(s.followups) ? s.followups : []).filter((f: Row) => f.id !== id),
			pagedFollowups: evictFromPagedCollection(s.pagedFollowups, id),
		}));
		try {
			await dbDeleteFollowup(id);
			void refreshFollowupKPIsDbAction();
			try {
				if (typeof window !== "undefined") {
					window.dispatchEvent(new CustomEvent("pelsure:followup_mutated", { detail: { action: "delete", id } }));
					window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", { detail: { entity: "followup", action: "delete", id } }));
				}
			} catch (_) {}
		} catch (error) {
			useAppStore.setState({ followups: current.followups, pagedFollowups: current.pagedFollowups });
			throw error;
		}
	},

	async saveQuoteDraft(data: Row) {
		return runQueuedDbWrite(async () => {
		const current = useAppStore.getState() as Row;
		const incomingDraftId = data.id ?? data.restoredDraftId ?? null;
		const resolvedQuoteRef = String(
			data.quoteRef ?? data.quoteData?.quoteRef ?? data.quoteData?.setup?.refNum ?? ""
		).trim();

		let existing = (current.quoteDrafts as Row[])?.find((d: Row) => {
			if (!d) return false;
			if (incomingDraftId && String(d.id) === String(incomingDraftId)) return true;
			if (resolvedQuoteRef && !isUuidLike(resolvedQuoteRef)) {
				const dRef = String(d.quoteRef || d.quoteData?.quoteRef || d.quoteData?.setup?.refNum || "").trim();
				if (dRef && dRef === resolvedQuoteRef) return true;
			}
			return false;
		});

		let id = existing?.id ?? incomingDraftId ?? null;

		if (!existing && resolvedQuoteRef && !isUuidLike(resolvedQuoteRef)) {
			try {
				const dbModule = await import("./index");
				const rawDb = dbModule.getRawDb();
				const sqliteRows = await rawDb.select("SELECT id FROM quote_drafts WHERE quote_ref = ? LIMIT 1", [resolvedQuoteRef]);
				if (sqliteRows && sqliteRows[0]?.id) {
					id = sqliteRows[0].id;
					const { dbGetQuoteDraftById } = await import("./queries");
					existing = (await dbGetQuoteDraftById(id)) || null;
				}
			} catch {}
		}

		if (!id) {
			id = uuidv4();
		}

		const resolvedClientId = String(
			data.clientId ?? existing?.clientId ?? data.quoteData?.clientId ?? data.quoteData?.setup?.clientId ?? ""
		).trim();
		const resolvedPolicyType = String(
			data.policyType ?? existing?.policyType ?? data.quoteData?.policyType ?? data.quoteData?.setup?.policyType ?? data.lineType ?? ""
		).trim();

		let draft = {
			...existing,
			...data,
			id,
			clientId: resolvedClientId,
			policyType: resolvedPolicyType,
			quoteRef: resolvedQuoteRef || data.quoteRef || existing?.quoteRef || null,
			updatedAt: nowIso(),
			createdAt: existing?.createdAt ?? nowIso(),
			savedAt: nowIso(),
		};

		// Authoritative sync from quoteData to draft root so stale existing arrays do not overwrite fresh data
		if (data.quoteData && typeof data.quoteData === "object") {
			const qdVehicles = Array.isArray(data.quoteData.drivers?.vehicles) && data.quoteData.drivers.vehicles.length > 0
				? data.quoteData.drivers.vehicles
				: Array.isArray(data.quoteData.vehicles) && data.quoteData.vehicles.length > 0
				? data.quoteData.vehicles
				: null;
			if (qdVehicles && qdVehicles.some((v: any) => Boolean(v.vehicleRegNo || v.plateNo || v.make || v.model))) {
				draft.vehicles = qdVehicles;
			}
			const qdDrivers = (data.quoteData.drivers && typeof data.quoteData.drivers === "object" && Array.isArray(data.quoteData.drivers.drivers))
				? data.quoteData.drivers.drivers
				: Array.isArray(data.quoteData.drivers)
				? data.quoteData.drivers
				: null;
			if (qdDrivers && qdDrivers.some((d: any) => Boolean(d.firstName || d.fullName || d.name || d.licenseNumber || d.icNumber))) {
				draft.drivers = qdDrivers;
			}
			if (data.quoteData.incidents) {
				draft.incidents = data.quoteData.incidents;
			}
			// Commercial Child Schedules Sync
			if (data.quoteData.commercialRiskLocations) draft.commercialRiskLocations = data.quoteData.commercialRiskLocations;
			if (data.quoteData.commercialPropertyItems) draft.commercialPropertyItems = data.quoteData.commercialPropertyItems;
			if (data.quoteData.commercialWorkforceSchedules) draft.commercialWorkforceSchedules = data.quoteData.commercialWorkforceSchedules;
			if (data.quoteData.commercialMarineShipments) draft.commercialMarineShipments = data.quoteData.commercialMarineShipments;
			if (data.quoteData.commercialEngineeringProjects) draft.commercialEngineeringProjects = data.quoteData.commercialEngineeringProjects;
			if (data.quoteData.commercialBondsSchedules) draft.commercialBondsSchedules = data.quoteData.commercialBondsSchedules;
			if (data.quoteData.commercialBenefitPlans) draft.commercialBenefitPlans = data.quoteData.commercialBenefitPlans;
			if (data.quoteData.commercialCoinsuranceShares) draft.commercialCoinsuranceShares = data.quoteData.commercialCoinsuranceShares;
			if (data.quoteData.commercialPolicyClauses) draft.commercialPolicyClauses = data.quoteData.commercialPolicyClauses;
			if (data.quoteData.commercialMedicalPractitioners) draft.commercialMedicalPractitioners = data.quoteData.commercialMedicalPractitioners;
			if (data.quoteData.commercialProfessionalPractice) draft.commercialProfessionalPractice = data.quoteData.commercialProfessionalPractice;
			if (data.quoteData.commercialDirectorsOfficers) draft.commercialDirectorsOfficers = data.quoteData.commercialDirectorsOfficers;
			if (data.quoteData.commercialMoneyInsurance) draft.commercialMoneyInsurance = data.quoteData.commercialMoneyInsurance;
			if (data.quoteData.commercialTradeCredit || data.quoteData.tradeCredit) {
				draft.commercialTradeCredit = data.quoteData.commercialTradeCredit || data.quoteData.tradeCredit;
				draft.tradeCredit = data.quoteData.commercialTradeCredit || data.quoteData.tradeCredit;
			}
			if (data.commercialCategory) {
				draft.commercialCategory = data.commercialCategory;
			}

			// Commercial Top-Level Columns Sync
			if (data.quoteData.commercial && typeof data.quoteData.commercial === "object") {
				const comm = data.quoteData.commercial;
				if (comm.commercialCategory !== undefined) draft.commercialCategory = comm.commercialCategory;
				if (comm.corporateTaxId !== undefined) draft.corporateTaxId = comm.corporateTaxId;
				if (comm.businessOperations !== undefined) draft.businessOperations = comm.businessOperations;
				if (comm.liabilityLimitAoo !== undefined) draft.liabilityLimitAoo = comm.liabilityLimitAoo;
				if (comm.liabilityLimitAgg !== undefined) draft.liabilityLimitAgg = comm.liabilityLimitAgg;
				if (comm.coverageTrigger !== undefined) draft.coverageTrigger = comm.coverageTrigger;
				if (comm.retroactiveDate !== undefined) draft.retroactiveDate = comm.retroactiveDate;
				if (comm.jurisdiction !== undefined) draft.jurisdiction = comm.jurisdiction;
				if (comm.totalPropertySi !== undefined) draft.totalPropertySi = comm.totalPropertySi;
				if (comm.totalBiSi !== undefined) draft.totalBiSi = comm.totalBiSi;
				if (comm.biIndemnityMonths !== undefined) draft.biIndemnityMonths = comm.biIndemnityMonths;
				if (comm.totalWageroll !== undefined) draft.totalWageroll = comm.totalWageroll;
				if (comm.isCoinsurance !== undefined) draft.isCoinsurance = comm.isCoinsurance ? 1 : 0;
			}
		}

		if (existing) {
			const stripVolatileQuoteData = (qd: any) => {
				if (!qd || typeof qd !== "object") return {};
				const { savedAt: _qs, updatedAt: _qu, createdAt: _qc, restoredAt: _qr, ...restQd } = qd;
				return restQd;
			};
			const incomingCanonical = {
				clientId: draft.clientId || "",
				clientName: draft.clientName || "",
				policyType: draft.policyType || "",
				currentStep: draft.currentStep ?? 0,
				status: draft.status ?? null,
				quoteRef: draft.quoteRef || null,
				quoteData: stripVolatileQuoteData(draft.quoteData),
			};
			const existingCanonical = {
				clientId: existing.clientId || "",
				clientName: existing.clientName || "",
				policyType: existing.policyType || "",
				currentStep: existing.currentStep ?? 0,
				status: existing.status ?? null,
				quoteRef: existing.quoteRef || null,
				quoteData: stripVolatileQuoteData(existing.quoteData),
			};
			if (stableStringify(incomingCanonical) === stableStringify(existingCanonical)) {
				return existing; // Payload unchanged, bypass redundant SQLite write
			}
		}

		if (!resolvedClientId || !resolvedPolicyType) {
			console.error("[saveQuoteDraft] missing required quote draft fields", {
				id,
				clientId: resolvedClientId || null,
				policyType: resolvedPolicyType || null,
				quoteRef: resolvedQuoteRef || null,
			});
			throw new Error("saveQuoteDraft requires clientId and policyType");
		}
		const draftQuoteRef = String(draft.quoteRef || "").trim();
		const existingQuoteRef = String(existing?.quoteRef || "").trim();
		// Detect if the draft contains the UI preview seed (even if the explicit marker is missing)
		const explicitAutoSeed = Boolean(
			draft.quoteRefAutoSeeded ||
			draft.quoteData?.quoteRefAutoSeeded ||
			draft.quoteData?.setup?.quoteRefAutoSeeded
		);

		let draftQuoteRefWasAutoSeeded = explicitAutoSeed;
		try {
			if (!draftQuoteRefWasAutoSeeded) {
				const storedSettings = (await dbGetSettings()) || {};
				const series = storedSettings.documentNumbering?.quote || {};
				const regionCode = String(storedSettings.regionCode || storedSettings.countryCode || "").toUpperCase();
				const preview = previewForSeries(series || {}, regionCode);
				const candidate = String(draft.quoteRef || draft.quoteData?.quoteRef || draft.quoteData?.setup?.refNum || "").trim();
				if (candidate && preview && candidate === String(preview).trim()) {
					draftQuoteRefWasAutoSeeded = true;
				}
			}
		} catch (e) {
			// ignore errors and fall back to explicit marker
		}
		const draftQuoteRefIsValid = Boolean(draftQuoteRef) && !isUuidLike(draftQuoteRef) && draftQuoteRef !== id;
		const existingQuoteRefIsValid = Boolean(existingQuoteRef) && !isUuidLike(existingQuoteRef) && existingQuoteRef !== id;

		// Only allocate a new quote ref when neither the current draft nor the
		// existing snapshot has a valid persisted ref.
		if (!draftQuoteRefIsValid && !existingQuoteRefIsValid) {
			try {
				const numbering = await allocateDocumentNumber("quote");
				if (numbering.generated) {
					draft = { ...draft, quoteRef: numbering.generated, quoteRefAutoSeeded: false };
					if (draft.quoteData && typeof draft.quoteData === "object") {
						draft = {
							...draft,
							quoteData: {
								...draft.quoteData,
								quoteRef: numbering.generated,
								quoteRefAutoSeeded: false,
								setup: {
									...(draft.quoteData.setup && typeof draft.quoteData.setup === "object" ? draft.quoteData.setup : {}),
									refNum: numbering.generated,
									quoteRefAutoSeeded: false,
								},
							},
						};
					}
					draft.__numberingMeta = numbering;
				}
			} catch (err) {
				console.warn("[saveQuoteDraft] numbering generation failed", err);
			}
		}

		useAppStore.setState({
			quoteDrafts: [draft, ...current.quoteDrafts.filter((d: Row) => d.id !== id)],
		});

		try {
			if (existing) {
				const updated = await dbUpdateQuoteDraft(id, draft);
				const { dbGetQuoteDraftById } = await import("./queries");
				const rereadRow = await dbGetQuoteDraftById(id);
				if (!rereadRow) {
					console.error("[saveQuoteDraft] update failed to persist in SQLite", {
						id,
						clientId: resolvedClientId,
						policyType: resolvedPolicyType,
						quoteRef: resolvedQuoteRef || null,
					});
					throw new Error("Quote draft update did not persist to SQLite");
				}
				const savedRow = rereadRow || updated || draft;
				useAppStore.setState((state: Row) => ({
					quoteDrafts: [
						savedRow,
						...(Array.isArray(state.quoteDrafts)
							? state.quoteDrafts.filter((item: Row) => item && item.id !== id)
							: []),
					],
				}));
				if (draft.__numberingMeta) {
					try {
						await persistDocumentNumberAdvance(draft.__numberingMeta, "saveQuoteDraft");
					} catch (err) {
						console.error("[saveQuoteDraft] failed to persist numbering nextNumber", err);
					}
				}
				const effectiveQuoteRef = resolvedQuoteRef || draft.quoteRef || (savedRow as any)?.quoteRef;
				if (effectiveQuoteRef) {
					const trailing = extractTrailingNumber(String(effectiveQuoteRef));
					if (trailing != null && Number.isFinite(trailing) && trailing < 50000) {
						try {
							await persistDocumentNumberAdvance({ key: "quote", nextNumber: trailing + 1 }, "saveQuoteDraft");
						} catch (err) {
							console.error("[saveQuoteDraft] failed to persist numbering nextNumber", err);
						}
					}
				}
				void dbInsertAuditLog({
					actionType: "QUOTE_DRAFT_UPDATED",
					entityType: "QUOTE",
					entityId: String(id),
					metadata: {
						clientId: resolvedClientId,
						policyType: resolvedPolicyType,
						quoteRef: effectiveQuoteRef || resolvedQuoteRef,
						clientName: draft.clientName,
						status: draft.status,
					},
				});
				return updated;
			}
			const inserted = await dbInsertQuoteDraft(draft);
			const { dbGetQuoteDraftById } = await import("./queries");
			const rereadRow = await dbGetQuoteDraftById(id);
			if (!rereadRow) {
				console.error("[saveQuoteDraft] insert failed to persist in SQLite", {
					id,
					clientId: resolvedClientId,
					policyType: resolvedPolicyType,
					quoteRef: resolvedQuoteRef || null,
				});
				throw new Error("Quote draft insert did not persist to SQLite");
			}
			const savedRow = rereadRow || inserted || draft;
			console.log("[saveQuoteDraft] INSERT hydrated payload keys:", Object.keys(savedRow));
			console.log("[saveQuoteDraft] INSERT hydrated payload shape:", savedRow);
			useAppStore.setState((state: Row) => ({
				quoteDrafts: [
					savedRow,
					...(Array.isArray(state.quoteDrafts)
						? state.quoteDrafts.filter((item: Row) => item && item.id !== id)
						: []),
				],
			}));
			if (draft.__numberingMeta) {
				try {
					await persistDocumentNumberAdvance(draft.__numberingMeta, "saveQuoteDraft");
				} catch (err) {
					console.error("[saveQuoteDraft] failed to persist numbering nextNumber", err);
				}
			}
			const effectiveQuoteRef = resolvedQuoteRef || draft.quoteRef || (savedRow as any)?.quoteRef;
			if (effectiveQuoteRef) {
				const trailing = extractTrailingNumber(String(effectiveQuoteRef));
				if (trailing != null && Number.isFinite(trailing) && trailing < 50000) {
					try {
						await persistDocumentNumberAdvance({ key: "quote", nextNumber: trailing + 1 }, "saveQuoteDraft");
					} catch (err) {
						console.error("[saveQuoteDraft] failed to persist numbering nextNumber", err);
					}
				}
			}
			void dbInsertAuditLog({
				actionType: "QUOTE_DRAFT_CREATED",
				entityType: "QUOTE",
				entityId: String(id),
				metadata: {
					clientId: resolvedClientId,
					policyType: resolvedPolicyType,
					quoteRef: effectiveQuoteRef || resolvedQuoteRef,
					clientName: draft.clientName,
				},
			});
			return inserted;
		} catch (error) {
			console.error("[saveQuoteDraft] persist failure", {
				id,
				clientId: resolvedClientId,
				policyType: resolvedPolicyType,
				quoteRef: resolvedQuoteRef || null,
				error,
			});
			useAppStore.setState({ quoteDrafts: current.quoteDrafts });
			throw error;
		}
		});
	},

	async deleteQuoteDraft(id: string) {
		const current = useAppStore.getState() as Row;
		const target = (current.quoteDrafts as Row[])?.find((d: Row) => d.id === id) ||
			(Array.isArray(current.pagedQuotes?.items) ? current.pagedQuotes.items.find((d: Row) => d.id === id) : null);
		if (target && String(target.status || "").toLowerCase().trim() === "bound") {
			console.warn(`[Audit Guard] Blocked deletion of bound quote draft ${id}`);
			return;
		}
		useAppStore.setState((s: Row) => ({
			quoteDrafts: (Array.isArray(s.quoteDrafts) ? s.quoteDrafts : []).filter((d: Row) => d.id !== id),
			pagedQuotes: evictFromPagedCollection(s.pagedQuotes, id),
		}));
		try {
			await dbDeleteQuoteDraft(id);
			void refreshQuoteKPIsDbAction();
			try {
				if (typeof window !== "undefined") {
					window.dispatchEvent(new CustomEvent("pelsure:quote_mutated", { detail: { action: "delete", id } }));
					window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", { detail: { entity: "quote", action: "delete", id } }));
				}
			} catch (_) {}

			void dbInsertAuditLog({
				actionType: "QUOTE_DRAFT_DELETED",
				entityType: "QUOTE",
				entityId: String(id),
				metadata: {
					clientId: target?.clientId,
					quoteRef: target?.quoteRef || target?.refNum,
					policyType: target?.policyType,
				},
			});
		} catch (error) {
			useAppStore.setState({ quoteDrafts: current.quoteDrafts, pagedQuotes: current.pagedQuotes });
			throw error;
		}
	},

	async loadLeads() {
		try {
			const rows = await dbGetLeads();
			useAppStore.setState({ leads: rows || [] });
			return rows || [];
		} catch (error) {
			console.error("[loadLeads] failed to load leads:", error);
			return [];
		}
	},

	async addLead(leadData: Record<string, any>) {
		const inserted = await dbInsertLead(leadData);
		if (inserted) {
			const current = useAppStore.getState() as Row;
			useAppStore.setState((s: Row) => {
				const prevItems = Array.isArray(s.pagedLeads?.items) ? s.pagedLeads.items : [];
				return {
					leads: [inserted, ...(Array.isArray(s.leads) ? s.leads.filter((l: Row) => l.id !== inserted.id) : [])],
					pagedLeads: s.pagedLeads
						? {
								...s.pagedLeads,
								items: [inserted, ...prevItems.filter((i: Row) => i.id !== inserted.id)],
								totalCount: (Number(s.pagedLeads.totalCount) || 0) + 1,
						  }
						: {
								items: [inserted],
								totalCount: 1,
								page: 1,
								pageSize: 50,
								totalPages: 1,
						  },
				};
			});
			if (inserted.leadNumber) {
				const trailing = extractTrailingNumber(String(inserted.leadNumber));
				if (trailing != null && Number.isFinite(trailing) && trailing < 50000) {
					try {
						await persistDocumentNumberAdvance({ key: "lead", nextNumber: trailing + 1 }, "addLead");
					} catch (err) {
						console.warn("[addLead] failed to persist numbering nextNumber", err);
					}
				}
			}
			try {
				if (typeof window !== "undefined") {
					window.dispatchEvent(new CustomEvent("pelsure:lead_ingested", { detail: inserted }));
				}
			} catch (_) {}
		}
		return inserted;
	},

	async updateLead(id: string, updates: Record<string, any>) {
		const updated = await dbUpdateLead(id, updates);
		if (updated) {
			const current = useAppStore.getState() as Row;
			useAppStore.setState((s: Row) => ({
				leads: (s.leads || []).map((l: Row) => (l.id === id ? { ...l, ...updated } : l)),
				pagedLeads: s.pagedLeads
					? {
							...s.pagedLeads,
							items: (Array.isArray(s.pagedLeads.items) ? s.pagedLeads.items : []).map((l: Row) =>
								l.id === id ? { ...l, ...updated } : l
							),
					  }
					: s.pagedLeads,
			}));
			try {
				if (typeof window !== "undefined") {
					window.dispatchEvent(new CustomEvent("pelsure:lead_ingested", { detail: updated }));
				}
			} catch (_) {}
		}
		return updated;
	},

	async deleteLead(id: string) {
		const current = useAppStore.getState() as Row;
		useAppStore.setState((s: Row) => ({
			leads: (s.leads || []).filter((l: Row) => l.id !== id),
			pagedLeads: evictFromPagedCollection(s.pagedLeads, id),
		}));
		try {
			await dbDeleteLead(id);
			try {
				if (typeof window !== "undefined") {
					window.dispatchEvent(new CustomEvent("pelsure:lead_ingested", { detail: { id, deleted: true } }));
					window.dispatchEvent(new CustomEvent("pelsure:lead_mutated", { detail: { action: "delete", id } }));
					window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", { detail: { entity: "lead", action: "delete", id } }));
				}
			} catch (_) {}
			return true;
		} catch (error) {
			useAppStore.setState({ leads: current.leads, pagedLeads: current.pagedLeads });
			throw error;
		}
	},

	async getClientById(id: string) {
		return getClientByIdDbAction(id);
	},
	
	dbGetClients,
	dbGetClientById,
	dbGetPolicies,
	dbGetTransactions,
	dbGetClaims,
	dbGetCommissions,
	dbGetFollowups,
	dbGetSavedQuotes,
	dbGetQuoteDrafts,
	dbGetLeads,
	dbInsertLead,
	dbUpdateLead,
	dbDeleteLead,
};

// ── Test Seeder ──────────────────────────────────────────────────────────
if (typeof window !== "undefined") {
	(window as any).__SEED_DB_CLIENTS = async (count = 200) => {
		console.log(`Seeding ${count} clients...`);
		const agentId = useAuthStore.getState().agentId;
		const agencyId = useAuthStore.getState().agencyId;
		for (let i = 0; i < count; i++) {
			const clientNumber = `C-${Date.now()}-${i}`;
			const client = {
				id: uuidv4(),
				agentId: agentId,
				agencyId: agencyId,
				name: `Test Client ${i + 1}`,
				email: `test${i+1}@example.com`,
				phone: `555-01${String(i).padStart(2, "0")}`,
				clientNumber: clientNumber,
				status: "Active",
				clientType: "Individual",
				insurer: "Test Insurer",
				premium: 1000,
			};
			await dbActions.addClient(client);
			if (i > 0 && i % 10 === 0) console.log(`Seeded ${i} clients...`);
		}
		console.log("Seeding complete. Refreshing store...");
		await useAppStore.getState().loadClients();
		useAppStore.setState({ hasMoreClients: true });
	};
}
