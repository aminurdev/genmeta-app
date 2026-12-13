import mongoose from "mongoose";

export const ALLOWED_GLOBAL_DEVICE_LIMITS = [1, 2];
export const DEFAULT_GLOBAL_MAX_DEVICES = 1;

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
