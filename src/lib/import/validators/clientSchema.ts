import { z } from "zod";
import { parseSafeText, parseSafeEmail, parseSafePhone, parseSafeDate } from "../core/normalization";

const emptyToUndefined = (val: any) => (val === "" ? undefined : val);

export const ImportClientSchema = z.object({
  name: z.preprocess((v) => parseSafeText(v) || "", z.string().min(1, "Name is required")),
  clientType: z.preprocess((val) => {
    if (!val) return "Personal";
    const s = String(val).trim().toLowerCase();
    if (s.includes("comm") || s.includes("corp") || s.includes("biz") || s.includes("business") || s.includes("company") || s.includes("enterprise") || s.includes("sme") || s.includes("sdn") || s.includes("bhd") || s.includes("ltd")) {
      return "Commercial";
    }
    return "Personal";
  }, z.enum(["Personal", "Commercial"]).default("Personal")),
  email: z.preprocess(parseSafeEmail, z.string().optional().nullable()),
  phone: z.preprocess(parseSafePhone, z.string().optional().nullable()),
  dob: z.preprocess((v) => parseSafeDate(v), z.string().optional().nullable()),
  gender: z.preprocess(emptyToUndefined, z.enum(["Male", "Female", "Other"]).optional().nullable()),
  address: z.preprocess(parseSafeText, z.string().optional().nullable()),
  city: z.preprocess(parseSafeText, z.string().optional().nullable()),
  state: z.preprocess(parseSafeText, z.string().optional().nullable()),
  postalCode: z.preprocess(parseSafeText, z.string().optional().nullable()),
  country: z.preprocess(parseSafeText, z.string().optional().nullable()),
  idNumber: z.preprocess(parseSafeText, z.string().optional().nullable()),
  occupation: z.preprocess(parseSafeText, z.string().optional().nullable()),
  taxId: z.preprocess(parseSafeText, z.string().optional().nullable()),
  clientNumber: z.preprocess(parseSafeText, z.string().optional().nullable()),
  status: z.preprocess((val) => {
    if (!val) return "Active";
    const s = String(val).trim().toLowerCase();
    if (["inactive", "lapsed", "cancelled", "canceled", "terminated", "expired", "closed", "dormant", "0", "no"].includes(s)) {
      return "Inactive";
    }
    return "Active";
  }, z.enum(["Active", "Inactive"]).default("Active")),
  notes: z.preprocess(parseSafeText, z.string().optional().nullable()),
  contactPerson: z.preprocess(parseSafeText, z.string().optional().nullable()),
  contactPerson2: z.preprocess(parseSafeText, z.string().optional().nullable()),
  designation2: z.preprocess(parseSafeText, z.string().optional().nullable()),
  referredBy: z.preprocess(parseSafeText, z.string().optional().nullable()),
  alternatePhone: z.preprocess(parseSafePhone, z.string().optional().nullable()),
  alternateEmail: z.preprocess(parseSafeEmail, z.string().optional().nullable()),
  addressLine2: z.preprocess(parseSafeText, z.string().optional().nullable()),
  registeredName: z.preprocess(parseSafeText, z.string().optional().nullable()),
  registrationNumber: z.preprocess(parseSafeText, z.string().optional().nullable()),
  tags: z.preprocess(parseSafeText, z.string().optional().nullable()),
  annualTurnover: z.preprocess((v) => {
    if (v === null || v === undefined || v === "") return undefined;
    const num = Number(String(v).replace(/[^0-9.-]/g, ""));
    return isNaN(num) ? undefined : num;
  }, z.number().optional().nullable()),
  numEmployees: z.preprocess((v) => {
    if (v === null || v === undefined || v === "") return undefined;
    const num = parseInt(String(v).replace(/[^0-9]/g, ""), 10);
    return isNaN(num) ? undefined : num;
  }, z.number().optional().nullable()),
  website: z.preprocess(parseSafeText, z.string().optional().nullable()),
  whatsapp: z.preprocess(parseSafePhone, z.string().optional().nullable()),
  nationality: z.preprocess(parseSafeText, z.string().optional().nullable()),
  maritalStatus: z.preprocess(parseSafeText, z.string().optional().nullable()),
  creditTerms: z.preprocess(parseSafeText, z.string().optional().nullable()),
  discount: z.preprocess(parseSafeText, z.string().optional().nullable()),
  onboardDate: z.preprocess((v) => parseSafeDate(v), z.string().optional().nullable()),
  preferredInsurer: z.preprocess(parseSafeText, z.string().optional().nullable()),
  currentInsurer: z.preprocess(parseSafeText, z.string().optional().nullable()),
  fax: z.preprocess(parseSafePhone, z.string().optional().nullable()),
  agentCode: z.preprocess(parseSafeText, z.string().optional().nullable()),
  addressLine3: z.preprocess(parseSafeText, z.string().optional().nullable()),
  sourceRecordId: z.preprocess(parseSafeText, z.string().optional().nullable()),
  sourceSystem: z.preprocess(parseSafeText, z.string().optional().nullable()),
});

export type ImportClientData = z.infer<typeof ImportClientSchema>;
export type ImportClient = ImportClientData;
