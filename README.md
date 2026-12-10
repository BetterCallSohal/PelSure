# PelSure

<div align="center">

**The Zero-Cloud, Local-First Operating System for Independent Insurance Brokers Worldwide.**

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](LICENSE)
[![Platform: Windows Desktop](https://img.shields.io/badge/Platform-Windows%20Native-emerald.svg)](https://pelsure.peltelldesignco.com)
[![Storage: 100% Local SQLite](https://img.shields.io/badge/Storage-100%25%20Local%20SQLite-purple.svg)](#-privacy--local-first-architecture)
[![Pricing: 100% Free & Open-Source](https://img.shields.io/badge/Pricing-100%25%20Free%20%26%20Open--Source-orange.svg)](#-the-pelsure-philosophy)

[The Philosophy](#-the-pelsure-philosophy) &bull;
[Key Features](#-core-features) &bull;
[User Guide](docs/USER_GUIDE.md) &bull;
[8 Regional Engines](#-built-for-global-brokers-8-jurisdictions) &bull;
[Privacy & Architecture](#-privacy--local-first-architecture) &bull;
[Installation](#-getting-started) &bull;
[License & Liability Disclaimer](#-license--liability-disclaimer)

</div>

---

## 💡 The PelSure Philosophy

Most modern Agency Management Systems (AMS) force independent brokers into expensive recurring subscriptions ($2,000–$6,000/year per seat), take cuts of their commissions, and upload sensitive client records to third-party cloud servers.

**PelSure changes the paradigm:**
* **Zero Cloud:** All client records, policies, claims, and financials stay strictly on your local PC.
* **100% Free & Open-Source:** No seat fees, no monthly bills, no feature paywalls for agency operations.
* **Keep 100% Commission:** Zero transaction cuts, zero aggregator fees.
* **Offline-First Resilience:** Instant query speeds powered by an embedded local SQLite engine that runs without an internet connection.

---

## 🚀 Core Features

### 🏢 360° Client & Policy Lifecycle Register
* **Unified Client Dossier:** Track individual policyholders and corporate accounts with full policy history, risk notes, linked dependents, and claims history.
* **Complete Lifecycle Management:** Track New Business, Mid-term Endorsements, Renewals, Cancellations, and Lapsed states with instant search and filtering.
* **Local Document Vault:** Store and view statutory certificates, schedules, and claim proofs linked directly to each client.

### ⚡ Multi-Carrier Quoting & Rate Comparison
* **Multi-Line Quoting:** Specialized intake wizards for Motor/Auto, Property/Dwelling, Commercial Lines, Health, and Life.
* **Side-by-Side Comparison Matrix:** Compare premiums, deductibles, and coverages across multiple insurers on a single screen.
* **Live Commission & Tax Preview:** Instant calculations for net premium, statutory taxes, and agency broker commission before binding.

### 📄 Document Studio & Digital Seal Engine
* **10 Statutory Document Types:** Generate Policy Schedules, ACORD 25 Certificates, ACORD 50 Auto ID Cards, Quote Proposals, Claim Vouchers, Endorsements, and Payment Receipts.
* **Agency Stamp & Signature Burner:** Upload your official agency seal and signature to burn directly onto generated documents.
* **Tamper-Evident SHA-256 Signatures:** Cryptographic audit hashing with statutory digital signature notices compliant across international jurisdictions.

### 📡 Renewal Radar & Expiry Alerts
* **Expiry Horizon:** Visual radar bucketing expiring policies into *Due This Month*, *Due in 60 Days*, and *Overdue*.
* **1-Click Renewal Processing:** Clone expiring policy risk data straight back into quoting engines for fast re-broking.

### 📥 5-Lane Smart Data Importer & Backup Engine
* **Universal Spreadsheet Intake:** Auto-detects columns and imports existing CSV/Excel spreadsheets across Clients, Policies, Claims, Commissions, and Transactions.
* **Intelligent Deduplication:** Cross-checks phone numbers, tax IDs, and policy numbers to prevent duplicate records.
* **Automated Local Backups:** Daily rolling snapshots saved to your local disk with 1-click database restore.

### 💰 Commission Reconciliation & Ledger
* **Carrier Statement Auditing:** Import carrier commission statements (CSV/Excel) to reconcile pending vs. received commissions.
* **Collection Analytics:** Real-time visibility into paid vs. overdue carrier payouts with payout discrepancy tracking.

---

## 🌍 Built for Global Brokers (8 Jurisdictions)

PelSure comes pre-configured with national tax formulas, identity masks, and regulatory compliance presets for 8 major jurisdictions:

| Country / Jurisdiction | Currency | Tax Engine | Regulatory Authority | Key ID Systems Supported |
|---|---|---|---|---|
| **India** | ₹ INR | GST (18%) | IRDAI | Aadhaar, PAN, GSTIN |
| **Malaysia** | RM MYR | SST (8%) | BNM | MyKad, SSM Company No |
| **United Kingdom** | £ GBP | IPT (12%) | FCA | National Insurance No (NIN), UTR |
| **United States** | $ USD | State / Surplus Lines | State DOI | SSN, FEIN, Driver License |
| **Singapore** | S$ SGD | GST (9%) | MAS | NRIC, FIN, UEN |
| **United Arab Emirates** | AED | VAT (5%) | CBUAE | Emirates ID, Trade License |
| **Philippines** | ₱ PHP | VAT (12%) | Insurance Commission | PhilSys, SSS, TIN |
| **Global** | $ USD | Configurable | International | Passport, National ID |

---

## 🔒 Privacy & Local-First Architecture

PelSure is engineered as a zero-cloud desktop application. Your data never leaves your computer:

```
┌────────────────────────────────────────────────────────────┐
│                    PelSure Desktop App                     │
│                                                            │
│  React 19 + Tailwind UI         Tauri Native Rust Backend  │
│  ┌──────────────────────┐       ┌────────────────────────┐ │
│  │ Modern Dark/Light UI │◀─IPC─▶│ Native SQLite (Drizzle)│ │
│  │ Document Studio      │       │ Local File System      │ │
│  │ Renewal Radar        │       │ SHA-256 Hasher         │ │
│  └──────────────────────┘       └────────────────────────┘ │
└─────────────────────────────┬──────────────────────────────┘
                              │
                    100% Local Device Storage
                    (Zero Cloud Telemetry)
```

---

## 🛡️ Official Distribution & Zero-Tracking Guarantee

To safeguard confidential policyholder records, agency client lists, and financial books:

> [!IMPORTANT]
> **Only install PelSure binaries and verified add-ons from our official channels:**
> * **Official Website:** [pelsure.peltelldesignco.com](https://pelsure.peltelldesignco.com)
> * **Official GitHub Repository:** [github.com/BetterCallSohal/pelsure](https://github.com/BetterCallSohal/pelsure)

* **Zero Tracking & Zero Telemetry:** Official PelSure releases contain absolutely zero analytics trackers, telemetry daemons, or hidden cloud calls.
* **100% Offline SQLite Database:** Your client data (`pelsure.db`) remains strictly on your local disk.
* **Malware & Tamper Defense:** Unofficial third-party re-uploads, torrents, or cracked modifications may contain keyloggers, ransomware, or malicious spyware engineered to compromise client data. Always ensure your copies originate from our official domain or repository.


---

## 💻 Getting Started

### For Insurance Brokers (Windows Desktop App)
Download the standalone offline installer:
* **Official Website:** [pelsure.peltelldesignco.com](https://pelsure.peltelldesignco.com)
* Download and run `PelSure_Beta_Installer.exe` to launch your private broker workspace.

### For Developers (Building from Source)

#### Prerequisites
* [Node.js](https://nodejs.org/) (v18 or higher)
* [Rust & Cargo](https://rustup.rs/) (latest stable)
* Git

#### Installation Steps
```bash
# Clone the repository
git clone https://github.com/BetterCallSohal/pelsure.git

# Navigate to project root
cd pelsure

# Install dependencies
npm install

# Run in Web Development mode
npm run dev

# Run in Native Tauri Desktop mode
npm run tauri dev
```

#### Production Build
```bash
# Build desktop installer (.exe)
npm run tauri build
```

---

## 🤝 Contributing

We welcome contributions from developers, actuaries, and insurance professionals worldwide. Please review [CONTRIBUTING.md](CONTRIBUTING.md) and [LICENSING.md](LICENSING.md) before submitting pull requests.

---

## 📄 License & Liability Disclaimer

### 1. GNU Affero General Public License v3.0 (AGPL-3.0)
PelSure is free, open-source software licensed under the **GNU Affero General Public License v3.0**. You are free to inspect, run, modify, and build upon this software. See the [LICENSE](LICENSE) file for complete legal terms.

### 2. Trademark & Brand Ownership
The names **"PelSure"**, **"Peltell"**, **"Peltell Design Co."**, and all associated logos, icons, and visual branding are proprietary trademarks of **Peltell Design Co.**. You may not distribute modified forks using the PelSure name or branding.

### 3. Absolute "AS IS" & Zero Liability Disclaimer
> [!CAUTION]
> PelSure is provided **"AS IS"** and **"AS AVAILABLE"**, without warranty of any kind, express or implied. Under no circumstances shall **Peltell Design Co.**, its founder(s), or contributors be held liable for any data loss, database corruption, software crashes, financial discrepancies, quote errors, or regulatory penalties. Users maintain sole responsibility for verifying all calculations and keeping regular independent backups of their local database (`pelsure.db`).

---

<div align="center">

Copyright &copy; 2026 **Peltell Design Co.** All rights reserved.  
Website: [pelsure.peltelldesignco.com](https://pelsure.peltelldesignco.com)

</div>
