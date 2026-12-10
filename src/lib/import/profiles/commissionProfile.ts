import { LaneMappingProfile } from "./types";

export const commissionProfile: LaneMappingProfile = {
  entityType: "Commission",
  uiConfig: {
    singular: "Commission",
    plural: "Commissions",
    importTitle: "Import Commissions"
  },
  fields: [
    {
      targetField: "policyNumber",
      label: "Policy Number",
      required: true,
      aliases: [
        "policy no", "policy number", "policy ref", "policy", "certificate no", 
        "cover note no", "policy #", "policy_no", "pol no", "contract no", 
        "schedule no", "binder no", "policy id", "policy_number", "cert no",
        // Regional - Malaysia / Malay
        "no polisi", "no. polisi", "nombor polisi", "no sijil", "no nota perlindungan",
        // Regional - India
        "policy schedule no"
      ]
    },
    {
      targetField: "carrierName",
      label: "Carrier / Underwriter",
      required: false,
      aliases: [
        "carrier name", "carrier", "underwriter", "insurer", "insurance company", "principal", "company",
        "principal_code", "principal code",
        // Regional - Malaysia / Malay
        "syarikat insurans", "pengendali takaful", "penanggung insurans",
        // Regional - India
        "insurer name", "insurance co"
      ]
    },
    {
      targetField: "clientName",
      label: "Client / Insured Name",
      required: false,
      aliases: [
        "policy holder", "policyholder", "client name", "insured name", "customer name", "client", "insured", "policyholder name",
        "insured_name/billing entity", "insured_name", "policy holder name",
        // Regional - Malaysia / Malay
        "nama pelanggan", "nama pemegang polisi", "nama diinsuranskan",
        // Regional - India
        "party name", "proposer name"
      ]
    },
    {
      targetField: "grossPremium",
      label: "Gross Written Premium",
      required: false,
      aliases: [
        "gross premium", "gross written premium", "gwp", "premium", "total premium", "written premium",
        "premium_charge", "premium_bill", "premium amount",
        // Regional - Malaysia / Malay
        "premium kasar", "jumlah premium", "bayaran premium"
      ],
      sampleDetectors: { isNumeric: true }
    },
    {
      targetField: "percentage",
      label: "Commission Rate (%)",
      required: false,
      aliases: [
        "comm.(%)", "comm (%)", "commission % paid", "commission %", "commission rate %", "rate", "brokerage %", "comm rate", "commission rate", "percentage", 
        "commission_received", "commission received", "comm %", "comm % paid", "brokerage rate", "comm rate %", "comm pct", 
        "brokerage pct", "broker fee %", "share %", "comm_rate", "commission_rate",
        "rate %", "commission percentage", "commission percent",
        // Regional - Malaysia / Malay
        "kadar komisen %", "kadar komisen", "komisen %", "kadar brokeraj",
        // Regional - India
        "brokerage rate %", "brokerage pct"
      ],
      sampleDetectors: { isNumeric: true }
    },
    {
      targetField: "amount",
      label: "Commission Amount",
      required: false,
      aliases: [
        "commission amount paid", "comm amount paid", "commission amount ($)", "commission", "brokerage", "commission amount", "agency commission", "comm amount", 
        "comm. amt", "comm amt", "broker commission", "total commission", "comm", "net commission", "gross commission", 
        "detail_amount", "detail amount", "brokerage amount", "broker fee", "earnings", "comm_amount", 
        "commission_amount", "comm_paid_amout", "paid commission", "commission paid", "commission paid amount", "brokerage earned", "remittance amount",
        "brokerage due", "comm earned", "comm sum",
        // Regional - Malaysia / Malay
        "jumlah komisen", "nilai komisen", "brokeraj", "bayaran komisen",
        // Regional - India
        "brokerage amount (inr)", "commission received (inr)", "brokerage earned"
      ],
      sampleDetectors: { isNumeric: true }
    },
    {
      targetField: "receivedDate",
      label: "Statement / Received Date",
      required: false,
      aliases: [
        "statement date", "statement_date", "stmt date", "statement dt",
        "remittance date", "remittance_date", "remit date", "paid date",
        "settled date", "received date", "payment date", "paiddate", 
        "received_date", "cleared date", "credited date", "processed date",
        "trans date", "transaction date", "paid_date", "clearing date",
        "comm_paid_date",
        // Regional - Malaysia / Malay
        "tarikh terima", "tarikh penyata", "tarikh bayaran", "tarikh baucar",
        // Regional - India
        "credit date", "voucher date", "statement dt"
      ],
      sampleDetectors: { isDate: true }
    },
    {
      targetField: "expectedDate",
      label: "Expected / Due Date",
      required: false,
      aliases: [
        "due date", "commission due", "expected date", "duedate", "expected_date", 
        "billing date", "cdn date", "invoice date", "period date", "due_date",
        "commission due date", "bill date", "period from", "forecast date",
        "billing_date",
        // Regional - Malaysia / Malay
        "tarikh dijangka", "tarikh matang", "tarikh kena bayar"
      ],
      sampleDetectors: { isDate: true }
    },
    {
      targetField: "status",
      label: "Status",
      required: false,
      aliases: [
        "commission status", "commission payment status", "status", "payment status", "status_desc", 
        "settlement status", "clearing status", "reconciliation status", "comm status",
        // Regional - Malaysia / Malay
        "status komisen", "status bayaran"
      ]
    },
    {
      targetField: "sourceRecordId",
      label: "Carrier Reference / Statement Ref",
      required: false,
      aliases: [
        "carrier statement ref", "carrier statement reference", "carrier ref", "statement ref", "statement no", "statement number", 
        "remittance ref", "batch no", "sourcerecordid", "source record id", "source id", 
        "legacy id", "system id", "comm id", "commission id", "ref no", "reference no", 
        "carrier reference", "carrier statement", "voucher no", "trans id",
        "document_number", "doc_ref",
        // Regional - Malaysia / Malay
        "no penyata", "rujukan penyata", "no baucar",
        // Regional - India
        "credit note no", "statement reference no"
      ]
    },
    {
      targetField: "sourceSystem",
      label: "Source System",
      required: false,
      aliases: ["sourcesystem", "source system", "system", "legacy", "carrier statement", "sumber"]
    }
  ]
};
