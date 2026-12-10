# Changelog

All notable changes to **PelSure** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.0.0] - 2026-09-14

### Initial Public Release — Solo Broker Open Source Edition

#### 🚀 Highlights & Architecture
- **Zero-Cloud & Local-First:** 100% offline-capable desktop runtime powered by Tauri v2 and SQLite (rokeros.db).
- **Data Sovereignty:** All client records, policy schedules, claims, and financial ledgers reside locally on your PC.
- **Enterprise Dark & Light Design System:** 60 FPS desktop experience, custom floating popovers, and instant command palette (Ctrl+K).

#### 🏢 Multi-Region Coverage
- Built-in multi-region profiles with dynamic taxes, actuarial fields, and currency symbols:
  - **Malaysia (MY):** Ringgit (RM), SST 8%, Stamp Duty RM 10, MyKad NRIC decoding, SSM registration.
  - **Singapore (SG):** SGD (S$), GST 9%, NRIC/FIN verification, UEN registration.
  - **India (IN):** INR (₹), GST 18%, PAN, Aadhaar, GSTIN support.
  - **United Kingdom (UK):** GBP (£), IPT 12%, NINO, Companies House CRN.
  - **United States (US):** USD ($), SSN / EIN, State & Zip Code rules, MM/DD/YYYY date parsing.
  - **United Arab Emirates (UAE):** AED (د.إ), VAT 5%, Emirates ID.
  - **Philippines (PH):** PHP (₱), DST / Premium Tax 12.5%, TIN, SSS.
  - **Global:** Configurable international default.

#### 📊 Core Features
- **Executive Command Center:** Real-time GWP volume, Commission ledger, Class mix breakdown, 30-day Renewal Radar, and actionable task alerts.
- **Client Management:** 360° portfolio overview, multi-policy slide drawers, national ID actuarial decoders, and cascade delete protection.
- **Quoting Engines:** 6-step AutoQuote (Motor) wizard with live government registry lookup, Commercial Lines multi-peril rating, and Generic Lines (Medical, Life, Travel, PA).
- **Policy & Endorsement Ledger:** 1:1 flat tables, mid-term adjustments (MTA), cancellations, refunds, and PDF schedule generation.
- **Claims Management:** Full incident loss tracker, reserve accounting, and adjuster report uploads.
- **Commission Reconciliation:** Automated carrier statement import with variance detection (Match, Short-Paid, Over-Paid, Missing).
- **Data Migration Subsystem:** High-speed CSV and Excel import with topological dependency resolution and automated QA runner.
- **Security & Privacy:** Argon2id master password hashing, activity-based auto-lock, 1-click privacy masking (Ctrl+Shift+P), AES-256-GCM encrypted backups, and Content Security Policy (CSP).
- **AI Copilot (BYOK):** Context-aware local RAG engine with strict read-only SQL table whitelisting.
