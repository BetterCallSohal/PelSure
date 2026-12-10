function normalizeDriverEntry(driver = {}) {
  return {
    ...driver,
    firstName: driver.firstName ?? "",
    lastName: driver.lastName ?? "",
    gender: driver.gender ?? "",
    yearsLicensed: driver.yearsLicensed ?? "",
    relationship: driver.relationship ?? "Named Insured",
    licenseNumber: driver.licenseNumber ?? driver.licenseNum ?? "",
    licenseNum: driver.licenseNum ?? driver.licenseNumber ?? "",
    icNumber: driver.icNumber ?? driver.driverIcNo ?? "",
    driverIcNo: driver.driverIcNo ?? driver.icNumber ?? "",
  };
}

function normalizeDriversSection(section, fallbackVehicles = []) {
  const fallbackList = Array.isArray(fallbackVehicles) ? fallbackVehicles : [];

  if (Array.isArray(section)) {
    return {
      drivers: section.map((driver) => normalizeDriverEntry(driver)),
      vehicles: fallbackList.map((v) => ({ ...v })),
    };
  }

  if (!section || typeof section !== "object") {
    return { drivers: [], vehicles: fallbackList.map((v) => ({ ...v })) };
  }

  const existingVehicles = Array.isArray(section.vehicles) && section.vehicles.length > 0
    ? section.vehicles
    : fallbackList;

  return {
    ...section,
    drivers: Array.isArray(section.drivers) ? section.drivers.map((driver) => normalizeDriverEntry(driver)) : [],
    vehicles: existingVehicles.map((vehicle) => ({ ...vehicle })),
  };
}

export function normalizeQuoteSeed(seed) {
  let s = seed;
  if (typeof s === "string") {
    try {
      s = JSON.parse(s);
    } catch {
      s = {};
    }
  }
  if (!s || typeof s !== "object") return s || {};

  if (s.quoteData && typeof s.quoteData === "object") {
    s = { ...s.quoteData, ...s, quoteData: s.quoteData };
  }

  const isMoto =
    s.policyType === "Motorcycle" ||
    s.policy?.policyType === "Motorcycle" ||
    String(s.policyType || "").toLowerCase().includes("bike") ||
    String(s.policy?.policyType || "").toLowerCase().includes("bike");

  let topVehicles = [];
  if (Array.isArray(s.vehicles) && s.vehicles.length > 0) {
    topVehicles = s.vehicles;
  } else if (Array.isArray(s.drivers?.vehicles) && s.drivers.vehicles.length > 0) {
    topVehicles = s.drivers.vehicles;
  } else if (typeof s.vehicles === "string") {
    try { topVehicles = JSON.parse(s.vehicles); } catch { topVehicles = []; }
  }

  const normalizedDrivers = normalizeDriversSection(s.drivers, topVehicles);
  if (isMoto && Array.isArray(normalizedDrivers.vehicles)) {
    normalizedDrivers.vehicles = normalizedDrivers.vehicles.map((v) => ({
      ...v,
      use: "Motorcycle",
      vehicleSubuse: v.vehicleSubuse || "Private",
    }));
  }

  const rawIncidents = s.incidents;
  let normalizedIncidents = { incidents: [], noIncidents: true };
  if (rawIncidents && typeof rawIncidents === "object") {
    const list = Array.isArray(rawIncidents.incidents)
      ? rawIncidents.incidents
      : (Array.isArray(rawIncidents) ? rawIncidents : []);
    normalizedIncidents = {
      ...rawIncidents,
      incidents: list,
      noIncidents: rawIncidents.noIncidents !== undefined ? Boolean(rawIncidents.noIncidents) : list.length === 0,
    };
  } else if (Array.isArray(rawIncidents)) {
    normalizedIncidents = { incidents: rawIncidents, noIncidents: rawIncidents.length === 0 };
  }

  return {
    ...s,
    drivers: normalizedDrivers,
    vehicles: normalizedDrivers.vehicles,
    incidents: normalizedIncidents,
  };
}
