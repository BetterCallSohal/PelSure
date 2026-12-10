import { LaneMappingProfile } from "./types";

export const claimProfile: LaneMappingProfile = {
  entityType: "Claim",
  uiConfig: {
    singular: "Claim",
    plural: "Claims",
    importTitle: "Import Claims"
  },
  fields: [
    {
      targetField: "claimNumber",
      label: "Claim Number",
      required: false,
      aliases: [
        "claim docket#", "claim docket", "claim docket no", "claim no", "claim number", "claim #", "loss ref", "loss number", "loss no", 
        "claim ref", "claim reference", "claim id", "incident no", "file no", "claim_no", "claim_number", "clm no", "claim ref no",
        "docket no", "docket number", "case no", "case number", "claim reg no", "claim registration no",
        "claim tracking no", "claim reference no", "claim case number", "claim docket number",
        // Regional - Malaysia / Malay / Singapore
        "no tuntutan", "no. tuntutan", "nombor tuntutan", "ref tuntutan", "rujukan tuntutan",
        // Regional - India (IRDAI)
        "claim intimation no", "claim intimation number", "intimation number", "intimation no", "claim registration number",
        // Regional - UK / Europe
        "notification ref", "loss reference"
      ]
    },
    {
      targetField: "policyNumber",
      label: "Policy Number",
      required: false,
      aliases: [
        "policy no", "policy number", "policy #", "policy ref", "certificate no", "cert no", "pol no", "policy_number", "policyno",
        "cover note no", "policy_no", "policy", "schedule no", "binder no", "contract no", "policy schedule no",
        // Regional - Malaysia / Malay
        "no polisi", "no. polisi", "nombor polisi", "no sijil", "no nota perlindungan"
      ]
    },
    {
      targetField: "claimant",
      label: "Claimant / Insured",
      required: false,
      aliases: [
        "client name", "client", "client_name", "insured name", "claimant", "claimant name", "customer", "name", "driver name", 
        "injured party", "beneficiary", "claimant / insured", "policyholder", "assured", "patient name", "payee", "account name",
        "name of claimant", "insured / claimant name", "insured client name", "third party claimant",
        // Regional - Malaysia / Malay
        "nama penuntut", "penuntut", "nama pemegang polisi", "nama diinsuranskan", "nama pelanggan"
      ]
    },
    {
      targetField: "claimType",
      label: "Claim Type / Peril",
      required: false,
      aliases: [
        "claim type", "type of claim", "cause of loss", "loss type", "peril", 
        "incident type", "nature of claim", "damage type", "claim_type", "loss description",
        "loss nature", "nature of loss", "loss category", "claim peril", "type of loss",
        // Regional - Malaysia / Malay
        "jenis tuntutan", "sebab kerugian", "punca kerugian", "jenis kemalangan", "kategori tuntutan"
      ]
    },
    {
      targetField: "lossDate",
      label: "Date of Loss / Incident",
      required: false,
      aliases: [
        "incident / loss date", "loss date", "date of loss", "accident date", "incident date", "occurrence date", 
        "event date", "dol", "loss_date", "date of accident", "date of occurrence", "loss dt", "incident dt",
        // Regional - Malaysia / Malay
        "tarikh kejadian", "tarikh kemalangan", "tarikh kerugian", "tarikh berlaku", "tarikh insiden",
        // Regional - India (IRDAI)
        "date of loss / accident", "date of loss/accident", "loss/accident date"
      ],
      sampleDetectors: { isDate: true }
    },
    {
      targetField: "reportDate",
      label: "First Notice / Report Date",
      required: false,
      aliases: [
        "report date", "intimation date", "notification date", "notified date", 
        "date reported", "report_date", "date of intimation", "fnol date", "fnol", 
        "first notice date", "first notice of loss", "date of notice", "notice date", "first advice date",
        // Regional - India (IRDAI)
        "claim intimation date", "claim intimation dt", "intimated on", "intimation dt",
        // Regional - Malaysia / Malay
        "tarikh lapor", "tarikh laporan", "tarikh pemberitahuan", "tarikh notis", "tarikh maklum"
      ],
      sampleDetectors: { isDate: true }
    },
    {
      targetField: "filedDate",
      label: "Filing / Registration Date",
      required: false,
      aliases: [
        "filed date", "date filed", "filing date", "registration date", "date registered", 
        "lodgement date", "date lodged", "claim registered date", "submission date", "date submitted",
        "claim filing date", "claim registration date", "claim reg date", "claim lodgement date",
        "formal registration", "claim formal filing date", "date of filing",
        // Regional - India (IRDAI)
        "claim registration dt", "date of registration", "lodged date", "lodged dt",
        // Regional - Malaysia / Malay
        "tarikh daftar", "tarikh difailkan", "tarikh tuntutan", "tarikh pendaftaran", "tarikh serah"
      ],
      sampleDetectors: { isDate: true }
    },
    {
      targetField: "settledDate",
      label: "Settlement / Discharge Date",
      required: false,
      aliases: [
        "settled date", "date settled", "settlement date", "discharge date", "date of settlement",
        "date paid", "payment date", "paid date", "closure date", "date closed", "payout date",
        "claim settled date", "claim discharge date", "voucher date", "payment voucher date",
        "finalised date", "date finalised",
        // Regional - Malaysia / Malay
        "tarikh penyelesaian", "tarikh selesai", "tarikh bayaran", "tarikh tutup", "tarikh baucar"
      ],
      sampleDetectors: { isDate: true }
    },
    {
      targetField: "claimAmount",
      label: "Claim Amount",
      required: false,
      aliases: [
        "claim amount ($)", "claim amount", "amount claimed", "claimed amount", "total claim", "loss value", "incurred",
        "gross loss", "estimated loss", "claim value", "loss valuation",
        // Regional - Malaysia / Malay
        "jumlah dituntut", "nilai tuntutan", "jumlah kerugian", "nilai kerugian",
        // Regional - India
        "claimed amount (inr)", "gross claim amount"
      ],
      sampleDetectors: { isNumeric: true }
    },
    {
      targetField: "reserve",
      label: "Reserve",
      required: false,
      aliases: [
        "reserve amount ($)", "reserve", "case reserve", "outstanding", "estimated loss", "reserve amount", 
        "estimate", "initial reserve", "incurred amount", "outstanding reserve", "provision", "loss reserve",
        // Regional - Malaysia / Malay
        "jumlah rizab", "rizab tuntutan", "rizab",
        // Regional - India
        "reserve amount (inr)", "provision amount"
      ],
      sampleDetectors: { isNumeric: true }
    },
    {
      targetField: "recovery",
      label: "Recovery / Salvage",
      required: false,
      aliases: [
        "recovery amount", "recovery", "recovered amount", "salvage", "salvage amount", "subrogation", "subrogation amount",
        "third party recovery", "excess recovered", "deductible", "excess",
        // Regional - Malaysia / Malay
        "jumlah pampasan", "salvaj", "pampasan pihak ketiga", "subrogasi",
        // Regional - India
        "salvage value", "recovery / salvage"
      ],
      sampleDetectors: { isNumeric: true }
    },
    {
      targetField: "paid",
      label: "Paid Amount",
      required: false,
      aliases: [
        "paid amount ($)", "paid", "paid amount", "settled amount", "claim paid", "amount paid", 
        "settlement amount", "disbursed amount", "payout", "settlement payout", "indemnity paid",
        "net paid", "discharged amount", "payout amount",
        // Regional - Malaysia / Malay
        "jumlah dibayar", "jumlah selesai", "bayaran tuntutan", "pembayaran tuntutan",
        // Regional - India
        "settled / paid amount", "claim payout (inr)", "net claim paid"
      ],
      sampleDetectors: { isNumeric: true }
    },
    {
      targetField: "status",
      label: "Status",
      required: false,
      aliases: [
        "claim status", "loss status", "status", "claim state", "claim stage", "disposition", "claim disposition",
        // Regional - Malaysia / Malay
        "status tuntutan", "keadaan"
      ]
    },
    {
      targetField: "remarks",
      label: "Remarks / Notes",
      required: false,
      aliases: [
        "remarks", "description", "incident description", "notes", "loss details", "details", "comments", "summary", "adjuster notes",
        // Regional - Malaysia / Malay
        "keterangan", "butiran kerugian", "catatan", "nota"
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

