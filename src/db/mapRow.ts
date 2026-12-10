/**
 * Canonical mapping utility for sqlite snake_case rows to application camelCase objects.
 * Replaces generic regex conversions with explicit shape mapping.
 */

export type EntityType = 
	| 'policy_driver' 
	| 'policy_vehicle' 
	| 'policy_building' 
	| 'policy_member' 
	| 'policy_incident'
	| 'policy_coverage'
	| 'policy_endorsement'
	| 'policy_installment'
	| 'gl_account'
	| 'journal_entry'
	| 'journal_item'
	| 'client' 
	| 'policy' 
	| 'claim' 
	| 'commission' 
	| 'followup' 
	| 'transaction' 
	| 'import_staging' 
	| 'quote_draft' 
	| 'setting'
	| 'lead'
	| 'commercial_risk_location'
	| 'commercial_property_item'
	| 'commercial_workforce_schedule'
	| 'commercial_marine_shipment'
	| 'commercial_engineering_project'
	| 'commercial_bonds_schedule'
	| 'commercial_benefit_plan'
	| 'commercial_coinsurance_share'
	| 'commercial_policy_clause';


const POLICY_DRIVERS_MAP = {
    id: "id", policy_id: "policyId", quote_id: "quoteId", full_name: "fullName", ic_number: "icNumber",
    license_number: "licenseNumber", dob: "dob", driving_experience: "drivingExperience", gender: "gender",
    occupation: "occupation", relationship: "relationship"
};
const POLICY_VEHICLES_MAP = {
    id: "id", policy_id: "policyId", quote_id: "quoteId", plate_no: "plateNo", make_model: "makeModel",
    year: "year", cc: "cc", seating_capacity: "seatingCapacity", engine_no: "engineNo", chassis_no: "chassisNo",
    sum_insured: "sumInsured"
};
const POLICY_BUILDINGS_MAP = {
    id: "id", policy_id: "policyId", quote_id: "quoteId", property_type: "propertyType", address: "address",
    construction_type: "constructionType", year_built: "yearBuilt", floors: "floors", sum_insured: "sumInsured"
};
const POLICY_MEMBERS_MAP = {
    id: "id", policy_id: "policyId", quote_id: "quoteId", name: "name", dob: "dob", relationship: "relationship",
    ic_number: "icNumber"
};
const POLICY_INCIDENTS_MAP = {
    id: "id", policy_id: "policyId", quote_id: "quoteId", date: "date", type: "type",
    description: "description", amount: "amount"
};
const POLICY_COVERAGES_MAP = {
    id: "id", policy_id: "policyId", quote_id: "quoteId", coverage_type: "coverageType",
    limit_amount: "limitAmount", deductible: "deductible"
};

const COMMERCIAL_RISK_LOCATIONS_MAP = {
	id: "id", quote_id: "quoteId", policy_id: "policyId", location_number: "locationNumber",
	location_name: "locationName", risk_address: "riskAddress", risk_city: "riskCity",
	risk_state: "riskState", risk_postal: "riskPostal", construction_class: "constructionClass",
	roof_type: "roofType", occupancy_type: "occupancyType", year_built: "yearBuilt",
	square_footage: "squareFootage", has_sprinkler: "hasSprinkler", has_fire_hydrant: "hasFireHydrant",
	has_alarm_system: "hasAlarmSystem", created_at: "createdAt"
};

const COMMERCIAL_PROPERTY_ITEMS_MAP = {
	id: "id", quote_id: "quoteId", policy_id: "policyId", location_id: "locationId",
	item_category: "itemCategory", item_description: "itemDescription", sum_insured: "sumInsured",
	rate_pct: "ratePct", premium: "premium", bi_indemnity_months: "biIndemnityMonths",
	deductible_amount: "deductibleAmount", created_at: "createdAt"
};

const COMMERCIAL_WORKFORCE_SCHEDULES_MAP = {
	id: "id", quote_id: "quoteId", policy_id: "policyId", occupation_tier: "occupationTier",
	job_description: "jobDescription", employee_headcount: "employeeHeadcount",
	annual_wageroll: "annualWageroll", rate_pct: "ratePct", calculated_premium: "calculatedPremium",
	statutory_act_code: "statutoryActCode", medical_expense_limit: "medicalExpenseLimit",
	created_at: "createdAt"
};

const COMMERCIAL_MARINE_SHIPMENTS_MAP = {
	id: "id", quote_id: "quoteId", policy_id: "policyId", shipment_type: "shipmentType",
	conveyance_mode: "conveyanceMode", voyage_from_port: "voyageFromPort",
	voyage_to_destination: "voyageToDestination", cargo_description: "cargoDescription",
	packaging_type: "packagingType", valuation_basis: "valuationBasis",
	limit_per_conveyance: "limitPerConveyance", estimated_annual_turnover: "estimatedAnnualTurnover",
	marine_rate_pct: "marineRatePct", clauses_code: "clausesCode", has_war_strikes: "hasWarStrikes",
	created_at: "createdAt"
};

const COMMERCIAL_ENGINEERING_PROJECTS_MAP = {
	id: "id", quote_id: "quoteId", policy_id: "policyId", contract_title: "contractTitle",
	principal_name: "principalName", main_contractor_name: "mainContractorName",
	sub_contractors: "subContractors", site_address: "siteAddress",
	contract_works_value: "contractWorksValue", plant_machinery_value: "plantMachineryValue",
	materials_supplied_by_principal: "materialsSuppliedByPrincipal",
	removal_of_debris_limit: "removalOfDebrisLimit",
	third_party_liability_limit: "thirdPartyLiabilityLimit",
	construction_commence_date: "constructionCommenceDate",
	construction_expiry_date: "constructionExpiryDate",
	maintenance_period_months: "maintenancePeriodMonths",
	testing_period_weeks: "testingPeriodWeeks", created_at: "createdAt"
};

const COMMERCIAL_BONDS_SCHEDULES_MAP = {
	id: "id", quote_id: "quoteId", policy_id: "policyId", bond_type: "bondType",
	beneficiary_name: "beneficiaryName", contract_reference_no: "contractReferenceNo",
	contract_sum: "contractSum", bond_percentage: "bondPercentage",
	guarantee_amount: "guaranteeAmount", guarantee_commence_date: "guaranteeCommenceDate",
	guarantee_expiry_date: "guaranteeExpiryDate", collateral_type: "collateralType",
	created_at: "createdAt"
};

const COMMERCIAL_BENEFIT_PLANS_MAP = {
	id: "id", quote_id: "quoteId", policy_id: "policyId", tier_name: "tierName",
	eligible_headcount: "eligibleHeadcount", room_and_board_daily_limit: "roomAndBoardDailyLimit",
	overall_annual_limit: "overallAnnualLimit", has_outpatient_clinical: "hasOutpatientClinical",
	outpatient_clinical_annual_limit: "outpatientClinicalAnnualLimit",
	has_dependent_cover: "hasDependentCover", term_life_sum_insured: "termLifeSumInsured",
	personal_accident_sum_insured: "personalAccidentSumInsured",
	deductible_per_disability: "deductiblePerDisability",
	annual_premium_per_member: "annualPremiumPerMember", created_at: "createdAt"
};

const COMMERCIAL_COINSURANCE_SHARES_MAP = {
	id: "id", quote_id: "quoteId", policy_id: "policyId", insurer_name: "insurerName",
	is_lead_insurer: "isLeadInsurer", participation_percentage: "participationPercentage",
	share_premium: "sharePremium", leader_commission_fee_pct: "leaderCommissionFeePct",
	created_at: "createdAt"
};

const COMMERCIAL_POLICY_CLAUSES_MAP = {
	id: "id", quote_id: "quoteId", policy_id: "policyId", clause_code: "clauseCode",
	clause_category: "clauseCategory", clause_title: "clauseTitle",
	sub_limit_amount: "subLimitAmount", deductible_amount: "deductibleAmount",
	is_mandatory: "isMandatory", is_selected: "isSelected", created_at: "createdAt"
};

const POLICY_ENDORSEMENTS_MAP = {
	id: "id",
	policy_id: "policyId",
	endorsement_no: "endorsementNo",
	endorsement_type: "endorsementType",
	effective_date: "effectiveDate",
	expiry_date: "expiryDate",
	pro_rata_days: "proRataDays",
	delta_sum_insured: "deltaSumInsured",
	additional_premium: "additionalPremium",
	return_premium: "returnPremium",
	commission_adjustment: "commissionAdjustment",
	tax_adjustment: "taxAdjustment",
	total_due: "totalDue",
	status: "status",
	reason: "reason",
	changes_summary: "changesSummary",
	notes: "notes",
	created_at: "createdAt",
	updated_at: "updatedAt",
};

const POLICY_INSTALLMENTS_MAP = {
	id: "id",
	policy_id: "policyId",
	client_id: "clientId",
	installment_no: "installmentNo",
	sequence: "sequence",
	due_date: "dueDate",
	amount: "amount",
	premium_portion: "premiumPortion",
	tax_portion: "taxPortion",
	commission_portion: "commissionPortion",
	status: "status",
	paid_date: "paidDate",
	transaction_id: "transactionId",
	notes: "notes",
	created_at: "createdAt",
	updated_at: "updatedAt",
};

const GL_ACCOUNTS_MAP = {
	code: "code",
	name: "name",
	account_type: "accountType",
	description: "description",
	balance: "balance",
	is_active: "isActive",
};

const JOURNAL_ENTRIES_MAP = {
	id: "id",
	entry_number: "entryNumber",
	entry_date: "entryDate",
	reference_type: "referenceType",
	reference_id: "referenceId",
	description: "description",
	total_debit: "totalDebit",
	total_credit: "totalCredit",
	is_balanced: "isBalanced",
	created_at: "createdAt",
};

const JOURNAL_ITEMS_MAP = {
	id: "id",
	journal_entry_id: "journalEntryId",
	account_code: "accountCode",
	account_name: "accountName",
	debit: "debit",
	credit: "credit",
	description: "description",
	seq: "seq",
};

const CLIENTS_MAP = {
	id: "id",
	agent_id: "agentId",
	agency_id: "agencyId",
	client_number: "clientNumber",
	name: "name",
	email: "email",
	phone: "phone",
	annual_turnover: "annualTurnover",
	num_employees: "numEmployees",
	designation: "designation",
	website: "website",
	alt_email: "alternateEmail",
	whatsapp: "whatsapp",
	alt_phone: "alternatePhone",
	preferred_contact: "preferredContact",
	address_line_2: "addressLine2",
	postal_code: "postalCode",
	country: "country",
	tags: "tags",
	preferred_insurer: "preferredInsurer",
	current_insurer: "currentInsurer",
	insurer: "insurer",
	internal_notes: "internalNotes",
	dob: "dob",
	address: "address",
	city: "city",
	state: "state",
	pan_number: "panNumber",
	aadhar_number: "aadharNumber",
	cpf_epf_no: "cpfEpfNo",
	nationality: "nationality",
	referred_by: "referredBy",
	sst_reg_no: "sstRegNo",
	client_type: "clientType",
	is_vip: "isVip",
	vip: "isVip",
	status: "status",
	data: "data",
	first_name: "firstName",
	last_name: "lastName",
	gender: "gender",
	marital_status: "maritalStatus",
	id_type: "idType",
	id_number: "idNumber",
	occupation: "occupation",
	income: "income",
	income_source: "incomeSource",
	business_name: "businessName",
	registered_name: "registeredName",
	business_type: "businessType",
	industry: "industry",
	registration_number: "registrationNumber",
	incorporation_date: "incorporationDate",
	tax_id: "taxId",
	contact_person: "contactPerson",
	country_code: "countryCode",
	notes: "notes",
	source_record_id: "sourceRecordId",
	source_system: "sourceSystem",
	import_session_id: "importSessionId",
	employees: "numEmployees",
	sst: "sstRegNo",
	created_at: "createdAt",
	updated_at: "updatedAt",
};

const POLICIES_MAP = {
	id: "id",
	agent_id: "agentId",
	agency_id: "agencyId",
	client_id: "clientId",
	policy_number: "policyNumber",
	policy_no: "policyNo",
	quote_ref: "quoteRef",
	carrier_policy_no: "carrierPolicyNo",
	carrier: "carrier",
	insurer: "insurer",
	insurer_name: "insurerName",
	policy_type: "policyType",
	plan_name: "planName",
	client_name: "clientName",
	client_phone: "clientPhone",
	client_email: "clientEmail",
	client_ic: "clientIc",
	client_type: "clientType",
	client_photo: "clientPhoto",
	premium: "premium",
	premium_amount: "premiumAmount",
	sum_insured: "sumInsured",
	effective_date: "effectiveDate",
	expiry_date: "expiryDate",
	start_date: "startDate",
	status: "status",
	ncd_percent: "ncdPercent",
	ncd_amount: "ncdAmount",
	gross_premium: "grossPremium",
	net_premium: "netPremium",
	commission_rate: "commissionRate",
	commission_amt: "commissionAmt",
	tax_amount: "taxAmount",
	total_due: "totalDue",
	workshop_type: "workshopType",
	geo_limit: "geoLimit",
	occupied_as: "occupiedAs",
	interest_insured: "interestInsured",
	territorial_limit: "territorialLimit",
	motor_additional_note: "motorAdditionalNote",
	drivers: "drivers",
	vehicles: "vehicles",
	incidents: "incidents",
	coverage: "coverage",
	wc_occupations: "wcOccupations",
	bond_coverage: "bondCoverage",
	additional_coverages: "additionalCoverages",
	plan_type: "planType",
	annual_limit: "annualLimit",
	death_benefit: "deathBenefit",
	trip_type: "tripType",
	destination: "destination",
	departure_date: "departureDate",
	return_date: "returnDate",
	policy_term: "policyTerm",
	sum_assured: "sumAssured",
	members: "members",
	travellers: "travellers",
	nominees: "nominees",
	property_type: "propertyType",
	roof_type: "roofType",
	floors: "floors",
	year_built: "yearBuilt",
	risk_address: "riskAddress",
	dwelling_coverage: "dwellingCoverage",
	building_sum_insured: "buildingSumInsured",
	contents_sum_insured: "contentsSumInsured",
	construction_class: "constructionClass",
	mortgagee_bank: "mortgageeBank",
	risk_city: "riskCity",
	risk_state: "riskState",
	risk_postal: "riskPostal",
	is_strata: "isStrata",
	business_name: "businessName",
	industry_type: "industryType",
	annual_revenue: "annualRevenue",
	employee_count: "employeeCount",
	buildings: "buildings",
	risk_location: "riskLocation",
	commercial_category: "commercialCategory",
	corporate_tax_id: "corporateTaxId",
	business_operations: "businessOperations",
	liability_limit_aoo: "liabilityLimitAoo",
	liability_limit_agg: "liabilityLimitAgg",
	coverage_trigger: "coverageTrigger",
	retroactive_date: "retroactiveDate",
	jurisdiction: "jurisdiction",
	total_property_si: "totalPropertySi",
	total_bi_si: "totalBiSi",
	bi_indemnity_months: "biIndemnityMonths",
	total_wageroll: "totalWageroll",
	is_coinsurance: "isCoinsurance",
	payment_plan: "paymentPlan",
	payment_frequency: "paymentFrequency",
	payment_terms: "paymentTerms",
	inception_amount: "inceptionAmount",
	data: "data",
	source_record_id: "sourceRecordId",
	source_system: "sourceSystem",
	import_session_id: "importSessionId",
	cover_note_no: "coverNoteNo",
	endorsement_no: "endorsementNo",
	policy_handler: "policyHandler",
	created_at: "createdAt",
	updated_at: "updatedAt",
};

const CLAIMS_MAP = {
	id: "id",
	agent_id: "agentId",
	agency_id: "agencyId",
	policy_id: "policyId",
	client_id: "clientId",
	claim_number: "claimNumber",
	claim_type: "claimType",
	claim_amount: "claimAmount",
	settled_amount: "settledAmount",
	status: "status",
	filed_date: "filedDate",
	settled_date: "settledDate",
	report_date: "reportDate",
	insurer: "insurer",
	loss_date: "lossDate",
	loss_location: "lossLocation",
	description: "description",
	remarks: "remarks",
	reserve_amount: "reserveAmount",
	recovery_amount: "recoveryAmount",
	loss_time: "lossTime",
	incident_type: "incidentType",
	building_loss: "buildingLoss",
	machinery_loss: "machineryLoss",
	stock_loss: "stockLoss",
	business_interruption_loss: "businessInterruptionLoss",
	adjuster_firm: "adjusterFirm",
	adjuster_phone: "adjusterPhone",
	adjuster_email: "adjusterEmail",
	survey_date: "surveyDate",
	excess_deductible: "excessDeductible",
	source_record_id: "sourceRecordId",
	source_system: "sourceSystem",
	import_session_id: "importSessionId",
	created_at: "createdAt",
	updated_at: "updatedAt",
};

const COMMISSIONS_MAP = {
	id: "id",
	agent_id: "agentId",
	agency_id: "agencyId",
	policy_id: "policyId",
	client_id: "clientId",
	amount: "amount",
	percentage: "percentage",
	status: "status",
	expected_date: "expectedDate",
	received_date: "receivedDate",
	statement_no: "statementNo",
	carrier_ref: "carrierRef",
	broker_fee: "brokerFee",
	tax_deduction: "taxDeduction",
	source_record_id: "sourceRecordId",
	source_system: "sourceSystem",
	import_session_id: "importSessionId",
	created_at: "createdAt",
	updated_at: "updatedAt",
};

const FOLLOWUPS_MAP = {
	id: "id",
	agent_id: "agentId",
	agency_id: "agencyId",
	client_id: "clientId",
	policy_id: "policyId",
	title: "title",
	notes: "notes",
	due_date: "dueDate",
	status: "status",
	priority: "priority",
	created_at: "createdAt",
	updated_at: "updatedAt",
};

const TRANSACTIONS_MAP = {
	id: "id",
	agent_id: "agentId",
	agency_id: "agencyId",
	policy_id: "policyId",
	client_id: "clientId",
	event: "event",
	tx_type: "txType",
	type: "type",
	carrier: "carrier",
	insurer: "insurer",
	policy_number: "policyNumber",
	policy_type: "policyType",
	client_name: "clientName",
	client_photo: "clientPhoto",
	premium: "premium",
	amount: "amount",
	effective_date: "effectiveDate",
	expiry_date: "expiryDate",
	date: "date",
	note: "note",
	description: "description",
	reference: "reference",
	status: "status",
	payment_method: "paymentMethod",
	source_record_id: "sourceRecordId",
	source_system: "sourceSystem",
	import_session_id: "importSessionId",
	created_at: "createdAt",
	updated_at: "updatedAt",
};

const IMPORT_STAGING_MAP = {
	id: "id",
	session_id: "sessionId",
	entity_type: "entityType",
	source_row_number: "sourceRowNumber",
	source_row_hash: "sourceRowHash",
	raw_source_data: "rawSourceData",
	mapped_data: "mappedData",
	status: "status",
	errors: "errors",
	warnings: "warnings",
	action_taken: "actionTaken",
	final_entity_id: "finalEntityId",
	created_at: "createdAt",
};

const QUOTE_DRAFTS_MAP = {
	id: "id",
	agent_id: "agentId",
	agency_id: "agencyId",
	client_id: "clientId",
	policy_type: "policyType",
	quote_ref: "quoteRef",
	bound_policy_id: "boundPolicyId",
	client_name: "clientName",
	client_phone: "clientPhone",
	client_email: "clientEmail",
	winning_carrier: "winningCarrier",
	current_step: "currentStep",
	current_step_key: "currentStepKey",
	plan_name: "planName",
	premium_amount: "premiumAmount",
	sum_insured: "sumInsured",
	insurance_type: "insuranceType",
	carriers: "carriers",
	internal_notes: "internalNotes",
	new_renew: "newRenew",
	effective_date: "effectiveDate",
	expiry_date: "expiryDate",
	cover_note_no: "coverNoteNo",
	policy_handler: "policyHandler",
	endorsement_no: "endorsementNo",
	referred_by: "referredBy",
	internal_ref_no: "internalRefNo",
	ncd_percent: "ncdPercent",
	ncd_amount: "ncdAmount",
	gross_premium: "grossPremium",
	net_premium: "netPremium",
	commission_rate: "commissionRate",
	commission_amt: "commissionAmt",
	tax_amount: "taxAmount",
	total_due: "totalDue",
	workshop_type: "workshopType",
	geo_limit: "geoLimit",
	occupied_as: "occupiedAs",
	interest_insured: "interestInsured",
	territorial_limit: "territorialLimit",
	motor_additional_note: "motorAdditionalNote",
	drivers: "drivers",
	vehicles: "vehicles",
	incidents: "incidents",
	coverage: "coverage",
	wc_occupations: "wcOccupations",
	bond_coverage: "bondCoverage",
	additional_coverages: "additionalCoverages",
	plan_type: "planType",
	annual_limit: "annualLimit",
	death_benefit: "deathBenefit",
	trip_type: "tripType",
	destination: "destination",
	departure_date: "departureDate",
	return_date: "returnDate",
	policy_term: "policyTerm",
	sum_assured: "sumAssured",
	members: "members",
	travellers: "travellers",
	nominees: "nominees",
	property_type: "propertyType",
	roof_type: "roofType",
	floors: "floors",
	year_built: "yearBuilt",
	risk_address: "riskAddress",
	dwelling_coverage: "dwellingCoverage",
	building_sum_insured: "buildingSumInsured",
	contents_sum_insured: "contentsSumInsured",
	construction_class: "constructionClass",
	mortgagee_bank: "mortgageeBank",
	risk_city: "riskCity",
	risk_state: "riskState",
	risk_postal: "riskPostal",
	is_strata: "isStrata",
	business_name: "businessName",
	industry_type: "industryType",
	annual_revenue: "annualRevenue",
	employee_count: "employeeCount",
	buildings: "buildings",
	risk_location: "riskLocation",
	commercial_category: "commercialCategory",
	corporate_tax_id: "corporateTaxId",
	business_operations: "businessOperations",
	liability_limit_aoo: "liabilityLimitAoo",
	liability_limit_agg: "liabilityLimitAgg",
	coverage_trigger: "coverageTrigger",
	retroactive_date: "retroactiveDate",
	jurisdiction: "jurisdiction",
	total_property_si: "totalPropertySi",
	total_bi_si: "totalBiSi",
	bi_indemnity_months: "biIndemnityMonths",
	total_wageroll: "totalWageroll",
	is_coinsurance: "isCoinsurance",
	status: "status",
	data: "data",
	created_at: "createdAt",
	updated_at: "updatedAt",
};

const SETTINGS_MAP = {
	id: "id",
	agency_id: "agencyId",
	agent_id: "agentId",
	key: "key",
	value: "value",
	created_at: "createdAt",
	updated_at: "updatedAt",
};

const LEADS_MAP = {
	id: "id",
	agent_id: "agentId",
	agency_id: "agencyId",
	lead_number: "leadNumber",
	name: "name",
	email: "email",
	phone: "phone",
	company_name: "companyName",
	line_of_business: "lineOfBusiness",
	risk_summary: "riskSummary",
	estimated_premium: "estimatedPremium",
	preferred_insurer: "preferredInsurer",
	raw_message: "rawMessage",
	source: "source",
	status: "status",
	priority: "priority",
	lost_reason: "lostReason",
	matched_client_id: "matchedClientId",
	converted_quote_id: "convertedQuoteId",
	converted_policy_id: "convertedPolicyId",
	follow_up_date: "followUpDate",
	tags: "tags",
	notes: "notes",
	data: "data",
	created_at: "createdAt",
	updated_at: "updatedAt",
};

const ENTITY_MAPS: Record<EntityType, Record<string, string>> = {
	policy_driver: POLICY_DRIVERS_MAP,
	policy_vehicle: POLICY_VEHICLES_MAP,
	policy_building: POLICY_BUILDINGS_MAP,
	policy_member: POLICY_MEMBERS_MAP,
	policy_incident: POLICY_INCIDENTS_MAP,
	policy_coverage: POLICY_COVERAGES_MAP,
	policy_endorsement: POLICY_ENDORSEMENTS_MAP,
	policy_installment: POLICY_INSTALLMENTS_MAP,
	gl_account: GL_ACCOUNTS_MAP,
	journal_entry: JOURNAL_ENTRIES_MAP,
	journal_item: JOURNAL_ITEMS_MAP,
	client: CLIENTS_MAP,
	policy: POLICIES_MAP,
	claim: CLAIMS_MAP,
	commission: COMMISSIONS_MAP,
	followup: FOLLOWUPS_MAP,
	transaction: TRANSACTIONS_MAP,
	import_staging: IMPORT_STAGING_MAP,
	quote_draft: QUOTE_DRAFTS_MAP,
	setting: SETTINGS_MAP,
	lead: LEADS_MAP,
	commercial_risk_location: COMMERCIAL_RISK_LOCATIONS_MAP,
	commercial_property_item: COMMERCIAL_PROPERTY_ITEMS_MAP,
	commercial_workforce_schedule: COMMERCIAL_WORKFORCE_SCHEDULES_MAP,
	commercial_marine_shipment: COMMERCIAL_MARINE_SHIPMENTS_MAP,
	commercial_engineering_project: COMMERCIAL_ENGINEERING_PROJECTS_MAP,
	commercial_bonds_schedule: COMMERCIAL_BONDS_SCHEDULES_MAP,
	commercial_benefit_plan: COMMERCIAL_BENEFIT_PLANS_MAP,
	commercial_coinsurance_share: COMMERCIAL_COINSURANCE_SHARES_MAP,
	commercial_policy_clause: COMMERCIAL_POLICY_CLAUSES_MAP,
};

export function mapCommissionRow(row: Record<string, any>) {
	return mapDbRow(row, 'commission');
}

export function mapFollowupRow(row: Record<string, any>) {
	return mapDbRow(row, 'followup');
}

export function mapDbRow(row: Record<string, any>, entity: EntityType, strict = false): Record<string, any> {
	if (!row || typeof row !== "object") return row;

	const dictionary = ENTITY_MAPS[entity];
	if (!dictionary) {
		console.warn(`[mapDbRow] Unknown entity type '${entity}', returning original row`);
		return row;
	}

	const mapped: Record<string, any> = {};

	// 1. Map explicitly defined columns
	for (const [dbKey, jsKey] of Object.entries(dictionary)) {
		if (row[dbKey] !== undefined) {
			mapped[jsKey] = row[dbKey];
		} else if (row[jsKey] !== undefined) {
			mapped[jsKey] = row[jsKey];
		} else if (strict) {
			console.warn(`[mapDbRow] Missing expected DB column '${dbKey}' for entity '${entity}'`);
			mapped[jsKey] = null;
		} else {
			mapped[jsKey] = null;
		}
	}

	// 2. Safely capture COUNT() or dynamically generated non-schema columns
	for (const rowKey in row) {
		if (!dictionary.hasOwnProperty(rowKey)) {
			// Do not log warning for standard aggregates or joins that are intentionally passed through
			if (strict && !rowKey.includes("count") && !rowKey.includes("total") && rowKey !== "_source") {
				console.warn(`[mapDbRow] Unmapped extra DB column '${rowKey}' for entity '${entity}'`);
			}
			
			// Retain the extra property (e.g., aggregate sums) without modifying its key.
			// This prevents breaking complex analytics queries that attach computed fields.
			mapped[rowKey] = row[rowKey];
		}
	}

	// 3. Normalize canonical aliases across entities
	if (entity === 'policy') {
		const insurerVal = mapped.insurerName || mapped.insurer || mapped.carrier;
		mapped.insurer = insurerVal;
		mapped.insurerName = insurerVal;
		mapped.carrier = insurerVal;
		mapped.policyNo = mapped.policyNo || mapped.policyNumber || mapped.policy_no || mapped.policy_number || "";
		mapped.policyNumber = mapped.policyNumber || mapped.policyNo || mapped.policy_number || mapped.policy_no || "";
		mapped.carrierPolicyNo = mapped.carrierPolicyNo || mapped.carrier_policy_no || "";
		mapped.premium = mapped.premium ?? mapped.premiumAmount ?? mapped.grossPremium ?? mapped.premium_amount ?? 0;
		mapped.premiumAmount = mapped.premiumAmount ?? mapped.premium ?? mapped.grossPremium ?? 0;
		mapped.expiryDate = mapped.expiryDate || mapped.expiry_date || mapped.endDate || mapped.end_date || "";
		mapped.effectiveDate = mapped.effectiveDate || mapped.effective_date || mapped.startDate || mapped.start_date || "";
		
		const rawSt = String(mapped.status || "").trim();
		const isPast = mapped.expiryDate && !isNaN(new Date(mapped.expiryDate).getTime()) && new Date(mapped.expiryDate).getTime() < Date.now();
		if ((!rawSt || rawSt.toLowerCase() === "active") && isPast) {
			mapped.status = "Lapsed";
		} else {
			mapped.status = mapped.status || "Active";
		}
	} else if (entity === 'client') {
		mapped.clientNumber = mapped.clientNumber || mapped.client_number;
		mapped.notes = mapped.notes || mapped.internalNotes || mapped.internal_notes || "";
		mapped.internalNotes = mapped.internalNotes || mapped.notes || mapped.internal_notes || "";
		mapped.idNumber = mapped.idNumber || mapped.id_number || mapped.panNumber || mapped.aadharNumber || mapped.sstRegNo || "";
		mapped.occupation = mapped.occupation || mapped.designation || "";
		mapped.clientType = mapped.clientType || mapped.client_type || (mapped.businessName ? "Commercial" : "Personal");
	} else if (entity === 'claim') {
		mapped.claimNumber = mapped.claimNumber || mapped.claimNo || mapped.claim_number;
	} else if (entity === 'commission') {
		mapped.policyId = mapped.policyId || mapped.policy_id || "";
		mapped.clientId = mapped.clientId || mapped.client_id || "";
		mapped.policyNumber = mapped.policyNumber || mapped.policy_number || "";
		mapped.carrierPolicyNo = mapped.carrierPolicyNo || mapped.carrier_policy_no || "";
		mapped.clientName = mapped.clientName || mapped.client_name || "";
		mapped.carrierName = mapped.carrierName || mapped.carrier_name || mapped.insurer_name || mapped.carrier || "";
		mapped.insurer = mapped.carrierName || mapped.carrier || "";
		mapped.grossPremium = mapped.grossPremium ?? mapped.gross_premium ?? mapped.premium ?? 0;
		mapped.policyType = mapped.policyType || mapped.policy_type || "";
		mapped.statementRef = mapped.carrierRef || mapped.carrier_ref || mapped.statementNo || mapped.statement_no || mapped.sourceRecordId || "";
	}

	return mapped;
}

// Deprecated fallback for incremental migration.
// Remove this once all usages are ported to mapDbRow.
export function mapRow(row: Record<string, any>): Record<string, any> {
	console.warn(`[mapRow] Using deprecated mapRow function. Please migrate to mapDbRow(row, entity).`);
	if (!row || typeof row !== "object") return row;

	const mapped: Record<string, any> = {};
	for (const key in row) {
		if (Object.prototype.hasOwnProperty.call(row, key)) {
			if (key.includes("_")) {
				const camelKey = key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
				mapped[camelKey] = row[key];
			}
			if (!(key in mapped)) {
				mapped[key] = row[key];
			}
		}
	}
	return mapped;
}
