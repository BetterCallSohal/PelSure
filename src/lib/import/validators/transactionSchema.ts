import { z } from "zod";
import { parseSafeNumber, parseSafeText, parseSafeDate } from "../core/normalization";

const emptyToUndefined = (val: any) => (val === "" ? undefined : val);

export const ImportTransactionSchema = z.object({
  policyNumber: z.preprocess(parseSafeText, z.string().optional().nullable()),
  policySourceId: z.preprocess(parseSafeText, z.string().optional().nullable()),
  clientSourceId: z.preprocess(parseSafeText, z.string().optional().nullable()),
  clientName: z.preprocess(parseSafeText, z.string().optional().nullable()),
  type: z.preprocess((val) => (val ? String(val).trim() : "New Business"), z.string().default("New Business")),
  amount: z.preprocess(parseSafeNumber, z.number({ required_error: "Amount is required and must be a valid number", invalid_type_error: "Amount must be a valid number" })),
  date: z.preprocess((v) => parseSafeDate(v), z.string().optional().nullable()),
  effectiveDate: z.preprocess((v) => parseSafeDate(v), z.string().optional().nullable()),
  paymentMethod: z.preprocess(parseSafeText, z.string().optional().nullable()),
  carrier: z.preprocess(parseSafeText, z.string().optional().nullable()),
  insurer: z.preprocess(parseSafeText, z.string().optional().nullable()),
  description: z.preprocess(parseSafeText, z.string().optional().nullable()),
  reference: z.preprocess(parseSafeText, z.string().optional().nullable()),
  status: z.preprocess(parseSafeText, z.string().optional().nullable()),
  sourceRecordId: z.preprocess(parseSafeText, z.string().optional().nullable()),
  sourceSystem: z.preprocess(parseSafeText, z.string().optional().nullable()),
});

export type ImportTransactionData = z.infer<typeof ImportTransactionSchema>;
