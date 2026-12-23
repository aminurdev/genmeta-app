import mongoose from "mongoose";
import {
  DEVICE_REMOVAL_POLICY,
  FREE_PLAN_CREDITS,
  PLAN_TYPES,
} from "../constants/index.js";

const DAY_MS = DEVICE_REMOVAL_POLICY.DAY_MS;
const DEVICE_REMOVAL_COOLDOWN_MS =
  DEVICE_REMOVAL_POLICY.FIRST_RESTRICTION_DAYS * DAY_MS;
const WEEKLY_WINDOW_MS = DEVICE_REMOVAL_POLICY.WEEKLY_WINDOW_DAYS * DAY_MS;
const FIFTEEN_DAY_WINDOW_MS =
  DEVICE_REMOVAL_POLICY.FIFTEEN_DAY_WINDOW_DAYS * DAY_MS;

export const DEVICE_REMOVAL_CLEAR_FIELDS = Object.freeze({
  lastDeviceRemovalAt: null,
  deviceRemovalRestrictedUntil: null,
  deviceRemovalRestrictionDays: 0,
  deviceRemovalHistory: [],
});

function toValidDate(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Return recent valid device removal timestamps within the 15-day sliding window.
 * Falls back to legacy `lastDeviceRemovalAt` when `deviceRemovalHistory` has not been populated yet.
 */
export function getNormalizedDeviceRemovalHistory(doc, now = new Date()) {
  const nowMs = toValidDate(now)?.getTime() ?? Date.now();
  const rawHistory = Array.isArray(doc?.deviceRemovalHistory)
    ? doc.deviceRemovalHistory
    : [];

  let timestamps = rawHistory
    .map(toValidDate)
    .filter((d) => d !== null);

  if (timestamps.length === 0) {
    const legacyLast = toValidDate(doc?.lastDeviceRemovalAt);
    if (legacyLast) {
      timestamps = [legacyLast];
    }
  }

  return timestamps
    .filter((d) => {
      const elapsedMs = nowMs - d.getTime();
      return elapsedMs >= 0 && elapsedMs < FIFTEEN_DAY_WINDOW_MS;
    })
    .sort((a, b) => a.getTime() - b.getTime());
}

/**
 * Compute the restriction tier that applies when a user removes a device at `now`:
 * - 3rd+ removal within 15 days -> 15-day restriction
 * - 2nd removal within 7 days   -> 7-day restriction
 * - Otherwise (1st removal)     -> 1-day restriction
 */
export function computeNextDeviceRemovalRestriction(doc, now = new Date()) {
  const nowDate = toValidDate(now) || new Date();
  const nowMs = nowDate.getTime();

  const recentIn15Days = getNormalizedDeviceRemovalHistory(doc, nowDate);
  const updatedHistory = [...recentIn15Days, nowDate];
  const removalsInLast15Days = updatedHistory.length;
  const removalsInLast7Days = updatedHistory.filter(
    (d) => nowMs - d.getTime() < WEEKLY_WINDOW_MS
  ).length;

  let restrictionDays = DEVICE_REMOVAL_POLICY.FIRST_RESTRICTION_DAYS;
  if (removalsInLast15Days >= DEVICE_REMOVAL_POLICY.FIFTEEN_DAY_REMOVAL_THRESHOLD) {
    restrictionDays = DEVICE_REMOVAL_POLICY.FIFTEEN_DAY_RESTRICTION_DAYS;
  } else if (removalsInLast7Days >= DEVICE_REMOVAL_POLICY.WEEKLY_REMOVAL_THRESHOLD) {
    restrictionDays = DEVICE_REMOVAL_POLICY.WEEKLY_RESTRICTION_DAYS;
  }

  const restrictedUntil = new Date(nowMs + restrictionDays * DAY_MS);

  return {
    restrictionDays,
    restrictedUntil,
    updatedHistory,
    removalsInLast7Days,
    removalsInLast15Days,
  };
}

/**
 * Compute full self-service device removal restriction status for a user document.
 */
export function getDeviceRemovalStatusForDoc(doc, now = new Date()) {
  const nowDate = toValidDate(now) || new Date();
  const nowMs = nowDate.getTime();

  const lastAt = toValidDate(doc?.lastDeviceRemovalAt);
  const explicitUntil = toValidDate(doc?.deviceRemovalRestrictedUntil);

  let restrictionEndDate = null;
  if (explicitUntil) {
    restrictionEndDate = explicitUntil;
  } else if (lastAt) {
    // Backwards compatibility for legacy records with only lastDeviceRemovalAt
    restrictionEndDate = new Date(lastAt.getTime() + DEVICE_REMOVAL_COOLDOWN_MS);
  }

  const remainingMs = restrictionEndDate
    ? Math.max(0, restrictionEndDate.getTime() - nowMs)
    : 0;
  const canRemoveDevice = remainingMs === 0;

  let restrictionDays = 0;
  if (!canRemoveDevice) {
    const storedDays = Number(doc?.deviceRemovalRestrictionDays);
    if (Number.isFinite(storedDays) && storedDays > 0) {
      restrictionDays = storedDays;
    } else if (lastAt && restrictionEndDate) {
      restrictionDays = Math.max(
        1,
        Math.round((restrictionEndDate.getTime() - lastAt.getTime()) / DAY_MS)
      );
    } else {
      restrictionDays = DEVICE_REMOVAL_POLICY.FIRST_RESTRICTION_DAYS;
    }
  }

  const recentIn15Days = getNormalizedDeviceRemovalHistory(doc, nowDate);
  const removalsInLast15Days = recentIn15Days.length;
  const removalsInLast7Days = recentIn15Days.filter(
    (d) => nowMs - d.getTime() < WEEKLY_WINDOW_MS
  ).length;

  const nextEvaluationTime = canRemoveDevice
    ? nowDate
    : restrictionEndDate || nowDate;
  const nextRestrictionDays = computeNextDeviceRemovalRestriction(
    doc,
    nextEvaluationTime
  ).restrictionDays;

  return {
    canRemoveDevice,
    lastDeviceRemovalAt: lastAt ? lastAt.toISOString() : null,
    nextDeviceRemovalAt:
      remainingMs > 0 && restrictionEndDate
        ? restrictionEndDate.toISOString()
        : null,
    remainingMs,
    restrictionDays,
    nextRestrictionDays,
    removalsInLast7Days,
    removalsInLast15Days,
  };
}

const appUserSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User ID is required"],
      unique: true,
      index: true,
    },
    username: {
      type: String,
      required: [true, "Username (email) is required"],
      unique: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    key: {
      type: String,
      required: [true, "App user access key is required"],
      unique: true,
      index: true,
    },
    expiresAt: {
      type: Date,
      index: true,
    },
    credit: {
      type: Number,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["active", "suspended"],
      default: "active",
      index: true,
    },
    suspendedAt: {
      type: Date,
      default: null,
    },
    maxDevices: {
      type: Number,
      default: 2,
    },
    allowedDevices: {
      type: [String],
      default: [],
    },
    devices: [
      {
        deviceId: { type: String, required: true },
        fingerprint: { type: String, default: null },
        deviceName: { type: String, default: "Desktop Device" },
        platform: { type: String, default: "unknown" },
        osVersion: { type: String, default: "" },
        arch: { type: String, default: "" },
        cpuModel: { type: String, default: "" },
        appVersion: { type: String, default: "" },
        ipAddress: { type: String, default: "" },
        firstLoginAt: { type: Date, default: Date.now },
        lastActiveAt: { type: Date, default: Date.now },
      },
    ],
    lastDeviceRemovalAt: {
      type: Date,
      default: null,
    },
    deviceRemovalRestrictedUntil: {
      type: Date,
      default: null,
    },
    deviceRemovalRestrictionDays: {
      type: Number,
      default: 0,
    },
    deviceRemovalHistory: {
      type: [Date],
      default: [],
    },
    firstAppLoginAt: {
      type: Date,
      default: null,
    },
    firstAppLoginBonusGranted: {
      type: Boolean,
      default: false,
    },
    plan: {
      type: {
        type: String,
        enum: Object.values(PLAN_TYPES),
        default: PLAN_TYPES.FREE,
        index: true,
      },
      id: {
        type: String,
        default: null,
      },
      name: {
        type: String,
        default: null,
      },
    },
    totalProcess: {
      type: Number,
      default: 0,
    },
    monthlyProcess: {
      type: Map,
      of: Number,
      default: () => new Map(),
    },
    dailyProcess: {
      type: Map,
      of: Number,
      default: () => new Map(),
    },
    lastCreditRefresh: {
      type: String,
      index: true,
    },
    lastPlanChange: {
      type: Date,
      default: Date.now,
    },
    planHistory: [
      {
        planType: String,
        changedAt: { type: Date, default: Date.now },
        reason: String,
      },
    ],
    failedProcess: {
      type: Map,
      of: {
        count: { type: Number, default: 0 },
        errorMessages: { type: [String], default: [] },
      },
      default: () => new Map(),
    },
    totalFailedProcess: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    collection: "appusers",
  }
);

// Method: Refresh daily credits for free plan (never reduce credits if already >= daily limit)
appUserSchema.methods.refreshDailyCredits = function () {
  const today = new Date().toISOString().split("T")[0];
  const currentMonth = today.substring(0, 7);

  if (
    this.plan?.type === PLAN_TYPES.FREE &&
    this.lastCreditRefresh !== today
  ) {
    const currentCredit = Number.isFinite(this.credit) ? this.credit : 0;
    if (currentCredit < FREE_PLAN_CREDITS.DAILY_REFRESH) {
      this.credit = FREE_PLAN_CREDITS.DAILY_REFRESH;
    }
    this.lastCreditRefresh = today;

    if (!this.dailyProcess) this.dailyProcess = new Map();
    if (!this.monthlyProcess) this.monthlyProcess = new Map();

    if (!this.dailyProcess.has(today)) {
      this.dailyProcess.set(today, 0);
    }
    if (!this.monthlyProcess.has(currentMonth)) {
      this.monthlyProcess.set(currentMonth, 0);
    }
  }
};

// Method: Downgrade plan
appUserSchema.methods.downgradeToPlan = function (newPlan = PLAN_TYPES.FREE, reason = "manual") {
  const oldPlan = this.plan?.type || PLAN_TYPES.FREE;

  if (!this.planHistory) this.planHistory = [];
  this.planHistory.push({
    planType: oldPlan,
    changedAt: new Date(),
    reason,
  });

  this.plan = {
    type: newPlan,
    id: null,
    name: newPlan === PLAN_TYPES.FREE ? "Free Tier" : null,
  };
  this.lastPlanChange = new Date();

  if (newPlan === PLAN_TYPES.FREE) {
    this.expiresAt = undefined;
    const currentCredit = Number.isFinite(this.credit) ? this.credit : 0;
    this.credit =
      oldPlan === PLAN_TYPES.FREE
        ? Math.max(FREE_PLAN_CREDITS.DAILY_REFRESH, currentCredit)
        : FREE_PLAN_CREDITS.DAILY_REFRESH;
    const today = new Date().toISOString().split("T")[0];
    const currentMonth = today.substring(0, 7);
    this.lastCreditRefresh = today;

    if (!this.dailyProcess) this.dailyProcess = new Map();
    if (!this.monthlyProcess) this.monthlyProcess = new Map();

    if (!this.dailyProcess.has(today)) {
      this.dailyProcess.set(today, 0);
    }
    if (!this.monthlyProcess.has(currentMonth)) {
      this.monthlyProcess.set(currentMonth, 0);
    }
  }
};

// Method: Check validity and perform auto-downgrades if expired
appUserSchema.methods.isValid = function () {
  if (!this.isActive || this.status !== "active") return false;

  const now = new Date();

  // Auto-downgrade expired subscriptions
  if (
    this.plan?.type === PLAN_TYPES.SUBSCRIPTION &&
    this.expiresAt &&
    now >= this.expiresAt
  ) {
    this.downgradeToPlan(PLAN_TYPES.FREE, "subscription_expired");
  }

  // Auto-downgrade expired credit plans
  if (
    this.plan?.type === PLAN_TYPES.CREDIT &&
    this.expiresAt &&
    now >= this.expiresAt
  ) {
    this.downgradeToPlan(PLAN_TYPES.FREE, "credit_plan_expired");
  }

  // Auto-downgrade zero credit plans
  if (this.plan?.type === PLAN_TYPES.CREDIT && this.credit <= 0) {
    this.downgradeToPlan(PLAN_TYPES.FREE, "zero_credit");
  }

  this.refreshDailyCredits();
  return true;
};

// Method: Verify if requested count can be processed
appUserSchema.methods.canProcess = function (count = 1) {
  if (!count || count < 1) return false;

  const now = new Date();

  if (
    this.plan?.type === PLAN_TYPES.SUBSCRIPTION &&
    this.expiresAt &&
    now >= this.expiresAt
  ) {
    this.downgradeToPlan(PLAN_TYPES.FREE, "subscription_expired");
  }

  if (
    this.plan?.type === PLAN_TYPES.CREDIT &&
    this.expiresAt &&
    now >= this.expiresAt
  ) {
    this.downgradeToPlan(PLAN_TYPES.FREE, "credit_plan_expired");
  }

  if (this.plan?.type === PLAN_TYPES.CREDIT && this.credit <= 0) {
    this.downgradeToPlan(PLAN_TYPES.FREE, "zero_credit");
  }

  this.refreshDailyCredits();

  if (this.plan?.type === PLAN_TYPES.SUBSCRIPTION) return true;

  if (this.plan?.type === PLAN_TYPES.FREE || this.plan?.type === PLAN_TYPES.CREDIT) {
    return this.credit >= count;
  }

  return false;
};

// Method: Deduct credit and increment process count
appUserSchema.methods.useCredit = async function (creditUsed = 1, processFileCount = 1) {
  creditUsed = Math.max(1, parseInt(creditUsed, 10) || 1);
  processFileCount = Math.max(1, parseInt(processFileCount, 10) || 1);

  if (this.plan?.type === PLAN_TYPES.FREE || this.plan?.type === PLAN_TYPES.CREDIT) {
    const currentCredit = Number.isFinite(this.credit) ? this.credit : 0;
    this.credit = Math.max(0, currentCredit - creditUsed);

    if (this.credit <= 0 && this.plan.type === PLAN_TYPES.CREDIT) {
      this.downgradeToPlan(PLAN_TYPES.FREE, "zero_credit");
    }
  }

  await this.incrementProcessCount(processFileCount);
};

// Method: Increment process counts and update rolling window
appUserSchema.methods.incrementProcessCount = async function (count = 1) {
  this.totalProcess += count;

  const now = new Date();
  const dayKey = now.toISOString().split("T")[0];
  const monthKey = dayKey.substring(0, 7);

  if (!this.monthlyProcess) this.monthlyProcess = new Map();
  if (!this.dailyProcess) this.dailyProcess = new Map();

  const currentMonthly = this.monthlyProcess.get(monthKey) || 0;
  this.monthlyProcess.set(monthKey, currentMonthly + count);

  const currentDaily = this.dailyProcess.get(dayKey) || 0;
  this.dailyProcess.set(dayKey, currentDaily + count);

  this.cleanupOldDailyData();
  this.cleanupOldMonthlyData();

  await this.save();
};

appUserSchema.methods.cleanupOldDailyData = function () {
  if (!this.dailyProcess) return;
  const now = new Date();
  const recentDays = new Set();

  for (let i = 0; i < 14; i++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    recentDays.add(d.toISOString().split("T")[0]);
  }

  for (const key of this.dailyProcess.keys()) {
    if (!recentDays.has(key)) {
      this.dailyProcess.delete(key);
    }
  }
};

appUserSchema.methods.cleanupOldMonthlyData = function () {
  if (!this.monthlyProcess) return;
  const now = new Date();
  const recentMonths = new Set();

  for (let i = 0; i < 12; i++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    recentMonths.add(d.toISOString().slice(0, 7));
  }

  for (const key of this.monthlyProcess.keys()) {
    if (!recentMonths.has(key)) {
      this.monthlyProcess.delete(key);
    }
  }
};

appUserSchema.methods.calculateCredit = function () {
  const now = new Date();

  if (
    this.plan?.type === PLAN_TYPES.SUBSCRIPTION &&
    this.expiresAt &&
    now >= this.expiresAt
  ) {
    this.downgradeToPlan(PLAN_TYPES.FREE, "subscription_expired");
  }

  if (
    this.plan?.type === PLAN_TYPES.CREDIT &&
    this.expiresAt &&
    now >= this.expiresAt
  ) {
    this.downgradeToPlan(PLAN_TYPES.FREE, "credit_plan_expired");
  }

  if (this.plan?.type === PLAN_TYPES.CREDIT && this.credit <= 0) {
    this.downgradeToPlan(PLAN_TYPES.FREE, "zero_credit");
  }

  if (this.plan?.type === PLAN_TYPES.CREDIT) {
    return this.credit;
  }
  if (this.plan?.type === PLAN_TYPES.SUBSCRIPTION) {
    return Infinity;
  }

  this.refreshDailyCredits();
  return this.credit;
};

appUserSchema.methods.getPlanStatus = function () {
  const now = new Date();
  const today = now.toISOString().split("T")[0];
  const currentCredit = Number.isFinite(this.credit) ? this.credit : 0;

  return {
    planType: this.plan?.type || PLAN_TYPES.FREE,
    credit: this.credit,
    isExpired: Boolean(this.expiresAt && now >= this.expiresAt),
    daysUntilExpiry: this.expiresAt
      ? Math.ceil((this.expiresAt - now) / (1000 * 60 * 60 * 24))
      : null,
    lastRefresh: this.lastCreditRefresh,
    needsRefresh:
      this.plan?.type === PLAN_TYPES.FREE &&
      this.lastCreditRefresh !== today &&
      currentCredit < FREE_PLAN_CREDITS.DAILY_REFRESH,
  };
};

appUserSchema.methods.upgradePlan = function (newPlan, expiresAt = null, credits = null) {
  const oldPlan = this.plan?.type || PLAN_TYPES.FREE;

  if (!this.planHistory) this.planHistory = [];
  this.planHistory.push({
    planType: oldPlan,
    changedAt: new Date(),
    reason: "upgrade",
  });

  this.plan = {
    type: newPlan,
    id: this.plan?.id || null,
    name: this.plan?.name || null,
  };
  this.lastPlanChange = new Date();

  if (newPlan === PLAN_TYPES.SUBSCRIPTION) {
    this.expiresAt = expiresAt;
    this.credit = Infinity;
  } else if (newPlan === PLAN_TYPES.CREDIT) {
    this.credit = credits !== null ? credits : this.credit;
    this.expiresAt = expiresAt || undefined;
  }

  this.clearDeviceRemovalRestriction();
};

function safeDecodeHeader(val) {
  if (!val || typeof val !== "string") return "";
  try {
    return decodeURIComponent(val).trim();
  } catch {
    return val.trim();
  }
}

export function extractDeviceMeta(req) {
  const bodyDevice = req.body?.deviceInfo || {};
  const rawIp = req.headers?.["x-forwarded-for"] || req.socket?.remoteAddress || "";
  const ipAddress = (Array.isArray(rawIp) ? rawIp[0] : String(rawIp).split(",")[0]).trim();

  const deviceId = (
    req.header?.("x-device-id") ||
    req.headers?.["x-device-id"] ||
    bodyDevice.deviceId ||
    ""
  )
    .toString()
    .trim();

  const fingerprint = (
    req.header?.("x-device-fingerprint") ||
    req.headers?.["x-device-fingerprint"] ||
    bodyDevice.fingerprint ||
    ""
  )
    .toString()
    .trim();

  const deviceName =
    safeDecodeHeader(
      req.header?.("x-device-name") || req.headers?.["x-device-name"] || bodyDevice.deviceName
    ) || "Desktop Device";

  const platform = (
    req.header?.("x-device-platform") ||
    req.headers?.["x-device-platform"] ||
    bodyDevice.platform ||
    "unknown"
  )
    .toString()
    .trim();

  const osVersion = safeDecodeHeader(
    req.header?.("x-device-os") || req.headers?.["x-device-os"] || bodyDevice.osVersion || ""
  );

  const arch = (
    req.header?.("x-device-arch") ||
    req.headers?.["x-device-arch"] ||
    bodyDevice.arch ||
    ""
  )
    .toString()
    .trim();

  const cpuModel = safeDecodeHeader(
    req.header?.("x-device-cpu") || req.headers?.["x-device-cpu"] || bodyDevice.cpuModel || ""
  );

  const appVersion = (
    req.header?.("x-app-version") ||
    req.headers?.["x-app-version"] ||
    bodyDevice.appVersion ||
    ""
  )
    .toString()
    .trim();

  return {
    deviceId,
    fingerprint: fingerprint || null,
    deviceName,
    platform,
    osVersion,
    arch,
    cpuModel,
    appVersion,
    ipAddress,
  };
}

// Method: Ensure devices (source of truth) is deduplicated and allowedDevices stays synced
appUserSchema.methods.syncDevicesList = function () {
  if (!Array.isArray(this.allowedDevices)) {
    this.allowedDevices = [];
  }
  if (!Array.isArray(this.devices)) {
    this.devices = [];
  }

  // Remove any corrupted entries without a deviceId
  this.devices = this.devices.filter((d) => d && d.deviceId);

  // Only backfill from legacy `allowedDevices` when `devices` is completely empty
  // (prevents ghost "Registered Device" entries if `allowedDevices` is edited in DB)
  if (this.devices.length === 0 && this.allowedDevices.length > 0) {
    const maxAllowed = Math.max(1, Number(this.maxDevices) || 2);
    const seenLegacy = new Set();
    for (const legacyId of this.allowedDevices) {
      if (seenLegacy.size >= maxAllowed) break;
      if (legacyId && typeof legacyId === "string" && !seenLegacy.has(legacyId)) {
        seenLegacy.add(legacyId);
        this.devices.push({
          deviceId: legacyId,
          fingerprint: null,
          deviceName: "Registered Device",
          platform: "unknown",
          osVersion: "",
          arch: "",
          cpuModel: "",
          appVersion: "",
          ipAddress: "",
          firstLoginAt: this.updatedAt || this.createdAt || new Date(),
          lastActiveAt: this.updatedAt || this.createdAt || new Date(),
        });
      }
    }
  }

  // Deduplicate devices by deviceId and hardware fingerprint (keep most recently active)
  const sorted = [...this.devices].sort((a, b) => {
    const tA = a.lastActiveAt ? new Date(a.lastActiveAt).getTime() : 0;
    const tB = b.lastActiveAt ? new Date(b.lastActiveAt).getTime() : 0;
    return tB - tA;
  });

  const uniqueDevices = [];
  const seenIds = new Set();
  const seenFingerprints = new Set();
  for (const d of sorted) {
    if (seenIds.has(d.deviceId)) continue;
    if (d.fingerprint && seenFingerprints.has(d.fingerprint)) continue;
    seenIds.add(d.deviceId);
    if (d.fingerprint) seenFingerprints.add(d.fingerprint);
    uniqueDevices.push(d);
  }

  this.devices = uniqueDevices;
  this.allowedDevices = this.devices.map((d) => d.deviceId);
};

// Method: Find an existing device entry by deviceId or hardware fingerprint
appUserSchema.methods.findMatchingDevice = function (deviceId, fingerprint = null) {
  this.syncDevicesList();
  if (!deviceId && !fingerprint) return null;

  let match = this.devices.find((d) => d.deviceId === deviceId);
  if (!match && fingerprint) {
    match = this.devices.find((d) => d.fingerprint && d.fingerprint === fingerprint);
  }
  return match || null;
};

// Method: Return clean formatted device list for client & admin responses
appUserSchema.methods.getFormattedDevices = function (currentDeviceId = null, currentFingerprint = null) {
  this.syncDevicesList();
  const formatted = this.devices.map((d) => {
    const isCurrent = Boolean(
      (currentDeviceId && d.deviceId === currentDeviceId) ||
        (currentFingerprint && d.fingerprint && d.fingerprint === currentFingerprint)
    );
    return {
      deviceId: d.deviceId,
      fingerprint: d.fingerprint || null,
      deviceName: d.deviceName || "Desktop Device",
      platform: d.platform || "unknown",
      osVersion: d.osVersion || "",
      arch: d.arch || "",
      cpuModel: d.cpuModel || "",
      appVersion: d.appVersion || "",
      ipAddress: d.ipAddress || "",
      firstLoginAt: d.firstLoginAt || null,
      lastActiveAt: d.lastActiveAt || null,
      isCurrent,
    };
  });

  return formatted.sort((a, b) => {
    if (a.isCurrent && !b.isCurrent) return -1;
    if (!a.isCurrent && b.isCurrent) return 1;
    const tA = a.lastActiveAt ? new Date(a.lastActiveAt).getTime() : 0;
    const tB = b.lastActiveAt ? new Date(b.lastActiveAt).getTime() : 0;
    return tB - tA;
  });
};

// Method: Verify that a device is ALREADY registered on this account (never auto-registers)
appUserSchema.methods.verifyRegisteredDevice = function (deviceMeta = {}) {
  this.syncDevicesList();
  const maxAllowed = this.maxDevices || 2;
  const {
    deviceId,
    fingerprint = null,
    deviceName = "Desktop Device",
    platform = "unknown",
    osVersion = "",
    arch = "",
    cpuModel = "",
    appVersion = "",
    ipAddress = "",
  } = deviceMeta;

  if (!deviceId) {
    return {
      authorized: false,
      code: "DEVICE_ID_REQUIRED",
      device: null,
      devices: this.getFormattedDevices(),
      maxDevices: maxAllowed,
    };
  }

  const existing = this.findMatchingDevice(deviceId, fingerprint);
  if (!existing) {
    return {
      authorized: false,
      code: "DEVICE_REVOKED",
      device: null,
      devices: this.getFormattedDevices(deviceId, fingerprint),
      maxDevices: maxAllowed,
    };
  }

  const now = new Date();
  existing.deviceId = deviceId;
  if (fingerprint) existing.fingerprint = fingerprint;
  if (deviceName && deviceName !== "Desktop Device") existing.deviceName = deviceName;
  if (platform && platform !== "unknown") existing.platform = platform;
  if (osVersion) existing.osVersion = osVersion;
  if (arch) existing.arch = arch;
  if (cpuModel) existing.cpuModel = cpuModel;
  if (appVersion) existing.appVersion = appVersion;
  if (ipAddress) existing.ipAddress = ipAddress;
  existing.lastActiveAt = now;

  this.allowedDevices = this.devices.map((d) => d.deviceId);
  this.markModified("devices");
  this.markModified("allowedDevices");

  return {
    authorized: true,
    code: null,
    device: existing,
    devices: this.getFormattedDevices(deviceId, fingerprint),
    maxDevices: maxAllowed,
  };
};

// Method: Verify, register, or update a device (used during login)
appUserSchema.methods.registerOrUpdateDevice = function (
  deviceMeta = {},
  { replaceDeviceId = null } = {}
) {
  this.syncDevicesList();
  const maxAllowed = this.maxDevices || 2;
  const {
    deviceId,
    fingerprint = null,
    deviceName = "Desktop Device",
    platform = "unknown",
    osVersion = "",
    arch = "",
    cpuModel = "",
    appVersion = "",
    ipAddress = "",
  } = deviceMeta;

  if (!deviceId) {
    return {
      allowed: true,
      isNew: false,
      device: null,
      devices: this.getFormattedDevices(),
      maxDevices: maxAllowed,
    };
  }

  // Handle requested device replacement before checking limit
  if (replaceDeviceId) {
    if (replaceDeviceId === "ALL") {
      this.devices = [];
      this.allowedDevices = [];
    } else {
      this.removeDevice(replaceDeviceId);
    }
  }

  const existing = this.findMatchingDevice(deviceId, fingerprint);
  const now = new Date();

  if (existing) {
    existing.deviceId = deviceId;
    if (fingerprint) existing.fingerprint = fingerprint;
    if (deviceName && deviceName !== "Desktop Device") existing.deviceName = deviceName;
    if (platform && platform !== "unknown") existing.platform = platform;
    if (osVersion) existing.osVersion = osVersion;
    if (arch) existing.arch = arch;
    if (cpuModel) existing.cpuModel = cpuModel;
    if (appVersion) existing.appVersion = appVersion;
    if (ipAddress) existing.ipAddress = ipAddress;
    existing.lastActiveAt = now;

    this.allowedDevices = this.devices.map((d) => d.deviceId);
    this.markModified("devices");
    this.markModified("allowedDevices");

    return {
      allowed: true,
      isNew: false,
      device: existing,
      devices: this.getFormattedDevices(deviceId, fingerprint),
      maxDevices: maxAllowed,
    };
  }

  if (this.devices.length >= maxAllowed) {
    return {
      allowed: false,
      code: "DEVICE_LIMIT_REACHED",
      devices: this.getFormattedDevices(deviceId, fingerprint),
      maxDevices: maxAllowed,
    };
  }

  const newDevice = {
    deviceId,
    fingerprint,
    deviceName: deviceName || "Desktop Device",
    platform: platform || "unknown",
    osVersion: osVersion || "",
    arch: arch || "",
    cpuModel: cpuModel || "",
    appVersion: appVersion || "",
    ipAddress: ipAddress || "",
    firstLoginAt: now,
    lastActiveAt: now,
  };

  this.devices.push(newDevice);
  this.allowedDevices = this.devices.map((d) => d.deviceId);
  this.markModified("devices");
  this.markModified("allowedDevices");

  return {
    allowed: true,
    isNew: true,
    device: newDevice,
    devices: this.getFormattedDevices(deviceId, fingerprint),
    maxDevices: maxAllowed,
  };
};

// Method: Remove a single device by deviceId
appUserSchema.methods.removeDevice = function (targetDeviceId) {
  this.syncDevicesList();
  if (!targetDeviceId) return false;
  const beforeCount = this.devices.length;
  this.devices = this.devices.filter((d) => d.deviceId !== targetDeviceId);
  this.allowedDevices = this.devices.map((d) => d.deviceId);
  this.markModified("devices");
  this.markModified("allowedDevices");
  return this.devices.length < beforeCount;
};

// Method: Reset all registered devices
appUserSchema.methods.resetAllDevices = function () {
  this.devices = [];
  this.allowedDevices = [];
  this.markModified("devices");
  this.markModified("allowedDevices");
};

// Method: Clear self-service device removal restriction and sliding-window history
appUserSchema.methods.clearDeviceRemovalRestriction = function () {
  this.lastDeviceRemovalAt = null;
  this.deviceRemovalRestrictedUntil = null;
  this.deviceRemovalRestrictionDays = 0;
  this.deviceRemovalHistory = [];
  this.markModified("deviceRemovalHistory");
};

// Method: Compute self-service device removal restriction status (1d / 7d / 15d tiered policy)
appUserSchema.methods.getDeviceRemovalStatus = function (now = new Date()) {
  return getDeviceRemovalStatusForDoc(this, now);
};

// Static: Daily maintenance batch runner
appUserSchema.statics.performDailyMaintenance = async function () {
  const today = new Date().toISOString().split("T")[0];
  const now = new Date();

  try {
    const downgradedUsers = [];

    // 1. Refresh credits for free users (< 5 credits) — never reduce balances >= 5
    const freeUsers = await this.find({
      "plan.type": PLAN_TYPES.FREE,
      isActive: true,
      status: "active",
      credit: { $lt: FREE_PLAN_CREDITS.DAILY_REFRESH },
      lastCreditRefresh: { $ne: today },
    });

    let freeUsersRefreshed = 0;
    for (const appUser of freeUsers) {
      const currentCredit = Number.isFinite(appUser.credit) ? appUser.credit : 0;
      if (currentCredit >= FREE_PLAN_CREDITS.DAILY_REFRESH) {
        continue;
      }
      appUser.refreshDailyCredits();
      await appUser.save();
      freeUsersRefreshed++;
    }

    // 2. Downgrade expired subscriptions
    const expiredSubscriptions = await this.find({
      "plan.type": PLAN_TYPES.SUBSCRIPTION,
      isActive: true,
      status: "active",
      expiresAt: { $lte: now },
    });

    for (const appUser of expiredSubscriptions) {
      const prevPlanType = appUser.plan?.type || PLAN_TYPES.SUBSCRIPTION;
      const prevPlanName = appUser.plan?.name || "Subscription";
      appUser.downgradeToPlan(PLAN_TYPES.FREE, "subscription_expired_auto");
      await appUser.save();
      if (appUser.userId) {
        downgradedUsers.push({
          userId: appUser.userId,
          reason: "subscription_expired_auto",
          planType: prevPlanType,
          planName: prevPlanName,
        });
      }
    }

    // 3. Downgrade zero credit plans
    const zeroCreditPlans = await this.find({
      "plan.type": PLAN_TYPES.CREDIT,
      isActive: true,
      status: "active",
      credit: { $lte: 0 },
    });

    for (const appUser of zeroCreditPlans) {
      const prevPlanType = appUser.plan?.type || PLAN_TYPES.CREDIT;
      const prevPlanName = appUser.plan?.name || "Credit Plan";
      appUser.downgradeToPlan(PLAN_TYPES.FREE, "zero_credit_auto");
      await appUser.save();
      if (appUser.userId) {
        downgradedUsers.push({
          userId: appUser.userId,
          reason: "zero_credit_auto",
          planType: prevPlanType,
          planName: prevPlanName,
        });
      }
    }

    // 4. Downgrade expired credit plans
    const expiredCreditPlans = await this.find({
      "plan.type": PLAN_TYPES.CREDIT,
      isActive: true,
      status: "active",
      expiresAt: { $lte: now },
    });

    for (const appUser of expiredCreditPlans) {
      const prevPlanType = appUser.plan?.type || PLAN_TYPES.CREDIT;
      const prevPlanName = appUser.plan?.name || "Credit Plan";
      appUser.downgradeToPlan(PLAN_TYPES.FREE, "credit_plan_expired_auto");
      await appUser.save();
      if (appUser.userId) {
        downgradedUsers.push({
          userId: appUser.userId,
          reason: "credit_plan_expired_auto",
          planType: prevPlanType,
          planName: prevPlanName,
        });
      }
    }

    return {
      success: true,
      freeUsersRefreshed,
      expiredSubscriptionsDowngraded: expiredSubscriptions.length,
      zeroCreditPlansDowngraded: zeroCreditPlans.length,
      expiredCreditPlansDowngraded: expiredCreditPlans.length,
      downgradedUsers,
      timestamp: now.toISOString(),
    };
  } catch (error) {
    console.error("Daily maintenance error:", error);
    return {
      success: false,
      error: error.message,
      timestamp: now.toISOString(),
    };
  }
};

// Optimized compound indexes
appUserSchema.index({ "plan.type": 1, expiresAt: 1 });
appUserSchema.index({ "plan.type": 1, credit: 1 });
appUserSchema.index({ "plan.type": 1, lastCreditRefresh: 1 });
appUserSchema.index({ isActive: 1, status: 1 });
appUserSchema.index({ userId: 1, isActive: 1 });
appUserSchema.index({ createdAt: -1 });

export const AppUser =
  mongoose.models.AppUser || mongoose.model("AppUser", appUserSchema, "appusers");

export default AppUser;
