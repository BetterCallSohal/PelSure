export type ClientStatus = "Active" | "Lead" | "Inactive" | "Archived";
export type ClientType = "Personal" | "Commercial";

export interface Client {
  id: string;
  createdAt: string;
  updatedAt: string;

  // Core identity
  clientNumber?: string;
  name?: string;
  firstName?: string;
  lastName?: string;
  fullName?: string;
  displayName?: string;
  clientType?: ClientType;
  status?: ClientStatus;

  // Contact
  email?: string;
  phone?: string;

  // Personal
  dob?: string | null;
  gender?: string | null;
  maritalStatus?: string | null;
  idType?: string | null;
  idNumber?: string | null;
  occupation?: string | null;
  income?: number | null;
  incomeSource?: string | null;

  // Commercial
  businessName?: string | null;
  businessType?: string | null;
  taxId?: string | null;
  turnover?: number | null;
  employees?: number | null;
  contactPerson?: string | null;
  registrationNumber?: string | null;

  // Address
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  stateProvince?: string | null;
  postalCode?: string | null;
  country?: string | null;

  // Regulator / region-specific IDs
  regulator?: string | null;
  regulatorId?: string | null;

  // Financial
  premium?: number | null;

  // Extended fields
  [key: string]: any;
}
