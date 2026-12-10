import { MigrationLane } from "../core/registry";
import { ImportCommissionSchema, ImportCommissionData } from "../validators/commissionSchema";
import { normalizeCommissionRecord } from "../core/normalization";
import { matchCommission } from "../executors/duplicateMatching";
import { executeGenericImport } from "../executors/genericExecutor";
import { commissionProfile } from "../profiles/commissionProfile";
import { getDb } from "../../../db";
import { commissions, policies, clients } from "../../../db/schema";
import { eq } from "drizzle-orm";

// Cache policy lookup map per import session for high-speed O(1) resolution
let sessionCommissionPolicyMapCache: {
  sessionId: string;
  policyMap: Map<string, { id: string; clientId: string | null; premium: number | null }>;
} | null = null;

async function getCommissionPolicyLookupMap(sessionId: string) {
  if (sessionCommissionPolicyMapCache && sessionCommissionPolicyMapCache.sessionId === sessionId) {
    return sessionCommissionPolicyMapCache.policyMap;
  }
  const db = getDb();
  const allPolicies = await db.select({
    id: policies.id,
    policyNumber: policies.policyNumber,
    carrierPolicyNo: policies.carrierPolicyNo,
    sourceRecordId: policies.sourceRecordId,
    clientId: policies.clientId,
    premium: policies.premium,
    data: policies.data,
  }).from(policies);

  const map = new Map<string, { id: string; clientId: string | null; premium: number | null }>();
  for (const p of allPolicies) {
    const info = { id: p.id, clientId: p.clientId, premium: p.premium ? Number(p.premium) : null };
    if (p.id) map.set(p.id, info);
    if (p.policyNumber) {
      const t = p.policyNumber.trim().toLowerCase();
      map.set(t, info);
      map.set(t.replace(/[^a-z0-9]/g, ""), info);
    }
    if (p.carrierPolicyNo) {
      const t = p.carrierPolicyNo.trim().toLowerCase();
      map.set(t, info);
      map.set(t.replace(/[^a-z0-9]/g, ""), info);
    }
    if (p.sourceRecordId) {
      const t = p.sourceRecordId.trim().toLowerCase();
      map.set(t, info);
      map.set(t.replace(/[^a-z0-9]/g, ""), info);
    }
    if (p.data) {
      try {
        const extra = typeof p.data === "string" ? JSON.parse(p.data) : p.data;
        const legacyNum = String(extra.legacyPolicyNumber || extra.carrierPolicyNo || extra.originalPolicyNumber || extra.sourcePolicyNumber || "").trim().toLowerCase();
        if (legacyNum) {
          map.set(legacyNum, info);
          map.set(legacyNum.replace(/[^a-z0-9]/g, ""), info);
        }
      } catch (_) {}
    }
  }

  sessionCommissionPolicyMapCache = { sessionId, policyMap: map };
  return map;
}

export const CommissionLane: MigrationLane<ImportCommissionData> = {
  entityType: "Commission",
  mappingProfile: commissionProfile,
  schema: ImportCommissionSchema,
  normalizeRecord: normalizeCommissionRecord,
  matchDuplicate: matchCommission,
  fetchExistingRecords: async () => {
    const db = getDb();
    const rows = await db
      .select({
        id: commissions.id,
        policyId: commissions.policyId,
        clientId: commissions.clientId,
        amount: commissions.amount,
        percentage: commissions.percentage,
        status: commissions.status,
        expectedDate: commissions.expectedDate,
        receivedDate: commissions.receivedDate,
        sourceRecordId: commissions.sourceRecordId,
        sourceSystem: commissions.sourceSystem,
        policyNumber: policies.policyNumber
      })
      .from(commissions)
      .leftJoin(policies, eq(commissions.policyId, policies.id));
    return rows;
  },
  insertRecord: async (data, session, record) => {
    const db = getDb();
    
    let policyId = (data as any)._resolvedPolicyId || null;
    let clientId = (data as any)._resolvedClientId || null;
    let polPremium: number | null = null;

    if (!policyId) {
      const policyMap = await getCommissionPolicyLookupMap(session.id);
      const searchKeys = [data.policyNumber, data.policySourceId].filter(Boolean) as string[];
      for (const k of searchKeys) {
        const trimmed = k.trim().toLowerCase();
        const cleanK = trimmed.replace(/[^a-z0-9]/g, "");
        const matched = policyMap.get(trimmed) || policyMap.get(cleanK);
        if (matched) {
          policyId = matched.id;
          clientId = matched.clientId;
          polPremium = matched.premium;

          // Auto-derive missing financial amounts
          if (data.amount == null && data.percentage != null && matched.premium) {
            data.amount = (matched.premium * data.percentage) / 100;
          }
          if (data.percentage == null && data.amount != null && matched.premium && matched.premium > 0) {
            data.percentage = (data.amount / matched.premium) * 100;
          }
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

    // Fallback: If client is resolved but policy is not, check if client already has existing policies
    if (!policyId && clientId) {
      const clientPolicies = await db.select({
        id: policies.id,
        policyNumber: policies.policyNumber,
        premium: policies.premium,
        carrier: policies.carrier,
        policyType: policies.policyType
      }).from(policies).where(eq(policies.clientId, clientId));

      if (clientPolicies.length > 0) {
        const commGwp = Number(data.grossPremium || (data as any).premium || 0);
        const matchByAmt = commGwp > 0
          ? clientPolicies.find(p => Math.abs((Number(p.premium) || 0) - commGwp) < 1.0)
          : null;
        const targetPolicy = matchByAmt || (clientPolicies.length === 1 ? clientPolicies[0] : null);
        if (targetPolicy) {
          policyId = targetPolicy.id;
        }
      }
    }

    // Auto-provisioning fallback if Commissions imported before Policies
    if (!policyId && (data.policyNumber || data.policySourceId)) {
      const pNum = String(data.policyNumber || data.policySourceId).trim();
      
      // Check if policy already exists
      const existingPolicy = await db.select({ id: policies.id, clientId: policies.clientId }).from(policies).where(eq(policies.policyNumber, pNum));
      if (existingPolicy.length > 0) {
        policyId = existingPolicy[0].id;
        if (!clientId) clientId = existingPolicy[0].clientId;
      } else {
        // Guaranteed client existence to satisfy NOT NULL constraint on policies.client_id
        if (!clientId) {
          const clientName = (data as any).clientName || `Insured for ${pNum}`;
          const newClientId = crypto.randomUUID();
          await db.insert(clients).values({
            id: newClientId,
            name: clientName,
            clientType: "Personal",
            status: "Active",
            sourceRecordId: clientName,
            sourceSystem: session.sourceSystem || "commission_auto_provision",
            data: JSON.stringify({ autoCreatedFromCommission: true })
          });
          clientId = newClientId;
        }

        const newPolicyId = crypto.randomUUID();
        const carrierVal = (data as any).carrierName || (data as any).carrier || "Pending Carrier Schedule";
        const premVal = (data as any).grossPremium != null ? Number((data as any).grossPremium) : 0;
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
          premium: premVal,
          premiumAmount: premVal,
          commissionRate: data.percentage || null,
          sourceSystem: session.sourceSystem || "commission_auto_provision"
        });
        policyId = newPolicyId;
      }
    }

    if (!policyId) {
      throw new Error(`[RELATIONSHIP_ERROR] Valid Policy not found to attach Commission for Policy "${data.policyNumber || data.policySourceId || 'Unknown'}". Please verify Policies are imported.`);
    }

    let finalAmount = data.amount;
    if (finalAmount == null || isNaN(Number(finalAmount))) {
      const gwp = Number(data.grossPremium || (data as any).premium || 0);
      if (data.percentage && gwp > 0) {
        finalAmount = (gwp * Number(data.percentage)) / 100;
      } else if (Number(data.percentage) === 0) {
        finalAmount = 0;
      } else {
        throw new Error("[VALIDATION_ERROR] Missing both amount and valid premium/percentage to compute commission.");
      }
    }

    const finalReceivedDate = data.receivedDate || null;
    const finalExpectedDate = data.expectedDate || null;

    const newCommission = {
      id: (data as any)._id,
      policyId,
      clientId,
      amount: Number(finalAmount) || 0,
      percentage: data.percentage != null ? Number(data.percentage) : 0,
      expectedDate: finalExpectedDate,
      receivedDate: finalReceivedDate,
      status: data.status || "Pending",
      statementNo: (data as any).statementNo || null,
      carrierRef: (data as any).carrierRef || null,
      brokerFee: Number((data as any).brokerFee) || 0,
      taxDeduction: Number((data as any).taxDeduction) || 0,
      sourceRecordId: data.sourceRecordId || null,
      sourceSystem: data.sourceSystem || session.sourceSystem || "Carrier Statement",
      importSessionId: session.id,
    };
    const res = await db.insert(commissions).values(newCommission).returning({ id: commissions.id });
    if (!res || res.length === 0 || !res[0].id) {
      throw new Error(`Commission execute failed: inserted commission row missing after insert. Result shape: ${JSON.stringify(res)}`);
    }
    return { id: res[0].id };
  },
  insertBatch: async (items, session) => {
    const db = getDb();
    if (!items || items.length === 0) return [];

    const policyMap = await getCommissionPolicyLookupMap(session.id);
    const rowsToInsert: any[] = [];
    for (const item of items) {
      const data = item.data;
      const record = item.record;

      let policyId = data.policyId || (data as any)._resolvedPolicyId || null;
      let clientId = data.clientId || (data as any)._resolvedClientId || null;
      let polPremium = (data as any).grossPremium != null ? Number((data as any).grossPremium) : null;

      if (!policyId && data.policyNumber) {
        const pKey = String(data.policyNumber).trim().toLowerCase();
        const cleanPKey = pKey.replace(/[^a-z0-9]/g, "");
        const matched = policyMap.get(pKey) || policyMap.get(cleanPKey);
        if (matched) {
          policyId = matched.id;
          if (!clientId && matched.clientId) clientId = matched.clientId;
          if (polPremium == null && matched.premium) polPremium = matched.premium;
        }
      }

      let finalAmount = data.amount;
      if (finalAmount == null || isNaN(Number(finalAmount)) || Number(finalAmount) === 0) {
        const gwp = Number(polPremium || (data as any).premium || (data as any).grossPremium || 0);
        if (data.percentage && gwp > 0) {
          finalAmount = (gwp * Number(data.percentage)) / 100;
        } else {
          finalAmount = Number(finalAmount) || 0;
        }
      }

      const id = (data as any)._id || crypto.randomUUID();
      (data as any)._id = id;

      rowsToInsert.push({
        id,
        policyId: policyId || null,
        clientId: clientId || null,
        amount: Number(finalAmount) || 0,
        percentage: data.percentage != null ? Number(data.percentage) : 0,
        expectedDate: data.expectedDate || null,
        receivedDate: data.receivedDate || null,
        status: data.status || "Pending",
        statementNo: (data as any).statementNo || null,
        carrierRef: (data as any).carrierRef || null,
        brokerFee: Number((data as any).brokerFee) || 0,
        taxDeduction: Number((data as any).taxDeduction) || 0,
        sourceRecordId: data.sourceRecordId || null,
        sourceSystem: data.sourceSystem || session.sourceSystem || "Carrier Statement",
        importSessionId: session.id,
      });
    }

    const res = await db.insert(commissions).values(rowsToInsert).returning({ id: commissions.id });
    return res.map(r => ({ id: r.id }));
  },
  updateRecord: async (id, data, session, record) => {
    const db = getDb();
    const updatePayload: Record<string, any> = {
      amount: data.amount != null ? data.amount : undefined,
      percentage: data.percentage != null ? data.percentage : undefined,
      expectedDate: data.expectedDate !== undefined ? data.expectedDate : undefined,
      receivedDate: data.receivedDate !== undefined ? data.receivedDate : undefined,
      status: data.status || undefined,
      sourceRecordId: data.sourceRecordId || undefined,
      updatedAt: new Date().toISOString()
    };
    await db.update(commissions).set(updatePayload).where(eq(commissions.id, id));
  },
  executeImport: async function (session, buckets, strategy, onProgress) {
    sessionCommissionPolicyMapCache = null;
    return await executeGenericImport(session, this, buckets, strategy, onProgress);
  },
  undoSession: async (sessionId) => {
    const db = getDb();
    const toDelete = await db.select().from(commissions).where(eq(commissions.importSessionId, sessionId));
    if (toDelete.length > 0) {
      await db.delete(commissions).where(eq(commissions.importSessionId, sessionId));
    }
    return { deletedCount: toDelete.length };
  }
};
