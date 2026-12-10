import { describe, it, expect } from "vitest";
import {
  normalizePolicyNumberKey,
  detectColumnMapping,
  reconcileCommissionStatement,
  generateDisputeNotice,
} from "./commissionReconciliation.js";

describe("Carrier Commission Statement Reconciliation Engine", () => {
  it("normalizes policy number keys accurately", () => {
    expect(normalizePolicyNumberKey("POL-IN-2026-0001")).toBe("POLIN20260001");
    expect(normalizePolicyNumberKey("pol_123_abc")).toBe("POL123ABC");
    expect(normalizePolicyNumberKey("   ")).toBe("");
    expect(normalizePolicyNumberKey(null)).toBe("");
  });

  it("detects statement column mappings automatically from header variations", () => {
    const headers = [
      "Policy No.",
      "Insured Name",
      "Gross Written Premium",
      "Commission Rate %",
      "Net Brokerage Paid",
      "Cheque Ref No",
      "Statement Date",
    ];

    const mapping = detectColumnMapping(headers);
    expect(mapping.policyNumber).toBe("Policy No.");
    expect(mapping.clientName).toBe("Insured Name");
    expect(mapping.grossPremium).toBe("Gross Written Premium");
    expect(mapping.commissionRate).toBe("Commission Rate %");
    expect(mapping.commissionAmount).toBe("Net Brokerage Paid");
    expect(mapping.paymentRef).toBe("Cheque Ref No");
    expect(mapping.statementDate).toBe("Statement Date");
  });

  it("accurately classifies exact matches, short-payment variances, and missing items", () => {
    const mockStatementRows = [
      {
        "Policy No": "POL-2026-001",
        "Insured": "John Doe",
        "Gross": "10000",
        "Rate": "15",
        "Paid": "1500", // Exact match (15% of 10000)
      },
      {
        "Policy No": "POL-2026-002",
        "Insured": "Acme Corp",
        "Gross": "20000",
        "Rate": "10",
        "Paid": "1600", // Short-payment (Expected 15% / 3000, paid 1600 -> variance)
      },
      {
        "Policy No": "POL-2026-999", // Unmatched (not in PelSure)
        "Insured": "Unknown Person",
        "Gross": "5000",
        "Rate": "10",
        "Paid": "500",
      },
    ];

    const mockPolicies = [
      {
        id: "pol-1",
        policyNumber: "POL-2026-001",
        premium: 10000,
        commissionRate: 15,
        commissionAmount: 1500,
        clientId: "client-1",
      },
      {
        id: "pol-2",
        policyNumber: "POL-2026-002",
        premium: 20000,
        commissionRate: 15,
        commissionAmount: 3000,
        clientId: "client-2",
      },
      {
        id: "pol-3",
        policyNumber: "POL-2026-003", // Incepted in PelSure, but missing from statement
        premium: 8000,
        commissionRate: 12,
        commissionAmount: 960,
        clientId: "client-3",
        status: "Active",
      },
    ];

    const mockCommissions = [
      { id: "comm-1", policyId: "pol-1", amount: 1500, percentage: 15, status: "pending" },
      { id: "comm-2", policyId: "pol-2", amount: 3000, percentage: 15, status: "pending" },
      { id: "comm-3", policyId: "pol-3", amount: 960, percentage: 12, status: "pending" },
    ];

    const mockClients = [
      { id: "client-1", displayName: "John Doe" },
      { id: "client-2", displayName: "Acme Corp" },
      { id: "client-3", displayName: "Global Tech" },
    ];

    const mapping = {
      policyNumber: "Policy No",
      clientName: "Insured",
      grossPremium: "Gross",
      commissionRate: "Rate",
      commissionAmount: "Paid",
    };

    const result = reconcileCommissionStatement(
      mockStatementRows,
      mapping,
      mockPolicies,
      mockCommissions,
      mockClients,
      { tolerance: 1.0 }
    );

    // Assertions
    expect(result.matchedItems.length).toBe(1);
    expect(result.matchedItems[0].rawPolicyNo).toBe("POL-2026-001");
    expect(result.matchedItems[0].status).toBe("matched");

    expect(result.varianceItems.length).toBe(1);
    expect(result.varianceItems[0].rawPolicyNo).toBe("POL-2026-002");
    expect(result.varianceItems[0].varianceType).toBe("underpaid");
    expect(result.varianceItems[0].varianceAmount).toBe(1400); // 3000 expected - 1600 paid = 1400 shortfall

    expect(result.unmatchedItems.length).toBe(1);
    expect(result.unmatchedItems[0].rawPolicyNo).toBe("POL-2026-999");
    expect(result.unmatchedItems[0].status).toBe("unmatched");

    expect(result.uncollectedItems.length).toBe(1);
    expect(result.uncollectedItems[0].rawPolicyNo).toBe("POL-2026-003");
    expect(result.uncollectedItems[0].status).toBe("uncollected");

    expect(result.kpis.totalStatementPaid).toBe(3600); // 1500 + 1600 + 500
    expect(result.kpis.totalVarianceShortfall).toBe(1400);
    expect(result.kpis.totalUncollectedBrokerage).toBe(960);
  });

  it("generates a professional short-payment dispute notice", () => {
    const mockDiscrepancies = [
      {
        rawPolicyNo: "POL-2026-002",
        statementClient: "Acme Corp",
        statementGross: 20000,
        expectedRate: 15,
        statementPaid: 1600,
        varianceAmount: 1400,
        varianceType: "underpaid",
      },
    ];

    const notice = generateDisputeNotice(mockDiscrepancies, "Tata AIG", "2026-08-14", "₹");
    expect(notice).toContain("Tata AIG");
    expect(notice).toContain("POL-2026-002");
    expect(notice).toContain("Acme Corp");
    expect(notice).toContain("₹1,400.00");
    expect(notice).toContain("Short-Payment Discrepancy Notice");
  });
});
