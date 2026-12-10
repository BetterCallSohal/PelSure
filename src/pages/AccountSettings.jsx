// src/pages/AccountSettings.jsx — PelSure
import { useEffect, useMemo, useState } from "react";
import {
  User,
  EnvelopeSimple,
  Phone,
  Buildings,
  IdentificationBadge,
  MapPin,
  CaretDown,
  ShieldWarning,
  Trash,
  CheckCircle,
  UploadSimple,
  Lock,
  SignOut,
  ShieldCheck,
  Key,
  Cpu,
  Copy,
  DownloadSimple,
  X,
  ArrowRight,
  Database,
  Eye,
  EyeSlash,
  WarningCircle,
  ArrowsClockwise,
} from "@phosphor-icons/react";
import { useSettings } from "../SettingsContext";
import useAuthStore from "../store/useAuthStore";
import useAppStore from "../store/useAppStore";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "../components/ui/select";
import { showToast } from "../utils/showToast.js";

const FIELD_CLS =
  "w-full h-10 rounded-lg border border-border bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground outline-none transition-colors hover:border-primary/50 focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary/20";

function FieldLabel({ children }) {
  return (
    <label className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
      {children}
    </label>
  );
}

function InputField({ icon: Icon, value, onChange, placeholder, type = "text" }) {
  const [showPwd, setShowPwd] = useState(false);
  const isPassword = type === "password";
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
        <Icon size={14} />
      </span>
      <input
        type={isPassword ? (showPwd ? "text" : "password") : type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`${FIELD_CLS} ${isPassword ? "pr-10" : ""}`}
      />
      {isPassword && (
        <button
          type="button"
          onClick={() => setShowPwd((v) => !v)}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer rounded-lg hover:bg-muted flex items-center justify-center"
          title={showPwd ? "Hide password" : "Show password"}
        >
          {showPwd ? <EyeSlash size={15} /> : <Eye size={15} />}
        </button>
      )}
    </div>
  );
}

function SelectField({ icon: Icon, value, onChange, options = [], placeholder = "Select...", disabled = false }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground z-10">
        <Icon size={14} />
      </span>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger className={`pl-9 ${FIELD_CLS} ${disabled ? "opacity-70 cursor-not-allowed" : "cursor-pointer"}`}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((opt) => (
            <SelectItem key={opt} value={opt}>
              {opt}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export default function AccountSettings() {
  const { settings, setSettings } = useSettings();
  const persistedProfile = settings?.profile || {};

  const regionLabel =
    settings?.countryCode === "US"
      ? "State"
      : settings?.countryCode === "UAE"
      ? "Emirate"
      : "State / Province";

  const regionOptions = useMemo(() => settings?.states ?? [], [settings?.states]);
  const idTypeOptions = useMemo(() => settings?.idTypes ? [...new Set([...(settings.idTypes.personal || []), ...(settings.idTypes.commercial || [])])] : [], [settings?.idTypes]);
  const businessTypeOptions = useMemo(() => settings?.entityTypes ?? [], [settings?.entityTypes]);

  const phoneHint = settings?.phoneCode ? (settings.phoneCode.startsWith('+') ? `${settings.phoneCode} ` : `+${settings.phoneCode} `) : "";
  const licenseLabel = `${settings?.regulator || "Regulator"} License No`;

  const [profile, setProfile] = useState({
    name: persistedProfile.name || settings?.brokerName || "",
    email: persistedProfile.email || settings?.email || "",
    phone: persistedProfile.phone || settings?.phone || "",
    role: persistedProfile.role || "Admin",
    agency: persistedProfile.agency || settings?.agencyName || "",
    licenseNo: persistedProfile.licenseNo || "",
    country: persistedProfile.country || settings?.country || "",
    city: persistedProfile.city || "",
    state: persistedProfile.state || "",
    idType: persistedProfile.idType || "",
    businessType: persistedProfile.businessType || "",
  });

  const [avatarPreview, setAvatarPreview] = useState(persistedProfile.avatar || settings?.avatar || null);
  const [saved, setSaved] = useState(false);

  const { logout, changePassword, user, isOwnerSetup, createOwner, initAuth, verifyAuditIntegrity, autoLockMinutes, setAutoLockMinutes, privacyMode, togglePrivacyMode } = useAuthStore();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [updateRecoveryKey, setUpdateRecoveryKey] = useState("");
  const [passwordMsg, setPasswordMsg] = useState({ text: "", type: "", copied: false });

  const [vaultStatus, setVaultStatus] = useState(null);
  const [verifyingVault, setVerifyingVault] = useState(false);
  const [vaultVerificationResult, setVaultVerificationResult] = useState(null);
  const [rescueKeyData, setRescueKeyData] = useState(null);
  const [copiedRescueKey, setCopiedRescueKey] = useState(false);
  const [showRescueKeyAuthModal, setShowRescueKeyAuthModal] = useState(false);
  const [rescueKeyPassword, setRescueKeyPassword] = useState("");
  const [showRescueKeyPassword, setShowRescueKeyPassword] = useState(false);
  const [rescueKeyAuthError, setRescueKeyAuthError] = useState("");
  const [isExportingRescueKey, setIsExportingRescueKey] = useState(false);
  const [showResetAuthModal, setShowResetAuthModal] = useState(false);
  const [resetPassword, setResetPassword] = useState("");
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resetAuthError, setResetAuthError] = useState("");
  const [isResetting, setIsResetting] = useState(false);

  const [checkingAuditIntegrity, setCheckingAuditIntegrity] = useState(false);
  const [auditIntegrityResult, setAuditIntegrityResult] = useState(null);

  const handleVerifyAuditIntegrity = async () => {
    setCheckingAuditIntegrity(true);
    const res = await verifyAuditIntegrity();
    setCheckingAuditIntegrity(false);
    if (res.success) {
      setAuditIntegrityResult(res.result);
    } else {
      setAuditIntegrityResult({
        valid: false,
        message: res.error || "Failed to verify audit logs",
        total_records: 0,
        verified_records: 0,
      });
    }
  };

  useEffect(() => {
    async function loadVault() {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        const status = await invoke("check_hardware_vault_status");
        setVaultStatus(status);
      } catch (err) {
        console.warn("[AccountSettings] Vault status check:", err);
      }
    }
    loadVault();
  }, []);

  const handleVerifyOrSealVault = async () => {
    setVerifyingVault(true);
    setVaultVerificationResult(null);
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const status = await invoke("seal_or_verify_hardware_vault");
      setVaultStatus(status);
      setVaultVerificationResult({
        type: "success",
        text: status?.verification_message || "Hardware seal 100% intact & verified with host CPU.",
      });
      setTimeout(() => {
        setVaultVerificationResult((prev) => (prev?.type === "success" ? null : prev));
      }, 5000);
    } catch (err) {
      console.error("[AccountSettings] Vault verify failed:", err);
      setVaultVerificationResult({
        type: "error",
        text: err?.message || String(err) || "Hardware verification failed.",
      });
    } finally {
      setVerifyingVault(false);
    }
  };

  const handleOpenRescueKeyModal = () => {
    setRescueKeyPassword("");
    setRescueKeyAuthError("");
    setShowRescueKeyPassword(false);
    setShowRescueKeyAuthModal(true);
  };

  const handleConfirmExportRescueKey = async (e) => {
    e?.preventDefault();
    if (!rescueKeyPassword.trim()) {
      setRescueKeyAuthError("Master Password is required to reveal the Emergency Rescue Key.");
      return;
    }
    setIsExportingRescueKey(true);
    setRescueKeyAuthError("");
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const result = await invoke("export_emergency_rescue_key", { password: rescueKeyPassword.trim() });
      setRescueKeyData(result);
      setShowRescueKeyAuthModal(false);
      setRescueKeyPassword("");
    } catch (err) {
      console.error("[AccountSettings] Rescue key authorization failed:", err);
      setRescueKeyAuthError(err?.message || String(err) || "Incorrect Master Password. Access denied.");
    } finally {
      setIsExportingRescueKey(false);
    }
  };

  async function handlePasswordChange() {
    if (!newPassword) return;
    
    if (!isOwnerSetup) {
      const res = await createOwner(newPassword);
      if (res.success) {
        setPasswordMsg({ text: `Created! Recovery Key: ${res.recoveryKey}`, type: "success" });
        setNewPassword("");
        initAuth(); // Refresh auth state
      } else {
        setPasswordMsg({ text: res.error || "Failed to create password", type: "error" });
      }
      return;
    }

    if (!currentPassword) {
      setPasswordMsg({ text: "Please enter your current master password.", type: "error" });
      return;
    }

    if (!updateRecoveryKey.trim()) {
      setPasswordMsg({ text: "Please enter your Emergency Recovery Key to authorize this change.", type: "error" });
      return;
    }

    if (newPassword.length < 4) {
      setPasswordMsg({ text: "New master password must be at least 4 characters long.", type: "error" });
      return;
    }

    if (currentPassword.trim() === newPassword.trim()) {
      setPasswordMsg({ text: "New password cannot be the same as your current password.", type: "error" });
      return;
    }

    const cleanRecovery = updateRecoveryKey.trim().toLowerCase().replace(/[- :]/g, "");
    const cleanNewPwd = newPassword.trim().toLowerCase().replace(/[- :]/g, "");
    if (cleanRecovery === cleanNewPwd || updateRecoveryKey.trim() === newPassword.trim()) {
      setPasswordMsg({ text: "New password cannot be your recovery key. Please choose a different password.", type: "error" });
      return;
    }

    const res = await changePassword(currentPassword, newPassword, updateRecoveryKey.trim());
    if (res.success) {
      setPasswordMsg({ text: `Updated! Recovery Key: ${res.newRecoveryKey}`, type: "success" });
      setCurrentPassword("");
      setNewPassword("");
      setUpdateRecoveryKey("");
    } else {
      setPasswordMsg({ text: res.error || "Failed to update password", type: "error" });
    }
  }

  useEffect(() => {
    setProfile((prev) => ({
      ...prev,
      ...persistedProfile,
      name: settings?.brokerName || persistedProfile.name || prev.name,
      email: settings?.email || persistedProfile.email || prev.email,
      phone: settings?.phone || persistedProfile.phone || prev.phone,
      agency: settings?.agencyName || persistedProfile.agency || prev.agency,
    }));
    if (persistedProfile.avatar || settings?.avatar) {
      setAvatarPreview(persistedProfile.avatar || settings.avatar);
    }
  }, [persistedProfile, settings?.brokerName, settings?.agencyName, settings?.email, settings?.phone, settings?.avatar]);

  useEffect(() => {
    setProfile((prev) => ({
      ...prev,
      country: settings?.country || prev.country || "",
      state: regionOptions.includes(prev.state) ? prev.state : "",
      idType: idTypeOptions.includes(prev.idType) ? prev.idType : idTypeOptions[0] || "",
      businessType: businessTypeOptions.includes(prev.businessType)
        ? prev.businessType
        : businessTypeOptions[0] || "",
        licenseNo:
          (!prev.licenseNo || /^[A-Z]+-$/.test(prev.licenseNo))
            ? (settings?.regulator ? `${settings.regulator}-` : "")
            : prev.licenseNo,
    }));
  }, [settings?.country, settings?.regulator, settings?.countryCode, regionOptions, idTypeOptions, businessTypeOptions]);

  function handleAvatarChange(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => setAvatarPreview(ev.target.result);
    reader.readAsDataURL(file);
  }

  function removeAvatar() {
    setAvatarPreview(null);
  }

  function handleSave() {
    const profilePayload = { ...profile, avatar: avatarPreview || "" };
    setSettings({
      brokerName: profile.name || "",
      agencyName: profile.agency || "",
      email: profile.email || "",
      phone: profile.phone || "",
      avatar: avatarPreview || "",
      profile: profilePayload,
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }

  function handleOpenResetModal() {
    setResetPassword("");
    setResetAuthError("");
    setShowResetPassword(false);
    setShowResetAuthModal(true);
  }

  async function handleConfirmResetProfile(e) {
    e?.preventDefault();
    if (!resetPassword.trim()) {
      setResetAuthError("Master Password is required to clear profile data.");
      return;
    }
    setIsResetting(true);
    setResetAuthError("");
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("login", { email: "admin@pelsure.local", password: resetPassword.trim() });

      setAvatarPreview(null);
      setSettings({
        brokerName: "",
        agencyName: "",
        email: "",
        phone: "",
        avatar: "",
        profile: {
          name: "",
          email: "",
          phone: phoneHint,
          role: "",
          agency: "",
          licenseNo: "",
          country: settings?.country || "",
          city: "",
          state: "",
          idType: idTypeOptions[0] || "",
          businessType: businessTypeOptions[0] || "",
          avatar: "",
        },
      });
      setProfile({
        name: "",
        email: "",
        phone: phoneHint,
        role: "",
        agency: "",
        licenseNo: "",
        country: settings?.country || "",
        city: "",
        state: "",
        idType: idTypeOptions[0] || "",
        businessType: businessTypeOptions[0] || "",
      });
      setShowResetAuthModal(false);
      setResetPassword("");
      showToast("Profile data cleared successfully.", "success");
    } catch (err) {
      console.error("[AccountSettings] Reset authorization failed:", err);
      setResetAuthError(err?.message || String(err) || "Incorrect Master Password. Access denied.");
    } finally {
      setIsResetting(false);
    }
  }

  const initials =
    profile.name
      .split(" ")
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "LS";

  const previewRegion = useMemo(() => {
    if (!regionOptions.length) return "No regions configured";
    return regionOptions.slice(0, 3).join(", ") + (regionOptions.length > 3 ? "..." : "");
  }, [regionOptions]);

  return (
    <div className="h-full flex flex-col bg-background overflow-hidden">
      <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5">

        {/* Header */}
        <div className="flex items-center justify-between gap-4 mb-5">
          <div>
            <h1 className="text-xl font-semibold text-foreground tracking-tight">
              Account Settings
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Manage your broker profile, identity credentials, and hardware-bound security vault
            </p>
          </div>

          {/* Summary pill */}
          <div className="hidden sm:flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs text-muted-foreground shrink-0 shadow-xs">
            <User size={13} className="text-primary" />
            <span className="font-medium text-foreground">{profile.role || "Admin"}</span>
            <span className="text-border">·</span>
            <span className="truncate max-w-[180px]">{profile.agency || "Your Agency"}</span>
          </div>
        </div>

        {/* Balanced 12-Column Enterprise Bento Grid (7 cols Left / 5 cols Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start w-full">

          {/* ── LEFT COLUMN (7/12): Profile Identity + Governance Controls ── */}
          <div className="lg:col-span-7 flex flex-col gap-5">

            {/* Card 1: Profile Photo & Identity */}
            <div className="rounded-xl border border-border bg-card shadow-xs overflow-hidden">
              <div className="border-b border-border px-5 py-3.5 flex items-center justify-between gap-2 bg-muted/15">
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-foreground">
                  <IdentificationBadge size={15} className="text-primary" />
                  <span>Profile Photo &amp; Identity</span>
                </div>
                <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <span>Active region:</span>
                  <span className="font-semibold text-foreground">{settings?.country || "Unknown"}</span>
                  <span className="text-border">·</span>
                  <span>Code:</span>
                  <span className="font-mono font-semibold text-primary">
                    {settings?.phoneCode?.startsWith("+") ? settings.phoneCode : `+${settings?.phoneCode || "--"}`}
                  </span>
                </div>
              </div>

              <div className="p-5 flex flex-col gap-4">
                {/* Compact Avatar & Region Banner Row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-border/80 bg-background/60 p-3.5">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-primary bg-primary/15 shadow-xs">
                      {avatarPreview ? (
                        <img
                          src={avatarPreview}
                          alt="avatar"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="text-lg font-bold text-primary">
                          {initials}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-foreground truncate">
                        {profile.name || "Your Name"}
                      </div>
                      <div className="text-xs text-muted-foreground truncate mt-0.5">
                        {profile.role || "Admin"} · {profile.agency || "Your Agency"}
                      </div>
                      <div className="text-[11px] text-muted-foreground/80 truncate mt-0.5">
                        {regionLabel}: <span className="text-foreground font-medium">{previewRegion}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <label
                      id="btn-upload-photo"
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-primary/35 bg-primary/10 hover:bg-primary/20 px-3.5 py-2 text-xs font-semibold text-primary transition-colors whitespace-nowrap"
                    >
                      <UploadSimple size={14} weight="bold" />
                      <span>Upload Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleAvatarChange}
                        style={{ display: "none" }}
                      />
                    </label>

                    {avatarPreview && (
                      <button
                        type="button"
                        onClick={removeAvatar}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-destructive/40 bg-destructive/10 hover:bg-destructive/20 px-3 py-2 text-xs font-semibold text-destructive transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Trash size={13} />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Fields grid (2 columns + 3-col location row) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div id="field-account-name" className="flex flex-col gap-1.5">
                    <FieldLabel>Full Name</FieldLabel>
                    <InputField
                      icon={User}
                      value={profile.name}
                      onChange={(v) => setProfile((p) => ({ ...p, name: v }))}
                      placeholder="Your full name"
                    />
                  </div>

                  <div id="field-account-email" className="flex flex-col gap-1.5">
                    <FieldLabel>Email Address</FieldLabel>
                    <InputField
                      icon={EnvelopeSimple}
                      type="email"
                      value={profile.email}
                      onChange={(v) => setProfile((p) => ({ ...p, email: v }))}
                      placeholder="email@domain.com"
                    />
                  </div>

                  <div id="field-account-phone" className="flex flex-col gap-1.5">
                    <FieldLabel>Phone Number</FieldLabel>
                    <InputField
                      icon={Phone}
                      value={profile.phone}
                      onChange={(v) => setProfile((p) => ({ ...p, phone: v }))}
                      placeholder={`${phoneHint}XXXXXXXXXX`}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <FieldLabel>Role</FieldLabel>
                    <InputField
                      icon={IdentificationBadge}
                      value={profile.role}
                      onChange={(v) => setProfile((p) => ({ ...p, role: v }))}
                      placeholder="Admin / Agent"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <FieldLabel>Agency / Firm</FieldLabel>
                    <InputField
                      icon={Buildings}
                      value={profile.agency}
                      onChange={(v) => setProfile((p) => ({ ...p, agency: v }))}
                      placeholder="Agency name"
                    />
                  </div>

                  <div id="field-account-license" className="flex flex-col gap-1.5">
                    <FieldLabel>{licenseLabel}</FieldLabel>
                    <InputField
                      icon={IdentificationBadge}
                      value={profile.licenseNo}
                      onChange={(v) => setProfile((p) => ({ ...p, licenseNo: v }))}
                      placeholder="License number"
                    />
                  </div>

                  <div id="field-account-idtype" className="flex flex-col gap-1.5">
                    <FieldLabel>ID Type</FieldLabel>
                    <SelectField
                      icon={IdentificationBadge}
                      value={profile.idType}
                      onChange={(v) => setProfile((p) => ({ ...p, idType: v }))}
                      options={idTypeOptions}
                      placeholder="Select ID type"
                    />
                  </div>

                  <div id="field-account-businesstype" className="flex flex-col gap-1.5">
                    <FieldLabel>Business Type</FieldLabel>
                    <SelectField
                      icon={Buildings}
                      value={profile.businessType}
                      onChange={(v) => setProfile((p) => ({ ...p, businessType: v }))}
                      options={businessTypeOptions}
                      placeholder="Select business type"
                    />
                  </div>
                </div>

                {/* Location Row: Country + City + State/Province in 3 clean columns */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div className="flex flex-col gap-1.5">
                    <FieldLabel>Country</FieldLabel>
                    <InputField
                      icon={MapPin}
                      value={profile.country}
                      onChange={() => {}}
                      placeholder="Country"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <FieldLabel>City</FieldLabel>
                    <InputField
                      icon={MapPin}
                      value={profile.city}
                      onChange={(v) => setProfile((p) => ({ ...p, city: v }))}
                      placeholder="City"
                    />
                  </div>

                  <div id="field-account-state" className="flex flex-col gap-1.5">
                    <FieldLabel>{regionLabel}</FieldLabel>
                    <SelectField
                      icon={MapPin}
                      value={profile.state}
                      onChange={(v) => setProfile((p) => ({ ...p, state: v }))}
                      options={regionOptions}
                      placeholder={`Select ${regionLabel}`}
                    />
                  </div>
                </div>

                {/* Save Footer Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border/70">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleSave}
                      className="inline-flex items-center gap-2 rounded-lg border-none bg-primary hover:bg-primary/90 px-5 py-2.5 text-xs font-semibold text-primary-foreground transition-colors cursor-pointer whitespace-nowrap shadow-xs"
                    >
                      <CheckCircle size={14} weight="fill" />
                      <span>Save Changes</span>
                    </button>

                    {saved && (
                      <span
                        className="inline-flex items-center gap-1 text-xs font-medium animate-in fade-in duration-150"
                        style={{ color: "#22c55e" }}
                      >
                        <CheckCircle size={14} weight="bold" />
                        Profile saved
                      </span>
                    )}
                  </div>

                  <span className="text-[11px] text-muted-foreground">
                    Stored locally in encrypted SQLite on this device.
                  </span>
                </div>
              </div>
            </div>

            {/* Card 2 (Left Bottom): Side-by-Side Profile Reset & Data Governance */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {/* Clear Profile Data */}
              <div className="rounded-xl border border-border bg-card shadow-xs overflow-hidden flex flex-col justify-between">
                <div className="border-b border-border px-5 py-3 bg-muted/15">
                  <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-foreground">
                    <Trash size={14} className="text-destructive" />
                    <span>Clear Profile Data</span>
                  </div>
                </div>
                <div className="p-4 flex flex-col justify-between gap-3.5 flex-1">
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Clears saved broker identity fields and avatar on this device without affecting your clients, policies, or accounting records.
                  </p>
                  <button
                    type="button"
                    onClick={handleOpenResetModal}
                    className="inline-flex cursor-pointer items-center gap-1.5 self-start rounded-lg border border-destructive/35 bg-destructive/10 text-destructive px-3.5 py-2 text-xs font-semibold hover:bg-destructive/20 transition-colors whitespace-nowrap"
                  >
                    <Trash size={13} />
                    <span>Reset Profile Data</span>
                  </button>
                </div>
              </div>

              {/* Workspace Factory Reset */}
              <div className="rounded-xl border border-border bg-card shadow-xs overflow-hidden flex flex-col justify-between">
                <div className="border-b border-border px-5 py-3 bg-muted/15">
                  <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-foreground">
                    <Database size={14} className="text-primary" />
                    <span>Workspace Factory Reset</span>
                  </div>
                </div>
                <div className="p-4 flex flex-col justify-between gap-3.5 flex-1">
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Full database wipes, encrypted backup restoration, and master data purges are centrally governed under <strong className="text-foreground">Data &amp; Backups</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof window !== "undefined") {
                        window.__pelsure_target_tab = "data";
                        window.dispatchEvent(new CustomEvent("pelsure-navigate-tab", { detail: { tabId: "data" } }));
                      }
                      useAppStore.getState().setActivePage("Settings");
                    }}
                    className="inline-flex items-center gap-1.5 self-start px-3.5 py-2 rounded-lg text-xs font-semibold border border-border bg-secondary hover:bg-secondary/80 text-foreground transition-all cursor-pointer shadow-xs whitespace-nowrap"
                  >
                    <Database size={13} className="text-primary" />
                    <span>Manage in Data &amp; Backups</span>
                    <ArrowRight size={12} className="text-muted-foreground" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* ── RIGHT COLUMN (5/12): Security, Hardware Keyring & Audit Ledger ── */}
          <div className="lg:col-span-5 flex flex-col gap-5">

            {/* Card 1: Security & Authentication */}
            <div className="rounded-xl border border-border bg-card shadow-xs overflow-hidden">
              <div className="border-b border-border px-5 py-3.5 flex items-center justify-between gap-2 bg-muted/15">
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-foreground">
                  <Lock size={14} className="text-primary" />
                  <span>Security &amp; Authentication</span>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 border border-primary/20 px-2 py-0.5 text-[10px] font-semibold text-primary whitespace-nowrap">
                  Local Vault Auth
                </span>
              </div>

              <div className="p-5 flex flex-col gap-4">
                <div id="field-account-password" className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {isOwnerSetup && (
                    <div className="flex flex-col gap-1.5">
                      <FieldLabel>Current Password</FieldLabel>
                      <InputField
                        icon={Lock}
                        type="password"
                        value={currentPassword}
                        onChange={setCurrentPassword}
                        placeholder="Current master password"
                      />
                    </div>
                  )}
                  <div className={`flex flex-col gap-1.5 ${!isOwnerSetup ? "sm:col-span-2" : ""}`}>
                    <FieldLabel>{isOwnerSetup ? "New Master Password" : "Create Master Password"}</FieldLabel>
                    <InputField
                      icon={Lock}
                      type="password"
                      value={newPassword}
                      onChange={setNewPassword}
                      placeholder={isOwnerSetup ? "New master password" : "Enter a secure master password"}
                    />
                  </div>
                  {isOwnerSetup && (
                    <div className="flex flex-col gap-1.5 sm:col-span-2">
                      <FieldLabel>Emergency Recovery Key</FieldLabel>
                      <InputField
                        icon={Key}
                        type="password"
                        value={updateRecoveryKey}
                        onChange={setUpdateRecoveryKey}
                        placeholder="Enter your 32-character recovery key"
                      />
                    </div>
                  )}
                </div>

                {isOwnerSetup && currentPassword && newPassword && currentPassword.trim() === newPassword.trim() && (
                  <p className="text-xs font-medium text-destructive">
                    New password cannot be the same as your current password.
                  </p>
                )}

                {isOwnerSetup && updateRecoveryKey && newPassword && (updateRecoveryKey.trim().toLowerCase().replace(/[- :]/g, '') === newPassword.trim().toLowerCase().replace(/[- :]/g, '') || updateRecoveryKey.trim() === newPassword.trim()) && (
                  <p className="text-xs font-medium text-destructive">
                    New password cannot be your recovery key.
                  </p>
                )}

                {passwordMsg.text && (
                  <div className={`text-xs font-medium ${passwordMsg.type === "success" ? "text-green-500" : "text-destructive"}`}>
                    {passwordMsg.type === "success" && passwordMsg.text.includes("Recovery Key:") ? (
                      <div className="space-y-2.5 bg-yellow-500/10 border border-yellow-500/20 p-3.5 rounded-lg text-yellow-600/90">
                        <h4 className="font-semibold text-yellow-600">Save Your New Recovery Key</h4>
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          <strong>Master password and recovery credentials updated.</strong> Save your new recovery key in a safe offline location. Your previous recovery key has been invalidated.
                        </p>
                        <div className="flex items-center gap-2">
                          <div className="font-mono bg-background p-2.5 border rounded select-all break-all text-xs text-foreground text-center flex-1">
                            {passwordMsg.text.split("Recovery Key: ")[1]}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              try {
                                navigator.clipboard?.writeText(passwordMsg.text.split("Recovery Key: ")[1]).catch(() => {});
                              } catch {}
                              setPasswordMsg(prev => ({ ...prev, copied: true }));
                              setTimeout(() => setPasswordMsg(prev => ({ ...prev, copied: false })), 2000);
                            }}
                            className="px-3 py-2 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:bg-primary/90 transition-colors whitespace-nowrap cursor-pointer shrink-0"
                          >
                            {passwordMsg.copied ? "Copied!" : "Copy"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <span>{passwordMsg.text}</span>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-border/70">
                  <button
                    type="button"
                    onClick={handlePasswordChange}
                    disabled={(!isOwnerSetup && !newPassword) || (isOwnerSetup && (!currentPassword || !updateRecoveryKey || !newPassword || currentPassword.trim() === newPassword.trim()))}
                    className="inline-flex items-center gap-1.5 rounded-lg border-none bg-primary hover:bg-primary/90 px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Key size={13} weight="bold" />
                    <span>{isOwnerSetup ? "Update Password" : "Create Password"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={logout}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background hover:bg-muted px-3.5 py-2 text-xs font-semibold text-foreground transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <SignOut size={13} />
                    <span>Sign Out / Lock App</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Card 2: Hardware-Bound Cryptographic Vault & At-Rest Keyring */}
            <div className="rounded-xl border border-border bg-card shadow-xs overflow-hidden">
              <div className="border-b border-border px-5 py-3.5 flex items-center justify-between gap-2 bg-muted/15">
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-foreground min-w-0">
                  <Cpu size={15} className="text-primary shrink-0" />
                  <span className="truncate">Hardware-Bound Keyring &amp; Vault</span>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-400 shrink-0 whitespace-nowrap">
                  <ShieldCheck size={12} weight="fill" /> Active &amp; Locked
                </span>
              </div>

              <div className="p-5 flex flex-col gap-3.5">
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Your local database is sealed with an <strong>AES-256-GCM</strong> cryptographic envelope bound to this PC's hardware profile and Windows DPAPI security layer.
                </p>

                <div className="rounded-lg border border-border/70 bg-muted/15 p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Encryption Cipher:</span>
                    <span className="font-mono font-semibold text-foreground text-[11px]">AES-256-GCM (Poly1305)</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Key Derivation (KDF):</span>
                    <span className="font-mono text-foreground text-[11px]">Argon2id (64MB, 3 iter)</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Hardware Enclave:</span>
                    <span className="font-mono text-primary font-bold text-[11px]" title="Hardware ID is masked to prevent license & vault cloning">
                      HW-•••••••••••• (Kernel Sealed)
                    </span>
                  </div>
                </div>

                {vaultVerificationResult && (
                  <div
                    className={`rounded-lg border px-3 py-2 text-xs flex items-center justify-between animate-in fade-in duration-150 ${
                      vaultVerificationResult.type === "success"
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                        : "border-red-500/30 bg-red-500/10 text-red-400"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <ShieldCheck size={15} weight="bold" />
                      <span className="font-medium">{vaultVerificationResult.text}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setVaultVerificationResult(null)}
                      className="text-muted-foreground hover:text-foreground cursor-pointer border-none bg-transparent"
                    >
                      <X size={13} />
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                  <button
                    id="btn-verify-hardware-seal"
                    type="button"
                    onClick={handleVerifyOrSealVault}
                    disabled={verifyingVault}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background hover:bg-muted px-3.5 py-2 text-xs font-semibold text-foreground transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <ShieldCheck size={14} className="text-emerald-400" />
                    <span>{verifyingVault ? "Verifying..." : "Verify Hardware Seal"}</span>
                  </button>

                  <button
                    id="btn-emergency-key"
                    type="button"
                    onClick={handleOpenRescueKeyModal}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/10 hover:bg-primary/20 px-3.5 py-2 text-xs font-semibold text-primary transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Key size={14} />
                    <span>Emergency Rescue Key</span>
                  </button>
                </div>

                {rescueKeyData && (
                  <div className="mt-1 rounded-xl border border-primary/30 bg-primary/5 p-3.5 space-y-2.5 animate-in fade-in duration-200">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                        <Key size={14} className="text-primary" /> Emergency Device Migration Key
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            try {
                              navigator.clipboard?.writeText(rescueKeyData.rescue_key).catch(() => {});
                            } catch {}
                            setCopiedRescueKey(true);
                            setTimeout(() => setCopiedRescueKey(false), 2000);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline bg-transparent border-none cursor-pointer"
                        >
                          <Copy size={12} /> {copiedRescueKey ? "Copied!" : "Copy Key"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setRescueKeyData(null)}
                          className="text-muted-foreground hover:text-foreground cursor-pointer border-none bg-transparent p-1 rounded-sm hover:bg-muted/40"
                          title="Dismiss"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    </div>
                    <div className="font-mono bg-background p-2.5 rounded-lg border border-border/80 text-xs text-foreground font-bold tracking-wider text-center select-all break-all shadow-inner">
                      {rescueKeyData.rescue_key}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Card 3: Tamper-Evident Cryptographic Audit Ledger */}
            <div className="rounded-xl border border-border bg-card shadow-xs overflow-hidden">
              <div className="border-b border-border px-5 py-3.5 flex items-center justify-between gap-2 bg-muted/15">
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-foreground min-w-0">
                  <ShieldCheck size={15} className="text-emerald-400 shrink-0" />
                  <span className="truncate">Tamper-Evident Audit Ledger</span>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 border border-primary/20 px-2.5 py-0.5 text-[10px] font-semibold text-primary font-mono shrink-0 whitespace-nowrap">
                  SHA-256 Chained
                </span>
              </div>

              <div className="p-5 flex flex-col gap-3.5">
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Every user action, password change, and database modification is linked via an append-only SHA-256 cryptographic hash chain.
                </p>

                <button
                  type="button"
                  onClick={handleVerifyAuditIntegrity}
                  disabled={checkingAuditIntegrity}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-primary/40 bg-primary/10 hover:bg-primary/20 px-4 py-2 text-xs font-semibold text-primary transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <ShieldCheck size={15} className="text-primary" />
                  <span>{checkingAuditIntegrity ? "Verifying SHA-256 Chain..." : "Verify Audit Ledger Integrity"}</span>
                </button>

                {auditIntegrityResult && (
                  <div
                    className={`p-3 rounded-xl border text-xs flex flex-col gap-1.5 animate-in fade-in duration-150 ${
                      auditIntegrityResult.valid
                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                        : "bg-red-500/10 border-red-500/30 text-red-400"
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold">
                      <ShieldCheck size={15} weight="bold" />
                      <span>{auditIntegrityResult.valid ? "Audit Chain Intact & Authentic" : "Integrity Verification Warning"}</span>
                    </div>
                    <p className="text-[11px] opacity-90">{auditIntegrityResult.message}</p>
                    <div className="flex items-center justify-between pt-1 border-t border-current/20 text-[10px] font-mono">
                      <span>Verified: {auditIntegrityResult.verified_records} / {auditIntegrityResult.total_records}</span>
                      <span>SHA-256 CHAIN</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

          </div>
        </div>
      </div>

      {/* ── Emergency Rescue Key Authorization Modal (Apple Pro UI) ── */}
      {showRescueKeyAuthModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 select-none animate-in fade-in duration-200">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-xl transition-opacity duration-300"
            onClick={() => {
              if (!isExportingRescueKey) {
                setShowRescueKeyAuthModal(false);
                setRescueKeyPassword("");
                setRescueKeyAuthError("");
              }
            }}
          />

          <div
            className="relative w-full max-w-md rounded-[24px] border border-white/[0.12] bg-[#0e131d]/98 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_32px_96px_-16px_rgba(0,0,0,0.95)] overflow-hidden flex flex-col z-[210] animate-in fade-in zoom-in-95 duration-200 text-foreground ring-1 ring-white/[0.04]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-6 pt-6 pb-4 border-b border-white/[0.08] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-[14px] bg-[#00c0eb]/10 border border-[#00c0eb]/20 flex items-center justify-center text-[#00c0eb] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)] shrink-0">
                  <Key size={20} weight="duotone" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white tracking-[-0.015em]">
                    Emergency Rescue Key Authorization
                  </h3>
                  <p className="text-[11px] text-white/50">
                    Master Password required to decrypt hardware vault key
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!isExportingRescueKey) {
                    setShowRescueKeyAuthModal(false);
                    setRescueKeyPassword("");
                    setRescueKeyAuthError("");
                  }
                }}
                className="h-7 w-7 rounded-full border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.10] flex items-center justify-center text-white/50 hover:text-white transition-all cursor-pointer"
                title="Cancel (Esc)"
              >
                <X size={13} weight="bold" />
              </button>
            </div>

            {/* Body */}
            <form onSubmit={handleConfirmExportRescueKey} className="p-6 text-xs space-y-4">
              <p className="text-white/65 leading-relaxed">
                The Emergency Rescue Key provides raw hardware-level cryptographic recovery for your entire offline database. Enter your Master Password to verify your identity before revealing this key.
              </p>

              <div>
                <label className="text-[11px] font-medium text-white/70 flex items-center gap-1.5 mb-1.5">
                  <Lock size={12} className="text-white/40" /> Master Password
                </label>
                <div className="relative">
                  <input
                    type={showRescueKeyPassword ? "text" : "password"}
                    value={rescueKeyPassword}
                    onChange={(e) => {
                      setRescueKeyPassword(e.target.value);
                      if (rescueKeyAuthError) setRescueKeyAuthError("");
                    }}
                    placeholder="Enter your master password"
                    autoFocus
                    className="w-full h-10 pl-3.5 pr-10 text-xs rounded-xl bg-white/[0.04] border border-white/[0.12] text-white focus:outline-none focus:border-[#00c0eb] focus:ring-1 focus:ring-[#00c0eb]/50 transition-all placeholder:text-white/30 shadow-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRescueKeyPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-white/50 hover:text-white transition-colors cursor-pointer rounded-lg hover:bg-white/[0.06] flex items-center justify-center"
                    title={showRescueKeyPassword ? "Hide password" : "Show password"}
                  >
                    {showRescueKeyPassword ? <EyeSlash size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {rescueKeyAuthError && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-red-400 text-xs flex items-center gap-2">
                  <WarningCircle size={15} className="shrink-0 text-red-400" />
                  <span>{rescueKeyAuthError}</span>
                </div>
              )}

              {/* Footer */}
              <div className="pt-3 border-t border-white/[0.08] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowRescueKeyAuthModal(false);
                    setRescueKeyPassword("");
                    setRescueKeyAuthError("");
                  }}
                  disabled={isExportingRescueKey}
                  className="h-9 px-4 rounded-xl border border-white/[0.10] bg-white/[0.04] hover:bg-white/[0.08] text-xs font-medium text-white/80 hover:text-white transition-all cursor-pointer disabled:opacity-40"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!rescueKeyPassword.trim() || isExportingRescueKey}
                  className="h-9 px-5 rounded-xl bg-[#00c0eb] hover:bg-[#00b0d8] text-[#08101a] text-xs font-semibold shadow-[0_4px_16px_rgba(0,192,235,0.25)] transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-2 border-none"
                >
                  {isExportingRescueKey ? (
                    <>
                      <ArrowsClockwise size={13} className="animate-spin" />
                      <span>Verifying...</span>
                    </>
                  ) : (
                    <>
                      <Lock size={13} weight="bold" />
                      <span>Authorize &amp; Reveal Key</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Profile Reset Authorization Modal */}
      {showResetAuthModal && (
        <div className="fixed inset-0 z-[160] flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-[3px] animate-in fade-in duration-200"
            onClick={() => {
              if (!isResetting) {
                setShowResetAuthModal(false);
                setResetPassword("");
                setResetAuthError("");
              }
            }}
          />

          <div 
            className="relative w-full max-w-md rounded-2xl border border-destructive/30 bg-card shadow-2xl overflow-hidden z-10 animate-in zoom-in-95 duration-200"
            style={{ backgroundColor: "hsl(var(--card))" }}
          >
            {/* Header */}
            <div className="px-6 py-5 border-b border-border flex items-center justify-between bg-destructive/10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-[14px] bg-destructive/15 border border-destructive/25 flex items-center justify-center text-destructive shrink-0">
                  <Trash size={20} weight="duotone" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Confirm Profile Reset
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    Master Password verification required
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!isResetting) {
                    setShowResetAuthModal(false);
                    setResetPassword("");
                    setResetAuthError("");
                  }
                }}
                className="h-7 w-7 rounded-full border border-border bg-background hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground transition-all cursor-pointer"
                title="Cancel (Esc)"
              >
                <X size={13} weight="bold" />
              </button>
            </div>

            {/* Body */}
            <form onSubmit={handleConfirmResetProfile} className="p-6 text-xs space-y-4">
              <p className="text-muted-foreground leading-relaxed">
                This destructive action will clear all saved firm identity, personal broker profile, and licensing info from this device. Please enter your Master Password to authorize this reset.
              </p>

              <div>
                <label className="text-[11px] font-medium text-foreground flex items-center gap-1.5 mb-1.5">
                  <Lock size={12} className="text-muted-foreground" /> Master Password
                </label>
                <div className="relative">
                  <input
                    type={showResetPassword ? "text" : "password"}
                    value={resetPassword}
                    onChange={(e) => {
                      setResetPassword(e.target.value);
                      if (resetAuthError) setResetAuthError("");
                    }}
                    placeholder="Enter your master password"
                    autoFocus
                    className="w-full h-10 pl-3.5 pr-10 text-xs rounded-xl bg-background border border-border text-foreground focus:outline-none focus:border-destructive focus:ring-1 focus:ring-destructive/50 transition-all placeholder:text-muted-foreground shadow-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer rounded-lg hover:bg-muted flex items-center justify-center"
                    title={showResetPassword ? "Hide password" : "Show password"}
                  >
                    {showResetPassword ? <EyeSlash size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {resetAuthError && (
                <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/25 text-destructive text-xs flex items-center gap-2">
                  <WarningCircle size={15} className="shrink-0 text-destructive" />
                  <span>{resetAuthError}</span>
                </div>
              )}

              {/* Footer */}
              <div className="pt-3 border-t border-border flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowResetAuthModal(false);
                    setResetPassword("");
                    setResetAuthError("");
                  }}
                  disabled={isResetting}
                  className="h-9 px-4 rounded-xl border border-border bg-background hover:bg-muted text-xs font-medium text-foreground transition-all cursor-pointer disabled:opacity-40"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!resetPassword.trim() || isResetting}
                  className="h-9 px-5 rounded-xl bg-destructive hover:bg-destructive/90 text-destructive-foreground text-xs font-semibold shadow-xs transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-2 border-none"
                >
                  {isResetting ? (
                    <>
                      <ArrowsClockwise size={13} className="animate-spin" />
                      <span>Verifying...</span>
                    </>
                  ) : (
                    <>
                      <Trash size={13} weight="bold" />
                      <span>Confirm &amp; Reset Profile</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}