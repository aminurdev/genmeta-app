import test from "node:test";
import assert from "node:assert/strict";

// Deterministic test env defaults BEFORE importing config-dependent modules
process.env.NODE_ENV = "test";
process.env.GEMINI_ENCODER_KEY ||= "test-encoder-key";
process.env.SESSION_SECRET ||= "test-session-secret";
process.env.ACCESS_TOKEN_SECRET ||= "test-access-secret";
process.env.REFRESH_TOKEN_SECRET ||= "test-refresh-secret";
process.env.EMAIL_VERIFY_TOKEN_SECRET ||= "test-email-verify-secret";

const {
  resetAllUsersDevicesSchema,
  updateAllUsersDeviceLimitSchema,
  updateUserDeviceLimitSchema,
  createAppUserSchema,
} = await import("../src/validations/index.js");
const {
  ALLOWED_GLOBAL_DEVICE_LIMITS,
  DEFAULT_GLOBAL_MAX_DEVICES,
  normalizeGlobalDeviceLimit,
} = await import("../src/models/systemSettings.model.js");
const { trimDevicesToLimit } = await import(
  "../src/controllers/appUser.controller.js"
);

test("normalizeGlobalDeviceLimit only permits 1 or 2 and defaults to 2", () => {
  assert.deepEqual(ALLOWED_GLOBAL_DEVICE_LIMITS, [1, 2]);
  assert.equal(DEFAULT_GLOBAL_MAX_DEVICES, 2);
  assert.equal(normalizeGlobalDeviceLimit(1), 1);
  assert.equal(normalizeGlobalDeviceLimit("1"), 1);
  assert.equal(normalizeGlobalDeviceLimit(2), 2);
  assert.equal(normalizeGlobalDeviceLimit("2"), 2);
  assert.equal(normalizeGlobalDeviceLimit(0), 2);
  assert.equal(normalizeGlobalDeviceLimit(3), 2);
  assert.equal(normalizeGlobalDeviceLimit(null), 2);
  assert.equal(normalizeGlobalDeviceLimit(undefined), 2);
});

test("updateAllUsersDeviceLimitSchema accepts only 1 or 2 and defaults trimExcessDevices to true", () => {
  const one = updateAllUsersDeviceLimitSchema.safeParse({ maxDevices: 1 });
  assert.equal(one.success, true);
  assert.equal(one.data.maxDevices, 1);
  assert.equal(one.data.trimExcessDevices, true);

  const two = updateAllUsersDeviceLimitSchema.safeParse({
    maxDevices: "2",
    trimExcessDevices: false,
  });
  assert.equal(two.success, true);
  assert.equal(two.data.maxDevices, 2);
  assert.equal(two.data.trimExcessDevices, false);

  for (const invalidValue of [0, 3, -1, 1.5, "5", "", null, undefined]) {
    const parsed = updateAllUsersDeviceLimitSchema.safeParse({
      maxDevices: invalidValue,
    });
    assert.equal(
      parsed.success,
      false,
      `Expected maxDevices=${String(invalidValue)} to be rejected`
    );
  }
});

test("resetAllUsersDevicesSchema defaults clearCooldown to true and validates boolean", () => {
  const empty = resetAllUsersDevicesSchema.safeParse({});
  assert.equal(empty.success, true);
  assert.equal(empty.data.clearCooldown, true);

  const disabled = resetAllUsersDevicesSchema.safeParse({ clearCooldown: false });
  assert.equal(disabled.success, true);
  assert.equal(disabled.data.clearCooldown, false);

  const invalid = resetAllUsersDevicesSchema.safeParse({ clearCooldown: "yes" });
  assert.equal(invalid.success, false);
});

test("createAppUserSchema leaves maxDevices undefined when omitted so global default applies", () => {
  const parsed = createAppUserSchema.safeParse({
    username: "user@example.com",
  });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.maxDevices, undefined);
});

test("trimDevicesToLimit keeps the most recently active devices up to the limit", () => {
  const devices = [
    {
      deviceId: "dev-oldest",
      deviceName: "Old PC",
      lastActiveAt: new Date("2026-01-01T10:00:00Z"),
    },
    {
      deviceId: "dev-newest",
      deviceName: "New Laptop",
      lastActiveAt: new Date("2026-03-01T10:00:00Z"),
    },
    {
      deviceId: "dev-middle",
      deviceName: "Workstation",
      lastActiveAt: new Date("2026-02-01T10:00:00Z"),
    },
  ];

  const trimmedToOne = trimDevicesToLimit(devices, 1);
  assert.equal(trimmedToOne.devices.length, 1);
  assert.equal(trimmedToOne.devices[0].deviceId, "dev-newest");
  assert.deepEqual(trimmedToOne.allowedDevices, ["dev-newest"]);
  assert.equal(trimmedToOne.removedCount, 2);

  const trimmedToTwo = trimDevicesToLimit(devices, 2);
  assert.equal(trimmedToTwo.devices.length, 2);
  assert.deepEqual(trimmedToTwo.allowedDevices, ["dev-newest", "dev-middle"]);
  assert.equal(trimmedToTwo.removedCount, 1);
});

test("trimDevicesToLimit handles Mongoose-like subdocuments and invalid entries", () => {
  const subdoc = {
    deviceId: "dev-sub",
    lastActiveAt: new Date("2026-04-01T00:00:00Z"),
    toObject() {
      return {
        deviceId: this.deviceId,
        lastActiveAt: this.lastActiveAt,
      };
    },
  };

  const result = trimDevicesToLimit([null, { deviceId: "" }, subdoc], 1);
  assert.equal(result.devices.length, 1);
  assert.deepEqual(result.allowedDevices, ["dev-sub"]);
  assert.equal(typeof result.devices[0].toObject, "undefined");
  assert.equal(result.removedCount, 0);
});

test("updateUserDeviceLimitSchema validates per-user identifiers, range 1..20, and trimExcessDevices", () => {
  const validByUserId = updateUserDeviceLimitSchema.safeParse({
    userId: "507f1f77bcf86cd799439011",
    maxDevices: 4,
  });
  assert.equal(validByUserId.success, true);
  assert.equal(validByUserId.data.maxDevices, 4);
  assert.equal(validByUserId.data.trimExcessDevices, false);

  const validWithTrim = updateUserDeviceLimitSchema.safeParse({
    username: "user@example.com",
    maxDevices: "1",
    trimExcessDevices: true,
  });
  assert.equal(validWithTrim.success, true);
  assert.equal(validWithTrim.data.maxDevices, 1);
  assert.equal(validWithTrim.data.trimExcessDevices, true);

  const missingIdentifier = updateUserDeviceLimitSchema.safeParse({
    maxDevices: 2,
  });
  assert.equal(missingIdentifier.success, false);

  for (const invalidLimit of [0, -1, 21, 1.5, "", null, undefined]) {
    const parsed = updateUserDeviceLimitSchema.safeParse({
      userId: "507f1f77bcf86cd799439011",
      maxDevices: invalidLimit,
    });
    assert.equal(
      parsed.success,
      false,
      `Expected maxDevices=${String(invalidLimit)} to be rejected`
    );
  }
});
