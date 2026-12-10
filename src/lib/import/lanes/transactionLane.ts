import { MigrationLane } from "../core/registry";
import { ImportTransactionSchema, ImportTransactionData } from "../validators/transactionSchema";
import { normalizeTransactionRecord } from "../core/normalization";
import { matchTransaction } from "../executors/duplicateMatching";
import { executeGenericImport } from "../executors/genericExecutor";
import { transactionProfile } from "../profiles/transactionProfile";
import { getDb } from "../../../db";
import { transactions, policies, clients } from "../../../db/schema";
import { eq } from "drizzle-orm";

export const TransactionLane: MigrationLane<ImportTransactionData> = {
  entityType: "Transaction",
  mappingProfile: transactionProfile,
  schema: ImportTransactionSchema,
  normalizeRecord: normalizeTransactionRecord,
  matchDuplicate: matchTransaction,
  fetchExistingRecords: async () => {
    const db = getDb();
    const rows = await db.select({
      id: transactions.id,
      sourceRecordId: transactions.sourceRecordId,
      type: transactions.type,
      policyId: transactions.policyId,
      policyNumber: policies.policyNumber,
      policySourceId: policies.sourceRecordId
    })
    .from(transactions)
    .leftJoin(policies, eq(transactions.policyId, policies.id));
    return rows;
  },
  insertRecord: async (data, session, record) => {
    const db = getDb();
    
    let policyId = (data as any)._resolvedPolicyId || null;
    let clientId = (data as any)._resolvedClientId || null;
    let matchedPolicyNumber: string | null = null;
    let matchedClientName: string | null = data.clientName || null;
    let matchedCarrier: string | null = null;
    let matchedPolicyType: string | null = null;

    // 1. Resolve Policy (search by policyNumber, policySourceId, and reference across id, policyNumber, and sourceRecordId)
    if (!policyId) {
      const allPolicies = await db.select({
        id: policies.id,
        policyNumber: policies.policyNumber,
        carrierPolicyNo: policies.carrierPolicyNo,
        sourceRecordId: policies.sourceRecordId,
        clientId: policies.clientId,
        clientName: policies.clientName,
        carrier: policies.carrier,
        policyType: policies.policyType,
        data: policies.data
      }).from(policies);

      const searchPolicyKeys = [
        data.policyNumber,
        data.policySourceId,
      ].filter(Boolean) as string[];

      for (const k of searchPolicyKeys) {
        const trimmed = k.trim().toLowerCase();
        const cleanK = trimmed.replace(/[^a-z0-9]/g, "");
        if (!trimmed) continue;

        const matched = allPolicies.find(p => {
          let extra: any = {};
          try { extra = typeof p.data === "string" ? JSON.parse(p.data) : (p.data || {}); } catch (_) {}
          const legacyNum = String(p.carrierPolicyNo || extra.legacyPolicyNumber || extra.carrierPolicyNo || extra.originalPolicyNumber || extra.sourcePolicyNumber || "").trim().toLowerCase();
          const cleanLegacy = legacyNum.replace(/[^a-z0-9]/g, "");

          return p.id === k ||
            (p.policyNumber && p.policyNumber.trim().toLowerCase() === trimmed) ||
            (p.policyNumber && p.policyNumber.trim().toLowerCase().replace(/[^a-z0-9]/g, "") === cleanK) ||
            (p.carrierPolicyNo && p.carrierPolicyNo.trim().toLowerCase() === trimmed) ||
            (p.carrierPolicyNo && p.carrierPolicyNo.trim().toLowerCase().replace(/[^a-z0-9]/g, "") === cleanK) ||
            (p.sourceRecordId && p.sourceRecordId.trim().toLowerCase() === trimmed) ||
            (p.sourceRecordId && p.sourceRecordId.trim().toLowerCase().replace(/[^a-z0-9]/g, "") === cleanK) ||
            (legacyNum !== "" && legacyNum === trimmed) ||
            (cleanLegacy !== "" && cleanLegacy === cleanK);
        });

        if (matched) {
          policyId = matched.id;
          matchedPolicyNumber = matched.policyNumber;
          matchedCarrier = matched.carrier || null;
          matchedPolicyType = matched.policyType || null;
          if (!clientId && matched.clientId) {
            clientId = matched.clientId;
          }
          if (!matchedClientName && matched.clientName) {
            matchedClientName = matched.clientName;
          }
          break;
        }
      }
    }

    // 2. Resolve Client (search across id, sourceRecordId, and client name)
    if (!clientId) {
      const allClients = await db.select({
        id: clients.id,
        name: clients.name,
        sourceRecordId: clients.sourceRecordId
      }).from(clients);

      const searchClientKeys = [
        data.clientSourceId,
        data.clientReference,
        data.clientName
      ].filter(Boolean) as string[];

      for (const k of searchClientKeys) {
        const trimmed = k.trim().toLowerCase();
        const cleanK = trimmed.replace(/[^a-z0-9]/g, "");
        if (!trimmed) continue;

        const matched = allClients.find(c =>
          c.id === k ||
          (c.sourceRecordId && c.sourceRecordId.trim().toLowerCase() === trimmed) ||
          (c.sourceRecordId && c.sourceRecordId.trim().toLowerCase().replace(/[^a-z0-9]/g, "") === cleanK) ||
          (c.name && c.name.trim().toLowerCase() === trimmed) ||
          (c.name && c.name.trim().toLowerCase().replace(/[^a-z0-9]/g, "") === cleanK)
        );

        if (matched) {
          clientId = matched.id;
          matchedClientName = matched.name;
          break;
        }
      }
    }

    // 3. Bidirectional link verification & fallback lookups
    if (policyId && !clientId) {
      const policyRows = await db.select({ clientId: policies.clientId, clientName: policies.clientName }).from(policies).where(eq(policies.id, policyId));
      if (policyRows.length > 0) {
        clientId = policyRows[0].clientId;
        if (!matchedClientName && policyRows[0].clientName) matchedClientName = policyRows[0].clientName;
      }
    }

    if (clientId && !matchedClientName) {
      const clientRows = await db.select({ name: clients.name }).from(clients).where(eq(clients.id, clientId));
      if (clientRows.length > 0) matchedClientName = clientRows[0].name;
    }

    // 4. Fallback: If client is resolved but policy is not, search policies belonging to this client
    if (!policyId && clientId) {
      const clientPolicies = await db.select({
        id: policies.id,
        policyNumber: policies.policyNumber,
        clientName: policies.clientName,
        carrier: policies.carrier,
        policyType: policies.policyType,
        premium: policies.premium,
        sourceRecordId: policies.sourceRecordId
      }).from(policies).where(eq(policies.clientId, clientId));

      if (clientPolicies.length > 0) {
        const txAmount = Number(data.amount || (data as any).premium || (data as any).grossPremium || 0);
        const txCarrier = (data.carrier || data.insurer || (data as any).carrierName || "").trim().toLowerCase();

        // Try match by Carrier + Amount first
        let matched = clientPolicies.find(p => {
          const pCarrier = String(p.carrier || "").toLowerCase();
          const amtMatch = txAmount > 0 && Math.abs((Number(p.premium) || 0) - txAmount) < 1.0;
          const carrierMatch = txCarrier !== "" && (pCarrier.includes(txCarrier) || txCarrier.includes(pCarrier));
          return amtMatch && carrierMatch;
        });

        // Try match by Amount only
        if (!matched && txAmount > 0) {
          matched = clientPolicies.find(p => Math.abs((Number(p.premium) || 0) - txAmount) < 1.0);
        }

        // Try match by Carrier only
        if (!matched && txCarrier !== "") {
          matched = clientPolicies.find(p => {
            const pCarrier = String(p.carrier || "").toLowerCase();
            return pCarrier.includes(txCarrier) || txCarrier.includes(pCarrier);
          });
        }

        const targetPolicy = matched || (clientPolicies.length === 1 ? clientPolicies[0] : null);
        if (targetPolicy) {
          policyId = targetPolicy.id;
          matchedPolicyNumber = targetPolicy.policyNumber;
          matchedCarrier = targetPolicy.carrier || matchedCarrier;
          matchedPolicyType = targetPolicy.policyType || matchedPolicyType;
          if (!matchedClientName && targetPolicy.clientName) matchedClientName = targetPolicy.clientName;
        }
      }
    }

    // 5. Fallback: Search across all policies if Client Name and Amount match an existing policy
    if (!policyId && (data.clientName || matchedClientName)) {
      const cName = String(matchedClientName || data.clientName).trim().toLowerCase().replace(/[^a-z0-9]/g, "");
      const txAmount = Number(data.amount || (data as any).premium || (data as any).grossPremium || 0);

      if (cName.length >= 3 && txAmount > 0) {
        const allCandidatePolicies = await db.select({
          id: policies.id,
          policyNumber: policies.policyNumber,
          clientId: policies.clientId,
          clientName: policies.clientName,
          carrier: policies.carrier,
          policyType: policies.policyType,
          premium: policies.premium,
        }).from(policies);

        const found = allCandidatePolicies.find(p => {
          const pClient = String(p.clientName || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
          const clientMatch = pClient !== "" && (pClient.includes(cName) || cName.includes(pClient));
          const amtMatch = Math.abs((Number(p.premium) || 0) - txAmount) < 1.0;
          return clientMatch && amtMatch;
        });

        if (found) {
          policyId = found.id;
          clientId = found.clientId;
          matchedPolicyNumber = found.policyNumber;
          matchedCarrier = found.carrier || matchedCarrier;
          matchedPolicyType = found.policyType || matchedPolicyType;
          if (!matchedClientName && found.clientName) matchedClientName = found.clientName;
        }
      }
    }

    // 6. Strict Rule: If no matching policy is found, REJECT the transaction. Never create fake or ghost policies!
    if (!policyId) {
      const refDesc = data.sourceRecordId || data.reference || data.policyNumber || "Row";
      const clientDesc = matchedClientName || data.clientName || "Unknown Client";
      const pNumDesc = data.policyNumber || data.policySourceId || "None";
      throw new Error(`[UNLINKED_TRANSACTION] No matching Policy found for Transaction Ref: "${refDesc}" (Client: "${clientDesc}", Policy No: "${pNumDesc}"). Please verify the policy exists before importing transactions.`);
    }

    if (policyId && !clientId) {
      const polRows = await db.select({ clientId: policies.clientId, clientName: policies.clientName }).from(policies).where(eq(policies.id, policyId));
      if (polRows.length > 0) {
        clientId = polRows[0].clientId;
        if (!matchedClientName && polRows[0].clientName) matchedClientName = polRows[0].clientName;
      }
    }

    const paymentMode = data.paymentMethod || null;
    const refNo = data.sourceRecordId || data.reference || null;
    const originalText = (record?.rawSourceData && typeof record.rawSourceData === "object") 
      ? `\n---\nOriginal Source Values:\n${Object.entries(record.rawSourceData).map(([k, v]) => `${k}: ${v}`).join("\n")}`
      : "";
    const baseNote = data.description || (data.notes ? data.notes : null);
    const cleanNote = baseNote ? (baseNote + (originalText ? originalText : "")) : (originalText ? originalText.trim() : null);

    // If an existing transaction already exists for this policy with matching type and amount (or reference),
    // OVERRIDE that transaction with the fresh payment details (paymentMethod, note, reference)
    // instead of creating a second duplicate row!
    if (policyId) {
      const existingTxRows = await db
        .select({
          id: transactions.id,
          type: transactions.type,
          txType: transactions.txType,
          amount: transactions.amount,
          premium: transactions.premium,
          sourceRecordId: transactions.sourceRecordId,
        })
        .from(transactions)
        .where(eq(transactions.policyId, policyId));

      if (existingTxRows.length > 0) {
        const txTypeNorm = String(data.type || "New Business").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
        const txAmt = Number(data.amount || 0);
        const refClean = refNo ? String(refNo).trim().toLowerCase() : "";

        const matchingTx = existingTxRows.find((t) => {
          const exRef = String(t.sourceRecordId || "").trim().toLowerCase();
          if (refClean !== "" && exRef !== "" && refClean === exRef) return true;

          const tTypeNorm = String(t.txType || t.type || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
          const tAmt = Number(t.amount || t.premium || 0);
          const typeMatch = tTypeNorm === txTypeNorm || 
            (txTypeNorm === "newbusiness" && (tTypeNorm === "" || tTypeNorm === "newbusiness")) || 
            (txTypeNorm === "payment" && (tTypeNorm === "" || tTypeNorm === "newbusiness" || tTypeNorm === "payment"));
          const amtMatch = txAmt === 0 || tAmt === 0 || Math.abs(txAmt - tAmt) < 1.0;
          return typeMatch && amtMatch;
        });

        if (matchingTx) {
          await TransactionLane.updateRecord(matchingTx.id, data, session, record);
          return { id: matchingTx.id };
        }
      }
    }

    const newTransaction = {
      id: (data as any)._id,
      policyId,
      clientId,
      policyNumber: matchedPolicyNumber || data.policyNumber || null,
      clientName: matchedClientName || data.clientName || null,
      carrier: matchedCarrier,
      insurer: matchedCarrier,
      policyType: matchedPolicyType,
      type: data.type || "New Business",
      txType: data.type || "New Business",
      amount: data.amount || 0,
      premium: data.amount || 0,
      date: data.date || data.effectiveDate || new Date().toISOString(),
      effectiveDate: data.date || data.effectiveDate || new Date().toISOString(),
      note: cleanNote,
      description: cleanNote,
      reference: data.reference || null,
      status: data.status || "Settled",
      paymentMethod: paymentMode,
      sourceRecordId: data.sourceRecordId || data.reference || null,
      sourceSystem: data.sourceSystem || session.sourceSystem || "Bank Ledger",
      importSessionId: session.id,
    };
    const res = await db.insert(transactions).values(newTransaction).returning({ id: transactions.id });
    if (!res || res.length === 0 || !res[0].id) {
      throw new Error(`Transaction execute failed: inserted transaction row missing after insert. Result shape: ${JSON.stringify(res)}`);
    }
    return { id: res[0].id };
  },
  updateRecord: async (id, data, session, record) => {
    const db = getDb();
    const paymentMode = data.paymentMethod || undefined;
    const refNo = data.sourceRecordId || data.reference || undefined;
    const cleanNote = data.description || (data.notes ? data.notes : undefined);

    const updatePayload: Record<string, any> = {
      type: data.type || undefined,
      txType: data.type || undefined,
      amount: data.amount !== undefined && data.amount !== null ? data.amount : undefined,
      premium: data.amount !== undefined && data.amount !== null ? data.amount : undefined,
      date: data.date || data.effectiveDate || undefined,
      effectiveDate: data.date || data.effectiveDate || undefined,
      note: cleanNote,
      description: cleanNote,
      reference: data.reference !== undefined ? data.reference : undefined,
      status: data.status !== undefined ? data.status : undefined,
      paymentMethod: paymentMode,
      sourceRecordId: data.sourceRecordId !== undefined ? data.sourceRecordId : (data.reference !== undefined ? data.reference : undefined),
      sourceSystem: data.sourceSystem || session.sourceSystem || undefined,
      updatedAt: new Date().toISOString()
    };
    await db.update(transactions).set(updatePayload).where(eq(transactions.id, id));
  },
  executeImport: async function (session, buckets, strategy, onProgress) {
    return await executeGenericImport(session, this, buckets, strategy, onProgress);
  },
  undoSession: async (sessionId) => {
    const db = getDb();
    const toDelete = await db.select().from(transactions).where(eq(transactions.importSessionId, sessionId));
    if (toDelete.length > 0) {
      await db.delete(transactions).where(eq(transactions.importSessionId, sessionId));
    }
    return { deletedCount: toDelete.length };
  }
};

export const transactionLane = TransactionLane;
