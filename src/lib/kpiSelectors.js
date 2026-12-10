const DAY_MS = 24 * 60 * 60 * 1000;

function toText(value) {
  return String(value ?? "").trim();
}

function toNumber(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toValidDate(value) {
  if (!value) return null;
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function startOfDay(date) {
  const resolved = toValidDate(date) || new Date();
  return new Date(resolved.getFullYear(), resolved.getMonth(), resolved.getDate());
}

function normalizeStatus(value) {
  const raw = toText(value).toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  if (!raw) return "Active";
  if (raw === "submitted") return "Active";
  if (raw === "received" || raw === "paid" || raw === "settled" || raw === "completed" || raw === "closed") return "Received";
  if (raw === "done" || raw === "complete") return "Done";
  return raw
    .split(" ")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function isVisibleAsOf(createdAt, asOfDate) {
  const date = toValidDate(createdAt);
  if (!date) return true;
  const visibleThrough = new Date(asOfDate.getFullYear(), asOfDate.getMonth(), asOfDate.getDate(), 23, 59, 59, 999);
  return date <= visibleThrough;
}

function normalizePolicyExpiry(value) {
  return toText(value || null) || null;
}

function isTerminalPolicyStatus(status) {
  const normalized = normalizeStatus(status).toLowerCase();
  return ["lapsed", "expired", "cancelled", "canceled"].includes(normalized);
}

function isReceivedCommission(record, asOfDate) {
  const status = normalizeStatus(record?.status).toLowerCase();
  if (record?.commissionReceived === true) {
    const receivedOn = toValidDate(record?.commissionReceivedOn || record?.receivedDate || record?.received_date);
    return !receivedOn || receivedOn <= asOfDate;
  }

  if (status === "received") {
    const receivedOn = toValidDate(record?.receivedDate || record?.received_date || record?.commissionReceivedOn);
    return !receivedOn || receivedOn <= asOfDate;
  }

  const receivedOn = toValidDate(record?.receivedDate || record?.received_date || record?.commissionReceivedOn);
  return Boolean(receivedOn && receivedOn <= asOfDate);
}

export function toAsOfDate(value = new Date()) {
  return startOfDay(value);
}

export function isWithinWindow(dateValue, asOfValue = new Date(), days = 30) {
  const date = toValidDate(dateValue);
  if (!date) return false;
  const asOfDate = startOfDay(asOfValue);
  const endDate = new Date(asOfDate.getTime() + days * DAY_MS);
  return date >= asOfDate && date <= endDate;
}

export function normalizePolicyRecord(record = {}) {
  const premium =
    toNumber(record.premium) ??
    toNumber(record.annualPremium) ??
    toNumber(record.premiumAmount) ??
    null;

  const annualPremium =
    toNumber(record.annualPremium) ??
    toNumber(record.premiumAmount) ??
    toNumber(record.premium) ??
    null;

  return {
    ...record,
    id: record.id ?? null,
    clientId: toText(record.clientId ?? record.client_id) || null,
    status: normalizeStatus(record.status),
    premium,
    annualPremium,
    premiumAmount: toNumber(record.premiumAmount ?? record.premium) ?? null,
    expiryDate: normalizePolicyExpiry(record.expiryDate ?? record.policyEndDate ?? record.expiry_date),
    effectiveDate: normalizePolicyExpiry(record.effectiveDate ?? record.policyStartDate ?? record.effective_date),
    startDate: normalizePolicyExpiry(record.startDate ?? record.start_date),
    createdAt: normalizePolicyExpiry(record.createdAt ?? record.created_at),
  };
}

export function normalizeFollowupRecord(record = {}) {
  const status = normalizeStatus(record.status);
  const done = Boolean(record.done) || ["done", "completed", "closed"].includes(status.toLowerCase());

  return {
    ...record,
    id: record.id ?? null,
    clientId: toText(record.clientId ?? record.client_id) || null,
    status,
    done,
    doneAt: toText(record.doneAt ?? record.completedAt ?? record.completedOn ?? record.done_at) || null,
    dueDate: toText(record.dueDate ?? record.due_date) || null,
    createdAt: toText(record.createdAt ?? record.created_at) || null,
  };
}

export function normalizeCommissionRecord(record = {}) {
  const status = normalizeStatus(
    record.status ?? record.commissionStatus ?? record.paymentStatus ?? (record.commissionReceived === true ? "Received" : "")
  );

  return {
    ...record,
    id: record.id ?? null,
    clientId: toText(record.clientId ?? record.client_id) || null,
    policyId: toText(record.policyId ?? record.policy_id) || null,
    amount:
      toNumber(record.amount) ??
      toNumber(record.commissionAmount) ??
      toNumber(record.commission_amt) ??
      0,
    status,
    receivedDate: toText(record.receivedDate ?? record.received_date ?? record.commissionReceivedOn) || null,
    createdAt: toText(record.createdAt ?? record.created_at) || null,
    updatedAt: toText(record.updatedAt ?? record.updated_at) || null,
    commissionReceived: record.commissionReceived === true || status.toLowerCase() === "received" || Boolean(record.receivedDate || record.received_date || record.commissionReceivedOn),
    commissionReceivedOn: toText(record.commissionReceivedOn ?? record.receivedDate ?? record.received_date) || null,
  };
}

function policyIsVisible(record, asOfDate) {
  const policy = normalizePolicyRecord(record);
  if (normalizeStatus(policy.status) === "Deleted") return false;
  return true;
}

function getPolicyPremium(record) {
  const policy = normalizePolicyRecord(record);
  return Number(policy.premium ?? policy.grossPremium ?? policy.annualPremium ?? policy.premiumAmount ?? 0) || 0;
}

function getPolicyClientId(record) {
  return toText(record?.clientId ?? record?.client_id) || null;
}

function isPolicyExpiringWithin30Days(record, asOfDate) {
  const policy = normalizePolicyRecord(record);
  if (isTerminalPolicyStatus(policy.status)) return false;
  const expiryDate = toValidDate(policy.expiryDate);
  return Boolean(expiryDate && isWithinWindow(expiryDate, asOfDate, 30));
}

function isPolicyActive(record, asOfDate = new Date()) {
  const policy = normalizePolicyRecord(record);
  const st = normalizeStatus(policy.status).toLowerCase();
  const expDate = toValidDate(policy.expiryDate);
  const isPast = expDate && expDate < startOfDay(asOfDate);
  if (isPast && !["renewed", "cancelled", "canceled"].includes(st)) return false;
  return st === "active" || st === "renewed" || st === "bound" || st === "issued" || st === "live" || st === "in force" || st === "in-force";
}

function isPolicyLapsed(record, asOfDate = new Date()) {
  const policy = normalizePolicyRecord(record);
  const expDate = toValidDate(policy.expiryDate);
  const isPast = expDate && expDate < startOfDay(asOfDate);
  const st = normalizeStatus(policy.status).toLowerCase();
  if (isPast && !["renewed", "cancelled", "canceled"].includes(st)) return true;
  return isTerminalPolicyStatus(policy.status);
}

function isFollowupDoneAsOf(record, asOfDate) {
  const followup = normalizeFollowupRecord(record);
  const doneAt = toValidDate(followup.doneAt);
  if (!followup.done) return false;
  return !doneAt || doneAt <= asOfDate;
}

function isFollowupPendingAsOf(record, asOfDate) {
  const followup = normalizeFollowupRecord(record);
  const dueDate = toValidDate(followup.dueDate);
  if (!dueDate) return false;
  if (isFollowupDoneAsOf(followup, asOfDate)) return false;
  return dueDate >= startOfDay(asOfDate);
}

function isFollowupOverdueAsOf(record, asOfDate) {
  const followup = normalizeFollowupRecord(record);
  const dueDate = toValidDate(followup.dueDate);
  if (!dueDate) return false;
  if (isFollowupDoneAsOf(followup, asOfDate)) return false;
  return dueDate < startOfDay(asOfDate);
}

function isClientVisibleAsOf(record, asOfDate) {
  const createdAt = toValidDate(record?.createdAt ?? record?.created_at);
  const status = normalizeStatus(record?.status);
  if (status === "Deleted") return false;
  return !createdAt || createdAt <= asOfDate;
}

function sumRows(rows, mapper) {
  return rows.reduce((sum, row) => sum + (mapper(row) || 0), 0);
}

export function selectTotalPolicies(policies = [], asOf) {
  const asOfDate = toAsOfDate(asOf);
  return (policies || []).filter((policy) => policy && policyIsVisible(policy, asOfDate)).length;
}

export function selectActivePolicies(policies = [], asOf) {
  const asOfDate = toAsOfDate(asOf);
  return (policies || []).filter((policy) => policy && policyIsVisible(policy, asOfDate) && isPolicyActive(policy, asOfDate)).length;
}

export function selectExpiringPolicies30d(policies = [], asOf) {
  const asOfDate = toAsOfDate(asOf);
  return (policies || []).filter((policy) => policy && policyIsVisible(policy, asOfDate) && isPolicyExpiringWithin30Days(policy, asOfDate)).length;
}

export function selectLapsedPolicies(policies = [], asOf) {
  const asOfDate = toAsOfDate(asOf);
  return (policies || []).filter((policy) => policy && policyIsVisible(policy, asOfDate) && isPolicyLapsed(policy, asOfDate)).length;
}

export function selectPremiumBook(policies = [], asOf) {
  const asOfDate = toAsOfDate(asOf);
  return sumRows(
    (policies || []).filter((policy) => policy && policyIsVisible(policy, asOfDate) && isPolicyActive(policy)),
    (policy) => getPolicyPremium(policy)
  );
}

export function selectClientPremiumBook(policies = [], clientId, asOf) {
  const targetId = toText(clientId);
  if (!targetId) return 0;
  return selectPremiumBook(
    (policies || []).filter((policy) => toText(getPolicyClientId(policy)) === targetId),
    asOf
  );
}

export function selectClientPolicySummary(policies = [], clientId, asOf) {
  const targetId = toText(clientId);
  if (!targetId) {
    return {
      totalPolicies: 0,
      activePolicies: 0,
      expiringPolicies30d: 0,
      lapsedPolicies: 0,
      premiumBook: 0,
    };
  }

  const scopedPolicies = (policies || []).filter((policy) => toText(getPolicyClientId(policy)) === targetId);

  return {
    totalPolicies: selectTotalPolicies(scopedPolicies, asOf),
    activePolicies: selectActivePolicies(scopedPolicies, asOf),
    expiringPolicies30d: selectExpiringPolicies30d(scopedPolicies, asOf),
    lapsedPolicies: selectLapsedPolicies(scopedPolicies, asOf),
    premiumBook: selectPremiumBook(scopedPolicies, asOf),
  };
}

export function selectTotalClients(clients = [], asOf) {
  return (clients || []).filter(Boolean).length;
}

export function selectPendingFollowups(followups = [], asOf) {
  const asOfDate = toAsOfDate(asOf);
  return (followups || []).filter((followup) => followup && followup.id && isFollowupPendingAsOf(followup, asOfDate)).length;
}

export function selectOverdueFollowups(followups = [], asOf) {
  const asOfDate = toAsOfDate(asOf);
  return (followups || []).filter((followup) => followup && followup.id && isFollowupOverdueAsOf(followup, asOfDate)).length;
}

export function selectTotalCommissionEarned(commissions = [], asOf) {
  const asOfDate = toAsOfDate(asOf);
  return sumRows(
    (commissions || []).filter((commission) => commission && commission.id && isVisibleAsOf(commission.createdAt || commission.created_at, asOfDate)),
    (commission) => (isReceivedCommission(commission, asOfDate) ? normalizeCommissionRecord(commission).amount : 0)
  );
}

export function selectPendingCommission(commissions = [], asOf) {
  const asOfDate = toAsOfDate(asOf);
  return sumRows(
    (commissions || []).filter((commission) => commission && commission.id && isVisibleAsOf(commission.createdAt || commission.created_at, asOfDate)),
    (commission) => (isReceivedCommission(commission, asOfDate) ? 0 : normalizeCommissionRecord(commission).amount)
  );
}

export function selectCollectionRate(commissions = [], asOf) {
  const received = selectTotalCommissionEarned(commissions, asOf);
  const pending = selectPendingCommission(commissions, asOf);
  const total = received + pending;
  return {
    received,
    pending,
    rate: total > 0 ? Math.round((received / total) * 100) : 0,
  };
}