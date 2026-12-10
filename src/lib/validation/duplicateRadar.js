/**
 * src/lib/validation/duplicateRadar.js — PelSure RAIVE Engine
 * Real-time Duplicate Radar (<1ms in-memory scan across existing clients in SQLite / Store)
 */
import useAppStore from "../../store/useAppStore";

/**
 * Scan for duplicate client records by ID Number, Phone, or Email
 * @param {Object} candidate - { idNumber, phone, email, id?: currentClientId }
 * @param {Array} [clientList] - Optional preloaded client list
 * @returns {{ isDuplicate: boolean, field?: string, matchedClient?: Object } | null}
 */
export function checkDuplicateClient(candidate, clientList = null) {
  if (!candidate) return null;
  const clients = clientList || useAppStore.getState().clients || [];
  if (!Array.isArray(clients) || clients.length === 0) return null;

  const currentId = candidate.id ? String(candidate.id) : null;

  // Clean candidate values
  const cleanIdNumber = candidate.idNumber ? String(candidate.idNumber).replace(/[\s-]/g, "").toLowerCase() : "";
  const cleanPhone = candidate.phone ? String(candidate.phone).replace(/\D/g, "") : "";
  const cleanEmail = candidate.email ? String(candidate.email).trim().toLowerCase() : "";

  for (const client of clients) {
    if (!client || (currentId && String(client.id) === currentId)) continue;

    // Check ID Number
    if (cleanIdNumber && cleanIdNumber.length >= 6) {
      const existingId = (client.idNumber || client.nric || client.ssm || "").replace(/[\s-]/g, "").toLowerCase();
      if (existingId && existingId === cleanIdNumber) {
        return {
          isDuplicate: true,
          field: "idNumber",
          matchedClient: client,
          message: `Existing client '${client.name || client.fullName || "Client"}' is already registered with this ID (${client.clientNumber || client.id.slice(0, 8)})`
        };
      }
    }

    // Check Phone Number
    if (cleanPhone && cleanPhone.length >= 8) {
      const existingPhone = (client.phone || client.mobile || "").replace(/\D/g, "");
      if (existingPhone && (existingPhone.endsWith(cleanPhone) || cleanPhone.endsWith(existingPhone))) {
        return {
          isDuplicate: true,
          field: "phone",
          matchedClient: client,
          message: `Existing client '${client.name || client.fullName || "Client"}' uses this phone number`
        };
      }
    }

    // Check Email
    if (cleanEmail && cleanEmail.includes("@")) {
      const existingEmail = (client.email || "").trim().toLowerCase();
      if (existingEmail && existingEmail === cleanEmail) {
        return {
          isDuplicate: true,
          field: "email",
          matchedClient: client,
          message: `Existing client '${client.name || client.fullName || "Client"}' uses this email address`
        };
      }
    }
  }

  return null;
}
