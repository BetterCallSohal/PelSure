// scripts/seed-enterprise-demo.cjs
// Enterprise Demo Data Generator for PelSure (1,000+ Policies, 500+ Clients, 350+ Claims, 1,000+ Commissions)

const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

// Resolve Tauri SQLite database path on Windows
const appData = process.env.APPDATA || path.join(process.env.USERPROFILE || "C:\\Users\\Default", "AppData", "Roaming");
const dbDir = path.join(appData, "com.peltell.pelsure");
const dbPath = path.join(dbDir, "pelsure.db");

if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

console.log(`[PelSure Seeder] Connecting to SQLite at: ${dbPath}`);
const db = new Database(dbPath);

// Enable WAL & performance pragmas
db.pragma("journal_mode = WAL");
db.pragma("synchronous = NORMAL");

const CARRIERS = [
  "Takaful Malaysia",
  "Allianz General",
  "Etiqa General Insurance",
  "Zurich General Takaful",
  "Chubb Insurance",
  "Tokio Marine Insurance",
  "Great Eastern General",
  "AIG Malaysia",
  "QBE Insurance",
  "MSIG Insurance",
  "AmGeneral Insurance",
  "RHB Insurance"
];

const COMMERCIAL_TYPES = [
  "Commercial Fire & Special Perils",
  "Public & Products Liability",
  "Workmen's Compensation",
  "Marine Cargo & Transit",
  "Commercial All Risks",
  "Directors & Officers Liability",
  "Cyber Risk & Data Breach",
  "Contractor's All Risk (CAR)",
  "Business Interruption",
  "Commercial Fleet Motor"
];

const PERSONAL_TYPES = [
  "Comprehensive Private Motor",
  "Homeowner & Householder",
  "Personal Accident Shield",
  "Medical & Health Takaful",
  "Travel Worldwide Protector"
];

const COMPANY_SUFFIXES = ["Sdn Bhd", "Holdings Berhad", "Logistics Sdn Bhd", "Enterprises", "Trading Sdn Bhd", "Engineering Works", "Technology Solutions", "Manufacturing", "Supply Chain", "Global Ventures"];

const FIRST_NAMES = ["Ahmad", "Muhammad", "Tan", "Lee", "Wong", "Lim", "Siti", "Nur", "Chong", "Ramasamy", "Suresh", "Pravin", "Farah", "Anand", "Kenneth", "David", "Jason", "Grace", "Stephanie", "Hassan", "Zainal", "Kavitha", "Devi", "Nurul", "Azman", "Boon", "Wei", "Mei", "Hui", "Rajesh"];
const LAST_NAMES = ["Ibrahim", "Abdullah", "Ismail", "Cheah", "Ooi", "Khoo", "Subramaniam", "Pillay", "Nadarajah", "Menon", "Fernandez", "Pereira", "Gomez", "Koh", "Yap", "Teh", "Soh", "Bakar", "Razak", "Yusof", "Hamid", "Mustafa", "Singh", "Kaur", "Gill", "Sandhu", "Patel"];

const CITIES = ["Kuala Lumpur", "Petaling Jaya", "Shah Alam", "Subang Jaya", "George Town", "Johor Bahru", "Ipoh", "Kuching", "Kota Kinabalu", "Melaka", "Kuantan", "Seremban"];
const STATES = ["Selangor", "Kuala Lumpur", "Penang", "Johor", "Perak", "Sarawak", "Sabah", "Melaka", "Pahang", "Negeri Sembilan"];

function randomChoice(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomNumber(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function generateUuid() {
  return crypto.randomUUID();
}

function formatDate(date) {
  return date.toISOString().split("T")[0];
}

console.log("[PelSure Seeder] Generating 500 Clients...");

const clientsList = [];
const now = new Date();

// Insert Clients in a Transaction
const insertClientStmt = db.prepare(`
  INSERT OR REPLACE INTO clients (
    id, name, email, phone, client_number, annual_turnover, num_employees,
    city, state, status, data, preferred_insurer, created_at, updated_at
  ) VALUES (
    @id, @name, @email, @phone, @clientNumber, @annualTurnover, @numEmployees,
    @city, @state, @status, @data, @preferredInsurer, @createdAt, @updatedAt
  )
`);

const insertClientsTx = db.transaction((clients) => {
  for (const c of clients) {
    insertClientStmt.run(c);
  }
});

for (let i = 1; i <= 500; i++) {
  const isCommercial = i <= 280; // 56% commercial, 44% personal
  const id = generateUuid();
  const clientNumber = `CLI-MY-2026-${String(i).padStart(4, "0")}`;
  const city = randomChoice(CITIES);
  const state = randomChoice(STATES);
  const insurer = randomChoice(CARRIERS);

  let name = "";
  let turnover = 0;
  let employees = 0;

  if (isCommercial) {
    const brand = randomChoice(["Alpha", "Apex", "Mega", "Pacific", "Sunway", "Kencana", "Bina", "Crest", "Tenaga", "Global", "Metro", "Venture", "Nexus", "Pinnacle", "Titan"]);
    const sector = randomChoice(["Tech", "Logistics", "Engineering", "Foods", "Industries", "Packaging", "Robotics", "Automation", "Chemicals", "Distributors"]);
    name = `${brand} ${sector} ${randomChoice(COMPANY_SUFFIXES)}`;
    turnover = randomNumber(800000, 45000000);
    employees = randomNumber(15, 600);
  } else {
    name = `${randomChoice(FIRST_NAMES)} ${randomChoice(LAST_NAMES)}`;
  }

  const email = `${name.toLowerCase().replace(/[^a-z0-9]/g, "")}.${i}@example.com`;
  const phone = `+60 1${randomNumber(2, 9)}-${randomNumber(100, 999)} ${randomNumber(1000, 9999)}`;
  const status = i % 25 === 0 ? "Archived" : (i % 35 === 0 ? "Lapsed" : (i % 40 === 0 ? "Pending" : "Active"));

  const isVip = isCommercial && turnover > 10000000;

  const clientData = {
    id,
    clientNumber,
    name,
    email,
    phone,
    annualTurnover: turnover,
    numEmployees: employees,
    city,
    state,
    status,
    preferredInsurer: insurer,
    data: JSON.stringify({
      isVip,
      clientType: isCommercial ? "Commercial Lines" : "Personal Lines",
      businessName: isCommercial ? name : null,
      taxId: isCommercial ? `W10-2026-${randomNumber(100000, 999999)}` : null,
      registrationNumber: isCommercial ? `202601${randomNumber(100000, 999999)}` : null,
    }),
    createdAt: new Date(Date.now() - randomNumber(1, 365) * 86400000).toISOString(),
    updatedAt: new Date().toISOString(),
  };

  clientsList.push(clientData);
}

insertClientsTx(clientsList);
console.log(`[PelSure Seeder] Successfully inserted ${clientsList.length} clients.`);

console.log("[PelSure Seeder] Generating 1,200+ Policies...");

const policiesList = [];
const insertPolicyStmt = db.prepare(`
  INSERT OR REPLACE INTO policies (
    id, client_id, policy_number, policy_no, carrier, insurer, insurer_name,
    policy_type, client_name, premium, premium_amount, sum_insured,
    effective_date, expiry_date, start_date, status, data, created_at, updated_at
  ) VALUES (
    @id, @clientId, @policyNumber, @policyNo, @carrier, @insurer, @insurerName,
    @policyType, @clientName, @premium, @premiumAmount, @sumInsured,
    @effectiveDate, @expiryDate, @startDate, @status, @data, @createdAt, @updatedAt
  )
`);

const insertPoliciesTx = db.transaction((policies) => {
  for (const p of policies) {
    insertPolicyStmt.run(p);
  }
});

for (let i = 1; i <= 1250; i++) {
  const id = generateUuid();
  const policyNo = `POL-MY-2026-${String(i).padStart(4, "0")}`;
  const client = randomChoice(clientsList);
  const clientParsed = JSON.parse(client.data || "{}");
  const isCommercial = clientParsed.clientType === "Commercial Lines";

  const policyType = isCommercial ? randomChoice(COMMERCIAL_TYPES) : randomChoice(PERSONAL_TYPES);
  const carrier = randomChoice(CARRIERS);

  // Status distributions:
  // 75% Active, 8% Expiring in 30D, 7% Lapsed, 5% Cancelled, 5% Expired
  let status = "Active";
  let expiryDate;
  let effectiveDate;

  const randStatus = Math.random();
  if (randStatus < 0.72) {
    // Active (expires in 2 to 12 months)
    status = "Active";
    effectiveDate = formatDate(new Date(Date.now() - randomNumber(30, 200) * 86400000));
    expiryDate = formatDate(new Date(Date.now() + randomNumber(60, 365) * 86400000));
  } else if (randStatus < 0.82) {
    // Expiring within 30 days
    status = "Active";
    effectiveDate = formatDate(new Date(Date.now() - 335 * 86400000));
    expiryDate = formatDate(new Date(Date.now() + randomNumber(2, 28) * 86400000));
  } else if (randStatus < 0.88) {
    // Lapsed
    status = "Lapsed";
    effectiveDate = formatDate(new Date(Date.now() - 400 * 86400000));
    expiryDate = formatDate(new Date(Date.now() - randomNumber(5, 60) * 86400000));
  } else if (randStatus < 0.94) {
    // Cancelled
    status = "Cancelled";
    effectiveDate = formatDate(new Date(Date.now() - 150 * 86400000));
    expiryDate = formatDate(new Date(Date.now() + 215 * 86400000));
  } else {
    // Expired
    status = "Expired";
    effectiveDate = formatDate(new Date(Date.now() - 500 * 86400000));
    expiryDate = formatDate(new Date(Date.now() - randomNumber(60, 180) * 86400000));
  }

  const premium = isCommercial ? randomNumber(4500, 85000) : randomNumber(850, 4200);
  const sumInsured = premium * randomNumber(60, 250);

  const policyData = {
    id,
    clientId: client.id,
    policyNumber: policyNo,
    policyNo,
    carrier,
    insurer: carrier,
    insurerName: carrier,
    policyType,
    clientName: client.name,
    premium,
    premiumAmount: premium,
    sumInsured,
    effectiveDate,
    expiryDate,
    startDate: effectiveDate,
    status,
    data: JSON.stringify({
      policyType,
      carrier,
      clientName: client.name,
      commissionRate: randomNumber(10, 22),
    }),
    createdAt: effectiveDate,
    updatedAt: new Date().toISOString(),
  };

  policiesList.push(policyData);
}

insertPoliciesTx(policiesList);
console.log(`[PelSure Seeder] Successfully inserted ${policiesList.length} policies.`);

console.log("[PelSure Seeder] Generating 350+ Claims...");

const claimsList = [];
const insertClaimStmt = db.prepare(`
  INSERT OR REPLACE INTO claims (
    id, client_id, policy_id, claim_number, claim_type, claim_amount,
    settled_amount, status, filed_date, settled_date, insurer,
    loss_date, description, created_at, updated_at
  ) VALUES (
    @id, @clientId, @policyId, @claimNumber, @claimType, @claimAmount,
    @settledAmount, @status, @filedDate, @settledDate, @insurer,
    @lossDate, @description, @createdAt, @updatedAt
  )
`);

const insertClaimsTx = db.transaction((claims) => {
  for (const c of claims) {
    insertClaimStmt.run(c);
  }
});

for (let i = 1; i <= 380; i++) {
  const id = generateUuid();
  const claimNo = `CLM-MY-2026-${String(i).padStart(4, "0")}`;
  const policy = randomChoice(policiesList);

  const statusChoices = ["Submitted", "Under Review", "Approved", "Settled", "Rejected", "Closed"];
  const status = randomChoice(statusChoices);

  const claimAmount = randomNumber(2500, 185000);
  let settledAmount = 0;
  let settledDate = null;

  if (status === "Settled" || status === "Approved" || status === "Closed") {
    settledAmount = Math.round(claimAmount * (randomNumber(80, 100) / 100));
    settledDate = formatDate(new Date(Date.now() - randomNumber(5, 90) * 86400000));
  }

  const lossDate = formatDate(new Date(Date.now() - randomNumber(15, 180) * 86400000));
  const filedDate = formatDate(new Date(Date.now() - randomNumber(10, 150) * 86400000));

  const claimData = {
    id,
    clientId: policy.clientId,
    policyId: policy.id,
    claimNumber: claimNo,
    claimType: policy.policyType,
    claimAmount,
    settledAmount,
    status,
    filedDate,
    settledDate,
    insurer: policy.insurer,
    lossDate,
    description: `Incident report for ${policy.policyType} loss during operations.`,
    createdAt: filedDate,
    updatedAt: new Date().toISOString(),
  };

  claimsList.push(claimData);
}

insertClaimsTx(claimsList);
console.log(`[PelSure Seeder] Successfully inserted ${claimsList.length} claims.`);

console.log("[PelSure Seeder] Generating 1,000+ Commissions...");

const commissionsList = [];
const insertCommissionStmt = db.prepare(`
  INSERT OR REPLACE INTO commissions (
    id, client_id, policy_id, amount, percentage, status,
    expected_date, received_date, created_at, updated_at
  ) VALUES (
    @id, @clientId, @policyId, @amount, @percentage, @status,
    @expectedDate, @receivedDate, @createdAt, @updatedAt
  )
`);

const insertCommissionsTx = db.transaction((comms) => {
  for (const c of comms) {
    insertCommissionStmt.run(c);
  }
});

for (let i = 0; i < 1100; i++) {
  const policy = policiesList[i] || randomChoice(policiesList);
  const id = generateUuid();
  const percentage = randomNumber(12, 22);
  const amount = Math.round((policy.premium * percentage) / 100);

  const isReceived = Math.random() < 0.78; // 78% collected
  const status = isReceived ? "Received" : "Pending";
  const expectedDate = policy.effectiveDate;
  const receivedDate = isReceived ? formatDate(new Date(new Date(policy.effectiveDate).getTime() + randomNumber(15, 45) * 86400000)) : null;

  commissionsList.push({
    id,
    clientId: policy.clientId,
    policyId: policy.id,
    amount,
    percentage,
    status,
    expectedDate,
    receivedDate,
    createdAt: policy.effectiveDate,
    updatedAt: new Date().toISOString(),
  });
}

insertCommissionsTx(commissionsList);
console.log(`[PelSure Seeder] Successfully inserted ${commissionsList.length} commissions.`);

console.log("[PelSure Seeder] Generating 250+ Follow-up Tasks...");

const followupsList = [];
const insertFollowupStmt = db.prepare(`
  INSERT OR REPLACE INTO followups (
    id, client_id, agent_id, title, notes, due_date, status, created_at, updated_at
  ) VALUES (
    @id, @clientId, @agentId, @title, @notes, @dueDate, @status, @createdAt, @updatedAt
  )
`);

const insertFollowupsTx = db.transaction((tasks) => {
  for (const t of tasks) {
    insertFollowupStmt.run(t);
  }
});

const todayStr = formatDate(new Date());

for (let i = 1; i <= 260; i++) {
  const id = generateUuid();
  const client = randomChoice(clientsList);
  const types = ["Renewal Reminder", "Claim Follow-up", "Call", "Meeting", "Document Collection", "Email"];
  const type = randomChoice(types);

  let dueDate;
  let status = "pending";

  const rand = Math.random();
  if (rand < 0.25) {
    dueDate = todayStr; // Today
  } else if (rand < 0.45) {
    dueDate = formatDate(new Date(Date.now() - randomNumber(1, 20) * 86400000)); // Overdue
  } else if (rand < 0.75) {
    dueDate = formatDate(new Date(Date.now() + randomNumber(1, 45) * 86400000)); // Upcoming
  } else {
    dueDate = formatDate(new Date(Date.now() - randomNumber(5, 30) * 86400000));
    status = "Done";
  }

  followupsList.push({
    id,
    clientId: client.id,
    agentId: null,
    title: type,
    notes: `${type} for ${client.name} regarding insurance schedule and coverage updates.`,
    dueDate,
    status,
    createdAt: formatDate(new Date(Date.now() - randomNumber(10, 60) * 86400000)),
    updatedAt: new Date().toISOString(),
  });
}

insertFollowupsTx(followupsList);
console.log(`[PelSure Seeder] Successfully inserted ${followupsList.length} follow-ups.`);

db.close();
console.log("\n============================================================");
console.log("🚀 Enterprise Database Seeding Complete!");
console.log(`- 500 Clients inserted`);
console.log(`- 1,250 Policies inserted`);
console.log(`- 380 Claims inserted`);
console.log(`- 1,100 Commissions inserted`);
console.log(`- 260 Follow-ups inserted`);
console.log("============================================================\n");
