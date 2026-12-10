import { z } from "zod";
import { parseSafeNumber, parseSafeText, parseSafeDate } from "../core/normalization";

const emptyToUndefined = (val: any) => (val === "" ? undefined : val);

export const ImportClaimSchema = z.object({
  claimNumber: z.preprocess(parseSafeText, z.string().optional().nullable()),
  policyNumber: z.preprocess(parseSafeText, z.string().optional().nullable()),
  policySourceId: z.preprocess(parseSafeText, z.string().optional().nullable()),
  clientSourceId: z.preprocess(parseSafeText, z.string().optional().nullable()),
  claimant: z.preprocess(parseSafeText, z.string().optional().nullable()),
  lossDate: z.preprocess((v) => parseSafeDate(v), z.string().optional().nullable()).refine(
    (d) => {
      if (!d) return true;
      const today = new Date().toISOString().split("T")[0];
      return String(d).slice(0, 10) <= today;
    },
    { message: "Date of loss cannot be in the future" }
  ),
  reportDate: z.preprocess((v) => parseSafeDate(v), z.string().optional().nullable()),
  reserve: z.preprocess(parseSafeNumber, z.number().optional().nullable()),
  paid: z.preprocess(parseSafeNumber, z.number().optional().nullable()),
  recovery: z.preprocess(parseSafeNumber, z.number().optional().nullable()),
  claimType: z.preprocess(parseSafeText, z.string().optional().nullable()),
  claimAmount: z.preprocess(parseSafeNumber, z.number().optional().nullable()),
  filedDate: z.preprocess((v) => parseSafeDate(v), z.string().optional().nullable()),
  settledDate: z.preprocess((v) => parseSafeDate(v), z.string().optional().nullable()),
  status: z.preprocess((val) => {
    if (!val) return "Submitted";
    const s = String(val).trim();
    const lower = s.toLowerCase();
    if (lower.includes("settl") || lower.includes("paid") || lower.includes("disburs") || lower.includes("payout")) return "Settled";
    if (lower.includes("approv") || lower.includes("authoriz") || lower.includes("accept")) return "Approved";
    if (lower.includes("reject") || lower.includes("deni") || lower.includes("declin") || lower.includes("repudiat")) return "Rejected";
    if (lower.includes("close") || lower.includes("complet") || lower.includes("withdraw") || lower.includes("archiv")) return "Closed";
    if (lower.includes("adjust") || lower.includes("review") || lower.includes("progress") || lower.includes("assess") || lower.includes("investigat") || lower.includes("await")) return "Under Review";
    if (lower.includes("submit") || lower.includes("report") || lower.includes("file") || lower.includes("intimat") || lower.includes("open") || lower.includes("new") || lower.includes("lodge") || lower.includes("lapor")) return "Submitted";
    return s.charAt(0).toUpperCase() + s.slice(1);
  }, z.string().default("Submitted")),
  remarks: z.preprocess(parseSafeText, z.string().optional().nullable()),
  sourceRecordId: z.preprocess(parseSafeText, z.string().optional().nullable()),
  sourceSystem: z.preprocess(parseSafeText, z.string().optional().nullable()),
});

export type ImportClaimData = z.infer<typeof ImportClaimSchema>;
