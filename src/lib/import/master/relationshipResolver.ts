export interface ResolutionContext {
  // Mapping from sourceRowHash -> DB IDs created in earlier steps
  createdClientIdsByHash: Record<string, string>;
  createdPolicyIdsByHash: Record<string, string>;
  
  // Mapping from explicit identifiers -> DB IDs created in earlier steps
  createdClientIdsBySourceId: Record<string, string>;
  createdClientIdsByIdNumber: Record<string, string>;
  createdClientIdsByName: Record<string, string>;
  
  createdPolicyIdsBySourceId: Record<string, string>;
  createdPolicyIdsByNumber: Record<string, string>;

  // Mapping from policyId -> clientId established during policy resolution
  policyClientIdMap: Record<string, string>;
}

export const normalizeKey = (k: any) => String(k || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");

export function createResolutionContext(): ResolutionContext {
  return {
    createdClientIdsByHash: {},
    createdPolicyIdsByHash: {},
    createdClientIdsBySourceId: {},
    createdClientIdsByIdNumber: {},
    createdClientIdsByName: {},
    createdPolicyIdsBySourceId: {},
    createdPolicyIdsByNumber: {},
    policyClientIdMap: {},
  };
}

export function resolvePolicyRelationships(data: any, hash: string, context: ResolutionContext): void {
  const normHash = normalizeKey(hash);
  if (context.createdClientIdsByHash[normHash]) {
    data._resolvedClientId = context.createdClientIdsByHash[normHash];
    return;
  }
  
  const sourceId = normalizeKey(data.clientSourceId || data.clientReference);
  if (sourceId) {
    if (context.createdClientIdsBySourceId[sourceId]) {
      data._resolvedClientId = context.createdClientIdsBySourceId[sourceId];
      return;
    }
    if (context.createdClientIdsByIdNumber[sourceId]) {
      data._resolvedClientId = context.createdClientIdsByIdNumber[sourceId];
      return;
    }
  }
  
  const normName = normalizeKey(data.insuredName || data.clientName);
  if (normName && context.createdClientIdsByName[normName]) {
    data._resolvedClientId = context.createdClientIdsByName[normName];
    return;
  }
}

export function resolveClaimRelationships(data: any, hash: string, context: ResolutionContext): void {
  const normHash = normalizeKey(hash);
  const normPolSource = normalizeKey(data.policySourceId);
  const normPolNum = normalizeKey(data.policyNumber);
  
  if (context.createdPolicyIdsByHash[normHash]) {
    data._resolvedPolicyId = context.createdPolicyIdsByHash[normHash];
  } else if (normPolSource && context.createdPolicyIdsBySourceId[normPolSource]) {
    data._resolvedPolicyId = context.createdPolicyIdsBySourceId[normPolSource];
  } else if (normPolNum && context.createdPolicyIdsByNumber[normPolNum]) {
    data._resolvedPolicyId = context.createdPolicyIdsByNumber[normPolNum];
  } else if (normPolNum && context.createdPolicyIdsBySourceId[normPolNum]) {
    data._resolvedPolicyId = context.createdPolicyIdsBySourceId[normPolNum];
  } else if (normPolSource && context.createdPolicyIdsByNumber[normPolSource]) {
    data._resolvedPolicyId = context.createdPolicyIdsByNumber[normPolSource];
  }

  const normClientSource = normalizeKey(data.clientSourceId || data.clientReference);
  if (context.createdClientIdsByHash[normHash]) {
    data._resolvedClientId = context.createdClientIdsByHash[normHash];
  } else if (normClientSource && context.createdClientIdsBySourceId[normClientSource]) {
    data._resolvedClientId = context.createdClientIdsBySourceId[normClientSource];
  } else if (normClientSource && context.createdClientIdsByIdNumber[normClientSource]) {
    data._resolvedClientId = context.createdClientIdsByIdNumber[normClientSource];
  } else if (data._resolvedPolicyId && !data._resolvedClientId && context.policyClientIdMap[data._resolvedPolicyId]) {
    data._resolvedClientId = context.policyClientIdMap[data._resolvedPolicyId];
  } else if (data.claimant && context.createdClientIdsByName[normalizeKey(data.claimant)]) {
    data._resolvedClientId = context.createdClientIdsByName[normalizeKey(data.claimant)];
  } else if ((data as any).clientName && context.createdClientIdsByName[normalizeKey((data as any).clientName)]) {
    data._resolvedClientId = context.createdClientIdsByName[normalizeKey((data as any).clientName)];
  }
}

export function resolveCommissionRelationships(data: any, hash: string, context: ResolutionContext): void {
  const normHash = normalizeKey(hash);
  const normPolSource = normalizeKey(data.policySourceId);
  const normPolNum = normalizeKey(data.policyNumber);

  if (context.createdPolicyIdsByHash[normHash]) {
    data._resolvedPolicyId = context.createdPolicyIdsByHash[normHash];
  } else if (normPolSource && context.createdPolicyIdsBySourceId[normPolSource]) {
    data._resolvedPolicyId = context.createdPolicyIdsBySourceId[normPolSource];
  } else if (normPolNum && context.createdPolicyIdsByNumber[normPolNum]) {
    data._resolvedPolicyId = context.createdPolicyIdsByNumber[normPolNum];
  } else if (normPolNum && context.createdPolicyIdsBySourceId[normPolNum]) {
    data._resolvedPolicyId = context.createdPolicyIdsBySourceId[normPolNum];
  } else if (normPolSource && context.createdPolicyIdsByNumber[normPolSource]) {
    data._resolvedPolicyId = context.createdPolicyIdsByNumber[normPolSource];
  }

  if (data._resolvedPolicyId && !data._resolvedClientId && context.policyClientIdMap[data._resolvedPolicyId]) {
    data._resolvedClientId = context.policyClientIdMap[data._resolvedPolicyId];
  } else if (!data._resolvedClientId && (data as any).clientName && context.createdClientIdsByName[normalizeKey((data as any).clientName)]) {
    data._resolvedClientId = context.createdClientIdsByName[normalizeKey((data as any).clientName)];
  }
}

export function resolveTransactionRelationships(data: any, hash: string, context: ResolutionContext): void {
  const normHash = normalizeKey(hash);
  const normPolSource = normalizeKey(data.policySourceId);
  const normPolNum = normalizeKey(data.policyNumber);
  const normClientSource = normalizeKey(data.clientSourceId || data.clientReference);
  const normClientName = normalizeKey(data.clientName);

  if (context.createdPolicyIdsByHash[normHash]) {
    data._resolvedPolicyId = context.createdPolicyIdsByHash[normHash];
  } else if (normPolSource && context.createdPolicyIdsBySourceId[normPolSource]) {
    data._resolvedPolicyId = context.createdPolicyIdsBySourceId[normPolSource];
  } else if (normPolNum && context.createdPolicyIdsByNumber[normPolNum]) {
    data._resolvedPolicyId = context.createdPolicyIdsByNumber[normPolNum];
  } else if (normPolNum && context.createdPolicyIdsBySourceId[normPolNum]) {
    data._resolvedPolicyId = context.createdPolicyIdsBySourceId[normPolNum];
  } else if (normPolSource && context.createdPolicyIdsByNumber[normPolSource]) {
    data._resolvedPolicyId = context.createdPolicyIdsByNumber[normPolSource];
  }
  
  if (context.createdClientIdsByHash[normHash]) {
    data._resolvedClientId = context.createdClientIdsByHash[normHash];
  } else if (normClientSource && context.createdClientIdsBySourceId[normClientSource]) {
    data._resolvedClientId = context.createdClientIdsBySourceId[normClientSource];
  } else if (normClientSource && context.createdClientIdsByIdNumber[normClientSource]) {
    data._resolvedClientId = context.createdClientIdsByIdNumber[normClientSource];
  } else if (normClientName && context.createdClientIdsByName[normClientName]) {
    data._resolvedClientId = context.createdClientIdsByName[normClientName];
  }

  if (data._resolvedPolicyId && !data._resolvedClientId && context.policyClientIdMap[data._resolvedPolicyId]) {
    data._resolvedClientId = context.policyClientIdMap[data._resolvedPolicyId];
  }
}
