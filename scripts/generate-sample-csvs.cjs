// scripts/generate-sample-csvs.cjs
// Generates standard sample CSV files for testing PelSure Import Wizard

const fs = require("fs");
const path = require("path");

const CARRIERS = [
  "Takaful Malaysia",
  "Allianz General",
  "Etiqa General Insurance",
  "Zurich General Takaful",
  "Chubb Insurance",
  "Tokio Marine Insurance",
  "Great Eastern General",
  "AIG Malaysia"
];

const COMMERCIAL_TYPES = [
  "Commercial Fire",
  "Public Liability",
  "Workmen Compensation",
  "Marine Cargo",
  "All Risks",
  "Commercial Fleet"
];

const PERSONAL_TYPES = [
  "Comprehensive Motor",
  "Homeowner",
  "Personal Accident",
  "Medical & Health"
];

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

function formatDate(date) {
  return date.toISOString().split("T")[0];
}

console.log("Generating sample_500_clients.csv...");
let clientsCsv = "Client Number,Full Name,Client Type,Email,Phone,City,State,Preferred Insurer,Status\n";
const clients = [];

for (let i = 1; i <= 500; i++) {
  const isCommercial = i <= 280;
  const clientNo = `CLI-MY-2026-${String(i).padStart(4, "0")}`;
  let name = "";
  if (isCommercial) {
    name = `${randomChoice(["Apex", "Mega", "Pacific", "Sunway", "Kencana", "Global", "Nexus", "Titan", "Venture"])} ${randomChoice(["Logistics", "Engineering", "Foods", "Industries", "Tech", "Supply Chain"])} Sdn Bhd`;
  } else {
    name = `${randomChoice(FIRST_NAMES)} ${randomChoice(LAST_NAMES)}`;
  }
  const type = isCommercial ? "Commercial Lines" : "Personal Lines";
  const email = `${name.toLowerCase().replace(/[^a-z0-9]/g, "")}.${i}@example.com`;
  const phone = `+60 1${randomNumber(2, 9)}-${randomNumber(100, 999)} ${randomNumber(1000, 9999)}`;
  const city = randomChoice(CITIES);
  const state = randomChoice(STATES);
  const insurer = randomChoice(CARRIERS);
  const status = i % 25 === 0 ? "Archived" : (i % 35 === 0 ? "Lapsed" : (i % 40 === 0 ? "Pending" : "Active"));

  clients.push({ clientNo, name, type, insurer });
  clientsCsv += `"${clientNo}","${name}","${type}","${email}","${phone}","${city}","${state}","${insurer}","${status}"\n`;
}
fs.writeFileSync(path.join(__dirname, "../sample_500_clients.csv"), clientsCsv);

console.log("Generating sample_1000_policies.csv...");
let policiesCsv = "Policy Number,Client Name,Policy Type,Carrier,Premium,Effective Date,Expiry Date,Status\n";

for (let i = 1; i <= 1000; i++) {
  const client = randomChoice(clients);
  const isCommercial = client.type === "Commercial Lines";
  const policyNo = `POL-MY-2026-${String(i).padStart(4, "0")}`;
  const policyType = isCommercial ? randomChoice(COMMERCIAL_TYPES) : randomChoice(PERSONAL_TYPES);
  const carrier = randomChoice(CARRIERS);
  const premium = isCommercial ? randomNumber(4500, 65000) : randomNumber(850, 3800);

  let status = "Active";
  let effDate = formatDate(new Date(Date.now() - randomNumber(30, 200) * 86400000));
  let expDate = formatDate(new Date(Date.now() + randomNumber(60, 365) * 86400000));

  const rand = Math.random();
  if (rand < 0.1) {
    status = "Active";
    expDate = formatDate(new Date(Date.now() + randomNumber(2, 28) * 86400000)); // Expiring 30D
  } else if (rand < 0.17) {
    status = "Lapsed";
    expDate = formatDate(new Date(Date.now() - randomNumber(5, 50) * 86400000));
  } else if (rand < 0.23) {
    status = "Cancelled";
  }

  policiesCsv += `"${policyNo}","${client.name}","${policyType}","${carrier}",${premium},"${effDate}","${expDate}","${status}"\n`;
}
fs.writeFileSync(path.join(__dirname, "../sample_1000_policies.csv"), policiesCsv);

console.log("Generating sample_200_claims.csv...");
let claimsCsv = "Claim Number,Client Name,Policy Type,Insurer,Claim Amount,Settled Amount,Status,Loss Date\n";

for (let i = 1; i <= 200; i++) {
  const client = randomChoice(clients);
  const claimNo = `CLM-MY-2026-${String(i).padStart(4, "0")}`;
  const policyType = client.type === "Commercial Lines" ? randomChoice(COMMERCIAL_TYPES) : randomChoice(PERSONAL_TYPES);
  const insurer = randomChoice(CARRIERS);
  const claimAmt = randomNumber(3500, 120000);
  const status = randomChoice(["Submitted", "Under Review", "Approved", "Settled", "Rejected", "Closed"]);
  const settledAmt = ["Settled", "Approved", "Closed"].includes(status) ? Math.round(claimAmt * (randomNumber(85, 100) / 100)) : 0;
  const lossDate = formatDate(new Date(Date.now() - randomNumber(15, 180) * 86400000));

  claimsCsv += `"${claimNo}","${client.name}","${policyType}","${insurer}",${claimAmt},${settledAmt},"${status}","${lossDate}"\n`;
}
fs.writeFileSync(path.join(__dirname, "../sample_200_claims.csv"), claimsCsv);

console.log("All sample CSV files generated successfully in project root!");
