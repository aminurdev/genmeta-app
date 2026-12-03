"use client";

import type { ApifyUserSummary } from "./types";

const DB_NAME = "genmeta_apify_vault_v1";
const DB_VERSION = 1;
const KEY_STORE = "crypto_keys";
const SECRET_STORE = "secrets";
const MASTER_KEY_ID = "aes_gcm_master_key";
const TOKEN_RECORD_ID = "apify_api_token";

interface EncryptedTokenRecord {
  id: string;
  encrypted: boolean;
  iv?: Uint8Array;
  ciphertext?: ArrayBuffer;
  fallbackBase64?: string;
  user?: ApifyUserSummary | null;
  autoCleanupApify: boolean;
  updatedAt: number;
}

export interface LoadedVaultData {
  token: string;
  user: ApifyUserSummary | null;
  autoCleanupApify: boolean;
  encryptedAtRest: boolean;
  updatedAt: number;
}

function isIndexedDbAvailable(): boolean {
  return typeof window !== "undefined" && "indexedDB" in window;
}

function isWebCryptoAvailable(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.crypto !== "undefined" &&
    typeof window.crypto.subtle !== "undefined"
  );
}

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbAvailable()) {
      reject(new Error("IndexedDB is not available in this browser."));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(KEY_STORE)) {
        db.createObjectStore(KEY_STORE);
      }
      if (!db.objectStoreNames.contains(SECRET_STORE)) {
        db.createObjectStore(SECRET_STORE, { keyPath: "id" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error("Failed to open local vault database."));
  });
}

function txGet<T>(
  db: IDBDatabase,
  storeName: string,
  key: IDBValidKey
): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const store = tx.objectStore(storeName);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

function txPut(
  db: IDBDatabase,
  storeName: string,
  value: unknown,
  key?: IDBValidKey
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    const req = key !== undefined ? store.put(value, key) : store.put(value);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function txDelete(
  db: IDBDatabase,
  storeName: string,
  key: IDBValidKey
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    const req = store.delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function getOrCreateMasterKey(db: IDBDatabase): Promise<CryptoKey> {
  const existing = await txGet<CryptoKey>(db, KEY_STORE, MASTER_KEY_ID);
  if (existing) return existing;

  // Non-extractable AES-GCM 256-bit key — cannot be exported via crypto.subtle.exportKey
  const key = await window.crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
  await txPut(db, KEY_STORE, key, MASTER_KEY_ID);
  return key;
}

export async function saveEncryptedApifyKey(params: {
  token: string;
  user?: ApifyUserSummary | null;
  autoCleanupApify?: boolean;
}): Promise<{ encryptedAtRest: boolean }> {
  const trimmed = params.token.trim();
  const db = await openVaultDb();

  try {
    const existing = await txGet<EncryptedTokenRecord>(
      db,
      SECRET_STORE,
      TOKEN_RECORD_ID
    );
    const autoCleanupApify =
      params.autoCleanupApify ?? existing?.autoCleanupApify ?? true;

    if (isWebCryptoAvailable()) {
      const masterKey = await getOrCreateMasterKey(db);
      const iv = window.crypto.getRandomValues(new Uint8Array(12));
      const encoded = new TextEncoder().encode(trimmed);
      const ciphertext = await window.crypto.subtle.encrypt(
        { name: "AES-GCM", iv },
        masterKey,
        encoded
      );

      const record: EncryptedTokenRecord = {
        id: TOKEN_RECORD_ID,
        encrypted: true,
        iv,
        ciphertext,
        user: params.user ?? existing?.user ?? null,
        autoCleanupApify,
        updatedAt: Date.now(),
      };
      await txPut(db, SECRET_STORE, record);
      return { encryptedAtRest: true };
    }

    // Fallback for non-HTTPS LAN origins where subtle crypto is disabled
    const record: EncryptedTokenRecord = {
      id: TOKEN_RECORD_ID,
      encrypted: false,
      fallbackBase64: btoa(trimmed),
      user: params.user ?? existing?.user ?? null,
      autoCleanupApify,
      updatedAt: Date.now(),
    };
    await txPut(db, SECRET_STORE, record);
    return { encryptedAtRest: false };
  } finally {
    db.close();
  }
}

export async function loadEncryptedApifyKey(): Promise<LoadedVaultData | null> {
  if (!isIndexedDbAvailable()) return null;

  let db: IDBDatabase;
  try {
    db = await openVaultDb();
  } catch {
    return null;
  }

  try {
    const record = await txGet<EncryptedTokenRecord>(
      db,
      SECRET_STORE,
      TOKEN_RECORD_ID
    );
    if (!record) return null;

    if (record.encrypted && record.iv && record.ciphertext && isWebCryptoAvailable()) {
      const masterKey = await txGet<CryptoKey>(db, KEY_STORE, MASTER_KEY_ID);
      if (!masterKey) return null;

      const decrypted = await window.crypto.subtle.decrypt(
        { name: "AES-GCM", iv: record.iv as BufferSource },
        masterKey,
        record.ciphertext
      );
      const token = new TextDecoder().decode(decrypted);
      return {
        token,
        user: record.user ?? null,
        autoCleanupApify: record.autoCleanupApify ?? true,
        encryptedAtRest: true,
        updatedAt: record.updatedAt,
      };
    }

    if (!record.encrypted && record.fallbackBase64) {
      return {
        token: atob(record.fallbackBase64),
        user: record.user ?? null,
        autoCleanupApify: record.autoCleanupApify ?? true,
        encryptedAtRest: false,
        updatedAt: record.updatedAt,
      };
    }

    return null;
  } catch {
    return null;
  } finally {
    db.close();
  }
}

export async function updateVaultAutoCleanup(
  autoCleanupApify: boolean
): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  const db = await openVaultDb();
  try {
    const existing = await txGet<EncryptedTokenRecord>(
      db,
      SECRET_STORE,
      TOKEN_RECORD_ID
    );
    if (!existing) return;
    await txPut(db, SECRET_STORE, {
      ...existing,
      autoCleanupApify,
      updatedAt: Date.now(),
    });
  } finally {
    db.close();
  }
}

export async function clearEncryptedApifyKey(): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  const db = await openVaultDb();
  try {
    await txDelete(db, SECRET_STORE, TOKEN_RECORD_ID);
    await txDelete(db, KEY_STORE, MASTER_KEY_ID);
  } finally {
    db.close();
  }
}
