import { ImportClientData } from "../validators/clientSchema";

export interface DuplicateMatchResult {
  isDuplicate: boolean;
  needsReview?: boolean;
  matchedId?: string;
  matchReason?: string;
}

function cleanKey(val: unknown): string {
  return String(val || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

/* =========================================================================
 * CLIENT INDEX & MATCHER (High-Speed O(1) Duplicate Detection)
 * ========================================================================= */
interface ClientCandidate {
  id: string;
  cleanId: string;
  cleanPhone: string;
  cleanDob: string;
  cleanCity: string;
  cleanState: string;
}

interface ClientIndex {
  bySourceId: Map<string, string>;
  byNationalId: Map<string, string>;
  byName: Map<string, ClientCandidate[]>;
}

function getOrBuildClientIndex(existingClients: any[]): ClientIndex {
  let index = (existingClients as any)._clientIndex as ClientIndex | undefined;
  let indexedLength = (existingClients as any)._clientIndexLength || 0;

  if (!index) {
    index = {
      bySourceId: new Map(),
      byNationalId: new Map(),
      byName: new Map(),
    };
    (existingClients as any)._clientIndex = index;
    indexedLength = 0;
  }

  if (indexedLength < existingClients.length) {
    for (let i = indexedLength; i < existingClients.length; i++) {
      const existing = existingClients[i];
      let existingData: any = {};
      if (existing.data) {
        if (typeof existing.data === "string") {
          try {
            existingData = JSON.parse(existing.data);
          } catch (e) {}
        } else {
          existingData = existing.data;
        }
      }

      const exCleanSourceId = cleanKey(existing.sourceRecordId || existing.source_record_id);
      if (exCleanSourceId && !index.bySourceId.has(exCleanSourceId)) {
        index.bySourceId.set(exCleanSourceId, existing.id);
      }

      const exCleanId = cleanKey(existing.idNumber || existingData.idNumber);
      if (exCleanId && !index.byNationalId.has(exCleanId)) {
        index.byNationalId.set(exCleanId, existing.id);
      }

      const exName = existing.name ? String(existing.name).trim().toLowerCase() : "";
      if (exName) {
        let list = index.byName.get(exName);
        if (!list) {
          list = [];
          index.byName.set(exName, list);
        }
        list.push({
          id: existing.id,
          cleanId: exCleanId,
          cleanPhone: existing.phone ? String(existing.phone).trim().replace(/[^0-9]/g, "") : "",
          cleanDob: (existing.dob || existingData.dob) ? String(existing.dob || existingData.dob).trim() : "",
          cleanCity: existing.city ? String(existing.city).trim().toLowerCase() : "",
          cleanState: (existing.state || existingData.state || "").trim().toLowerCase(),
        });
      }
    }
    (existingClients as any)._clientIndexLength = existingClients.length;
  }

  return index;
}

/**
 * Checks if a parsed client is a duplicate of any existing client in the database.
 * Uses high-speed O(1) in-memory maps instead of nested O(N*M) linear scans.
 */
export function matchClient(
  parsed: ImportClientData,
  existingClients: any[]
): DuplicateMatchResult {
  if (!parsed || !existingClients || existingClients.length === 0) {
    return { isDuplicate: false };
  }

  const parsedCleanId = cleanKey(parsed.idNumber);
  const parsedCleanSourceId = cleanKey(parsed.sourceRecordId);
  const parsedCleanPhone = parsed.phone ? String(parsed.phone).trim().replace(/[^0-9]/g, "") : "";
  const parsedCleanDob = parsed.dob ? String(parsed.dob).trim() : "";
  const parsedName = parsed.name ? String(parsed.name).trim().toLowerCase() : "";

  const index = getOrBuildClientIndex(existingClients);

  // 1. Source Record ID Match (Definitive Duplicate - O(1))
  if (parsedCleanSourceId) {
    const matchedId = index.bySourceId.get(parsedCleanSourceId);
    if (matchedId) {
      return { isDuplicate: true, matchedId, matchReason: "Source ID match" };
    }
  }

  // 1b. National ID Match (NRIC / SSM No - Definitive Legal Identifier - O(1))
  if (parsedCleanId) {
    const matchedId = index.byNationalId.get(parsedCleanId);
    if (matchedId) {
      return { isDuplicate: true, matchedId, matchReason: "National ID match" };
    }
  }

  // If no name is present, no further matching possible
  if (!parsedName) {
    return { isDuplicate: false };
  }

  // Check candidates sharing the exact same name (typically 0 or 1 candidate)
  const nameCandidates = index.byName.get(parsedName);
  if (!nameCandidates || nameCandidates.length === 0) {
    return { isDuplicate: false };
  }

  for (const ex of nameCandidates) {
    // CRITICAL ENTERPRISE DISAMBIGUATION RULE:
    // Both records provide a government National ID (NRIC or SSM), but they DO NOT MATCH.
    // (We know they don't match because parsedCleanId wasn't in byNationalId above).
    // Therefore, they are mathematically proven to be distinct legal persons/entities!
    if (parsedCleanId && ex.cleanId) {
      continue;
    }

    // 2. Date of Birth Disambiguation Rule:
    if (parsedCleanDob && ex.cleanDob && parsedCleanDob !== ex.cleanDob) {
      continue;
    }

    // 3. Exact Name AND Phone Match
    if (parsedCleanPhone && ex.cleanPhone && parsedCleanPhone === ex.cleanPhone) {
      return { isDuplicate: true, matchedId: ex.id, matchReason: "Exact Name and Phone match" };
    }

    // If phone numbers exist on both records but DO NOT match, they are likely distinct contacts
    if (parsedCleanPhone && ex.cleanPhone && parsedCleanPhone !== ex.cleanPhone) {
      continue;
    }

    // 4. Ambiguous Review Case:
    // Only if NEITHER record has an ID number to disprove, but they share the exact same DOB or Location:
    if (!parsedCleanId && !ex.cleanId) {
      if (parsedCleanDob && ex.cleanDob && parsedCleanDob === ex.cleanDob) {
        return { isDuplicate: false, needsReview: true, matchedId: ex.id, matchReason: "Same Name and DOB" };
      }
      const parsedCity = parsed.city ? String(parsed.city).trim().toLowerCase() : "";
      if (parsedCity && ex.cleanCity && parsedCity === ex.cleanCity) {
        const stateMatches = (parsed.state || "").trim().toLowerCase() === ex.cleanState;
        if (stateMatches) {
          return { isDuplicate: false, needsReview: true, matchedId: ex.id, matchReason: "Same Name and Location (No ID to verify)" };
        }
      }
    }
  }

  return { isDuplicate: false };
}

/* =========================================================================
 * POLICY INDEX & MATCHER (High-Speed O(1) Duplicate Detection)
 * ========================================================================= */
interface PolicyIndex {
  bySourceId: Map<string, string>;
  byPolicyNum: Map<string, string>;
}

function getOrBuildPolicyIndex(existingPolicies: any[]): PolicyIndex {
  let index = (existingPolicies as any)._policyIndex as PolicyIndex | undefined;
  let indexedLength = (existingPolicies as any)._policyIndexLength || 0;

  if (!index) {
    index = {
      bySourceId: new Map(),
      byPolicyNum: new Map(),
    };
    (existingPolicies as any)._policyIndex = index;
    indexedLength = 0;
  }

  if (indexedLength < existingPolicies.length) {
    for (let i = indexedLength; i < existingPolicies.length; i++) {
      const existing = existingPolicies[i];
      const exSourceId = cleanKey(existing.sourceRecordId || existing.source_record_id);
      const exPolicyNum = cleanKey(existing.policyNumber || existing.policy_number);

      if (exSourceId && !index.bySourceId.has(exSourceId)) {
        index.bySourceId.set(exSourceId, existing.id);
      }
      if (exPolicyNum && !index.byPolicyNum.has(exPolicyNum)) {
        index.byPolicyNum.set(exPolicyNum, existing.id);
      }
    }
    (existingPolicies as any)._policyIndexLength = existingPolicies.length;
  }

  return index;
}

export function matchPolicy(parsed: any, existingPolicies: any[]): DuplicateMatchResult {
  if (!parsed || !existingPolicies || existingPolicies.length === 0) return { isDuplicate: false };
  const pPolicyNum = cleanKey(parsed.policyNumber);
  const pSourceId = cleanKey(parsed.sourceRecordId);

  const index = getOrBuildPolicyIndex(existingPolicies);

  if (pSourceId) {
    const matchedId = index.bySourceId.get(pSourceId);
    if (matchedId) return { isDuplicate: true, matchedId, matchReason: "Source ID match" };
  }
  if (pPolicyNum) {
    const matchedId = index.byPolicyNum.get(pPolicyNum);
    if (matchedId) return { isDuplicate: true, matchedId, matchReason: "Policy Number match" };
  }
  if (pPolicyNum) {
    const matchedId = index.bySourceId.get(pPolicyNum);
    if (matchedId) return { isDuplicate: true, matchedId, matchReason: "Source Policy Number match" };
  }
  if (pSourceId) {
    const matchedId = index.byPolicyNum.get(pSourceId);
    if (matchedId) return { isDuplicate: true, matchedId, matchReason: "Policy Number / Source match" };
  }

  return { isDuplicate: false };
}

/* =========================================================================
 * CLAIM INDEX & MATCHER (High-Speed O(1) Duplicate Detection)
 * ========================================================================= */
interface ClaimCandidate {
  id: string;
  claimType: string;
}

interface ClaimIndex {
  bySourceId: Map<string, string>;
  byClaimNum: Map<string, string>;
  byPolicyAndLossDate: Map<string, ClaimCandidate[]>;
}

function getOrBuildClaimIndex(existingClaims: any[]): ClaimIndex {
  let index = (existingClaims as any)._claimIndex as ClaimIndex | undefined;
  let indexedLength = (existingClaims as any)._claimIndexLength || 0;

  if (!index) {
    index = {
      bySourceId: new Map(),
      byClaimNum: new Map(),
      byPolicyAndLossDate: new Map(),
    };
    (existingClaims as any)._claimIndex = index;
    indexedLength = 0;
  }

  if (indexedLength < existingClaims.length) {
    for (let i = indexedLength; i < existingClaims.length; i++) {
      const existing = existingClaims[i];
      const exSourceId = cleanKey(existing.sourceRecordId || existing.source_record_id);
      const exClaimNum = cleanKey(existing.claimNumber || existing.claim_number);
      const exPolicyNum = cleanKey(existing.policyNumber || existing.policy_number);
      const exLossDate = cleanKey(existing.lossDate || existing.loss_date || existing.filedDate || existing.filed_date);

      if (exSourceId && !index.bySourceId.has(exSourceId)) {
        index.bySourceId.set(exSourceId, existing.id);
      }
      if (exClaimNum && !index.byClaimNum.has(exClaimNum)) {
        index.byClaimNum.set(exClaimNum, existing.id);
      }
      if (exPolicyNum && exLossDate) {
        const key = `${exPolicyNum}::${exLossDate}`;
        let list = index.byPolicyAndLossDate.get(key);
        if (!list) {
          list = [];
          index.byPolicyAndLossDate.set(key, list);
        }
        list.push({
          id: existing.id,
          claimType: cleanKey(existing.claimType || existing.claim_type),
        });
      }
    }
    (existingClaims as any)._claimIndexLength = existingClaims.length;
  }

  return index;
}

export function matchClaim(parsed: any, existingClaims: any[]): DuplicateMatchResult {
  if (!parsed || !existingClaims || existingClaims.length === 0) return { isDuplicate: false };
  const pSourceId = cleanKey(parsed.sourceRecordId);
  const pClaimNum = cleanKey(parsed.claimNumber);
  const pPolicyNum = cleanKey(parsed.policyNumber);
  const pLossDate = cleanKey(parsed.lossDate);

  const index = getOrBuildClaimIndex(existingClaims);

  if (pSourceId) {
    const matchedId = index.bySourceId.get(pSourceId);
    if (matchedId) return { isDuplicate: true, matchedId, matchReason: "Source ID match" };
  }
  if (pClaimNum) {
    const matchedId = index.byClaimNum.get(pClaimNum);
    if (matchedId) return { isDuplicate: true, matchedId, matchReason: "Claim Number match" };
    const sourceClaimMatch = index.bySourceId.get(pClaimNum);
    if (sourceClaimMatch) return { isDuplicate: true, matchedId: sourceClaimMatch, matchReason: "Source Claim Number match" };
  }

  if (pPolicyNum && pLossDate) {
    const candidates = index.byPolicyAndLossDate.get(`${pPolicyNum}::${pLossDate}`);
    if (candidates && candidates.length > 0) {
      const pClaimType = cleanKey(parsed.claimType);
      for (const ex of candidates) {
        if (pClaimType && ex.claimType && pClaimType !== ex.claimType) continue;
        return { isDuplicate: true, matchedId: ex.id, matchReason: "Policy & Loss Date match" };
      }
    }
  }

  return { isDuplicate: false };
}

/* =========================================================================
 * COMMISSION INDEX & MATCHER (High-Speed O(1) Duplicate Detection)
 * ========================================================================= */
interface CommissionCandidate {
  id: string;
  amount: number | null;
}

interface CommissionIndex {
  bySourceId: Map<string, string>;
  byPolicyAndDate: Map<string, CommissionCandidate[]>;
}

function getOrBuildCommissionIndex(existingCommissions: any[]): CommissionIndex {
  let index = (existingCommissions as any)._commissionIndex as CommissionIndex | undefined;
  let indexedLength = (existingCommissions as any)._commissionIndexLength || 0;

  if (!index) {
    index = {
      bySourceId: new Map(),
      byPolicyAndDate: new Map(),
    };
    (existingCommissions as any)._commissionIndex = index;
    indexedLength = 0;
  }

  if (indexedLength < existingCommissions.length) {
    for (let i = indexedLength; i < existingCommissions.length; i++) {
      const existing = existingCommissions[i];
      const exSourceId = cleanKey(existing.sourceRecordId || existing.source_record_id);
      const exPolicyNum = cleanKey(existing.policyNumber || existing.policy_number);
      const exDate = cleanKey(existing.receivedDate || existing.received_date || existing.expectedDate || existing.expected_date);
      const exAmount = existing.amount != null ? Number(existing.amount) : null;

      if (exSourceId && !index.bySourceId.has(exSourceId)) {
        index.bySourceId.set(exSourceId, existing.id);
      }
      if (exPolicyNum && exDate) {
        const key = `${exPolicyNum}::${exDate}`;
        let list = index.byPolicyAndDate.get(key);
        if (!list) {
          list = [];
          index.byPolicyAndDate.set(key, list);
        }
        list.push({ id: existing.id, amount: exAmount });
      }
    }
    (existingCommissions as any)._commissionIndexLength = existingCommissions.length;
  }

  return index;
}

export function matchCommission(parsed: any, existingCommissions: any[]): DuplicateMatchResult {
  if (!parsed || !existingCommissions || existingCommissions.length === 0) return { isDuplicate: false };
  const pSourceId = cleanKey(parsed.sourceRecordId);
  const pPolicyNum = cleanKey(parsed.policyNumber);
  const pDate = cleanKey(parsed.receivedDate || parsed.expectedDate);
  const pAmount = parsed.amount != null ? Number(parsed.amount) : null;

  const index = getOrBuildCommissionIndex(existingCommissions);

  if (pSourceId) {
    const matchedId = index.bySourceId.get(pSourceId);
    if (matchedId) return { isDuplicate: true, matchedId, matchReason: "Source ID match" };
  }

  if (pPolicyNum && pDate) {
    const candidates = index.byPolicyAndDate.get(`${pPolicyNum}::${pDate}`);
    if (candidates && candidates.length > 0) {
      for (const ex of candidates) {
        if (pAmount !== null && ex.amount !== null) {
          if (Math.abs(pAmount - ex.amount) < 0.01) {
            return { isDuplicate: true, matchedId: ex.id, matchReason: "Policy, Date & Amount match" };
          }
        } else {
          return { isDuplicate: true, matchedId: ex.id, matchReason: "Policy & Statement Date match" };
        }
      }
    }
  }

  return { isDuplicate: false };
}

/* =========================================================================
 * TRANSACTION INDEX & MATCHER (High-Speed O(1) Duplicate Detection)
 * ========================================================================= */
interface TransactionCandidate {
  id: string;
  type: string;
  amount: number | null;
}

interface TransactionIndex {
  bySourceId: Map<string, string>;
  byPolicyKey: Map<string, TransactionCandidate[]>;
}

function getOrBuildTransactionIndex(existingTransactions: any[]): TransactionIndex {
  let index = (existingTransactions as any)._transactionIndex as TransactionIndex | undefined;
  let indexedLength = (existingTransactions as any)._transactionIndexLength || 0;

  if (!index) {
    index = {
      bySourceId: new Map(),
      byPolicyKey: new Map(),
    };
    (existingTransactions as any)._transactionIndex = index;
    indexedLength = 0;
  }

  if (indexedLength < existingTransactions.length) {
    for (let i = indexedLength; i < existingTransactions.length; i++) {
      const existing = existingTransactions[i];
      const exSourceId = cleanKey(existing.sourceRecordId || existing.source_record_id || existing.reference);
      const exType = cleanKey(existing.type || existing.tx_type || existing.event);
      const exPolicyNum = cleanKey(existing.policyNumber || existing.policy_number || existing.policyNo || existing.policy_no);
      const exPolicySource = cleanKey(existing.policySourceId || existing.policy_source_id);
      const exPolicyId = cleanKey(existing.policyId || existing.policy_id);
      const exAmount = existing.amount != null ? Number(existing.amount) : (existing.premium != null ? Number(existing.premium) : null);

      if (exSourceId && !index.bySourceId.has(exSourceId)) {
        index.bySourceId.set(exSourceId, existing.id);
      }

      const candidate: TransactionCandidate = { id: existing.id, type: exType, amount: exAmount };
      const keys = [exPolicyId, exPolicyNum, exPolicySource].filter(Boolean);
      for (const k of keys) {
        let list = index.byPolicyKey.get(k);
        if (!list) {
          list = [];
          index.byPolicyKey.set(k, list);
        }
        list.push(candidate);
      }
    }
    (existingTransactions as any)._transactionIndexLength = existingTransactions.length;
  }

  return index;
}

export function matchTransaction(parsed: any, existingTransactions: any[]): DuplicateMatchResult {
  if (!parsed || !existingTransactions || existingTransactions.length === 0) return { isDuplicate: false };
  const parsedRef = cleanKey(parsed.sourceRecordId || parsed.reference);
  const parsedType = cleanKey(parsed.type || parsed.txType || parsed.event);
  const parsedPolicyNum = cleanKey(parsed.policyNumber);
  const parsedPolicySource = cleanKey(parsed.policySourceId);
  const parsedPolicyId = cleanKey(parsed._resolvedPolicyId);
  const parsedAmount = parsed.amount != null ? Number(parsed.amount) : (parsed.premium != null ? Number(parsed.premium) : null);

  const index = getOrBuildTransactionIndex(existingTransactions);

  // 1. Direct Reference / Source ID match (O(1))
  if (parsedRef !== "") {
    const matchedId = index.bySourceId.get(parsedRef);
    if (matchedId) return { isDuplicate: true, matchedId, matchReason: "Reference / Source ID match" };
  }

  // 2. Policy + Transaction Type match
  const lookupKeys = [parsedPolicyId, parsedPolicyNum, parsedPolicySource].filter(Boolean);
  for (const pKey of lookupKeys) {
    const candidates = index.byPolicyKey.get(pKey);
    if (candidates && candidates.length > 0) {
      for (const ex of candidates) {
        const typeMatches =
          ex.type === parsedType ||
          (!parsedType || parsedType === "newbusiness" || parsedType === "payment");

        if (typeMatches) {
          if (parsedAmount !== null && ex.amount !== null) {
            if (Math.abs(parsedAmount - ex.amount) < 1.0) {
              return { isDuplicate: true, matchedId: ex.id, matchReason: "Policy, Type & Amount match" };
            }
          } else {
            return { isDuplicate: true, matchedId: ex.id, matchReason: "Policy & Type match" };
          }
        }
      }
    }
  }

  return { isDuplicate: false };
}
