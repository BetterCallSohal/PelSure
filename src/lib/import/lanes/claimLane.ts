import { MigrationLane } from "../core/registry";
import { ImportClaimSchema, ImportClaimData } from "../validators/claimSchema";
import { normalizeClaimRecord } from "../core/normalization";
import { matchClaim } from "../executors/duplicateMatching";
import { executeGenericImport } from "../executors/genericExecutor";
import { claimProfile } from "../profiles/claimProfile";
import { getDb } from "../../../db";
import { claims, policies, clients } from "../../../db/schema";
import { eq } from "drizzle-orm";

import { dbGetSettings } from "../../../db/queries";
import { persistDocumentNumberAdvance } from "../../../db/useAppStore.db";
import { generateForSeries } from "../../../lib/numbering";

// Cache numbering context per import session to guarantee seamless high-speed sequential IDs
let sessionClaimNumberingCache: {
  sessionId: string;
  series: any;
  regionCode: string;
  nextSeq: number;
} | null = null;

async function getClaimNumberingContext(sessionId: string) {
  if (sessionClaimNumberingCache && sessionClaimNumberingCache.sessionId === sessionId) {
    return sessionClaimNumberingCache;
  }

  const db = getDb();
  const storedSettings = (await dbGetSettings()) || {};
  const documentNumbering = storedSettings.documentNumbering || {};
  const regionCode = String(storedSettings.regionCode || storedSettings.countryCode || "IN").toUpperCase();
  const series = {
    prefix: "CLM",
    suffix: "",
    startingNumber: 1,
    paddingLength: 4,
    includeYear: true,
    includeMonth: false,
    includeRegionCode: true,
    ...(documentNumbering.claim || {})
  };

  // Direct SQLite query to scan all existing claim numbers across the database
  const rows = await db.select({ claimNumber: claims.claimNumber }).from(claims);
  let maxObservedSeq = 0;
  for (const r of rows) {
    const val = String(r.claimNumber || "").trim();
    if (val) {
      const match = val.match(/(\d+)(?!.*\d)/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (Number.isFinite(num) && num > maxObservedSeq) {
          maxObservedSeq = num;
        }
      }
    }
  }

  const startSeq = maxObservedSeq > 0
    ? (maxObservedSeq + 1)
    : Number(series.startingNumber || 1);

  sessionClaimNumberingCache = {
    sessionId,
    series,
    regionCode,
    nextSeq: startSeq
  };

  return sessionClaimNumberingCache;
}

export const ClaimLane: MigrationLane<ImportClaimData> = {
  entityType: "Claim",
  mappingProfile: claimProfile,
  schema: ImportClaimSchema,
  normalizeRecord: normalizeClaimRecord,
  matchDuplicate: matchClaim,
  fetchExistingRecords: async () => {
    const db = getDb();
    return await db.select().from(claims);
  },
  insertRecord: async (data, session, record) => {
    const db = getDb();
    
    let policyId = (data as any)._resolvedPolicyId || null;
    let clientId = (data as any)._resolvedClientId || null;
    
    if (!policyId) {
      const allPolicies = await db.select({ id: policies.id, policyNumber: policies.policyNumber, carrierPolicyNo: policies.carrierPolicyNo, sourceRecordId: policies.sourceRecordId, clientId: policies.clientId, data: policies.data }).from(policies);
      const searchKeys = [data.policyNumber, data.policySourceId].filter(Boolean) as string[];
      for (const k of searchKeys) {
        const trimmed = k.trim().toLowerCase();
        const cleanK = trimmed.replace(/[^a-z0-9]/g, "");
        const matched = allPolicies.find(p => {
          let extra: any = {};
          try { extra = typeof p.data === "string" ? JSON.parse(p.data) : (p.data || {}); } catch (_) {}
          const legacyNum = String(p.carrierPolicyNo || extra.legacyPolicyNumber || extra.carrierPolicyNo || extra.originalPolicyNumber || extra.sourcePolicyNumber || "").trim().toLowerCase();
          const cleanLegacy = legacyNum.replace(/[^a-z0-9]/g, "");

          return p.id === k ||
            (p.policyNumber && p.policyNumber.toLowerCase() === trimmed) ||
            (p.policyNumber && p.policyNumber.toLowerCase().replace(/[^a-z0-9]/g, "") === cleanK) ||
            (p.carrierPolicyNo && p.carrierPolicyNo.toLowerCase() === trimmed) ||
            (p.carrierPolicyNo && p.carrierPolicyNo.toLowerCase().replace(/[^a-z0-9]/g, "") === cleanK) ||
            (p.sourceRecordId && p.sourceRecordId.toLowerCase() === trimmed) ||
            (p.sourceRecordId && p.sourceRecordId.toLowerCase().replace(/[^a-z0-9]/g, "") === cleanK) ||
            (legacyNum !== "" && legacyNum === trimmed) ||
            (cleanLegacy !== "" && cleanLegacy === cleanK);
        });
        if (matched) {
          policyId = matched.id;
          clientId = matched.clientId;
          break;
        }
      }
    }
    
    if (!clientId && data.clientSourceId) {
      const clientRows = await db.select({ id: clients.id }).from(clients).where(eq(clients.sourceRecordId, data.clientSourceId));
      if (clientRows.length > 0) clientId = clientRows[0].id;
    }
    
    if (policyId && !clientId) {
      const policyRows = await db.select({ clientId: policies.clientId }).from(policies).where(eq(policies.id, policyId));
      if (policyRows.length > 0) clientId = policyRows[0].clientId;
    }

    // Resolve client from linked policy if available
    if (policyId && !clientId) {
      const p = await db.select({ clientId: policies.clientId }).from(policies).where(eq(policies.id, policyId));
      if (p.length > 0 && p[0].clientId) clientId = p[0].clientId;
    }

    // Search client by insured/client name if not yet resolved
    const lookupClientName = (data as any).clientName || (data as any).insuredName;
    if (!clientId && lookupClientName) {
      const normC = String(lookupClientName).trim().toLowerCase().replace(/[^a-z0-9]/g, "");
      const allClients = await db.select({ id: clients.id, name: clients.name }).from(clients);
      const matched = allClients.find(c => 
        (c.name && c.name.trim().toLowerCase().replace(/[^a-z0-9]/g, "") === normC)
      );
      if (matched) clientId = matched.id;
    }

    // Search client by claimant name as secondary fallback
    if (!clientId && data.claimant) {
      const cName = String(data.claimant).trim().toLowerCase();
      const normC = cName.replace(/[^a-z0-9]/g, "");
      const allClients = await db.select({ id: clients.id, name: clients.name }).from(clients);
      const matched = allClients.find(c => 
        (c.name && c.name.trim().toLowerCase() === cName) ||
        (c.name && c.name.trim().toLowerCase().replace(/[^a-z0-9]/g, "") === normC)
      );
      if (matched) clientId = matched.id;
    }

    // Auto-provisioning fallback if Claims imported before Clients or Policies
    if (!clientId) {
      const clientName = String((data as any).clientName || (data as any).insuredName || data.claimant || data.clientSourceId || "Claimant " + (data.claimNumber || "")).trim();
      const isCommercial = /sdn\s*bhd|pte\s*ltd|llc|inc|corp|ltd|enterprise|services|solutions|technologies|engineering|trading|logistics|holdings|group|bhd/i.test(clientName);
      const newClientId = crypto.randomUUID();
      await db.insert(clients).values({
        id: newClientId,
        name: clientName,
        clientType: isCommercial ? "Commercial" : "Personal",
        status: "Active",
        sourceRecordId: data.clientSourceId || clientName,
        sourceSystem: session.sourceSystem || "claim_auto_provision",
        data: JSON.stringify({
          autoCreatedFromClaim: true,
          clientType: isCommercial ? "Commercial" : "Personal"
        })
      });
      clientId = newClientId;
    }

    if (!policyId && clientId) {
      const clientPolicies = await db.select({ id: policies.id, policyNumber: policies.policyNumber }).from(policies).where(eq(policies.clientId, clientId));
      if (clientPolicies.length === 1) {
        policyId = clientPolicies[0].id;
      }
    }

    if (!policyId) {
      const pNum = String(data.policyNumber || data.policySourceId || `POL-CLM-${data.claimNumber || crypto.randomUUID().slice(0, 8)}`).trim();
      const existingPolicy = await db.select({ id: policies.id, clientId: policies.clientId }).from(policies).where(eq(policies.policyNumber, pNum));
      if (existingPolicy.length > 0) {
        policyId = existingPolicy[0].id;
        if (!clientId && existingPolicy[0].clientId) clientId = existingPolicy[0].clientId;
      } else {
        const newPolicyId = crypto.randomUUID();
        const carrierVal = data.insurer || "Pending Carrier Schedule";
        await db.insert(policies).values({
          id: newPolicyId,
          policyNumber: pNum,
          policyNo: pNum,
          sourceRecordId: pNum,
          clientId: clientId,
          status: "Active",
          carrier: carrierVal,
          insurer: carrierVal,
          insurerName: carrierVal,
          policyType: "General Insurance",
          sourceSystem: session.sourceSystem || "claim_auto_provision"
        });
        policyId = newPolicyId;
      }
    }

    if (!policyId || !clientId) {
      throw new Error(`[RELATIONSHIP_ERROR] Valid Policy or Client not found to attach Claim (${data.claimNumber || 'New'}). Searched for Policy Number / Source ID: "${data.policyNumber || data.policySourceId || 'Unknown'}". Please verify Policies are imported.`);
    }

    let claimNumber = data.claimNumber;
    let nextSeqToPersist = null;

    if (!claimNumber || session.assignClaimNumbers) {
      const numberingCtx = await getClaimNumberingContext(session.id);
      const currentSeq = numberingCtx.nextSeq++;
      const { generated } = generateForSeries(
        { ...numberingCtx.series, nextNumber: currentSeq },
        numberingCtx.regionCode,
        new Date()
      );
      claimNumber = generated;
      nextSeqToPersist = numberingCtx.nextSeq;
    }

    const reserveAmt = data.reserve || null;
    const recoveryAmt = data.recovery || null;

    // Build a rich description including reserve/recovery since schema has no dedicated columns
    const claimNotes = [
      data.claimant ? `Claimant: ${data.claimant}` : null,
      reserveAmt != null ? `Reserve: ${reserveAmt}` : null,
      recoveryAmt != null ? `Recovery/Salvage: ${recoveryAmt}` : null,
      data.remarks || null
    ].filter(Boolean).join(" | ") || null;

    const isSettled = String(data.status || "").toLowerCase() === "settled";

    const newClaim = {
      id: (data as any)._id,
      policyId,
      clientId,
      claimNumber,
      claimType: data.claimType || "General",
      claimAmount: data.claimAmount || data.reserve || data.paid || 0,
      settledAmount: data.paid != null ? data.paid : (isSettled ? (data.claimAmount || data.reserve || 0) : 0),
      reserveAmount: reserveAmt != null ? Number(reserveAmt) : 0,
      recoveryAmount: recoveryAmt != null ? Number(recoveryAmt) : 0,
      status: data.status || "Open",
      lossDate: data.lossDate || null,
      reportDate: data.reportDate || null,
      filedDate: data.filedDate || data.reportDate || data.lossDate || new Date().toISOString(),
      settledDate: data.settledDate || (isSettled ? (data.filedDate || data.reportDate || data.lossDate) : null),
      description: claimNotes,
      remarks: claimNotes,
      sourceRecordId: data.sourceRecordId || data.claimNumber,
      lossTime: (data as any).lossTime || null,
      incidentType: (data as any).incidentType || null,
      buildingLoss: Number((data as any).buildingLoss) || 0,
      machineryLoss: Number((data as any).machineryLoss) || 0,
      stockLoss: Number((data as any).stockLoss) || 0,
      businessInterruptionLoss: Number((data as any).businessInterruptionLoss) || 0,
      adjusterFirm: (data as any).adjusterFirm || null,
      adjusterPhone: (data as any).adjusterPhone || null,
      adjusterEmail: (data as any).adjusterEmail || null,
      surveyDate: (data as any).surveyDate || null,
      excessDeductible: Number((data as any).excessDeductible) || 0,
      sourceSystem: data.sourceSystem || session.sourceSystem,
      importSessionId: session.id,
    };
    const res = await db.insert(claims).values(newClaim).returning({ id: claims.id });
    if (!res || res.length === 0 || !res[0].id) {
      throw new Error(`Claim execute failed: inserted claim row missing after insert. Result shape: ${JSON.stringify(res)}`);
    }

    if (nextSeqToPersist) {
      try {
        await persistDocumentNumberAdvance({ nextNumber: nextSeqToPersist }, "claimLane.insertRecord");
      } catch (err) {
        console.warn("[claimLane] failed to persist numbering advance", err);
      }
    }

    return { id: res[0].id };
  },
  updateRecord: async (id, data, session, record) => {
    const db = getDb();
    const reserveAmt = data.reserve || null;
    const recoveryAmt = data.recovery || null;
    const claimNotes = [
      data.claimant ? `Claimant: ${data.claimant}` : null,
      reserveAmt != null ? `Reserve: ${reserveAmt}` : null,
      recoveryAmt != null ? `Recovery/Salvage: ${recoveryAmt}` : null,
      data.remarks || null
    ].filter(Boolean).join(" | ") || undefined;

    const isSettled = String(data.status || "").toLowerCase() === "settled";

    const updatePayload: Record<string, any> = {
      claimType: data.claimType || undefined,
      claimAmount: data.claimAmount || data.reserve || data.paid || undefined,
      settledAmount: data.paid != null ? data.paid : (isSettled ? (data.claimAmount || data.reserve || 0) : 0),
      reserveAmount: reserveAmt != null ? Number(reserveAmt) : undefined,
      recoveryAmount: recoveryAmt != null ? Number(recoveryAmt) : undefined,
      status: data.status || undefined,
      lossDate: data.lossDate || undefined,
      reportDate: data.reportDate || undefined,
      filedDate: data.filedDate || data.reportDate || data.lossDate || undefined,
      settledDate: data.settledDate || (isSettled ? (data.filedDate || data.reportDate || data.lossDate) : undefined),
      description: claimNotes,
      remarks: claimNotes,
      updatedAt: new Date().toISOString()
    };
    await db.update(claims).set(updatePayload).where(eq(claims.id, id));
  },
  executeImport: async function (session, buckets, strategy, onProgress) {
    sessionClaimNumberingCache = null;
    return await executeGenericImport(session, this, buckets, strategy, onProgress);
  },
  undoSession: async (sessionId) => {
    const db = getDb();
    const toDelete = await db.select().from(claims).where(eq(claims.importSessionId, sessionId));
    if (toDelete.length > 0) {
      await db.delete(claims).where(eq(claims.importSessionId, sessionId));
    }
    return { deletedCount: toDelete.length };
  }
};
