import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

// Deterministic test env defaults BEFORE importing config-dependent modules
process.env.NODE_ENV = "test";
process.env.GEMINI_ENCODER_KEY ||= "test-encoder-key";
process.env.SESSION_SECRET ||= "test-session-secret";
process.env.ACCESS_TOKEN_SECRET ||= "test-access-secret";
process.env.REFRESH_TOKEN_SECRET ||= "test-refresh-secret";
process.env.EMAIL_VERIFY_TOKEN_SECRET ||= "test-email-verify-secret";

const {
  resetAllUsersDevicesSchema,
  clearDeviceRemovalRestrictionSchema,
  updateAllUsersDeviceLimitSchema,
  updateUserDeviceLimitSchema,
  createAppUserSchema,
} = await import("../src/validations/index.js");
const {
  ALLOWED_GLOBAL_DEVICE_LIMITS,
  DEFAULT_GLOBAL_MAX_DEVICES,
  normalizeGlobalDeviceLimit,
} = await import("../src/models/systemSettings.model.js");
const {
  trimDevicesToLimit,
  updateAppUser,
  addCredits,
  clearUserDeviceRemovalRestriction,
} = await import("../src/controllers/appUser.controller.js");
const {
  AppUser,
  computeNextDeviceRemovalRestriction,
} = await import("../src/models/appUser.model.js");
const { User } = await import("../src/models/user.model.js");
const { AppPricing } = await import("../src/models/appPricing.model.js");
const { PLAN_TYPES } = await import("../src/constants/index.js");
const { default: planService } = await import("../src/services/plan.service.js");
const { removeDesktopDevice } = await import(
  "../src/controllers/dashboard.controller.js"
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

const DAY_MS = 24 * 60 * 60 * 1000;

function makeAppUser(overrides = {}) {
  return new AppUser({
    userId: new mongoose.Types.ObjectId(),
    username: `device-test-${new mongoose.Types.ObjectId()}@example.com`,
    key: `key-${new mongoose.Types.ObjectId()}`,
    plan: { type: PLAN_TYPES.FREE, name: "Free Tier" },
    credit: 5,
    isActive: true,
    status: "active",
    ...overrides,
  });
}

function applySimulatedRemoval(doc, atDate) {
  const next = computeNextDeviceRemovalRestriction(doc, atDate);
  doc.lastDeviceRemovalAt = atDate;
  doc.deviceRemovalRestrictedUntil = next.restrictedUntil;
  doc.deviceRemovalRestrictionDays = next.restrictionDays;
  doc.deviceRemovalHistory = next.updatedHistory;
  return next;
}

test("tiered device removal restriction: 1st=1d, 2nd in 7d=7d, 3rd in 15d=15d, then resets", () => {
  const baseMs = new Date("2026-06-01T00:00:00.000Z").getTime();
  const doc = makeAppUser();

  // Initial state: allowed, next removal will apply 1-day restriction
  const initial = doc.getDeviceRemovalStatus(new Date(baseMs));
  assert.equal(initial.canRemoveDevice, true);
  assert.equal(initial.restrictionDays, 0);
  assert.equal(initial.nextRestrictionDays, 1);

  // 1st removal on Day 0 -> 1-day restriction
  const first = applySimulatedRemoval(doc, new Date(baseMs));
  assert.equal(first.restrictionDays, 1);
  assert.equal(first.restrictedUntil.getTime(), baseMs + 1 * DAY_MS);

  // 12 hours later: still restricted (1-day)
  const duringFirst = doc.getDeviceRemovalStatus(new Date(baseMs + 12 * 60 * 60 * 1000));
  assert.equal(duringFirst.canRemoveDevice, false);
  assert.equal(duringFirst.restrictionDays, 1);
  assert.equal(duringFirst.nextRestrictionDays, 7);

  // Day 2 (within 7 days): allowed again, and 2nd removal applies 7-day restriction
  const beforeSecond = doc.getDeviceRemovalStatus(new Date(baseMs + 2 * DAY_MS));
  assert.equal(beforeSecond.canRemoveDevice, true);
  assert.equal(beforeSecond.nextRestrictionDays, 7);

  const second = applySimulatedRemoval(doc, new Date(baseMs + 2 * DAY_MS));
  assert.equal(second.restrictionDays, 7);
  assert.equal(second.restrictedUntil.getTime(), baseMs + 9 * DAY_MS);

  // Day 5: still restricted (7-day)
  const duringSecond = doc.getDeviceRemovalStatus(new Date(baseMs + 5 * DAY_MS));
  assert.equal(duringSecond.canRemoveDevice, false);
  assert.equal(duringSecond.restrictionDays, 7);
  assert.equal(duringSecond.nextRestrictionDays, 15);

  // Day 10 (after 7-day restriction ended, still within 15 days of Day 0 & Day 2): 3rd removal -> 15-day restriction
  const beforeThird = doc.getDeviceRemovalStatus(new Date(baseMs + 10 * DAY_MS));
  assert.equal(beforeThird.canRemoveDevice, true);
  assert.equal(beforeThird.removalsInLast15Days, 2);
  assert.equal(beforeThird.nextRestrictionDays, 15);

  const third = applySimulatedRemoval(doc, new Date(baseMs + 10 * DAY_MS));
  assert.equal(third.restrictionDays, 15);
  assert.equal(third.restrictedUntil.getTime(), baseMs + 25 * DAY_MS);

  // Day 20: still restricted (15-day)
  const duringThird = doc.getDeviceRemovalStatus(new Date(baseMs + 20 * DAY_MS));
  assert.equal(duringThird.canRemoveDevice, false);
  assert.equal(duringThird.restrictionDays, 15);

  // Day 25 (15-day restriction expired; Day 10 is now 15 days ago -> outside 15d window): resets to 1-day
  const afterThird = doc.getDeviceRemovalStatus(new Date(baseMs + 25 * DAY_MS));
  assert.equal(afterThird.canRemoveDevice, true);
  assert.equal(afterThird.removalsInLast15Days, 0);
  assert.equal(afterThird.nextRestrictionDays, 1);

  const fourth = applySimulatedRemoval(doc, new Date(baseMs + 25 * DAY_MS));
  assert.equal(fourth.restrictionDays, 1);
});

test("spaced removals outside 7 days but 3 within 15 days trigger 1d -> 1d -> 15d", () => {
  const baseMs = new Date("2026-07-01T00:00:00.000Z").getTime();
  const doc = makeAppUser();

  // Day 0: 1st removal -> 1 day
  assert.equal(applySimulatedRemoval(doc, new Date(baseMs)).restrictionDays, 1);

  // Day 8 (> 7 days after Day 0): only 1 removal in 7d -> 1 day restriction
  assert.equal(
    applySimulatedRemoval(doc, new Date(baseMs + 8 * DAY_MS)).restrictionDays,
    1
  );

  // Day 10: 3rd removal within 15 days (Day 0, Day 8, Day 10) -> 15-day restriction
  assert.equal(
    applySimulatedRemoval(doc, new Date(baseMs + 10 * DAY_MS)).restrictionDays,
    15
  );
});

test("legacy records with only lastDeviceRemovalAt preserve 24h cooldown and escalate to 7d within a week", () => {
  const baseMs = new Date("2026-08-01T00:00:00.000Z").getTime();
  const legacyDoc = makeAppUser({
    lastDeviceRemovalAt: new Date(baseMs),
    deviceRemovalRestrictedUntil: null,
    deviceRemovalRestrictionDays: 0,
    deviceRemovalHistory: [],
  });

  // 6 hours later: still restricted by legacy 24h fallback
  const locked = legacyDoc.getDeviceRemovalStatus(new Date(baseMs + 6 * 60 * 60 * 1000));
  assert.equal(locked.canRemoveDevice, false);
  assert.equal(locked.restrictionDays, 1);

  // 3 days later: allowed, and removing again counts as 2nd removal in 7 days -> 7-day restriction
  const unlocked = legacyDoc.getDeviceRemovalStatus(new Date(baseMs + 3 * DAY_MS));
  assert.equal(unlocked.canRemoveDevice, true);
  assert.equal(unlocked.nextRestrictionDays, 7);

  const next = applySimulatedRemoval(legacyDoc, new Date(baseMs + 3 * DAY_MS));
  assert.equal(next.restrictionDays, 7);
});

test("planService.updateUserPlan removes active device removal restriction on subscription or credit purchase", async () => {
  const now = new Date("2026-09-01T00:00:00.000Z");
  const userId = new mongoose.Types.ObjectId();
  const planId = new mongoose.Types.ObjectId();

  for (const planType of [PLAN_TYPES.SUBSCRIPTION, PLAN_TYPES.CREDIT]) {
    const appUser = makeAppUser({ userId });
    applySimulatedRemoval(appUser, new Date(now.getTime() - 10 * DAY_MS));
    applySimulatedRemoval(appUser, new Date(now.getTime() - 8 * DAY_MS));
    applySimulatedRemoval(appUser, new Date(now.getTime() - 1 * DAY_MS)); // 15-day restriction
    assert.equal(appUser.getDeviceRemovalStatus(now).canRemoveDevice, false);
    assert.equal(appUser.getDeviceRemovalStatus(now).restrictionDays, 15);

    let saved = false;
    appUser.save = async () => {
      saved = true;
      return appUser;
    };

    const origUserFind = User.findById;
    const origPlanFind = AppPricing.findById;
    const origAppUserFindOne = AppUser.findOne;

    try {
      User.findById = () => ({
        session: async () => ({ _id: userId, email: appUser.username, name: "Test User" }),
      });
      AppPricing.findById = () => ({
        session: async () => ({
          _id: planId,
          name: planType === PLAN_TYPES.SUBSCRIPTION ? "Pro Monthly" : "100 Credits",
          type: planType,
          planDuration: 30,
          credit: planType === PLAN_TYPES.CREDIT ? 100 : null,
          isActive: true,
        }),
      });
      AppUser.findOne = () => ({
        session: async () => appUser,
      });

      const ok = await planService.updateUserPlan(userId, planId);
      assert.equal(ok, true);
      assert.equal(saved, true);

      const status = appUser.getDeviceRemovalStatus(now);
      assert.equal(status.canRemoveDevice, true);
      assert.equal(status.restrictionDays, 0);
      assert.equal(status.lastDeviceRemovalAt, null);
      assert.equal(status.nextDeviceRemovalAt, null);
      assert.equal(status.removalsInLast15Days, 0);
      assert.equal(status.nextRestrictionDays, 1);
    } finally {
      User.findById = origUserFind;
      AppPricing.findById = origPlanFind;
      AppUser.findOne = origAppUserFindOne;
    }
  }
});

function invokeController(handler, req) {
  return new Promise((resolve) => {
    let statusCode = 200;
    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(body) {
        resolve({ statusCode, body, err: null });
        return this;
      },
    };
    handler(req, res, (err) => {
      resolve({ statusCode: err?.statusCode || 500, body: null, err });
    });
  });
}

test("manual admin updateAppUser (plan update) and addCredits remove device removal restriction", async () => {
  const now = new Date();
  const userId = new mongoose.Types.ObjectId();

  // 1. updateAppUser with plan update clears restriction
  const appDoc = makeAppUser({ userId });
  applySimulatedRemoval(appDoc, new Date(now.getTime() - 2 * DAY_MS));
  applySimulatedRemoval(appDoc, now); // 7-day restriction
  assert.equal(appDoc.getDeviceRemovalStatus(now).canRemoveDevice, false);
  assert.equal(appDoc.getDeviceRemovalStatus(now).restrictionDays, 7);

  appDoc.save = async () => appDoc;

  const origFindOne = AppUser.findOne;
  try {
    AppUser.findOne = async () => appDoc;

    // Updating only maxDevices should NOT remove restriction
    const maxDevicesRes = await invokeController(updateAppUser, {
      body: {
        userId: userId.toString(),
        maxDevices: 3,
      },
      user: { _id: new mongoose.Types.ObjectId(), role: "admin" },
    });
    assert.equal(maxDevicesRes.err, null);
    assert.equal(maxDevicesRes.body?.success, true);
    assert.equal(appDoc.getDeviceRemovalStatus(now).canRemoveDevice, false);
    assert.equal(appDoc.getDeviceRemovalStatus(now).restrictionDays, 7);

    // Manually updating plan removes restriction
    const planRes = await invokeController(updateAppUser, {
      body: {
        userId: userId.toString(),
        plan: PLAN_TYPES.SUBSCRIPTION,
        expiryDays: 30,
      },
      user: { _id: new mongoose.Types.ObjectId(), role: "admin" },
    });

    assert.equal(planRes.err, null);
    assert.equal(planRes.body?.success, true);
    const statusAfterPlan = appDoc.getDeviceRemovalStatus(now);
    assert.equal(statusAfterPlan.canRemoveDevice, true);
    assert.equal(statusAfterPlan.restrictionDays, 0);
    assert.equal(statusAfterPlan.nextRestrictionDays, 1);

    // 2. addCredits also clears restriction
    applySimulatedRemoval(appDoc, now); // 1-day restriction
    assert.equal(appDoc.getDeviceRemovalStatus(now).canRemoveDevice, false);

    const creditsRes = await invokeController(addCredits, {
      body: {
        userId: userId.toString(),
        credits: 50,
      },
      user: { _id: new mongoose.Types.ObjectId(), role: "admin" },
    });

    assert.equal(creditsRes.err, null);
    assert.equal(creditsRes.body?.success, true);
    const statusAfterCredits = appDoc.getDeviceRemovalStatus(now);
    assert.equal(statusAfterCredits.canRemoveDevice, true);
    assert.equal(statusAfterCredits.restrictionDays, 0);
  } finally {
    AppUser.findOne = origFindOne;
  }
});

test("removeDesktopDevice applies tiered restriction atomically and blocks during active restriction", async () => {
  const userId = new mongoose.Types.ObjectId();
  const baseNow = new Date();
  const priorRemoval = new Date(baseNow.getTime() - 2 * DAY_MS);

  const appDoc = makeAppUser({
    userId,
    devices: [
      {
        deviceId: "dev-1",
        deviceName: "Workstation",
        platform: "win32",
        firstLoginAt: priorRemoval,
        lastActiveAt: baseNow,
      },
    ],
    allowedDevices: ["dev-1"],
    lastDeviceRemovalAt: priorRemoval,
    deviceRemovalRestrictedUntil: new Date(priorRemoval.getTime() + 1 * DAY_MS),
    deviceRemovalRestrictionDays: 1,
    deviceRemovalHistory: [priorRemoval],
  });

  const origFindOne = AppUser.findOne;
  const origFindOneAndUpdate = AppUser.findOneAndUpdate;

  try {
    AppUser.findOne = async () => appDoc;
    let capturedUpdate = null;

    AppUser.findOneAndUpdate = async (_filter, update) => {
      capturedUpdate = update;
      return makeAppUser({
        _id: appDoc._id,
        userId,
        devices: update.$set.devices,
        allowedDevices: update.$set.allowedDevices,
        lastDeviceRemovalAt: update.$set.lastDeviceRemovalAt,
        deviceRemovalRestrictedUntil: update.$set.deviceRemovalRestrictedUntil,
        deviceRemovalRestrictionDays: update.$set.deviceRemovalRestrictionDays,
        deviceRemovalHistory: update.$set.deviceRemovalHistory,
      });
    };

    const removeRes = await invokeController(removeDesktopDevice, {
      user: { _id: userId },
      params: { deviceId: "dev-1" },
    });

    assert.equal(removeRes.err, null);
    assert.equal(removeRes.statusCode, 200);
    assert.equal(removeRes.body?.success, true);
    assert.equal(capturedUpdate.$set.deviceRemovalRestrictionDays, 7);
    assert.equal(removeRes.body?.data?.deviceRemoval?.canRemoveDevice, false);
    assert.equal(removeRes.body?.data?.deviceRemoval?.restrictionDays, 7);

    // Subsequent attempt while restricted returns 429 DEVICE_REMOVAL_RESTRICTED
    appDoc.lastDeviceRemovalAt = capturedUpdate.$set.lastDeviceRemovalAt;
    appDoc.deviceRemovalRestrictedUntil = capturedUpdate.$set.deviceRemovalRestrictedUntil;
    appDoc.deviceRemovalRestrictionDays = capturedUpdate.$set.deviceRemovalRestrictionDays;
    appDoc.deviceRemovalHistory = capturedUpdate.$set.deviceRemovalHistory;

    const blockedRes = await invokeController(removeDesktopDevice, {
      user: { _id: userId },
      params: { deviceId: "dev-1" },
    });

    assert.ok(blockedRes.err);
    assert.equal(blockedRes.err.statusCode, 429);
    assert.equal(blockedRes.err.code, "DEVICE_REMOVAL_RESTRICTED");
    assert.match(blockedRes.err.message, /about 7 days/);
  } finally {
    AppUser.findOne = origFindOne;
    AppUser.findOneAndUpdate = origFindOneAndUpdate;
  }
});

test("admin clearUserDeviceRemovalRestriction clears active restriction and history", async () => {
  assert.equal(clearDeviceRemovalRestrictionSchema.safeParse({}).success, false);
  assert.equal(
    clearDeviceRemovalRestrictionSchema.safeParse({ userId: "507f1f77bcf86cd799439011" })
      .success,
    true
  );

  const now = new Date();
  const userId = new mongoose.Types.ObjectId();
  const appDoc = makeAppUser({ userId });
  applySimulatedRemoval(appDoc, new Date(now.getTime() - 10 * DAY_MS));
  applySimulatedRemoval(appDoc, new Date(now.getTime() - 8 * DAY_MS));
  applySimulatedRemoval(appDoc, now); // 15-day restriction
  assert.equal(appDoc.getDeviceRemovalStatus(now).canRemoveDevice, false);
  assert.equal(appDoc.getDeviceRemovalStatus(now).restrictionDays, 15);

  let saved = false;
  appDoc.save = async () => {
    saved = true;
    return appDoc;
  };

  const origFindOne = AppUser.findOne;
  try {
    AppUser.findOne = async () => appDoc;

    const result = await invokeController(clearUserDeviceRemovalRestriction, {
      body: { userId: userId.toString() },
      user: { _id: new mongoose.Types.ObjectId(), role: "admin" },
    });

    assert.equal(result.err, null);
    assert.equal(result.statusCode, 200);
    assert.equal(result.body?.success, true);
    assert.equal(saved, true);
    assert.equal(result.body?.data?.deviceRemoval?.canRemoveDevice, true);
    assert.equal(result.body?.data?.deviceRemoval?.restrictionDays, 0);
    assert.equal(result.body?.data?.deviceRemoval?.removalsInLast15Days, 0);
    assert.equal(appDoc.getDeviceRemovalStatus(now).canRemoveDevice, true);
  } finally {
    AppUser.findOne = origFindOne;
  }
});
