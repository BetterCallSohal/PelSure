import { z } from "zod";
import { parseSafeNumber, parseSafeText, parseSafeDate } from "../core/normalization";

const emptyToUndefined = (val: any) => (val === "" ? undefined : val);

export const ImportCommissionSchema = z.object({
  policyNumber: z.preprocess(parseSafeText, z.string().optional().nullable()),
  policySourceId: z.preprocess(parseSafeText, z.string().optional().nullable()),
  clientSourceId: z.preprocess(parseSafeText, z.string().optional().nullable()),
  clientName: z.preprocess(parseSafeText, z.string().optional().nullable()),
  carrierName: z.preprocess(parseSafeText, z.string().optional().nullable()),
  grossPremium: z.preprocess(parseSafeNumber, z.number().optional().nullable()),
  amount: z.preprocess(parseSafeNumber, z.number().optional().nullable()),
  percentage: z.preprocess(parseSafeNumber, z.number().optional().nullable()),
  expectedDate: z.preprocess((v) => parseSafeDate(v), z.string().optional().nullable()),
  receivedDate: z.preprocess((v) => parseSafeDate(v), z.string().optional().nullable()),
  status: z.preprocess((val) => {
    if (!val) return "Pending";
    const s = String(val).trim().toLowerCase();
    if (s === "paid") return "Paid";
    if (s === "reconciled") return "Reconciled";
    if (s === "remitted") return "Remitted";
    if (s.includes("discrepancy") || s.includes("dispute") || s.includes("variance")) return "Pending Discrepancy";
    if (s === "received" || s.includes("settl") || s.includes("cleared") || s.includes("collected")) return "Received";
    return "Pending";
  }, z.enum(["Pending", "Received", "Paid", "Reconciled", "Remitted", "Pending Discrepancy"]).default("Pending")),
  sourceRecordId: z.preprocess(parseSafeText, z.string().optional().nullable()),
  sourceSystem: z.preprocess(parseSafeText, z.string().optional().nullable()),
});

export type ImportCommissionData = z.infer<typeof ImportCommissionSchema>;
