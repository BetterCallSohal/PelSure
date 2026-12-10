/**
 * src/lib/validation/postalResolver.js — PelSure RAIVE Engine
 * Offline Postcode / PIN Code to City & State Lookup Dictionary (100% Free & Local)
 */

// ─── 1. Malaysia Postcode Ranges ──────────────────────────────────────────────
const MALAYSIA_POSTCODE_RANGES = [
  // Perlis (01000 - 02000)
  { min: 1000, max: 2000, state: "Perlis", city: "Kangar" },
  // Kedah (05000 - 09810)
  { min: 5000, max: 6999, state: "Kedah", city: "Alor Setar" },
  { min: 7000, max: 7999, state: "Kedah", city: "Langkawi" },
  { min: 8000, max: 8999, state: "Kedah", city: "Sungai Petani" },
  { min: 9000, max: 9810, state: "Kedah", city: "Kulim" },
  // Pulau Pinang (10000 - 14400)
  { min: 10000, max: 11999, state: "Pulau Pinang", city: "George Town" },
  { min: 12000, max: 13999, state: "Pulau Pinang", city: "Butterworth" },
  { min: 14000, max: 14400, state: "Pulau Pinang", city: "Bukit Mertajam" },
  // Kelantan (15000 - 18500)
  { min: 15000, max: 16999, state: "Kelantan", city: "Kota Bharu" },
  { min: 17000, max: 18500, state: "Kelantan", city: "Gua Musang" },
  // Terengganu (20000 - 24300)
  { min: 20000, max: 21999, state: "Terengganu", city: "Kuala Terengganu" },
  { min: 22000, max: 24300, state: "Terengganu", city: "Kemaman" },
  // Pahang (25000 - 28800, 39000 - 39200, 49000)
  { min: 25000, max: 26199, state: "Pahang", city: "Kuantan" },
  { min: 27000, max: 27999, state: "Pahang", city: "Jerantut" },
  { min: 28000, max: 28800, state: "Pahang", city: "Temerloh" },
  { min: 39000, max: 39200, state: "Pahang", city: "Cameron Highlands" },
  { min: 49000, max: 49000, state: "Pahang", city: "Fraser's Hill" },
  { min: 69000, max: 69000, state: "Pahang", city: "Genting Highlands" },
  // Perak (30000 - 36810)
  { min: 30000, max: 31999, state: "Perak", city: "Ipoh" },
  { min: 32000, max: 32999, state: "Perak", city: "Sitiawan" },
  { min: 33000, max: 33999, state: "Perak", city: "Kuala Kangsar" },
  { min: 34000, max: 34999, state: "Perak", city: "Taiping" },
  { min: 35000, max: 35999, state: "Perak", city: "Tapah" },
  { min: 36000, max: 36810, state: "Perak", city: "Teluk Intan" },
  // Selangor (40000 - 48300, 63000 - 68100)
  { min: 40000, max: 40999, state: "Selangor", city: "Shah Alam" },
  { min: 41000, max: 42999, state: "Selangor", city: "Klang" },
  { min: 43000, max: 43999, state: "Selangor", city: "Kajang" },
  { min: 46000, max: 47899, state: "Selangor", city: "Petaling Jaya" },
  { min: 47000, max: 47199, state: "Selangor", city: "Puchong" },
  { min: 47500, max: 47650, state: "Selangor", city: "Subang Jaya" },
  { min: 48000, max: 48300, state: "Selangor", city: "Rawang" },
  { min: 63000, max: 63300, state: "Selangor", city: "Cyberjaya" },
  { min: 68000, max: 68100, state: "Selangor", city: "Ampang" },
  // W.P. Kuala Lumpur (50000 - 60000)
  { min: 50000, max: 60000, state: "W.P. Kuala Lumpur", city: "Kuala Lumpur" },
  // W.P. Putrajaya (62000 - 62988)
  { min: 62000, max: 62988, state: "W.P. Putrajaya", city: "Putrajaya" },
  // Negeri Sembilan (70000 - 73509)
  { min: 70000, max: 70999, state: "Negeri Sembilan", city: "Seremban" },
  { min: 71000, max: 71999, state: "Negeri Sembilan", city: "Port Dickson" },
  { min: 72000, max: 73509, state: "Negeri Sembilan", city: "Kuala Pilah" },
  // Melaka (75000 - 78309)
  { min: 75000, max: 78309, state: "Melaka", city: "Melaka" },
  // Johor (79000 - 86900)
  { min: 79000, max: 79250, state: "Johor", city: "Iskandar Puteri" },
  { min: 80000, max: 81999, state: "Johor", city: "Johor Bahru" },
  { min: 82000, max: 82999, state: "Johor", city: "Pontian" },
  { min: 83000, max: 83999, state: "Johor", city: "Batu Pahat" },
  { min: 84000, max: 84999, state: "Johor", city: "Muar" },
  { min: 85000, max: 85999, state: "Johor", city: "Segamat" },
  { min: 86000, max: 86900, state: "Johor", city: "Kluang" },
  // W.P. Labuan (87000 - 87033)
  { min: 87000, max: 87033, state: "W.P. Labuan", city: "Victoria" },
  // Sabah (88000 - 91309)
  { min: 88000, max: 89999, state: "Sabah", city: "Kota Kinabalu" },
  { min: 90000, max: 90999, state: "Sabah", city: "Sandakan" },
  { min: 91000, max: 91309, state: "Sabah", city: "Tawau" },
  // Sarawak (93000 - 98859)
  { min: 93000, max: 94999, state: "Sarawak", city: "Kuching" },
  { min: 95000, max: 95999, state: "Sarawak", city: "Sri Aman" },
  { min: 96000, max: 96999, state: "Sarawak", city: "Sibu" },
  { min: 97000, max: 97999, state: "Sarawak", city: "Bintulu" },
  { min: 98000, max: 98859, state: "Sarawak", city: "Miri" }
];

// ─── 2. Singapore Postal Sectors (First 2 digits 01 - 82) ─────────────────────
function resolveSingaporeSector(sectorStr) {
  const sec = parseInt(sectorStr, 10);
  if (isNaN(sec) || sec < 1 || sec > 82) return null;
  // Central Region: 01-13, 14 (Geylang), 17 (Beach Rd), 18-19 (Bugis/Serangoon Rd), 20-21 (Little India/Novena), 22-23 (Orchard), 24-27 (Tanglin/Bukit Timah), 28-30 (Novena/Toa Payoh), 31-33 (Toa Payoh/Kallang), 34-37 (MacPherson), 38-41 (Geylang/Eunos), 58-59 (Bukit Timah), 77-78 (Upper Thomson)
  if ((sec >= 1 && sec <= 14) || (sec >= 20 && sec <= 41) || sec === 58 || sec === 59) {
    return { city: "Singapore", state: "Central Region" };
  }
  // East Region: 15-18 (Katong/Bedok/Changi/Tampines), 42-52 (Joo Chiat/Pasir Ris/Tampines/Changi)
  if ((sec >= 15 && sec <= 18) || (sec >= 42 && sec <= 52)) {
    return { city: "Singapore", state: "East Region" };
  }
  // North-East Region: 19, 53-57 (Serangoon/Hougang/Ang Mo Kio/Bishan), 79-80 (Seletar), 82 (Punggol/Sengkang)
  if (sec === 19 || (sec >= 53 && sec <= 57) || sec === 79 || sec === 80 || sec === 82) {
    return { city: "Singapore", state: "North-East Region" };
  }
  // West Region: 60-71 (Jurong/Boon Lay/Clementi/Choa Chu Kang/Tuas)
  if (sec >= 60 && sec <= 71) {
    return { city: "Singapore", state: "West Region" };
  }
  // North Region: 72-78, 81 (Kranji/Woodlands/Yishun/Sembawang)
  if ((sec >= 72 && sec <= 78) || sec === 81) {
    return { city: "Singapore", state: "North Region" };
  }
  return { city: "Singapore", state: "Central Region" };
}

// ─── 3. India PIN Code First 2 Digits ─────────────────────────────────────────
const IN_PIN_MAP = {
  "11": { state: "Delhi", city: "New Delhi" },
  "12": { state: "Haryana", city: "Gurugram" },
  "13": { state: "Haryana", city: "Ambala" },
  "14": { state: "Punjab", city: "Ludhiana" },
  "15": { state: "Punjab", city: "Bathinda" },
  "16": { state: "Chandigarh", city: "Chandigarh" },
  "17": { state: "Himachal Pradesh", city: "Shimla" },
  "18": { state: "Jammu and Kashmir", city: "Jammu" },
  "19": { state: "Jammu and Kashmir", city: "Srinagar" },
  "20": { state: "Uttar Pradesh", city: "Noida" },
  "21": { state: "Uttar Pradesh", city: "Prayagraj" },
  "22": { state: "Uttar Pradesh", city: "Lucknow" },
  "23": { state: "Uttar Pradesh", city: "Varanasi" },
  "24": { state: "Uttar Pradesh", city: "Bareilly" },
  "25": { state: "Uttar Pradesh", city: "Meerut" },
  "26": { state: "Uttarakhand", city: "Dehradun" },
  "27": { state: "Uttar Pradesh", city: "Gorakhpur" },
  "28": { state: "Uttar Pradesh", city: "Agra" },
  "30": { state: "Rajasthan", city: "Jaipur" },
  "31": { state: "Rajasthan", city: "Udaipur" },
  "32": { state: "Rajasthan", city: "Kota" },
  "33": { state: "Rajasthan", city: "Bikaner" },
  "34": { state: "Rajasthan", city: "Jodhpur" },
  "36": { state: "Gujarat", city: "Rajkot" },
  "37": { state: "Gujarat", city: "Bhuj" },
  "38": { state: "Gujarat", city: "Ahmedabad" },
  "39": { state: "Gujarat", city: "Surat" },
  "40": { state: "Maharashtra", city: "Mumbai" },
  "41": { state: "Maharashtra", city: "Pune" },
  "42": { state: "Maharashtra", city: "Nashik" },
  "43": { state: "Maharashtra", city: "Aurangabad" },
  "44": { state: "Maharashtra", city: "Nagpur" },
  "45": { state: "Madhya Pradesh", city: "Indore" },
  "46": { state: "Madhya Pradesh", city: "Bhopal" },
  "47": { state: "Madhya Pradesh", city: "Gwalior" },
  "48": { state: "Madhya Pradesh", city: "Jabalpur" },
  "49": { state: "Chhattisgarh", city: "Raipur" },
  "50": { state: "Telangana", city: "Hyderabad" },
  "51": { state: "Andhra Pradesh", city: "Tirupati" },
  "52": { state: "Andhra Pradesh", city: "Vijayawada" },
  "53": { state: "Andhra Pradesh", city: "Visakhapatnam" },
  "56": { state: "Karnataka", city: "Bengaluru" },
  "57": { state: "Karnataka", city: "Mysuru" },
  "58": { state: "Karnataka", city: "Hubballi" },
  "59": { state: "Karnataka", city: "Belagavi" },
  "60": { state: "Tamil Nadu", city: "Chennai" },
  "61": { state: "Tamil Nadu", city: "Thanjavur" },
  "62": { state: "Tamil Nadu", city: "Madurai" },
  "63": { state: "Tamil Nadu", city: "Salem" },
  "64": { state: "Tamil Nadu", city: "Coimbatore" },
  "67": { state: "Kerala", city: "Kozhikode" },
  "68": { state: "Kerala", city: "Kochi" },
  "69": { state: "Kerala", city: "Thiruvananthapuram" },
  "70": { state: "West Bengal", city: "Kolkata" },
  "71": { state: "West Bengal", city: "Howrah" },
  "75": { state: "Odisha", city: "Bhubaneswar" },
  "78": { state: "Assam", city: "Guwahati" },
  "80": { state: "Bihar", city: "Patna" },
  "83": { state: "Jharkhand", city: "Ranchi" }
};

// ─── 4. US ZIP Code State Ranges ──────────────────────────────────────────────
const US_ZIP_MAP = [
  { min: 501, max: 544, state: "New York", city: "Holtsville" },
  { min: 601, max: 999, state: "Puerto Rico", city: "San Juan" },
  { min: 1001, max: 2791, state: "Massachusetts", city: "Boston" },
  { min: 2801, max: 2940, state: "Rhode Island", city: "Providence" },
  { min: 3031, max: 3897, state: "New Hampshire", city: "Manchester" },
  { min: 3901, max: 4992, state: "Maine", city: "Portland" },
  { min: 5001, max: 5907, state: "Vermont", city: "Burlington" },
  { min: 6001, max: 6928, state: "Connecticut", city: "Hartford" },
  { min: 7001, max: 8989, state: "New Jersey", city: "Newark" },
  { min: 10001, max: 14975, state: "New York", city: "New York" },
  { min: 15001, max: 19640, state: "Pennsylvania", city: "Philadelphia" },
  { min: 19701, max: 19980, state: "Delaware", city: "Wilmington" },
  { min: 20001, max: 20039, state: "D.C.", city: "Washington" },
  { min: 20601, max: 21930, state: "Maryland", city: "Baltimore" },
  { min: 22003, max: 24658, state: "Virginia", city: "Richmond" },
  { min: 24701, max: 26886, state: "West Virginia", city: "Charleston" },
  { min: 27006, max: 28909, state: "North Carolina", city: "Charlotte" },
  { min: 29001, max: 29948, state: "South Carolina", city: "Columbia" },
  { min: 30001, max: 31999, state: "Georgia", city: "Atlanta" },
  { min: 32004, max: 34997, state: "Florida", city: "Miami" },
  { min: 35004, max: 36925, state: "Alabama", city: "Birmingham" },
  { min: 37010, max: 38589, state: "Tennessee", city: "Nashville" },
  { min: 38601, max: 39776, state: "Mississippi", city: "Jackson" },
  { min: 40003, max: 42788, state: "Kentucky", city: "Louisville" },
  { min: 43001, max: 45999, state: "Ohio", city: "Columbus" },
  { min: 46001, max: 47997, state: "Indiana", city: "Indianapolis" },
  { min: 48001, max: 49971, state: "Michigan", city: "Detroit" },
  { min: 50001, max: 52809, state: "Iowa", city: "Des Moines" },
  { min: 53001, max: 54990, state: "Wisconsin", city: "Milwaukee" },
  { min: 55001, max: 56763, state: "Minnesota", city: "Minneapolis" },
  { min: 57001, max: 57799, state: "South Dakota", city: "Sioux Falls" },
  { min: 58001, max: 58856, state: "North Dakota", city: "Fargo" },
  { min: 59001, max: 59937, state: "Montana", city: "Billings" },
  { min: 60001, max: 62999, state: "Illinois", city: "Chicago" },
  { min: 63001, max: 65899, state: "Missouri", city: "St. Louis" },
  { min: 66002, max: 67954, state: "Kansas", city: "Wichita" },
  { min: 68001, max: 69367, state: "Nebraska", city: "Omaha" },
  { min: 70001, max: 71497, state: "Louisiana", city: "New Orleans" },
  { min: 71601, max: 72959, state: "Arkansas", city: "Little Rock" },
  { min: 73001, max: 74966, state: "Oklahoma", city: "Oklahoma City" },
  { min: 75001, max: 79999, state: "Texas", city: "Dallas" },
  { min: 80001, max: 81658, state: "Colorado", city: "Denver" },
  { min: 82001, max: 83128, state: "Wyoming", city: "Cheyenne" },
  { min: 83201, max: 83876, state: "Idaho", city: "Boise" },
  { min: 84001, max: 84784, state: "Utah", city: "Salt Lake City" },
  { min: 85001, max: 86556, state: "Arizona", city: "Phoenix" },
  { min: 87001, max: 88439, state: "New Mexico", city: "Albuquerque" },
  { min: 89001, max: 89883, state: "Nevada", city: "Las Vegas" },
  { min: 90001, max: 96162, state: "California", city: "Los Angeles" },
  { min: 96701, max: 96898, state: "Hawaii", city: "Honolulu" },
  { min: 97001, max: 97920, state: "Oregon", city: "Portland" },
  { min: 98001, max: 99403, state: "Washington", city: "Seattle" },
  { min: 99501, max: 99950, state: "Alaska", city: "Anchorage" },
];

const KNOWN_US_CITIES = {
  "90210": { city: "Beverly Hills", state: "California" },
  "10001": { city: "New York", state: "New York" },
  "10021": { city: "New York", state: "New York" },
  "60601": { city: "Chicago", state: "Illinois" },
  "33101": { city: "Miami", state: "Florida" },
  "75201": { city: "Dallas", state: "Texas" },
  "77001": { city: "Houston", state: "Texas" },
  "98101": { city: "Seattle", state: "Washington" },
  "94102": { city: "San Francisco", state: "California" },
  "02101": { city: "Boston", state: "Massachusetts" },
  "30301": { city: "Atlanta", state: "Georgia" },
};

/**
 * Resolve Postcode / PIN Code to City & State
 * @param {string} postalCode - Postcode string
 * @param {string} regionCode - Region code (MY, SG, IN, US, UK, PH, UAE)
 * @returns {{ city: string, state: string } | null}
 */
export function resolvePostalMetadata(postalCode, regionCode = "MY") {
  if (!postalCode) return null;
  const clean = String(postalCode).replace(/\s+/g, "").toUpperCase();

  if (regionCode === "MY" && /^\d{5}$/.test(clean)) {
    const num = parseInt(clean, 10);
    for (const r of MALAYSIA_POSTCODE_RANGES) {
      if (num >= r.min && num <= r.max) {
        return { city: r.city, state: r.state, postalCode: clean };
      }
    }
  }

  if (regionCode === "SG" && /^\d{6}$/.test(clean)) {
    const sg = resolveSingaporeSector(clean.slice(0, 2));
    if (sg) {
      return { city: sg.city, state: sg.state, postalCode: clean };
    }
  }

  if (regionCode === "IN" && /^\d{6}$/.test(clean)) {
    const prefix = clean.slice(0, 2);
    const inData = IN_PIN_MAP[prefix];
    if (inData) {
      return { city: inData.city, state: inData.state, postalCode: clean };
    }
  }

  if (regionCode === "US") {
    const digits = clean.replace(/\D/g, "");
    if (digits.length >= 5) {
      const fiveDigit = digits.slice(0, 5);
      if (KNOWN_US_CITIES[fiveDigit]) {
        return { ...KNOWN_US_CITIES[fiveDigit], postalCode: clean };
      }
      const num = parseInt(fiveDigit, 10);
      for (const r of US_ZIP_MAP) {
        if (num >= r.min && num <= r.max) {
          return { city: r.city, state: r.state, postalCode: clean };
        }
      }
    }
  }

  if (regionCode === "PH" && /^\d{4}$/.test(clean)) {
    const num = parseInt(clean, 10);
    if (num >= 400 && num <= 1899) return { city: "Manila", state: "Metro Manila", postalCode: clean };
    if (num >= 6000 && num <= 6049) return { city: "Cebu City", state: "Central Visayas", postalCode: clean };
    if (num >= 8000 && num <= 8099) return { city: "Davao City", state: "Davao Region", postalCode: clean };
  }

  if (regionCode === "UK" && clean.length >= 5) {
    if (/^(SW|EC|WC|SE|NW|E\d|N\d|W\d)/.test(clean)) return { city: "London", state: "England", postalCode: clean };
    if (/^M\d/.test(clean)) return { city: "Manchester", state: "England", postalCode: clean };
    if (/^B\d/.test(clean)) return { city: "Birmingham", state: "England", postalCode: clean };
    if (/^EH\d/.test(clean)) return { city: "Edinburgh", state: "Scotland", postalCode: clean };
    if (/^G\d/.test(clean)) return { city: "Glasgow", state: "Scotland", postalCode: clean };
    if (/^CF\d/.test(clean)) return { city: "Cardiff", state: "Wales", postalCode: clean };
    if (/^BT\d/.test(clean)) return { city: "Belfast", state: "Northern Ireland", postalCode: clean };
  }

  return null;
}
