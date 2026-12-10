import { isCommercialPolicyType } from "../config/quoteFieldHelper.js";

function asText(value) {
	if (typeof value === "string") return value.trim();
	if (typeof value === "number" && Number.isFinite(value)) return String(value);
	return "";
}

function asNumber(value) {
	if (typeof value === "number" && Number.isFinite(value)) return value;
	if (typeof value === "string" && value.trim()) {
		const parsed = Number(value.replace(/,/g, ""));
		return Number.isFinite(parsed) ? parsed : null;
	}
	return null;
}

function jsonText(value) {
	if (value == null) return null;
	if (typeof value === "string") return value;
	try {
		return JSON.stringify(value);
	} catch {
		return null;
	}
}

function isPlainObject(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

function mergeSource(source) {
	if (!isPlainObject(source)) return {};
	const merged = {
		...(isPlainObject(source.setup) ? source.setup : {}),
		...(isPlainObject(source.policy) ? source.policy : {}),
		...(isPlainObject(source.business) ? source.business : {}),
		...(isPlainObject(source.assets) ? source.assets : {}),
		...(isPlainObject(source.liability) ? source.liability : {}),
		...(isPlainObject(source.coverage) ? source.coverage : {}),
		...(isPlainObject(source.drivers) ? source.drivers : {}),
		...(isPlainObject(source.incidents) ? source.incidents : {}),
		...(isPlainObject(source.medical) ? source.medical : {}),
		...(isPlainObject(source.personalAccident) ? source.personalAccident : {}),
		...(isPlainObject(source.travel) ? source.travel : {}),
		...(isPlainObject(source.lifeTerm) ? source.lifeTerm : {}),
		...source,
	};
	return merged;
}

function fallbackNumber(...values) {
	for (const value of values) {
		const numeric = asNumber(value);
		if (numeric != null) return numeric;
	}
	return null;
}

function fallbackText(...values) {
	for (const value of values) {
		const text = asText(value);
		if (text) return text;
	}
	return null;
}

export function buildQuoteDraftPayload({
	id,
	clientId,
	policyType,
	status = "draft",
	source = {},
	currentStep = null,
	savedAt = null,
} = {}) {
	const merged = mergeSource(source);
	const quoteData = isPlainObject(source.quoteData) ? source.quoteData : source;
	const carriers = merged.carriers ?? merged.setup?.carriers ?? merged.policy?.carriers ?? null;
	const drivers = merged.drivers ?? source.drivers ?? null;
	const vehicles = merged.vehicles ?? source.vehicles ?? merged.drivers?.vehicles ?? null;
	const incidents = merged.incidents ?? source.incidents ?? null;
	const coverage = merged.coverage ?? source.coverage ?? null;
	const dwellingCoverage = merged.dwellingCoverage ?? merged.coverage ?? source.dwellingCoverage ?? null;
	const buildings = merged.buildings ?? merged.assets?.buildings ?? null;
	const wcOccupations = merged.wcOccupations ?? merged.wc_occupations ?? null;
	const bondCoverage = merged.bondCoverage ?? merged.bond_coverage ?? null;
	const additionalCoverages = merged.additionalCoverages ?? merged.additional_coverages ?? null;
	const members = merged.members ?? null;

	const quoteRef = fallbackText(
		merged.quoteRef,
		merged.quote_ref,
		merged.refNum,
		merged.setup?.refNum,
		merged.policy?.quoteRef,
		merged.policy?.policyNumber,
		merged.policyNumber
	);

	return {
		id: asText(id || merged.id || null) || null,
		clientId: asText(clientId || merged.clientId || merged.client_id || null) || null,
		policyType: asText(policyType || merged.policyType || merged.policy_type || null) || null,
		quoteRef,
		status: asText(status || merged.status || null) || null,
		carriers: jsonText(carriers),
		internalNotes: fallbackText(merged.internalNotes, merged.notes),
		newRenew: fallbackText(merged.newRenew, merged.newOrRenewal, merged.policy?.newRenew),
		effectiveDate: fallbackText(
			merged.effectiveDate,
			merged.inceptionDate,
			merged.startDate,
			merged.policy?.effectiveDate,
			merged.business?.effectiveDate,
			merged.policy?.inceptionDate
		),
		expiryDate: fallbackText(
			merged.expiryDate,
			merged.policy?.expiryDate,
			merged.business?.expiryDate,
			merged.policy?.endDate
		),
		coverNoteNo: fallbackText(merged.coverNoteNo, merged.cover_note_no, merged.policy?.coverNoteNo),
		policyHandler: fallbackText(merged.policyHandler, merged.policy_handler),
		endorsementNo: fallbackText(merged.endorsementNo, merged.endorsement_no),
		referredBy: fallbackText(merged.referredBy, merged.referred_by),
		internalRefNo: fallbackText(merged.internalRefNo, merged.internal_ref_no),
		grossPremium: fallbackNumber(merged.grossPremium, merged.premium, merged.premiumAmount, merged.annualPremium),
		netPremium: fallbackNumber(merged.netPremium, merged.premiumAmount, merged.premium),
		ncdPercent: fallbackNumber(merged.ncdPercent),
		ncdAmount: fallbackNumber(merged.ncdAmount),
		commissionRate: fallbackNumber(merged.commissionRate),
		commissionAmt: fallbackNumber(merged.commissionAmt, merged.commissionAmount),
		taxAmount: fallbackNumber(merged.taxAmount),
		totalDue: fallbackNumber(merged.totalDue, merged.totalPremium, merged.total_premium),
		workshopType: fallbackText(merged.workshopType, merged.workshop_type, merged.coverage?.quoteWorkshop),
		geoLimit: fallbackText(merged.geoLimit, merged.geo_limit),
		occupiedAs: fallbackText(merged.occupiedAs, merged.occupied_as),
		interestInsured: fallbackText(merged.interestInsured, merged.interest_insured),
		territorialLimit: fallbackText(merged.territorialLimit, merged.territorial_limit),
		motorAdditionalNote: fallbackText(merged.motorAdditionalNote, merged.motor_additional_note),
		drivers: jsonText(drivers),
		vehicles: jsonText(vehicles),
		incidents: jsonText(incidents),
		coverage: jsonText(coverage),
		propertyType: fallbackText(merged.propertyType, merged.property_type),
		roofType: fallbackText(merged.roofType, merged.roof_type),
		floors: fallbackText(merged.floors),
		yearBuilt: fallbackText(merged.yearBuilt, merged.year_built),
		riskAddress: fallbackText(merged.riskAddress, merged.risk_address),
		dwellingCoverage: jsonText(dwellingCoverage),
		businessName: fallbackText(merged.businessName, merged.business_name),
		industryType: fallbackText(merged.industryType, merged.industry_type),
		annualRevenue: fallbackNumber(merged.annualRevenue, merged.annual_revenue),
		employeeCount: fallbackNumber(merged.employeeCount, merged.employee_count),
		buildings: jsonText(buildings),
		wcOccupations: jsonText(wcOccupations),
		bondCoverage: jsonText(bondCoverage),
		additionalCoverages: jsonText(additionalCoverages),
		planType: fallbackText(merged.planType, merged.plan_type),
		annualLimit: fallbackNumber(merged.annualLimit, merged.annual_limit),
		deathBenefit: fallbackNumber(merged.deathBenefit, merged.death_benefit),
		tripType: fallbackText(merged.tripType, merged.trip_type),
		destination: fallbackText(merged.destination),
		departureDate: fallbackText(merged.departureDate, merged.departure_date),
		returnDate: fallbackText(merged.returnDate, merged.return_date),
		policyTerm: fallbackText(merged.policyTerm, merged.policy_term),
		sumAssured: fallbackNumber(merged.sumAssured, merged.sum_assured),
		members: jsonText(members),
		quoteData,
		currentStep,
		savedAt,
	};
}

export function buildPolicyFromQuoteDraft({
	clientId,
	clientName,
	policyType,
	source = {},
	status = "Submitted",
} = {}) {
	const draft = buildQuoteDraftPayload({ clientId, clientName, policyType, status, source });
	const policyNumber = asText(source.policyNumber || source.policyNo) || null;
	const isCommercial = isCommercialPolicyType(draft.policyType);

	const resolvedCommercialName =
		asText(source.quoteData?.business?.businessName) ||
		asText(source.business?.businessName) ||
		asText(source.businessName) ||
		asText(source.companyName) ||
		clientName ||
		asText(source.clientName);

	const resolvedPersonalName =
		clientName ||
		asText(source.clientName) ||
		asText(source.quoteData?.policy?.insured_name) ||
		asText(source.fullName);

	return {
		clientId: draft.clientId,
		clientName:
			(isCommercial ? resolvedCommercialName : resolvedPersonalName) ||
			resolvedPersonalName ||
			resolvedCommercialName ||
			asText(source.clientName) ||
			asText(source.quoteData?.policy?.insured_name) ||
			asText(source.quoteData?.business?.businessName) ||
			asText(source.businessName) ||
			asText(source.fullName) ||
			null,
		policyNumber,
		policyNo: policyNumber,
		policyType: draft.policyType,
		carrier: fallbackText(source.carrier, source.insurer, source.businessName, source.planType),
		insurer: fallbackText(source.carrier, source.insurer, source.businessName, source.planType),
		effectiveDate: draft.effectiveDate,
		expiryDate: draft.expiryDate,
		premium: draft.grossPremium ?? draft.netPremium ?? null,
		premiumAmount: draft.grossPremium ?? draft.netPremium ?? null,
		annualPremium: draft.grossPremium ?? draft.netPremium ?? null,
		status,
		quoteData: draft.quoteData,
		quoteRef: draft.quoteRef,
		data: {
			quoteDraft: draft,
			quoteData: draft.quoteData,
			quoteRef: draft.quoteRef,
		},
	};
}