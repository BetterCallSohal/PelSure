# Security Policy & Vulnerability Disclosure

PelSure is committed to providing a secure, 100% private, and offline-first operating environment for independent insurance brokerages worldwide.

---

## 🔒 Supported Versions

We provide active security fixes for the latest release branch:

| Version | Supported | Status |
|---|:---:|---|
| **1.0.x** | ✅ | Active Security Maintenance |
| < 1.0.0 | ❌ | End of Life (Deprecated) |

---

## 🛡️ Core Security Architecture

PelSure operates under strict security boundaries:
1. **Zero External Telemetry:** PelSure never dials external servers, reports usage statistics, or transmits client database records over the internet.
2. **Local SQLite Persistence:** All sensitive policyholder records, identification documents, and financial ledgers reside strictly in `pelsure.db` on your local filesystem.
3. **Hardware-Signed Documents:** Document generation uses SHA-256 cryptographic hashing to ensure certificates of insurance and schedules remain tamper-evident.

---

## 🚨 Reporting a Vulnerability

If you discover a security vulnerability or potential privacy leak in PelSure:

1. **Do not disclose publicly:** Please do not file public GitHub issues for critical security vulnerabilities or exploits.
2. **Contact Security Directly:** Email our engineering and security team at:
   * **`security@pelsure.peltelldesignco.com`**
3. **What to include:**
   * A clear description of the vulnerability.
   * Step-by-step reproduction instructions or proof-of-concept.
   * Expected impact on local data integrity.
4. **Response Timeline:** We will acknowledge receipt within **24 hours** and work promptly to release a verified security patch.

---

<div align="center">

Copyright &copy; 2026 **Peltell Design Co.** All rights reserved.  
Website: [pelsure.peltelldesignco.com](https://pelsure.peltelldesignco.com)

</div>
