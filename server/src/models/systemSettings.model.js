import mongoose from "mongoose";

export const ALLOWED_GLOBAL_DEVICE_LIMITS = [1, 2];
export const DEFAULT_GLOBAL_MAX_DEVICES = 1;

export const EMAIL_NOTIFICATION_CATEGORY_KEYS = [
  "billing",
  "plan",
  "referral",
  "security",
  "system",
  "announcement",
];

export const DEFAULT_EMAIL_NOTIFICATION_SETTINGS = {
  enabled: true,
  paymentConfirmationEmail: true,
  broadcasts: true,
  categories: {
    billing: true,
    plan: true,
    referral: true,
    security: true,
    system: true,
    announcement: true,
  },
  updatedAt: null,
  updatedBy: null,
};

const CACHE_TTL_MS = 30 * 1000;
let cachedSettings = null;
let cachedAt = 0;

const systemSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "global",
      index: true,
    },
    defaultMaxDevices: {
      type: Number,
      enum: ALLOWED_GLOBAL_DEVICE_LIMITS,
      default: DEFAULT_GLOBAL_MAX_DEVICES,
    },
    lastGlobalDeviceResetAt: {
      type: Date,
      default: null,
    },
    lastGlobalDeviceResetBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    lastDeviceLimitUpdatedAt: {
      type: Date,
      default: null,
    },
    lastDeviceLimitUpdatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    emailNotifications: {
      enabled: {
        type: Boolean,
        default: true,
      },
      paymentConfirmationEmail: {
        type: Boolean,
        default: true,
      },
      broadcasts: {
        type: Boolean,
        default: true,
      },
      categories: {
        billing: { type: Boolean, default: true },
        plan: { type: Boolean, default: true },
        referral: { type: Boolean, default: true },
        security: { type: Boolean, default: true },
        system: { type: Boolean, default: true },
        announcement: { type: Boolean, default: true },
      },
      updatedAt: {
        type: Date,
        default: null,
      },
      updatedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
      },
    },
  },
  {
    timestamps: true,
    collection: "systemsettings",
  }
);

export function normalizeGlobalDeviceLimit(value) {
  const parsed = Number(value);
  if (parsed === 1) return 1;
  return 2;
}

export function normalizeEmailNotificationSettings(raw = null) {
  const src = raw && typeof raw === "object" ? raw : {};
  const rawCats = src.categories && typeof src.categories === "object" ? src.categories : {};
  const categories = {};
  for (const key of EMAIL_NOTIFICATION_CATEGORY_KEYS) {
    categories[key] = rawCats[key] !== false;
  }

  return {
    enabled: src.enabled !== false,
    paymentConfirmationEmail: src.paymentConfirmationEmail !== false,
    broadcasts: src.broadcasts !== false,
    categories,
    updatedAt: src.updatedAt || null,
    updatedBy: src.updatedBy || null,
  };
}

export function evaluateNotificationEmailAllowed(
  emailSettings,
  { category = null, isBroadcast = false } = {}
) {
  const normalized = normalizeEmailNotificationSettings(emailSettings);
  if (!normalized.enabled) return false;
  if (isBroadcast && !normalized.broadcasts) return false;
  if (
    category &&
    EMAIL_NOTIFICATION_CATEGORY_KEYS.includes(category) &&
    normalized.categories[category] === false
  ) {
    return false;
  }
  return true;
}

systemSettingsSchema.statics.invalidateCache = function () {
  cachedSettings = null;
  cachedAt = 0;
};

systemSettingsSchema.statics.getGlobalSettings = async function ({ forceRefresh = false } = {}) {
  const now = Date.now();
  if (!forceRefresh && cachedSettings && now - cachedAt < CACHE_TTL_MS) {
    return cachedSettings;
  }

  let doc = await this.findOne({ key: "global" }).lean();
  if (!doc) {
    try {
      doc = await this.findOneAndUpdate(
        { key: "global" },
        {
          $setOnInsert: {
            key: "global",
            defaultMaxDevices: DEFAULT_GLOBAL_MAX_DEVICES,
          },
        },
        { upsert: true, new: true }
      ).lean();
    } catch {
      doc = await this.findOne({ key: "global" }).lean();
    }
  }

  const normalized = {
    defaultMaxDevices: normalizeGlobalDeviceLimit(doc?.defaultMaxDevices),
    lastGlobalDeviceResetAt: doc?.lastGlobalDeviceResetAt || null,
    lastGlobalDeviceResetBy: doc?.lastGlobalDeviceResetBy || null,
    lastDeviceLimitUpdatedAt: doc?.lastDeviceLimitUpdatedAt || null,
    lastDeviceLimitUpdatedBy: doc?.lastDeviceLimitUpdatedBy || null,
    emailNotifications: normalizeEmailNotificationSettings(doc?.emailNotifications),
  };

  cachedSettings = normalized;
  cachedAt = now;
  return normalized;
};

systemSettingsSchema.statics.getDefaultMaxDevices = async function () {
  try {
    const settings = await this.getGlobalSettings();
    return normalizeGlobalDeviceLimit(settings?.defaultMaxDevices);
  } catch {
    return DEFAULT_GLOBAL_MAX_DEVICES;
  }
};

systemSettingsSchema.statics.getEmailNotificationSettings = async function ({
  forceRefresh = false,
} = {}) {
  try {
    const settings = await this.getGlobalSettings({ forceRefresh });
    return normalizeEmailNotificationSettings(settings?.emailNotifications);
  } catch {
    return normalizeEmailNotificationSettings();
  }
};

systemSettingsSchema.statics.isNotificationEmailEnabled = async function ({
  category = null,
  isBroadcast = false,
} = {}) {
  try {
    const emailSettings = await this.getEmailNotificationSettings();
    return evaluateNotificationEmailAllowed(emailSettings, {
      category,
      isBroadcast,
    });
  } catch {
    return true;
  }
};

systemSettingsSchema.statics.isPaymentConfirmationEmailEnabled = async function () {
  try {
    const emailSettings = await this.getEmailNotificationSettings();
    return Boolean(emailSettings.paymentConfirmationEmail);
  } catch {
    return true;
  }
};

systemSettingsSchema.statics.updateEmailNotificationSettings = async function (
  patch = {},
  adminUserId = null
) {
  const now = new Date();
  const setFields = {
    "emailNotifications.updatedAt": now,
    "emailNotifications.updatedBy": adminUserId || null,
  };

  if (typeof patch.enabled === "boolean") {
    setFields["emailNotifications.enabled"] = patch.enabled;
  }
  if (typeof patch.paymentConfirmationEmail === "boolean") {
    setFields["emailNotifications.paymentConfirmationEmail"] =
      patch.paymentConfirmationEmail;
  }
  if (typeof patch.broadcasts === "boolean") {
    setFields["emailNotifications.broadcasts"] = patch.broadcasts;
  }
  if (patch.categories && typeof patch.categories === "object") {
    for (const key of EMAIL_NOTIFICATION_CATEGORY_KEYS) {
      if (typeof patch.categories[key] === "boolean") {
        setFields[`emailNotifications.categories.${key}`] = patch.categories[key];
      }
    }
  }

  const updated = await this.findOneAndUpdate(
    { key: "global" },
    {
      $set: setFields,
      $setOnInsert: {
        key: "global",
        defaultMaxDevices: DEFAULT_GLOBAL_MAX_DEVICES,
      },
    },
    { upsert: true, new: true }
  ).lean();

  this.invalidateCache();
  return normalizeEmailNotificationSettings(updated?.emailNotifications);
};

systemSettingsSchema.statics.setDefaultMaxDevices = async function (
  maxDevices,
  adminUserId = null
) {
  const parsed = Number(maxDevices);
  if (!ALLOWED_GLOBAL_DEVICE_LIMITS.includes(parsed)) {
    throw new Error("Device limit must be either 1 or 2");
  }

  const now = new Date();
  const updated = await this.findOneAndUpdate(
    { key: "global" },
    {
      $set: {
        defaultMaxDevices: parsed,
        lastDeviceLimitUpdatedAt: now,
        lastDeviceLimitUpdatedBy: adminUserId || null,
      },
      $setOnInsert: {
        key: "global",
      },
    },
    { upsert: true, new: true }
  ).lean();

  this.invalidateCache();
  return updated;
};

systemSettingsSchema.statics.recordGlobalDeviceReset = async function (
  adminUserId = null
) {
  const now = new Date();
  const updated = await this.findOneAndUpdate(
    { key: "global" },
    {
      $set: {
        lastGlobalDeviceResetAt: now,
        lastGlobalDeviceResetBy: adminUserId || null,
      },
      $setOnInsert: {
        key: "global",
        defaultMaxDevices: DEFAULT_GLOBAL_MAX_DEVICES,
      },
    },
    { upsert: true, new: true }
  ).lean();

  this.invalidateCache();
  return updated;
};

export const SystemSettings =
  mongoose.models.SystemSettings ||
  mongoose.model("SystemSettings", systemSettingsSchema, "systemsettings");

export default SystemSettings;
