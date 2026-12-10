# Contributing to PelSure

Thank you for your interest in contributing to **PelSure**! 

PelSure is a 100% free, open-source, local-first Operating System built specifically for independent insurance brokers worldwide. Whether you are an insurance broker, actuary, software engineer, or designer, your contributions help protect independent brokerages from predatory cloud software and high seat fees.

---

## 🌟 Ways You Can Contribute

You don't need to be a developer to contribute to PelSure:

### 1. Insurance Brokers & Actuaries
* **Regional Rules & Tax Engines:** Help us expand our regional compliance engines (e.g., updating statutory GST/VAT/IPT tax rates, stamp duty rules, or carrier commission formulas for your country).
* **Document Templates:** Suggest statutory forms, endorsement clauses, and schedules required by your national insurance authority (such as IRDAI, BNM, FCA, MAS, or US State DOIs).
* **Workflow Feedback:** Share real-world agency operational pain points to help us refine quoting and renewal flows.

### 2. Bug Reports & Feature Requests
* Search existing [GitHub Issues](https://github.com/BetterCallSohal/pelsure/issues) to ensure your issue hasn't already been reported.
* Open a new issue with:
  * A concise, descriptive title.
  * Clear step-by-step reproduction instructions.
  * Expected vs. actual behavior.
  * Your operating system (Windows 10/11, macOS, Linux).

### 3. Developers & Designers
* Fix open issues or improve SQLite query performance.
* Enhance accessibility, dark mode contrast, and responsive layout polish.
* Expand unit test coverage across our rating engines and reconciliation calculators.

---

## 🛠️ Developer Setup

### Prerequisites
* [Node.js](https://nodejs.org/) (v18 or higher)
* [Rust & Cargo](https://rustup.rs/) (latest stable, required for native desktop builds)
* [Git](https://git-scm.com/)

### Clone and Install
```bash
# Clone your fork
git clone https://github.com/BetterCallSohal/pelsure.git
cd pelsure

# Install dependencies
npm install
```

### Running Locally
```bash
# Run in web development mode (instant HMR)
npm run dev

# Run as native desktop application (Tauri Rust shell)
npm run tauri dev
```

### Verification & Testing
Before submitting any pull request, ensure the build passes cleanly:
```bash
npm run build
```

---

## 📐 Core Architecture & Coding Standards

To preserve PelSure’s enterprise stability and zero-cloud promise, all contributions must adhere to these rules:

### 1. Zero Cloud Telemetry & Absolute Privacy
* **No External Network Pings:** PelSure must remain 100% functional without an active internet connection.
* **No Telemetry or Tracking:** Never add analytics SDKs, third-party tracking scripts, or background telemetry. Any PR introducing external data leaks will be immediately closed.
* **Local SQLite Storage:** All data mutations must persist strictly to the local `pelsure.db` SQLite database using our Drizzle ORM and query layer (`src/db/`).

### 2. Strict Design System (No Raw Browser Controls)
* **Never use unstyled native HTML `<select>` or raw OS pickers.**
* Always use custom PelSure design system components: floating popovers with solid opaque backgrounds (`bg-card`), high elevation (`z-[100]`), borders, shadows, outside-click handlers, and `Escape` key listeners.
* **Icons:** Use canonical icons from `@phosphor-icons/react`. Do not insert raw OS emojis in core workflows.

### 3. State & ID Immutability
* Viewing or editing existing records (Quotes, Policies, Clients) must **never** mutate, re-seed, or increment unique identifiers (e.g., `QUO-MY-2026-0010` must retain its exact reference).

---

## 🚀 Submitting a Pull Request (PR)

1. **Fork the Repository:** Create your own fork on GitHub.
2. **Create a Feature Branch:**
   ```bash
   git checkout -b feat/add-nz-tax-rules
   ```
3. **Commit with Meaningful Messages:**
   ```bash
   git commit -m "feat(rules): add New Zealand statutory fire levy and GST rules"
   ```
4. **Push to Your Fork:**
   ```bash
   git push origin feat/add-nz-tax-rules
   ```
5. **Open a Pull Request:** Submit your PR against the `main` branch with a clear summary of your changes and verification steps.

---

## 📄 License & Contributor Agreement

By contributing to PelSure, you agree that:
1. Your contributions will be licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0)**.
2. **Peltell Design Co.** retains overall project stewardship, copyright governance, and trademark rights to the PelSure name and brand assets.
3. All code submitted is your original work or from compatibly licensed open-source projects.

---

<div align="center">

Thank you for helping empower independent insurance brokers worldwide!  
Official Project Site: [pelsure.peltelldesignco.com](https://pelsure.peltelldesignco.com)

</div>
