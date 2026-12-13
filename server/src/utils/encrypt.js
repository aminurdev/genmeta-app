import crypto from "crypto";
import config from "../config/index.js";

const ALGORITHM = "aes-256-cbc";
const GCM_ALGORITHM = "aes-256-gcm";
const ENVELOPE_VERSION = "v2";
const VAULT_HKDF_INFO = Buffer.from("genmeta-credit-vault-v2", "utf8");
const UNLOCK_TTL_MS = 60 * 1000;
const HEX_16_BYTES_RE = /^[0-9a-f]{32}$/i;
const HEX_12_BYTES_RE = /^[0-9a-f]{24}$/i;

const getKey = () => {
  const secret = config.encoderKey;
  if (!secret) {
    throw new Error("GEMINI_ENCODER_KEY is not defined in environment variables");
  }
  return crypto.createHash("sha256").update(String(secret)).digest(); // exactly 32 bytes
};

/**
 * Encrypt plain text using AES-256-CBC
 * @param {string} text
 * @returns {string} iv:ciphertext (hex encoded)
 */
export function encrypt(text) {
  if (!text) return "";
  try {
    const key = getKey();
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    const encrypted = Buffer.concat([cipher.update(String(text), "utf8"), cipher.final()]);
    return `${iv.toString("hex")}:${encrypted.toString("hex")}`;
  } catch (error) {
    console.error("Encryption failed:", error.message);
    throw new Error("Failed to encrypt data");
  }
}

/**
 * Decrypt cipher text using AES-256-CBC
 * @param {string} encryptedText iv:ciphertext (hex encoded)
 * @returns {string} decrypted plain text
 */
export function decrypt(encryptedText) {
  if (!encryptedText) return "";
  try {
    const parts = encryptedText.split(":");
    if (parts.length !== 2) {
      // If it's already plain text (or not formatted as iv:hex)
      return encryptedText;
    }
    const [ivHex, encryptedHex] = parts;
    const iv = Buffer.from(ivHex, "hex");
    const encrypted = Buffer.from(encryptedHex, "hex");
    const key = getKey();
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString("utf8");
  } catch (error) {
    console.error("Decryption failed:", error.message);
    // If decryption fails, return as-is rather than crashing
    return encryptedText;
  }
}

/**
 * Validate/normalize an AI API key before sending it to the desktop client.
 * - Plaintext keys are encrypted with the active encoderKey.
 * - Encrypted `iv:ciphertext` values are verified against the active encoderKey;
 *   returns null and logs a warning if decryption fails.
 * @param {string | null | undefined} rawKey
 * @returns {string | null}
 */
export function resolveAiApiKeyForClient(rawKey) {
  if (!rawKey || typeof rawKey !== "string") return null;
  const trimmed = rawKey.trim();
  if (!trimmed) return null;

  if (!trimmed.includes(":")) {
    return encrypt(trimmed);
  }

  try {
    const parts = trimmed.split(":");
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      return null;
    }
    const [ivHex, encryptedHex] = parts;
    const iv = Buffer.from(ivHex, "hex");
    const encrypted = Buffer.from(encryptedHex, "hex");
    const key = getKey();
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()])
      .toString("utf8")
      .trim();
    return decrypted ? trimmed : null;
  } catch (error) {
    console.warn(
      "Stored AiAPI key cannot be decrypted with current GEMINI_ENCODER_KEY; please re-save it in the admin panel:",
      error.message
    );
    return null;
  }
}

/**
 * Strictly decrypt a stored AiAPI key for internal server use only.
 * Returns null if missing or undecryptable (never falls back to returning ciphertext).
 * @param {string | null | undefined} rawKey
 * @returns {string | null}
 */
export function decryptStoredAiApiKey(rawKey) {
  if (!rawKey || typeof rawKey !== "string") return null;
  const trimmed = rawKey.trim();
  if (!trimmed) return null;

  if (!trimmed.includes(":")) {
    return trimmed;
  }

  try {
    const parts = trimmed.split(":");
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      return null;
    }
    const [ivHex, encryptedHex] = parts;
    const iv = Buffer.from(ivHex, "hex");
    const encrypted = Buffer.from(encryptedHex, "hex");
    const key = getKey();
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()])
      .toString("utf8")
      .trim();
    return decrypted || null;
  } catch (error) {
    console.warn(
      "Stored AiAPI key cannot be decrypted with current GEMINI_ENCODER_KEY:",
      error.message
    );
    return null;
  }
}

function normalizeBindingId(value, fallback = "unbound") {
  const str = value !== undefined && value !== null ? String(value).trim() : "";
  return str || fallback;
}

function deriveVaultKey({ appUserId, deviceId, keyDocId, salt }) {
  const masterSecret = config.encoderKey;
  if (!masterSecret) {
    throw new Error("GEMINI_ENCODER_KEY is not defined in environment variables");
  }
  const normalizedUser = normalizeBindingId(appUserId);
  const normalizedDevice = normalizeBindingId(deviceId);
  const normalizedKeyId = normalizeBindingId(keyDocId);

  const ikm = crypto
    .createHmac("sha256", String(masterSecret))
    .update(`${normalizedUser}:${normalizedDevice}:${normalizedKeyId}`)
    .digest();

  try {
    const derived = crypto.hkdfSync(
      "sha256",
      ikm,
      Buffer.from(salt, "hex"),
      VAULT_HKDF_INFO,
      32
    );
    return Buffer.from(derived);
  } finally {
    ikm.fill(0);
  }
}

/**
 * Parse and validate non-sensitive metadata (keyId, salt) from a v2 encrypted key envelope.
 * Envelope format: `v2:<keyId>:<saltHex>:<ivHex>:<tagHex>:<ciphertextHex>`
 */
export function parseKeyEnvelopeMeta(input) {
  if (!input) return null;

  if (typeof input === "object" && !Array.isArray(input)) {
    const keyId = typeof input.keyId === "string" ? input.keyId.trim() : "";
    const salt = typeof input.salt === "string" ? input.salt.trim().toLowerCase() : "";
    if (!keyId || !HEX_16_BYTES_RE.test(salt)) return null;
    return { keyId, salt };
  }

  if (typeof input !== "string") return null;
  const parts = input.trim().split(":");
  if (parts.length !== 6 || parts[0] !== ENVELOPE_VERSION) return null;
  const [, keyId, salt, iv, tag, ciphertext] = parts;
  if (
    !keyId ||
    !HEX_16_BYTES_RE.test(salt) ||
    !HEX_12_BYTES_RE.test(iv) ||
    !HEX_16_BYTES_RE.test(tag) ||
    !ciphertext
  ) {
    return null;
  }
  return { keyId, salt: salt.toLowerCase() };
}

/**
 * Stage 1 (Login / Stats): Create a per-user, per-device AES-256-GCM encrypted key envelope.
 * The client stores ONLY this opaque blob; it CANNOT be decrypted without a Stage 2 server unlock.
 */
export function createEncryptedKeyEnvelope({
  rawStoredKey,
  keyDocId,
  appUserId,
  deviceId,
}) {
  const plaintext = decryptStoredAiApiKey(rawStoredKey);
  if (!plaintext) return null;

  const normalizedUser = normalizeBindingId(appUserId);
  const normalizedDevice = normalizeBindingId(deviceId);
  const normalizedKeyId = normalizeBindingId(keyDocId);
  const salt = crypto.randomBytes(16).toString("hex");
  const iv = crypto.randomBytes(12);
  const vaultKey = deriveVaultKey({
    appUserId: normalizedUser,
    deviceId: normalizedDevice,
    keyDocId: normalizedKeyId,
    salt,
  });

  try {
    const aad = Buffer.from(
      `${ENVELOPE_VERSION}:${normalizedUser}:${normalizedDevice}:${normalizedKeyId}:${salt}`,
      "utf8"
    );
    const cipher = crypto.createCipheriv(GCM_ALGORITHM, vaultKey, iv);
    cipher.setAAD(aad);
    const encrypted = Buffer.concat([
      cipher.update(plaintext, "utf8"),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();
    const envelope = [
      ENVELOPE_VERSION,
      normalizedKeyId,
      salt,
      iv.toString("hex"),
      tag.toString("hex"),
      encrypted.toString("hex"),
    ].join(":");

    return {
      envelope,
      keyId: normalizedKeyId,
      salt,
      vaultKey: Buffer.from(vaultKey),
    };
  } finally {
    vaultKey.fill(0);
  }
}

/**
 * Stage 2 (Validate / Generate): Wrap the per-envelope vault key using a one-time
 * ephemeral X25519 ECDH shared secret + HKDF-SHA256 + AES-256-GCM.
 *
 * - `config.encoderKey` NEVER leaves the server.
 * - Even capturing both Stage 1 and Stage 2 HTTP responses is useless without the
 *   ephemeral X25519 private key held solely in the desktop main process's RAM.
 */
export function createEphemeralUnlockPayload({
  rawStoredKey,
  keyDocId,
  appUserId,
  deviceId,
  clientPublicKey,
  keyEnvelopeMeta = null,
}) {
  if (!clientPublicKey || typeof clientPublicKey !== "string") {
    return null;
  }

  let clientPubKeyObj;
  try {
    const pubDer = Buffer.from(clientPublicKey.trim(), "base64");
    clientPubKeyObj = crypto.createPublicKey({
      key: pubDer,
      format: "der",
      type: "spki",
    });
    if (clientPubKeyObj.asymmetricKeyType !== "x25519") {
      return null;
    }
  } catch {
    return null;
  }

  const normalizedUser = normalizeBindingId(appUserId);
  const normalizedDevice = normalizeBindingId(deviceId);
  const normalizedKeyId = normalizeBindingId(keyDocId);

  const parsedMeta = parseKeyEnvelopeMeta(keyEnvelopeMeta);
  let vaultKey = null;
  let salt = null;
  let refreshedEnvelope = null;

  try {
    if (parsedMeta && parsedMeta.keyId === normalizedKeyId) {
      // Verify the active key is still decryptable before issuing an unlock key
      if (!decryptStoredAiApiKey(rawStoredKey)) return null;
      salt = parsedMeta.salt;
      vaultKey = deriveVaultKey({
        appUserId: normalizedUser,
        deviceId: normalizedDevice,
        keyDocId: normalizedKeyId,
        salt,
      });
    } else {
      // First-time unlock or admin rotated the active key -> issue fresh encrypted blob + unlock
      const fresh = createEncryptedKeyEnvelope({
        rawStoredKey,
        keyDocId: normalizedKeyId,
        appUserId: normalizedUser,
        deviceId: normalizedDevice,
      });
      if (!fresh) return null;
      refreshedEnvelope = fresh.envelope;
      salt = fresh.salt;
      vaultKey = fresh.vaultKey;
    }

    const { publicKey: serverPubKey, privateKey: serverPrivKey } =
      crypto.generateKeyPairSync("x25519");
    const serverPublicKey = serverPubKey
      .export({ type: "spki", format: "der" })
      .toString("base64");

    const sharedSecret = crypto.diffieHellman({
      privateKey: serverPrivKey,
      publicKey: clientPubKeyObj,
    });

    const nonce = crypto.randomBytes(16).toString("hex");
    const iv = crypto.randomBytes(12);
    const transportInfo = Buffer.from(
      `genmeta-unlock-v2:${normalizedUser}:${normalizedDevice}:${salt}`,
      "utf8"
    );
    const transportKey = Buffer.from(
      crypto.hkdfSync(
        "sha256",
        sharedSecret,
        Buffer.from(nonce, "hex"),
        transportInfo,
        32
      )
    );

    try {
      const aad = Buffer.from(
        `unlock:${normalizedUser}:${normalizedDevice}:${normalizedKeyId}:${salt}:${nonce}`,
        "utf8"
      );
      const cipher = crypto.createCipheriv(GCM_ALGORITHM, transportKey, iv);
      cipher.setAAD(aad);
      const wrapped = Buffer.concat([cipher.update(vaultKey), cipher.final()]);
      const tag = cipher.getAuthTag();

      return {
        encryptedAiKey: refreshedEnvelope,
        aiKeyUnlock: {
          v: 2,
          serverPublicKey,
          nonce,
          iv: iv.toString("hex"),
          tag: tag.toString("hex"),
          wrappedKey: wrapped.toString("hex"),
          appUserId: normalizedUser,
          deviceId: normalizedDevice,
          keyId: normalizedKeyId,
          salt,
          expiresAt: Date.now() + UNLOCK_TTL_MS,
        },
      };
    } finally {
      sharedSecret.fill(0);
      transportKey.fill(0);
    }
  } finally {
    if (vaultKey) vaultKey.fill(0);
  }
}
