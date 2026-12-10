import { LaneMappingProfile } from "./types";

export const policyProfile: LaneMappingProfile = {
  entityType: "Policy",
  uiConfig: {
    singular: "Policy",
    plural: "Policies",
    importTitle: "Import Policies"
  },
  fields: [
    {
      targetField: "policyNumber",
      label: "Policy Number",
      required: false,
      aliases: [
        "policy number", "policy no", "policy no.", "policy #", "policy#", "pol no", "policy ref", "policyno", "policy_no", "policy_number", "certificate no", "certificate number", "cert no", "cover note no", "cover note number", "cn no", "policy", "contract no", "contract number", "quote_no", "potentialname", "subject", "covernoteno",
        // Regional - Malaysia / Malay
        "no polisi", "no. polisi", "nombor polisi", "no sijil", "no nota perlindungan",
        // Regional - India
        "policy schedule no", "policy schedule number", "schedule no",
        // Regional - Singapore / UK / USA / UAE
        "gi policy no", "policy id", "policy identifier", "binder no", "binder number"
      ],
    },
    {
      targetField: "carrierPolicyNo",
      label: "Carrier Policy Number",
      required: false,
      aliases: [
        "carrier policy number", "carrier policy no", "carrier policy no.", "carrier policy #", "insurer policy no", "insurer policy number", "insurer policy #", "underwriter policy no", "underwriter policy number", "master policy no", "master policy number", "carrier contract no", "carrier ref", "carrier reference", "insurer ref", "insurer reference", "external policy no", "external policy number", "original policy no", "original policy number", "legacy policy number", "underwriter reference", "master policy schedule no",
        // Regional - Malaysia / Singapore
        "no polisi syarikat", "no polisi penanggung", "no polisi insurer",
        // Regional - India / Middle East
        "carrier schedule no", "master schedule number", "underwriter contract no", "insurer contract no",
        // Regional - UK / US
        "carrier policy id", "carrier binder no", "master contract number", "underwriting ref"
      ],
    },
    {
      targetField: "clientReference",
      label: "Client Reference",
      required: false,
      aliases: [
        "client reference", "client id", "customer id", "client code", "insured id", "customer code", "account id", "account code", "party id", "client source id", "client record id", "contact_id", "account_id", "no pelanggan", "kod pelanggan",
        "insured_code", "insured code", "kod insured", "client_no", "client number"
      ],
    },
    {
      targetField: "insuredName",
      label: "Insured Name",
      required: false,
      aliases: [
        "insured client name", "insured name", "client name", "policyholder", "policyholder name", "name of insured", "customer name", "assured name", "assured", "name", "client", "insured", "customer", "proposer", "proposer name", "account name", "accountname", "contact name", "contactname", "member name",
        "insured_name", "insured_name/billing entity", "policy holder name", "policy holder", "policyholder_name",
        // Regional - Malaysia / Malay
        "nama pemegang polisi", "nama diinsuranskan", "nama pelanggan", "nama pemohon"
      ],
    },
    {
      targetField: "insurer",
      label: "Insurer",
      required: false,
      aliases: [
        "underwriter / carrier", "underwriting carrier", "underwriter", "carrier", "insurer", "insurance company", "insurance carrier", "underwriting company", "carrier name", "insurer name", "company", "principal", "lead insurer", "ceding company", "takaful operator", "syndicate", "insurancecompany", "carrier_name",
        "principal_code", "principal code", "insurer_code", "insurer code",
        // Regional - Malaysia / Malay
        "syarikat insurans", "pengendali takaful", "penanggung insurans"
      ],
    },
    {
      targetField: "lineOfBusiness",
      label: "Line of Business",
      required: false,
      aliases: [
        "policy type", "line of business", "lob", "class", "product", "product name", "line", "coverage type", "risk type", "plan", "business class", "insurance class", "insurance type", "policy category", "coverage", "scheme", "insuranceclass_id", "type_2", "type_3", "type_4",
        "policy_type_name", "policy_type", "policy type name", "insurance_class",
        // Regional - Malaysia / Malay
        "jenis polisi", "kelas insurans", "pelan insurans", "jenis perlindungan"
      ],
    },
    {
      targetField: "effectiveDate",
      label: "Effective Date",
      required: false,
      aliases: [
        "inception date", "start date", "policy start", "effective from", "effective date", "date of inception", "commencement date", "policy inception", "risk start date", "period from", "cover start", "effectivedate", "start_date", "inception_date",
        "period_from", "policy effective date",
        // Regional - Malaysia / Malay
        "tarikh kuatkuasa", "tarikh mula", "tarikh polisi", "tarikh permulaan"
      ],
      sampleDetectors: { isDate: true }
    },
    {
      targetField: "expiryDate",
      label: "Expiry Date",
      required: false,
      aliases: [
        "expiry date", "end date", "renewal date", "expiration date", "expiry", "valid till", "date of expiry", "policy expiry", "risk end date", "period to", "cover end", "termination date", "expirydate", "end_date", "expiration_date",
        "period_to", "policy expiry date",
        // Regional - Malaysia / Malay
        "tarikh tamat", "tarikh luput", "tarikh pembaharuan"
      ],
      sampleDetectors: { isDate: true }
    },
    {
      targetField: "planName",
      label: "Plan / Product Name",
      required: false,
      aliases: [
        "insurance product name", "product name", "plan name", "scheme name", "coverage name", "policy product", "plan", "product", "product title", "package name", "package", "plan title",
        "insurance_product_name",
        // Regional - Malaysia / Singapore / India
        "nama pelan", "nama produk", "pelan produk"
      ]
    },
    {
      targetField: "premium",
      label: "Gross Premium",
      required: false,
      aliases: [
        "gross premium ($)", "gross written premium", "gwp", "written premium", "gross premium", "total premium", "premium", "annual premium", "base premium", "charged premium", "premium amount", "premium (myr)", "premium (sgd)", "premium (usd)", "premium (inr)", "premium (aed)", "subtotal", "premium_amount", "gross_premium",
        "premium_charge", "premium charge",
        // Regional - Malaysia / Malay
        "premium kasar", "jumlah premium", "bayaran premium"
      ],
      sampleDetectors: { isNumeric: true }
    },
    {
      targetField: "netPremium",
      label: "Net Premium",
      required: false,
      aliases: [
        "net premium", "premium amount w/o tax (usd)", "premium amount w/o tax", "net premium amount", "net written premium", "nwp", "net prem", "nett premium", "nett prem", "premium net",
        "premium_bill", "premium bill",
        // Regional - Malaysia / Singapore
        "premium bersih", "jumlah premium bersih"
      ],
      sampleDetectors: { isNumeric: true }
    },
    {
      targetField: "totalDue",
      label: "Total Due / Payable",
      required: false,
      aliases: [
        "total amt", "premium amount with tax (usd)", "premium amount with tax", "total amount", "total due", "total payable", "amount due", "gross amount payable", "invoice total", "bill total", "total",
        "amount", "gross amount",
        // Regional - Malaysia / Singapore
        "jumlah perlu dibayar", "jumlah bayaran", "jumlah besar"
      ],
      sampleDetectors: { isNumeric: true }
    },
    {
      targetField: "commissionRate",
      label: "Commission Rate %",
      required: false,
      aliases: [
        "commission rate %", "commission rate", "comm %", "commission %", "comm rate", "rate %", "brokerage %", "brokerage rate", "comm pct", "commission percentage", "broker fee %", "commission_rate", "commissionrate",
        "comm.(%)", "commission_received", "commission received",
        // Regional - Malaysia / Malay
        "kadar komisen %", "kadar komisen", "komisen %"
      ],
      sampleDetectors: { isNumeric: true }
    },
    {
      targetField: "commissionAmt",
      label: "Commission Amount",
      required: false,
      aliases: [
        "total commission", "comm. amt", "comm amt", "commission_amount", "commission amount", "comm_paid_amout", "broker commission", "comm received amt", "brokerage amount", "broker fee",
        // Regional - Malaysia / Malay
        "jumlah komisen", "jum komisen"
      ],
      sampleDetectors: { isNumeric: true }
    },
    {
      targetField: "tax",
      label: "Tax Amount",
      required: false,
      aliases: ["tax amount", "gst amt", "gst amount", "sst amt", "sst amount", "vat amt", "vat amount", "tax amt", "sst", "gst", "vat", "service tax", "tax", "levy", "cukai"],
      sampleDetectors: { isNumeric: true }
    },
    {
      targetField: "taxRate",
      label: "Tax Rate %",
      required: false,
      aliases: ["gst (%)", "gst_rate", "gst rate", "tax rate", "tax %", "vat %", "sst (%)", "kadar cukai"],
      sampleDetectors: { isNumeric: true }
    },
    {
      targetField: "stampFee",
      label: "Stamp Duty / Fee",
      required: false,
      aliases: ["stamp_fee", "stamp fee", "stamp duty", "duti setem"],
      sampleDetectors: { isNumeric: true }
    },
    {
      targetField: "sumInsured",
      label: "Sum Insured",
      required: false,
      aliases: [
        "sum insured ($)", "sum insured", "si", "total sum insured", "sum assured", "limit of liability", "limit of indemnity", "coverage limit", "insured value", "total sum assured", "tsi", "si amount", "coverage amount", "limit",
        "detail_amount",
        // Regional - Malaysia / Malay
        "jumlah diinsuranskan", "had liabiliti", "nilai perlindungan"
      ],
      sampleDetectors: { isNumeric: true }
    },
    {
      targetField: "policyHandler",
      label: "Policy Handler / Servicing Agent",
      required: false,
      aliases: [
        "assigned to", "policy handler", "handler", "servicing agent", "account executive", "broker", "producer", "agent", "assigned agent", "servicing broker", "agent code", "producer code",
        "agent_code", "user",
        // Regional - Malaysia / Malay
        "pegawai pengendali", "ejen pengendali"
      ]
    },
    {
      targetField: "currency",
      label: "Policy Currency",
      required: false,
      aliases: [
        "policy currency", "currency", "ccy", "curr", "mata wang", "currency code"
      ]
    },
    {
      targetField: "previousPolicyNo",
      label: "Previous Policy Number",
      required: false,
      aliases: [
        "previous policy no", "previous policy number", "previous policy", "prior policy no", "prior policy number", "prior policy", "renewal from", "renewed from", "old policy no",
        "previous_policy_no",
        // Regional - Malaysia / Malay
        "no polisi terdahulu", "no polisi lama"
      ]
    },
    {
      targetField: "endorsementNo",
      label: "Endorsement Number",
      required: false,
      aliases: ["endorsement_no", "endorsement no", "endorsement number", "endorsement #", "no endorsement"]
    },
    {
      targetField: "endorsementDate",
      label: "Endorsement Date",
      required: false,
      aliases: ["endorsement_date", "endorsement date", "tarikh endorsement"],
      sampleDetectors: { isDate: true }
    },
    {
      targetField: "coverNoteNo",
      label: "Cover Note Number",
      required: false,
      aliases: ["cover_note_no", "cover note no", "cover note number", "cn no", "no cover note", "no nota perlindungan"]
    },
    {
      targetField: "vehicleNumber",
      label: "Vehicle / Plate Number",
      required: false,
      aliases: ["vehicle_number", "vehicle number", "plate no", "plate number", "vehicle no", "car plate", "reg no", "registration no", "no pendaftaran kenderaan", "no plat"]
    },
    {
      targetField: "billingDate",
      label: "Billing / Invoicing Date",
      required: false,
      aliases: ["billing_date", "billing date", "cdn date", "billing date - add", "invoice date", "tarikh bil"],
      sampleDetectors: { isDate: true }
    },
    {
      targetField: "billingEntity",
      label: "Billing Entity",
      required: false,
      aliases: ["billing entity", "billing_entity", "insured_name/billing entity", "payer", "entity to bill"]
    },
    {
      targetField: "documentNumber",
      label: "Document / Debit Note Number",
      required: false,
      aliases: ["document_number", "document number", "doc_ref", "doc ref", "insurer tax invoice no", "tax invoice no", "debit note no", "dn no"]
    },
    {
      targetField: "policyIssueDate",
      label: "Policy Issue Date",
      required: false,
      aliases: ["policy issue date", "policy_date", "policy date", "submission_date", "issue date", "tarikh dikeluarkan"],
      sampleDetectors: { isDate: true }
    },
    {
      targetField: "remarks",
      label: "Remarks / Description",
      required: false,
      aliases: ["description", "policy insured description", "remarks", "detail_description", "detail description", "notes", "catatan", "keterangan"]
    },
    {
      targetField: "status",
      label: "Status",
      required: false,
      aliases: [
        "policy status", "status", "record status", "active status", "current status", "state", "status_desc",
        "posted",
        // Regional - Malaysia / Malay
        "status polisi", "keadaan"
      ]
    },
    {
      targetField: "sourceRecordId",
      label: "Source Record ID",
      required: false,
      aliases: ["sourcerecordid", "source record id", "source id", "legacy id", "system id"]
    },
    {
      targetField: "sourceSystem",
      label: "Source System",
      required: false,
      aliases: ["sourcesystem", "source system", "system", "legacy"]
    }
  ]
};
