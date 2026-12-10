# PelSure User Guide & Broker Operating Manual

Welcome to the **PelSure** comprehensive user guide. PelSure is a zero-cloud, local-first desktop operating system engineered specifically for independent insurance brokerages, agencies, and advisors worldwide.

---

## 📑 Table of Contents

1. [Architecture & Data Privacy](#1-architecture--data-privacy)
2. [Initial Agency Setup](#2-initial-agency-setup)
3. [Client Management & KYC](#3-client-management--kyc)
4. [Multi-Carrier Quoting Engine](#4-multi-carrier-quoting-engine)
5. [Policy Lifecycle & Endorsements](#5-policy-lifecycle--endorsements)
6. [Renewal Radar & Expiry Alerts](#6-renewal-radar--expiry-alerts)
7. [Document Studio & Digital Seal Engine](#7-document-studio--digital-seal-engine)
8. [Spreadsheet Importer (5-Lane Data Migration)](#8-spreadsheet-importer-5-lane-data-migration)
9. [Commission Reconciliation & Accounting](#9-commission-reconciliation--accounting)
10. [Local Database Backup & Security Best Practices](#10-local-database-backup--security-best-practices)

---

## 1. Architecture & Data Privacy

Unlike conventional cloud-based Agency Management Systems (AMS), PelSure operates under an **offline-first, zero-cloud architecture**:

* **Local SQLite Database (`pelsure.db`):** All clients, policies, notes, and financial figures are written directly to your local computer's drive.
* **Zero Cloud Dial-Home:** PelSure performs no external network pings, telemetry reporting, or cloud synchronization. Your customer list cannot be scraped, monetized, or held hostage.
* **Works 100% Offline:** You can quote, bind, issue documents, and audit records with or without an active internet connection.

---

## 2. Initial Agency Setup

When you first launch PelSure:

1. **Select Regional Preset:** Go to **Settings &rarr; Regional Settings** and choose your operating jurisdiction:
   * **India:** IRDAI compliant (Aadhaar, PAN, GSTIN, 18% GST).
   * **Malaysia:** BNM compliant (MyKad, SSM, 8% SST).
   * **United Kingdom:** FCA compliant (NIN, UTR, 12% IPT).
   * **United States:** State DOI compliant (SSN, FEIN, Surplus Lines).
   * **Singapore:** MAS compliant (NRIC, UEN, 9% GST).
   * **United Arab Emirates:** CBUAE compliant (Emirates ID, Trade License, 5% VAT).
   * **Philippines:** Insurance Commission compliant (PhilSys, TIN, 12% VAT).
   * **Global:** Customizable multi-currency format.
2. **Agency Profile & Regulatory License:** Enter your official agency name, registered address, and regulator license number.
3. **Digital Seal & Signature:**
   * Go to **Settings &rarr; Signature & Seal Studio**.
   * Upload your agency’s official circular stamp/seal and authorized broker signature (PNG/SVG with transparent background).
   * These assets are stored locally and embedded automatically onto statutory certificates, schedules, and invoices.

---

## 3. Client Management & KYC

* **Create Client:** Press `Ctrl + N` or click **Clients &rarr; New Client**.
* **Individual vs. Corporate:** Select entity type. Corporate profiles allow entering business registration numbers, tax identifiers, and linking corporate group members.
* **Statutory KYC Masks:** ID fields automatically validate format based on your active country (e.g., verifying 12-digit Indian Aadhaar, 12-digit Malaysian MyKad, or 9-digit US SSN).
* **Client Dossier:** Click any client to view their 360° timeline: active policies, claims history, quote drafts, and stored documents.

---

## 4. Multi-Carrier Quoting Engine

* **New Quote:** Click **Quotes &rarr; New Quote** and select your line of business:
  * Motor / Private Vehicle / Commercial Fleet
  * Property / Commercial Fire & Perils / Homeowners
  * Health / Individual & Group Medical
  * Life & Personal Accident
  * Marine & Inland Transit
* **Carrier Comparison Matrix:** Enter rate options across multiple insurance carriers (e.g. Allianz, Zurich, AXA, Chubb, ICICI Lombard, etc.).
* **Instant Calculation:** PelSure automatically breaks down:
  * Gross Premium &rarr; Statutory Taxes &rarr; Stamp Duty &rarr; Net Payable &rarr; Broker Commission.
* **Export Proposal:** Generate an executive side-by-side comparison PDF with 1-click for your client to review.

---

## 5. Policy Lifecycle & Endorsements

* **Binding Policies:** When a quote is accepted, click **Bind to Policy**. The quote reference is permanently linked, and a new policy record is established.
* **Mid-Term Endorsements:**
  * Open any active policy and click **Create Endorsement**.
  * Adjust vehicle details, insured sum, or add riders.
  * PelSure generates an official Endorsement Schedule with calculated pro-rata premium adjustments.
* **Lifecycle States:** Easily track policies across *Active*, *Renewed*, *Cancelled*, *Lapsed*, and *Expired*.

---

## 6. Renewal Radar & Expiry Alerts

* **Renewal Horizon:** Navigate to **Renewals** to see all policies categorized by expiration window:
  * *Due This Month*
  * *Due Next Month (60 Days)*
  * *Overdue / In Grace Period*
* **1-Click Re-Quote:** Clone expiring policy risk data straight back into quoting engines to review rate changes with competing carriers.

---

## 7. Document Studio & Digital Seal Engine

PelSure includes 10 statutory document templates built to international insurance standards:

1. **Policy Schedule / Certificate of Insurance**
2. **ACORD 25 Certificate of Liability (US Standard)**
3. **ACORD 50 Auto Identification Card (US Standard)**
4. **Executive Quote Comparison Proposal**
5. **Commercial Debit Note / Premium Invoice**
6. **Official Payment Receipt**
7. **Endorsement Certificate**
8. **Claim Voucher & Loss Settlement Notice**
9. **Tax Invoice with Statutory Breakdowns**
10. **Pro-Forma Policy Estimate**

### Tamper-Evident SHA-256 Signatures
Every document generated in PelSure is stamped with a cryptographic SHA-256 hash, creation timestamp, and your official agency digital seal. This ensures document integrity and provides audit-grade evidence for regulatory compliance.

---

## 8. Spreadsheet Importer (5-Lane Data Migration)

Migrate your agency’s existing books from Excel or CSV spreadsheets into PelSure with zero data loss:

1. Go to **Migration Center &rarr; Smart Importer**.
2. Select your data lane:
   * **Lane 1: Clients** (Names, contact info, national IDs, addresses)
   * **Lane 2: Policies** (Policy numbers, carriers, effective/expiry dates, premiums)
   * **Lane 3: Claims** (Claim IDs, incident dates, loss amounts, statuses)
   * **Lane 4: Commissions** (Carrier statements, payout percentages, reconciled flags)
   * **Lane 5: Transactions** (Ledger records, payments, installments)
3. **Automatic Column Auto-Detection:** PelSure reads your spreadsheet headers and maps them to database fields.
4. **Deduplication Check:** Automatically checks for duplicate policy numbers and phone records before committing data to disk.

---

## 9. Commission Reconciliation & Accounting

* **Import Carrier Statements:** Upload CSV/Excel statements received from insurance underwriters.
* **Auto-Match:** Reconcile expected agency commission against actual payouts received.
* **Discrepancy Highlighting:** Flag underpaid commissions, overdue settlement terms, and unpaid agency fees.

---

## 10. Local Database Backup & Security Best Practices

Because PelSure is local-first, **your data security is completely in your control**:

1. **Database Location:** All data is stored in the local SQLite database file named `pelsure.db` inside your application directory.
2. **Automated Daily Backups:** PelSure includes an automatic rolling snapshot scheduler in **Settings &rarr; Database & Backup**.
3. **Manual Snapshot:** Click **Create Backup Snapshot** anytime to create a timestamped `.db` backup file.
4. **Recommended Agency Practice:**
   * Copy your weekly backup snapshot to an external encrypted USB drive or your agency's private secure storage.
   * If switching computers, simply install PelSure on the new computer and use **Restore Database** to restore your complete agency workspace instantly.

---

<div align="center">

**PelSure — Built with ❤️ for Independent Brokers Worldwide.**  
Website: [pelsure.peltelldesignco.com](https://pelsure.peltelldesignco.com) &bull; Developed by **Peltell Design Co.**

</div>
