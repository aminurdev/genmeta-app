import crypto from "crypto";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import mongoose from "mongoose";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "../.env") });

const FAKE_DEVICE_PREFIX = "fake-device-";

const DEVICE_PRESETS = [
  {
    deviceName: "Fake-Windows-Desktop-Test",
    platform: "win32",
    osVersion: "Windows_NT 10.0.22631",
    arch: "x64",
    cpuModel: "Intel(R) Core(TM) i7-13700K CPU @ 3.40GHz",
    ipAddress: "192.168.1.101",
  },
  {
    deviceName: "Fake-MacBook-Pro-Test",
    platform: "darwin",
    osVersion: "Darwin 24.1.0",
    arch: "arm64",
    cpuModel: "Apple M3 Pro",
    ipAddress: "192.168.1.102",
  },
  {
    deviceName: "Fake-Linux-Workstation-Test",
    platform: "linux",
    osVersion: "Linux 6.8.0-45-generic",
    arch: "x64",
    cpuModel: "AMD Ryzen 9 7950X 16-Core Processor",
    ipAddress: "192.168.1.103",
  },
];

function printUsage() {
  console.log(`
Create / manage fake login devices on an AppUser for testing.

Usage:
  node scripts/create-fake-device.js --email <email> [options]
  node scripts/create-fake-device.js --key <appUserKey> [options]
  node scripts/create-fake-device.js --userId <mongoObjectId> [options]

Target (one required):
  --email, --username <email>   Find AppUser by email / username
  --key <appUserKey>            Find AppUser by app user key
  --userId <objectId>           Find AppUser by User _id

Options:
  --count <n>                   Number of fake devices to create (default: 1)
  --name <deviceName>           Custom device name (default: preset test name)
  --platform <win32|darwin|linux>  Override device platform
  --ip <ipAddress>              Override IP address
  --app-version <version>       App version string (default: MINIMUM_REQUIRED_APP_VERSION or "3.0.0")
  --force                       Bypass maxDevices limit when adding fake devices
  --list                        Only list current devices (no changes)
  --remove <deviceId>           Remove a specific device by deviceId
  --remove-fake                 Remove all fake devices (deviceId starting with "${FAKE_DEVICE_PREFIX}")
  --reset-cooldown              Clear lastDeviceRemovalAt cooldown
  -h, --help                    Show this help message

Examples:
  node scripts/create-fake-device.js --email user@example.com
  node scripts/create-fake-device.js --email user@example.com --count 2 --force
  node scripts/create-fake-device.js --email user@example.com --name "QA-Laptop-01" --platform darwin
  node scripts/create-fake-device.js --email user@example.com --list
  node scripts/create-fake-device.js --email user@example.com --remove-fake --reset-cooldown
`);
}

function parseArgs(argv) {
  const args = {
    email: null,
    key: null,
    userId: null,
    count: 1,
    name: null,
    platform: null,
    ip: null,
    appVersion: process.env.MINIMUM_REQUIRED_APP_VERSION || "3.0.0",
    force: false,
    list: false,
    remove: null,
    removeFake: false,
    resetCooldown: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    const next = argv[i + 1];

    switch (token) {
      case "-h":
      case "--help":
        args.help = true;
        break;
      case "--email":
      case "--username":
        args.email = next;
        i++;
        break;
      case "--key":
        args.key = next;
        i++;
        break;
      case "--userId":
        args.userId = next;
        i++;
        break;
      case "--count":
        args.count = Math.max(1, parseInt(next, 10) || 1);
        i++;
        break;
      case "--name":
        args.name = next;
        i++;
        break;
      case "--platform":
        args.platform = next;
        i++;
        break;
      case "--ip":
        args.ip = next;
        i++;
        break;
      case "--app-version":
        args.appVersion = next;
        i++;
        break;
      case "--force":
        args.force = true;
        break;
      case "--list":
        args.list = true;
        break;
      case "--remove":
        args.remove = next;
        i++;
        break;
      case "--remove-fake":
        args.removeFake = true;
        break;
      case "--reset-cooldown":
        args.resetCooldown = true;
        break;
      default:
        console.warn(`Ignoring unknown argument: ${token}`);
        break;
    }
  }

  return args;
}

function buildFakeDevice(index, options) {
  const preset = DEVICE_PRESETS[index % DEVICE_PRESETS.length];
  const shortId = crypto.randomBytes(4).toString("hex");
  const deviceId = `${FAKE_DEVICE_PREFIX}${crypto.randomUUID()}`;
  const fingerprint = crypto
    .createHash("sha256")
    .update(`fake-fingerprint|${deviceId}|${Date.now()}|${index}`)
    .digest("hex");

  const baseName = options.name
    ? options.count > 1
      ? `${options.name}-${index + 1}`
      : options.name
    : `${preset.deviceName}-${shortId}`;

  return {
    deviceId,
    fingerprint,
    deviceName: baseName,
    platform: options.platform || preset.platform,
    osVersion: preset.osVersion,
    arch: preset.arch,
    cpuModel: preset.cpuModel,
    appVersion: options.appVersion,
    ipAddress: options.ip || preset.ipAddress,
    firstLoginAt: new Date(),
    lastActiveAt: new Date(),
  };
}

async function resolveAppUser(AppUser, { email, key, userId }) {
  if (key) {
    return AppUser.findOne({ key: key.trim() });
  }

  if (userId) {
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      throw new Error(`Invalid userId: ${userId}`);
    }
    return AppUser.findOne({ userId });
  }

  if (email) {
    const normalized = email.toLowerCase().trim();
    let appUser = await AppUser.findOne({ username: normalized });
    if (!appUser) {
      const user = await mongoose.connection.db
        .collection("users")
        .findOne({ email: normalized });
      if (user) {
        appUser = await AppUser.findOne({ userId: user._id });
      }
    }
    return appUser;
  }

  return null;
}

function printDevicesTable(appUser) {
  const devices = appUser.getFormattedDevices();
  console.log(
    `\nRegistered devices for ${appUser.username} (${devices.length}/${appUser.maxDevices || 2} max):`
  );
  if (devices.length === 0) {
    console.log("  (no devices registered)");
    return;
  }

  devices.forEach((d, idx) => {
    const isFake = d.deviceId.startsWith(FAKE_DEVICE_PREFIX);
    const tag = isFake ? "[FAKE]" : "[REAL]";
    console.log(
      `  ${idx + 1}. ${tag} ${d.deviceName} (${d.platform}/${d.arch || "?"})`
    );
    console.log(`     deviceId:     ${d.deviceId}`);
    console.log(`     fingerprint:  ${d.fingerprint || "none"}`);
    console.log(`     appVersion:   ${d.appVersion || "unknown"} | ip: ${d.ipAddress || "unknown"}`);
    console.log(
      `     lastActiveAt: ${d.lastActiveAt ? new Date(d.lastActiveAt).toISOString() : "N/A"}`
    );
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help || (!args.email && !args.key && !args.userId)) {
    printUsage();
    process.exit(args.help ? 0 : 1);
  }

  const mongoUri = process.env.MONGODB_URI;
  const dbName = process.env.DB_NAME;

  if (!mongoUri) {
    console.error("Error: MONGODB_URI is not set in web/server/.env");
    process.exit(1);
  }

  const { AppUser } = await import("../src/models/appUser.model.js");

  await mongoose.connect(mongoUri, dbName ? { dbName } : undefined);
  console.log(
    `Connected to MongoDB (${mongoose.connection.host}/${mongoose.connection.name})`
  );

  try {
    const appUser = await resolveAppUser(AppUser, args);
    if (!appUser) {
      console.error("Error: AppUser not found for the provided target.");
      process.exitCode = 1;
      return;
    }

    appUser.syncDevicesList();

    if (args.list) {
      printDevicesTable(appUser);
      return;
    }

    let modified = false;

    if (args.resetCooldown) {
      if (typeof appUser.clearDeviceRemovalRestriction === "function") {
        appUser.clearDeviceRemovalRestriction();
      } else {
        appUser.lastDeviceRemovalAt = null;
        appUser.deviceRemovalRestrictedUntil = null;
        appUser.deviceRemovalRestrictionDays = 0;
        appUser.deviceRemovalHistory = [];
      }
      modified = true;
      console.log("Cleared device removal restriction and history.");
    }

    if (args.remove) {
      const removed = appUser.removeDevice(args.remove.trim());
      if (removed) {
        modified = true;
        console.log(`Removed device: ${args.remove.trim()}`);
      } else {
        console.warn(`Device not found: ${args.remove.trim()}`);
      }
    }

    if (args.removeFake) {
      const before = appUser.devices.length;
      appUser.devices = appUser.devices.filter(
        (d) => !String(d.deviceId || "").startsWith(FAKE_DEVICE_PREFIX)
      );
      appUser.allowedDevices = appUser.devices.map((d) => d.deviceId);
      appUser.markModified("devices");
      appUser.markModified("allowedDevices");
      const removedCount = before - appUser.devices.length;
      if (removedCount > 0) {
        modified = true;
      }
      console.log(`Removed ${removedCount} fake device(s).`);
    }

    const shouldCreateFake =
      !args.remove && !args.removeFake && !args.resetCooldown;

    if (shouldCreateFake) {
      const created = [];

      for (let i = 0; i < args.count; i++) {
        const fakeDevice = buildFakeDevice(i, args);

        if (args.force) {
          appUser.devices.push(fakeDevice);
          appUser.allowedDevices = appUser.devices.map((d) => d.deviceId);
          appUser.markModified("devices");
          appUser.markModified("allowedDevices");
          created.push(fakeDevice);
          modified = true;
        } else {
          const result = appUser.registerOrUpdateDevice(fakeDevice);
          if (!result.allowed) {
            console.error(
              `Cannot add fake device #${i + 1}: ${result.code} (${appUser.devices.length}/${result.maxDevices} slots used).`
            );
            console.error(
              "Re-run with --force to bypass maxDevices, or use --remove / --remove-fake first."
            );
            break;
          }
          created.push(fakeDevice);
          modified = true;
        }
      }

      if (created.length > 0) {
        console.log(`Added ${created.length} fake device(s):`);
        for (const d of created) {
          console.log(`  + ${d.deviceName} (${d.deviceId})`);
        }
      }
    }

    if (modified) {
      await appUser.save();
      console.log("Saved changes to MongoDB.");
    }

    printDevicesTable(appUser);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error("Failed:", err.message || err);
  process.exit(1);
});
