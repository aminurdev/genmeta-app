import express from "express";
import {
  createAppUser,
  deleteAppUser,
  updateAppUser,
  validateAppUser,
  getAppUserStats,
  getAppDevices,
  removeAppDevice,
  updateAppUserStatus,
  resetDevice,
  clearUserDeviceRemovalRestriction,
  getGlobalDeviceSettings,
  resetAllUsersDevices,
  updateAllUsersDeviceLimit,
  updateUserDeviceLimit,
  getUserDetailsByAppUser,
  addCredits,
  processAppUsage,
} from "../controllers/appUser.controller.js";
import { authenticateAndVerifyAdmin } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  createAppUserSchema,
  updateAppUserSchema,
  addCreditsSchema,
  updateAppUserStatusSchema,
  resetDeviceSchema,
  clearDeviceRemovalRestrictionSchema,
  resetAllUsersDevicesSchema,
  updateAllUsersDeviceLimitSchema,
  updateUserDeviceLimitSchema,
} from "../validations/index.js";

const router = express.Router();

/* -------------------------------------------------------------------------- */
/*                             App User Endpoints                             */
/* -------------------------------------------------------------------------- */
router.post("/appuser/create", authenticateAndVerifyAdmin, validate(createAppUserSchema), createAppUser);
router.put("/appuser/update", authenticateAndVerifyAdmin, validate(updateAppUserSchema), updateAppUser);
router.delete("/appuser/delete/:identifier", authenticateAndVerifyAdmin, deleteAppUser);
router.put("/appuser/reset-device", authenticateAndVerifyAdmin, validate(resetDeviceSchema), resetDevice);
router.put(
  "/appuser/clear-device-restriction",
  authenticateAndVerifyAdmin,
  validate(clearDeviceRemovalRestrictionSchema),
  clearUserDeviceRemovalRestriction
);
router.get("/appuser/device-settings", authenticateAndVerifyAdmin, getGlobalDeviceSettings);
router.put(
  "/appuser/reset-all-devices",
  authenticateAndVerifyAdmin,
  validate(resetAllUsersDevicesSchema),
  resetAllUsersDevices
);
router.put(
  "/appuser/device-limit",
  authenticateAndVerifyAdmin,
  validate(updateAllUsersDeviceLimitSchema),
  updateAllUsersDeviceLimit
);
router.put(
  "/appuser/user-device-limit",
  authenticateAndVerifyAdmin,
  validate(updateUserDeviceLimitSchema),
  updateUserDeviceLimit
);
router.put("/appuser/update-status", authenticateAndVerifyAdmin, validate(updateAppUserStatusSchema), updateAppUserStatus);
router.put("/appuser/add-credits", authenticateAndVerifyAdmin, validate(addCreditsSchema), addCredits);
router.get("/appuser/user/details/:userId", authenticateAndVerifyAdmin, getUserDetailsByAppUser);

router.post("/appuser/validate", validateAppUser);
router.get("/appuser/stats", getAppUserStats);
router.get("/appuser/devices", getAppDevices);
router.delete("/appuser/devices/:deviceId", removeAppDevice);
router.post("/appuser/uses", processAppUsage);
router.post("/appuser/usage", processAppUsage);

/* -------------------------------------------------------------------------- */
/*                       Direct /api/v1/app/* Endpoints                       */
/* -------------------------------------------------------------------------- */
router.post("/create", authenticateAndVerifyAdmin, validate(createAppUserSchema), createAppUser);
router.put("/update", authenticateAndVerifyAdmin, validate(updateAppUserSchema), updateAppUser);
router.delete("/delete/:identifier", authenticateAndVerifyAdmin, deleteAppUser);
router.put("/reset-device", authenticateAndVerifyAdmin, validate(resetDeviceSchema), resetDevice);
router.put(
  "/clear-device-restriction",
  authenticateAndVerifyAdmin,
  validate(clearDeviceRemovalRestrictionSchema),
  clearUserDeviceRemovalRestriction
);
router.get("/device-settings", authenticateAndVerifyAdmin, getGlobalDeviceSettings);
router.put(
  "/reset-all-devices",
  authenticateAndVerifyAdmin,
  validate(resetAllUsersDevicesSchema),
  resetAllUsersDevices
);
router.put(
  "/device-limit",
  authenticateAndVerifyAdmin,
  validate(updateAllUsersDeviceLimitSchema),
  updateAllUsersDeviceLimit
);
router.put(
  "/user-device-limit",
  authenticateAndVerifyAdmin,
  validate(updateUserDeviceLimitSchema),
  updateUserDeviceLimit
);
router.put("/update-status", authenticateAndVerifyAdmin, validate(updateAppUserStatusSchema), updateAppUserStatus);
router.put("/add-credits", authenticateAndVerifyAdmin, validate(addCreditsSchema), addCredits);
router.get("/user/details/:userId", authenticateAndVerifyAdmin, getUserDetailsByAppUser);

router.post("/validate", validateAppUser);
router.get("/stats", getAppUserStats);
router.get("/devices", getAppDevices);
router.delete("/devices/:deviceId", removeAppDevice);
router.post("/uses", processAppUsage);
router.post("/usage", processAppUsage);

export default router;
