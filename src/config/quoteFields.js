export function getQuoteFieldConfig(currencySymbol = "₹", regionCode = "IN") {
  const isIndia = regionCode === "IN";
  const isUS = regionCode === "US";
  const isUK = regionCode === "UK";

  return {
    "Medical / Health": [
      {
        name: "plan_type",
        label: "Plan Type",
        type: "select",
        options: [
          "Comprehensive Individual",
          "Family Floater",
          "Senior Citizen Care",
          "Critical Illness Shield",
          "Top-Up / Super Top-Up",
          "Group Health",
        ],
      },
      {
        name: "rating_location",
        label: isIndia ? "Pincode / City Tier (Zone Rating)" : isUS ? "ZIP Code & County" : isUK ? "Postal Code / Hospital Band" : "Area / Postal Code",
        type: "text",
        placeholder: isIndia ? "e.g. 110001 (Zone 1)" : isUS ? "e.g. 90210" : "e.g. SW1A 1AA",
      },
      {
        name: "sum_insured",
        label: `Annual Limit / Sum Insured (${currencySymbol})`,
        type: "number",
        prefix: currencySymbol,
        placeholder: isIndia ? "1000000" : isUS ? "250000" : "100000",
      },
      {
        name: "deductible",
        label: `Voluntary Deductible / Excess (${currencySymbol})`,
        type: "number",
        prefix: currencySymbol,
        placeholder: "0",
      },
      {
        name: "room_board",
        label: "Room Rent Category",
        type: "select",
        options: [
          "No Capping (Single Private AC Room)",
          "1% of Sum Insured",
          "Shared / Twin Sharing Room",
          "Suite Room Allowed",
        ],
      },
      {
        name: "ped_waiting_period",
        label: "Pre-existing Disease (PED) Waiting Period",
        type: "select",
        options: [
          "Standard (36 Months)",
          "Reduced (24 Months)",
          "Reduced (12 Months)",
          "Day-1 PED Coverage",
        ],
      },
      {
        name: "restoration_benefit",
        label: "Auto-Restoration of Sum Insured",
        type: "toggle",
        layout: "row",
      },
      {
        name: "critical_illness",
        label: "Critical Illness Rider (36 Conditions)",
        type: "toggle",
        layout: "row",
      },
      {
        name: "daily_hospital_cash",
        label: "Daily Hospital Cash Benefit",
        type: "toggle",
        layout: "row",
      },
      {
        name: "maternity",
        label: "Maternity & Newborn Cover",
        type: "toggle",
        layout: "row",
      },
      {
        name: "opd_dental",
        label: "OPD & Dental / Optical Rider",
        type: "toggle",
        layout: "row",
      },
      {
        name: "ayush_cover",
        label: "AYUSH / Alternative Medicine Cover",
        type: "toggle",
        layout: "row",
      },
    ],
    "Personal Accident": [
      {
        name: "sum_insured",
        label: `Accidental Death Sum Insured (${currencySymbol})`,
        type: "number",
        prefix: currencySymbol,
        placeholder: isIndia ? "2500000" : "250000",
      },
      {
        name: "occupation_class",
        label: "Occupation Risk Class",
        type: "select",
        options: [
          "Class 1 - Professional / Office / Desk (Low Risk)",
          "Class 2 - Supervisory / Travel / Field Work (Moderate Risk)",
          "Class 3 - Manual Labor / Industrial / Driver (High Risk)",
          "Class 4 - Hazardous / Construction / Aviation (Extreme Risk)",
        ],
      },
      {
        name: "tpd_benefit",
        label: `Permanent Total Disability (100-150% CSI) (${currencySymbol})`,
        type: "number",
        prefix: currencySymbol,
      },
      {
        name: "medical_expenses",
        label: `Accidental Medical Reimbursement (${currencySymbol})`,
        type: "number",
        prefix: currencySymbol,
      },
      {
        name: "weekly_indemnity",
        label: `Temporary Total Disability (Weekly Cash) (${currencySymbol})`,
        type: "number",
        prefix: currencySymbol,
      },
      {
        name: "child_education",
        label: "Child Education Support Benefit (Up to 2 Children)",
        type: "toggle",
        layout: "row",
      },
      {
        name: "broken_bones",
        label: "Broken Bones & Fracture Schedule",
        type: "toggle",
        layout: "row",
      },
      {
        name: "funeral_repatriation",
        label: "Repatriation of Mortal Remains & Funeral Expense",
        type: "toggle",
        layout: "row",
      },
      {
        name: "worldwide_cover",
        label: "24x7 Worldwide Protection",
        type: "toggle",
        layout: "row",
      },
    ],
    Travel: [
      {
        name: "trip_type",
        label: "Trip Type",
        type: "select",
        options: [
          "Single Trip (Standard)",
          "Annual Multi-Trip (Frequent Flyer)",
          "Student Overseas Travel",
          "Senior Citizen Travel",
        ],
      },
      {
        name: "destination",
        label: "Geographical Destination Zone",
        type: "select",
        options: [
          "Asia & ASEAN",
          "Schengen / Europe (€30,000 Consular Compliant)",
          "Worldwide (Excluding USA / Canada)",
          "Worldwide (Including USA / Canada)",
          "Domestic Travel",
        ],
      },
      { name: "departure_date", label: "Departure Date", type: "date" },
      { name: "return_date", label: "Return Date", type: "date" },
      { name: "num_travellers", label: "No. of Travellers", type: "number", placeholder: "1" },
      {
        name: "medical_limit",
        label: `Emergency Medical Evacuation & Hospitalization (${currencySymbol})`,
        type: "number",
        prefix: currencySymbol,
        placeholder: "250000",
      },
      {
        name: "deductible",
        label: `Medical Excess / Deductible (${currencySymbol})`,
        type: "number",
        prefix: currencySymbol,
        placeholder: "50",
      },
      {
        name: "baggage_limit",
        label: `Baggage & Passport Loss Cover (${currencySymbol})`,
        type: "number",
        prefix: currencySymbol,
      },
      {
        name: "trip_cancellation",
        label: `Trip Cancellation & Curtailment (${currencySymbol})`,
        type: "number",
        prefix: currencySymbol,
      },
      {
        name: "flight_delay",
        label: "Flight Delay & Missed Connection Compensation",
        type: "toggle",
        layout: "row",
      },
      {
        name: "adventure_sports",
        label: "Adventure & Winter Sports Rider",
        type: "toggle",
        layout: "row",
      },
    ],
    "Life / Term": [
      {
        name: "plan_type",
        label: "Plan Category",
        type: "select",
        options: [
          "Pure Term Life (Protection Only)",
          "Term with Return of Premium (TROP)",
          "Whole Life Cover (to Age 99/100)",
          "Guaranteed Savings / Endowment",
          "Unit-Linked Investment Plan (ULIP)",
        ],
      },
      {
        name: "sum_assured",
        label: `Sum Assured / Life Cover (${currencySymbol})`,
        type: "number",
        prefix: currencySymbol,
        placeholder: isIndia ? "10000000" : "1000000",
      },
      {
        name: "policy_term",
        label: "Policy Term (Years)",
        type: "select",
        options: [
          "10 Years",
          "15 Years",
          "20 Years",
          "25 Years",
          "30 Years",
          "35 Years",
          "40 Years",
          "Cover till Age 75",
          "Cover till Age 85",
          "Whole Life (Age 100)",
        ],
      },
      {
        name: "premium_paying_term",
        label: "Premium Payment Term",
        type: "select",
        options: [
          "Regular Pay (Throughout Policy Term)",
          "Limited Pay: 5 Years",
          "Limited Pay: 10 Years",
          "Limited Pay: 12 Years",
          "Pay till Age 60",
          "Single Pay",
        ],
      },
      {
        name: "premium_mode",
        label: "Premium Payment Frequency",
        type: "select",
        options: ["Annual", "Semi-Annual", "Quarterly", "Monthly (Auto-Debit ECS)"],
      },
      {
        name: "smoker",
        label: "Tobacco / Smoker Status (Past 36 Months)",
        type: "toggle",
        layout: "row",
      },
      {
        name: "critical_illness",
        label: "Comprehensive Critical Illness Rider (64 Conditions)",
        type: "toggle",
        layout: "row",
      },
      {
        name: "accidental_rider",
        label: "Accidental Death & Disability Benefit (ADDB)",
        type: "toggle",
        layout: "row",
      },
      {
        name: "waiver_premium",
        label: "Waiver of Premium on Disability / Illness",
        type: "toggle",
        layout: "row",
      },
      {
        name: "terminal_illness",
        label: "Terminal Illness Accelerated 100% Payout",
        type: "toggle",
        layout: "row",
      },
    ],
  };
}

export const quoteFieldConfig = getQuoteFieldConfig("₹", "IN");
export default quoteFieldConfig;
