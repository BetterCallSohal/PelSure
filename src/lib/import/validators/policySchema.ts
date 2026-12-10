import { z } from "zod";
import { parseSafeNumber, parseSafeText, parseSafeDate } from "../core/normalization";

const emptyToUndefined = (val: any) => (val === "" ? undefined : val);

export const ImportPolicySchema = z.object({
  policyNumber: z.preprocess((v) => parseSafeText(v) || "", z.string().optional().default("")),
  carrierPolicyNo: z.preprocess(parseSafeText, z.string().optional().nullable()),
  clientSourceId: z.preprocess(parseSafeText, z.string().optional().nullable()),
  clientReference: z.preprocess(parseSafeText, z.string().optional().nullable()),
  insuredName: z.preprocess(parseSafeText, z.string().optional().nullable()),
  insurer: z.preprocess(parseSafeText, z.string().optional().nullable()),
  lineOfBusiness: z.preprocess(parseSafeText, z.string().optional().nullable()),
  insurerName: z.preprocess(parseSafeText, z.string().optional().nullable()),
  policyType: z.preprocess(parseSafeText, z.string().optional().nullable()),
  planName: z.preprocess(parseSafeText, z.string().optional().nullable()),
  premium: z.preprocess(parseSafeNumber, z.number().optional().nullable()),
  tax: z.preprocess(parseSafeNumber, z.number().optional().nullable()),
  premiumAmount: z.preprocess(parseSafeNumber, z.number().optional().nullable()),
  grossPremium: z.preprocess(parseSafeNumber, z.number().optional().nullable()),
  netPremium: z.preprocess(parseSafeNumber, z.number().optional().nullable()),
  sumInsured: z.preprocess(parseSafeNumber, z.number().optional().nullable()),
   effectiveDate: z.preprocess((v) => parseSafeDate(v), z.string().optional().nullable()),
   startDate: z.preprocess((v) => parseSafeDate(v), z.string().optional().nullable()),
   expiryDate: z.preprocess((v) => parseSafeDate(v), z.string().optional().nullable()),
   endDate: z.preprocess((v) => parseSafeDate(v), z.string().optional().nullable()),
   commissionRate: z.preprocess(parseSafeNumber, z.number().optional().nullable()),
   commissionAmount: z.preprocess(parseSafeNumber, z.number().optional().nullable()),
   commissionAmt: z.preprocess(parseSafeNumber, z.number().optional().nullable()),
   taxRate: z.preprocess(parseSafeNumber, z.number().optional().nullable()),
   stampFee: z.preprocess(parseSafeNumber, z.number().optional().nullable()),
   endorsementNo: z.preprocess(parseSafeText, z.string().optional().nullable()),
   endorsementDate: z.preprocess((v) => parseSafeDate(v), z.string().optional().nullable()),
   coverNoteNo: z.preprocess(parseSafeText, z.string().optional().nullable()),
   vehicleNumber: z.preprocess(parseSafeText, z.string().optional().nullable()),
   billingDate: z.preprocess((v) => parseSafeDate(v), z.string().optional().nullable()),
   billingEntity: z.preprocess(parseSafeText, z.string().optional().nullable()),
   documentNumber: z.preprocess(parseSafeText, z.string().optional().nullable()),
   policyIssueDate: z.preprocess((v) => parseSafeDate(v), z.string().optional().nullable()),
  remarks: z.preprocess(parseSafeText, z.string().optional().nullable()),
  totalDue: z.preprocess(parseSafeNumber, z.number().optional().nullable()),
  policyHandler: z.preprocess(parseSafeText, z.string().optional().nullable()),
  currency: z.preprocess(parseSafeText, z.string().optional().nullable()),
  previousPolicyNo: z.preprocess(parseSafeText, z.string().optional().nullable()),
  status: z.preprocess((val) => {
    if (!val) return "Active";
    const s = String(val).trim();
    const lower = s.toLowerCase();
    if (lower.includes("renew")) return "Renewed";
    if (lower.includes("lapse")) return "Lapsed";
    if (lower.includes("cancel") || lower.includes("terminat") || lower.includes("void") || lower.includes("surrender")) return "Cancelled";
    if (lower.includes("expir") || lower.includes("mature")) return "Expired";
    if (lower.includes("pend") || lower.includes("draft") || lower.includes("quote") || lower.includes("review") || lower.includes("underwrit") || /\bnew\b/.test(lower) || lower === "new business") return "Pending";
    if (lower.includes("active") || lower.includes("live") || lower.includes("force") || lower.includes("bound") || lower.includes("current") || lower.includes("posted") || lower.includes("issued")) return "Active";
    if (lower.includes("inactive") || lower.includes("dormant") || lower.includes("suspend")) return "Inactive";
    return s.charAt(0).toUpperCase() + s.slice(1);
  }, z.string().default("Active")),
  notes: z.preprocess(parseSafeText, z.string().optional().nullable()),
  sourceRecordId: z.preprocess(parseSafeText, z.string().optional().nullable()),
  sourceSystem: z.preprocess(parseSafeText, z.string().optional().nullable()),
});

export type ImportPolicyData = z.infer<typeof ImportPolicySchema>;
