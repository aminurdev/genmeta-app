import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

process.env.NODE_ENV = "test";
process.env.GEMINI_ENCODER_KEY ||= "test-encoder-key";
process.env.SESSION_SECRET ||= "test-session-secret";
process.env.ACCESS_TOKEN_SECRET ||= "test-access-secret";
process.env.REFRESH_TOKEN_SECRET ||= "test-refresh-secret";
process.env.EMAIL_VERIFY_TOKEN_SECRET ||= "test-email-verify-secret";

const { FREE_PLAN_CREDITS, PLAN_TYPES } = await import("../src/constants/index.js");
const { AppUser } = await import("../src/models/appUser.model.js");
const {
  hasPriorAppLogin,
  applyFirstAppLoginBonus, 
} = await import("../src/controllers/appUser.controller.js");

function makeFreeAppUser(overrides = {}) {
  return new AppUser({
    userId: new mongoose.Types.ObjectId(),
    username: `user-${new mongoose.Types.ObjectId()}@example.com`,
    key: `key-${new mongoose.Types.ObjectId()}`,
    plan: { type: PLAN_TYPES.FREE, name: "Free Tier" },
    credit: FREE_PLAN_CREDITS.DAILY_REFRESH,
    isActive: true,
    status: "active",
    lastCreditRefresh: "2020-01-01",
    ...overrides,
  });
}

test("FREE_PLAN_CREDITS defines 5 daily refresh and 10 first app login credits", () => {
  assert.equal(FREE_PLAN_CREDITS.DAILY_REFRESH, 5);
  assert.equal(FREE_PLAN_CREDITS.FIRST_APP_LOGIN, 10);
});

test("hasPriorAppLogin distinguishes brand-new web users from returning/legacy app users", () => {
  const brandNew = makeFreeAppUser();
  assert.equal(hasPriorAppLogin(brandNew), false);

  assert.equal(hasPriorAppLogin(makeFreeAppUser({ firstAppLoginAt: new Date() })), true);
  assert.equal(hasPriorAppLogin(makeFreeAppUser({ firstAppLoginBonusGranted: true })), true);
  assert.equal(
    hasPriorAppLogin(
      makeFreeAppUser({
        devices: [{ deviceId: "dev-1", firstLoginAt: new Date(), lastActiveAt: new Date() }],
      })
    ),
    true
  );
  assert.equal(hasPriorAppLogin(makeFreeAppUser({ allowedDevices: ["dev-1"] })), true);
  assert.equal(hasPriorAppLogin(makeFreeAppUser({ totalProcess: 1 })), true);
  assert.equal(hasPriorAppLogin(makeFreeAppUser({ lastDeviceRemovalAt: new Date() })), true);
});

test("applyFirstAppLoginBonus grants 10 free credits atomically on first app login for free users", async () => {
  const doc = makeFreeAppUser({ credit: 5 });
  const now = new Date("2026-12-18T12:00:00.000Z");
  let capturedFilter = null;
  let capturedUpdate = null;

  const originalFindOneAndUpdate = AppUser.findOneAndUpdate;
  try {
    AppUser.findOneAndUpdate = async (filter, update) => {
      capturedFilter = filter;
      capturedUpdate = update;
      const updated = makeFreeAppUser({
        _id: doc._id,
        userId: doc.userId,
        username: doc.username,
        key: doc.key,
        credit: Math.max(doc.credit, update.$max.credit),
        firstAppLoginAt: update.$set.firstAppLoginAt,
        firstAppLoginBonusGranted: update.$set.firstAppLoginBonusGranted,
        lastCreditRefresh: update.$set.lastCreditRefresh,
      });
      return updated;
    };

    const result = await applyFirstAppLoginBonus(doc, {
      hadPriorAppLogin: false,
      now,
    });

    assert.equal(result.bonusGranted, true);
    assert.equal(result.appUserDoc.credit, 10);
    assert.equal(result.appUserDoc.firstAppLoginBonusGranted, true);
    assert.equal(result.appUserDoc.firstAppLoginAt.toISOString(), now.toISOString());
    assert.equal(result.appUserDoc.lastCreditRefresh, "2026-12-18");
    assert.equal(capturedFilter.firstAppLoginAt, null);
    assert.deepEqual(capturedFilter.firstAppLoginBonusGranted, { $ne: true });
    assert.equal(capturedUpdate.$max.credit, 10);
  } finally {
    AppUser.findOneAndUpdate = originalFindOneAndUpdate;
  }
});

test("applyFirstAppLoginBonus preserves higher free credit balances via $max", async () => {
  const doc = makeFreeAppUser({ credit: 25 });
  const now = new Date("2026-12-18T12:00:00.000Z");

  const originalFindOneAndUpdate = AppUser.findOneAndUpdate;
  try {
    AppUser.findOneAndUpdate = async (_filter, update) => {
      return makeFreeAppUser({
        _id: doc._id,
        credit: Math.max(doc.credit, update.$max.credit),
        firstAppLoginAt: update.$set.firstAppLoginAt,
        firstAppLoginBonusGranted: update.$set.firstAppLoginBonusGranted,
        lastCreditRefresh: update.$set.lastCreditRefresh,
      });
    };

    const result = await applyFirstAppLoginBonus(doc, {
      hadPriorAppLogin: false,
      now,
    });

    assert.equal(result.bonusGranted, true);
    assert.equal(result.appUserDoc.credit, 25);
  } finally {
    AppUser.findOneAndUpdate = originalFindOneAndUpdate;
  }
});

test("applyFirstAppLoginBonus does not grant bonus to returning or paid users", async () => {
  const originalFindOneAndUpdate = AppUser.findOneAndUpdate;
  let calls = [];

  try {
    AppUser.findOneAndUpdate = async (filter, update) => {
      calls.push({ filter, update });
      return null;
    };

    // Returning user with already recorded firstAppLoginAt -> no DB update at all
    const returningDoc = makeFreeAppUser({
      credit: 3,
      firstAppLoginAt: new Date("2026-12-01T00:00:00.000Z"),
      firstAppLoginBonusGranted: true,
    });
    const returningRes = await applyFirstAppLoginBonus(returningDoc, {
      hadPriorAppLogin: true,
    });
    assert.equal(returningRes.bonusGranted, false);
    assert.equal(returningRes.appUserDoc.credit, 3);
    assert.equal(calls.length, 0);

    // Legacy user with device but no firstAppLoginAt -> backfills firstAppLoginAt, no credit change
    const legacyDeviceDate = new Date("2026-11-15T10:00:00.000Z");
    const legacyDoc = makeFreeAppUser({
      credit: 4,
      devices: [{ deviceId: "legacy-1", firstLoginAt: legacyDeviceDate, lastActiveAt: legacyDeviceDate }],
    });
    const legacyRes = await applyFirstAppLoginBonus(legacyDoc, {
      hadPriorAppLogin: true,
    });
    assert.equal(legacyRes.bonusGranted, false);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].update.$max, undefined);
    assert.equal(calls[0].update.$set.firstAppLoginAt.toISOString(), legacyDeviceDate.toISOString());

    // Paid credit user on first app login -> records firstAppLoginAt without changing credit
    calls = [];
    const paidDoc = makeFreeAppUser({
      plan: { type: PLAN_TYPES.CREDIT, name: "Pro 500" },
      credit: 500,
    });
    const paidRes = await applyFirstAppLoginBonus(paidDoc, {
      hadPriorAppLogin: false,
    });
    assert.equal(paidRes.bonusGranted, false);
    assert.equal(paidRes.appUserDoc.credit, 500);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].update.$max, undefined);
    assert.ok(calls[0].update.$set.firstAppLoginAt instanceof Date);
  } finally {
    AppUser.findOneAndUpdate = originalFindOneAndUpdate;
  }
});

test("refreshDailyCredits and getPlanStatus never lower free credits above 5 and still refill below 5", () => {
  const today = new Date().toISOString().split("T")[0];

  // User with 10 free credits from first login on a previous day
  const tenCreditUser = makeFreeAppUser({ credit: 10, lastCreditRefresh: "2020-01-01" });
  assert.equal(tenCreditUser.getPlanStatus().needsRefresh, false);
  tenCreditUser.refreshDailyCredits();
  assert.equal(tenCreditUser.credit, 10);
  assert.equal(tenCreditUser.lastCreditRefresh, today);

  // User with 7 free credits on a previous day
  const sevenCreditUser = makeFreeAppUser({ credit: 7, lastCreditRefresh: "2020-01-01" });
  assert.equal(sevenCreditUser.getPlanStatus().needsRefresh, false);
  sevenCreditUser.refreshDailyCredits();
  assert.equal(sevenCreditUser.credit, 7);
  assert.equal(sevenCreditUser.lastCreditRefresh, today);

  // Spending down from 7 to 3 on the same day after refreshDailyCredits ran does NOT immediately refill to 5
  sevenCreditUser.credit = 3;
  assert.equal(sevenCreditUser.calculateCredit(), 3);

  // User with 4 free credits on a previous day gets topped up to 5
  const fourCreditUser = makeFreeAppUser({ credit: 4, lastCreditRefresh: "2020-01-01" });
  assert.equal(fourCreditUser.getPlanStatus().needsRefresh, true);
  fourCreditUser.refreshDailyCredits();
  assert.equal(fourCreditUser.credit, 5);
  assert.equal(fourCreditUser.lastCreditRefresh, today);

  // User with 0 free credits on a previous day gets topped up to 5
  const zeroCreditUser = makeFreeAppUser({ credit: 0, lastCreditRefresh: "2020-01-01" });
  zeroCreditUser.refreshDailyCredits();
  assert.equal(zeroCreditUser.credit, 5);
  assert.equal(zeroCreditUser.lastCreditRefresh, today);
});

test("performDailyMaintenance only refreshes free users with credit < 5 and never lowers credits > 5", async () => {
  const originalFind = AppUser.find;
  const queries = [];
  let savedLow = false;
  let savedHigh = false;

  const lowCreditUser = makeFreeAppUser({ credit: 2, lastCreditRefresh: "2020-01-01" });
  lowCreditUser.save = async function () {
    savedLow = true;
    return this;
  };

  // Even if a >5 credit user were ever returned, maintenance must skip reducing it
  const highCreditUser = makeFreeAppUser({ credit: 10, lastCreditRefresh: "2020-01-01" });
  highCreditUser.save = async function () {
    savedHigh = true;
    return this;
  };

  try {
    let callIdx = 0;
    AppUser.find = async (query) => {
      queries.push(query);
      callIdx++;
      if (callIdx === 1) {
        return [lowCreditUser, highCreditUser];
      }
      return [];
    };

    const result = await AppUser.performDailyMaintenance();

    assert.equal(result.success, true);
    assert.equal(result.freeUsersRefreshed, 1);
    assert.deepEqual(queries[0].credit, { $lt: 5 });
    assert.equal(lowCreditUser.credit, 5);
    assert.equal(savedLow, true);
    assert.equal(highCreditUser.credit, 10);
    assert.equal(savedHigh, false);
  } finally {
    AppUser.find = originalFind;
  }
});

test("downgradeToPlan preserves > 5 credits when already on FREE, and resets expired paid plans to 5", () => {
  const freeUser = makeFreeAppUser({ credit: 10 });
  freeUser.downgradeToPlan(PLAN_TYPES.FREE, "manual");
  assert.equal(freeUser.credit, 10);

  const subUser = makeFreeAppUser({
    plan: { type: PLAN_TYPES.SUBSCRIPTION, name: "Monthly" },
    credit: Infinity,
  });
  subUser.downgradeToPlan(PLAN_TYPES.FREE, "subscription_expired");
  assert.equal(subUser.credit, 5);
});
