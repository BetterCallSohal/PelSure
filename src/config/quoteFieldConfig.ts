/**
 * src/config/quoteFieldConfig.ts
 * Declarative Regional Architecture for PelSure Quoting Engines
 * Centralizes field visibility, requirements, and regional metadata.
 */

export type RegionCode = 'MY' | 'SG' | 'UAE' | 'US' | 'UK' | 'PH' | 'IN' | 'GLOBAL';

export interface RegionalFieldRule {
  name: string;
  label: string;
  section: 'setup' | 'policy' | 'vehicle' | 'drivers' | 'incidents' | 'coverage' | 'assets' | 'business';
  type: 'text' | 'number' | 'decimal' | 'currency' | 'date' | 'select' | 'toggle';
  visibleByRegion: Record<RegionCode, boolean> | 'all';
  requiredByRegion: Record<RegionCode, boolean> | 'none';
  optionsByRegion?: Partial<Record<RegionCode, string[]>>;
  placeholderByRegion?: Partial<Record<RegionCode, string>>;
}

/**
 * Declarative Field Rules for Motor / Auto Insurance Quotes
 */
export const MOTOR_FIELDS: RegionalFieldRule[] = [
  // ── Setup Section ─────────────────────────────────────────────────────────────
  {
    name: 'quoteRef',
    label: 'Quote Reference #',
    section: 'setup',
    type: 'text',
    visibleByRegion: 'all',
    requiredByRegion: 'none',
    placeholderByRegion: {
      IN: 'e.g. QUO-IN-2026-0001',
      MY: 'e.g. QUO-MY-2026-0001',
      SG: 'e.g. QUO-SG-2026-0001',
      UAE: 'e.g. QUO-UAE-2026-0001',
      US: 'e.g. QUO-US-2026-0001',
      UK: 'e.g. QUO-UK-2026-0001',
      PH: 'e.g. QUO-PH-2026-0001',
      GLOBAL: 'e.g. QUO-2026-0001',
    },
  },
  {
    name: 'policyType',
    label: 'Policy Type',
    section: 'setup',
    type: 'select',
    visibleByRegion: 'all',
    requiredByRegion: {
      MY: true,
      SG: true,
      UAE: true,
      US: true,
      UK: true,
      PH: true,
      IN: true,
      GLOBAL: true,
    },
    optionsByRegion: {
      MY: ['Comprehensive', 'Third Party Fire & Theft', 'Third Party Only', 'Motorcycle'],
      SG: ['Comprehensive', 'Third Party Fire & Theft', 'Third Party Only', 'Motorcycle'],
      UAE: ['Comprehensive (Gold)', 'Comprehensive (Silver)', 'Third Party Liability', 'Motorcycle'],
      US: ['Comprehensive + Collision', 'Liability Only', 'Full Coverage', 'Motorcycle'],
      UK: ['Comprehensive', 'Third Party, Fire and Theft', 'Third Party Only'],
      IN: ['Comprehensive Package', 'Bundled Policy (1+3 / 1+5)', 'Standalone Own Damage (OD)', 'Third Party Liability Only'],
      PH: ['Comprehensive', 'Third Party Liability (CTPL)', 'Own Damage & Theft'],
      GLOBAL: ['Comprehensive', 'Third Party Only', 'Motorcycle'],
    },
  },

  // ── Policy Dates & Details Section ──────────────────────────────────────────
  {
    name: 'effectiveDate',
    label: 'Effective Date',
    section: 'policy',
    type: 'date',
    visibleByRegion: 'all',
    requiredByRegion: {
      MY: true,
      SG: true,
      UAE: true,
      US: true,
      UK: true,
      PH: true,
      IN: true,
      GLOBAL: true,
    },
  },
  {
    name: 'expiryDate',
    label: 'Expiry Date',
    section: 'policy',
    type: 'date',
    visibleByRegion: 'all',
    requiredByRegion: {
      MY: true,
      SG: true,
      UAE: true,
      US: true,
      UK: true,
      PH: true,
      IN: true,
      GLOBAL: true,
    },
  },
  {
    name: 'priorInsurer',
    label: 'Prior Insurer',
    section: 'policy',
    type: 'text',
    visibleByRegion: 'all',
    requiredByRegion: 'none',
    placeholderByRegion: {
      IN: 'e.g. HDFC ERGO, ICICI Lombard',
      MY: 'e.g. Allianz, Etiqa, Zurich',
      SG: 'e.g. NTUC Income, Great Eastern',
      UAE: 'e.g. Sukoon, Orient Insurance',
      US: 'e.g. Progressive, GEICO, State Farm',
      UK: 'e.g. Aviva, Admiral, Direct Line',
      PH: 'e.g. Malayan, Pioneer Insurance',
      GLOBAL: 'e.g. Prior Insurer Name',
    },
  },
  {
    name: 'ncdPercent',
    label: 'No Claim Discount (NCD / NCB %)',
    section: 'policy',
    type: 'select',
    visibleByRegion: {
      MY: true,
      SG: true,
      UAE: true,
      US: false,
      UK: true,
      PH: true,
      IN: true,
      GLOBAL: true,
    },
    requiredByRegion: 'none',
    optionsByRegion: {
      MY: ['0%', '25%', '30%', '38.33%', '45%', '55%'],
      SG: ['0%', '10%', '20%', '30%', '40%', '50%'],
      IN: ['0%', '20%', '25%', '35%', '45%', '50%'],
      UK: ['0 Years', '1 Year', '2 Years', '3 Years', '4 Years', '5+ Years (Protected)'],
      PH: ['0%', '10%', '20%', '30%'],
      UAE: ['0%', '10%', '20%', '30%'],
      GLOBAL: ['0%', '10%', '20%', '30%', '40%', '50%'],
    },
  },

  // ── Vehicle Details Section ──────────────────────────────────────────────────
  {
    name: 'vehicleRegNo',
    label: 'Vehicle Registration Number',
    section: 'vehicle',
    type: 'text',
    visibleByRegion: 'all',
    requiredByRegion: {
      MY: true,
      SG: true,
      UAE: true,
      US: false,
      UK: true,
      PH: true,
      IN: true,
      GLOBAL: false,
    },
    placeholderByRegion: {
      IN: 'e.g. PB02-AB-1234',
      MY: 'e.g. WYY 8888',
      SG: 'e.g. SBA 1234 A',
      UAE: 'e.g. Dubai Plate A-12345',
      UK: 'e.g. AB12 CDE',
      PH: 'e.g. ABC 1234',
      US: 'License Plate (optional)',
      GLOBAL: 'Registration / Plate No',
    },
  },
  {
    name: 'rtoCode',
    label: 'RTO Location Code',
    section: 'vehicle',
    type: 'text',
    visibleByRegion: {
      IN: true,
      MY: false,
      SG: false,
      UAE: false,
      US: false,
      UK: false,
      PH: false,
      GLOBAL: false,
    },
    requiredByRegion: {
      IN: true,
      MY: false,
      SG: false,
      UAE: false,
      US: false,
      UK: false,
      PH: false,
      GLOBAL: false,
    },
    placeholderByRegion: {
      IN: 'e.g. PB02 for Amritsar',
    },
  },
  {
    name: 'vin',
    label: 'Vehicle Identification Number (VIN)',
    section: 'vehicle',
    type: 'text',
    visibleByRegion: {
      US: true,
      UK: true,
      UAE: true,
      MY: false,
      SG: false,
      PH: false,
      IN: false,
      GLOBAL: true,
    },
    requiredByRegion: {
      US: true,
      UK: true,
      UAE: false,
      MY: false,
      SG: false,
      PH: false,
      IN: false,
      GLOBAL: false,
    },
    placeholderByRegion: {
      US: '17-character VIN',
      UK: '17-character VIN',
      UAE: '17-character VIN',
      GLOBAL: '17-character VIN',
    },
  },
  {
    name: 'engineNo',
    label: 'Engine Number',
    section: 'vehicle',
    type: 'text',
    visibleByRegion: {
      MY: true,
      SG: true,
      PH: true,
      IN: true,
      GLOBAL: true,
      UAE: false,
      US: false,
      UK: false,
    },
    requiredByRegion: {
      MY: true,
      IN: true,
      SG: false,
      PH: false,
      UAE: false,
      US: false,
      UK: false,
      GLOBAL: false,
    },
    placeholderByRegion: {
      IN: 'Engine Serial Number',
      MY: 'e.g. 2NR-FE123456',
      SG: 'Engine Serial Number',
      PH: 'Engine Serial Number',
      GLOBAL: 'Engine Number',
    },
  },
  {
    name: 'chassisNo',
    label: 'Chassis Number',
    section: 'vehicle',
    type: 'text',
    visibleByRegion: {
      MY: true,
      SG: true,
      UAE: true,
      PH: true,
      IN: true,
      GLOBAL: true,
      US: false,
      UK: false,
    },
    requiredByRegion: {
      MY: false,
      SG: false,
      UAE: false,
      PH: false,
      IN: true,
      GLOBAL: false,
      US: false,
      UK: false,
    },
    placeholderByRegion: {
      IN: 'Full Chassis Number',
      MY: 'Chassis Serial Number',
      SG: 'Chassis Serial Number',
      UAE: 'Chassis Serial Number',
      PH: 'Chassis Serial Number',
      GLOBAL: 'Chassis Number',
    },
  },
  {
    name: 'coeExpiry',
    label: 'COE Expiry Date',
    section: 'vehicle',
    type: 'date',
    visibleByRegion: {
      SG: true,
      MY: false,
      UAE: false,
      US: false,
      UK: false,
      PH: false,
      IN: false,
      GLOBAL: false,
    },
    requiredByRegion: {
      SG: true,
      MY: false,
      UAE: false,
      US: false,
      UK: false,
      PH: false,
      IN: false,
      GLOBAL: false,
    },
  },
  {
    name: 'make',
    label: 'Vehicle Make',
    section: 'vehicle',
    type: 'text',
    visibleByRegion: 'all',
    requiredByRegion: {
      MY: true,
      SG: true,
      UAE: true,
      US: true,
      UK: true,
      PH: true,
      IN: true,
      GLOBAL: true,
    },
    placeholderByRegion: {
      IN: 'e.g. Maruti Suzuki, Hyundai, Tata',
      MY: 'e.g. Perodua, Proton, Toyota',
      SG: 'e.g. Toyota, Honda, Mercedes-Benz',
      UAE: 'e.g. Toyota, Nissan, Land Rover',
      US: 'e.g. Ford, Chevrolet, Tesla',
      UK: 'e.g. Vauxhall, BMW, Volkswagen',
      PH: 'e.g. Toyota, Mitsubishi, Isuzu',
      GLOBAL: 'e.g. Toyota',
    },
  },
  {
    name: 'model',
    label: 'Vehicle Model',
    section: 'vehicle',
    type: 'text',
    visibleByRegion: 'all',
    requiredByRegion: {
      MY: true,
      SG: true,
      UAE: true,
      US: true,
      UK: true,
      PH: true,
      IN: true,
      GLOBAL: true,
    },
    placeholderByRegion: {
      IN: 'e.g. Swift, Creta, Nexon',
      MY: 'e.g. Myvi, City, Hilux',
      SG: 'e.g. Corolla Altis, Vezel',
      UAE: 'e.g. Patrol, Land Cruiser',
      US: 'e.g. F-150, Model Y, Camry',
      UK: 'e.g. Golf, Qashqai, Corsa',
      PH: 'e.g. Vios, Fortuner',
      GLOBAL: 'Vehicle Model',
    },
  },
  {
    name: 'yearOfManufacture',
    label: 'Year of Manufacture',
    section: 'vehicle',
    type: 'number',
    visibleByRegion: 'all',
    requiredByRegion: {
      MY: true,
      SG: true,
      UAE: true,
      US: true,
      UK: true,
      PH: true,
      IN: true,
      GLOBAL: true,
    },
    placeholderByRegion: {
      GLOBAL: 'e.g. 2024',
    },
  },
  {
    name: 'sumInsured',
    label: 'Sum Insured / Insured Declared Value (IDV)',
    section: 'vehicle',
    type: 'currency',
    visibleByRegion: 'all',
    requiredByRegion: {
      MY: true,
      SG: true,
      UAE: true,
      US: true,
      UK: true,
      PH: true,
      IN: true,
      GLOBAL: true,
    },
    placeholderByRegion: {
      IN: 'Estimated IDV amount',
      GLOBAL: 'Agreed / Market value',
    },
  },

  // ── Drivers Section ──────────────────────────────────────────────────────────
  {
    name: 'nationalId',
    label: 'Primary Driver National ID',
    section: 'drivers',
    type: 'text',
    visibleByRegion: 'all',
    requiredByRegion: {
      MY: true,
      SG: true,
      UAE: true,
      US: false,
      UK: false,
      PH: true,
      IN: true,
      GLOBAL: false,
    },
    placeholderByRegion: {
      IN: 'PAN / Aadhar Number',
      MY: 'MyKad / NRIC (e.g. 901010-14-5555)',
      SG: 'NRIC / FIN (e.g. S1234567A)',
      UAE: 'Emirates ID (784-XXXX-XXXXXXX-X)',
      US: 'SSN (XXX-XX-XXXX)',
      UK: 'National Insurance / Driving Licence No',
      PH: 'PhilSys ID / TIN / Driver License',
      GLOBAL: 'National ID / Passport No',
    },
  },
  {
    name: 'driverDob',
    label: 'Date of Birth',
    section: 'drivers',
    type: 'date',
    visibleByRegion: 'all',
    requiredByRegion: {
      MY: true,
      SG: true,
      UAE: true,
      US: true,
      UK: true,
      PH: true,
      IN: true,
      GLOBAL: true,
    },
  },
  {
    name: 'drivingExperienceYears',
    label: 'Driving Experience (Years)',
    section: 'drivers',
    type: 'number',
    visibleByRegion: 'all',
    requiredByRegion: 'none',
    placeholderByRegion: {
      GLOBAL: 'e.g. 5',
    },
  },

  // ── Coverage & Endorsements Section ──────────────────────────────────────────
  {
    name: 'llop',
    label: 'Legal Liability to Passengers (LLOP)',
    section: 'coverage',
    type: 'toggle',
    visibleByRegion: {
      MY: true,
      SG: false,
      UAE: false,
      US: false,
      UK: false,
      PH: false,
      IN: false,
      GLOBAL: false,
    },
    requiredByRegion: 'none',
  },
  {
    name: 'windscreen',
    label: 'Windscreen Damage Cover',
    section: 'coverage',
    type: 'currency',
    visibleByRegion: {
      MY: true,
      SG: true,
      UAE: true,
      US: false,
      UK: true,
      PH: true,
      IN: true,
      GLOBAL: true,
    },
    requiredByRegion: 'none',
    placeholderByRegion: {
      GLOBAL: 'Cover amount',
    },
  },
  {
    name: 'specialPerils',
    label: 'Special Perils (Flood, Storm, Landslide)',
    section: 'coverage',
    type: 'toggle',
    visibleByRegion: 'all',
    requiredByRegion: 'none',
  },
];

/**
 * Declarative Field Rules for Commercial Lines Quotes
 */
export const COMMERCIAL_FIELDS: RegionalFieldRule[] = [
  // ── Setup & Business Identity Section ─────────────────────────────────────────
  {
    name: 'quoteRef',
    label: 'Commercial Quote Reference #',
    section: 'setup',
    type: 'text',
    visibleByRegion: 'all',
    requiredByRegion: 'none',
    placeholderByRegion: {
      IN: 'e.g. COM-IN-2026-001',
      MY: 'e.g. COM-MY-2026-001',
      SG: 'e.g. COM-SG-2026-001',
      UAE: 'e.g. COM-UAE-2026-001',
      US: 'e.g. COM-US-2026-001',
      UK: 'e.g. COM-UK-2026-001',
      PH: 'e.g. COM-PH-2026-001',
      GLOBAL: 'e.g. COM-2026-001',
    },
  },
  {
    name: 'businessRegistration',
    label: 'Business Registration / Corporate ID',
    section: 'business',
    type: 'text',
    visibleByRegion: 'all',
    requiredByRegion: {
      MY: true,
      SG: true,
      UAE: true,
      US: true,
      UK: true,
      PH: true,
      IN: true,
      GLOBAL: false,
    },
    placeholderByRegion: {
      IN: 'CIN / Corporate PAN / LLPIN',
      MY: 'SSM Registration No (e.g. 202401012345)',
      SG: 'ACRA Registration / UEN',
      UAE: 'Trade License No / CR No',
      US: 'State Entity ID / Secretary of State Filing',
      UK: 'Companies House Reg No',
      PH: 'SEC / DTI Registration No',
      GLOBAL: 'Business Registration Number',
    },
  },
  {
    name: 'taxId',
    label: 'Tax Registration Identifier',
    section: 'business',
    type: 'text',
    visibleByRegion: 'all',
    requiredByRegion: {
      IN: true,
      MY: false,
      SG: false,
      UAE: false,
      US: true,
      UK: false,
      PH: false,
      GLOBAL: false,
    },
    placeholderByRegion: {
      IN: 'GSTIN (15-digit GST Number)',
      MY: 'SST Registration No',
      SG: 'GST Reg No / UEN',
      US: 'EIN / FEIN (XX-XXXXXXX)',
      UAE: 'Tax Registration Number (TRN)',
      UK: 'VAT Registration Number',
      PH: 'BIR Tax Identification Number (TIN)',
      GLOBAL: 'Tax Identification Number',
    },
  },
  {
    name: 'industryType',
    label: 'Industry Classification / Business Activity',
    section: 'business',
    type: 'select',
    visibleByRegion: 'all',
    requiredByRegion: {
      MY: true,
      SG: true,
      UAE: true,
      US: true,
      UK: true,
      PH: true,
      IN: true,
      GLOBAL: true,
    },
    optionsByRegion: {
      IN: ['Manufacturing', 'IT & Software Services', 'Trading / Wholesale', 'Retail & E-commerce', 'Construction & Infrastructure', 'Hospitality & F&B', 'Healthcare & Pharma', 'Logistics & Warehousing', 'Financial Services', 'Others'],
      MY: ['Manufacturing', 'Trading', 'Construction', 'F&B / Restaurant', 'Retail', 'IT / Technology', 'Logistics & Transport', 'Professional Services', 'Healthcare', 'Others'],
      SG: ['Information Technology', 'Financial & Professional Services', 'Wholesale & Retail Trade', 'Manufacturing & Precision', 'F&B & Hospitality', 'Construction & Real Estate', 'Logistics & Supply Chain', 'Others'],
      UAE: ['General Trading', 'Construction & Contracting', 'Information Technology', 'Hospitality & Tourism', 'Logistics & Free Zone Cargo', 'Real Estate & Property Management', 'Healthcare', 'Others'],
      US: ['Retail Trade', 'Construction & Contractors', 'Manufacturing', 'Professional & Tech Services', 'Healthcare & Social Assistance', 'Accommodation & Food Services', 'Transportation & Warehousing', 'Others'],
      UK: ['Professional Services', 'Construction', 'Retail & Wholesale', 'Information & Communication', 'Manufacturing', 'Hospitality & Food', 'Transport & Storage', 'Others'],
      PH: ['Wholesale & Retail Trade', 'Manufacturing', 'Construction', 'IT & Business Process Outsourcing (BPO)', 'Accommodation & Food', 'Transportation', 'Others'],
      GLOBAL: ['Retail', 'Manufacturing', 'Construction', 'Services / IT', 'Logistics', 'Hospitality', 'Others'],
    },
  },
  {
    name: 'annualRevenue',
    label: 'Annual Turnover / Gross Revenue',
    section: 'business',
    type: 'currency',
    visibleByRegion: 'all',
    requiredByRegion: 'none',
    placeholderByRegion: {
      GLOBAL: 'Annual turnover',
    },
  },
  {
    name: 'employeeCount',
    label: 'Number of Employees',
    section: 'business',
    type: 'number',
    visibleByRegion: 'all',
    requiredByRegion: 'none',
    placeholderByRegion: {
      GLOBAL: 'e.g. 25',
    },
  },

  // ── Property & Asset Schedule Section ────────────────────────────────────────
  {
    name: 'constructionType',
    label: 'Building Construction Class',
    section: 'assets',
    type: 'select',
    visibleByRegion: 'all',
    requiredByRegion: 'none',
    optionsByRegion: {
      IN: ['Class 1 (Reinforced Concrete / Brick)', 'Class 2 (Steel Framed with Infill)', 'Class 3 (Kutcha / Mixed Material)'],
      MY: ['Class 1A (Concrete/Brick with Tile/Metal Roof)', 'Class 1B (Non-combustible Frame)', 'Class 2 (Timber / Mixed)'],
      SG: ['Reinforced Concrete (1st Class)', 'Steel Framed Fire-Resistant', 'Masonry & Concrete', 'Mixed'],
      UAE: ['Reinforced Concrete (Class A)', 'Steel Structure Fire-Rated', 'Pre-cast Concrete', 'Sandwich Panel'],
      US: ['Frame (Class 1)', 'Joisted Masonry (Class 2)', 'Non-Combustible (Class 3)', 'Masonry Non-Combustible (Class 4)', 'Modified Fire Resistive (Class 5)', 'Fire Resistive (Class 6)'],
      UK: ['Standard Brick / Stone with Slate/Tile Roof', 'Concrete Frame', 'Steel Portal Frame', 'Timber Frame', 'Non-Standard Construction'],
      PH: ['Class A (Reinforced Concrete)', 'Class B (Semi-Concrete)', 'Class C (Timber / Light Materials)'],
      GLOBAL: ['Masonry / Concrete', 'Steel Frame', 'Timber / Wood Frame', 'Mixed Construction'],
    },
  },
  {
    name: 'roofType',
    label: 'Roof Construction Type',
    section: 'assets',
    type: 'select',
    visibleByRegion: 'all',
    requiredByRegion: 'none',
    optionsByRegion: {
      US: ['Asphalt Shingle', 'Metal', 'Built-Up / Flat (EPDM/TPO)', 'Tile (Clay/Concrete)', 'Slate', 'Wood Shake'],
      IN: ['Concrete Slab (RCC)', 'Metal / Industrial Corrugated Sheet', 'Clay Tile / Mangalore Tile', 'Asbestos Sheet'],
      MY: ['Reinforced Concrete Flat Roof', 'Metal Cladding / Zinc Decking', 'Concrete / Clay Tiles', 'Asbestos / Composite'],
      SG: ['Reinforced Concrete Flat Roof', 'Metal Roofing with Insulation', 'Clay / Cement Tile'],
      UAE: ['Concrete Slab / Waterproofed', 'Insulated Sandwich Panel Metal', 'Tile Roof'],
      UK: ['Slate', 'Clay / Concrete Tile', 'Felt Flat Roof', 'Metal Profile Sheet', 'Thatch'],
      PH: ['Galvanized Iron (GI Sheet)', 'Reinforced Concrete Slab', 'Tile Roof'],
      GLOBAL: ['Concrete Slab', 'Metal Sheet', 'Tile / Slate', 'Asphalt / Membrane', 'Others'],
    },
  },
  {
    name: 'sprinkler',
    label: 'Automatic Fire Sprinkler System Installed',
    section: 'assets',
    type: 'toggle',
    visibleByRegion: 'all',
    requiredByRegion: 'none',
  },
  {
    name: 'buildingValue',
    label: 'Building Reinstatement Sum Insured',
    section: 'assets',
    type: 'currency',
    visibleByRegion: 'all',
    requiredByRegion: 'none',
  },
  {
    name: 'contentsValue',
    label: 'Plant, Machinery & Stock Sum Insured',
    section: 'assets',
    type: 'currency',
    visibleByRegion: 'all',
    requiredByRegion: 'none',
  },
];

// ─── Utility Selectors & Resolvers ───────────────────────────────────────────

/**
 * Checks whether a given field is visible for the target region.
 */
export function isFieldVisible(field: RegionalFieldRule, region: RegionCode): boolean {
  if (field.visibleByRegion === 'all') return true;
  return field.visibleByRegion[region] ?? false;
}

/**
 * Checks whether a given field is required for the target region.
 */
export function isFieldRequired(field: RegionalFieldRule, region: RegionCode): boolean {
  if (field.requiredByRegion === 'none') return false;
  return field.requiredByRegion[region] ?? false;
}

/**
 * Resolves the placeholder string for a field in the target region.
 */
export function getFieldPlaceholder(field: RegionalFieldRule, region: RegionCode): string {
  if (field.placeholderByRegion) {
    if (field.placeholderByRegion[region]) {
      return field.placeholderByRegion[region]!;
    }
    if (field.placeholderByRegion.GLOBAL) {
      return field.placeholderByRegion.GLOBAL!;
    }
  }
  return `Enter ${field.label.toLowerCase()}...`;
}

/**
 * Resolves available dropdown options for a field in the target region.
 */
export function getFieldOptions(field: RegionalFieldRule, region: RegionCode): string[] {
  if (field.optionsByRegion) {
    if (field.optionsByRegion[region]) {
      return field.optionsByRegion[region]!;
    }
    if (field.optionsByRegion.GLOBAL) {
      return field.optionsByRegion.GLOBAL!;
    }
  }
  return [];
}
