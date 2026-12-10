<img width="1920" height="1080" alt="image" src="https://github.com/user-attachments/assets/316dd2e6-b4a0-42d7-97a1-484231d1be2e" /># PelSure

<div align="center">

**The Zero-Cloud, Local-First Operating System for Independent Insurance Brokers Worldwide.**

[![Release: v1.0.2](https://img.shields.io/badge/Release-v1.0.2-38bdf8.svg)](https://github.com/BetterCallSohal/PelSure/releases/latest)
[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](LICENSE)
[![Platform: Windows 10/11 64-bit](https://img.shields.io/badge/Platform-Windows%2010%2F11%20(64--bit)-10b981.svg)](https://pelsure.peltelldesignco.com)
[![Storage: 100% Local SQLite](https://img.shields.io/badge/Storage-100%25%20Local%20SQLite-a855f7.svg)](#-privacy--local-first-architecture)
[![Pricing: Free Core Forever](https://img.shields.io/badge/Pricing-Free%20Core%20Forever-f59e0b.svg)](#-the-pelsure-philosophy)

[Walkthrough](#-walkthrough--dashboard) &bull;
[Philosophy](#-the-pelsure-philosophy) &bull;
[Features](#-core-features) &bull;
[8 Jurisdictions](#-built-for-global-brokers-8-jurisdictions) &bull;
[Safe Install & SHA-256](#-getting-started) &bull;
[User Guide](docs/USER_GUIDE.md) &bull;
[License](#-license--liability-disclaimer)

---

[Download v1.0.2 on GitHub (.exe &bull; 9.20 MB)](https://github.com/BetterCallSohal/PelSure/releases/latest/download/PelSure_1.0.2_x64-setup.exe) &bull;
[Official Website](https://pelsure.peltelldesignco.com/) &bull;
[Safe Install Guide](https://pelsure.peltelldesignco.com/#install-guide) &bull;
[Privacy Policy](https://pelsure.peltelldesignco.com/privacy-policy/)

</div>

---

## 🎥 Walkthrough & Dashboard



https://github.com/user-attachments/assets/99c35fc5-33cf-4757-8a4c-7807924537ab



<img width="1919" height="1033" alt="dashboard-preview" src="https://github.com/user-attachments/assets/c851cf5f-a75a-4edc-bcc0-b120d715fb23" />


---

## 💡 The PelSure Philosophy

Most Agency Management Systems (AMS) like Applied Epic and EZLynx lock independent brokers into recurring subscriptions ($2,000–$6,000/year per seat), slow browser tabs, and vendor-hosted databases.

**PelSure takes a local-first approach:**
* **Zero Cloud Lock-In:** Client records, policy schedules, claims, and financial ledgers stay strictly on your Windows machine.
* **100% Free & Open-Source Core:** Zero seat licenses, zero monthly bills, and zero artificial client or policy caps.
* **Keep 100% Commission:** Zero transaction cuts, zero aggregator fees, and zero per-message WhatsApp API markups.
* **Offline-First Speed:** Runs natively inside Tauri + Rust + embedded SQLite (`9.20 MB` installer) even with zero internet connection.

---

## 🚀 Core Features

### 🏢 360° Client & Policy Lifecycle Register
* **Unified Client Dossier:** Manage individual policyholders and corporate entities with policy history, risk notes, dependents, and claims records.
* **Complete Lifecycle Tracking:** Track New Business, Mid-Term Endorsements, Renewals, Cancellations, and Lapsed states with instant local search.
* **Local Document Vault:** Attach statutory certificates, schedules, and ID documents linked directly to each client.

### ⚡ Multi-Carrier Quoting & Rate Comparison
* **Multi-Line Intake:** Dedicated workflows for Motor/Auto, Property/Dwelling, Commercial Lines, Health, and Life policies.
* **Side-by-Side Comparison Matrix:** Compare carrier premiums, deductibles, and coverages on a single screen and export branded executive quote PDFs.
* **Live Commission & Tax Preview:** Instant net premium, statutory tax, and broker commission calculations before binding.

### 📱 1-Click Desktop WhatsApp Dispatch
* **Direct `whatsapp://send` Protocol:** Dispatch quote summaries, renewal notices, and schedules directly through your installed WhatsApp desktop app with zero SMS or third-party gateway fees.

### 📄 Document Studio & Digital Seal Engine
* **10 Statutory Document Types:** Generate Policy Schedules, ACORD 25 Certificates, ACORD 50 Auto ID Cards, Quote Proposals, Claim Vouchers, Endorsements, and Payment Receipts.
* **Agency Stamp & Signature Burner:** Embed your agency seal and authorized signature directly onto generated PDF documents.
* **Tamper-Evident SHA-256 Signatures:** Cryptographic document audit hashing across supported jurisdictions.

### 📡 Renewal Radar & Expiry Alerts
* **Expiry Horizon:** Visual radar grouping expiring policies into *Due This Month*, *Due in 60 Days*, and *Overdue*.
* **1-Click Re-Broking:** Clone expiring policy terms straight back into the quoting engine for fast renewals.

### 📥 5-Lane Master Data Importer & Local Backup
* **Zero-Manual Migration:** Auto-detects and maps CSV/Excel exports from Applied Epic, EZLynx, HawkSoft, Acturis, or spreadsheets across 5 lanes: Clients, Policies, Claims, Commissions, and Transactions.
* **Pre-Commit Deduplication:** Validates duplicates on phone numbers, tax IDs, and policy numbers before committing to SQLite.
* **Sovereign Local Backups:** Rolling local snapshots and 1-click export to standard CSV/Excel or standalone `.sqlite` files.

### 💰 Commission Reconciliation & Ledger
* **Carrier Statement Auditing:** Import carrier commission statements (CSV/Excel) to reconcile pending vs. received payouts and spot discrepancies.

### 🧠 Optional On-Device AI Extensions (`.bplugin`)
* **Core Lite Extractor (`4 GB RAM`, Free):** Deterministic regex & OCR rule engine for digital PDF, Excel, and CSV policy slips.
* **Standard AI (`8 GB RAM`) & Pro Vision (`16 GB+ RAM`):** Optional local LLaMA 3.2 and Qwen2.5-VL packages running offline on your hardware.

---

## 🌍 Built for Global Brokers (8 Jurisdictions)

PelSure includes regional currency presets, tax calculations, identity validation masks, and regulatory formatting across 8 jurisdictions:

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

PelSure is engineered as a zero-cloud desktop application. Your brokerage database stays on your physical drive:

```
┌────────────────────────────────────────────────────────────┐
│                 PelSure v1.0.2 Desktop App                 │
│                                                            │
│  React 19 + Tailwind UI         Tauri Native Rust Backend  │
│  ┌──────────────────────┐       ┌────────────────────────┐ │
│  │ Dark/Light UI        │◀─IPC─▶│ Local SQLite (Drizzle) │ │
│  │ Document Studio      │       │ Local File Vault       │ │
│  │ Renewal Radar        │       │ SHA-256 Hasher         │ │
│  └──────────────────────┘       └────────────────────────┘ │
└─────────────────────────────┬──────────────────────────────┘
                              │
                    100% Local Device Storage
                    (Zero Cloud Telemetry)
```

---

## 🛡️ Official Distribution & Zero-Tracking Guarantee

> [!IMPORTANT]
> **Only install PelSure binaries and `.bplugin` add-ons from official channels:**
> * **Official Website:** [pelsure.peltelldesignco.com](https://pelsure.peltelldesignco.com/)
> * **Official GitHub Releases:** [github.com/BetterCallSohal/PelSure/releases](https://github.com/BetterCallSohal/PelSure/releases)

* **Zero Tracking & Zero Telemetry:** Clean `v1.0.2` builds contain zero analytics SDKs, zero user tracking beacons, and zero background cloud uploads.
* **Full Privacy Policy:** [pelsure.peltelldesignco.com/privacy-policy/](https://pelsure.peltelldesignco.com/privacy-policy/)

---

## 💻 Getting Started

### Option A: Windows Desktop Installer (v1.0.2 — Recommended for Brokers)
1. **Download the Installer (`9.20 MB` / Windows 10 & 11, 64-bit):**
   * **GitHub Release (Primary):** [PelSure_1.0.2_x64-setup.exe](https://github.com/BetterCallSohal/PelSure/releases/latest/download/PelSure_1.0.2_x64-setup.exe)
   * **Website Mirror:** [PelSure_Installer.exe](https://pelsure.peltelldesignco.com/PelSure_Installer.exe)
2. **Verify Checksum (Optional):**
   * **Exact Size:** `9,646,093 bytes` (`9.20 MB`)
   * **SHA-256:** `d1e883523a8b35e05daed9e55f61c1eab94e0f09df204173d875778165eef680`
   ```powershell
   Get-FileHash "$HOME\Downloads\PelSure_1.0.2_x64-setup.exe" -Algorithm SHA256
   ```
3. **Windows Defender SmartScreen Notice:**
   Commercial EV code-signing certificates cost $400–$600/year. Because PelSure is 100% free and open-source under AGPL-3.0, Windows SmartScreen displays a prompt on new releases until download volume builds reputation. After verifying the SHA-256 hash above, click **More info → Run anyway** (full steps at [pelsure.peltelldesignco.com/#install-guide](https://pelsure.peltelldesignco.com/#install-guide)).

### Option B: Build From Source (Developers)

#### Prerequisites
* [Node.js](https://nodejs.org/) (v18+)
* [Rust & Cargo](https://rustup.rs/) (latest stable)
* Git

```bash
# Clone the repository
git clone https://github.com/BetterCallSohal/PelSure.git
cd PelSure

# Install dependencies
npm install

# Run in native Tauri desktop development mode
npm run tauri dev

# Build production Windows installer (.exe)
npm run tauri build
```

---

## 🤝 Contributing

Contributions from developers, actuaries, and insurance brokers are welcome. Review [CONTRIBUTING.md](CONTRIBUTING.md) and [LICENSING.md](LICENSING.md) before opening a pull request.

**Contributors & Acknowledgments**
Lovepreet Singh (https://github.com/BetterCallSohal) — Creator, Architecture & Lead Engineering
Muskan ([@Muskan-9999](https://github.com/Muskan-9999)) — Database QA, Software Testing & Early Feedback

---

## 📄 License & Liability Disclaimer

### 1. GNU Affero General Public License v3.0 (AGPL-3.0)
PelSure is free, open-source software licensed under **GNU AGPL v3.0**. See [LICENSE](LICENSE) for full terms.

### 2. Trademark & Brand Ownership
The names **"PelSure"**, **"Peltell"**, **"Peltell Design Co."**, and all associated logos and visual branding are proprietary trademarks of **Peltell Design Co.**. Modified forks may not be distributed using the PelSure name or branding.

### 3. Absolute "AS IS" & Zero Liability Disclaimer
> [!CAUTION]
> PelSure is provided **"AS IS"** and **"AS AVAILABLE"**, without warranty of any kind, express or implied. Under no circumstances shall **Peltell Design Co.**, its founder(s), or contributors be held liable for any data loss, database corruption, software crashes, financial discrepancies, quote errors, or regulatory penalties. Users maintain sole responsibility for verifying all calculations and maintaining regular independent backups of their local database.

---

<div align="center">

Copyright &copy; 2026 **Peltell Design Co.** All rights reserved.  
Website: [pelsure.peltelldesignco.com](https://pelsure.peltelldesignco.com/) &bull; Privacy Policy: [pelsure.peltelldesignco.com/privacy-policy/](https://pelsure.peltelldesignco.com/privacy-policy/)

</div>
