import { LaneMappingProfile, FieldProfile } from "../profiles/types";

export type ConfidenceLevel = 'high' | 'medium' | 'low' | 'none';

export interface SmartMappingResult {
  targetField: string;
  sourceCol: string;
  confidence: ConfidenceLevel;
  reason: string;
}

export type MappingMode = 'strict' | 'balanced' | 'all';

function isEmail(val: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
}

function isPhone(val: string): boolean {
  const s = val.trim();
  const digits = s.replace(/[^0-9]/g, '');
  if (digits.length < 7 || digits.length > 15) return false;
  // Require phone-like structure (+ prefix, 0 prefix, or common separators) to avoid matching pure numeric IDs/amounts
  return /^[+]|^0|[-()\s]/.test(s);
}

function isNumeric(val: string): boolean {
  // allows numbers, commas, dots, currency symbols
  const clean = val.replace(/[^0-9.-]/g, '');
  return clean.length > 0 && !isNaN(Number(clean));
}

function isDate(val: string): boolean {
  const s = val.trim();
  if (/^\d+$/.test(s)) {
    // Pure numeric string: only treat as date if it is an 8-digit compact date YYYYMMDD
    if (s.length !== 8) return false;
    const y = Number(s.slice(0, 4));
    return y >= 1920 && y <= 2050;
  }
  const parsed = Date.parse(s);
  if (isNaN(parsed) || s.length < 6) return false;
  const d = new Date(parsed);
  const year = d.getFullYear();
  return year >= 1920 && year <= 2050;
}

function getSampleScore(val: string, detectors: FieldProfile['sampleDetectors'], targetField: string): { score: number, reason: string } {
  if (!val || !detectors) return { score: 0, reason: "" };

  if (detectors.isEmail) {
    return isEmail(val) ? { score: 40, reason: "sample matched email format" } : { score: -50, reason: "sample failed email format" };
  }
  if (detectors.isPhone) {
    return isPhone(val) ? { score: 40, reason: "sample matched phone format" } : { score: -30, reason: "sample failed phone format" };
  }
  if (detectors.isNumeric) {
    return isNumeric(val) ? { score: 30, reason: "sample is numeric/currency" } : { score: -50, reason: "sample is not numeric" };
  }
  if (detectors.isDate) {
    return isDate(val) ? { score: 30, reason: "sample matched date format" } : { score: -40, reason: "sample is not a date" };
  }
  if (detectors.customRegex) {
    return detectors.customRegex.test(val) ? { score: 40, reason: "sample matched specific pattern" } : { score: -30, reason: "" };
  }

  // Structural heuristics based on targetField name
  if (targetField === 'policyNumber' && /^POL-/i.test(val)) return { score: 40, reason: "sample matched policy number pattern" };
  if (targetField === 'claimNumber' && /^CLM-/i.test(val)) return { score: 40, reason: "sample matched claim number pattern" };

  return { score: 0, reason: "" };
}

interface MatchCandidate {
  targetField: string;
  sourceCol: string;
  score: number;
  confidence: ConfidenceLevel;
  reason: string;
}

export function generateSmartMapping(
  profile: LaneMappingProfile,
  headers: string[],
  sampleRows: any[],
  mode: MappingMode = 'balanced'
): Record<string, SmartMappingResult> {
  const candidates: MatchCandidate[] = [];
  const cleanHeaders = headers.map(h => String(h || "").trim()).filter(Boolean);

  for (const field of profile.fields) {
    const allowed = field.aliases.map(a => a.toLowerCase().replace(/[^a-z0-9]/g, ''));
    const targetNorm = field.targetField.toLowerCase().replace(/[^a-z0-9]/g, '');

    for (const h of cleanHeaders) {
      const headerNorm = h.toLowerCase().replace(/[^a-z0-9]/g, '');
      const headerTokens = h.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
      
      let score = 0;
      let reasons: string[] = [];

      // 1. Alias Matching
      if (headerNorm === targetNorm) {
        score += 115; // Exact targetField match is king
        reasons.push("exact target field match");
      } else if (field.aliases.some(a => a.toLowerCase() === h.toLowerCase().trim())) {
        score += 110; // Exact verbatim alias match beats multi-word fallback
        reasons.push("exact verbatim alias match");
      } else if (allowed.includes(headerNorm)) {
        score += 100;
        reasons.push("exact header alias match");
      } else if (field.aliases.some(alias => {
        const aliasNorm = alias.toLowerCase().replace(/[^a-z0-9]/g, '');
        return aliasNorm.length > 3 && headerNorm === aliasNorm;
      })) {
        score += 90;
        reasons.push("normalized exact alias match");
      } else if (field.aliases.some(alias => alias.length > 3 && new RegExp(`\\b${alias.toLowerCase()}\\b`, 'i').test(h))) {
        score += 40;
        reasons.push("phrase inclusion match");
      } else if (allowed.some(alias => alias.length > 3 && headerTokens.includes(alias))) {
        score += 20;
        reasons.push("partial header token match");
      }

      // Negative heuristics: "Type" headers should not match generic "Name", "Claimant", "Insured", or "Policyholder" fields
      if ((headerNorm.includes("type") || headerNorm.includes("category")) && (targetNorm === "name" || targetNorm === "claimant" || targetNorm === "insured" || targetNorm === "clientname" || targetNorm === "policyholder")) {
        score -= 100;
      }
      // Product / Plan / Scheme headers should NEVER match Client Name!
      if ((headerNorm.includes("product") || headerNorm.includes("plan") || headerNorm.includes("scheme") || headerNorm.includes("coverage")) && (profile.entityType === "Client" && targetNorm === "name")) {
        score -= 250;
      }
      // Description / Note headers should not match client Name
      if ((headerNorm.includes("desc") || headerNorm.includes("description") || headerNorm.includes("note")) && (targetNorm === "clientname" || targetNorm === "name")) {
        score -= 180;
      }
      // Process / Transaction / Tax type headers should not match Client Type
      if ((headerNorm.includes("process") || headerNorm.includes("transaction") || headerNorm.includes("tax") || headerNorm === "businesstype") && targetNorm === "clienttype") {
        score -= 200;
      }
      if (headerNorm.includes("business") && targetNorm === "occupation") {
        score -= 100;
      }
      if ((headerNorm.includes("number") || headerNorm.includes("no") || headerNorm.includes("id")) && (targetNorm === "name" || targetNorm === "claimant")) {
        score -= 80;
      }
      if ((headerNorm.includes("name") || headerNorm.includes("fullname")) && targetNorm === "clienttype") {
        score -= 80;
      }

      // Cross-entity isolation heuristics: Prevent headers from other entities leaking into target fields
      // Prevent Address State/Province from leaking into any entity's Status field
      if (targetNorm === "status" && (headerNorm === "state" || headerNorm === "province" || headerNorm === "region" || headerNorm === "city" || headerNorm === "country")) {
        score -= 200;
      }
      if (targetNorm === "status" && (headerNorm === "deleteflag" || headerNorm === "delflag" || headerNorm === "isdeleted")) {
        score += 30;
        reasons.push("delete_flag indicator for status");
      }

      // Entity-specific header boost: If the source column mentions the entity name itself, give high priority
      const entLower = profile.entityType.toLowerCase();
      if (score > 0 && headerNorm.includes(entLower)) {
        score += 50;
        reasons.push(`header explicitly mentions "${profile.entityType}"`);
      }

      // STRICT Cross-entity isolation heuristics: Prevent headers from other entities leaking into target fields
      if (targetNorm === "sourcerecordid" || targetNorm === "status" || targetNorm === "notes") {
        const otherEntities = ["client", "policy", "claim", "commission", "transaction"].filter(e => e !== entLower);
        for (const other of otherEntities) {
          if (headerNorm.includes(other)) {
            score -= 300; // Nuclear penalty for cross-entity ID/Status leaking
          }
        }
      }

      if (profile.entityType === "Policy") {
        if (headerNorm.includes("claim") && (targetNorm === "status" || targetNorm === "policytype" || targetNorm === "premium" || targetNorm === "policynumber" || targetNorm === "sourcerecordid")) {
          score -= 150;
        }
        if ((headerNorm.includes("payment") || headerNorm.includes("commission") || headerNorm.includes("statement")) && targetNorm === "status") {
          score -= 150;
        }
      }
      if (profile.entityType === "Claim") {
        if (headerNorm.includes("policy") && (targetNorm === "status" || targetNorm === "claimtype" || targetNorm === "claimamount" || targetNorm === "claimnumber" || targetNorm === "sourcerecordid")) {
          score -= 150;
        }
        if (headerNorm.includes("payment") && targetNorm === "status") {
          score -= 150;
        }
      }
      if (profile.entityType === "Commission") {
        if (headerNorm.includes("claim") && (targetNorm === "status" || targetNorm === "amount" || targetNorm === "policynumber")) {
          score -= 150;
        }
        if (headerNorm.includes("policy") && targetNorm === "status") {
          score -= 150;
        }
        // Commission date priority: prioritize statement/remittance date over transaction payment dates
        if (targetNorm === "receiveddate") {
          if (headerNorm.includes("statement") || headerNorm.includes("remit")) {
            score += 50;
            reasons.push("statement/remittance date priority");
          }
          if (headerNorm.includes("payment") || headerNorm.includes("txn") || headerNorm.includes("transaction")) {
            score -= 60;
          }
        }
        // Protect percentage vs amount swap
        if ((h.includes("%") || headerNorm.includes("percent") || headerNorm.includes("rate") || headerNorm.includes("pct")) && (targetNorm === "amount" || targetNorm === "grosspremium")) {
          score -= 180;
        }
        if ((headerNorm.includes("amount") || headerNorm.includes("amt") || h.includes("$")) && targetNorm === "percentage") {
          score -= 180;
        }
      }
      if (profile.entityType === "Client") {
        if (headerNorm.includes("claim") || headerNorm.includes("commission")) {
          score -= 150;
        }
        // Policyholder / Policy Holder is universally the client identity! Do not penalize it.
        const isHolder = headerNorm.includes("holder") || headerNorm.includes("insured") || headerNorm.includes("customer") || headerNorm.includes("proposer") || headerNorm.includes("client");
        if (headerNorm.includes("policy") && !isHolder && targetNorm !== "sourcerecordid") {
          score -= 100;
        }
        if (targetNorm === "name" && isHolder) {
          score += 60;
          reasons.push("policyholder/insured indicates primary client identity");
        }
      }

      if (score <= 0) continue; // Skip if no positive match

      // 2. Sample Matching
      if (sampleRows && sampleRows.length > 0) {
        let sampleScoreSum = 0;
        let validSamples = 0;
        let appliedSampleReason = "";

        for (const row of sampleRows.slice(0, 5)) {
          const val = String(row[h] || "").trim();
          if (val) {
            const { score: sScore, reason: sReason } = getSampleScore(val, field.sampleDetectors, field.targetField);
            if (sScore !== 0) {
              sampleScoreSum += sScore;
              validSamples++;
              if (sReason && !appliedSampleReason) appliedSampleReason = sReason;
            }
          }
        }

        if (validSamples > 0) {
          const avgSampleScore = sampleScoreSum / validSamples;
          score += avgSampleScore;
          if (avgSampleScore > 0 && appliedSampleReason) {
            reasons.push(appliedSampleReason);
          }
        }
      }

      // 3. Lane Context boost only if positive score
      if (score > 0) {
        score += 10;
        reasons.push(`${profile.entityType} lane context boosted`);
      }

      // 4. Negative Heuristics (Cross-contamination prevention)
      if (profile.entityType === 'Client') {
        if (field.targetField === 'idNumber' && (headerNorm.includes('policy') || headerNorm.includes('claim'))) {
          score -= 100;
          reasons.push("policy/claim fields strictly excluded from client ID");
        }
        if (field.targetField === 'idNumber' && (headerNorm.includes('legacy') || headerNorm.includes('source') || headerNorm.includes('system') || headerNorm.includes('customer') || headerNorm.includes('client'))) {
          score -= 30; // Deprioritize idNumber for these, favor sourceRecordId / clientNumber
        }
        if (field.targetField === 'sourceRecordId' && (headerNorm.includes('legacy') || headerNorm.includes('source') || headerNorm.includes('system') || headerNorm.includes('customer') || headerNorm.includes('client'))) {
          score += 30;
          reasons.push("strong signal for legacy source ID");
        }
      }

      if (score > 0) {
        let confidence: ConfidenceLevel = 'none';
        if (score >= 70) confidence = 'high';
        else if (score >= 40) confidence = 'medium';
        else if (score > 0) confidence = 'low';

        if (confidence !== 'none') {
          if (mode === 'strict' && confidence !== 'high') continue;
          if (mode === 'balanced' && confidence === 'low') continue;

          candidates.push({
            targetField: field.targetField,
            sourceCol: h,
            score,
            confidence,
            reason: reasons.join(" + ")
          });
        }
      }
    }
  }

  // Sort candidates by score descending: best match globally gets priority
  candidates.sort((a, b) => b.score - a.score);

  const results: Record<string, SmartMappingResult> = {};
  const mappedFields = new Set<string>();
  const mappedHeaders = new Set<string>();

  for (const c of candidates) {
    if (mappedFields.has(c.targetField) || mappedHeaders.has(c.sourceCol)) {
      continue;
    }
    results[c.targetField] = {
      targetField: c.targetField,
      sourceCol: c.sourceCol,
      confidence: c.confidence,
      reason: c.reason
    };
    mappedFields.add(c.targetField);
    mappedHeaders.add(c.sourceCol);
  }

  return results;
}
