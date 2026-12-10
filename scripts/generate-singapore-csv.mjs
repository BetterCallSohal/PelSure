import fs from 'node:fs';
import path from 'node:path';

const contentPath = 'C:\\Users\\FREEP\\.gemini\\antigravity\\brain\\83f554d7-cd1c-4c30-8417-040a464bf5dd\\.system_generated\\steps\\34564\\content.md';
const content = fs.readFileSync(contentPath, 'utf8');

const outputDir = 'D:\\brokeross\\customers data\\extracted_csvs';
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

// Regex to extract all table rows
const trRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
const allEntities = [];

let match;
while ((match = trRegex.exec(content)) !== null) {
  const rowHtml = match[1];
  if (rowHtml.includes('<th')) continue; // Skip header

  const tdRegex = /<td[^>]*>([\s\S]*?)<\/td>/gi;
  const cols = [];
  let tdMatch;
  while ((tdMatch = tdRegex.exec(rowHtml)) !== null) {
    let text = tdMatch[1]
      .replace(/<[^>]+>/g, '') // remove HTML tags
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&nbsp;/g, ' ')
      .trim();
    cols.push(text);
  }

  if (cols.length >= 7) {
    allEntities.push({
      no: cols[0] || '',
      organisationName: cols[1] || '',
      address: cols[2] || '',
      phone: cols[3] || '',
      website: cols[4] || '',
      sector: cols[5] || '',
      licenceType: cols[6] || '',
      activityType: cols[7] || '',
      subActivity: cols[8] || ''
    });
  }
}

// De-duplicate multi-activity entries into cohesive records
const entityMap = new Map();

for (const item of allEntities) {
  const key = item.organisationName || item.no;
  if (!key) continue;

  if (!entityMap.has(key)) {
    entityMap.set(key, {
      organisationName: item.organisationName,
      address: item.address,
      phone: item.phone,
      website: item.website,
      sector: item.sector,
      licenceType: item.licenceType,
      activities: new Set(),
      subActivities: new Set()
    });
  }

  const record = entityMap.get(key);
  if (!record.address && item.address) record.address = item.address;
  if (!record.phone && item.phone) record.phone = item.phone;
  if (!record.website && item.website) record.website = item.website;
  if (!record.licenceType && item.licenceType) record.licenceType = item.licenceType;
  if (item.activityType) record.activities.add(item.activityType);
  if (item.subActivity) record.subActivities.add(item.subActivity);
}

const cleanedList = Array.from(entityMap.values()).map(r => ({
  ...r,
  activities: Array.from(r.activities).join('; '),
  subActivities: Array.from(r.subActivities).join('; ')
}));

function escapeCsv(val) {
  if (val === null || val === undefined) return '""';
  const str = String(val).replace(/"/g, '""').trim();
  return `"${str}"`;
}

// 1. All Singapore Entities CSV
const allCsvHeader = ['Organisation Name', 'Licence Type / Status', 'Activities / Business Type', 'Sub-Activity / Product', 'Phone Number', 'Website', 'Address', 'Country'];
const allCsvRows = [allCsvHeader.join(',')];

for (const e of cleanedList) {
  allCsvRows.push([
    escapeCsv(e.organisationName),
    escapeCsv(e.licenceType),
    escapeCsv(e.activities),
    escapeCsv(e.subActivities),
    escapeCsv(e.phone),
    escapeCsv(e.website),
    escapeCsv(e.address),
    escapeCsv('Singapore')
  ].join(','));
}

const allCsvPath = path.join(outputDir, 'Singapore_All_Financial_Institutions_Insurance.csv');
fs.writeFileSync(allCsvPath, allCsvRows.join('\r\n'), 'utf8');

// 2. Filter specifically for BROKERS (PelSure Target Audience!)
const brokersOnly = cleanedList.filter(e => {
  const lic = (e.licenceType || '').toLowerCase();
  const name = (e.organisationName || '').toLowerCase();
  return lic.includes('broker') || name.includes('broker');
});

const brokerCsvHeader = ['Broker Name', 'Licence Category', 'Authorized Lines', 'Phone Number', 'Website', 'Registered Office Address', 'Target Priority', 'Country'];
const brokerCsvRows = [brokerCsvHeader.join(',')];

for (const b of brokersOnly) {
  let priority = 'Tier 1 - Commercial / Multi-Line Broker';
  if (b.licenceType.includes('Exempt')) priority = 'Tier 2 - Exempt Intermediary / Advisory';
  if (b.licenceType.includes('Reinsurance')) priority = 'Tier 1 - Reinsurance Broker';

  brokerCsvRows.push([
    escapeCsv(b.organisationName),
    escapeCsv(b.licenceType),
    escapeCsv(b.activities),
    escapeCsv(b.phone),
    escapeCsv(b.website),
    escapeCsv(b.address),
    escapeCsv(priority),
    escapeCsv('Singapore')
  ].join(','));
}

const brokerCsvPath = path.join(outputDir, 'Singapore_Insurance_Brokers_Target_List.csv');
fs.writeFileSync(brokerCsvPath, brokerCsvRows.join('\r\n'), 'utf8');

console.log(`Singapore processing complete:`);
console.log(`- Total unique entities: ${cleanedList.length}`);
console.log(`- Total Insurance Brokers (Primary Target): ${brokersOnly.length}`);
console.log(`- Saved All Entities to: ${allCsvPath}`);
console.log(`- Saved Broker Target List to: ${brokerCsvPath}`);
