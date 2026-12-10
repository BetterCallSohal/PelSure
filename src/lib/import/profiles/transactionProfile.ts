import { LaneMappingProfile } from "./types";

export const transactionProfile: LaneMappingProfile = {
  entityType: "Transaction",
  uiConfig: {
    singular: "Transaction",
    plural: "Transactions",
    importTitle: "Import Transactions"
  },
  fields: [
    {
      targetField: "sourceRecordId",
      label: "Transaction ID / Source ID",
      required: false,
      aliases: [
        "transaction id", "txn id", "txn no", "transaction no", "sourcerecordid", "source record id", "source id", "legacy id", "system id",
        // Regional - Malaysia / Malay
        "no transaksi", "no. transaksi", "nombor transaksi", "id transaksi", "rujukan transaksi",
        // Regional - India
        "transaction ref", "txn reference", "transaction reference no", "entry no"
      ]
    },
    {
      targetField: "policyNumber",
      label: "Policy Number",
      required: false,
      aliases: [
        "policy no", "policy number", "policy ref", "policy", "certificate no", "cover note no", "policy #", "policy_no", "invoice policy", "policy id", "policy source id", "policynumber", "policy_number", "cert no", "schedule no",
        // Regional - Malaysia / Malay
        "no polisi", "no. polisi", "nombor polisi", "no sijil", "no nota perlindungan",
        // Regional - India
        "policy schedule no"
      ]
    },
    {
      targetField: "clientSourceId",
      label: "Client ID / Reference",
      required: false,
      aliases: [
        "client id", "client ref", "client reference", "client source id", "customer id", "account id",
        // Regional - Malaysia / Malay
        "no pelanggan", "kod pelanggan", "id pelanggan", "rujukan pelanggan",
        // Regional - India
        "client code", "party code", "customer code"
      ]
    },
    {
      targetField: "clientName",
      label: "Client Name",
      required: false,
      aliases: [
        "client name", "client", "insured name", "customer name", "account name", "insured", "customer", "client_name", "policyholder name",
        // Regional - Malaysia / Malay
        "nama pelanggan", "nama pemegang polisi", "nama syarikat", "nama diinsuranskan", "nama pembayar",
        // Regional - India
        "party name", "account holder", "proposer name"
      ]
    },
    {
      targetField: "type",
      label: "Transaction Type",
      required: false,
      aliases: [
        "transaction type", "txn type", "movement", "entry type", "type", "invoice type", "ledger type", "debit/credit", "nature", "movement type",
        // Regional - Malaysia / Malay
        "jenis transaksi", "jenis pergerakan", "jenis baucar", "debit/kredit",
        // Regional - India
        "voucher type", "dr/cr", "nature of txn"
      ]
    },
    {
      targetField: "amount",
      label: "Amount",
      required: true,
      aliases: [
        "amount ($)", "amount", "transaction amount", "debit/credit amount", "txn amount", "gross amount", "value", "net amount", "total amount", "entry amount", "total due", "premium paid", "debit", "credit", "withdrawal", "deposit", "cr", "dr", "inflow", "outflow",
        // Regional - Malaysia / Malay
        "jumlah", "jumlah transaksi", "nilai", "bayaran", "jumlah bayaran",
        // Regional - India / Middle East / UK
        "amount (inr)", "amount (aed)", "amount (gbp)", "amount (myr)", "txn amt", "net amt"
      ],
      sampleDetectors: { isNumeric: true }
    },
    {
      targetField: "date",
      label: "Effective / Payment Date",
      required: true,
      aliases: [
        "date", "effective date", "effective_date", "txn date", "posting date", "transaction date", "invoice date", "entry date", "accounting date", "value date", "payment date", "statement date", "val date", "tran date", "trans date", "value_date", "deposit date",
        // Regional - Malaysia / Malay
        "tarikh", "tarikh transaksi", "tarikh bayaran", "tarikh baucar", "tarikh masukan", "tarikh penyata",
        // Regional - India
        "cheque date", "chq date", "posting dt", "txn dt", "value dt"
      ],
      sampleDetectors: { isDate: true }
    },
    {
      targetField: "paymentMethod",
      label: "Payment Method / Mode",
      required: false,
      aliases: [
        "payment method", "payment mode", "mode of payment", "pay method", "method", "channel", "payment channel", "payment type", "collection mode",
        // Regional - Malaysia / Malay
        "kaedah bayaran", "cara bayaran", "mod bayaran", "saluran bayaran",
        // Regional - India
        "instrument type", "instrument mode", "mode of settlement"
      ]
    },
    {
      targetField: "carrier",
      label: "Insurer / Carrier",
      required: false,
      aliases: [
        "carrier", "insurer", "insurance company", "underwriter", "company", "carrier name", "insurer name", "principal",
        // Regional - Malaysia / Malay
        "syarikat insurans", "pengendali takaful", "penanggung insurans"
      ]
    },
    {
      targetField: "reference",
      label: "Reference / Voucher No",
      required: false,
      aliases: [
        "bank reference", "bank ref", "bank reference no", "bank reference no.", "bank reference number", "bank ref no", "bank ref no.", "voucher / txn ref", "voucher ref", "reference", "ref", "invoice no", "receipt no", "entry ref", "txn ref", "document no", "voucher no", "cheque no", "payment ref", "ref no", "chq no", "check no", "utr", "utr no", "rrn", "stan", "receipt number", "instrument no",
        // Regional - Malaysia / Malay
        "no rujukan", "no. rujukan", "nombor rujukan", "no baucar", "no resit", "no cek", "no slip bank",
        // Regional - India
        "utr number", "dr advice no", "chq number", "dd no"
      ]
    },
    {
      targetField: "status",
      label: "Status / Settlement",
      required: false,
      aliases: [
        "status", "payment status", "settlement status", "state", "status bayaran", "status transaksi", "settlement"
      ]
    },
    {
      targetField: "description",
      label: "Description / Notes",
      required: false,
      aliases: [
        "description", "notes", "note", "remarks", "memo", "details", "narrative", "particulars",
        // Regional - Malaysia / Malay
        "keterangan", "catatan", "butiran", "perihal",
        // Regional - India
        "narration", "transaction particulars"
      ]
    },
    {
      targetField: "sourceSystem",
      label: "Source System",
      required: false,
      aliases: ["sourcesystem", "source system", "system", "legacy", "core system", "sumber"]
    }
  ]
};
