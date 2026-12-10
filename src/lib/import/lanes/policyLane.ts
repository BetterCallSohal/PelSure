import { MigrationLane, getLane } from "../core/registry";
import { ImportPolicySchema, ImportPolicyData } from "../validators/policySchema";
import { normalizePolicyRecord } from "../core/normalization";
import { matchPolicy } from "../executors/duplicateMatching";
import { executeGenericImport } from "../executors/genericExecutor";
import { policyProfile } from "../profiles/policyProfile";
import { DuplicateStrategyEnum } from "../core/types";
import { getDb } from "../../../db";
import { policies, clients, policyEndorsements } from "../../../db/schema";
import { eq } from "drizzle-orm";
import { dbGetSettings } from "../../../db/queries";
import { persistDocumentNumberAdvance } from "../../../db/useAppStore.db";
import { generateForSeries } from "../../../lib/numbering";

// Cache numbering context per import session to guarantee seamless high-speed sequential IDs
let sessionPolicyNumberingCache: {
  sessionId: string;
  series: any;
  regionCode: string;
  nextSeq: number;
} | null = null;

async function getPolicyNumberingContext(sessionId: string) {
  if (sessionPolicyNumberingCache && sessionPolicyNumberingCache.sessionId === sessionId) {
    return sessionPolicyNumberingCache;
  }

  const db = getDb();
  const storedSettings = (await dbGetSettings()) || {};
  const documentNumbering = storedSettings.documentNumbering || {};
  const regionCode = String(storedSettings.regionCode || storedSettings.countryCode || "IN").toUpperCase();
  const series = {
    prefix: "POL",
    suffix: "",
    startingNumber: 1,
    paddingLength: 4,
    includeYear: true,
    includeMonth: false,
    includeRegionCode: true,
    ...(documentNumbering.policy || {})
  };

  // Direct SQLite query to scan all existing policy numbers across the database
  const rows = await db.select({ policyNumber: policies.policyNumber }).from(policies);
  let maxObservedSeq = 0;
  for (const r of rows) {
    const val = String(r.policyNumber || "").trim();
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

  sessionPolicyNumberingCache = {
    sessionId,
    series,
    regionCode,
    nextSeq: startSeq
  };

  return sessionPolicyNumberingCache;
}

// Cache client numbering context per import session
let sessionClientNumberingCache: {
  sessionId: string;
  series: any;
  regionCode: string;
  nextSeq: number;
} | null = null;

async function getClientNumberingContext(sessionId: string) {
  if (sessionClientNumberingCache && sessionClientNumberingCache.sessionId === sessionId) {
    return sessionClientNumberingCache;
  }

  const db = getDb();
  const storedSettings = (await dbGetSettings()) || {};
  const documentNumbering = storedSettings.documentNumbering || {};
  const regionCode = String(storedSettings.regionCode || storedSettings.countryCode || "SG").toUpperCase();
  const series = {
    prefix: "CLI",
    suffix: "",
    startingNumber: 1,
    paddingLength: 5,
    includeYear: true,
    includeMonth: false,
    includeRegionCode: true,
    ...(documentNumbering.client || {})
  };

  const rows = await db.select({ clientNumber: clients.clientNumber }).from(clients);
  let maxObservedSeq = 0;
  for (const r of rows) {
    const val = String(r.clientNumber || "").trim();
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

  sessionClientNumberingCache = {
    sessionId,
    series,
    regionCode,
    nextSeq: startSeq
  };

  return sessionClientNumberingCache;
}

// Cache client lookups and existing policy numbers per import session for high-speed batch execution
let sessionClientLookupCache: {
  sessionId: string;
  lookupMap: Map<string, string>;
} | null = null;

let sessionPolicyNumberMapCache: {
  sessionId: string;
  policyNumberMap: Map<string, string>;
} | null = null;

export const policyLane: MigrationLane<ImportPolicyData> = {
  entityType: "Policy",
  mappingProfile: policyProfile,
  schema: ImportPolicySchema,
  normalizeRecord: normalizePolicyRecord,
  matchDuplicate: matchPolicy,
  fetchExistingRecords: async () => {
    const db = getDb();
    return await db.select().from(policies);
  },
  insertRecord: async (data, session, record) => {
    const db = getDb();
    
    let clientId = (data as any)._resolvedClientId || null;
    
    const lookupKeys = [
      data.clientSourceId,
      data.clientReference,
      data.insuredName,
      (data as any).clientName
    ].filter(Boolean) as string[];

    if (!clientId && lookupKeys.length > 0) {
      if (!sessionClientLookupCache || sessionClientLookupCache.sessionId !== session.id) {
        const allClients = await db.select({ id: clients.id, name: clients.name, clientNumber: clients.clientNumber, sourceRecordId: clients.sourceRecordId }).from(clients);
        const map = new Map<string, string>();
        for (const c of allClients) {
          if (c.id) map.set(c.id, c.id);
          if (c.sourceRecordId) map.set(c.sourceRecordId.trim().toLowerCase(), c.id);
          if (c.clientNumber) map.set(c.clientNumber.trim().toLowerCase(), c.id);
          if (c.name) {
            const trimmed = c.name.trim().toLowerCase();
            map.set(trimmed, c.id);
            map.set(trimmed.replace(/[^a-z0-9]/g, ""), c.id);
          }
        }
        sessionClientLookupCache = { sessionId: session.id, lookupMap: map };
      }

      for (const k of lookupKeys) {
        const trimmed = k.trim().toLowerCase();
        const normK = trimmed.replace(/[^a-z0-9]/g, "");
        const matched = sessionClientLookupCache.lookupMap.get(k) ||
                        sessionClientLookupCache.lookupMap.get(trimmed) ||
                        sessionClientLookupCache.lookupMap.get(normK);
        if (matched) {
          clientId = matched;
          break;
        }
      }
    }

    if (!clientId) {
      const rawName = (data as any).clientName || 
                      data.insuredName || 
                      record?.rawSourceData?.["insured_name/billing entity"] || 
                      record?.rawSourceData?.["insured_name"] || 
                      record?.rawSourceData?.["Policy Holder"] || 
                      record?.rawSourceData?.["Client Name"] || 
                      record?.rawSourceData?.["policy holder name"] || 
                      null;
      const isRawNumeric = rawName && /^\d+$/.test(String(rawName).trim());
      const clientName = (!isRawNumeric && rawName) 
        ? String(rawName).trim() 
        : String(
            record?.rawSourceData?.["insured_name/billing entity"] || 
            record?.rawSourceData?.["insured_name"] || 
            record?.rawSourceData?.["Policy Holder"] || 
            record?.rawSourceData?.["Client Name"] || 
            data.clientReference || 
            data.clientSourceId || 
            ""
          ).trim();

      if (clientName) {
        // Auto-provision client so policy import succeeds without requiring prior client import
        const newClientId = crypto.randomUUID();
        const clientNumCtx = await getClientNumberingContext(session.id);
        const clientSeq = clientNumCtx.nextSeq++;
        const { generated: generatedClientNum } = generateForSeries(
          { ...clientNumCtx.series, nextNumber: clientSeq },
          clientNumCtx.regionCode,
          new Date()
        );
        const isCommercial = /sdn\s*bhd|pte\s*ltd|llc|inc|corp|ltd|enterprise|services|solutions|technologies|engineering|trading|logistics|holdings|group|bhd/i.test(clientName);
        const isPastPolicy = data.expiryDate && !isNaN(new Date(data.expiryDate).getTime()) && new Date(data.expiryDate).getTime() < Date.now();
        await db.insert(clients).values({
          id: newClientId,
          clientNumber: generatedClientNum,
          name: clientName,
          clientType: isCommercial ? "Commercial" : "Personal",
          status: isPastPolicy ? "Lapsed" : "Active",
          sourceRecordId: data.clientSourceId || data.clientReference || clientName,
          sourceSystem: session.sourceSystem || "policy_auto_provision",
          data: JSON.stringify({
            autoCreatedFromPolicy: true,
            policyNumber: data.policyNumber,
            clientType: isCommercial ? "Commercial" : "Personal"
          })
        });
        clientId = newClientId;
        try {
          await persistDocumentNumberAdvance({ nextNumber: clientNumCtx.nextSeq }, "policyLane.autoProvisionClient");
        } catch (_) {}
        if (sessionClientLookupCache && sessionClientLookupCache.sessionId === session.id) {
          sessionClientLookupCache.lookupMap.set(newClientId, newClientId);
          const trimmed = clientName.trim().toLowerCase();
          sessionClientLookupCache.lookupMap.set(trimmed, newClientId);
          sessionClientLookupCache.lookupMap.set(trimmed.replace(/[^a-z0-9]/g, ""), newClientId);
          if (data.clientSourceId) sessionClientLookupCache.lookupMap.set(data.clientSourceId.trim().toLowerCase(), newClientId);
          if (data.clientReference) sessionClientLookupCache.lookupMap.set(data.clientReference.trim().toLowerCase(), newClientId);
        }
      } else {
        throw new Error(`[RELATIONSHIP_ERROR] Client not found for Policy (${data.policyNumber || 'New'}). Insured Name / Reference: "${data.insuredName || data.clientReference || data.clientSourceId || 'Unknown'}".`);
      }
    }

    const originalText = (record?.rawSourceData && typeof record.rawSourceData === "object") 
      ? `\n---\nOriginal Source Values:\n${Object.entries(record.rawSourceData).map(([k, v]) => `${k}: ${v}`).join("\n")}`
      : "";

    const incomingCarrierPolicyNo = (data as any).carrierPolicyNo ? String((data as any).carrierPolicyNo).trim() : "";
    const incomingPolicyNumber = data.policyNumber ? String(data.policyNumber).trim() : incomingCarrierPolicyNo;
    let policyNumber = incomingPolicyNumber;
    let nextSeqToPersist = null;

    if (!policyNumber || session.assignPolicyNumbers) {
      const numberingCtx = await getPolicyNumberingContext(session.id);
      const currentSeq = numberingCtx.nextSeq++;
      const { generated } = generateForSeries(
        { ...numberingCtx.series, nextNumber: currentSeq },
        numberingCtx.regionCode,
        new Date()
      );
      policyNumber = generated;
      nextSeqToPersist = numberingCtx.nextSeq;
    }

    const premiumAmount = Number(data.premium || (data as any).premiumAmount || (data as any).grossPremium || 0);
    const grossPrem = (data as any).grossPremium != null && !isNaN(Number((data as any).grossPremium))
      ? Number((data as any).grossPremium)
      : premiumAmount;
    const netPrem = (data as any).netPremium != null && !isNaN(Number((data as any).netPremium))
      ? Number((data as any).netPremium)
      : premiumAmount;
    const explicitCommAmt = (data as any).commissionAmt != null && !isNaN(Number((data as any).commissionAmt))
      ? Number((data as any).commissionAmt)
      : null;
    let commRate = (data as any).commissionRate !== undefined && (data as any).commissionRate !== null && !isNaN(Number((data as any).commissionRate)) ? Number((data as any).commissionRate) : null;
    if (commRate === null && explicitCommAmt !== null && premiumAmount > 0) {
      commRate = Math.round((explicitCommAmt / premiumAmount) * 10000) / 100;
    }
    const commissionAmt = explicitCommAmt !== null
      ? explicitCommAmt
      : ((commRate !== null && premiumAmount > 0) ? (premiumAmount * commRate) / 100 : 0);

    // Check if policy already exists with this policy number to avoid SQLite UNIQUE constraint crashes
    if (policyNumber) {
      if (!sessionPolicyNumberMapCache || sessionPolicyNumberMapCache.sessionId !== session.id) {
        const existingRows = await db.select({ id: policies.id, policyNumber: policies.policyNumber }).from(policies);
        const map = new Map<string, string>();
        for (const p of existingRows) {
          if (p.policyNumber) map.set(p.policyNumber.trim().toLowerCase(), p.id);
        }
        sessionPolicyNumberMapCache = { sessionId: session.id, policyNumberMap: map };
      }

      const existingPolicyId = sessionPolicyNumberMapCache.policyNumberMap.get(policyNumber.trim().toLowerCase());
      if (existingPolicyId) {
        if (String(session.duplicateStrategy || "").toUpperCase() === "SKIP") {
          return { id: existingPolicyId };
        }
        await policyLane.updateRecord(existingPolicyId, data, session, record);
        return { id: existingPolicyId };
      }
    }

    const taxAmt = (data as any).taxAmount != null && !isNaN(Number((data as any).taxAmount))
      ? Number((data as any).taxAmount)
      : (data.tax != null && !isNaN(Number(data.tax)) ? Number(data.tax) : 0);
    const totalDueVal = (data as any).totalDue != null && !isNaN(Number((data as any).totalDue))
      ? Number((data as any).totalDue)
      : (grossPrem + taxAmt);
    const handlerVal = (data as any).policyHandler || record.rawSourceData?.["Assigned To"] || record.rawSourceData?.["Assigned To  "] || null;
    const interestInsuredVal = record.rawSourceData?.["Policy Insured Description"] || null;
    const carrierVal = (data as any).carrier || (data as any).insurer || (data as any).insurerName || record.rawSourceData?.["Insurer"] || record.rawSourceData?.["Carrier"] || null;
    const clientNameVal = (data as any).clientName || (data as any).name || (data as any).insuredName || (data as any).billingEntity || record.rawSourceData?.["insured_name/billing entity"] || record.rawSourceData?.["insured_name"] || record.rawSourceData?.["Policy Holder"] || data.clientReference || record.rawSourceData?.["Client Name"] || record.rawSourceData?.["Insured Name"] || null;

    const newPolicy = {
      id: (data as any)._id || crypto.randomUUID(),
      clientId,
      policyNumber,
      policyNo: policyNumber,
      carrierPolicyNo: incomingCarrierPolicyNo || incomingPolicyNumber || policyNumber,
      policyHandler: handlerVal,
      carrier: carrierVal,
      insurer: carrierVal,
      insurerName: carrierVal,
      policyType: data.lineOfBusiness || data.policyType || "General",
      planName: data.planName || null,
      clientName: clientNameVal,
      premium: premiumAmount || 0,
      premiumAmount: premiumAmount || 0,
      grossPremium: grossPrem || 0,
      netPremium: netPrem || 0,
      commissionRate: commRate,
      commissionAmt: commissionAmt || 0,
      taxAmount: taxAmt || 0,
      totalDue: totalDueVal || 0,
      endorsementNo: (data as any).endorsementNo || record.rawSourceData?.["endorsement_no"] || null,
      coverNoteNo: (data as any).coverNoteNo || record.rawSourceData?.["cover_note_no"] || null,
      interestInsured: interestInsuredVal,
      sumInsured: data.sumInsured ? Number(data.sumInsured) : 0,
      effectiveDate: data.effectiveDate || data.startDate,
      startDate: data.startDate || data.effectiveDate,
      expiryDate: data.expiryDate,
      status: (() => {
        const validPolicyStatuses = ["Active", "Lapsed", "Expired", "Pending", "Renewed", "Cancelled", "Inactive"];
        const rawStatus = String(data.status || "").trim();
        const isSettledOrClaim = ["settled", "paid", "remitted", "closed", "approved", "rejected", "reconciled"].includes(rawStatus.toLowerCase());
        const matched = validPolicyStatuses.find(s => s.toLowerCase() === rawStatus.toLowerCase());
        
        const nowMs = Date.now();
        const expDateStr = data.expiryDate || (data as any).endDate;
        const expiryMs = expDateStr ? new Date(expDateStr).getTime() : null;
        const isPastExpiry = expiryMs && !isNaN(expiryMs) && expiryMs < nowMs;

        if (matched && matched.toLowerCase() !== "active") {
          return matched;
        }
        if (isPastExpiry) {
          return "Lapsed";
        }
        return (!rawStatus || isSettledOrClaim || !matched) ? "Active" : matched;
      })(),
      sourceRecordId: data.sourceRecordId || incomingCarrierPolicyNo || incomingPolicyNumber || policyNumber,
      sourceSystem: session.sourceSystem,
      importSessionId: session.id,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      data: JSON.stringify({
        importSessionId: session.id,
        sourceRowHash: record.sourceRowHash,
        carrierPolicyNo: incomingCarrierPolicyNo || incomingPolicyNumber || null,
        legacyPolicyNumber: incomingCarrierPolicyNo || incomingPolicyNumber || null,
        originalPolicyNumber: incomingCarrierPolicyNo || incomingPolicyNumber || null,
        sourceRecordId: data.sourceRecordId || incomingCarrierPolicyNo || incomingPolicyNumber || null,
        commissionRate: commRate,
        commissionAmount: commissionAmt,
        taxAmount: taxAmt,
        totalDue: totalDueVal,
        policyHandler: handlerVal,
        currency: (data as any).currency || record.rawSourceData?.["Policy Currency"] || record.rawSourceData?.[" Policy Currency "] || null,
        endorsementNo: (data as any).endorsementNo || record.rawSourceData?.["endorsement_no"] || null,
        endorsementDate: (data as any).endorsementDate || record.rawSourceData?.["endorsement_date"] || null,
        coverNoteNo: (data as any).coverNoteNo || record.rawSourceData?.["cover_note_no"] || null,
        vehicleNumber: (data as any).vehicleNumber || record.rawSourceData?.["vehicle_number"] || null,
        billingDate: (data as any).billingDate || record.rawSourceData?.["billing_date"] || record.rawSourceData?.["Billing Date"] || null,
        billingEntity: (data as any).billingEntity || record.rawSourceData?.["Billing Entity"] || record.rawSourceData?.["insured_name/billing entity"] || null,
        documentNumber: (data as any).documentNumber || record.rawSourceData?.["document_number"] || record.rawSourceData?.["doc_ref"] || record.rawSourceData?.["Insurer Tax Invoice No"] || null,
        policyIssueDate: (data as any).policyIssueDate || record.rawSourceData?.["policy_date"] || record.rawSourceData?.["Policy Issue Date"] || null,
        taxRate: (data as any).taxRate != null ? (data as any).taxRate : (record.rawSourceData?.["gst_rate"] || record.rawSourceData?.["GST (%)"] || null),
        stampFee: (data as any).stampFee != null ? (data as any).stampFee : (record.rawSourceData?.["stamp_fee"] || null),
        remarks: (data as any).remarks || record.rawSourceData?.["remarks"] || record.rawSourceData?.["detail_description"] || null,
        issueDate: (data as any).policyIssueDate || record.rawSourceData?.["policy_date"] || record.rawSourceData?.["Policy Issue Date"] || null,
        cdnDate: record.rawSourceData?.["CDN Date"] || null,
        transactionType: record.rawSourceData?.["Business Type"] || record.rawSourceData?.["Process type"] || null,
        insurerTaxInvoiceNo: record.rawSourceData?.["Insurer Tax Invoice No"] || (data as any).documentNumber || null,
        policyNature: record.rawSourceData?.["Policy Nature"] || null,
        previousPolicyNo: (data as any).previousPolicyNo || record.rawSourceData?.["Previous Policy No"] || null,
        gstPercent: (data as any).taxRate || record.rawSourceData?.["GST (%)"] || record.rawSourceData?.["gst_rate"] || null,
        branch: record.rawSourceData?.["Branch Details"] || null,
        issuingEntity: record.rawSourceData?.["Entity"] || null,
        quantity: record.rawSourceData?.["Quantity"] || null,
        notes: (data.notes || (data as any).remarks || "") + (record.rawSourceData?.["Description"] ? `\n${record.rawSourceData["Description"]}` : "") + (record.rawSourceData?.["remarks"] ? `\n${record.rawSourceData["remarks"]}` : "") + originalText,
        _originalValues: (data as any)._originalValues,
        _meta: (data as any)._meta,
        _rawExtra: record.rawSourceData
      })
    };
    const res = await db.insert(policies).values(newPolicy).returning({ id: policies.id });
    if (!res || res.length === 0 || !res[0].id) {
      throw new Error(`Policy execute failed: inserted policy row missing after insert. Result shape: ${JSON.stringify(res)}`);
    }

    if (nextSeqToPersist) {
      try {
        await persistDocumentNumberAdvance({ nextNumber: nextSeqToPersist }, "policyLane.insertRecord");
      } catch (err) {
        console.warn("[policyLane] failed to persist numbering advance", err);
      }
    }

    if (sessionPolicyNumberMapCache && sessionPolicyNumberMapCache.sessionId === session.id && policyNumber) {
      sessionPolicyNumberMapCache.policyNumberMap.set(policyNumber.trim().toLowerCase(), res[0].id);
    }

    return { id: res[0].id };
  },
  insertBatch: async (items, session) => {
    const db = getDb();
    if (!items || items.length === 0) return [];

    if (!sessionClientLookupCache || sessionClientLookupCache.sessionId !== session.id) {
      const allClients = await db.select({ id: clients.id, name: clients.name, clientNumber: clients.clientNumber, sourceRecordId: clients.sourceRecordId }).from(clients);
      const map = new Map<string, string>();
      for (const c of allClients) {
        if (c.id) map.set(c.id, c.id);
        if (c.sourceRecordId) map.set(c.sourceRecordId.trim().toLowerCase(), c.id);
        if (c.clientNumber) map.set(c.clientNumber.trim().toLowerCase(), c.id);
        if (c.name) {
          const trimmed = c.name.trim().toLowerCase();
          map.set(trimmed, c.id);
          map.set(trimmed.replace(/[^a-z0-9]/g, ""), c.id);
        }
      }
      sessionClientLookupCache = { sessionId: session.id, lookupMap: map };
    }

    if (!sessionPolicyNumberMapCache || sessionPolicyNumberMapCache.sessionId !== session.id) {
      const existingRows = await db.select({ id: policies.id, policyNumber: policies.policyNumber }).from(policies);
      const map = new Map<string, string>();
      for (const p of existingRows) {
        if (p.policyNumber) map.set(p.policyNumber.trim().toLowerCase(), p.id);
      }
      sessionPolicyNumberMapCache = { sessionId: session.id, policyNumberMap: map };
    }

    const numberingCtx = (session.assignPolicyNumbers) ? await getPolicyNumberingContext(session.id) : null;
    let nextSeqToPersist = null;
    const policyRowsToInsert: any[] = [];

    for (const item of items) {
      const data = item.data;
      const record = item.record;

      let clientId = (data as any)._resolvedClientId || null;
      if (!clientId) {
        const lookupKeys = [
          data.clientSourceId,
          data.clientReference,
          data.insuredName,
          (data as any).clientName
        ].filter(Boolean) as string[];

        for (const k of lookupKeys) {
          const trimmed = k.trim().toLowerCase();
          const normK = trimmed.replace(/[^a-z0-9]/g, "");
          const matched = sessionClientLookupCache.lookupMap.get(k) ||
                          sessionClientLookupCache.lookupMap.get(trimmed) ||
                          sessionClientLookupCache.lookupMap.get(normK);
          if (matched) {
            clientId = matched;
            break;
          }
        }
      }

      if (!clientId) {
        const rawName = (data as any).clientName || 
                        data.insuredName || 
                        record?.rawSourceData?.["insured_name/billing entity"] || 
                        record?.rawSourceData?.["insured_name"] || 
                        record?.rawSourceData?.["Policy Holder"] || 
                        record?.rawSourceData?.["Client Name"] || 
                        record?.rawSourceData?.["policy holder name"] || 
                        null;
        const isRawNumeric = rawName && /^\d+$/.test(String(rawName).trim());
        const clientName = (!isRawNumeric && rawName) 
          ? String(rawName).trim() 
          : String(
              record?.rawSourceData?.["insured_name/billing entity"] || 
              record?.rawSourceData?.["insured_name"] || 
              record?.rawSourceData?.["Policy Holder"] || 
              record?.rawSourceData?.["Client Name"] || 
              data.clientReference || 
              data.clientSourceId || 
              "General Insured"
            ).trim();

        const newClientId = crypto.randomUUID();
        const clientNumCtx = await getClientNumberingContext(session.id);
        const clientSeq = clientNumCtx.nextSeq++;
        const { generated: generatedClientNum } = generateForSeries(
          { ...clientNumCtx.series, nextNumber: clientSeq },
          clientNumCtx.regionCode,
          new Date()
        );
        const isCommercial = /sdn\s*bhd|pte\s*ltd|llc|inc|corp|ltd|enterprise|services|solutions|technologies|engineering|trading|logistics|holdings|group|bhd/i.test(clientName);
        await db.insert(clients).values({
          id: newClientId,
          clientNumber: generatedClientNum,
          name: clientName,
          clientType: isCommercial ? "Commercial" : "Personal",
          status: "Active",
          sourceRecordId: data.clientSourceId || data.clientReference || clientName,
          sourceSystem: session.sourceSystem || "policy_auto_provision",
          data: JSON.stringify({
            autoCreatedFromPolicy: true,
            policyNumber: data.policyNumber,
            clientType: isCommercial ? "Commercial" : "Personal"
          })
        });
        clientId = newClientId;
        try {
          await persistDocumentNumberAdvance({ nextNumber: clientNumCtx.nextSeq }, "policyLane.autoProvisionBatch");
        } catch (_) {}
        if (sessionClientLookupCache) {
          sessionClientLookupCache.lookupMap.set(newClientId, newClientId);
          const trimmed = clientName.trim().toLowerCase();
          sessionClientLookupCache.lookupMap.set(trimmed, newClientId);
          sessionClientLookupCache.lookupMap.set(trimmed.replace(/[^a-z0-9]/g, ""), newClientId);
        }
      }

      const incomingCarrierPolicyNo = (data as any).carrierPolicyNo ? String((data as any).carrierPolicyNo).trim() : "";
      const incomingPolicyNumber = data.policyNumber ? String(data.policyNumber).trim() : incomingCarrierPolicyNo;
      let policyNumber = incomingPolicyNumber;

      if ((!policyNumber || session.assignPolicyNumbers) && numberingCtx) {
        const currentSeq = numberingCtx.nextSeq++;
        const { generated } = generateForSeries(
          { ...numberingCtx.series, nextNumber: currentSeq },
          numberingCtx.regionCode,
          new Date()
        );
        policyNumber = generated;
        nextSeqToPersist = numberingCtx.nextSeq;
      }

      const premiumAmount = Number(data.premium || (data as any).premiumAmount || (data as any).grossPremium || 0);
      const grossPrem = (data as any).grossPremium != null && !isNaN(Number((data as any).grossPremium))
        ? Number((data as any).grossPremium)
        : premiumAmount;
      const netPrem = (data as any).netPremium != null && !isNaN(Number((data as any).netPremium))
        ? Number((data as any).netPremium)
        : premiumAmount;
      const rawCommAmt = (data as any).commissionAmt ?? (data as any).commissionAmount;
      const commRate = (data as any).commissionRate !== undefined && (data as any).commissionRate !== null && !isNaN(Number((data as any).commissionRate)) ? Number((data as any).commissionRate) : null;
      const commissionAmt = (rawCommAmt !== undefined && rawCommAmt !== null && !isNaN(Number(rawCommAmt)))
        ? Number(rawCommAmt)
        : ((commRate !== null && premiumAmount > 0) ? (premiumAmount * commRate) / 100 : 0);

      const taxAmt = (data as any).taxAmount != null && !isNaN(Number((data as any).taxAmount))
        ? Number((data as any).taxAmount)
        : (data.tax != null && !isNaN(Number(data.tax)) ? Number(data.tax) : 0);
      const totalDueVal = (data as any).totalDue != null && !isNaN(Number((data as any).totalDue))
        ? Number((data as any).totalDue)
        : (grossPrem + taxAmt);
      const handlerVal = (data as any).policyHandler || record?.rawSourceData?.["Assigned To"] || record?.rawSourceData?.["Assigned To  "] || null;
      const carrierVal = data.insurer || data.insurerName || (data as any).carrier;
      const clientNameVal = (data as any).clientName || (data as any).name || (data as any).insuredName || (data as any).billingEntity || record?.rawSourceData?.["insured_name/billing entity"] || record?.rawSourceData?.["insured_name"] || record?.rawSourceData?.["Policy Holder"] || data.clientReference || record?.rawSourceData?.["Client Name"] || record?.rawSourceData?.["Insured Name"] || null;

      const id = (data as any)._id || crypto.randomUUID();
      (data as any)._id = id;

      const originalText = (record?.rawSourceData && typeof record.rawSourceData === "object") 
        ? `\n---\nOriginal Source Values:\n${Object.entries(record.rawSourceData).map(([k, v]) => `${k}: ${v}`).join("\n")}`
        : "";

      policyRowsToInsert.push({
        id,
        clientId: clientId || null,
        policyNumber: policyNumber || `POL-IMPORT-${id.slice(0, 8)}`,
        policyNo: policyNumber || `POL-IMPORT-${id.slice(0, 8)}`,
        carrierPolicyNo: incomingCarrierPolicyNo || incomingPolicyNumber || policyNumber,
        carrier: carrierVal,
        insurer: carrierVal,
        insurerName: carrierVal,
        policyType: data.lineOfBusiness || data.policyType || "General",
        planName: data.planName || null,
        clientName: clientNameVal,
        insuredName: clientNameVal,
        premium: premiumAmount,
        premiumAmount: premiumAmount,
        grossPremium: grossPrem,
        netPremium: netPrem,
        taxAmount: taxAmt,
        totalDue: totalDueVal,
        policyHandler: handlerVal,
        commissionRate: commRate,
        commissionAmt: commissionAmt,
        endorsementNo: (data as any).endorsementNo || record?.rawSourceData?.["endorsement_no"] || null,
        coverNoteNo: (data as any).coverNoteNo || record?.rawSourceData?.["cover_note_no"] || null,
        interestInsured: (data as any).interestInsured || (data as any).vehicleNumber || record?.rawSourceData?.["vehicle_number"] || null,
        sumInsured: data.sumInsured ? Number(data.sumInsured) : null,
        effectiveDate: data.effectiveDate,
        startDate: data.startDate || data.effectiveDate,
        expiryDate: data.expiryDate,
        status: (() => {
          const validPolicyStatuses = ["Active", "Lapsed", "Expired", "Pending", "Renewed", "Cancelled", "Inactive"];
          const rawStatus = String(data.status || "").trim();
          const isSettledOrClaim = ["settled", "paid", "remitted", "closed", "approved", "rejected", "reconciled"].includes(rawStatus.toLowerCase());
          const matched = validPolicyStatuses.find(s => s.toLowerCase() === rawStatus.toLowerCase());
          const nowMs = Date.now();
          const expDateStr = data.expiryDate || (data as any).endDate;
          const expiryMs = expDateStr ? new Date(expDateStr).getTime() : null;
          const isPastExpiry = expiryMs && !isNaN(expiryMs) && expiryMs < nowMs;

          if (matched && matched.toLowerCase() !== "active") {
            return matched;
          }
          if (isPastExpiry) {
            return "Lapsed";
          }
          return (!rawStatus || isSettledOrClaim || !matched) ? "Active" : matched;
        })(),
        sourceRecordId: data.sourceRecordId || incomingCarrierPolicyNo || incomingPolicyNumber || policyNumber,
        sourceSystem: session.sourceSystem,
        importSessionId: session.id,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        data: JSON.stringify({
          importSessionId: session.id,
          sourceRowHash: record?.sourceRowHash,
          carrierPolicyNo: incomingCarrierPolicyNo || incomingPolicyNumber || null,
          legacyPolicyNumber: incomingCarrierPolicyNo || incomingPolicyNumber || null,
          originalPolicyNumber: incomingCarrierPolicyNo || incomingPolicyNumber || null,
          sourceRecordId: data.sourceRecordId || incomingCarrierPolicyNo || incomingPolicyNumber || null,
          commissionRate: commRate,
          commissionAmount: commissionAmt,
          taxAmount: taxAmt,
          totalDue: totalDueVal,
          policyHandler: handlerVal,
          currency: (data as any).currency || record?.rawSourceData?.["Policy Currency"] || record?.rawSourceData?.[" Policy Currency "] || null,
          endorsementNo: (data as any).endorsementNo || record?.rawSourceData?.["endorsement_no"] || null,
          endorsementDate: (data as any).endorsementDate || record?.rawSourceData?.["endorsement_date"] || null,
          coverNoteNo: (data as any).coverNoteNo || record?.rawSourceData?.["cover_note_no"] || null,
          vehicleNumber: (data as any).vehicleNumber || record?.rawSourceData?.["vehicle_number"] || null,
          billingDate: (data as any).billingDate || record?.rawSourceData?.["billing_date"] || record?.rawSourceData?.["Billing Date"] || record?.rawSourceData?.["Billing Date - Add"] || null,
          billingEntity: (data as any).billingEntity || record?.rawSourceData?.["Billing Entity"] || record?.rawSourceData?.["insured_name/billing entity"] || null,
          documentNumber: (data as any).documentNumber || record?.rawSourceData?.["document_number"] || record?.rawSourceData?.["doc_ref"] || record?.rawSourceData?.["Insurer Tax Invoice No"] || null,
          policyIssueDate: (data as any).policyIssueDate || record?.rawSourceData?.["policy_date"] || record?.rawSourceData?.["Policy Issue Date"] || record?.rawSourceData?.["Policy Issue Date\u00a0\u00a0"] || null,
          taxRate: (data as any).taxRate != null ? (data as any).taxRate : (record?.rawSourceData?.["gst_rate"] || record?.rawSourceData?.["GST (%)"] || null),
          stampFee: (data as any).stampFee != null ? (data as any).stampFee : (record?.rawSourceData?.["stamp_fee"] || null),
          remarks: (data as any).remarks || record?.rawSourceData?.["remarks"] || record?.rawSourceData?.["detail_description"] || record?.rawSourceData?.["Detail Description"] || null,
          issueDate: (data as any).policyIssueDate || record?.rawSourceData?.["policy_date"] || record?.rawSourceData?.["Policy Issue Date"] || record?.rawSourceData?.["Policy Issue Date\u00a0\u00a0"] || null,
          cdnDate: record?.rawSourceData?.["CDN Date"] || null,
          transactionType: record?.rawSourceData?.["Business Type"] || record?.rawSourceData?.["Process type"] || null,
          insurerTaxInvoiceNo: record?.rawSourceData?.["Insurer Tax Invoice No"] || (data as any).documentNumber || null,
          policyNature: record?.rawSourceData?.["Policy Nature"] || null,
          previousPolicyNo: (data as any).previousPolicyNo || record?.rawSourceData?.["Previous Policy No"] || null,
          gstPercent: (data as any).taxRate || record?.rawSourceData?.["GST (%)"] || record?.rawSourceData?.["gst_rate"] || null,
          branch: record?.rawSourceData?.["Branch Details"] || null,
          issuingEntity: record?.rawSourceData?.["Entity"] || null,
          quantity: record?.rawSourceData?.["Quantity"] || null,
          notes: (data.notes || (data as any).remarks || "") + (record?.rawSourceData?.["Description"] ? `\n${record.rawSourceData["Description"]}` : "") + (record?.rawSourceData?.["remarks"] ? `\n${record.rawSourceData["remarks"]}` : "") + originalText,
          _originalValues: (data as any)._originalValues,
          _meta: (data as any)._meta,
          _rawExtra: record?.rawSourceData
        })
      });

      if (sessionPolicyNumberMapCache && policyNumber) {
        sessionPolicyNumberMapCache.policyNumberMap.set(policyNumber.trim().toLowerCase(), id);
      }
    }

    const res = await db.insert(policies).values(policyRowsToInsert).returning({ id: policies.id });

    if (nextSeqToPersist) {
      try {
        await persistDocumentNumberAdvance({ nextNumber: nextSeqToPersist }, "policyLane.insertBatch");
      } catch (err) {
        console.warn("[policyLane] failed to persist numbering advance", err);
      }
    }

    return res.map(r => ({ id: r.id }));
  },
  updateRecord: async (id, data, session, record) => {
    const db = getDb();
    const premiumAmount = Number(data.premium || (data as any).premiumAmount || (data as any).grossPremium || 0);
    const rawCommAmt = (data as any).commissionAmt ?? (data as any).commissionAmount;
    const commRate = (data as any).commissionRate !== undefined && (data as any).commissionRate !== null && !isNaN(Number((data as any).commissionRate)) ? Number((data as any).commissionRate) : null;
    const commissionAmt = (rawCommAmt !== undefined && rawCommAmt !== null && !isNaN(Number(rawCommAmt)))
      ? Number(rawCommAmt)
      : ((commRate !== null && premiumAmount > 0) ? (premiumAmount * commRate) / 100 : 0);

    const carrierVal = data.insurer || data.insurerName || (data as any).carrier;
    const clientNameVal = (data as any).clientName || data.insuredName || data.clientReference;

    // Detect if this duplicate row represents an endorsement, return premium credit note, or mid-term debit note
    const docNum = (data as any).documentNumber || record?.rawSourceData?.["document_number"] || record?.rawSourceData?.["doc_ref"] || null;
    const rawEndNo = (data as any).endorsementNo || record?.rawSourceData?.["endorsement_no"] || null;
    const incomingAmt = Number((data as any).grossPremium != null ? (data as any).grossPremium : premiumAmount);
    const isEndorsementOrAdjustment = rawEndNo != null || incomingAmt < 0 || (docNum && incomingAmt !== 0);

    if (isEndorsementOrAdjustment) {
      try {
        const endNo = rawEndNo ? String(rawEndNo) : (docNum ? `DOC-${docNum}` : `ADJ-${new Date().toISOString().slice(0, 10)}`);
        await db.insert(policyEndorsements).values({
          id: crypto.randomUUID(),
          policyId: id,
          endorsementNo: endNo,
          endorsementType: incomingAmt < 0 ? "Return Premium" : "Additional Premium",
          effectiveDate: data.effectiveDate || (data as any).startDate || new Date().toISOString().slice(0, 10),
          additionalPremium: incomingAmt > 0 ? incomingAmt : 0,
          returnPremium: incomingAmt < 0 ? Math.abs(incomingAmt) : 0,
          totalDue: incomingAmt,
          reason: (data as any).remarks || record?.rawSourceData?.["remarks"] || record?.rawSourceData?.["detail_description"] || (incomingAmt < 0 ? "Credit Note / Return Premium" : "Mid-term Endorsement"),
          notes: `Auto-recorded from source document ${docNum || 'N/A'} (Amount: ${incomingAmt})`,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      } catch (endErr) {
        console.warn("[policyLane] Endorsement recording notice:", endErr);
      }
    }

    const updatePayload: Record<string, any> = {
      carrierPolicyNo: (data as any).carrierPolicyNo || (data.policyNumber ? String(data.policyNumber).trim() : undefined),
      carrier: carrierVal || undefined,
      insurer: carrierVal || undefined,
      insurerName: carrierVal || undefined,
      clientName: clientNameVal || undefined,
      policyType: data.lineOfBusiness || data.policyType || undefined,
      planName: data.planName || undefined,
      // Protect the base policy contract: NEVER overwrite a positive policy premium with a negative return premium or zero endorsement
      premium: incomingAmt > 0 ? incomingAmt : undefined,
      premiumAmount: incomingAmt > 0 ? incomingAmt : undefined,
      grossPremium: incomingAmt > 0 ? incomingAmt : undefined,
      netPremium: (data as any).netPremium != null && Number((data as any).netPremium) > 0 ? Number((data as any).netPremium) : (incomingAmt > 0 ? incomingAmt : undefined),
      commissionRate: commRate !== null ? commRate : undefined,
      commissionAmt: commissionAmt > 0 ? commissionAmt : undefined,
      endorsementNo: (data as any).endorsementNo || record?.rawSourceData?.["endorsement_no"] || undefined,
      coverNoteNo: (data as any).coverNoteNo || record?.rawSourceData?.["cover_note_no"] || undefined,
      interestInsured: (data as any).interestInsured || (data as any).vehicleNumber || record?.rawSourceData?.["vehicle_number"] || undefined,
      sumInsured: data.sumInsured ? Number(data.sumInsured) : undefined,
      effectiveDate: data.effectiveDate || (data as any).startDate || undefined,
      startDate: (data as any).startDate || data.effectiveDate || undefined,
      expiryDate: data.expiryDate || (data as any).endDate || undefined,
      status: (() => {
        const validPolicyStatuses = ["Active", "Lapsed", "Expired", "Pending", "Renewed", "Cancelled", "Inactive"];
        const rawStatus = String(data.status || "").trim();
        const isSettledOrClaim = ["settled", "paid", "remitted", "closed", "approved", "rejected", "reconciled"].includes(rawStatus.toLowerCase());
        const matched = validPolicyStatuses.find(s => s.toLowerCase() === rawStatus.toLowerCase());
        const nowMs = Date.now();
        const expDateStr = data.expiryDate || (data as any).endDate;
        const expiryMs = expDateStr ? new Date(expDateStr).getTime() : null;
        const isPastExpiry = expiryMs && !isNaN(expiryMs) && expiryMs < nowMs;

        if (matched && matched.toLowerCase() !== "active") {
          return matched;
        }
        if (isPastExpiry) {
          return "Lapsed";
        }
        return (!rawStatus || isSettledOrClaim || !matched) ? "Active" : matched;
      })(),
      updatedAt: new Date().toISOString()
    };

    if (record?.rawSourceData) {
      updatePayload.data = JSON.stringify({
        importSessionId: session.id,
        sourceRowHash: record.sourceRowHash,
        commissionRate: commRate,
        commissionAmount: commissionAmt,
        endorsementNo: (data as any).endorsementNo || record?.rawSourceData?.["endorsement_no"] || null,
        endorsementDate: (data as any).endorsementDate || record?.rawSourceData?.["endorsement_date"] || null,
        coverNoteNo: (data as any).coverNoteNo || record?.rawSourceData?.["cover_note_no"] || null,
        vehicleNumber: (data as any).vehicleNumber || record?.rawSourceData?.["vehicle_number"] || null,
        billingDate: (data as any).billingDate || record?.rawSourceData?.["billing_date"] || record?.rawSourceData?.["Billing Date"] || record?.rawSourceData?.["Billing Date - Add"] || null,
        billingEntity: (data as any).billingEntity || record?.rawSourceData?.["Billing Entity"] || record?.rawSourceData?.["insured_name/billing entity"] || null,
        documentNumber: (data as any).documentNumber || record?.rawSourceData?.["document_number"] || record?.rawSourceData?.["doc_ref"] || record?.rawSourceData?.["Insurer Tax Invoice No"] || null,
        policyIssueDate: (data as any).policyIssueDate || record?.rawSourceData?.["policy_date"] || record?.rawSourceData?.["Policy Issue Date"] || null,
        remarks: (data as any).remarks || record?.rawSourceData?.["remarks"] || record?.rawSourceData?.["detail_description"] || record?.rawSourceData?.["Detail Description"] || null,
        notes: (data.notes || (data as any).remarks || "") + `\n---\nUpdated from Source:\n${Object.entries(record.rawSourceData).map(([k, v]) => `${k}: ${v}`).join("\n")}`,
        _originalValues: (data as any)._originalValues,
        _meta: (data as any)._meta,
        _rawExtra: record.rawSourceData
      });
    }

    await db.update(policies).set(updatePayload).where(eq(policies.id, id));
  },
  executeImport: async function (session, buckets, strategy, onProgress) {
    sessionPolicyNumberingCache = null;
    sessionClientLookupCache = null;
    sessionPolicyNumberMapCache = null;
    return await executeGenericImport(session, this, buckets, strategy, onProgress);
  },
  undoSession: async (sessionId) => {
    const db = getDb();
    const toDelete = await db.select().from(policies).where(eq(policies.importSessionId, sessionId));
    if (toDelete.length > 0) {
      await db.delete(policies).where(eq(policies.importSessionId, sessionId));
    }
    return { deletedCount: toDelete.length };
  }
};
