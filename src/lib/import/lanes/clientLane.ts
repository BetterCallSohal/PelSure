import { MigrationLane, getLane } from "../core/registry";
import { ImportClientSchema, ImportClient } from "../validators/clientSchema";
import { normalizeClientRecord } from "../core/normalization";
import { matchClient } from "../executors/duplicateMatching";
import { executeGenericImport } from "../executors/genericExecutor";
import { clientProfile } from "../profiles/clientProfile";
import { getDb } from "../../../db";
import { clients, policies, claims, commissions, transactions, followups } from "../../../db/schema";
import { eq } from "drizzle-orm";

import { dbGetSettings } from "../../../db/queries";
import { persistDocumentNumberAdvance } from "../../../db/useAppStore.db";
import { generateForSeries } from "../../../lib/numbering";

// Cache numbering context per import session to guarantee seamless high-speed sequential IDs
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
  const regionCode = String(storedSettings.regionCode || storedSettings.countryCode || "IN").toUpperCase();
  const series = {
    prefix: "CLI",
    suffix: "",
    startingNumber: 1,
    paddingLength: 4,
    includeYear: true,
    includeMonth: false,
    includeRegionCode: true,
    ...(documentNumbering.client || {})
  };

  // Direct SQLite query to scan all existing client numbers across the database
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

// Cache client numbers per session to prevent N+1 queries during bulk import
let sessionClientNumberMapCache: {
  sessionId: string;
  clientNumberMap: Map<string, string>;
} | null = null;

export const clientLane: MigrationLane<ImportClient> = {
  entityType: "Client",
  mappingProfile: clientProfile,
  schema: ImportClientSchema,
  normalizeRecord: (mappedRow, rawRow) => normalizeClientRecord(mappedRow, rawRow),
  matchDuplicate: matchClient,
  fetchExistingRecords: async () => {
    const db = getDb();
    return await db.select().from(clients);
  },
  insertRecord: async (data, session, record) => {
    const db = getDb();
    const originalText = (record?.rawSourceData && typeof record.rawSourceData === "object") 
      ? `\n---\nOriginal Source Values:\n${Object.entries(record.rawSourceData).map(([k, v]) => `${k}: ${v}`).join("\n")}`
      : "";
      
    let clientNumber = null;
    let nextSeqToPersist = null;

    if (!session.assignClientNumbers && ((data as any).clientNumber || (data as any).idNumber)) {
      clientNumber = (data as any).clientNumber || (data as any).idNumber;
    } else {
      const numberingCtx = await getClientNumberingContext(session.id);
      const currentSeq = numberingCtx.nextSeq++;
      const { generated } = generateForSeries(
        { ...numberingCtx.series, nextNumber: currentSeq },
        numberingCtx.regionCode,
        new Date()
      );
      clientNumber = generated;
      nextSeqToPersist = numberingCtx.nextSeq;
    }

    // Pre-check if client already exists with this client number to avoid SQLite UNIQUE constraint crashes
    if (clientNumber) {
      if (!sessionClientNumberMapCache || sessionClientNumberMapCache.sessionId !== session.id) {
        const rows = await db.select({ id: clients.id, clientNumber: clients.clientNumber }).from(clients);
        const map = new Map<string, string>();
        for (const r of rows) {
          if (r.clientNumber) map.set(r.clientNumber.trim().toLowerCase(), r.id);
        }
        sessionClientNumberMapCache = { sessionId: session.id, clientNumberMap: map };
      }

      const existingClientId = sessionClientNumberMapCache.clientNumberMap.get(clientNumber.trim().toLowerCase());
      if (existingClientId) {
        if (String(session.duplicateStrategy || "").toUpperCase() === "SKIP") {
          return { id: existingClientId };
        }
        await clientLane.updateRecord(existingClientId, data, session, record);
        return { id: existingClientId };
      }
    }
    
    const standardKeys = new Set([
      "name", "fullname", "fullnamecompanyname", "companyname", "email", "emailaddress", "phone", "phonenumber", "clienttype", "type", "idnumber", "nric", "ssm", "nricssmregno",
      "dob", "gender", "address", "city", "state", "postalcode", "country", "occupation", "industryoccupation",
      "designation", "taxid", "taxidsstregno", "status", "notes", "internalnotes", "clientnumber", "sourcerecordid", "contactperson",
      "referredby", "alternatephone", "alternateemail", "addressline2", "addressline3", "contactperson2", "designation2", "registeredname",
      "registrationnumber", "tags", "annualturnover", "creditterms", "discount", "website", "whatsapp", "nationality",
      "maritalstatus", "preferredinsurer", "currentinsurer", "onboarddate", "numemployees", "fax", "agentcode"
    ]);

    const unmappedExtras: Record<string, any> = {};
    if (record.rawSourceData) {
      for (const [k, v] of Object.entries(record.rawSourceData)) {
        const normKey = k.toLowerCase().replace(/[^a-z0-9]/g, "");
        if (!standardKeys.has(normKey) && v) {
          unmappedExtras[k] = v;
        }
      }
    }

    const fullNotes = data.notes 
      ? data.notes 
      : (originalText ? originalText.trim() : "");

    const res = await db.insert(clients).values({
      id: (data as any)._id || undefined,
      name: data.name,
      email: data.email,
      phone: data.phone,
      alternatePhone: (data as any).alternatePhone || null,
      alternateEmail: (data as any).alternateEmail || null,
      whatsapp: (data as any).whatsapp || null,
      clientNumber: clientNumber,
      dob: data.dob,
      address: data.address,
      addressLine2: (data as any).addressLine2 || null,
      city: data.city,
      state: data.state,
      postalCode: data.postalCode,
      country: data.country,
      contactPerson: (data as any).contactPerson || null,
      designation: (data as any).occupation || null,
      registeredName: (data as any).registeredName || null,
      registrationNumber: (data as any).registrationNumber || (data as any).idNumber || null,
      referredBy: (data as any).referredBy || null,
      tags: (data as any).tags || null,
      annualTurnover: (data as any).annualTurnover ? Number((data as any).annualTurnover) : 0,
      website: (data as any).website || null,
      nationality: (data as any).nationality || null,
      maritalStatus: (data as any).maritalStatus || null,
      preferredInsurer: (data as any).preferredInsurer || null,
      currentInsurer: (data as any).currentInsurer || null,
      incorporationDate: (data as any).onboardDate || null,
      sstRegNo: (data as any).taxId || null,
      panNumber: (data as any).idNumber || (data as any).panNumber || null,
      aadharNumber: (data as any).aadharNumber || null,
      clientType: (() => {
        const raw = String((data as any).clientType || "").toLowerCase();
        if (raw.includes("comm") || raw.includes("corp") || raw.includes("b2b") || raw.includes("business")) return "commercial";
        if (raw.includes("pers") || raw.includes("indiv") || raw.includes("retail")) return "personal";
        const isCorp = /sdn\s*bhd|pte\s*ltd|llc|inc|corp|ltd|llp|plc|enterprise|services|solutions|technologies|engineering|trading|logistics|holdings|group|bhd|agency/i.test(data.name || "");
        return isCorp ? "commercial" : "personal";
      })(),
      status: data.status || "Active",
      // FIX: persist the actual CSV sourceRecordId value, not the row number
      sourceRecordId: data.sourceRecordId || null,
      sourceSystem: session.sourceSystem,
      importSessionId: session.id,
      internalNotes: fullNotes,
      idNumber: (data as any).idNumber || null,
      occupation: (data as any).occupation || null,
      taxId: (data as any).taxId || null,
      gender: (data as any).gender || null,
      notes: fullNotes,
      data: JSON.stringify({
        contactPerson2: (data as any).contactPerson2 || null,
        designation2: (data as any).designation2 || null,
        creditTerms: (data as any).creditTerms || null,
        discount: (data as any).discount || null,
        fax: (data as any).fax || null,
        agentCode: (data as any).agentCode || null,
        addressLine3: (data as any).addressLine3 || null,
        customFields: unmappedExtras,
        extras: unmappedExtras,
        rawSourceData: record.rawSourceData
      }),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }).returning({ id: clients.id });

    if (nextSeqToPersist) {
      try {
        await persistDocumentNumberAdvance({ nextNumber: nextSeqToPersist }, "clientLane.insertRecord");
      } catch (err) {
        console.warn("[clientLane] failed to advance numbering setting", err);
      }
    }

    if (!res || res.length === 0 || !res[0].id) {
      throw new Error(`Client execute failed: inserted client row missing after insert.`);
    }

    if (sessionClientNumberMapCache && sessionClientNumberMapCache.sessionId === session.id && clientNumber) {
      sessionClientNumberMapCache.clientNumberMap.set(clientNumber.trim().toLowerCase(), res[0].id);
    }

    return { id: res[0].id };
  },
  insertBatch: async (items, session) => {
    const db = getDb();
    if (!items || items.length === 0) return [];

    if (!sessionClientNumberMapCache || sessionClientNumberMapCache.sessionId !== session.id) {
      const rows = await db.select({ id: clients.id, clientNumber: clients.clientNumber }).from(clients);
      const map = new Map<string, string>();
      for (const r of rows) {
        if (r.clientNumber) map.set(r.clientNumber.trim().toLowerCase(), r.id);
      }
      sessionClientNumberMapCache = { sessionId: session.id, clientNumberMap: map };
    }

    const numberingCtx = (session.assignClientNumbers) ? await getClientNumberingContext(session.id) : null;
    let nextSeqToPersist = null;

    const standardKeys = new Set([
      "name", "fullname", "fullnamecompanyname", "companyname", "email", "emailaddress", "phone", "phonenumber", "clienttype", "type", "idnumber", "nric", "ssm", "nricssmregno",
      "dob", "gender", "address", "city", "state", "postalcode", "country", "occupation", "industryoccupation",
      "designation", "taxid", "taxidsstregno", "status", "notes", "internalnotes", "clientnumber", "sourcerecordid", "contactperson",
      "referredby", "alternatephone", "alternateemail", "addressline2", "addressline3", "contactperson2", "designation2", "registeredname",
      "registrationnumber", "tags", "annualturnover", "creditterms", "discount", "website", "whatsapp", "nationality",
      "maritalstatus", "preferredinsurer", "currentinsurer", "onboarddate", "numemployees", "fax", "agentcode"
    ]);

    const rowsToInsert: any[] = [];
    for (const item of items) {
      const data = item.data;
      const record = item.record;

      let clientNumber = null;
      if (!session.assignClientNumbers && ((data as any).clientNumber || (data as any).idNumber)) {
        clientNumber = (data as any).clientNumber || (data as any).idNumber;
      } else if (numberingCtx) {
        const currentSeq = numberingCtx.nextSeq++;
        const { generated } = generateForSeries(
          { ...numberingCtx.series, nextNumber: currentSeq },
          numberingCtx.regionCode,
          new Date()
        );
        clientNumber = generated;
        nextSeqToPersist = numberingCtx.nextSeq;
      }

      const originalText = (record?.rawSourceData && typeof record.rawSourceData === "object") 
        ? `\n---\nOriginal Source Values:\n${Object.entries(record.rawSourceData).map(([k, v]) => `${k}: ${v}`).join("\n")}`
        : "";

      const unmappedExtras: Record<string, any> = {};
      if (record?.rawSourceData) {
        for (const [k, v] of Object.entries(record.rawSourceData)) {
          const normKey = k.toLowerCase().replace(/[^a-z0-9]/g, "");
          if (!standardKeys.has(normKey) && v) {
            unmappedExtras[k] = v;
          }
        }
      }

      const fullNotes = data.notes 
        ? data.notes 
        : (originalText ? originalText.trim() : "");

      const id = (data as any)._id || crypto.randomUUID();
      (data as any)._id = id;

      rowsToInsert.push({
        id,
        name: data.name,
        email: data.email,
        phone: data.phone,
        alternatePhone: (data as any).alternatePhone || null,
        alternateEmail: (data as any).alternateEmail || null,
        whatsapp: (data as any).whatsapp || null,
        clientNumber: clientNumber,
        dob: data.dob,
        address: data.address,
        addressLine2: (data as any).addressLine2 || null,
        city: data.city,
        state: data.state,
        postalCode: data.postalCode,
        country: data.country,
        contactPerson: (data as any).contactPerson || null,
        designation: (data as any).occupation || null,
        registeredName: (data as any).registeredName || null,
        registrationNumber: (data as any).registrationNumber || (data as any).idNumber || null,
        referredBy: (data as any).referredBy || null,
        tags: (data as any).tags || null,
        annualTurnover: (data as any).annualTurnover ? Number((data as any).annualTurnover) : 0,
        website: (data as any).website || null,
        nationality: (data as any).nationality || null,
        maritalStatus: (data as any).maritalStatus || null,
        preferredInsurer: (data as any).preferredInsurer || null,
        currentInsurer: (data as any).currentInsurer || null,
        incorporationDate: (data as any).onboardDate || null,
        sstRegNo: (data as any).taxId || null,
        panNumber: (data as any).idNumber || (data as any).panNumber || null,
        aadharNumber: (data as any).aadharNumber || null,
        clientType: (() => {
          const raw = String((data as any).clientType || "").toLowerCase();
          if (raw.includes("comm") || raw.includes("corp") || raw.includes("b2b") || raw.includes("business")) return "commercial";
          if (raw.includes("pers") || raw.includes("indiv") || raw.includes("retail")) return "personal";
          const isCorp = /sdn\s*bhd|pte\s*ltd|llc|inc|corp|ltd|llp|plc|enterprise|services|solutions|technologies|engineering|trading|logistics|holdings|group|bhd|agency/i.test(data.name || "");
          return isCorp ? "commercial" : "personal";
        })(),
        status: data.status || "Active",
        sourceRecordId: data.sourceRecordId || null,
        sourceSystem: session.sourceSystem,
        importSessionId: session.id,
        internalNotes: fullNotes,
        idNumber: (data as any).idNumber || null,
        occupation: (data as any).occupation || null,
        taxId: (data as any).taxId || null,
        gender: (data as any).gender || null,
        notes: fullNotes,
        data: JSON.stringify({
          contactPerson2: (data as any).contactPerson2 || null,
          designation2: (data as any).designation2 || null,
          creditTerms: (data as any).creditTerms || null,
          discount: (data as any).discount || null,
          fax: (data as any).fax || null,
          agentCode: (data as any).agentCode || null,
          addressLine3: (data as any).addressLine3 || null,
          customFields: unmappedExtras,
          extras: unmappedExtras,
          rawSourceData: record?.rawSourceData
        }),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });

      if (sessionClientNumberMapCache && clientNumber) {
        sessionClientNumberMapCache.clientNumberMap.set(clientNumber.trim().toLowerCase(), id);
      }
    }

    const res = await db.insert(clients).values(rowsToInsert).returning({ id: clients.id });

    if (nextSeqToPersist) {
      try {
        await persistDocumentNumberAdvance({ nextNumber: nextSeqToPersist }, "clientLane.insertBatch");
      } catch (err) {
        console.warn("[clientLane] failed to advance numbering setting", err);
      }
    }

    return res.map(r => ({ id: r.id }));
  },
  updateRecord: async (id, data, session, record) => {
    const db = getDb();
    const existing = await db.select().from(clients).where(eq(clients.id, id));
    const current = existing[0] || ({} as any);

    const originalText = (record?.rawSourceData && typeof record.rawSourceData === "object") 
      ? `\n---\nOriginal Source Values:\n${Object.entries(record.rawSourceData).map(([k, v]) => `${k}: ${v}`).join("\n")}`
      : "";
    
    // Append to preexisting notes rather than overwriting
    const updatedNotes = data.notes
      ? (current.internalNotes ? `${current.internalNotes}\n${data.notes}${originalText}` : `${data.notes}${originalText}`)
      : (current.internalNotes || "");

    const updatePayload: Record<string, any> = {
      name: data.name || current.name,
      email: data.email || current.email,
      phone: data.phone || current.phone,
      alternatePhone: (data as any).alternatePhone || current.alternatePhone,
      alternateEmail: (data as any).alternateEmail || current.alternateEmail,
      whatsapp: (data as any).whatsapp || current.whatsapp,
      dob: data.dob || current.dob,
      address: data.address || current.address,
      addressLine2: (data as any).addressLine2 || current.addressLine2,
      city: data.city || current.city,
      state: data.state || current.state,
      postalCode: data.postalCode || current.postalCode,
      country: data.country || current.country,
      contactPerson: (data as any).contactPerson || current.contactPerson,
      designation: (data as any).occupation || current.designation,
      registeredName: (data as any).registeredName || current.registeredName,
      registrationNumber: (data as any).registrationNumber || current.registrationNumber,
      referredBy: (data as any).referredBy || current.referredBy,
      tags: (data as any).tags || current.tags,
      annualTurnover: (data as any).annualTurnover !== undefined ? Number((data as any).annualTurnover) : current.annualTurnover,
      website: (data as any).website || current.website,
      nationality: (data as any).nationality || current.nationality,
      maritalStatus: (data as any).maritalStatus || current.maritalStatus,
      preferredInsurer: (data as any).preferredInsurer || current.preferredInsurer,
      currentInsurer: (data as any).currentInsurer || current.currentInsurer,
      sstRegNo: (data as any).taxId || current.sstRegNo,
      panNumber: (data as any).idNumber || current.panNumber,
      clientType: (data as any).clientType 
        ? (String((data as any).clientType).toLowerCase().includes("comm") || String((data as any).clientType).toLowerCase().includes("corp") ? "commercial" : "personal")
        : (current.clientType || "personal"),
      status: data.status || current.status,
      internalNotes: updatedNotes,
      updatedAt: new Date().toISOString()
    };
    if (data.clientNumber && !current.clientNumber) {
      updatePayload.clientNumber = data.clientNumber;
    }
    await db.update(clients).set(updatePayload).where(eq(clients.id, id));
  },
  executeImport: async function (session, buckets, strategy, onProgress) {
    sessionClientNumberingCache = null;
    sessionClientNumberMapCache = null;
    return await executeGenericImport(session, this, buckets, strategy, onProgress);
  },
  undoSession: async (sessionId) => {
    const db = getDb();
    // Only delete clients that were imported in this specific session
    const toDelete = await db.select({ id: clients.id }).from(clients).where(eq(clients.importSessionId, sessionId));
    const clientIds = toDelete.map((c: any) => c.id).filter(Boolean);

    for (const cId of clientIds) {
      // Find client policies to purge child records in reverse order for foreign key safety
      const clientPolicies = await db.select({ id: policies.id }).from(policies).where(eq(policies.clientId, cId));
      for (const pol of clientPolicies) {
        await db.delete(claims).where(eq(claims.policyId, pol.id));
        await db.delete(commissions).where(eq(commissions.policyId, pol.id));
        await db.delete(transactions).where(eq(transactions.policyId, pol.id));
      }
      // Unlink child entities from this client rather than cascade deleting unrelated policies/claims
      await db.update(policies).set({ clientId: null as any }).where(eq(policies.clientId, cId));
      await db.update(claims).set({ clientId: null as any }).where(eq(claims.clientId, cId));
      await db.update(commissions).set({ clientId: null as any }).where(eq(commissions.clientId, cId));
      await db.update(transactions).set({ clientId: null as any }).where(eq(transactions.clientId, cId));
      await db.update(followups).set({ clientId: null as any }).where(eq(followups.clientId, cId));
    }

    if (toDelete.length > 0) {
      await db.delete(clients).where(eq(clients.importSessionId, sessionId));
    }
    return { deletedCount: toDelete.length };
  }
};
