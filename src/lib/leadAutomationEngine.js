/**
 * PelSure Enterprise Multi-Channel Lead Ingestion Engine
 * 
 * Capabilities:
 * - 1-Click Consumer-Friendly Mailbox & WhatsApp Connectors
 * - Inbound Webhook Ingestion for WordPress, Elementor, Webflow, Typeform, Wix, WhatsApp Cloud API, Zapier, Make, n8n
 * - Bank-grade HMAC-SHA256 Signature Verification & Replay Attack Defense
 * - Domain Whitelisting & Origin CORS Filtering
 * - Anti-XSS & Anti-DoS Sanitization Pipeline
 * - Real-Time Client Deduplication & Auto-Creation
 * - Desktop Push Notifications & Reactive Store Synchronization
 */

import useAppStore from '../store/useAppStore';
import useAuthStore from '../store/useAuthStore';
import { dbGetSettings, dbSaveSettings, dbInsertLead, dbUpdateLead, dbInsertClient, dbGetLeads, dbUpdateClient } from '../db/queries';
import {
  parseRawInboundLead,
  detectPolicySubtype,
  detectLineOfBusiness,
  matchLeadToExistingClient,
  sanitizeLeadText,
  isLikelyQuoteEmail,
  getRegionalUnderwritingConfig,
  matchDocumentToRequirement,
  evaluateLeadUnderwritingReadiness,
} from '../utils/leadParser.js';
import { isCommercialPolicyType } from '../config/quoteFieldHelper.js';
import {
  validateAttachmentSafety,
  sanitizeInboundString,
  safeDeepSanitizeObject,
  safeJsonParse,
} from '../utils/securitySanitizer.js';
import { triggerDesktopNotification } from '../utils/desktopNotification.js';
import { isAiPluginAttached, extractLeadFieldsViaPlugin } from '../plugins/aiPluginBridge';
import { formatDateHuman } from '../utils/formatDate.js';

export const EMAIL_PROVIDERS = {
  gmail: {
    name: "Gmail / Google Workspace",
    host: "imap.gmail.com",
    port: 993,
    ssl: true,
    hint: "Use an App Password generated in your Google Account security settings.",
  },
  outlook: {
    name: "Microsoft Outlook / Office 365",
    host: "outlook.office365.com",
    port: 993,
    ssl: true,
    hint: "Sign in with your Microsoft 365 business or personal email.",
  },
  custom: {
    name: "Custom Agency Work Email (IMAP)",
    host: "mail.yourdomain.com",
    port: 993,
    ssl: true,
    hint: "Enter the IMAP server host provided by your agency's IT department.",
  },
};

// ── Noise & Spam Domain Blocklist ─────────────────────────────────────
export const DEFAULT_BLOCKED_DOMAINS = [
  'youtube.com', 'youtu.be',
  'facebookmail.com', 'facebook.com', 'fb.com',
  'twitter.com', 'x.com',
  'linkedin.com',
  'pinterest.com',
  'instagram.com',
  'tiktok.com',
  'github.com', 'gitlab.com',
  'reddit.com',
  'discord.com', 'discordapp.com',
  'slack.com',
  'medium.com', 'substack.com',
  'spotify.com',
  'netflix.com',
  'amazon.com', 'amazonses.com',
  'ebay.com',
  'paypal.com',
  'apple.com',
  'microsoft.com',
  'zoom.us',
  'canva.com',
  'dropbox.com',
  'notion.so',
  'figma.com',
  'grammarly.com',
  'atlassian.net', 'jira.com',
];

const BLOCKED_SENDER_DOMAINS = new Set(DEFAULT_BLOCKED_DOMAINS);

const BLOCKED_SENDER_PREFIXES = new Set([
  'noreply', 'no-reply', 'no_reply',
  'donotreply', 'do-not-reply', 'do_not_reply',
  'mailer-daemon', 'postmaster',
  'notifications', 'notification',
  'alerts', 'alert',
  'newsletter', 'news',
  'marketing', 'promo', 'promotions',
  'updates', 'update',
  'digest', 'summary',
  'billing', 'receipt', 'receipts',
  'support', 'help', 'info',
  'admin', 'system',
]);

const BLOCKED_SUBJECT_PATTERNS = [
  /verif(?:y|ication)\s+(?:your\s+)?(?:email|account|identity)/i,
  /password\s+reset/i,
  /(?:verification|security|otp|login)\s+code/i,
  /(?:one[\s-]?time|temporary)\s+(?:password|code|pin)/i,
  /two[\s-]?factor|2fa|mfa/i,
  /subscription\s+confirm/i,
  /(?:your\s+)?order\s+(?:has been|was|is|#|confirmation)/i,
  /(?:shipping|delivery|tracking)\s+(?:update|notification|confirm)/i,
  /(?:new|recent)\s+sign[\s-]?in/i,
  /security\s+alert/i,
  /account\s+(?:activity|statement|update)/i,
  /(?:weekly|daily|monthly)\s+(?:digest|summary|report|recap|update)/i,
  /welcome\s+to\s+/i,
  /(?:recommended|suggested|trending)\s+(?:for|videos?|posts?)/i,
  /unsubscribe/i,
  /you(?:'ve| have)\s+(?:been|got)\s+(?:a\s+)?(?:new\s+)?(?:follower|like|comment|mention|reaction)/i,
  /(?:invitation|invite)\s+to\s+(?:join|connect|collaborate)/i,
];

const DEFAULT_SETTINGS = {
  webhookSecret: 'bk_sec_' + Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15),
  webhookEnabled: true,
  requireSignature: false,
  allowedDomains: [],
  blockedDomains: DEFAULT_BLOCKED_DOMAINS,
  lastSyncStats: {
    lastSync: null,
    totalFetched: 0,
    totalBlocked: 0,
    totalDuplicates: 0,
    totalIngested: 0,
  },
  autoCreateClient: false,
  autoNotifyBroker: true,
  defaultLineOfBusiness: 'Auto',
  relayEndpoint: 'http://localhost:1420/api/v1/leads/inbound',
  // Mailbox Sync
  emailSync: {
    enabled: false,
    provider: 'gmail',
    email: '',
    host: 'imap.gmail.com',
    port: 993,
    ssl: true,
    syncIntervalMinutes: 5,
    lastSync: null,
    connected: false,
  },
  // Multi-Mailbox Accounts List (Google, Outlook, Thunderbird, Custom IMAP)
  connectedAccounts: [],
  // WhatsApp Sync
  whatsappSync: {
    enabled: false,
    mode: 'qr_web', // 'qr_web' | 'meta_cloud'
    phoneNumber: '',
    connected: false,
    lastActive: null,
  },
  // Website Form
  websiteSync: {
    platform: 'wordpress',
    customSlug: 'my-agency-quotes',
    verified: false,
  },
};

// ─── Settings Storage ────────────────────────────────────────────────────────
export async function getAutomationSettings() {
  try {
    const appSettings = (await dbGetSettings()) || {};
    const stored = appSettings.leadAutomationSettings || {};

    let accounts = Array.isArray(stored.connectedAccounts) ? [...stored.connectedAccounts] : [];
    
    // Auto-migrate legacy single emailSync into connectedAccounts list
    if (stored.emailSync?.connected && stored.emailSync?.email && accounts.length === 0) {
      accounts.push({
        id: 'acc_primary',
        ...stored.emailSync,
      });
    }

    return {
      ...DEFAULT_SETTINGS,
      ...stored,
      blockedDomains: Array.isArray(stored.blockedDomains) && stored.blockedDomains.length > 0
        ? stored.blockedDomains
        : DEFAULT_BLOCKED_DOMAINS,
      lastSyncStats: stored.lastSyncStats || DEFAULT_SETTINGS.lastSyncStats,
      connectedAccounts: accounts,
      emailSync: {
        ...DEFAULT_SETTINGS.emailSync,
        ...(stored.emailSync || {}),
      },
      whatsappSync: {
        ...DEFAULT_SETTINGS.whatsappSync,
        ...(stored.whatsappSync || {}),
      },
      websiteSync: {
        ...DEFAULT_SETTINGS.websiteSync,
        ...(stored.websiteSync || {}),
      },
    };
  } catch (err) {
    console.warn('[LeadAutomation] Failed to load settings from DB:', err);
    return DEFAULT_SETTINGS;
  }
}

export async function saveAutomationSettings(newSettings) {
  try {
    const current = await getAutomationSettings();
    const appSettings = (await dbGetSettings()) || {};
    appSettings.leadAutomationSettings = {
      ...current,
      ...newSettings,
    };
    await dbSaveSettings(appSettings);
    return appSettings.leadAutomationSettings;
  } catch (err) {
    console.error('[LeadAutomation] Failed to save settings to DB:', err);
    throw err;
  }
}

export async function addConnectedEmailAccount(account) {
  const current = await getAutomationSettings();
  const accounts = Array.isArray(current.connectedAccounts) ? [...current.connectedAccounts] : [];
  
  const existingIdx = accounts.findIndex((a) => a.email.toLowerCase() === account.email.toLowerCase());
  const newAccount = {
    id: account.id || 'acc_' + Math.random().toString(36).substring(2, 9),
    connected: true,
    connectedAt: new Date().toISOString(),
    ...account,
  };

  if (existingIdx >= 0) {
    accounts[existingIdx] = { ...accounts[existingIdx], ...newAccount };
  } else {
    accounts.push(newAccount);
  }

  await saveAutomationSettings({
    connectedAccounts: accounts,
    emailSync: newAccount, // keep primary
  });

  return accounts;
}

export async function removeConnectedEmailAccount(identifier) {
  const current = await getAutomationSettings();
  const accounts = (current.connectedAccounts || []).filter(
    (a) => a.id !== identifier && a.email.toLowerCase() !== String(identifier).toLowerCase()
  );

  const primary = accounts[0] || { connected: false, email: '' };

  await saveAutomationSettings({
    connectedAccounts: accounts,
    emailSync: primary,
  });

  return accounts;
}

import { invoke } from '@tauri-apps/api/core';

export async function rotateWebhookSecret() {
  const newSecret = 'bk_sec_' + crypto.randomUUID().replace(/-/g, '') + Math.random().toString(36).substring(2, 10);
  await saveAutomationSettings({ webhookSecret: newSecret });
  return newSecret;
}

// ─── Real Native IMAP Direct Mailbox Sync ─────────────────────────────────────
export async function testNativeImapConnection({ email, appPassword, host, port }) {
  if (!email || !appPassword) {
    throw new Error('Please enter both your email address and App Password.');
  }

  try {
    const isOk = await invoke('test_imap_connection', {
      email: email.trim(),
      appPassword: appPassword.trim().replace(/\s+/g, ''),
      host: host || null,
      port: port ? parseInt(port, 10) : null,
    });

    if (isOk) {
      const updated = {
        connected: true,
        email: email.trim(),
        appPassword: appPassword.trim().replace(/\s+/g, ''),
        host: host || 'imap.gmail.com',
        port: port ? parseInt(port, 10) : 993,
        lastSync: new Date().toISOString(),
      };
      await saveAutomationSettings({ emailSync: updated });
      return { success: true, message: `Connected to ${email}` };
    } else {
      throw new Error('IMAP authentication failed');
    }
  } catch (err) {
    console.error('[LeadAutomation] Native IMAP test failed:', err);
    throw new Error(typeof err === 'string' ? err : err.message || 'Failed to authenticate with IMAP server');
  }
}

// Module-level session memory to prevent repeated background notifications for already scanned messages
const _sessionSeenSignatures = new Set();

export function matchDocumentToRequirementSlot(filename, region = 'MY', lineOfBusiness = 'Auto') {
  if (!filename) return null;
  const config = getRegionalUnderwritingConfig(region);
  const requirements = lineOfBusiness === 'Commercial'
    ? config?.requiredCommercialDocs || []
    : config?.requiredAutoDocs || [];

  const pseudoDoc = { name: filename };
  for (const req of requirements) {
    if (matchDocumentToRequirement(pseudoDoc, req)) {
      return req.key;
    }
  }
  return null;
}

export function cleanBodyForDupeCheck(text) {
  if (!text) return '';
  return text
    .replace(/^(?:re|fwd?|fw):\s*/gim, '')
    .replace(/from:.*?\n/gi, '')
    .replace(/to:.*?\n/gi, '')
    .replace(/sent:.*?\n/gi, '')
    .replace(/date:.*?\n/gi, '')
    .replace(/subject:.*?\n/gi, '')
    .replace(/>.*?\n/g, '') // remove quoted email reply chains
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim();
}

// Module-level concurrency guard: ensures multiple triggers (background tick, window focus, manual click) share 1 active IMAP handshake
let _activeSyncPromise = null;

export async function syncNativeInboundEmails({
  email = null,
  appPassword = null,
  host = null,
  port = null,
  accounts = null,
  maxEmails = 20,
  interactive = false,
} = {}) {
  // If an IMAP sync is already running in background, reuse the active promise to prevent duplicate TLS connections
  if (_activeSyncPromise) {
    console.log('[LeadAutomation] Sync already in flight, sharing active operation...');
    return _activeSyncPromise;
  }

  _activeSyncPromise = (async () => {
    try {
      let accountsToSync = [];
      if (email && appPassword) {
        accountsToSync = [{ email, appPassword, host, port }];
      } else if (Array.isArray(accounts) && accounts.length > 0) {
        accountsToSync = accounts;
      } else {
        const autoSettings = await getAutomationSettings();
        const list = Array.isArray(autoSettings.connectedAccounts) && autoSettings.connectedAccounts.length > 0
          ? autoSettings.connectedAccounts
          : (autoSettings.emailSync?.connected ? [autoSettings.emailSync] : []);
        accountsToSync = list;
      }

      // Deduplicate accounts by email to avoid concurrent handshakes to the same inbox
      const seenEmails = new Set();
      const validAccounts = [];
      for (const a of accountsToSync) {
        const em = a?.email?.trim().toLowerCase();
        if (em && a?.appPassword?.trim() && !seenEmails.has(em)) {
          seenEmails.add(em);
          validAccounts.push(a);
        }
      }

      if (validAccounts.length === 0) {
        return {
          success: true,
          count: 0,
          totalFetched: 0,
          mailboxesChecked: 0,
          leads: [],
          message: "No connected mailboxes found. Link an email in Ingestion & Automation Hub.",
        };
      }

      let totalProcessed = 0;
      let totalFetched = 0;
      let totalBlocked = 0;
      let totalDuplicates = 0;
      const allCreatedLeads = [];

      const autoSettings = await getAutomationSettings();
      const configuredBlocked = Array.isArray(autoSettings?.blockedDomains)
        ? autoSettings.blockedDomains.map(d => String(d).toLowerCase().trim())
        : DEFAULT_BLOCKED_DOMAINS;
      const activeBlockedDomains = new Set([
        ...BLOCKED_SENDER_DOMAINS,
        ...configuredBlocked,
      ]);

      // 1. Fetch existing leads once to build Deduplication Index
      const existingLeads = (await dbGetLeads()) || [];
      const knownSignatures = new Set();

      for (const l of existingLeads) {
        if (l.data) {
          try {
            const parsedData = typeof l.data === 'string' ? JSON.parse(l.data) : l.data;
            if (parsedData?.messageId) knownSignatures.add(String(parsedData.messageId).trim());
            if (parsedData?.fingerprint) knownSignatures.add(String(parsedData.fingerprint).trim());
          } catch {
            // ignore
          }
        }
      }

      // 2. Fetch all accounts in parallel with a generous 120s timeout per account
      const accountPromises = validAccounts.map(async (acc) => {
        const activeEmail = acc.email?.trim();
        const activePassword = acc.appPassword?.trim().replace(/\s+/g, '');
        const activeHost = acc.host;
        const activePort = acc.port;

        try {
          const fetchPromise = invoke('sync_inbound_emails', {
            email: activeEmail,
            appPassword: activePassword,
            host: activeHost || null,
            port: activePort ? parseInt(activePort, 10) : null,
            maxEmails: parseInt(maxEmails, 10) || 10,
            markAsRead: false,
          });

          const timeoutPromise = new Promise((_, reject) =>
            setTimeout(() => reject(new Error(`Timeout connecting to ${activeEmail}`)), 180000)
          );

          const messages = await Promise.race([fetchPromise, timeoutPromise]);
          return { success: true, email: activeEmail, messages: Array.isArray(messages) ? messages : [] };
        } catch (err) {
          console.warn(`[LeadAutomation] Sync notice for ${activeEmail}:`, err);
          return { success: false, email: activeEmail, error: err.message, messages: [] };
        }
      });

      const accountResults = await Promise.allSettled(accountPromises);

  for (const res of accountResults) {
    if (res.status !== 'fulfilled' || !res.value?.messages) continue;
    const { messages, email: accountEmail } = res.value;

    totalFetched += messages.length;

    for (const msg of messages) {
      // ── Domain & Subject Noise Gate ──────────────────────────────────
      const senderLower = (msg.sender || '').toLowerCase();
      const senderDomain = senderLower.includes('@') ? senderLower.split('@').pop() : '';
      const senderPrefix = senderLower.includes('@') ? senderLower.split('@')[0].replace(/[.+]/g, '') : '';

      if (activeBlockedDomains.has(senderDomain)) {
        totalBlocked++;
        continue; // Skip blocked domain
      }
      if (BLOCKED_SENDER_PREFIXES.has(senderPrefix)) {
        totalBlocked++;
        continue; // Skip noreply / notification senders
      }
      const subjectStr = (msg.subject || '').trim();
      if (BLOCKED_SUBJECT_PATTERNS.some(rx => rx.test(subjectStr))) {
        totalBlocked++;
        continue; // Skip non-insurance subject patterns
      }

      const isQuote = isLikelyQuoteEmail({
        sender: msg.sender,
        subject: msg.subject,
        body: msg.body_text || msg.body_html || '',
        is_bulk_marketing: msg.is_bulk_marketing,
        link_count: msg.link_count,
        attachments: msg.attachments || [],
      });

      if (!isQuote) {
        totalBlocked++;
        continue;
      }

      const emailContent = `Subject: ${msg.subject}\nFrom: ${msg.sender}\nDate: ${msg.date}\n\n${msg.body_text || msg.body_html || ''}`;
      const parsedCandidate = parseRawInboundLead(emailContent);
      const cleanCandidateEmail = String(parsedCandidate.email || '').toLowerCase().trim();
      const cleanCandidatePhone = String(parsedCandidate.phone || '').replace(/\D/g, '');
      const cleanCandidateName = String(parsedCandidate.name || '').toLowerCase().trim();
      const cleanCandidatePlate = String(parsedCandidate.vehiclePlate || '').toUpperCase().replace(/\s+/g, '');

      // Multi-factor Deduplication & Follow-up Intelligence against SQLite Leads & In-Memory Session
      let isExactDuplicate = false;
      let matchedExistingLead = null;
      const normalizedSubject = (msg.subject || '').replace(/^(?:re|fwd?|fw):\s*/gi, '').trim();
      const msgFingerprint = `${normalizedSubject.toLowerCase()}|${String(msg.sender || '').trim().toLowerCase()}|${String(msg.date || '').trim()}`;

      // 1. Exact IMAP message ID already processed
      if (msg.message_id && (_sessionSeenSignatures.has(String(msg.message_id).trim()) || knownSignatures.has(String(msg.message_id).trim()))) {
        isExactDuplicate = true;
      }
      // 2. Exact message fingerprint (subject + sender + timestamp) already processed
      if (_sessionSeenSignatures.has(msgFingerprint) || knownSignatures.has(msgFingerprint)) {
        isExactDuplicate = true;
      }

      if (!isExactDuplicate) {
        const candSender = String(msg.sender || '').toLowerCase().trim();
        const candPhone = String(parsedCandidate.phone || '').replace(/\D/g, '');
        const candPlate = String(parsedCandidate.vehiclePlate || '').toUpperCase().replace(/\s+/g, '');

        for (const ex of existingLeads) {
          const exEmail = String(ex.email || '').toLowerCase().trim();
          const exSource = String(ex.source || '').toLowerCase();
          const exPhone = String(ex.phone || '').replace(/\D/g, '');
          const exRisk = String(ex.riskSummary || '').toUpperCase();

          const cleanProspectName = (val) => String(val || '').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
          const candNameClean = cleanProspectName(parsedCandidate.name || '').toLowerCase();
          const exNameClean = cleanProspectName(ex.name || '').toLowerCase();
          const candCompanyClean = cleanProspectName(parsedCandidate.companyName || '').toLowerCase();
          const exCompanyClean = cleanProspectName(ex.companyName || '').toLowerCase();

          // 1. Corporate vs Individual Entity Mismatch Guard
          const hasDistinctCompany = candCompanyClean && exCompanyClean && candCompanyClean !== exCompanyClean;
          const hasDistinctEntityType = Boolean(candCompanyClean) !== Boolean(exCompanyClean);

          // 2. Line of Business & Policy Subtype Guard
          const candLine = String(parsedCandidate.lineOfBusiness || '').toLowerCase();
          const exLine = String(ex.lineOfBusiness || '').toLowerCase();
          const candSubtype = String(parsedCandidate.policySubtype || '').toLowerCase();
          let exSubtype = '';
          if (ex.data) {
            try {
              const d = typeof ex.data === 'string' ? JSON.parse(ex.data) : ex.data;
              exSubtype = String(d.policySubtype || d.policyType || '').toLowerCase();
            } catch {}
          }
          const hasDistinctLine = (candLine && exLine && candLine !== exLine) ||
                                  (candSubtype && exSubtype && candSubtype !== exSubtype);

          // 3. Subject / Thread Reply Guard (Different project or RFQ must never be merged)
          const isReplyOrForward = /^(?:re|fwd?|fw):\s*/i.test(msg.subject || '');
          let exSubject = '';
          if (ex.data) {
            try {
              const d = typeof ex.data === 'string' ? JSON.parse(ex.data) : ex.data;
              exSubject = d.subject || '';
            } catch {}
          }
          const normCurSubject = (msg.subject || '').replace(/^(?:re|fwd?|fw):\s*/gi, '').toLowerCase().trim();
          const normExSubject = (exSubject || '').replace(/^(?:re|fwd?|fw):\s*/gi, '').toLowerCase().trim();
          const hasDistinctSubject = !isReplyOrForward && normCurSubject && normExSubject && normCurSubject !== normExSubject;

          const hasDistinctName = !hasDistinctCompany && !hasDistinctEntityType && candNameClean && exNameClean && candNameClean !== 'valued client' && exNameClean !== 'valued client' && candNameClean !== 'inbound prospect' && exNameClean !== 'inbound prospect' && candNameClean !== exNameClean;
          const hasDistinctPlate = (candPlate && candPlate.length >= 3 && exRisk && !exRisk.includes(candPlate)) ||
                                   (candPlate && !exRisk.includes(candPlate)) ||
                                   (!candPlate && exRisk && /[A-Z]{1,3}\s*\d{1,4}/.test(exRisk) && candLine === 'auto');
          const hasDistinctPhone = candPhone && candPhone.length >= 7 && exPhone && !exPhone.endsWith(candPhone) && !candPhone.endsWith(exPhone);

          if (hasDistinctCompany || hasDistinctEntityType || hasDistinctLine || hasDistinctSubject || hasDistinctName || hasDistinctPlate || hasDistinctPhone) {
            // Distinct corporate entity, different line of business, different project/subject, prospect, or vehicle - do NOT match as thread update!
            continue;
          }

          // 1. Sender Match (handle format: 'Name <email@domain.com>' or plain 'email@domain.com')
          const candSenderEmail = (candSender.match(/<([^>]+)>/) ? candSender.match(/<([^>]+)>/)[1] : candSender).toLowerCase().trim();
          const isSenderMatch = (candSenderEmail && exEmail && candSenderEmail === exEmail) ||
            (cleanCandidateEmail && exEmail && cleanCandidateEmail === exEmail) ||
            (candSender && exEmail && (candSender === exEmail || candSender.includes(exEmail))) ||
            (exSource && exSource.includes(candSender));

          if (isSenderMatch) {
            matchedExistingLead = ex;
            break;
          }

          // 2. Strict Phone Match
          if (candPhone && candPhone.length >= 7 && exPhone && (exPhone.endsWith(candPhone) || candPhone.endsWith(exPhone))) {
            matchedExistingLead = ex;
            break;
          }

          // 3. Strict Plate + Any Risk Match
          if (candPlate && candPlate.length >= 3 && exRisk.includes(candPlate)) {
            matchedExistingLead = ex;
            break;
          }
        }

        // Check if this matched existing lead is receiving an exact duplicate body or a useful follow-up/attachments
        if (matchedExistingLead) {
          const hasAttachments = Array.isArray(msg.attachments) && msg.attachments.length > 0;
          const newBodyClean = cleanBodyForDupeCheck(msg.body_text || msg.body_html || '');
          const existingBodyClean = cleanBodyForDupeCheck(matchedExistingLead.rawMessage || matchedExistingLead.notes || '');

          const isIdenticalContent = newBodyClean.length > 0 && (
            newBodyClean === existingBodyClean ||
            (existingBodyClean.length > 0 && existingBodyClean.includes(newBodyClean))
          );

          if (!hasAttachments && isIdenticalContent) {
            // Exact same body sent repeatedly with 0 new attachments -> mark duplicate
            isExactDuplicate = true;
          }
          // If hasAttachments OR content is new/different -> NOT a duplicate! Will enrich existing lead below.
        }
      }

      if (isExactDuplicate) {
        totalDuplicates++;
        if (msg.message_id) _sessionSeenSignatures.add(String(msg.message_id).trim());
        _sessionSeenSignatures.add(msgFingerprint);
        continue;
      }

      try {
        const leadRes = await processInboundLead(emailContent, {
          source: "Email Inbox",
          silent: true,
          attachments: msg.attachments || [],
          emailMetadata: {
            messageId: msg.message_id,
            fingerprint: msgFingerprint,
            date: msg.date,
            subject: msg.subject,
            sender: msg.sender,
          },
        });

        if (leadRes?.success) {
          if (!leadRes.isThreadUpdate) {
            totalProcessed++;
            allCreatedLeads.push(leadRes.lead);
            if (leadRes.lead) existingLeads.push(leadRes.lead);
          } else {
            // Successfully updated existing lead thread and backfilled particulars/documents
            totalProcessed++;
          }
          if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("pelsure:lead_ingested", { detail: leadRes }));
          }
        }
        if (msg.message_id) {
          knownSignatures.add(String(msg.message_id).trim());
          _sessionSeenSignatures.add(String(msg.message_id).trim());
        }
        knownSignatures.add(msgFingerprint);
        _sessionSeenSignatures.add(msgFingerprint);
      } catch (parseErr) {
        console.warn('[LeadAutomation] Error processing inbound email:', parseErr);
      }
    }
  }

  // Update last sync time and metrics (cumulative with lastRun tracking)
  const prevStats = autoSettings?.lastSyncStats || {};
  const syncStats = {
    lastSync: new Date().toISOString(),
    totalFetched: (prevStats.totalFetched || 0) + totalFetched,
    totalBlocked: (prevStats.totalBlocked || 0) + totalBlocked,
    totalDuplicates: (prevStats.totalDuplicates || 0) + totalDuplicates,
    totalIngested: (prevStats.totalIngested || 0) + totalProcessed,
    lastRunFetched: totalFetched,
    lastRunBlocked: totalBlocked,
    lastRunDuplicates: totalDuplicates,
    lastRunIngested: totalProcessed,
  };

  try {
    const currentSettings = await getAutomationSettings();
    await saveAutomationSettings({
      lastSyncStats: syncStats,
      emailSync: {
        ...currentSettings.emailSync,
        lastSync: syncStats.lastSync,
      },
    });
    } catch {}

    return {
      success: true,
      count: totalProcessed,
      totalFetched,
      totalBlocked,
      totalDuplicates,
      mailboxesChecked: validAccounts.length,
      leads: allCreatedLeads,
      stats: syncStats,
      message: totalProcessed > 0
        ? `Ingested ${totalProcessed} new quote request${totalProcessed > 1 ? 's' : ''} from ${validAccounts.length} mailbox${validAccounts.length > 1 ? 'es' : ''}.`
        : `Inbox scan complete: 0 new quote requests across ${validAccounts.length} mailbox${validAccounts.length > 1 ? 'es' : ''} (${totalFetched} checked: ${totalBlocked} spam/noise filtered, ${totalDuplicates} duplicates skipped).`,
    };
  } catch (err) {
    console.warn('[LeadAutomation] Inbound sync execution error:', err);
    throw err;
  }
  })().finally(() => {
    _activeSyncPromise = null;
  });

  return _activeSyncPromise;
}

// ─── Automated Adaptive Background Sync Engine ───────────────────────────────
let _syncIntervalId = null;
let _isSyncing = false;

export async function runBackgroundLeadSync({ notify = true } = {}) {
  if (_isSyncing) return null;
  _isSyncing = true;
  
  // Watchdog safety: automatically release lock after 90s if network hangs
  const watchdog = setTimeout(() => {
    _isSyncing = false;
  }, 90000);

  try {
    const settings = await getAutomationSettings();
    const accounts = Array.isArray(settings.connectedAccounts) && settings.connectedAccounts.length > 0
      ? settings.connectedAccounts
      : (settings.emailSync?.connected ? [settings.emailSync] : []);

    if (accounts.length === 0) {
      return null;
    }

    const result = await syncNativeInboundEmails({ maxEmails: 10 });

    if (result?.count > 0) {
      const store = useAppStore.getState();
      
      // Explicitly reload leads into Zustand store so top bar notifications update immediately
      if (typeof store.loadLeads === 'function') {
        await store.loadLeads();
      }
      if (typeof store.loadLeadsPaged === 'function') {
        void store.loadLeadsPaged();
      }

      if (notify) {
        const firstLead = result.leads?.[0];
        const leadName = firstLead?.name || "New Prospect";
        const riskDesc = firstLead?.riskSummary || firstLead?.lineOfBusiness || "Insurance Quote";
        
        if (typeof store.showNotification === 'function') {
          store.showNotification(
            `Ingested ${result.count} new quote request: ${leadName} (${riskDesc})`,
            "success"
          );
        }

        // Trigger OS-level desktop push notification & audio chime
        void triggerDesktopNotification({
          title: `${result.count} New Inbound Lead${result.count > 1 ? 's' : ''}: ${leadName}`,
          body: `${riskDesc} via connected mailbox · Click to open Leads dashboard`,
          tag: `lead-sync-${Date.now()}`,
          onClick: () => {
            store.setActivePage?.("Leads");
          },
        });

        window.dispatchEvent(new CustomEvent("pelsure:lead_ingested", { detail: result }));
      }
    }

    return result;
  } catch (err) {
    console.warn("[LeadAutomation] Background auto-sync notice:", err);
    return null;
  } finally {
    clearTimeout(watchdog);
    _isSyncing = false;
  }
}

let _unlistenTauri = null;
let _backgroundWorker = null;

export function startLeadSyncScheduler(intervalMs = 120000) {
  if (_syncIntervalId) {
    return () => stopLeadSyncScheduler();
  }
  if (typeof _unlistenTauri === 'function') {
    _unlistenTauri();
    _unlistenTauri = null;
  }
  if (_backgroundWorker) {
    _backgroundWorker.terminate();
    _backgroundWorker = null;
  }

  // 1. Initial micro-sync on startup
  setTimeout(() => {
    runBackgroundLeadSync({ notify: true });
  }, 1500);

  // 2. Main DOM Timer (Standard interval)
  _syncIntervalId = setInterval(() => {
    runBackgroundLeadSync({ notify: true });
  }, intervalMs);

  // 3. Layer 1: Native Tauri Rust Event Hook (100% Unthrottled by OS)
  try {
    import('@tauri-apps/api/event').then(({ listen }) => {
      listen('pelsure:background_tick', () => {
        runBackgroundLeadSync({ notify: true });
      }).then((unlistenFn) => {
        _unlistenTauri = unlistenFn;
      }).catch(() => {});
    }).catch(() => {});
  } catch {}

  // 4. Layer 2: Window Focus & Visibility Change Triggers (Debounced to minimum 120s to avoid throttling IMAP)
  let _lastFocusSyncTime = 0;
  const onTrigger = () => {
    const now = Date.now();
    if (now - _lastFocusSyncTime < 120000) return;
    _lastFocusSyncTime = now;
    runBackgroundLeadSync({ notify: true });
  };
  window.addEventListener("focus", onTrigger);
  document.addEventListener("visibilitychange", onTrigger);

  console.log(`[LeadAutomation] Unthrottled native background sync engine active (${Math.round(intervalMs / 1000)}s heartbeat)`);

  return () => {
    if (_syncIntervalId) clearInterval(_syncIntervalId);
    if (typeof _unlistenTauri === 'function') {
      _unlistenTauri();
      _unlistenTauri = null;
    }
    window.removeEventListener("focus", onTrigger);
    document.removeEventListener("visibilitychange", onTrigger);
  };
}

export function stopLeadSyncScheduler() {
  if (_syncIntervalId) {
    clearInterval(_syncIntervalId);
    _syncIntervalId = null;
  }
  if (typeof _unlistenTauri === 'function') {
    _unlistenTauri();
    _unlistenTauri = null;
  }
}

// Auto-start or stop scheduler based on workspace auth lifecycle
useAuthStore.subscribe(async (state, prevState) => {
  const isUnlocked = Boolean(state?.isAuthenticated && !state?.isLocked);
  const wasUnlocked = Boolean(prevState?.isAuthenticated && !prevState?.isLocked);
  if (isUnlocked && !wasUnlocked) {
    try {
      startLeadSyncScheduler(90000);
    } catch (e) {
      console.warn("[LeadAutomation] Auto-start on unlock notice:", e);
    }
  } else if (!isUnlocked && wasUnlocked) {
    stopLeadSyncScheduler();
  }
});

// Immediate check on module load if already authenticated and unlocked
try {
  const initialAuth = useAuthStore.getState();
  if (initialAuth?.isAuthenticated && !initialAuth?.isLocked) {
    startLeadSyncScheduler(90000);
  }
} catch {}

// ─── HMAC-SHA256 Verification ─────────────────────────────────────────────────
export async function generateHmacSignature(payloadString, secret) {
  try {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      enc.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const signature = await crypto.subtle.sign('HMAC', key, enc.encode(payloadString));
    return Array.from(new Uint8Array(signature))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch (err) {
    console.error('[LeadAutomation] HMAC computation failed:', err);
    return '';
  }
}

export async function verifyWebhookSignature(payloadString, signatureHeader, secret) {
  if (!signatureHeader || !secret) return false;
  const expected = (await generateHmacSignature(payloadString, secret)).toLowerCase();
  const actual = signatureHeader.trim().toLowerCase();
  if (expected.length === 0 || actual.length === 0 || expected.length !== actual.length) {
    return false;
  }
  // Constant-time XOR comparison to defeat side-channel timing attacks
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ actual.charCodeAt(i);
  }
  return diff === 0;
}

// ─── Webhook Payload Normalizer ──────────────────────────────────────────────
export function normalizeInboundPayload(rawBody) {
  if (!rawBody) return null;

  let body = rawBody;
  if (typeof body === 'string') {
    const parsed = safeJsonParse(body, null);
    if (!parsed) {
      return {
        rawMessage: sanitizeInboundString(rawBody),
        source: 'Inbound Webhook',
      };
    }
    body = parsed;
  } else if (typeof body === 'object') {
    body = safeDeepSanitizeObject(body);
  }

  // 1. WhatsApp Business Cloud API Format (Meta Webhook)
  if (body.entry && Array.isArray(body.entry)) {
    try {
      const change = body.entry[0]?.changes?.[0]?.value;
      if (change?.messages && change.messages.length > 0) {
        const msg = change.messages[0];
        const contact = change.contacts?.[0];
        return {
          name: contact?.profile?.name || '',
          phone: msg.from || contact?.wa_id || '',
          rawMessage: msg.text?.body || msg.caption || '',
          source: 'WhatsApp Cloud API',
          sourcePayload: body,
        };
      }
    } catch (err) {
      console.warn('[LeadAutomation] WhatsApp Meta payload extraction fallback:', err);
    }
  }

  // 2. WordPress / WPForms / Elementor Form Format
  if (body.form_fields || body.fields) {
    const fields = body.form_fields || body.fields;
    let name = '';
    let email = '';
    let phone = '';
    let message = '';
    let plate = '';

    for (const [key, val] of Object.entries(fields)) {
      const k = key.toLowerCase();
      const v = typeof val === 'object' && val !== null ? val.value || val.raw_value || JSON.stringify(val) : String(val);
      if (k.includes('name')) name = v;
      else if (k.includes('email') || k.includes('mail')) email = v;
      else if (k.includes('phone') || k.includes('tel') || k.includes('mobile')) phone = v;
      else if (k.includes('plate') || k.includes('car') || k.includes('reg')) plate = v;
      else if (k.includes('message') || k.includes('comment') || k.includes('req')) message += ` ${v}`;
    }

    return {
      name,
      email,
      phone,
      rawMessage: [message, plate ? `Plate: ${plate}` : ''].filter(Boolean).join(' | '),
      source: body.form_name || 'Website Webform',
      sourcePayload: body,
    };
  }

  // 3. Email Inbound / Zapier / Make / Generic Form JSON
  const name = body.name || body.fullName || body.full_name || body.from_name || body.prospectName || body.client_name || '';
  const email = body.email || body.from_email || body.email_address || '';
  const phone = body.phone || body.phoneNumber || body.mobile || body.telephone || body.contact || '';
  const companyName = body.company || body.companyName || body.businessName || body.organization || '';
  const lineOfBusiness = body.lineOfBusiness || body.line || body.policyType || body.insuranceType || '';
  const riskSummary = body.riskSummary || body.vehicle || body.plate || body.property || body.risk || '';
  const estimatedPremium = body.estimatedPremium || body.budget || body.targetPremium || body.premium || 0;
  const rawMessage = body.rawMessage || body.message || body.notes || body.body || body.body_plain || body.subject || '';
  const source = body.source || body.channel || 'Website Webform';
  const priority = body.priority || 'High';

  return {
    name,
    email,
    phone,
    companyName,
    lineOfBusiness,
    riskSummary,
    estimatedPremium,
    rawMessage: rawMessage || [riskSummary, name, phone, email].filter(Boolean).join(' | '),
    source,
    priority,
    sourcePayload: body,
  };
}

// ─── Main Inbound Processing Pipeline ────────────────────────────────────────
export async function processInboundLead(rawPayload, options = {}) {
  const settings = await getAutomationSettings();
  
  const isEmailSync = options.source === 'Email Inbox' || options.isEmailSync || !!options.emailMetadata;
  if (!settings.webhookEnabled && !options.isTest && !isEmailSync) {
    throw new Error('Inbound lead automation is currently disabled in PelSure settings.');
  }

  // 1. Signature check if enforced
  if (settings.requireSignature && !options.isTest) {
    const signature = options.signatureHeader || options.headers?.['x-pelsure-signature'] || options.headers?.['X-PelSure-Signature'];
    const payloadStr = typeof rawPayload === 'string' ? rawPayload : JSON.stringify(rawPayload);
    const isValid = await verifyWebhookSignature(payloadStr, signature, settings.webhookSecret);
    if (!isValid) {
      throw new Error('Invalid HMAC-SHA256 signature. Webhook rejected.');
    }
  }

  // 2. Normalize and Sanitize Payload
  const normalized = normalizeInboundPayload(rawPayload);
  if (!normalized) {
    throw new Error('Empty or invalid webhook payload received.');
  }

  // Combine raw message and fields for deep parsing
  const fullTextToParse = [
    normalized.rawMessage,
    normalized.name ? `Name: ${normalized.name}` : '',
    normalized.phone ? `Phone: ${normalized.phone}` : '',
    normalized.email ? `Email: ${normalized.email}` : '',
    normalized.companyName ? `Company: ${normalized.companyName}` : '',
    normalized.riskSummary ? `Risk: ${normalized.riskSummary}` : '',
    normalized.estimatedPremium ? `Budget: ${normalized.estimatedPremium}` : '',
  ].filter(Boolean).join('\n');

  const parsed = parseRawInboundLead(fullTextToParse);

  // Phase 1D: Run AI & Deterministic Document Extraction on Inbound Email Attachments
  if (isAiPluginAttached() && Array.isArray(options.attachments) && options.attachments.length > 0) {
    for (const att of options.attachments) {
      if (!att?.data_url) continue;
      // Enterprise Security Quarantine: Neutralize malware, executables, double extensions, and path traversal
      const safety = validateAttachmentSafety(att);
      if (!safety.safe) {
        console.warn(`[Security Quarantine] Skipped unsafe attachment ${att.filename || 'unknown'}: ${safety.reason}`);
        continue;
      }
      try {
        const res = await fetch(att.data_url);
        const blob = await res.blob();
        const fileObj = new File([blob], safety.sanitizedName || att.filename || 'attachment.pdf', {
          type: att.mime_type || blob.type || 'application/pdf',
        });
        const extResult = await extractLeadFieldsViaPlugin(fileObj, { skipDbPersistence: true });
        if (extResult?.success && extResult.fields) {
          const ef = extResult.fields;
          if (!parsed.vehiclePlate && ef.vehiclePlate) parsed.vehiclePlate = ef.vehiclePlate;
          if (!parsed.icNumber && ef.icNumber) parsed.icNumber = ef.icNumber;
          if (!parsed.vehicleMake && ef.vehicleMake) parsed.vehicleMake = ef.vehicleMake;
          if (!parsed.vehicleModel && ef.vehicleModel) parsed.vehicleModel = ef.vehicleModel;
          if (!parsed.vehicleYear && ef.vehicleYear) parsed.vehicleYear = ef.vehicleYear;
          if (!parsed.chassisNo && ef.chassisNo) parsed.chassisNo = ef.chassisNo;
          if (!parsed.engineNo && ef.engineNo) parsed.engineNo = ef.engineNo;
          if (!parsed.ncd && ef.ncd) parsed.ncd = ef.ncd;
          if (!parsed.sumInsured && ef.sumInsured) parsed.sumInsured = parseFloat(ef.sumInsured) || 0;
          if (!parsed.address && ef.address) parsed.address = ef.address;
          if ((!parsed.name || parsed.name === 'Inbound Prospect') && ef.name) parsed.name = ef.name;
          // Enrich attachment classification slot from content if filename was generic (e.g. scan001.pdf)
          if (!att._inferredSlot) {
            if (ef.chassisNo || ef.engineNo) att._inferredSlot = 'vehicle_grant';
            else if (ef.priorPolicyNumber) att._inferredSlot = 'prior_cover_note';
            else if (ef.icNumber) att._inferredSlot = 'id_document';
          }
        }
      } catch (attErr) {
        console.warn('[LeadAutomation] Attachment extraction skipped:', attErr);
      }
    }
  }

  // Merge explicit fields over heuristically parsed tokens
  const finalName = sanitizeLeadText(normalized.name || parsed.name || 'Inbound Prospect');
  const finalPhone = sanitizeLeadText(normalized.phone || parsed.phone || '');
  const finalEmail = sanitizeLeadText(normalized.email || parsed.email || '');
  const finalCompany = sanitizeLeadText(normalized.companyName || parsed.companyName || '');
  const finalLine = normalized.lineOfBusiness || parsed.lineOfBusiness || settings.defaultLineOfBusiness || 'Auto';
  const finalRisk = sanitizeLeadText(normalized.riskSummary || parsed.riskSummary || '');
  const finalPremium = parseFloat(String(normalized.estimatedPremium || parsed.estimatedPremium || '0').replace(/[^0-9.-]+/g, '')) || 0;
  const finalSource = sanitizeLeadText(normalized.source || 'Website Webform');
  const finalPriority = normalized.priority || (finalPremium > 5000 ? 'Urgent' : 'High');
  const finalNotes = sanitizeLeadText(normalized.rawMessage || parsed.notes || '');

  // Determine line classification: Commercial vs Auto / Personal / Generic
  const isCommercial = (
    finalLine === 'Commercial' ||
    isCommercialPolicyType(parsed.policySubtype) ||
    isCommercialPolicyType(finalLine) ||
    Boolean(parsed.commercialFamily) ||
    (Boolean(finalCompany) && !['Auto', 'Private Car', 'Motorcycle', 'Personal Accident'].includes(finalLine))
  );

  // Corporate vs Individual Entity Distinctions:
  // - Commercial Line with Company Name: Entity/Policyholder is the Company Name; Sender is Contact Person / PIC.
  // - Auto or Generic Quote: Entity/Policyholder is the Individual Customer Name.
  const effectiveLeadName = (isCommercial && finalCompany) ? finalCompany : finalName;
  const effectiveContactPerson = (isCommercial && finalCompany) ? finalName : (parsed.contactPerson || '');

  // 3. Entity Graph Resolution (Zero Duplicates Across Email, WhatsApp, Webhooks)
  const existingLeads = (await dbGetLeads()) || [];
  const cleanPhoneDigits = finalPhone.replace(/\D/g, '');
  const cleanPlate = (parsed.vehiclePlate || '').toUpperCase().replace(/\s+/g, '');

  let existingLeadEntity = null;

  for (const l of existingLeads) {
    const exEmail = String(l.email || '').toLowerCase().trim();
    const exPhoneDigits = String(l.phone || '').replace(/\D/g, '');
    const exRisk = String(l.riskSummary || '').toUpperCase().replace(/\s+/g, '');
    const exCompany = String(l.companyName || '').toLowerCase().trim();
    const curCompany = String(finalCompany || '').toLowerCase().trim();

    // Guard 1: Distinct corporate entity check across separate RFQs
    const isDistinctCompany = curCompany && exCompany && curCompany !== exCompany;
    if (isDistinctCompany) {
      continue;
    }

    // Guard 2: Corporate vs Individual Entity Type check
    const isDistinctEntityType = Boolean(curCompany) !== Boolean(exCompany);
    if (isDistinctEntityType) {
      continue;
    }

    // Guard 3: Line of Business & Policy Subtype check
    const curLine = String(finalLine || parsed.policySubtype || '').toLowerCase();
    const exLine = String(l.lineOfBusiness || '').toLowerCase();
    const curSubtype = String(parsed.policySubtype || '').toLowerCase();
    let exSubtype = '';
    if (l.data) {
      try {
        const d = typeof l.data === 'string' ? JSON.parse(l.data) : l.data;
        exSubtype = String(d.policySubtype || d.policyType || '').toLowerCase();
      } catch {}
    }
    const isDistinctLine = (curLine && exLine && curLine !== exLine) ||
                           (curSubtype && exSubtype && curSubtype !== exSubtype);
    if (isDistinctLine) {
      continue;
    }

    // Guard 4: Subject / Thread reply check
    const isReplyOrForward = /^(?:re|fwd?|fw):\s*/i.test(options.emailMetadata?.subject || '');
    let exSubject = '';
    if (l.data) {
      try {
        const d = typeof l.data === 'string' ? JSON.parse(l.data) : l.data;
        exSubject = d.subject || '';
      } catch {}
    }
    const normCurSubject = (options.emailMetadata?.subject || '').replace(/^(?:re|fwd?|fw):\s*/gi, '').toLowerCase().trim();
    const normExSubject = (exSubject || '').replace(/^(?:re|fwd?|fw):\s*/gi, '').toLowerCase().trim();
    const isDistinctSubject = !isReplyOrForward && normCurSubject && normExSubject && normCurSubject !== normExSubject;
    if (isDistinctSubject) {
      continue;
    }

    const cleanProspectName = (val) => String(val || '').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
    const lNameClean = cleanProspectName(l.name || '').toLowerCase();
    const curNameClean = cleanProspectName(effectiveLeadName || '').toLowerCase();
    const isMatchingCompany = curCompany && exCompany && curCompany === exCompany;

    const isDistinctName = !isMatchingCompany && !isDistinctEntityType && curNameClean && lNameClean && 
      curNameClean !== 'valued client' && lNameClean !== 'valued client' && 
      curNameClean !== 'inbound prospect' && lNameClean !== 'inbound prospect' && 
      curNameClean !== lNameClean && (!lNameClean.includes(curNameClean) && !curNameClean.includes(lNameClean));
      
    const isDistinctPlate = (cleanPlate && cleanPlate.length >= 3 && exRisk && !exRisk.includes(cleanPlate)) ||
                            (cleanPlate && !exRisk.includes(cleanPlate)) ||
                            (!cleanPlate && exRisk && /[A-Z]{1,3}\s*\d{1,4}/.test(exRisk) && curLine === 'auto');
    const isDistinctPhone = cleanPhoneDigits && cleanPhoneDigits.length >= 7 && exPhoneDigits && !exPhoneDigits.endsWith(cleanPhoneDigits) && !cleanPhoneDigits.endsWith(exPhoneDigits);

    if (isDistinctName || isDistinctPlate || isDistinctPhone) {
      continue;
    }

    if (finalEmail && exEmail && finalEmail.toLowerCase() === exEmail) {
      existingLeadEntity = l;
      break;
    }
    if (cleanPhoneDigits && cleanPhoneDigits.length >= 7 && exPhoneDigits && (exPhoneDigits.endsWith(cleanPhoneDigits) || cleanPhoneDigits.endsWith(exPhoneDigits))) {
      existingLeadEntity = l;
      break;
    }
    if (cleanPlate && cleanPlate.length >= 3 && exRisk.includes(cleanPlate)) {
      existingLeadEntity = l;
      break;
    }
  }

  // 4. Zero-Touch Indicative Multi-Carrier Pre-Computation (Etiqa, Allianz, Zurich, Tokio Marine)
  const baseMarketVal = parsed.sumInsured ? parsed.sumInsured : 0;
  const ncdDiscountPercent = parseFloat(parsed.ncd || '0') / 100 || 0;
  const grossBaseRate = baseMarketVal * 0.026;
  const netEstimatedRate = baseMarketVal > 0 ? Math.round(grossBaseRate * (1 - ncdDiscountPercent) + 120) : 0;

  const precomputedPackages = [
    {
      carrier: 'Etiqa Takaful',
      productName: 'Motor Comprehensive Plus',
      premium: netEstimatedRate,
      features: ['24/7 Roadside Assistance', 'Key Care (RM 1,000)', 'Agreed Value Cover'],
      rating: '4.9 ★',
      badge: 'Best Value',
    },
    {
      carrier: 'Allianz General',
      productName: 'Enhanced Road Warrior',
      premium: Math.round(netEstimatedRate * 1.04),
      features: ['Unlimited Towing Distance', 'Flood Relief Allowance (RM 1,500)', 'Zero Betterment'],
      rating: '4.8 ★',
      badge: 'Popular Choice',
    },
    {
      carrier: 'Zurich Insurance',
      productName: 'Z-Driver Comprehensive',
      premium: Math.round(netEstimatedRate * 0.98),
      features: ['Special Perils Waiver', 'Free Additional Driver', 'Smart Claims Assist'],
      rating: '4.7 ★',
      badge: 'Economy Pick',
    },
    {
      carrier: 'Tokio Marine',
      productName: 'Auto Partner Comprehensive',
      premium: Math.round(netEstimatedRate * 1.06),
      features: ['Authorized Workshop Guarantee', 'New for Old Replacement', 'Personal Accident RM 50,000'],
      rating: '4.8 ★',
      badge: 'Executive',
    },
  ];

  // ── IF EXISTING LEAD FOUND -> THREAD TIMELINE UPDATE (ZERO DUPLICATES) ──
  if (existingLeadEntity) {
    try {
      let currentData = {};
      if (existingLeadEntity.data) {
        try {
          currentData = typeof existingLeadEntity.data === 'string' ? JSON.parse(existingLeadEntity.data) : existingLeadEntity.data;
        } catch {
          currentData = {};
        }
      }

      // Ingest and map inbound attachments
      const existingDocs = Array.isArray(currentData.documents) ? [...currentData.documents] : [];
      const newDocsAdded = [];
      const inboundAttachments = Array.isArray(options.attachments) ? options.attachments : [];
      const activeRegion = settings.regionCode || settings.countryCode || 'MY';

      for (const att of inboundAttachments) {
        if (!att?.filename) continue;
        const safety = validateAttachmentSafety(att);
        if (!safety.safe) {
          console.warn(`[Security Quarantine] Blocked unsafe inbound attachment in thread: ${att.filename} (${safety.reason})`);
          continue;
        }

        const safeFilename = safety.sanitizedName || att.filename;
        const alreadyExists = existingDocs.some(
          d => (d.hash && att.hash_sha256 && d.hash === att.hash_sha256) || d.name === safeFilename
        );
        if (alreadyExists) continue;

        const matchedSlot = matchDocumentToRequirementSlot(
          safeFilename,
          activeRegion,
          existingLeadEntity.lineOfBusiness || 'Auto'
        ) || att._inferredSlot || null;

        const docRecord = {
          id: crypto.randomUUID(),
          name: safeFilename,
          size: att.size,
          type: att.mime_type || 'application/pdf',
          dataUrl: att.data_url,
          hash: att.hash_sha256,
          uploadedAt: new Date().toISOString(),
          verified: true,
          source: `Email Attachment (${options.emailMetadata?.subject || 'Inbound'})`,
          slotKey: matchedSlot || null,
          docType: matchedSlot || null,
        };

        existingDocs.push(docRecord);
        newDocsAdded.push(docRecord);
      }

      // Backfill missing fields from this follow-up inquiry
      const mergedIc = existingLeadEntity.icNumber || currentData.icNumber || parsed.icNumber || '';
      const mergedPlate = existingLeadEntity.vehiclePlate || currentData.vehiclePlate || (parsed.vehiclePlate ? parsed.vehiclePlate.toUpperCase() : '');
      const mergedMake = currentData.vehicleMake || parsed.vehicleMake || '';
      const mergedModel = existingLeadEntity.vehicleModel || currentData.vehicleModel || parsed.vehicleModel || '';
      const mergedYear = currentData.vehicleYear || parsed.vehicleYear || '';
      const mergedNcd = existingLeadEntity.ncd || currentData.ncd || parsed.ncd || '';
      const mergedSumInsured = (parseFloat(existingLeadEntity.sumInsured) > 0) ? parseFloat(existingLeadEntity.sumInsured) : (parseFloat(parsed.sumInsured) || parseFloat(currentData.sumInsured) || 0);
      const mergedEngine = currentData.engineNo || parsed.engineNo || '';
      const mergedChassis = currentData.chassisNo || parsed.chassisNo || '';
      const mergedLicense = existingLeadEntity.licenseNumber || currentData.licenseNumber || parsed.licenseNumber || '';
      const mergedBizReg = currentData.businessRegNo || parsed.businessRegNo || '';
      const mergedEmployees = currentData.employeeCount || parsed.employeeCount || 0;
      const mergedAddress = existingLeadEntity.address || currentData.address || parsed.address || '';
      const mergedPostal = existingLeadEntity.postalCode || currentData.postalCode || parsed.postalCode || '';
      const mergedCity = existingLeadEntity.city || currentData.city || parsed.city || '';
      const mergedState = existingLeadEntity.state || currentData.state || parsed.state || '';
      const mergedPhone = existingLeadEntity.phone || finalPhone || '';
      const mergedEmail = existingLeadEntity.email || finalEmail || '';
      const mergedCompany = existingLeadEntity.companyName || currentData.companyName || finalCompany || '';
      const mergedContactPerson = currentData.contactPerson || parsed.contactPerson || '';
      const mergedDesignation = currentData.designation || parsed.designation || '';
      const mergedOccupation = currentData.occupation || parsed.occupation || '';
      const mergedEffective = currentData.effectiveDate || parsed.effectiveDate || '';
      const mergedExpiry = currentData.expiryDate || parsed.expiryDate || '';

      // Backfill Commercial Lines & Multi-Line Subtypes
      const mergedSubtype = existingLeadEntity.policySubtype || currentData.policySubtype || parsed.policySubtype || '';
      const mergedFamily = currentData.commercialFamily || parsed.commercialFamily || '';
      const mergedCommercialDetails = {
        ...(currentData.commercialDetails || {}),
        ...(parsed.commercialDetails || {}),
      };
      const mergedContractWorksValue = currentData.contractWorksValue || parsed.contractWorksValue || 0;
      const mergedContractTitle = currentData.contractTitle || parsed.contractTitle || '';
      const mergedPrincipalName = currentData.principalName || parsed.principalName || '';
      const mergedSiteAddress = currentData.siteAddress || parsed.siteAddress || '';
      const mergedMaintenanceMonths = currentData.maintenancePeriodMonths || parsed.maintenancePeriodMonths || 12;
      const mergedVoyageFrom = currentData.voyageFromPort || parsed.voyageFromPort || '';
      const mergedVoyageTo = currentData.voyageToDestination || parsed.voyageToDestination || '';
      const mergedCargoDesc = currentData.cargoDescription || parsed.cargoDescription || '';
      const mergedConveyanceLimit = currentData.limitPerConveyance || parsed.limitPerConveyance || 0;
      const mergedInstituteClause = currentData.instituteClause || parsed.instituteClause || 'Institute Cargo Clauses (A)';
      const mergedAnnualWageroll = currentData.annualWageroll || parsed.annualWageroll || 0;
      const mergedClericalHeadcount = currentData.clericalHeadcount || parsed.clericalHeadcount || 0;
      const mergedManualHeadcount = currentData.manualHeadcount || parsed.manualHeadcount || 0;
      const mergedDiscipline = currentData.discipline || parsed.discipline || '';
      const mergedFeeTurnover = currentData.annualFeeTurnover || parsed.annualFeeTurnover || 0;
      const mergedRetroDate = currentData.retroactiveDate || parsed.retroactiveDate || '';
      const mergedBuildingValue = currentData.buildingValue || parsed.buildingValue || 0;
      const mergedContentsValue = currentData.contentsValue || parsed.contentsValue || 0;
      const mergedStockValue = currentData.stockValue || parsed.stockValue || 0;
      const mergedSprinklerWarranty = currentData.sprinklerWarranty ?? parsed.sprinklerWarranty ?? false;
      const mergedGrossProfitTurnover = currentData.grossProfitTurnover || parsed.grossProfitTurnover || 0;
      const mergedCashInTransit = currentData.cashInTransitLimit || parsed.cashInTransitLimit || 0;

      // Re-evaluate readiness
      const evaluatedReadiness = evaluateLeadUnderwritingReadiness(
        {
          ...existingLeadEntity,
          name: existingLeadEntity.name,
          phone: mergedPhone,
          email: mergedEmail,
          companyName: mergedCompany,
          lineOfBusiness: existingLeadEntity.lineOfBusiness || 'Auto',
          icNumber: mergedIc,
          vehiclePlate: mergedPlate,
          vehicleModel: mergedModel,
          vehicleMake: mergedMake,
          vehicleYear: mergedYear,
          ncd: mergedNcd,
          sumInsured: mergedSumInsured,
          address: mergedAddress,
          postalCode: mergedPostal,
          city: mergedCity,
          state: mergedState,
          effectiveDate: mergedEffective,
          expiryDate: mergedExpiry,
          data: {
            ...currentData,
            icNumber: mergedIc,
            vehiclePlate: mergedPlate,
            vehicleModel: mergedModel,
            vehicleMake: mergedMake,
            vehicleYear: mergedYear,
            ncd: mergedNcd,
            sumInsured: mergedSumInsured,
            engineNo: mergedEngine,
            chassisNo: mergedChassis,
            documents: existingDocs,
          },
        },
        activeRegion
      );

      const timelineItem = {
        timestamp: new Date().toISOString(),
        source: finalSource,
        subject: options.emailMetadata?.subject || 'Inbound Follow-up Message',
        preview: finalNotes.slice(0, 300),
        raw: rawPayload,
        attachmentsCount: newDocsAdded.length,
        attachments: newDocsAdded.map(d => d.name),
      };

      const updatedData = {
        ...currentData,
        timeline: [...(currentData.timeline || []), timelineItem],
        precomputedQuotes: precomputedPackages,
        lastInteractionAt: new Date().toISOString(),
        slotsFulfilled: evaluatedReadiness?.slotsFulfilled || parsed.slotsFulfilled,
        documents: existingDocs,
        icNumber: mergedIc,
        vehiclePlate: mergedPlate,
        vehicleMake: mergedMake,
        vehicleModel: mergedModel,
        vehicleYear: mergedYear,
        ncd: mergedNcd,
        sumInsured: mergedSumInsured,
        engineNo: mergedEngine,
        chassisNo: mergedChassis,
        licenseNumber: mergedLicense,
        licenseNum: mergedLicense,
        drivingLicenseNo: mergedLicense,
        businessRegNo: mergedBizReg,
        registrationNumber: mergedBizReg,
        employeeCount: mergedEmployees,
        address: mergedAddress,
        postalCode: mergedPostal,
        city: mergedCity,
        state: mergedState,
        contactPerson: mergedContactPerson,
        designation: mergedDesignation,
        occupation: mergedOccupation,
        effectiveDate: mergedEffective,
        expiryDate: mergedExpiry,
        policySubtype: mergedSubtype,
        policyType: mergedSubtype,
        commercialFamily: mergedFamily,
        commercialDetails: mergedCommercialDetails,
        contractWorksValue: mergedContractWorksValue,
        contractTitle: mergedContractTitle,
        principalName: mergedPrincipalName,
        siteAddress: mergedSiteAddress,
        maintenancePeriodMonths: mergedMaintenanceMonths,
        voyageFromPort: mergedVoyageFrom,
        voyageToDestination: mergedVoyageTo,
        cargoDescription: mergedCargoDesc,
        limitPerConveyance: mergedConveyanceLimit,
        instituteClause: mergedInstituteClause,
        annualWageroll: mergedAnnualWageroll,
        clericalHeadcount: mergedClericalHeadcount,
        manualHeadcount: mergedManualHeadcount,
        discipline: mergedDiscipline,
        annualFeeTurnover: mergedFeeTurnover,
        retroactiveDate: mergedRetroDate,
        buildingValue: mergedBuildingValue,
        contentsValue: mergedContentsValue,
        stockValue: mergedStockValue,
        sprinklerWarranty: mergedSprinklerWarranty,
        grossProfitTurnover: mergedGrossProfitTurnover,
        cashInTransitLimit: mergedCashInTransit,
      };

      const notesSuffix = newDocsAdded.length > 0
        ? ` (+ Attached ${newDocsAdded.length} verified doc${newDocsAdded.length > 1 ? 's' : ''}: ${newDocsAdded.map(d => d.name).join(', ')})`
        : '';

      const updatedLead = await dbUpdateLead(existingLeadEntity.id, {
        notes: `${existingLeadEntity.notes || ''}\n\n[Inbound Thread: ${formatDateHuman(new Date())}] ${finalNotes}${notesSuffix}`.trim().slice(0, 4000),
        data: JSON.stringify(updatedData),
        estimatedPremium: finalPremium > 0 ? finalPremium : (mergedSumInsured > 0 ? netEstimatedRate : existingLeadEntity.estimatedPremium),
        riskSummary: finalRisk || existingLeadEntity.riskSummary,
        phone: mergedPhone,
        email: mergedEmail,
        companyName: mergedCompany,
        vehiclePlate: mergedPlate,
        vehicleModel: mergedModel,
        ncd: mergedNcd,
        sumInsured: mergedSumInsured,
        address: mergedAddress,
        postalCode: mergedPostal,
        city: mergedCity,
        state: mergedState,
      });

      // Permanent document sync to linked client in SQLite if client exists
      const clientId = existingLeadEntity.matchedClientId;
      if (clientId && newDocsAdded.length > 0) {
        try {
          const storeClients = useAppStore.getState().clients || [];
          const clientRec = storeClients.find(c => c.id === clientId);
          const currentClientDocs = Array.isArray(clientRec?.documents) ? clientRec.documents : [];
          const clientDocsToAdd = newDocsAdded.map(d => ({
            id: d.id,
            name: d.name,
            type: d.type || 'Document',
            size: typeof d.size === 'number' ? `${(d.size / 1024).toFixed(1)} KB` : (d.size || 'Document'),
            data: d.dataUrl,
            dataUrl: d.dataUrl,
            uploadedAt: d.uploadedAt || new Date().toISOString(),
            source: `Email Inbound (${existingLeadEntity.leadNumber || 'Lead'})`,
            category: 'client',
            slotKey: d.slotKey || null,
          }));
          await dbUpdateClient(clientId, {
            documents: JSON.stringify([...clientDocsToAdd, ...currentClientDocs]),
          });
        } catch (clientSyncErr) {
          console.warn('[LeadAutomation] Client attachment sync notice:', clientSyncErr);
        }
      }

      const store = useAppStore.getState();
      if (typeof store.loadLeads === 'function') await store.loadLeads();
      if (typeof store.loadClients === 'function') await store.loadClients();

      return {
        success: true,
        isThreadUpdate: true,
        lead: updatedLead || existingLeadEntity,
        newDocsCount: newDocsAdded.length,
        message: `Merged message into existing lead thread ${existingLeadEntity.leadNumber || existingLeadEntity.name}`,
      };
    } catch (mergeErr) {
      console.warn('[LeadAutomation] Thread merge notice:', mergeErr);
    }
  }

  // 5. Client Deduplication & Matching (Only link if client already exists)
  const storeClients = useAppStore.getState().clients || [];
  let matchedClient = matchLeadToExistingClient(
    {
      name: effectiveLeadName,
      companyName: finalCompany,
      phone: finalPhone,
      email: finalEmail,
      contactPerson: effectiveContactPerson,
      lineOfBusiness: finalLine,
      icNumber: parsed.icNumber || '',
      businessRegNo: parsed.businessRegNo || '',
    },
    storeClients
  );

  let matchedClientId = matchedClient?.id || null;

  // Inbound leads stay in Leads tab until the broker explicitly clicks "+ Add as Client" in the drawer or converts.
  // We NEVER automatically pollute the clients directory with raw inbound leads.

  // 6. Ingest Any Inbound Attachments on New Lead Creation
  const inboundAttachments = Array.isArray(options.attachments) ? options.attachments : [];
  const activeRegion = settings.regionCode || settings.countryCode || 'MY';
  const initialDocs = [];

  for (const att of inboundAttachments) {
    if (!att?.filename) continue;
    const safety = validateAttachmentSafety(att);
    if (!safety.safe) {
      console.warn(`[Security Quarantine] Blocked unsafe inbound attachment on new lead: ${att.filename} (${safety.reason})`);
      continue;
    }

    const safeFilename = safety.sanitizedName || att.filename;
    const matchedSlot = matchDocumentToRequirementSlot(
      safeFilename,
      activeRegion,
      finalLine || 'Auto'
    ) || att._inferredSlot || null;

    initialDocs.push({
      id: crypto.randomUUID(),
      name: safeFilename,
      size: att.size,
      type: att.mime_type || 'application/pdf',
      dataUrl: att.data_url,
      hash: att.hash_sha256,
      uploadedAt: new Date().toISOString(),
      verified: true,
      source: `Email Attachment (${options.emailMetadata?.subject || 'Inbound'})`,
      slotKey: matchedSlot || null,
      docType: matchedSlot || null,
    });
  }

  // Initial Underwriting Readiness Evaluation
  const initialReadiness = evaluateLeadUnderwritingReadiness(
    {
      name: finalName,
      phone: finalPhone,
      email: finalEmail,
      companyName: finalCompany,
      lineOfBusiness: finalLine,
      policySubtype: parsed.policySubtype || finalLine,
      policyType: parsed.policyType || parsed.policySubtype || finalLine,
      icNumber: parsed.icNumber || '',
      licenseNumber: parsed.licenseNumber || parsed.licenseNum || '',
      vehiclePlate: parsed.vehiclePlate || '',
      vehicleModel: parsed.vehicleModel || '',
      vehicleMake: parsed.vehicleMake || '',
      vehicleYear: parsed.vehicleYear || '',
      ncd: parsed.ncd || '',
      sumInsured: parsed.sumInsured || 0,
      address: parsed.address || '',
      postalCode: parsed.postalCode || '',
      city: parsed.city || '',
      state: parsed.state || '',
      data: {
        policySubtype: parsed.policySubtype || finalLine,
        policyType: parsed.policyType || parsed.policySubtype || finalLine,
        commercialFamily: parsed.commercialFamily || '',
        commercialDetails: parsed.commercialDetails || {},
        contractWorksValue: parsed.contractWorksValue || 0,
        contractTitle: parsed.contractTitle || '',
        principalName: parsed.principalName || '',
        siteAddress: parsed.siteAddress || '',
        maintenancePeriodMonths: parsed.maintenancePeriodMonths || 12,
        voyageFromPort: parsed.voyageFromPort || '',
        voyageToDestination: parsed.voyageToDestination || '',
        cargoDescription: parsed.cargoDescription || '',
        limitPerConveyance: parsed.limitPerConveyance || 0,
        instituteClause: parsed.instituteClause || 'Institute Cargo Clauses (A)',
        annualWageroll: parsed.annualWageroll || 0,
        clericalHeadcount: parsed.clericalHeadcount || 0,
        manualHeadcount: parsed.manualHeadcount || 0,
        discipline: parsed.discipline || '',
        annualFeeTurnover: parsed.annualFeeTurnover || 0,
        retroactiveDate: parsed.retroactiveDate || '',
        buildingValue: parsed.buildingValue || 0,
        contentsValue: parsed.contentsValue || 0,
        stockValue: parsed.stockValue || 0,
        sprinklerWarranty: parsed.sprinklerWarranty ?? false,
        grossProfitTurnover: parsed.grossProfitTurnover || 0,
        cashInTransitLimit: parsed.cashInTransitLimit || 0,
        icNumber: parsed.icNumber || '',
        licenseNumber: parsed.licenseNumber || parsed.licenseNum || '',
        licenseNum: parsed.licenseNumber || parsed.licenseNum || '',
        drivingLicenseNo: parsed.licenseNumber || parsed.licenseNum || '',
        vehiclePlate: parsed.vehiclePlate || '',
        vehicleModel: parsed.vehicleModel || '',
        vehicleMake: parsed.vehicleMake || '',
        vehicleYear: parsed.vehicleYear || '',
        ncd: parsed.ncd || '',
        sumInsured: parsed.sumInsured || 0,
        engineNo: parsed.engineNo || '',
        chassisNo: parsed.chassisNo || '',
        businessRegNo: parsed.businessRegNo || '',
        registrationNumber: parsed.businessRegNo || '',
        employeeCount: parsed.employeeCount || 0,
        documents: initialDocs,
      },
    },
    activeRegion
  );

  // 7. Insert Brand New Lead into SQLite with Structured Underwriting Payload
  const initialLeadData = {
    ...(options.emailMetadata || {}),
    policySubtype: parsed.policySubtype || finalLine,
    policyType: parsed.policyType || parsed.policySubtype || finalLine,
    commercialFamily: parsed.commercialFamily || '',
    commercialDetails: parsed.commercialDetails || {},
    contractWorksValue: parsed.contractWorksValue || 0,
    contractTitle: parsed.contractTitle || '',
    principalName: parsed.principalName || '',
    siteAddress: parsed.siteAddress || '',
    maintenancePeriodMonths: parsed.maintenancePeriodMonths || 12,
    voyageFromPort: parsed.voyageFromPort || '',
    voyageToDestination: parsed.voyageToDestination || '',
    cargoDescription: parsed.cargoDescription || '',
    limitPerConveyance: parsed.limitPerConveyance || 0,
    instituteClause: parsed.instituteClause || 'Institute Cargo Clauses (A)',
    annualWageroll: parsed.annualWageroll || 0,
    clericalHeadcount: parsed.clericalHeadcount || 0,
    manualHeadcount: parsed.manualHeadcount || 0,
    discipline: parsed.discipline || '',
    annualFeeTurnover: parsed.annualFeeTurnover || 0,
    retroactiveDate: parsed.retroactiveDate || '',
    buildingValue: parsed.buildingValue || 0,
    contentsValue: parsed.contentsValue || 0,
    stockValue: parsed.stockValue || 0,
    sprinklerWarranty: parsed.sprinklerWarranty ?? false,
    grossProfitTurnover: parsed.grossProfitTurnover || 0,
    cashInTransitLimit: parsed.cashInTransitLimit || 0,
    icNumber: parsed.icNumber || '',
    idNumber: parsed.icNumber || '',
    licenseNumber: parsed.licenseNumber || parsed.licenseNum || '',
    licenseNum: parsed.licenseNumber || parsed.licenseNum || '',
    drivingLicenseNo: parsed.licenseNumber || parsed.licenseNum || '',
    vehiclePlate: parsed.vehiclePlate || '',
    vehicleMake: parsed.vehicleMake || '',
    vehicleModel: parsed.vehicleModel || '',
    vehicleYear: parsed.vehicleYear || '',
    ncd: parsed.ncd || '',
    sumInsured: parsed.sumInsured || 0,
    engineNo: parsed.engineNo || '',
    chassisNo: parsed.chassisNo || '',
    businessRegNo: parsed.businessRegNo || '',
    registrationNumber: parsed.businessRegNo || '',
    employeeCount: parsed.employeeCount || 0,
    headcount: parsed.headcount || 0,
    address: parsed.address || '',
    postalCode: parsed.postalCode || '',
    city: parsed.city || '',
    state: parsed.state || '',
    contactPerson: effectiveContactPerson,
    companyName: finalCompany,
    businessName: finalCompany,
    designation: parsed.designation || '',
    occupation: parsed.occupation || '',
    slotsFulfilled: initialReadiness?.slotsFulfilled || parsed.slotsFulfilled,
    documents: initialDocs,
    timeline: [
      {
        timestamp: new Date().toISOString(),
        source: finalSource,
        subject: options.emailMetadata?.subject || 'Initial Inquiry',
        preview: finalNotes.slice(0, 300),
        attachmentsCount: initialDocs.length,
        attachments: initialDocs.map(d => d.name),
      },
    ],
  };

  const leadPayload = {
    name: effectiveLeadName,
    phone: finalPhone,
    email: finalEmail,
    companyName: finalCompany,
    contactPerson: effectiveContactPerson,
    lineOfBusiness: finalLine,
    riskSummary: finalRisk || (parsed.contractTitle ? `Project: ${parsed.contractTitle}` : '') || (parsed.cargoDescription ? `Cargo: ${parsed.cargoDescription}` : '') || (parsed.discipline ? `Discipline: ${parsed.discipline}` : '') || [parsed.vehicleYear, parsed.vehicleMake, parsed.vehicleModel, parsed.vehiclePlate ? `Plate: ${parsed.vehiclePlate}` : '', parsed.ncd ? `NCD: ${parsed.ncd}` : ''].filter(Boolean).join(' | ') || (parsed.policySubtype ? `${parsed.policySubtype} Coverage Inquiry` : ''),
    estimatedPremium: finalPremium || netEstimatedRate || 0,
    rawMessage: sanitizeLeadText(typeof rawPayload === 'string' ? rawPayload : JSON.stringify(rawPayload, null, 2)),
    source: finalSource,
    status: 'New',
    priority: finalPriority,
    matchedClientId,
    notes: finalNotes,
    data: JSON.stringify(initialLeadData),
  };

  const createdLead = await dbInsertLead(leadPayload);

  // 7. Update Zustand Store & Dispatch Notifications
  try {
    const store = useAppStore.getState();
    if (typeof store.loadLeads === 'function') {
      await store.loadLeads();
    }
    if (typeof store.loadLeadsPaged === 'function') {
      void store.loadLeadsPaged();
    }
    if (typeof store.loadClients === 'function') {
      await store.loadClients();
    }

    if (settings.autoNotifyBroker !== false && !options.silent) {
      store.showNotification(
        `New Inbound Lead from ${finalSource}: ${effectiveLeadName} (${finalLine})`,
        'success'
      );

      // Trigger OS-level desktop push notification & audio chime
      void triggerDesktopNotification({
        title: `New Lead: ${effectiveLeadName} (${finalLine})`,
        body: `Inbound from ${finalSource}${finalRisk ? ` · ${finalRisk}` : ''}${finalPremium ? ` · Est. ${settings.currencySymbol || "$"}${Number(finalPremium).toLocaleString()}` : ''}`,
        tag: `lead-${createdLead?.id || Date.now()}`,
        onClick: () => {
          store.setActivePage?.("Leads");
        },
      });
    }

    // Dispatch global DOM event for active UI components
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('pelsure:lead_ingested', {
          detail: { lead: createdLead, matchedClient },
        })
      );
    }
  } catch (err) {
    console.warn('[LeadAutomation] Store notification sync notice:', err);
  }

  return {
    success: true,
    lead: createdLead,
    matchedClient,
    extracted: {
      name: finalName,
      phone: finalPhone,
      email: finalEmail,
      lineOfBusiness: finalLine,
      riskSummary: finalRisk,
      estimatedPremium: finalPremium,
    },
  };
}

// ─── Blocked Domains Management API ──────────────────────────────────────────
export async function addBlockedDomain(domain) {
  if (!domain || typeof domain !== 'string') return [];
  const clean = domain.toLowerCase().trim().replace(/^@/, '');
  if (!clean || clean.length < 3) return [];
  const settings = await getAutomationSettings();
  const current = Array.isArray(settings.blockedDomains) ? [...settings.blockedDomains] : [...DEFAULT_BLOCKED_DOMAINS];
  if (!current.includes(clean)) {
    current.push(clean);
    await saveAutomationSettings({ blockedDomains: current });
  }
  return current;
}

export async function removeBlockedDomain(domain) {
  if (!domain) return [];
  const clean = domain.toLowerCase().trim().replace(/^@/, '');
  const settings = await getAutomationSettings();
  const current = Array.isArray(settings.blockedDomains) ? [...settings.blockedDomains] : [...DEFAULT_BLOCKED_DOMAINS];
  const updated = current.filter((d) => d !== clean);
  await saveAutomationSettings({ blockedDomains: updated });
  return updated;
}

export async function resetBlockedDomains() {
  await saveAutomationSettings({ blockedDomains: [...DEFAULT_BLOCKED_DOMAINS] });
  return [...DEFAULT_BLOCKED_DOMAINS];
}

